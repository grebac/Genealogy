import type { Relations } from './relations'
import type { TreePerson } from './types'

export const fullName = (p: Pick<TreePerson, 'firstName' | 'lastName'>) =>
  [p.firstName, p.lastName].filter(Boolean).join(' ')

export const initials = (p: Pick<TreePerson, 'firstName' | 'lastName'>) =>
  ((p.firstName?.[0] ?? '') + (p.lastName?.[0] ?? '')).toUpperCase() || '?'

/** Teinte stable pour l'avatar sans photo (0–4, voir `.avatar-tone-*` dans globals.css). */
export const toneOf = (id: string) => {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h % 5
}

export const lifeYears = (p: Pick<TreePerson, 'birthYear' | 'deathYear'>): string | null => {
  if (p.birthYear && p.deathYear) return `${p.birthYear} – ${p.deathYear}`
  if (p.birthYear) return `${p.birthYear}`
  if (p.deathYear) return `† ${p.deathYear}`
  return null
}

/**
 * Libellé de rôle sur la carte. Il décrit la place dans la famille (sans point de référence) :
 * parent s'il a des enfants, enfant s'il a des parents, sinon conjoint·e.
 */
export function roleLabel(p: TreePerson, rel: Relations): string {
  const g = p.gender
  if ((rel.children.get(p.id)?.length ?? 0) > 0) return g === 'male' ? 'Père' : g === 'female' ? 'Mère' : 'Parent'
  if ((rel.parents.get(p.id)?.length ?? 0) > 0) return g === 'male' ? 'Fils' : g === 'female' ? 'Fille' : 'Enfant'
  return g === 'male' ? 'Époux' : g === 'female' ? 'Épouse' : 'Conjoint·e'
}

/** Libellé d'une relation vers `p`, pour la page individuelle (« Père », « Sœur »…). */
export const relationLabel = (
  kind: 'parent' | 'partner' | 'sibling' | 'child',
  p: Pick<TreePerson, 'gender'>,
): string => {
  const g = p.gender
  switch (kind) {
    case 'parent':
      return g === 'male' ? 'Père' : g === 'female' ? 'Mère' : 'Parent'
    case 'partner':
      return g === 'male' ? 'Époux' : g === 'female' ? 'Épouse' : 'Conjoint·e'
    case 'sibling':
      return g === 'male' ? 'Frère' : g === 'female' ? 'Sœur' : 'Frère ou sœur'
    case 'child':
      return g === 'male' ? 'Fils' : g === 'female' ? 'Fille' : 'Enfant'
  }
}
