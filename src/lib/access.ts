import type { Access, FieldAccess } from 'payload'

/**
 * Règles d'accès centralisées.
 *
 * Deux rôles :
 *  - `admin`  : tout (créer/modifier/supprimer des membres, gérer les comptes, réglages).
 *  - `family` : consulter l'arbre et ajouter / remplacer des photos. Rien d'autre.
 *
 * La consultation publique (sans compte) se règle dans l'admin : Réglages du site → « Arbre public ».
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
