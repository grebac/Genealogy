/**
 * Famille FICTIVE pour tester l'arbre (noms inventés). Utilisée par `npm run seed` et `npm run check:layout`.
 * Elle contient volontairement les cas difficiles : remariage, mariage entre cousins, conjoint·e sans parents.
 */
export type DemoPerson = {
  key: string
  firstName: string
  lastName?: string
  gender: 'male' | 'female'
  birth?: number
  death?: number
  parents?: string[]
  partners?: string[]
  birthPlace?: { place: string; province?: string; region?: string; country: string }
  origin?: { place: string; province?: string; region?: string; country: string }
  residence?: { place: string; region?: string; country: string }
  occupation?: string
  activityDescription?: string
}

export const DEMO: DemoPerson[] = [
  {
    key: 'hassan', firstName: 'Hassan', gender: 'male', birth: 1938, death: 2015,
    birthPlace: { place: 'Aït Ouirra', province: 'Khénifra', region: 'Béni Mellal-Khénifra', country: 'Maroc' },
    origin: { place: 'Aït Ouirra', province: 'Khénifra', region: 'Béni Mellal-Khénifra', country: 'Maroc' },
    residence: { place: 'Casablanca', region: 'Casablanca-Settat', country: 'Maroc' },
    occupation: 'Commerçant',
    activityDescription: 'Parti jeune du village, il a ouvert une épicerie à Casablanca qu’il a tenue pendant quarante ans.',
  },
  {
    key: 'fatima', firstName: 'Fatima Zahra', lastName: 'Benali', gender: 'female', birth: 1942,
    partners: ['hassan'],
    birthPlace: { place: 'Fès', region: 'Fès-Meknès', country: 'Maroc' },
    origin: { place: 'Fès', region: 'Fès-Meknès', country: 'Maroc' },
    residence: { place: 'Casablanca', region: 'Casablanca-Settat', country: 'Maroc' },
  },
  {
    key: 'karim', firstName: 'Karim', gender: 'male', birth: 1963, parents: ['hassan', 'fatima'],
    birthPlace: { place: 'Casablanca', region: 'Casablanca-Settat', country: 'Maroc' },
    origin: { place: 'Aït Ouirra', province: 'Khénifra', region: 'Béni Mellal-Khénifra', country: 'Maroc' },
    residence: { place: 'Rabat', region: 'Rabat-Salé-Kénitra', country: 'Maroc' },
    occupation: 'Ingénieur',
  },
  { key: 'samira', firstName: 'Samira', gender: 'female', birth: 1966, parents: ['hassan', 'fatima'],
    residence: { place: 'Bruxelles', country: 'Belgique' }, occupation: 'Infirmière' },
  { key: 'youssef', firstName: 'Youssef', gender: 'male', birth: 1969, parents: ['hassan', 'fatima'],
    residence: { place: 'Paris', country: 'France' } },
  { key: 'nadia', firstName: 'Nadia', gender: 'female', birth: 1974, parents: ['hassan', 'fatima'],
    residence: { place: 'Marrakech', region: 'Marrakech-Safi', country: 'Maroc' }, occupation: 'Architecte' },

  { key: 'leila', firstName: 'Leïla', lastName: 'Berrada', gender: 'female', birth: 1965, partners: ['karim'] },
  { key: 'mehdi', firstName: 'Mehdi', gender: 'male', birth: 1990, parents: ['karim', 'leila'], partners: ['imane'],
    residence: { place: 'Bruxelles', country: 'Belgique' }, occupation: 'Développeur' },
  { key: 'salma', firstName: 'Salma', gender: 'female', birth: 1993, parents: ['karim', 'leila'], partners: ['omar'] },
  { key: 'amine', firstName: 'Amine', gender: 'male', birth: 1997, parents: ['karim', 'leila'] },

  { key: 'driss', firstName: 'Driss', lastName: 'Tazi', gender: 'male', birth: 1960, partners: ['samira'] },
  { key: 'imane', firstName: 'Imane', gender: 'female', birth: 1991, parents: ['samira', 'driss'] },
  { key: 'ilyas', firstName: 'Ilyas', gender: 'male', birth: 1995, parents: ['samira', 'driss'] },

  { key: 'hind', firstName: 'Hind', lastName: 'Lahlou', gender: 'female', birth: 1970, partners: ['youssef'] },
  { key: 'khadija', firstName: 'Khadija', lastName: 'Fassi', gender: 'female', birth: 1976, partners: ['youssef'] },
  { key: 'rania', firstName: 'Rania', gender: 'female', birth: 1999, parents: ['youssef', 'hind'] },
  { key: 'adam', firstName: 'Adam', gender: 'male', birth: 2008, parents: ['youssef', 'khadija'] },

  { key: 'omar', firstName: 'Omar', lastName: 'Chraibi', gender: 'male', birth: 1989 },
  { key: 'lina', firstName: 'Lina', gender: 'female', birth: 2020, parents: ['mehdi', 'imane'] },
  { key: 'yasmine', firstName: 'Yasmine', gender: 'female', birth: 2021, parents: ['salma', 'omar'] },
]
