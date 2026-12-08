'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { addPerson, updatePerson, type Relation } from '@/app/(frontend)/actions'
import { uploadPortrait } from '@/lib/uploadPortrait'

import { PhotoCropper } from './PhotoCropper'

/**
 * Formulaire unique pour créer et modifier une personne : toutes les informations se saisissent ici.
 * Création : la photo se cadre dans l'arche, puis on revient sur l'arbre, centré sur la personne.
 * Modification : parents et conjoints se choisissent dans la liste des membres.
 */

export type PlaceValues = { place: string; province: string; region: string; country: string; lat: string; lng: string }
export type PersonValues = {
  firstName: string
  lastName: string
  gender: string
  birthDate: string
  deathDate: string
  birth: PlaceValues
  origin: PlaceValues
  residence: PlaceValues
  occupation: string
  workplace: string
  activityDescription: string
}
export type Option = { id: string; name: string }

export const emptyPlace: PlaceValues = { place: '', province: '', region: '', country: '', lat: '', lng: '' }
export const emptyValues: PersonValues = {
  firstName: '',
  lastName: '',
  gender: '',
  birthDate: '',
  deathDate: '',
  birth: emptyPlace,
  origin: emptyPlace,
  residence: emptyPlace,
  occupation: '',
  workplace: '',
  activityDescription: '',
}

type CreateProps = {
  mode: 'create'
  relation: Relation
  anchorId: string
  values: PersonValues
  /** Conjoints de la personne de départ (pour choisir l'autre parent d'un enfant). */
  partnerOptions: Option[]
  /** Enfants de la personne de départ qui n'ont qu'un parent (ajout d'un·e conjoint·e). */
  adoptCount: number
  adoptName: string
  /** Frère ou sœur d'une personne sans parent connu : il faut en créer un. */
  needsCommonParent: boolean
  /** Phrase expliquant ce qui sera relié automatiquement. */
  note?: string
}
type UpdateProps = {
  mode: 'update'
  personId: string
  values: PersonValues
  everyone: Option[]
  parentIds: string[]
  partnerIds: string[]
}
type Props = CreateProps | UpdateProps

const label = 'flex flex-col gap-2 text-[15px] font-semibold'
const hint = 'text-sm font-normal text-ink-soft'
const optional = <span className="font-normal text-ink-soft"> (facultatif)</span>

function Section({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section className="flex flex-col gap-5 border-t border-sand pt-7">
      <div>
        <h2 className="font-display text-xl">{title}</h2>
        {note && <p className="mt-1 text-sm text-ink-soft text-pretty">{note}</p>}
      </div>
      {children}
    </section>
  )
}

function PlaceFields({ name, title, note, values }: { name: string; title: string; note: string; values: PlaceValues }) {
  const filled = Object.values(values).some(Boolean)
  const hasGps = Boolean(values.lat || values.lng)
  return (
    <details className="group rounded-2xl border border-line" open={filled}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-ink-soft">{note}</span>
        </span>
        <svg className="shrink-0 transition-transform group-open:rotate-180" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="flex flex-col gap-4 px-4 pb-5 pt-2">
        <label className={label}>
          Ville ou village
          <input className="field" name={`${name}Place`} defaultValue={values.place} maxLength={100} autoComplete="off" />
        </label>
        <label className={label}>
          Province ou préfecture
          <input className="field" name={`${name}Province`} defaultValue={values.province} maxLength={100} autoComplete="off" />
        </label>
        <label className={label}>
          Région
          <input className="field" name={`${name}Region`} defaultValue={values.region} maxLength={100} autoComplete="off" />
        </label>
        <label className={label}>
          Pays
          <input className="field" name={`${name}Country`} defaultValue={values.country} maxLength={100} autoComplete="off" />
        </label>
        <details open={hasGps}>
          <summary className="min-h-11 cursor-pointer py-2 text-[15px] font-semibold text-cedar">Coordonnées GPS</summary>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className={label}>
              Latitude
              <input className="field" name={`${name}Lat`} defaultValue={values.lat} inputMode="decimal" placeholder="32.93" autoComplete="off" />
            </label>
            <label className={label}>
              Longitude
              <input className="field" name={`${name}Lng`} defaultValue={values.lng} inputMode="decimal" placeholder="-5.67" autoComplete="off" />
            </label>
          </div>
          <p className={`${hint} mt-2`}>Les deux ensemble, ou aucune. Servira à la future carte.</p>
        </details>
      </div>
    </details>
  )
}

export function PersonForm(props: Props) {
  const router = useRouter()
  const v = props.values
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const exportRef = useRef<(() => Promise<Blob>) | null>(null)

  const [parentSel, setParentSel] = useState<string[]>(() =>
    props.mode === 'update' ? [props.parentIds[0] ?? '', props.parentIds[1] ?? ''] : [],
  )
  const [partnerSel, setPartnerSel] = useState<string[]>(() =>
    props.mode === 'update' ? (props.partnerIds.length ? props.partnerIds : []) : [],
  )

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const fd = new FormData(e.currentTarget)
      // Les listes vides ne doivent rien envoyer.
      for (const key of ['parent', 'partner']) {
        const kept = fd.getAll(key).filter((x) => x !== '')
        fd.delete(key)
        kept.forEach((x) => fd.append(key, x))
      }

      if (props.mode === 'update') {
        const result = await updatePerson(fd)
        if (!result.ok) {
          setError(result.error)
          return setBusy(false)
        }
        router.push(`/membres/${result.id}`)
        router.refresh()
        return
      }

      const result = await addPerson(fd)
      if (!result.ok) {
        setError(result.error)
        return setBusy(false)
      }
      if (file && exportRef.current) {
        try {
          const name = `${fd.get('firstName') ?? ''} ${fd.get('lastName') ?? ''}`.trim()
          await uploadPortrait(await exportRef.current(), result.id, name)
        } catch (err) {
          // La personne existe déjà : on ne recrée rien, on propose de continuer.
          setCreated(result.id)
          setError(
            `${fd.get('firstName')} a bien été ajouté·e, mais la photo n’a pas pu être envoyée${err instanceof Error && err.message ? ` (${err.message})` : ''}. Vous pourrez la rajouter depuis sa fiche.`,
          )
          return setBusy(false)
        }
      }
      router.push(`/?focus=${result.id}`)
    } catch {
      setError('Enregistrement impossible. Vérifiez votre réseau et réessayez.')
      setBusy(false)
    }
  }

  const create = props.mode === 'create' ? props : null
  const update = props.mode === 'update' ? props : null

  return (
    <form onSubmit={submit} className="mt-8 flex flex-col gap-7" noValidate>
      {create && (
        <>
          <input type="hidden" name="relation" value={create.relation} />
          <input type="hidden" name="anchor" value={create.anchorId} />
        </>
      )}
      {update && <input type="hidden" name="personId" value={update.personId} />}

      <fieldset disabled={busy || Boolean(created)} className="flex min-w-0 flex-col gap-7 border-0 p-0">
        {create?.note && <p className="rounded-2xl bg-paper-deep px-4 py-3 text-[15px] text-pretty">{create.note}</p>}

        {create?.needsCommonParent && (
          <label className={label}>
            Prénom de leur parent commun
            <input className="field" name="commonParent" maxLength={60} autoComplete="off" required />
            <span className={hint}>Aucun parent n’est encore enregistré : il ou elle sera créé·e et relié·e aux deux frères et sœurs. Vous pourrez le compléter ensuite.</span>
          </label>
        )}

        <Section title="Identité">
          <label className={label}>
            Prénom
            <input className="field" name="firstName" defaultValue={v.firstName} maxLength={60} autoComplete="off" required autoFocus={Boolean(create)} />
          </label>
          <label className={label}>
            Nom
            <input className="field" name="lastName" defaultValue={v.lastName} maxLength={60} autoComplete="off" />
            <span className={hint}>Laissez vide pour « Amrani ».</span>
          </label>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[15px] font-semibold">Genre</legend>
            <div className="flex gap-2">
              {[
                ['male', 'Homme'],
                ['female', 'Femme'],
                ['', 'Non précisé'],
              ].map(([value, text]) => (
                <label key={value} className="flex-1">
                  <input type="radio" name="gender" value={value} defaultChecked={value === v.gender} className="peer sr-only" />
                  <span className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-line text-[15px] font-semibold peer-checked:border-cedar peer-checked:bg-cedar peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cedar">
                    {text}
                  </span>
                </label>
              ))}
            </div>
            <span className={hint}>Sert uniquement aux libellés (père, mère, fils, fille…).</span>
          </fieldset>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className={label}>
              <span>Naissance{optional}</span>
              <input className="field" name="birthDate" defaultValue={v.birthDate} inputMode="numeric" placeholder="1962 ou 14/03/1962" maxLength={10} autoComplete="off" />
            </label>
            <label className={label}>
              <span>Décès{optional}</span>
              <input className="field" name="deathDate" defaultValue={v.deathDate} inputMode="numeric" placeholder="2015 ou 02/11/2015" maxLength={10} autoComplete="off" />
            </label>
          </div>
          <p className={`${hint} -mt-2`}>Si vous ne connaissez que l’année, écrivez-la seule : seule l’année sera affichée.</p>
        </Section>

        {create && (
          <Section title="Photo" note="Facultatif. Vous pourrez aussi l’ajouter ou la changer plus tard.">
            {file ? (
              <div className="flex flex-col items-center gap-4">
                <PhotoCropper file={file} exportRef={exportRef} disabled={busy} />
                <p className="text-center text-sm text-ink-soft text-pretty">Glissez la photo pour la cadrer, zoomez avec le curseur ou en pinçant.</p>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    setFile(null)
                    if (fileInput.current) fileInput.current.value = ''
                  }}
                >
                  Retirer la photo
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-quiet" onClick={() => fileInput.current?.click()}>
                Choisir une photo
              </button>
            )}
            <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Section>
        )}

        <Section title="Lieux" note="Trois lieux distincts : on ne suppose jamais qu’ils sont identiques.">
          <div className="flex flex-col gap-3">
            <PlaceFields name="origin" title="Origine de la famille" note="Village ou région d’où vient la famille" values={v.origin} />
            <PlaceFields name="birth" title="Lieu de naissance" note="Où la personne est née" values={v.birth} />
            <PlaceFields name="residence" title="Résidence" note="Où elle vit (ou vivait en dernier)" values={v.residence} />
          </div>
        </Section>

        <Section title="Activité">
          <label className={label}>
            <span>Métier{optional}</span>
            <input className="field" name="occupation" defaultValue={v.occupation} maxLength={100} autoComplete="off" />
          </label>
          <label className={label}>
            <span>Lieu de travail{optional}</span>
            <input className="field" name="workplace" defaultValue={v.workplace} maxLength={120} autoComplete="off" />
          </label>
          <label className={label}>
            <span>Description{optional}</span>
            <textarea className="field !min-h-32 !py-3" name="activityDescription" defaultValue={v.activityDescription} maxLength={800} rows={4} />
          </label>
        </Section>

        {create && create.relation === 'child' && create.partnerOptions.length > 0 && (
          <Section title="Autre parent">
            <label className={label}>
              <span className="sr-only">Autre parent</span>
              <select className="field" name="otherParent" defaultValue={create.partnerOptions.length === 1 ? create.partnerOptions[0].id : ''}>
                <option value="">Non renseigné</option>
                {create.partnerOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className={hint}>L’enfant est relié aux deux parents.</span>
            </label>
          </Section>
        )}

        {create && create.relation === 'partner' && create.adoptCount > 0 && (
          <Section title="Enfants">
            <label className="flex cursor-pointer items-start gap-3 text-[15px]">
              <input type="checkbox" name="adoptChildren" defaultChecked className="mt-0.5 size-6 shrink-0 accent-[var(--color-cedar)]" />
              <span className="text-pretty">
                {create.adoptCount === 1 ? 'Le seul enfant' : `Les ${create.adoptCount} enfants`} de <strong>{create.adoptName}</strong> sans second parent
                {create.adoptCount === 1 ? ' devient aussi son enfant' : ' deviennent aussi ses enfants'}.
              </span>
            </label>
          </Section>
        )}

        {update && (
          <Section title="Famille" note="Les frères et sœurs et les enfants se déduisent des parents : pour ajouter un enfant, ouvrez sa fiche.">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-[15px] font-semibold">Parents (deux au maximum)</legend>
              {[0, 1].map((i) => (
                <select
                  key={i}
                  className="field"
                  name="parent"
                  aria-label={`Parent ${i + 1}`}
                  value={parentSel[i] ?? ''}
                  onChange={(e) => setParentSel((s) => s.map((x, j) => (j === i ? e.target.value : x)))}
                >
                  <option value="">{i === 0 ? 'Aucun parent renseigné' : 'Second parent non renseigné'}</option>
                  {update.everyone
                    .filter((p) => p.id === parentSel[i] || !parentSel.includes(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              ))}
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-[15px] font-semibold">Conjoint·e·s</legend>
              {partnerSel.map((id, i) => (
                <div key={i} className="flex gap-2">
                  <select
                    className="field"
                    name="partner"
                    aria-label={`Conjoint·e ${i + 1}`}
                    value={id}
                    onChange={(e) => setPartnerSel((s) => s.map((x, j) => (j === i ? e.target.value : x)))}
                  >
                    <option value="">Choisir…</option>
                    {update.everyone
                      .filter((p) => p.id === id || !partnerSel.includes(p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-quiet !min-h-[50px] !px-4"
                    aria-label={`Retirer le conjoint ${i + 1}`}
                    onClick={() => setPartnerSel((s) => s.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-quiet self-start" onClick={() => setPartnerSel((s) => [...s, ''])}>
                + Ajouter un·e conjoint·e
              </button>
              <p className={hint}>Deux parents d’un même enfant sont toujours affichés comme un couple.</p>
            </fieldset>
          </Section>
        )}
      </fieldset>

      <p role="alert" className="min-h-5 text-sm text-danger text-pretty">
        {error}
      </p>

      {created ? (
        <div className="flex flex-col gap-3">
          <Link href={`/?focus=${created}`} className="btn btn-primary">
            Voir dans l’arbre
          </Link>
          <Link href={`/membres/${created}`} className="btn btn-quiet">
            Ouvrir sa fiche
          </Link>
        </div>
      ) : (
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? (update ? 'Enregistrement…' : 'Ajout en cours…') : update ? 'Enregistrer les modifications' : 'Ajouter à l’arbre'}
        </button>
      )}
    </form>
  )
}
