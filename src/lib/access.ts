import type { Access, FieldAccess } from 'payload'

/**
 * Règles d'accès centralisées.
 *
 * Trois niveaux :
 *  - visiteur : consulte l'arbre (si « Arbre public » est coché). Aucune écriture.
 *  - `family` (inscrit) : ajoute des personnes et des photos depuis le site. Modifie et supprime rien d'autre.
 *  - `admin`  : tout (modifier / supprimer des membres, gérer les comptes, réglages).
 *
 * L'inscription et l'ajout de personnes passent par des actions serveur (`app/(frontend)/actions.ts`),
 * qui valident les données : la création directe via l'API reste réservée aux administrateurs.
 */

export const isAdmin: Access = ({ req }) => req.user?.role === 'admin'

export const isLoggedIn: Access = ({ req }) => Boolean(req.user)

export const isAdminOrSelf: Access = ({ req }) => {
  if (req.user?.role === 'admin') return true
  if (req.user) return { id: { equals: req.user.id } }
  return false
}

export const isAdminField: FieldAccess = ({ req }) => req.user?.role === 'admin'

/** Lecture de l'arbre : tout compte connecté, ou tout le monde si l'arbre est public. */
export const canViewTree: Access = async ({ req }) => {
  if (req.user) return true
  const settings = await req.payload.findGlobal({
    slug: 'settings',
    depth: 0,
    overrideAccess: true,
  })
  return Boolean(settings?.publicTree)
}
