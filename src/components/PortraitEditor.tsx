'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { uploadPortrait } from '@/lib/uploadPortrait'

import { Avatar } from './Avatar'
import { PhotoCropper } from './PhotoCropper'

type Props = {
  personId: string
  firstName: string
  lastName: string
  /** Portrait actuel (grande taille) ou null. */
  src: string | null
  /** false : visiteur non connecté (arbre public) — la modification est proposée via la connexion. */
  canEdit: boolean
}

export function PortraitEditor({ personId, firstName, lastName, src, canEdit }: Props) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const exportRef = useRef<(() => Promise<Blob>) | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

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
    if (!file || !exportRef.current) return
    setBusy(true)
    setError(null)
    try {
      const blob = await exportRef.current()
      await uploadPortrait(blob, personId, `${firstName} ${lastName}`.trim())
      setSaved(true)
      if (input.current) input.current.value = ''
      router.refresh()
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'La photo n’a pas pu être enregistrée. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-center">
      {file ? (
        <PhotoCropper file={file} exportRef={exportRef} disabled={busy} />
      ) : (
        <Avatar id={personId} firstName={firstName} lastName={lastName} src={src} className="portrait" priority />
      )}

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
              <span className="text-ink-soft">Glissez la photo pour la cadrer et zoomez à votre goût. Rien n’est enregistré tant que vous ne validez pas.</span>
            ) : null}
          </p>
        </div>
      ) : (
        <a
          href={`/inscription?redirect=${encodeURIComponent(`/membres/${personId}`)}`}
          className="btn btn-quiet mt-7"
        >
          S’inscrire pour ajouter une photo
        </a>
      )}
    </div>
  )
}
