import path from 'path'
import type { CollectionConfig } from 'payload'
import { fileURLToPath } from 'url'

import { canViewTree, isAdmin, isLoggedIn } from '../lib/access'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const webp = (quality: number) => ({ format: 'webp' as const, options: { quality } })

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Photo', plural: 'Photos' },
  admin: {
    group: 'Contenu',
    description: 'Portraits des membres. Ajoutés depuis la page de chaque membre ou ici.',
  },
  access: {
    read: canViewTree,
    create: isLoggedIn,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      label: 'Description (accessibilité)',
      admin: { description: 'Facultatif. Par défaut, le nom du membre est utilisé.' },
    },
  ],
  upload: {
    // Utilisé uniquement en local : sur Vercel, le plugin Blob prend le relais (voir payload.config.ts).
    staticDir: path.resolve(dirname, '../../.media'),
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    // L'original est plafonné et converti : les photos de téléphone font souvent 5 à 12 Mo.
    resizeOptions: { width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true },
    formatOptions: webp(85),
    focalPoint: true, // cadrer le visage depuis l'admin
    adminThumbnail: 'thumb',
    imageSizes: [
      // Carte de l'arbre (96 px affichés, jusqu'à ×1,6 de zoom, écrans 2×)
      { name: 'thumb', width: 240, height: 240, fit: 'cover', formatOptions: webp(80) },
      { name: 'card', width: 480, height: 480, fit: 'cover', formatOptions: webp(80) },
      // Page individuelle
      { name: 'portrait', width: 960, height: 1200, fit: 'cover', formatOptions: webp(82) },
    ],
  },
}
