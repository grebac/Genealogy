import { cache } from 'react'

import type { Media, Person } from '@/payload-types'

import { getPayloadClient } from './auth'
import type { TreePerson } from './tree/types'

export type Place = {
  place: string | null
  province: string | null
  region: string | null
  country: string | null
  latitude: number | null
  longitude: number | null
}

/** Tout ce que la page individuelle affiche. Étend la projection légère utilisée par l'arbre. */
export type PersonRecord = TreePerson & {
  fullName: string
  birthDate: string | null
  deathDate: string | null
  datesYearOnly: boolean
  portrait: string | null
  alt: string | null
  birth: Place | null
  origin: Place | null
  residence: Place | null
  occupation: string | null
  workplace: string | null
  activityDescription: string | null
}

const clean = (value?: string | null) => value?.trim() || null

const toPlace = (group?: Person['birth']): Place | null => {
  if (!group) return null
  const place: Place = {
    place: clean(group.place),
    province: clean(group.province),
    region: clean(group.region),
    country: clean(group.country),
    latitude: group.latitude ?? null,
    longitude: group.longitude ?? null,
  }
  return place.place || place.province || place.region || place.country ? place : null
}

const idOf = (value: unknown): string | null => {
  if (value && typeof value === 'object' && 'id' in value) return String((value as { id: number | string }).id)
  if (typeof value === 'number' || typeof value === 'string') return String(value)
  return null
}

const yearOf = (iso?: string | null) => (iso ? new Date(iso).getUTCFullYear() : null)

/** Toutes les personnes, une seule fois par requête (une famille tient largement en mémoire). */
export const getPeople = cache(async () => {
  const payload = await getPayloadClient()
  const [people, media] = await Promise.all([
    payload.find({ collection: 'people', pagination: false, depth: 0, sort: 'fullName' }),
    payload.find({ collection: 'media', pagination: false, depth: 0 }),
  ])
  const mediaById = new Map<number, Media>(media.docs.map((m) => [m.id, m]))

  const records: PersonRecord[] = people.docs.map((doc) => {
    const photo = typeof doc.photo === 'number' ? mediaById.get(doc.photo) : undefined
    const sizes = photo?.sizes
    return {
      id: String(doc.id),
      firstName: doc.firstName,
      lastName: doc.lastName ?? '',
      fullName: doc.fullName || doc.firstName,
      gender: doc.gender ?? null,
      birthDate: doc.birthDate ?? null,
      deathDate: doc.deathDate ?? null,
      birthYear: yearOf(doc.birthDate),
      deathYear: yearOf(doc.deathDate),
      birthTime: doc.birthDate ? new Date(doc.birthDate).getTime() : null,
      datesYearOnly: Boolean(doc.datesYearOnly),
      order: doc.order ?? null,
      photo: sizes?.card?.url ?? photo?.url ?? null,
      thumb: sizes?.thumb?.url ?? photo?.url ?? null,
      portrait: sizes?.portrait?.url ?? photo?.url ?? null,
      alt: clean(photo?.alt),
      parentIds: (doc.parents ?? []).map(idOf).filter((x): x is string => x !== null),
      partnerIds: (doc.partners ?? []).map(idOf).filter((x): x is string => x !== null),
      birth: toPlace(doc.birth),
      origin: toPlace(doc.origin),
      residence: toPlace(doc.residence),
      occupation: clean(doc.occupation),
      workplace: clean(doc.workplace),
      activityDescription: clean(doc.activityDescription),
    }
  })

  // Ce qui part au navigateur pour dessiner l'arbre : le strict nécessaire.
  const tree: TreePerson[] = records.map((r) => ({
    id: r.id,
    firstName: r.firstName,
    lastName: r.lastName,
    gender: r.gender,
    birthYear: r.birthYear,
    deathYear: r.deathYear,
    birthTime: r.birthTime,
    order: r.order,
    photo: r.photo,
    thumb: r.thumb,
    parentIds: r.parentIds,
    partnerIds: r.partnerIds,
  }))

  return { records, tree, byId: new Map(records.map((r) => [r.id, r])) }
})
