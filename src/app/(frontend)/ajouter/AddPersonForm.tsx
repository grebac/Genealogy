'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { addPerson } from '../actions'

type Props = {
  relation: 'child' | 'partner' | 'parent' | 'sibling' | 'first'
  anchorId: string
  defaultLastName: string
  partners: { id: string; name: string }[]
}

export function AddPersonForm({ relation, anchorId, defaultLastName, partners }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await addPerson(new FormData(e.currentTarget))
      if (!result.ok) {
        setError(result.error)
        setBusy(false)
        return
      }
      // On arrive sur la fiche de la nouvelle personne : c'est là qu'on ajoute sa photo.
      router.push(`/membres/${result.id}`)
    } catch {
      setError('Ajout impossible. Vérifiez votre réseau et réessayez.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 flex flex-col gap-5" noValidate>
      <input type="hidden" name="relation" value={relation} />
      <input type="hidden" name="anchor" value={anchorId} />

      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        Prénom
        <input className="field" name="firstName" type="text" autoComplete="off" maxLength={60} required autoFocus />
      </label>

      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        Nom
        <input className="field" name="lastName" type="text" autoComplete="off" maxLength={60} defaultValue={defaultLastName} />
        <span className="text-sm font-normal text-ink-soft">Laissez vide pour « Amrani ».</span>
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px] font-semibold">Genre</legend>
        <div className="flex gap-2">
          {[
            ['male', 'Homme'],
            ['female', 'Femme'],
            ['', 'Non précisé'],
          ].map(([value, label]) => (
            <label key={value} className="flex-1">
              <input type="radio" name="gender" value={value} defaultChecked={value === ''} className="peer sr-only" />
              <span className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-line text-[15px] font-semibold peer-checked:border-cedar peer-checked:bg-cedar peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cedar">
                {label}
              </span>
            </label>
          ))}
        </div>
        <span className="text-sm text-ink-soft">Sert uniquement aux libellés (père, mère, fils, fille…).</span>
      </fieldset>

      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        <span>
          Année de naissance <span className="font-normal text-ink-soft">(facultatif)</span>
        </span>
        <input className="field" name="birthYear" type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="1962" />
      </label>

      {partners.length > 0 && (
        <label className="flex flex-col gap-2 text-[15px] font-semibold">
          Autre parent
          <select className="field" name="otherParent" defaultValue={partners.length === 1 ? partners[0].id : ''}>
            <option value="">Non renseigné</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <p role="alert" className="min-h-5 text-sm text-danger">
        {error}
      </p>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Ajout en cours…' : "Ajouter à l'arbre"}
      </button>
      <p className="text-center text-sm text-ink-soft text-pretty">
        Vous pourrez ajouter une photo juste après. Seul l’administrateur peut corriger ou supprimer une personne.
      </p>
    </form>
  )
}
