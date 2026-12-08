'use client'

import { PersonForm, emptyValues, type Option } from '@/components/PersonForm'

import type { Relation } from '../actions'

type Props = {
  relation: Relation
  anchorId: string
  defaultLastName: string
  partners: Option[]
  adoptCount: number
  adoptName: string
  needsCommonParent: boolean
  note?: string
}

/** Création d'une personne : le formulaire complet, avec le lien de parenté déduit du bouton choisi. */
export function AddPersonForm({ defaultLastName, partners, ...rest }: Props) {
  return <PersonForm mode="create" values={{ ...emptyValues, lastName: defaultLastName }} partnerOptions={partners} {...rest} />
}
