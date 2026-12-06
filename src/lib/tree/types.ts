export type Gender = 'male' | 'female'

/** Projection légère d'un membre, suffisante pour dessiner l'arbre (envoyée au navigateur). */
export type TreePerson = {
  id: string
  firstName: string
  lastName: string
  gender: Gender | null
  birthYear: number | null
  deathYear: number | null
  /** Horodatage de naissance, uniquement pour trier les fratries. */
  birthTime: number | null
  order: number | null
  /** URL de la photo (taille « carte »), ou null. */
  photo: string | null
  /** URL de la miniature, ou null. */
  thumb: string | null
  parentIds: string[]
  partnerIds: string[]
}
