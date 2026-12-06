'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { Avatar } from './Avatar'

type Props = {
  personId: string
  firstName: string
  lastName: string
  /** Portrait actuel (grande taille) ou null. */
  src: string | null
  /** false : visiteur non connecté (arbre public) — la modification est proposée via la connexion. */
  canEdit: boolean
}

const MAX_SIDE = 2000

/**
 * Les photos de téléphone font 5 à 12 Mo, et les fonctions Vercel refusent plus de 4,5 Mo.
 * On réduit donc l'image dans le navigateur (en respectant son orientation) avant l'envoi : ~300 Ko à 1 Mo.
 * Payload produit ensuite les formats WebP (miniature, carte, portrait).
 */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * ratio)
  canvas.height = Math.round(bitmap.height * ratio)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
  if (!blob) throw new Error('Image illisible')
  return blob
}

const messageFor = (status: number) =>
  status === 401 || status === 403
    ? 'Votre session a expiré. Reconnectez-vous, puis réessayez.'
    : status === 413
      ? 'Cette photo est trop lourde. Essayez-en une autre.'
      : 'La photo n’a pas pu être enregistrée. Vérifiez votre connexion et réessayez.'

export function PortraitEditor({ personId, firstName, lastName, src, canEdit }: Props) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  // La nouvelle photo est arrivée depuis le serveur : on quitte l'aperçu.
  useEffect(() => {
    setFile(null)
  }, [src])

  const pick = (list: FileList | null) => {
    const f = list?.[0]
    if (!f) return
    setError(null)
    setSaved(false)
    if (!f.type.startsWith('image/')) {
      setError('Choisissez une image (JPEG, PNG ou WebP).')
      return
    }
    setFile(f)
  }

  const cancel = () => {
    setFile(null)
    setError(null)
    if (input.current) input.current.value = ''
  }

  const save = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const blob = await shrink(file)
      const body = new FormData()
      body.append('file', new File([blob], `${personId}.jpg`, { type: 'image/jpeg' }))
      body.append('_payload', JSON.stringify({ alt: `${firstName} ${lastName}`.trim() }))
      const up = await fetch('/api/media', { method: 'POST', body, credentials: 'include' })
      if (!up.ok) throw new Error(messageFor(up.status))
      const { doc } = (await up.json()) as { doc: { id: number | string } }

      const patch = await fetch(`/api/people/${personId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ photo: doc.id }),
      })
      if (!patch.ok) throw new Error(messageFor(patch.status))

      setSaved(true)
      if (input.current) input.current.value = ''
      router.refresh()
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : messageFor(0))
    } finally {
      setBusy(false)
    }
  }

  const shown = preview ?? src

  return (
    <div className="flex flex-col items-center">
      <Avatar
        id={personId}
        firstName={firstName}
        lastName={lastName}
        src={shown}
        className="portrait"
        priority
      />

      {canEdit ? (
        <div className="mt-7 flex w-full max-w-xs flex-col items-stretch gap-3">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/*"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => pick(e.target.files)}
          />
          {file ? (
            <>
              <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
                {busy ? 'Enregistrement…' : 'Enregistrer cette photo'}
              </button>
              <div className="flex gap-3">
                <button type="button" className="btn btn-quiet flex-1" onClick={() => input.current?.click()} disabled={busy}>
                  Une autre
                </button>
                <button type="button" className="btn btn-quiet flex-1" onClick={cancel} disabled={busy}>
                  Annuler
                </button>
              </div>
            </>
          ) : (
            <button type="button" className={`btn ${src ? 'btn-quiet' : 'btn-primary'}`} onClick={() => input.current?.click()}>
              {src ? 'Changer la photo' : 'Ajouter une photo'}
            </button>
          )}
          <p role="status" className="min-h-6 text-center text-sm">
            {error ? (
              <span className="text-danger">{error}</span>
            ) : saved ? (
              <span className="text-cedar">Photo enregistrée.</span>
            ) : file ? (
              <span className="text-ink-soft">Voici l’aperçu. Rien n’est enregistré tant que vous ne validez pas.</span>
            ) : null}
          </p>
        </div>
      ) : (
        <a
          href={`/connexion?redirect=${encodeURIComponent(`/membres/${personId}`)}`}
          className="btn btn-quiet mt-7"
        >
          Se connecter pour ajouter une photo
        </a>
      )}
    </div>
  )
}
