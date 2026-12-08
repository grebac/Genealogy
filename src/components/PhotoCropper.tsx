'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, MutableRefObject, PointerEvent } from 'react'

/**
 * Recadrage d'une photo dans l'arche : on déplace et on zoome la photo derrière la fenêtre.
 * Le résultat exporté est exactement ce qui est visible, en JPEG de 960 px de large au plus.
 * Fonctionne sans bibliothèque : un doigt déplace, deux doigts pincent, la molette ou le curseur zooment.
 */

const RATIO = 30 / 23 // hauteur / largeur de l'arche
const OUT_W = 960
const MAX_Z = 4

type Props = {
  file: File
  /** Rempli par le composant : renvoie le JPEG recadré. */
  exportRef: MutableRefObject<(() => Promise<Blob>) | null>
  /** Largeur de l'arche (valeur CSS). */
  size?: string
  disabled?: boolean
}

type View = { z: number; x: number; y: number }

export function PhotoCropper({ file, exportRef, size = 'min(72vw, 288px)', disabled }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const source = useRef<HTMLImageElement | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)
  const [boxW, setBoxW] = useState(0)
  const [failed, setFailed] = useState(false)
  const [view, setViewState] = useState<View>({ z: 1, x: 0, y: 0 })
  const v = useRef(view)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; z: number } | null>(null)

  const boxH = boxW * RATIO
  const cover = dims && boxW ? Math.max(boxW / dims.w, boxH / dims.h) : 1
  const scale = cover * view.z

  const clampPos = (x: number, y: number, s: number) => {
    if (!dims) return { x, y }
    return {
      x: Math.min(0, Math.max(boxW - dims.w * s, x)),
      y: Math.min(0, Math.max(boxH - dims.h * s, y)),
    }
  }
  const apply = (next: View) => {
    v.current = next
    setViewState(next)
  }
  /** Zoom autour d'un point de la fenêtre (cx, cy en px) : ce point reste sous le doigt. */
  const zoomTo = (z: number, cx: number, cy: number) => {
    const nz = Math.min(MAX_Z, Math.max(1, z))
    const cur = v.current
    const s0 = cover * cur.z
    const s1 = cover * nz
    const ix = (cx - cur.x) / s0
    const iy = (cy - cur.y) / s0
    apply({ z: nz, ...clampPos(cx - ix * s1, cy - iy * s1, s1) })
  }

  // Chargement par un élément <img> : compatible avec tous les navigateurs (Safari compris) et il respecte l'orientation EXIF.
  // L'affichage et l'export viennent ainsi du même objet.
  useEffect(() => {
    const u = URL.createObjectURL(file)
    setUrl(u)
    setDims(null)
    setFailed(false)
    source.current = null
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      if (!img.naturalWidth || !img.naturalHeight) return setFailed(true)
      source.current = img
      setDims({ w: img.naturalWidth, h: img.naturalHeight })
    }
    img.onerror = () => !cancelled && setFailed(true)
    img.src = u
    return () => {
      cancelled = true
      img.onload = img.onerror = null
      URL.revokeObjectURL(u)
      source.current = null
    }
  }, [file])

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setBoxW(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Cadrage de départ : photo entière couvrant l'arche, légèrement haut (les visages sont rarement au centre).
  useEffect(() => {
    if (!dims || !boxW) return
    const s = Math.max(boxW / dims.w, (boxW * RATIO) / dims.h)
    apply({ z: 1, x: (boxW - dims.w * s) / 2, y: (boxW * RATIO - dims.h * s) * 0.3 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dims, boxW])

  // Molette (écran large) : écouteur natif pour pouvoir bloquer le défilement de la page.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomTo(v.current.z * Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  // Export : exactement la zone visible.
  useEffect(() => {
    exportRef.current = async () => {
      const img = source.current
      if (!img || !boxW) throw new Error('La photo n’est pas encore chargée. Patientez un instant puis réessayez.')
      try {
        const { z, x, y } = v.current
        const s = cover * z
        const sw = boxW / s
        const sx = Math.max(0, -x / s)
        const sy = Math.max(0, -y / s)
        const sh = boxH / s
        const outW = Math.max(1, Math.min(OUT_W, Math.round(sw)))
        const outH = Math.max(1, Math.round(outW * RATIO))
        const canvas = document.createElement('canvas')
        canvas.width = outW
        canvas.height = outH
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('canvas')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, sx, sy, Math.min(sw, img.naturalWidth - sx), Math.min(sh, img.naturalHeight - sy), 0, 0, outW, outH)
        const blob = await new Promise<Blob | null>((resolve) => {
          try {
            canvas.toBlob(resolve, 'image/jpeg', 0.9)
          } catch {
            resolve(null)
          }
        })
        if (blob) return blob
        // Repli pour les navigateurs sans toBlob.
        const data = canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
        return new Blob([bytes], { type: 'image/jpeg' })
      } catch (error) {
        console.error('Export de la photo impossible', error)
        throw new Error('Cette photo n’a pas pu être préparée. Essayez-en une autre (JPEG ou PNG).')
      }
    }
    return () => {
      exportRef.current = null
    }
  })

  const rel = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || !dims) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, rel(e))
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: v.current.z }
    }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const now = rel(e)
    pointers.current.set(e.pointerId, now)
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      zoomTo(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist), (a.x + b.x) / 2, (a.y + b.y) / 2)
      return
    }
    const cur = v.current
    apply({ ...cur, ...clampPos(cur.x + now.x - prev.x, cur.y + now.y - prev.y, scale) })
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }

  const arch: CSSProperties = { ['--arch-w' as string]: size, touchAction: 'none', cursor: disabled ? 'default' : 'grab' }

  return (
    <div className="flex flex-col items-center">
      <div
        ref={box}
        className="arch portrait"
        style={arch}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="img"
        aria-label="Aperçu du cadrage de la photo"
      >
        {url && dims && (
          <img
            src={url}
            alt=""
            draggable={false}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: dims.w * scale,
              height: dims.h * scale,
              maxWidth: 'none',
              objectFit: 'fill',
              transform: `translate(${view.x}px, ${view.y}px)`,
              userSelect: 'none',
              pointerEvents: 'none',
            }}
          />
        )}
      </div>

      {failed ? (
        <p role="alert" className="mt-5 text-sm text-danger">
          Cette image ne peut pas être lue. Essayez une photo JPEG ou PNG.
        </p>
      ) : (
        <div className="mt-6 flex w-full max-w-xs items-center gap-3" style={{ opacity: disabled ? 0.5 : 1 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="6" />
            <path d="M21 21l-5-5M8.5 11h5" />
          </svg>
          <input
            type="range"
            min={1}
            max={MAX_Z}
            step={0.01}
            value={view.z}
            disabled={disabled || !dims}
            onChange={(e) => zoomTo(Number(e.target.value), boxW / 2, boxH / 2)}
            aria-label="Zoom"
            className="h-11 flex-1 accent-[var(--color-cedar)]"
          />
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="6" />
            <path d="M21 21l-5-5M8.5 11h5M11 8.5v5" />
          </svg>
        </div>
      )}
    </div>
  )
}
