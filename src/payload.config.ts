import { postgresAdapter } from '@payloadcms/db-postgres'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import { fr } from '@payloadcms/translations/languages/fr'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { Media } from './collections/Media'
import { People } from './collections/People'
import { Users } from './collections/Users'
import { Settings } from './globals/Settings'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const isProd = process.env.NODE_ENV === 'production'

/**
 * Origines autorisées à utiliser le cookie de session (protection CSRF de Payload).
 * En production : NEXT_PUBLIC_SERVER_URL (ton domaine) + les URLs fournies automatiquement par Vercel.
 */
const trim = (url: string) => url.replace(/\/$/, '')
const allowedOrigins = [
  process.env.NEXT_PUBLIC_SERVER_URL && trim(process.env.NEXT_PUBLIC_SERVER_URL),
  process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
  process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`,
  process.env.VERCEL_BRANCH_URL && `https://${process.env.VERCEL_BRANCH_URL}`,
  !isProd && 'http://localhost:3000',
  !isProd && 'http://127.0.0.1:3000',
].filter((origin): origin is string => Boolean(origin))

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: { titleSuffix: ' — Famille Amrani' },
  },
  i18n: { supportedLanguages: { fr }, fallbackLanguage: 'fr' },
  collections: [People, Media, Users],
  globals: [Settings],
  csrf: allowedOrigins,
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URL || '', max: 5 },
    // En dev, Payload synchronise le schéma automatiquement. En production : migrations (`npm run build:vercel`).
  }),
  sharp,
  plugins: [
    vercelBlobStorage({
      // Sans token (développement local), les images restent dans ./.media
      enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      token: process.env.BLOB_READ_WRITE_TOKEN,
      collections: { media: true },
      // Envoi direct navigateur → Blob : contourne la limite de 4,5 Mo des fonctions Vercel (photos de téléphone).
      clientUploads: true,
      // Même schéma de base en local et en production (important pour les migrations).
      alwaysInsertFields: true,
    }),
  ],
})
