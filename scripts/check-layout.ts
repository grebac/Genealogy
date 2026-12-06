/**
 * Vérifie les invariants de la mise en page sur la famille de démo, y compris tous les replis possibles.
 *   npm run check:layout
 */
import { DEMO } from './demo-family'
import { buildTreeLayout, METRICS } from '../src/lib/tree/layout'
import type { TreePerson } from '../src/lib/tree/types'

const people: TreePerson[] = DEMO.map((d) => ({
  id: d.key,
  firstName: d.firstName,
  lastName: d.lastName ?? 'Amrani',
  gender: d.gender,
  birthYear: d.birth ?? null,
  deathYear: d.death ?? null,
  birthTime: d.birth ? Date.UTC(d.birth, 0, 1) : null,
  order: null,
  photo: null,
  thumb: null,
  parentIds: d.parents ?? [],
  partnerIds: d.partners ?? [],
}))

let failures = 0
const check = (ok: boolean, message: string) => {
  if (!ok) {
    failures++
    console.error('  ✗', message)
  }
}

const verify = (label: string, collapsed: Set<string>) => {
  const layout = buildTreeLayout(people, { collapsed })
  const { cardW, cardH } = METRICS

  // 1. Pas de chevauchement dans une même rangée
  const rows = new Map<number, typeof layout.cards>()
  for (const c of layout.cards) rows.set(c.y, [...(rows.get(c.y) ?? []), c])
  for (const [y, row] of rows) {
    const s = [...row].sort((a, b) => a.x - b.x)
    for (let i = 1; i < s.length; i++) check(s[i].x >= s[i - 1].x + cardW, `${label}: chevauchement rangée y=${y} (${s[i - 1].key} / ${s[i].key})`)
  }
  // 2. Tout reste dans le cadre
  for (const c of layout.cards) {
    check(c.x >= 0 && c.x + cardW <= layout.width, `${label}: ${c.key} hors cadre en largeur`)
    check(c.y + cardH <= layout.height, `${label}: ${c.key} hors cadre en hauteur`)
  }
  // 3. Une seule carte « réelle » par personne (sauf si la branche est repliée)
  const real = new Map<string, number>()
  for (const c of layout.cards) if (!c.alias) real.set(c.personId, (real.get(c.personId) ?? 0) + 1)
  for (const [id, n] of real) check(n === 1, `${label}: ${id} dessiné ${n} fois`)
  if (collapsed.size === 0) {
    check(real.size === people.length, `${label}: ${real.size}/${people.length} personnes dessinées`)
    const aliases = layout.cards.filter((c) => c.alias).map((c) => c.personId)
    check(aliases.length === 1 && ['mehdi', 'imane'].includes(aliases[0]), `${label}: alias attendu pour le mariage entre cousins, obtenu [${aliases}]`)
    // Chaque personne qui a des parents est reliée à eux : 14 enfants dans la démo
    const withParents = people.filter((p) => p.parentIds.length).length
    check(layout.links.length === withParents, `${label}: ${layout.links.length} liens pour ${withParents} enfants`)
  }
  // 4. Un enfant est toujours plus bas que ses parents
  const yOf = new Map(layout.cards.filter((c) => !c.alias).map((c) => [c.personId, c.y]))
  for (const p of people) for (const parent of p.parentIds) {
    if (yOf.has(p.id) && yOf.has(parent)) check(yOf.get(p.id)! > yOf.get(parent)!, `${label}: ${p.id} pas sous ${parent}`)
  }
  return layout
}

const full = verify('déplié', new Set())
console.log(`déplié : ${full.cards.length} cartes, ${full.links.length} liens, ${full.couples.length} couples, ${full.toggles.length} boutons, ${Math.round(full.width)}×${Math.round(full.height)} px`)
console.log('branches :', full.branches.map((b) => b.personId).join(', '))

// Tous les replis possibles (un bouton à la fois, puis tous ensemble)
for (const t of full.toggles) verify(`replié ${t.key}`, new Set([t.key]))
verify('tout replié', new Set(full.toggles.map((t) => t.key)))

// Cas limites : vide, une seule personne, données incohérentes (cycle, auto-référence, parent inconnu)
check(buildTreeLayout([]).cards.length === 0, 'arbre vide')
const solo = buildTreeLayout([people[0]])
check(solo.cards.length === 1, 'une seule personne')
const broken: TreePerson[] = [
  { ...people[0], id: 'a', parentIds: ['b', 'a', 'ghost'], partnerIds: ['a', 'ghost'] },
  { ...people[1], id: 'b', parentIds: ['a'], partnerIds: [] },
  { ...people[2], id: 'c', parentIds: ['c'], partnerIds: ['a'] },
]
const cyc = buildTreeLayout(broken)
check(new Set(cyc.cards.filter((c) => !c.alias).map((c) => c.personId)).size === 3, 'données cycliques : tout le monde doit apparaître')

console.log(failures === 0 ? '\n✔ mise en page OK' : `\n✘ ${failures} problème(s)`)
process.exit(failures === 0 ? 0 : 1)
