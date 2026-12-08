/**
 * Lecture et validation des champs d'une personne envoyés par le formulaire (création et édition).
 * Module serveur partagé par `addPerson` et `updatePerson` : une seule définition des règles.
 */

export const DEFAULT_LAST_NAME = 'Amrani'

export const text = (value: FormDataEntryValue | null, max: number) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, max)

type Parsed = { ok: true; data: Record<string, unknown> } | { ok: false; error: string }
type DateResult = { value: { iso: string; yearOnly: boolean } | null } | { error: string }

const noon = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d, 12))

/** « 1962 » (année seule) ou « 14/03/1962 » (date complète). */
function parseDate(raw: string, label: string): DateResult {
  const s = raw.trim()
  if (!s) return { value: null }
  const now = new Date()
  const bad = { error: `${label} : saisissez une année (1962) ou une date complète (14/03/1962).` }

  const year = /^(\d{4})$/.exec(s)
  if (year) {
    const y = Number(year[1])
    if (y < 1700 || y > now.getUTCFullYear()) return { error: `${label} : l'année doit être comprise entre 1700 et ${now.getUTCFullYear()}.` }
    return { value: { iso: noon(y, 0, 1).toISOString(), yearOnly: true } }
  }

  const fr = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/.exec(s)
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)
  const parts = fr ? [Number(fr[3]), Number(fr[2]), Number(fr[1])] : iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : null
  if (!parts) return bad
  const [y, m, d] = parts
  const date = noon(y, m - 1, d)
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return { error: `${label} : cette date n'existe pas.` }
  if (y < 1700 || date > now) return { error: `${label} : la date doit être entre 1700 et aujourd'hui.` }
  return { value: { iso: date.toISOString(), yearOnly: false } }
}

const coordinate = (raw: FormDataEntryValue | null, min: number, max: number, label: string): { value: number | null } | { error: string } => {
  const s = String(raw ?? '').trim().replace(',', '.')
  if (!s) return { value: null }
  const n = Number(s)
  if (!Number.isFinite(n) || n < min || n > max) return { error: `${label} : valeur comprise entre ${min} et ${max} attendue.` }
  return { value: n }
}

const GROUPS = [
  ['birth', 'Naissance'],
  ['origin', 'Origine familiale'],
  ['residence', 'Résidence'],
] as const

/**
 * @param mode `create` : les champs vides sont omis (valeurs par défaut de la collection).
 *             `update` : les champs vides effacent la valeur existante.
 */
export function parsePersonFields(formData: FormData, mode: 'create' | 'update'): Parsed {
  const firstName = text(formData.get('firstName'), 60)
  if (!firstName) return { ok: false, error: 'Indiquez au moins un prénom.' }

  const genderRaw = String(formData.get('gender') ?? '')
  const gender = genderRaw === 'male' || genderRaw === 'female' ? genderRaw : null

  const birth = parseDate(String(formData.get('birthDate') ?? ''), 'Date de naissance')
  if ('error' in birth) return { ok: false, error: birth.error }
  const death = parseDate(String(formData.get('deathDate') ?? ''), 'Date de décès')
  if ('error' in death) return { ok: false, error: death.error }
  if (birth.value && death.value && death.value.iso < birth.value.iso) {
    return { ok: false, error: 'La date de décès précède la date de naissance.' }
  }

  const description = String(formData.get('activityDescription') ?? '').replace(/\r\n/g, '\n').trim().slice(0, 800)

  const orNull = <T,>(v: T | '' | null) => (v === '' || v === null ? null : v)
  const data: Record<string, unknown> = {
    firstName,
    lastName: text(formData.get('lastName'), 60) || DEFAULT_LAST_NAME,
    gender: gender,
    birthDate: birth.value?.iso ?? null,
    deathDate: death.value?.iso ?? null,
    // Un seul réglage pour les deux dates : dès qu'une des deux n'est connue que par son année, on n'affiche que des années.
    datesYearOnly: Boolean(birth.value?.yearOnly || death.value?.yearOnly),
    occupation: orNull(text(formData.get('occupation'), 100)),
    workplace: orNull(text(formData.get('workplace'), 120)),
    activityDescription: orNull(description),
  }

  for (const [key, label] of GROUPS) {
    const lat = coordinate(formData.get(`${key}Lat`), -90, 90, `${label}, latitude`)
    if ('error' in lat) return { ok: false, error: lat.error }
    const lng = coordinate(formData.get(`${key}Lng`), -180, 180, `${label}, longitude`)
    if ('error' in lng) return { ok: false, error: lng.error }
    if ((lat.value === null) !== (lng.value === null)) {
      return { ok: false, error: `${label} : renseignez la latitude et la longitude ensemble, ou aucune des deux.` }
    }
    const group = {
      place: orNull(text(formData.get(`${key}Place`), 100)),
      province: orNull(text(formData.get(`${key}Province`), 100)),
      region: orNull(text(formData.get(`${key}Region`), 100)),
      country: orNull(text(formData.get(`${key}Country`), 100)),
      latitude: lat.value,
      longitude: lng.value,
    }
    const empty = Object.values(group).every((v) => v === null)
    if (mode === 'update' || !empty) data[key] = group
  }

  if (mode === 'create') {
    for (const k of ['gender', 'birthDate', 'deathDate', 'occupation', 'workplace', 'activityDescription']) {
      if (data[k] === null) delete data[k]
    }
  }
  return { ok: true, data }
}
