'use server'

import { getCurrentUser, getPayloadClient } from '@/lib/auth'
import type { Person } from '@/payload-types'

/**
 * Écritures publiques du site : inscription et ajout d'une personne.
 *
 * Elles passent par ici plutôt que par l'API Payload pour que les données soient validées
 * et limitées, tandis que la création directe de comptes ou de membres reste réservée aux admins.
 */

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string }
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

const text = (value: FormDataEntryValue | null, max: number) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, max)

const HOUR = 60 * 60 * 1000
const MAX_SIGNUPS_PER_HOUR = 40
const MAX_ADDS_PER_DAY = 400

// ---------------------------------------------------------------------------------------------
// Inscription
// ---------------------------------------------------------------------------------------------
export async function signUp(formData: FormData): Promise<ActionResult> {
  // Piège à robots : ce champ est invisible pour une vraie personne.
  if (text(formData.get('website'), 100)) return fail('Inscription impossible.')

  const name = text(formData.get('name'), 80)
  const email = text(formData.get('email'), 200).toLowerCase()
  const password = String(formData.get('password') ?? '')

  if (!name) return fail('Indiquez votre nom.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('Cette adresse e-mail ne semble pas valide.')
  if (password.length < 8) return fail('Le mot de passe doit faire au moins 8 caractères.')
  if (password.length > 128) return fail('Le mot de passe est trop long (128 caractères maximum).')

  const payload = await getPayloadClient()

  // Tant qu'aucun compte n'existe, le premier devient administrateur : cela se fait dans /admin, jamais ici.
  const { totalDocs: users } = await payload.count({ collection: 'users', overrideAccess: true })
  if (users === 0) return fail("Le site n'est pas encore prêt : l'administrateur doit d'abord créer son compte.")

  const { totalDocs: recent } = await payload.count({
    collection: 'users',
    overrideAccess: true,
    where: { createdAt: { greater_than: new Date(Date.now() - HOUR).toISOString() } },
  })
  if (recent >= MAX_SIGNUPS_PER_HOUR) return fail('Beaucoup d’inscriptions en ce moment. Réessayez dans une heure.')

  const existing = await payload.count({
    collection: 'users',
    overrideAccess: true,
    where: { email: { equals: email } },
  })
  if (existing.totalDocs > 0) return fail('Un compte existe déjà avec cette adresse. Connectez-vous plutôt.')

  try {
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: { email, password, name, role: 'family' },
    })
  } catch (error) {
    payload.logger.error({ err: error, msg: 'Inscription échouée' })
    return fail("L'inscription n'a pas abouti. Réessayez dans un instant.")
  }
  return { ok: true }
}

// ---------------------------------------------------------------------------------------------
// Ajout d'une personne
// ---------------------------------------------------------------------------------------------
export type Relation = 'child' | 'partner' | 'parent' | 'sibling' | 'first'

const toId = (value: unknown): number | string | null => {
  if (value && typeof value === 'object' && 'id' in value) return (value as { id: number | string }).id
  if (typeof value === 'number' || typeof value === 'string') return value
  return null
}

export async function addPerson(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser()
  if (!user) return fail('Connectez-vous pour ajouter une personne.')

  const relation = String(formData.get('relation') ?? '') as Relation
  if (!['child', 'partner', 'parent', 'sibling', 'first'].includes(relation)) return fail('Lien de parenté inconnu.')

  const firstName = text(formData.get('firstName'), 60)
  const lastName = text(formData.get('lastName'), 60)
  if (!firstName) return fail('Indiquez au moins un prénom.')

  const genderRaw = String(formData.get('gender') ?? '')
  const gender = genderRaw === 'male' || genderRaw === 'female' ? genderRaw : undefined

  const yearRaw = text(formData.get('birthYear'), 4)
  const year = yearRaw ? Number(yearRaw) : null
  if (year !== null && (!Number.isInteger(year) || year < 1700 || year > new Date().getUTCFullYear())) {
    return fail("L'année de naissance doit être une année à 4 chiffres, par exemple 1962.")
  }

  const payload = await getPayloadClient()

  if (user.role !== 'admin') {
    const { totalDocs } = await payload.count({
      collection: 'people',
      overrideAccess: true,
      where: {
        and: [
          { createdBy: { equals: user.id } },
          { createdAt: { greater_than: new Date(Date.now() - 24 * HOUR).toISOString() } },
        ],
      },
    })
    if (totalDocs >= MAX_ADDS_PER_DAY) return fail('Vous avez ajouté beaucoup de personnes aujourd’hui. Reprenez demain.')
  }

  const data: Record<string, unknown> = {
    firstName,
    lastName: lastName || undefined, // à défaut : « Amrani » (valeur par défaut de la collection)
    gender,
    createdBy: user.id,
    ...(year ? { birthDate: new Date(Date.UTC(year, 0, 1, 12)).toISOString(), datesYearOnly: true } : {}),
  }

  // Personne de référence (sauf pour la toute première personne de l'arbre)
  let anchor: Person | null = null
  if (relation === 'first') {
    const { totalDocs } = await payload.count({ collection: 'people', overrideAccess: true })
    if (totalDocs > 0) return fail("L'arbre a déjà des membres : ajoutez la personne depuis la fiche d'un proche.")
  } else {
    try {
      anchor = await payload.findByID({ collection: 'people', id: String(formData.get('anchor') ?? ''), depth: 0, overrideAccess: true })
    } catch {
      return fail("La personne de départ n'existe plus.")
    }
  }

  const anchorParents = (anchor?.parents ?? []).map(toId).filter((x): x is number | string => x !== null)

  if (anchor) {
    if (relation === 'child') {
      const parents: (number | string)[] = [anchor.id]
      const other = String(formData.get('otherParent') ?? '')
      if (other && other !== String(anchor.id)) {
        try {
          const o = await payload.findByID({ collection: 'people', id: other, depth: 0, overrideAccess: true })
          parents.push(o.id)
        } catch {
          return fail("L'autre parent n'existe plus.")
        }
      }
      data.parents = parents
    } else if (relation === 'partner') {
      data.partners = [anchor.id]
    } else if (relation === 'sibling') {
      if (anchorParents.length === 0) return fail('Ajoutez d’abord les parents de cette personne : les frères et sœurs en sont déduits.')
      data.parents = anchorParents
    } else if (relation === 'parent') {
      if (anchorParents.length >= 2) return fail('Cette personne a déjà deux parents.')
    }
  }

  let created
  try {
    created = await payload.create({ collection: 'people', data: data as never, overrideAccess: true })
    if (anchor && relation === 'parent') {
      await payload.update({
        collection: 'people',
        id: anchor.id,
        data: { parents: [...anchorParents, created.id] } as never,
        overrideAccess: true,
      })
    }
  } catch (error) {
    payload.logger.error({ err: error, msg: "Ajout d'une personne échoué" })
    return fail("L'ajout n'a pas abouti. Réessayez dans un instant.")
  }

  return { ok: true, id: String(created.id) }
}
