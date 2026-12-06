import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'

import { isAdmin, isAdminField, isAdminOrSelf } from '../lib/access'

/** Le tout premier compte créé (via /admin) devient administrateur. */
const firstUserIsAdmin: CollectionBeforeChangeHook = async ({ data, operation, req }) => {
  if (operation !== 'create') return data
  const { totalDocs } = await req.payload.count({
    collection: 'users',
    overrideAccess: true,
    req,
  })
  if (totalDocs === 0) data.role = 'admin'
  return data
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Utilisateur', plural: 'Utilisateurs' },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'role'],
    group: 'Administration',
    description:
      "Comptes de la famille. Un compte « Membre de la famille » peut consulter l'arbre et ajouter des photos.",
  },
  auth: {
    tokenExpiration: 60 * 60 * 24 * 30, // 30 jours : on ne veut pas redemander le mot de passe à tata chaque semaine
    maxLoginAttempts: 8,
    lockTime: 10 * 60 * 1000,
  },
  access: {
    admin: ({ req }) => req.user?.role === 'admin',
    read: isAdminOrSelf,
    create: isAdmin,
    update: isAdminOrSelf,
    delete: isAdmin,
  },
  hooks: { beforeChange: [firstUserIsAdmin] },
  fields: [
    { name: 'name', type: 'text', label: 'Nom affiché' },
    {
      name: 'role',
      type: 'select',
      label: 'Rôle',
      required: true,
      defaultValue: 'family',
      options: [
        { label: 'Membre de la famille (consulte et ajoute des photos)', value: 'family' },
        { label: 'Administrateur', value: 'admin' },
      ],
      // Empêche un membre de s'octroyer le rôle admin.
      access: { create: isAdminField, update: isAdminField },
    },
  ],
}
