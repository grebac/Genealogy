import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, CollectionConfig, Field } from 'payload'

import { canViewTree, isAdmin, isAdminField, isLoggedIn } from '../lib/access'

/**
 * Un lieu structuré. Les coordonnées GPS sont facultatives : elles préparent la future carte
 * (le Maroc : ville/village → province ou préfecture → région → pays).
 */
const placeFields = (labels: { place: string }): Field[] => [
  {
    type: 'row',
    fields: [
      { name: 'place', type: 'text', label: labels.place },
      { name: 'province', type: 'text', label: 'Province / préfecture' },
    ],
  },
  {
    type: 'row',
    fields: [
      { name: 'region', type: 'text', label: 'Région' },
      {
        name: 'country',
        type: 'text',
        label: 'Pays',
        admin: { description: 'Toujours le même libellé (ex. Maroc, France, Belgique) pour pouvoir filtrer plus tard.' },
      },
    ],
  },
  {
    type: 'row',
    fields: [
      { name: 'latitude', type: 'number', label: 'Latitude (facultatif)', min: -90, max: 90 },
      { name: 'longitude', type: 'number', label: 'Longitude (facultatif)', min: -180, max: 180 },
    ],
  },
]

const notSelf = ({ id }: { id?: number | string }) => (id ? { id: { not_equals: id } } : true)

const relatedId = (value: unknown): number | string | null => {
  if (value && typeof value === 'object' && 'id' in value) return (value as { id: number | string }).id
  if (typeof value === 'number' || typeof value === 'string') return value
  return null
}

/** Quand la photo change, l'ancienne est supprimée (sinon le stockage se remplit d'orphelines). */
const cleanupReplacedPhoto: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const before = relatedId(previousDoc?.photo)
  const after = relatedId(doc.photo)
  if (before && before !== after) {
    try {
      await req.payload.delete({ collection: 'media', id: before, overrideAccess: true, req })
    } catch (error) {
      req.payload.logger.warn({ err: error, msg: `Ancienne photo ${before} non supprimée` })
    }
  }
  return doc
}

const cleanupDeletedPhoto: CollectionAfterDeleteHook = async ({ doc, req }) => {
  const photo = relatedId(doc.photo)
  if (photo) {
    try {
      await req.payload.delete({ collection: 'media', id: photo, overrideAccess: true, req })
    } catch {
      /* déjà supprimée */
    }
  }
}

/**
 * Les inscrits ne peuvent modifier que la photo : tous les autres champs sont
 * réservés aux administrateurs (appliqué récursivement dans onglets / lignes).
 */
const adminOnly = (fields: Field[], except: string[] = []): Field[] =>
  fields.map((field): Field => {
    if (field.type === 'tabs') {
      return { ...field, tabs: field.tabs.map((tab) => ({ ...tab, fields: adminOnly(tab.fields, except) })) }
    }
    if (field.type === 'row' || field.type === 'collapsible') {
      return { ...field, fields: adminOnly(field.fields, except) }
    }
    if (field.type === 'ui' || !('name' in field) || !field.name || except.includes(field.name)) return field
    return { ...field, access: { ...field.access, create: isAdminField, update: isAdminField } } as Field
  })

const fields: Field[] = [
  {
    type: 'tabs',
    tabs: [
      {
        label: 'Identité',
        fields: [
          {
            type: 'row',
            fields: [
              { name: 'firstName', type: 'text', label: 'Prénom', required: true },
              { name: 'lastName', type: 'text', label: 'Nom', defaultValue: 'Amrani' },
            ],
          },
          {
            name: 'gender',
            type: 'select',
            label: 'Genre (facultatif)',
            options: [
              { label: 'Homme', value: 'male' },
              { label: 'Femme', value: 'female' },
            ],
            admin: { description: 'Sert uniquement aux libellés (père / mère, fils / fille…).' },
          },
          {
            type: 'row',
            fields: [
              { name: 'birthDate', type: 'date', label: 'Date de naissance', admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' } } },
              { name: 'deathDate', type: 'date', label: 'Date de décès', admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' } } },
            ],
          },
          {
            name: 'datesYearOnly',
            type: 'checkbox',
            label: "N'afficher que les années",
            defaultValue: false,
            admin: {
              description:
                "Pour les générations où seule l'année est connue : saisir 1er janvier et cocher cette case.",
            },
          },
          {
            name: 'photo',
            type: 'upload',
            relationTo: 'media',
            label: 'Photographie',
            admin: { description: 'Facultatif. Sans photo, une carte avec les initiales est affichée.' },
          },
        ],
      },
      {
        label: 'Lieux',
        description:
          'Naissance, origine familiale et résidence sont trois informations distinctes : ne pas les recopier de l’une à l’autre.',
        fields: [
          { name: 'birth', type: 'group', label: 'Lieu de naissance', fields: placeFields({ place: 'Ville / village' }) },
          {
            name: 'origin',
            type: 'group',
            label: 'Origine familiale',
            admin: { description: 'Village, douar ou ville d’où vient la famille (peut différer du lieu de naissance).' },
            fields: placeFields({ place: 'Village / localité d’origine' }),
          },
          {
            name: 'residence',
            type: 'group',
            label: 'Résidence actuelle (ou dernière connue)',
            fields: placeFields({ place: 'Ville' }),
          },
        ],
      },
      {
        label: 'Activité',
        fields: [
          { name: 'occupation', type: 'text', label: 'Métier / activité principale' },
          { name: 'workplace', type: 'text', label: 'Lieu de travail ou organisation' },
          {
            name: 'activityDescription',
            type: 'textarea',
            label: 'Parcours',
            maxLength: 800,
            admin: { description: 'Quelques lignes sur son parcours (facultatif).' },
          },
        ],
      },
      {
        label: 'Famille',
        description:
          'Renseigner les parents suffit : les frères et sœurs sont déduits, et deux parents d’un même enfant sont affichés comme un couple. Les partenaires peuvent n’être saisis que d’un seul côté.',
        fields: [
          {
            name: 'parents',
            type: 'relationship',
            relationTo: 'people',
            hasMany: true,
            maxRows: 2,
            label: 'Parents (2 maximum)',
            filterOptions: notSelf,
          },
          {
            name: 'partners',
            type: 'relationship',
            relationTo: 'people',
            hasMany: true,
            label: 'Conjoint·e(s) / partenaire(s)',
            filterOptions: notSelf,
          },
          {
            name: 'order',
            type: 'number',
            label: "Ordre d'affichage (facultatif)",
            admin: {
              description: 'Entre frères et sœurs, du plus petit au plus grand. À défaut : par date de naissance.',
            },
          },
        ],
      },
    ],
  },
  {
    name: 'createdBy',
    type: 'relationship',
    relationTo: 'users',
    label: 'Ajouté par',
    admin: { readOnly: true, position: 'sidebar', description: "Compte qui a ajouté cette personne depuis le site (modération)." },
    access: { read: isAdminField },
  },
  {
    name: 'fullName',
    type: 'text',
    label: 'Nom complet',
    admin: { readOnly: true, position: 'sidebar', description: 'Calculé automatiquement.' },
    hooks: {
      beforeChange: [
        ({ siblingData, originalDoc, value }) => {
          const first = (siblingData?.firstName ?? originalDoc?.firstName) as string | undefined
          const last = (siblingData?.lastName ?? originalDoc?.lastName) as string | undefined
          return [first, last].filter(Boolean).join(' ') || value
        },
      ],
    },
  },
]

export const People: CollectionConfig = {
  slug: 'people',
  labels: { singular: 'Membre', plural: 'Membres' },
  admin: {
    useAsTitle: 'fullName',
    defaultColumns: ['fullName', 'birthDate', 'parents', 'photo'],
    listSearchableFields: ['fullName', 'birth.place', 'origin.place', 'residence.place'],
    group: 'Contenu',
  },
  defaultSort: 'fullName',
  access: {
    read: canViewTree,
    // L'ajout par un inscrit passe par l'action serveur `addPerson` (validation, limites) : pas d'écriture directe.
    create: isAdmin,
    // Tout compte connecté peut mettre à jour… mais les champs sont verrouillés sauf `photo` (voir adminOnly).
    update: isLoggedIn,
    delete: isAdmin,
  },
  hooks: { afterChange: [cleanupReplacedPhoto], afterDelete: [cleanupDeletedPhoto] },
  fields: adminOnly(fields, ['photo']),
}
