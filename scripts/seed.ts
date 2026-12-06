/**
 * Données de démonstration (famille FICTIVE) pour tester le site en local.
 *
 *   npm run seed            # ajoute la démo si la base est vide
 *   npm run seed -- --reset # efface membres et photos, puis recrée la démo
 *
 * Crée aussi deux comptes de test (voir plus bas). Refuse de tourner en production.
 */
import sharp from 'sharp'

import { DEMO } from './demo-family'

process.loadEnvFile?.('.env')

if (process.env.NODE_ENV === 'production') {
  console.error('Refusé : ne jamais lancer le seed sur la base de production.')
  process.exit(1)
}

const ADMIN = { email: process.env.SEED_ADMIN_EMAIL || 'admin@amrani.test', password: process.env.SEED_PASSWORD || 'amrani-demo-2026' }
const FAMILY = { email: 'famille@amrani.test', password: ADMIN.password }

const iso = (year: number) => new Date(Date.UTC(year, 0, 1, 12)).toISOString()

/** Portrait générique (silhouette sur dégradé) : sert uniquement à tester le rendu avec photo. */
const portrait = (hue: number) =>
  sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1120">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="hsl(${hue} 38% 70%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 32% 46%)"/>
      </linearGradient></defs>
      <rect width="900" height="1120" fill="url(#g)"/>
      <circle cx="450" cy="470" r="150" fill="hsl(${hue} 25% 92% / .85)"/>
      <path d="M130 1120c0-250 150-390 320-390s320 140 320 390z" fill="hsl(${hue} 25% 92% / .85)"/>
    </svg>`),
  )
    .jpeg({ quality: 88 })
    .toBuffer()

async function main() {
  const reset = process.argv.includes('--reset')
  const { getPayload } = await import('payload')
  const { default: config } = await import('../src/payload.config')
  const payload = await getPayload({ config })

  // Comptes de test
  for (const [data, role] of [[ADMIN, 'admin'], [FAMILY, 'family']] as const) {
    const existing = await payload.find({ collection: 'users', where: { email: { equals: data.email } }, limit: 1 })
    if (existing.totalDocs === 0) {
      await payload.create({ collection: 'users', data: { ...data, name: role === 'admin' ? 'Admin démo' : 'Tata démo', role } })
      console.log(`compte créé : ${data.email} (${role})`)
    }
  }

  const existing = await payload.count({ collection: 'people' })
  if (existing.totalDocs > 0) {
    if (!reset) {
      console.log(`${existing.totalDocs} membres déjà présents : rien à faire (utilisez --reset pour repartir de zéro).`)
      process.exit(0)
    }
    await payload.delete({ collection: 'people', where: { id: { exists: true } } })
    await payload.delete({ collection: 'media', where: { id: { exists: true } } })
    console.log('base vidée')
  }

  await payload.updateGlobal({ slug: 'settings', data: { siteTitle: 'Famille Amrani', tagline: 'Notre histoire, de branche en branche', publicTree: false } })

  const ids = new Map<string, number>()
  const place = (p?: { place: string; province?: string; region?: string; country: string }) => (p ? { ...p } : undefined)

  for (const d of DEMO) {
    const created = await payload.create({
      collection: 'people',
      data: {
        firstName: d.firstName,
        lastName: d.lastName ?? 'Amrani',
        gender: d.gender,
        birthDate: d.birth ? iso(d.birth) : undefined,
        deathDate: d.death ? iso(d.death) : undefined,
        datesYearOnly: true,
        birth: place(d.birthPlace),
        origin: place(d.origin),
        residence: place(d.residence),
        occupation: d.occupation,
        activityDescription: d.activityDescription,
      },
    })
    ids.set(d.key, created.id)
  }

  for (const d of DEMO) {
    if (!d.parents?.length && !d.partners?.length) continue
    await payload.update({
      collection: 'people',
      id: ids.get(d.key)!,
      data: {
        parents: (d.parents ?? []).map((k) => ids.get(k)!),
        partners: (d.partners ?? []).map((k) => ids.get(k)!),
      },
    })
  }

  // Quelques portraits (les autres gardent leur avatar à initiales : on voit les deux états)
  const withPhoto: [string, number][] = [['hassan', 35], ['fatima', 330], ['karim', 200], ['leila', 20], ['mehdi', 160], ['samira', 280], ['rania', 50], ['lina', 310]]
  for (const [key, hue] of withPhoto) {
    const data = await portrait(hue)
    const media = await payload.create({
      collection: 'media',
      data: { alt: `Portrait de démonstration` },
      file: { data, mimetype: 'image/jpeg', name: `demo-${key}.jpg`, size: data.length },
    })
    await payload.update({ collection: 'people', id: ids.get(key)!, data: { photo: media.id } })
  }

  console.log(`✔ ${DEMO.length} membres créés (${withPhoto.length} avec portrait)`)
  console.log(`  admin   : ${ADMIN.email} / ${ADMIN.password}`)
  console.log(`  famille : ${FAMILY.email} / ${FAMILY.password}`)
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
