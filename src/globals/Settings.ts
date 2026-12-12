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
    {
      name: 'startPerson',
      type: 'relationship',
      relationTo: 'people',
      label: "Couple affiché au départ",
      admin: {
        description:
          "Choisissez l'un des deux membres du couple : l'arbre s'ouvre centré sur ce couple. Vide : l'arbre s'ouvre sur le premier ancêtre.",
      },
    },
    {
      name: 'initialZoom',
      type: 'number',
      label: 'Zoom au départ (%)',
      defaultValue: 100,
      min: 30,
      max: 200,
      admin: {
        step: 5,
        description:
          "100 % = cartes à leur taille de lecture normale. Moins : on voit plus large. Plus : on voit de plus près. S'applique aussi au bouton « Revenir au départ ».",
      },
    },
  ],
}
