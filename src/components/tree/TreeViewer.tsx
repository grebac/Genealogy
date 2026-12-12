'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent } from 'react'

import { buildTreeLayout, METRICS, type Toggle } from '@/lib/tree/layout'
import { fullName, lifeYears, roleLabel } from '@/lib/tree/labels'
import { buildRelations, comparePeople } from '@/lib/tree/relations'
import type { TreePerson } from '@/lib/tree/types'

import { Avatar } from '../Avatar'
import { PersonCard } from './PersonCard'

/**
 * Arbre interactif.
 *
 * Rendu : cartes en HTML (texte net, liens réels, accessibles au clavier) + un seul SVG pour les
 * traits. L'ensemble vit dans un « stage » déplacé par une transformation CSS unique :
 * glisser, pincer et zoomer ne touchent jamais à React (pas de re-rendu pendant un geste).
 */

type View = { x: number; y: number; k: number }

const MAX_K = 2
/** Part minimale (px) du contenu qui doit toujours rester visible : on ne peut pas « perdre » l'arbre. */
const EDGE = 140
const TAP_SLOP = 7
/** Décalage des arches par rapport au bord de la carte, pour que le trait du couple touche les cadres. */
const ARCH_INSET = 9
/** Place laissée en haut de l'écran à la barre de recherche. */
const TOP_PAD = 84
const MAX_RESULTS = 8

/** Minuscules sans accents, pour que « Hélène » se trouve en tapant « helene ». */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function searchPeople(people: TreePerson[], query: string): TreePerson[] {
  const tokens = plain(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return []
  return people
    .map((p) => {
      const words = plain(fullName(p)).split(/[\s'’-]+/)
      const hay = plain(fullName(p))
      if (!tokens.every((t) => hay.includes(t))) return null
      const starts = tokens.every((t) => words.some((w) => w.startsWith(t))) ? 0 : 1
      return { p, starts }
    })
    .filter((x): x is { p: TreePerson; starts: number } => x !== null)
    .sort((a, b) => a.starts - b.starts || comparePeople(a.p, b.p))
    .slice(0, MAX_RESULTS)
    .map((x) => x.p)
}

const Icon = ({ d }: { d: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)

type Props = {
  people: TreePerson[]
  /** Personne à retrouver au centre (arrivée depuis une fiche). */
  focusId?: string
  /** Couple affiché au départ (réglage admin) : l'un de ses deux membres. */
  startId?: string
  /** Zoom de départ en % de la taille de lecture normale (réglage admin). */
  initialZoom?: number
}

export function TreeViewer({ people, focusId, startId, initialZoom = 100 }: Props) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [mode, setMode] = useState<'detail' | 'overview'>('detail')
  const [activeBranch, setActiveBranch] = useState<string | null>(null)
  const [hint, setHint] = useState(true)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState<string | null>(focusId ?? null)
  const [kb, setKb] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const pending = useRef<{ pick?: string; view?: 'home' | 'overview' } | null>(null)

  const layout = useMemo(() => buildTreeLayout(people, { collapsed }), [people, collapsed])
  /** Mise en page toute dépliée : sert à retrouver quelles branches ouvrir, et à tout replier d'un coup. */
  const full = useMemo(() => buildTreeLayout(people), [people])
  const allKeys = useMemo(() => full.toggles.map((t) => t.key), [full])
  const results = useMemo(() => searchPeople(people, query), [people, query])
  const searching = query.trim().length > 0
  const rel = useMemo(() => buildRelations(people), [people])
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])

  const viewportRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const view = useRef<View>({ x: 0, y: 0, k: 1 })
  const anchor = useRef<{ key: string; sx: number; sy: number } | null>(null)

  // --- Géométrie ------------------------------------------------------------------------------
  const size = useCallback(() => {
    const r = viewportRef.current!.getBoundingClientRect()
    return { w: r.width, h: r.height, left: r.left, top: r.top }
  }, [])
  const fitK = useCallback(() => {
    const { w, h } = size()
    const l = layoutRef.current
    return Math.min(w / Math.max(l.width, 1), h / Math.max(l.height, 1))
  }, [size])
  const minK = useCallback(() => Math.max(0.1, Math.min(fitK(), 0.6)), [fitK])
  /** Échelle de lecture : cartes de 108 px sur téléphone, 120 px ailleurs. */
  const readableK = useCallback(() => (size().w < 640 ? 0.9 : 1), [size])

  const clampView = useCallback(
    (v: View): View => {
      const { w, h } = size()
      const l = layoutRef.current
      const k = Math.min(MAX_K, Math.max(minK(), v.k))
      return {
        k,
        x: Math.min(w - EDGE, Math.max(EDGE - l.width * k, v.x)),
        y: Math.min(h - EDGE, Math.max(EDGE - l.height * k, v.y)),
      }
    },
    [size, minK],
  )

  const commit = useCallback(
    (v: View, animate = false) => {
      const stage = stageRef.current
      if (!stage || !viewportRef.current) return // démonté (navigation en cours)
      const c = clampView(v)
      view.current = c
      stage.dataset.animating = animate ? 'true' : 'false'
      stage.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) scale(${c.k})`
    },
    [clampView],
  )

  /** Si un geste commence pendant une animation, on repart de la position réellement affichée. */
  const settle = useCallback(() => {
    const stage = stageRef.current
    if (!stage || stage.dataset.animating !== 'true') return
    const m = new DOMMatrixReadOnly(getComputedStyle(stage).transform)
    view.current = { x: m.m41, y: m.m42, k: m.a }
    stage.dataset.animating = 'false'
    stage.style.transform = `translate3d(${m.m41}px, ${m.m42}px, 0) scale(${m.a})`
  }, [])

  const zoomAt = useCallback(
    (cx: number, cy: number, nextK: number, animate = false) => {
      const v = view.current
      const k = Math.min(MAX_K, Math.max(minK(), nextK))
      const wx = (cx - v.x) / v.k
      const wy = (cy - v.y) / v.k
      commit({ k, x: cx - wx * k, y: cy - wy * k }, animate)
    },
    [commit, minK],
  )

  const centerOn = useCallback(
    (wx: number, wy: number, k: number, top: number, animate = true) => {
      const { w } = size()
      commit({ k, x: w / 2 - wx * k, y: top - wy * k }, animate)
    },
    [commit, size],
  )

  const goHome = useCallback(
    (animate = true) => {
      const { w, h } = size()
      const l = layoutRef.current
      const k = Math.min(MAX_K, Math.max(0.1, (readableK() * initialZoom) / 100))
      const start = startId ? l.centres[startId] : undefined
      if (start) {
        // Couple choisi dans l'admin.
        centerOn(start.x, start.y, k, TOP_PAD, animate)
      } else if (l.width * k <= w && l.height * k <= h - TOP_PAD) {
        // Arbre petit : tout tient déjà, on le centre simplement.
        commit({ k, x: (w - l.width * k) / 2, y: TOP_PAD / 2 + (h - l.height * k) / 2 }, animate)
      } else {
        centerOn(l.focus.x, l.focus.y, k, TOP_PAD, animate)
      }
      setMode('detail')
    },
    [centerOn, commit, initialZoom, readableK, size, startId],
  )

  const goOverview = useCallback(() => {
    const { w, h } = size()
    const l = layoutRef.current
    const k = Math.min(Math.max(fitK() * 0.9, minK()), 1)
    commit({ k, x: (w - l.width * k) / 2, y: TOP_PAD / 2 + (h - l.height * k) / 2 }, true)
    setMode('overview')
    setActiveBranch(null)
  }, [commit, fitK, minK, size])

  const goBranch = useCallback(
    (personId: string, x: number, y: number) => {
      setActiveBranch(personId)
      setMode('detail')
      setHint(false)
      centerOn(x, y, readableK(), TOP_PAD, true)
    },
    [centerOn, readableK],
  )

  // Vue initiale (avant le premier affichage) et nouvelle mesure quand la fenêtre change.
  useLayoutEffect(() => {
    const target = focusId ? layoutRef.current.cards.find((c) => c.personId === focusId) : undefined
    if (target) {
      // Arrivée depuis une fiche : on retrouve la personne au tiers supérieur de l'écran.
      centerOn(target.x + METRICS.cardW / 2, target.y, readableK(), size().h / 3, false)
    } else {
      goHome(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const ro = new ResizeObserver(() => commit(view.current))
    ro.observe(el)
    return () => ro.disconnect()
  }, [commit])

  // Replier / déplier une branche : le bouton touché reste sous le doigt.
  const toggleBranch = (t: Toggle) => {
    const v = view.current
    anchor.current = { key: t.key, sx: v.x + t.x * v.k, sy: v.y + t.y * v.k }
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(t.key)) next.delete(t.key)
      else next.add(t.key)
      return next
    })
  }
  useLayoutEffect(() => {
    const a = anchor.current
    if (!a) return
    anchor.current = null
    const t = layout.toggles.find((x) => x.key === a.key)
    if (t) commit({ k: view.current.k, x: a.sx - t.x * view.current.k, y: a.sy - t.y * view.current.k })
  }, [layout, commit])

  /** Centre la vue sur une carte (si elle est visible). */
  const focusPerson = useCallback(
    (id: string) => {
      const c = layoutRef.current.cards.find((x) => x.personId === id)
      if (!c) return
      centerOn(c.x + METRICS.cardW / 2, c.y, Math.max(view.current.k, readableK()), size().h / 3, true)
    },
    [centerOn, readableK, size],
  )

  // Actions qui attendent que la nouvelle mise en page soit calculée (dépliage, tout cacher…).
  useLayoutEffect(() => {
    const p = pending.current
    if (!p) return
    pending.current = null
    if (p.pick) focusPerson(p.pick)
    else if (p.view === 'home') goHome(true)
    else if (p.view === 'overview') goOverview()
  }, [layout, focusPerson, goHome, goOverview])

  const pick = (id: string) => {
    setQuery('')
    inputRef.current?.blur()
    setHighlight(id)
    setMode('detail')
    setActiveBranch(null)
    setHint(false)
    stopGlide()
    settle()
    // La personne peut se trouver dans une branche repliée : on ouvre seulement ce qu'il faut.
    const hidden = (full.ancestry[id] ?? []).filter((k) => collapsed.has(k))
    if (hidden.length) {
      pending.current = { pick: id }
      setCollapsed((prev) => {
        const next = new Set(prev)
        hidden.forEach((k) => next.delete(k))
        return next
      })
    } else focusPerson(id)
  }

  const toggleAll = () => {
    stopGlide()
    settle()
    setHint(false)
    if (collapsed.size === 0) {
      pending.current = { view: 'home' }
      setCollapsed(new Set(allKeys))
    } else {
      pending.current = { view: 'overview' }
      setCollapsed(new Set())
    }
  }

  // La surbrillance d'une personne trouvée s'efface au bout de quelques secondes.
  useEffect(() => {
    const base = focusId ?? null
    if (highlight === base) return
    const t = setTimeout(() => setHighlight(base), 6000)
    return () => clearTimeout(t)
  }, [highlight, focusId])

  // Clavier mobile : les suggestions du bas restent visibles au-dessus du clavier.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  // --- Gestes ---------------------------------------------------------------------------------
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef({
    moved: false,
    startX: 0,
    startY: 0,
    lastT: 0,
    vx: 0,
    vy: 0,
    pinch: null as null | { dist: number; k: number; wx: number; wy: number },
  })
  const suppressClick = useRef(false)
  const raf = useRef(0)

  const stopGlide = () => cancelAnimationFrame(raf.current)

  const glide = (vx: number, vy: number) => {
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(32, now - last)
      last = now
      const f = Math.pow(0.94, dt / 16)
      vx *= f
      vy *= f
      const v = view.current
      commit({ ...v, x: v.x + vx * dt, y: v.y + vy * dt })
      if (Math.hypot(vx, vy) > 0.02) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }

  const startPinch = () => {
    const [a, b] = [...pointers.current.values()]
    const { left, top } = size()
    const v = view.current
    const mx = (a.x + b.x) / 2 - left
    const my = (a.y + b.y) / 2 - top
    gesture.current.pinch = {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      k: v.k,
      wx: (mx - v.x) / v.k,
      wy: (my - v.y) / v.k,
    }
    gesture.current.moved = true
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    stopGlide()
    settle()
    setHint(false)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (pointers.current.size === 1) {
      Object.assign(g, { moved: false, startX: e.clientX, startY: e.clientY, lastT: e.timeStamp, vx: 0, vy: 0, pinch: null })
    } else if (pointers.current.size === 2) {
      pointers.current.forEach((_, id) => viewportRef.current?.setPointerCapture(id))
      startPinch()
    }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const g = gesture.current
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointers.current.size >= 2 && g.pinch) {
      const [a, b] = [...pointers.current.values()]
      const { left, top } = size()
      const mx = (a.x + b.x) / 2 - left
      const my = (a.y + b.y) / 2 - top
      const k = g.pinch.k * (Math.hypot(a.x - b.x, a.y - b.y) / g.pinch.dist)
      const kk = Math.min(MAX_K, Math.max(minK(), k))
      commit({ k: kk, x: mx - g.pinch.wx * kk, y: my - g.pinch.wy * kk })
      setMode('detail')
      setActiveBranch(null)
      return
    }

    if (!g.moved) {
      if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < TAP_SLOP) return
      g.moved = true
      viewportRef.current?.setPointerCapture(e.pointerId)
      viewportRef.current!.dataset.dragging = 'true'
      setMode('detail')
      setActiveBranch(null)
    }
    const dx = e.clientX - prev.x
    const dy = e.clientY - prev.y
    const dt = Math.max(1, e.timeStamp - g.lastT)
    g.lastT = e.timeStamp
    g.vx = 0.75 * g.vx + 0.25 * (dx / dt)
    g.vy = 0.75 * g.vy + 0.25 * (dy / dt)
    const v = view.current
    commit({ ...v, x: v.x + dx, y: v.y + dy })
  }

  const endPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return
    const g = gesture.current
    const el = viewportRef.current!
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
    if (pointers.current.size === 1) {
      // Fin d'un pincement : le doigt restant continue de faire glisser sans à-coup.
      const rest = [...pointers.current.values()][0]
      Object.assign(g, { pinch: null, startX: rest.x, startY: rest.y, lastT: e.timeStamp, vx: 0, vy: 0 })
    }
    if (pointers.current.size === 0) {
      el.dataset.dragging = 'false'
      if (g.moved) {
        suppressClick.current = true
        setTimeout(() => (suppressClick.current = false), 60)
        const fresh = e.timeStamp - g.lastT < 80
        if (!g.pinch && fresh && Math.hypot(g.vx, g.vy) > 0.25) glide(g.vx, g.vy)
      }
      g.pinch = null
    }
  }

  // Un glissement qui finit au-dessus d'une carte ne doit pas ouvrir la fiche.
  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (suppressClick.current) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      stopGlide()
      settle()
      setHint(false)
      setMode('detail')
      const { left, top } = size()
      if (e.ctrlKey || e.metaKey) {
        zoomAt(e.clientX - left, e.clientY - top, view.current.k * Math.exp(-e.deltaY * 0.01))
      } else {
        const v = view.current
        commit({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey ? 0 : e.deltaY) })
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [commit, settle, size, zoomAt])

  useEffect(() => stopGlide, [])
  useEffect(() => {
    const t = setTimeout(() => setHint(false), 9000)
    return () => clearTimeout(t)
  }, [])

  const zoomBy = (factor: number) => {
    stopGlide()
    settle()
    const { w, h } = size()
    zoomAt(w / 2, h / 2, view.current.k * factor, true)
    setMode('detail')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return // ne pas gêner les liens et boutons focalisés
    const step = 90
    const v = view.current
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }
    if (moves[e.key]) {
      e.preventDefault()
      commit({ ...v, x: v.x + moves[e.key][0], y: v.y + moves[e.key][1] }, true)
    } else if (e.key === '+' || e.key === '=') zoomBy(1.25)
    else if (e.key === '-') zoomBy(0.8)
    else if (e.key === '0') goHome()
  }

  // Au clavier, une carte qui reçoit le focus doit être visible.
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-card]')
    if (!card) return
    const r = card.getBoundingClientRect()
    const vp = size()
    const pad = 24
    if (r.left < vp.left + pad || r.right > vp.left + vp.w - pad || r.top < vp.top + pad || r.bottom > vp.top + vp.h - 90) {
      const v = view.current
      const cx = (r.left + r.width / 2 - vp.left - v.x) / v.k
      const cy = (r.top - vp.top - v.y) / v.k
      centerOn(cx, cy, v.k, vp.h / 3)
    }
  }

  // --- Rendu ----------------------------------------------------------------------------------
  return (
    <section
      className="relative flex flex-col"
      style={{ height: 'calc(100dvh - var(--header-h))' }}
      aria-label="Arbre généalogique"
    >
      <div
        ref={viewportRef}
        className="tree-viewport"
        tabIndex={0}
        role="group"
        aria-roledescription="arbre déplaçable"
        data-dragging="false"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
      >
        <div ref={stageRef} className="tree-stage" style={{ width: layout.width, height: layout.height }}>
          <svg
            className="tree-links absolute left-0 top-0 overflow-visible"
            width={layout.width}
            height={layout.height}
            aria-hidden
          >
            {layout.links.map((d, i) => (
              <path key={i} d={d} />
            ))}
            {layout.couples.map((c, i) => (
              <g key={i}>
                <path className="couple-line" d={`M${c.x1 - ARCH_INSET} ${c.y}H${c.x2 + ARCH_INSET}`} />
                <circle className="couple-knot" cx={(c.x1 + c.x2) / 2} cy={c.y} r={5} />
              </g>
            ))}
          </svg>

          {layout.cards.map((c) => {
            const person = byId.get(c.personId)
            if (!person) return null
            return <PersonCard
                key={c.key}
                person={person}
                role={roleLabel(person, rel)}
                focused={c.personId === highlight}
                x={c.x}
                y={c.y}
              />
          })}

          {layout.toggles.map((t) => (
            <button
              key={t.key}
              type="button"
              className="branch-toggle"
              style={{ left: t.x, top: t.y }}
              aria-expanded={!t.collapsed}
              aria-label={t.collapsed ? `Déplier la branche (${t.count} personnes)` : 'Replier la branche'}
              onClick={() => toggleBranch(t)}
            >
              {t.collapsed ? `+${t.count}` : <span aria-hidden>−</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center px-3 pt-3">
        <form
          role="search"
          className="pointer-events-auto relative w-full max-w-md"
          onSubmit={(e) => {
            e.preventDefault()
            if (results[0]) pick(results[0].id)
          }}
        >
          <svg className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Rechercher un membre de la famille"
            placeholder="Rechercher un membre"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            className="h-12 w-full rounded-full border border-sand bg-paper/95 pl-12 pr-12 text-[16px] text-ink shadow-soft outline-none placeholder:text-ink-soft focus-visible:border-cedar focus-visible:ring-2 focus-visible:ring-cedar/30"
          />
          {query && (
            <button
              type="button"
              aria-label="Effacer la recherche"
              className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-ink-soft"
              onClick={() => {
                setQuery('')
                inputRef.current?.focus()
              }}
            >
              <Icon d="M6 6l12 12M18 6L6 18" />
            </button>
          )}
        </form>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-3 pt-6"
        style={{ bottom: kb, paddingBottom: kb ? 12 : 'calc(12px + env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-end justify-between gap-3 px-4">
          {searching ? (
            <div
              className="pointer-events-auto max-h-[46dvh] w-full max-w-80 self-end overflow-y-auto overscroll-contain"
              style={{ width: 'calc(100% - 4.5rem)' }}
              role="listbox"
              aria-label="Résultats de la recherche"
            >
              {results.length === 0 ? (
                <p className="rounded-2xl border border-sand bg-paper/95 px-4 py-3 text-[15px] text-ink-soft shadow-soft text-pretty">
                  Aucun membre ne correspond à « {query.trim()} ».
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-sand bg-paper/95 py-1.5 pl-2 pr-4 text-left shadow-soft"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(p.id)}
                      >
                        <Avatar id={p.id} firstName={p.firstName} lastName={p.lastName} src={p.thumb} style={{ '--arch-w': '34px' } as React.CSSProperties} />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-[15px] font-semibold leading-tight">{fullName(p)}</span>
                          <span className="truncate text-[13px] text-ink-soft">{[lifeYears(p), roleLabel(p, rel)].filter(Boolean).join(' · ')}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p
              className="pointer-events-none rounded-full border border-sand bg-paper/95 px-4 py-2 text-sm text-ink-soft shadow-soft transition-opacity duration-500"
              style={{ opacity: hint ? 1 : 0 }}
              aria-hidden={!hint}
            >
              Glissez pour explorer, pincez pour zoomer
            </p>
          )}
          <div className="pointer-events-auto ml-auto flex flex-col gap-2">
            <button type="button" className="fab" aria-label="Zoom avant" onClick={() => zoomBy(1.3)}>
              <Icon d="M12 5v14M5 12h14" />
            </button>
            <button type="button" className="fab" aria-label="Zoom arrière" onClick={() => zoomBy(1 / 1.3)}>
              <Icon d="M5 12h14" />
            </button>
            {allKeys.length > 0 && (
              <button
                type="button"
                className="fab"
                aria-label={collapsed.size === 0 ? 'Tout cacher' : 'Tout afficher'}
                title={collapsed.size === 0 ? 'Tout cacher' : 'Tout afficher'}
                onClick={toggleAll}
              >
                <Icon d={collapsed.size === 0 ? 'M7 5l5 4 5-4M7 19l5-4 5 4' : 'M7 9l5-4 5 4M7 15l5 4 5-4'} />
              </button>
            )}
            <button
              type="button"
              className="fab"
              aria-label={mode === 'overview' ? 'Revenir au départ' : "Vue d'ensemble de l'arbre"}
              onClick={() => (mode === 'overview' ? goHome() : goOverview())}
            >
              {mode === 'overview' ? (
                <Icon d="M4 10l8-6 8 6M6 9v10h12V9" />
              ) : (
                <Icon d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
              )}
            </button>
          </div>
        </div>

        {!searching && layout.branches.length > 1 && (
          <nav className="pointer-events-auto chip-rail" aria-label="Aller à une branche">
            {layout.branches.map((b) => {
              const p = byId.get(b.personId)
              if (!p) return null
              return (
                <button
                  key={b.personId}
                  type="button"
                  className="chip"
                  aria-pressed={activeBranch === b.personId}
                  aria-label={`Aller à la branche de ${p.firstName}`}
                  onClick={() => goBranch(b.personId, b.x, b.y)}
                >
                  <Avatar id={p.id} firstName={p.firstName} lastName={p.lastName} src={p.thumb} />
                  {p.firstName}
                </button>
              )
            })}
          </nav>
        )}
      </div>
    </section>
  )
}
