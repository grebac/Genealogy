import type { GlobalConfig } from 'payload'

import { isAdmin } from '../lib/access'

export const Settings: GlobalConfig = {
  slug: 'settings',
  label: 'Réglages du site',
  admin: { group: 'Administration' },
  access: {
    // Lu côté serveur avec overrideAccess ; seul un admin le voit ou le modifie dans l'API.
    read: isAdmin,
    update: isAdmin,
  },
  fields: [
    {
      name: 'siteTitle',
      type: 'text',
      label: 'Titre du site',
      defaultValue: 'Famille Amrani',
      required: true,
    },
    {
      name: 'tagline',
      type: 'text',
      label: 'Sous-titre',
      defaultValue: 'Notre histoire, de branche en branche',
    },
    {
      name: 'publicTree',
      type: 'checkbox',
      label: 'Arbre public',
      defaultValue: true,
      admin: {
        description:
          "Coché : toute personne ayant le lien peut consulter l'arbre. Décoché : une connexion est demandée. Dans les deux cas, il faut un compte pour ajouter des personnes ou des photos.",
      },
    },
  ],
}
