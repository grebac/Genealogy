import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { Avatar } from '@/components/Avatar'
import { PortraitEditor } from '@/components/PortraitEditor'
import { describePlace, lifeSentence } from '@/lib/format'
import { getCurrentUser, requireViewer } from '@/lib/auth'
import { getPeople, type Place } from '@/lib/people'
import { relationLabel, roleLabel } from '@/lib/tree/labels'
import { buildRelations, siblingsOf } from '@/lib/tree/relations'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const person = (await getPeople()).byId.get(id)
  return { title: person?.fullName ?? 'Membre' }
}

export default async function MemberPage({ params }: Props) {
  const { id } = await params
  await requireViewer(`/membres/${id}`)
  const [{ byId, tree }, user] = await Promise.all([getPeople(), getCurrentUser()])
  const person = byId.get(id)
  if (!person) notFound()

  const treeById = new Map(tree.map((t) => [t.id, t]))
  const rel = buildRelations(tree)
  const self = treeById.get(id)!

  const family = [
    ...(rel.parents.get(id) ?? []).map((x) => ({ id: x, kind: 'parent' as const })),
    ...[...(rel.partners.get(id) ?? [])].map((x) => ({ id: x, kind: 'partner' as const })),
    ...siblingsOf(id, rel, treeById).map((x) => ({ id: x, kind: 'sibling' as const })),
    ...(rel.children.get(id) ?? []).map((x) => ({ id: x, kind: 'child' as const })),
  ].flatMap((r) => {
    const rec = byId.get(r.id)
    return rec ? [{ rec, label: relationLabel(r.kind, rec) }] : []
  })

  const deceased = Boolean(person.deathDate || person.deathYear)
  const places: { label: string; place: Place }[] = [
    person.origin && { label: 'Origine de la famille', place: person.origin },
    person.birth && { label: 'Naissance', place: person.birth },
    person.residence && { label: deceased ? 'Dernière résidence connue' : 'Aujourd’hui', place: person.residence },
  ].filter((x): x is { label: string; place: Place } => Boolean(x))

  const life = lifeSentence(person)
  const hasActivity = Boolean(person.occupation || person.workplace || person.activityDescription)

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col px-5 pb-24 pt-5">
      <div className="flex items-center justify-between">
        <Link href={`/?focus=${id}`} className="btn btn-quiet !min-h-11 !px-4 !text-[15px]" aria-label="Retour à l’arbre">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
          L’arbre
        </Link>
      </div>

      <div className="mt-6">
        <PortraitEditor
          personId={id}
          firstName={person.firstName}
          lastName={person.lastName}
          src={person.portrait}
          canEdit={Boolean(user)}
        />
      </div>

      <header className="mt-9 text-center">
        <h1 className="font-display text-[34px] leading-[1.12] text-balance">{person.fullName}</h1>
        {life && <p className="mt-2 text-ink-soft">{life}</p>}
        <p className="mt-3 inline-block rounded-full border border-line px-3 py-0.5 text-[13px] font-semibold text-ink-soft">
          {roleLabel(self, rel)}
        </p>
      </header>

      {family.length > 0 && (
        <section className="mt-12 border-t border-sand pt-8" aria-labelledby="famille">
          <h2 id="famille" className="font-display text-xl">Famille</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {family.map(({ rec, label }) => (
              <li key={`${label}-${rec.id}`}>
                <Link href={`/membres/${rec.id}`} className="relation-link">
                  <Avatar id={rec.id} firstName={rec.firstName} lastName={rec.lastName} src={rec.thumb} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{rec.fullName}</span>
                    <span className="block text-sm text-ink-soft">{label}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {places.length > 0 && (
        <section className="mt-12 border-t border-sand pt-8" aria-labelledby="lieux">
          <h2 id="lieux" className="font-display text-xl">Lieux</h2>
          <ol className="places mt-6">
            {places.map(({ label, place }) => {
              const { title, detail } = describePlace(place)
              return (
                <li key={label}>
                  <p className="text-sm text-ink-soft">{label}</p>
                  <p className="mt-0.5 font-display text-2xl leading-tight">{title}</p>
                  {detail && <p className="mt-0.5 text-ink-soft">{detail}</p>}
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {hasActivity && (
        <section className="mt-12 border-t border-sand pt-8" aria-labelledby="activite">
          <h2 id="activite" className="font-display text-xl">Activité</h2>
          {person.occupation && <p className="mt-4 text-lg font-semibold">{person.occupation}</p>}
          {person.workplace && <p className="text-ink-soft">{person.workplace}</p>}
          {person.activityDescription && (
            <p className="mt-3 max-w-[60ch] whitespace-pre-line text-pretty leading-relaxed">{person.activityDescription}</p>
          )}
        </section>
      )}
    </main>
  )
}
