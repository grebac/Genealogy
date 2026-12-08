import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { PersonForm, emptyPlace, type PersonValues, type PlaceValues } from '@/components/PersonForm'
import { getCurrentUser } from '@/lib/auth'
import { dateInputValue } from '@/lib/format'
import { getPeople, type Place } from '@/lib/people'

type Props = { params: Promise<{ id: string }> }

export const metadata: Metadata = { title: 'Modifier une personne' }

const placeValues = (p: Place | null): PlaceValues =>
  p
    ? {
        place: p.place ?? '',
        province: p.province ?? '',
        region: p.region ?? '',
        country: p.country ?? '',
        lat: p.latitude != null ? String(p.latitude) : '',
        lng: p.longitude != null ? String(p.longitude) : '',
      }
    : emptyPlace

export default async function EditPersonPage({ params }: Props) {
  const { id } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/connexion?redirect=${encodeURIComponent(`/membres/${id}/modifier`)}`)

  const { byId, records } = await getPeople()
  const person = byId.get(id)
  if (!person) notFound()

  const values: PersonValues = {
    firstName: person.firstName,
    lastName: person.lastName,
    gender: person.gender ?? '',
    birthDate: dateInputValue(person.birthDate, person.datesYearOnly),
    deathDate: dateInputValue(person.deathDate, person.datesYearOnly),
    birth: placeValues(person.birth),
    origin: placeValues(person.origin),
    residence: placeValues(person.residence),
    occupation: person.occupation ?? '',
    workplace: person.workplace ?? '',
    activityDescription: person.activityDescription ?? '',
  }

  // Conjoints enregistrés, d'un côté ou de l'autre (le lien est saisi d'un seul côté).
  const partnerIds = [
    ...new Set([...person.partnerIds, ...records.filter((r) => r.partnerIds.includes(id)).map((r) => r.id)]),
  ].filter((x) => byId.has(x))

  const everyone = records
    .filter((r) => r.id !== id)
    .map((r) => ({ id: r.id, name: r.birthYear ? `${r.fullName} (${r.birthYear})` : r.fullName }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))

  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-5 pb-24 pt-5">
      <Link href={`/membres/${id}`} className="btn btn-quiet !min-h-11 self-start !px-4 !text-[15px]" aria-label="Annuler et revenir à la fiche">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Annuler
      </Link>

      <h1 className="mt-8 font-display text-3xl text-balance">Modifier {person.fullName}</h1>

      <PersonForm
        mode="update"
        personId={id}
        values={values}
        everyone={everyone}
        parentIds={person.parentIds.filter((x) => byId.has(x))}
        partnerIds={partnerIds}
      />
    </main>
  )
}
