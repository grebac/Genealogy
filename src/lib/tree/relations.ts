import type { TreePerson } from './types'

export type Relations = {
  /** Parents nettoyés (2 maximum, existants, jamais soi-même). */
  parents: Map<string, string[]>
  /** Partenaires, relation symétrique. Deux parents d'un même enfant sont considérés comme un couple. */
  partners: Map<string, Set<string>>
  /** Enfants, triés (ordre, date de naissance, prénom). */
  children: Map<string, string[]>
}

const nullsLast = (a: number | null, b: number | null) => {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a - b
}

/** Ordre d'affichage entre frères et sœurs : `order`, puis date de naissance, puis prénom. */
export const comparePeople = (a: TreePerson, b: TreePerson): number =>
  nullsLast(a.order, b.order) ||
  nullsLast(a.birthTime, b.birthTime) ||
  a.firstName.localeCompare(b.firstName, 'fr') ||
  a.id.localeCompare(b.id)

export function buildRelations(people: TreePerson[]): Relations {
  const byId = new Map(people.map((p) => [p.id, p]))

  const parents = new Map<string, string[]>()
  for (const p of people) {
    parents.set(
      p.id,
      [...new Set(p.parentIds)].filter((id) => id !== p.id && byId.has(id)).slice(0, 2),
    )
  }

  const partners = new Map<string, Set<string>>(people.map((p) => [p.id, new Set<string>()]))
  const link = (a: string, b: string) => {
    if (a === b || !byId.has(a) || !byId.has(b)) return
    partners.get(a)!.add(b)
    partners.get(b)!.add(a)
  }
  for (const p of people) {
    for (const q of p.partnerIds) link(p.id, q) // saisi d'un seul côté suffit
    const ps = parents.get(p.id)!
    if (ps.length === 2) link(ps[0], ps[1]) // des parents communs = un couple, même sans lien saisi
  }

  const children = new Map<string, string[]>(people.map((p) => [p.id, []]))
  for (const p of [...people].sort(comparePeople)) {
    for (const parent of parents.get(p.id)!) children.get(parent)!.push(p.id)
  }

  return { parents, partners, children }
}

/** Frères et sœurs : personnes partageant au moins un parent. */
export function siblingsOf(id: string, rel: Relations, people: Map<string, TreePerson>): string[] {
  const mine = rel.parents.get(id) ?? []
  const out = new Set<string>()
  for (const parent of mine) for (const child of rel.children.get(parent) ?? []) if (child !== id) out.add(child)
  return [...out].map((x) => people.get(x)!).sort(comparePeople).map((p) => p.id)
}
