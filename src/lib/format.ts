import type { Place, PersonRecord } from './people'

const dateFr = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** « Né le 3 avril 1942, décédé en 2015 » : uniquement ce qui est connu, ou null. */
export function lifeSentence(p: Pick<PersonRecord, 'gender' | 'birthDate' | 'deathDate' | 'birthYear' | 'deathYear' | 'datesYearOnly'>) {
  const when = (iso: string, year: number | null) =>
    p.datesYearOnly && year ? `en ${year}` : `le ${dateFr.format(new Date(iso))}`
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
