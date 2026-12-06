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
      defaultValue: false,
      admin: {
        description:
          "Décoché (recommandé) : une connexion est demandée pour voir l'arbre. Coché : toute personne ayant le lien peut le consulter. Dans les deux cas, seuls les comptes connectés peuvent ajouter des photos.",
      },
    },
  ],
}
