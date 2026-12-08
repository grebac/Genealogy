import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { Avatar } from '@/components/Avatar'
import { getCurrentUser } from '@/lib/auth'
import { getPeople } from '@/lib/people'
import { buildRelations } from '@/lib/tree/relations'

import type { Relation } from '../actions'

import { AddPersonForm } from './AddPersonForm'

export const metadata: Metadata = { title: 'Ajouter une personne' }

type Props = { searchParams: Promise<{ de?: string; lien?: string }> }

const nameOf = (p: { fullName: string; birthYear: number | null }) => (p.birthYear ? `${p.fullName} (${p.birthYear})` : p.fullName)

const TITLES: Record<Relation, string> = {
  child: 'Ajouter un enfant',
  partner: 'Ajouter un·e conjoint·e',
  parent: 'Ajouter un parent',
  sibling: 'Ajouter un frère ou une sœur',
  first: 'Ajouter la première personne',
}

export default async function AddPersonPage({ searchParams }: Props) {
  const { de, lien } = await searchParams
  const here = `/ajouter?${new URLSearchParams({ ...(de ? { de } : {}), ...(lien ? { lien } : {}) })}`

  const user = await getCurrentUser()
  if (!user) redirect(`/inscription?redirect=${encodeURIComponent(here)}`)

  const relation = (lien && lien in TITLES ? lien : 'child') as Relation
  const { byId, tree } = await getPeople()
  const anchor = de ? byId.get(de) : undefined

  // Cas sans personne de départ : seulement pour la toute première personne de l'arbre.
  if (relation === 'first' ? tree.length > 0 : !anchor) redirect('/')

  const rel = buildRelations(tree)
  const parentCount = anchor ? (rel.parents.get(anchor.id)?.length ?? 0) : 0
  const partners = anchor ? [...(rel.partners.get(anchor.id) ?? [])].flatMap((id) => (byId.get(id) ? [byId.get(id)!] : [])) : []

  const blocked = relation === 'parent' && parentCount >= 2 ? 'Cette personne a déjà ses deux parents.' : null

  const parents = anchor ? (rel.parents.get(anchor.id) ?? []).flatMap((id) => (byId.get(id) ? [byId.get(id)!] : [])) : []
  const singleParentChildren = (id: string) => (rel.children.get(id) ?? []).filter((c) => (rel.parents.get(c)?.length ?? 0) === 1)
  const adoptCount = anchor && relation === 'partner' ? singleParentChildren(anchor.id).length : 0

  // Ce qui sera relié automatiquement, dit avant d'enregistrer.
  let note: string | undefined
  if (anchor && relation === 'child' && partners.length === 1) note = `L’enfant sera aussi relié à ${partners[0].firstName}, conjoint·e de ${anchor.firstName}.`
  if (anchor && relation === 'sibling' && parents.length > 0)
    note = `Il ou elle aura les mêmes parents que ${anchor.firstName} : ${parents.map((p) => p.firstName).join(' et ')}.`
  if (anchor && relation === 'parent' && parents.length === 1) {
    const q = parents[0]
    const n = singleParentChildren(q.id).length
    note = `Il ou elle sera le ou la conjoint·e de ${q.firstName}${n > 0 ? ` et le second parent ${n === 1 ? 'de son enfant' : `de ses ${n} enfants`} sans second parent` : ''}.`
  }

  // Nom proposé : celui du père quand on le connaît, sinon celui de la personne de départ.
  const mother = anchor?.gender === 'female'
  const fatherLike = mother ? partners.find((p) => p.gender !== 'female') : undefined
  const suggestedLast =
    relation === 'child' ? (fatherLike?.lastName ?? anchor?.lastName ?? '') : relation === 'sibling' ? (anchor?.lastName ?? '') : ''

  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-5 pb-24 pt-5">
      <Link
        href={anchor ? `/membres/${anchor.id}` : '/'}
        className="btn btn-quiet !min-h-11 self-start !px-4 !text-[15px]"
        aria-label="Annuler et revenir"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Annuler
      </Link>

      <h1 className="mt-8 font-display text-3xl text-balance">{TITLES[relation]}</h1>

      {anchor && (
        <p className="mt-4 flex items-center gap-3 text-ink-soft">
          <Avatar
            id={anchor.id}
            firstName={anchor.firstName}
            lastName={anchor.lastName}
            src={anchor.thumb}
            style={{ ['--arch-w' as string]: '34px', boxShadow: 'none', borderRadius: '17px 17px 7px 7px' }}
          />
          <span>
            pour <strong className="text-ink">{anchor.fullName}</strong>
          </span>
        </p>
      )}

      {blocked ? (
        <div className="mt-8 rounded-2xl border border-sand p-5">
          <p className="text-pretty">{blocked}</p>
        </div>
      ) : (
        <AddPersonForm
          relation={relation}
          anchorId={anchor?.id ?? ''}
          defaultLastName={suggestedLast}
          partners={relation === 'child' ? partners.map((p) => ({ id: p.id, name: nameOf(p) })) : []}
          adoptCount={adoptCount}
          adoptName={anchor?.firstName ?? ''}
          needsCommonParent={relation === 'sibling' && parentCount === 0}
          note={note}
        />
      )}
    </main>
  )
}
