'use server'

import { getCurrentUser, getPayloadClient } from '@/lib/auth'
import { getPeople } from '@/lib/people'
import { parsePersonFields, text } from '@/lib/personFields'
import { buildRelations } from '@/lib/tree/relations'

/**
 * Écritures publiques du site : inscription et ajout d'une personne.
 *
 * Elles passent par ici plutôt que par l'API Payload pour que les données soient validées
 * et limitées, tandis que la création directe de comptes ou de membres reste réservée aux admins.
 */

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string }
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

const HOUR = 60 * 60 * 1000
const MAX_SIGNUPS_PER_HOUR = 40
const MAX_ADDS_PER_DAY = 25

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
// Ajout et modification d'une personne
// ---------------------------------------------------------------------------------------------
export type Relation = 'child' | 'partner' | 'parent' | 'sibling' | 'first'

const num = (id: string) => Number(id)
const uniq = (ids: string[]) => [...new Set(ids.filter(Boolean))]

export async function addPerson(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser()
  if (!user) return fail('Connectez-vous pour ajouter une personne.')

  const relation = String(formData.get('relation') ?? '') as Relation
  if (!['child', 'partner', 'parent', 'sibling', 'first'].includes(relation)) return fail('Lien de parenté inconnu.')

  const parsed = parsePersonFields(formData, 'create')
  if (!parsed.ok) return fail(parsed.error)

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

  const { byId, tree } = await getPeople()
  const rel = buildRelations(tree)
  const data: Record<string, unknown> = { ...parsed.data, createdBy: user.id }
  /** Étapes à exécuter une fois la personne créée (liaisons automatiques avec le conjoint, etc.). */
  const steps: ((newId: number) => Promise<void>)[] = []

  if (relation === 'first') {
    if (tree.length > 0) return fail("L'arbre a déjà des membres : ajoutez la personne depuis la fiche d'un proche.")
  } else {
    const anchor = byId.get(String(formData.get('anchor') ?? ''))
    if (!anchor) return fail("La personne de départ n'existe plus.")
    const aId = anchor.id
    const aParents = rel.parents.get(aId) ?? []

    if (relation === 'child') {
      // Enfant de X : il devient automatiquement l'enfant de son conjoint (choix proposé s'il y en a plusieurs).
      const partners = [...(rel.partners.get(aId) ?? [])]
      const raw = formData.get('otherParent')
      const other = raw === null ? (partners.length === 1 ? partners[0] : '') : String(raw)
      if (other && !partners.includes(other)) return fail("L'autre parent doit être un conjoint de cette personne.")
      data.parents = other ? [num(aId), num(other)] : [num(aId)]
    }

    if (relation === 'partner') {
      data.partners = [num(aId)]
      // Les enfants de X qui n'ont pas d'autre parent deviennent aussi ceux du nouveau conjoint.
      if (formData.get('adoptChildren') === 'on') {
        const kids = (rel.children.get(aId) ?? []).filter((c) => (rel.parents.get(c)?.length ?? 0) === 1)
        steps.push(async (newId) => {
          for (const kid of kids) {
            await payload.update({ collection: 'people', id: num(kid), data: { parents: [num(aId), newId] }, overrideAccess: true })
          }
        })
      }
    }

    if (relation === 'parent') {
      if (aParents.length >= 2) return fail('Cette personne a déjà ses deux parents.')
      if (aParents.length === 1) {
        // Second parent : il devient le conjoint du premier, et tous leurs enfants « à parent unique » deviennent aussi les siens.
        const q = aParents[0]
        data.partners = [num(q)]
        const kids = (rel.children.get(q) ?? []).filter((c) => (rel.parents.get(c)?.length ?? 0) === 1)
        steps.push(async (newId) => {
          for (const kid of kids) {
            await payload.update({ collection: 'people', id: num(kid), data: { parents: [num(q), newId] }, overrideAccess: true })
          }
        })
      } else {
        steps.push(async (newId) => {
          await payload.update({ collection: 'people', id: num(aId), data: { parents: [newId] }, overrideAccess: true })
        })
      }
    }

    if (relation === 'sibling') {
      if (aParents.length > 0) {
        data.parents = aParents.map(num)
      } else {
        // Sans parent connu, on crée un parent commun (à compléter ensuite) : c'est lui qui relie la fratrie.
        const commonName = text(formData.get('commonParent'), 60)
        if (!commonName) return fail('Indiquez le prénom d’un parent commun : les frères et sœurs sont reliés par leurs parents.')
        try {
          const parent = await payload.create({
            collection: 'people',
            data: { firstName: commonName, lastName: anchor.lastName, createdBy: user.id },
            overrideAccess: true,
          })
          await payload.update({ collection: 'people', id: num(aId), data: { parents: [parent.id] }, overrideAccess: true })
          data.parents = [parent.id]
        } catch (error) {
          payload.logger.error({ err: error, msg: 'Création du parent commun échouée' })
          return fail("L'ajout n'a pas abouti. Réessayez dans un instant.")
        }
      }
    }
  }

  try {
    const created = await payload.create({ collection: 'people', data: data as never, overrideAccess: true })
    for (const step of steps) await step(created.id as number)
    return { ok: true, id: String(created.id) }
  } catch (error) {
    payload.logger.error({ err: error, msg: "Ajout d'une personne échoué" })
    return fail("L'ajout n'a pas abouti. Réessayez dans un instant.")
  }
}

export async function updatePerson(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser()
  if (!user) return fail('Connectez-vous pour modifier une fiche.')

  const parsed = parsePersonFields(formData, 'update')
  if (!parsed.ok) return fail(parsed.error)

  const { byId, tree } = await getPeople()
  const id = String(formData.get('personId') ?? '')
  if (!byId.has(id)) return fail("Cette personne n'existe plus.")
  const rel = buildRelations(tree)

  const parents = uniq(formData.getAll('parent').map(String)).filter((x) => x !== id)
  const partners = uniq(formData.getAll('partner').map(String)).filter((x) => x !== id)
  if (parents.length > 2) return fail('Une personne a deux parents au maximum.')
  if ([...parents, ...partners].some((x) => !byId.has(x))) return fail("Une des personnes choisies n'existe plus.")
  if (parents.some((p) => partners.includes(p))) return fail('Un parent ne peut pas aussi être conjoint·e.')

  // Pas de boucle : un parent ne peut pas être un descendant de la personne.
  const descendants = new Set<string>()
  const stack = [...(rel.children.get(id) ?? [])]
  while (stack.length) {
    const next = stack.pop()!
    if (descendants.has(next)) continue
    descendants.add(next)
    stack.push(...(rel.children.get(next) ?? []))
  }
  if (parents.some((p) => descendants.has(p))) return fail('Un parent ne peut pas être un descendant de cette personne.')

  const payload = await getPayloadClient()
  try {
    await payload.update({
      collection: 'people',
      id: num(id),
      data: { ...parsed.data, parents: parents.map(num), partners: partners.map(num) } as never,
      overrideAccess: true,
    })
    // Un lien de couple se saisit d'un seul côté : si on retire un·e conjoint·e ici, on retire aussi le lien enregistré chez l'autre.
    for (const other of tree) {
      if (other.partnerIds.includes(id) && !partners.includes(other.id)) {
        await payload.update({
          collection: 'people',
          id: num(other.id),
          data: { partners: other.partnerIds.filter((x) => x !== id).map(num) } as never,
          overrideAccess: true,
        })
      }
    }
  } catch (error) {
    payload.logger.error({ err: error, msg: "Modification d'une personne échouée" })
    return fail("L'enregistrement n'a pas abouti. Réessayez dans un instant.")
  }
  return { ok: true, id }
}
