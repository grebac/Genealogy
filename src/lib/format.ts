import type { Place, PersonRecord } from './people'

const dateFr = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/**
 * « Année seule » = le 1er janvier + l'indicateur datesYearOnly (un seul indicateur pour la naissance et le décès).
 * Une date qui n'est pas un 1er janvier est donc toujours une date complète, même si l'autre date est une année seule.
 */
const isYearOnly = (iso: string, flag: boolean) => {
  const d = new Date(iso)
  return flag && d.getUTCMonth() === 0 && d.getUTCDate() === 1
}

/** « Né le 3 avril 1942, décédé en 2015 » : uniquement ce qui est connu, ou null. */
export function lifeSentence(p: Pick<PersonRecord, 'gender' | 'birthDate' | 'deathDate' | 'birthYear' | 'deathYear' | 'datesYearOnly'>) {
  const when = (iso: string, year: number | null) =>
    year && isYearOnly(iso, p.datesYearOnly) ? `en ${year}` : `le ${dateFr.format(new Date(iso))}`
  const f = p.gender === 'female'
  const born = p.gender ? (f ? 'Née' : 'Né') : 'Né·e'
  const died = p.gender ? (f ? 'décédée' : 'décédé') : 'décédé·e'
  const parts: string[] = []
  if (p.birthDate) parts.push(`${born} ${when(p.birthDate, p.birthYear)}`)
  if (p.deathDate) parts.push(p.birthDate ? `${died} ${when(p.deathDate, p.deathYear)}` : `${died.replace(/^d/, 'D')} ${when(p.deathDate, p.deathYear)}`)
  return parts.join(', ') || null
}

/** Titre = le lieu le plus précis connu ; détail = le reste, sans répétition (« Khénifra, Béni Mellal-Khénifra, Maroc »). */
export function describePlace(place: Place) {
  const parts = [place.place, place.province, place.region, place.country].filter((x): x is string => Boolean(x))
  const unique = parts.filter((x, i) => parts.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i)
  return { title: unique[0], detail: unique.slice(1).join(', ') }
}

/** Valeur à pré-remplir dans un champ date : « 1962 » si seule l'année est connue, sinon « 14/03/1962 ». */
export function dateInputValue(iso: string | null | undefined, yearOnly: boolean) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getUTCFullYear()
  if (isYearOnly(iso, yearOnly)) return String(y)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${y}`
}
