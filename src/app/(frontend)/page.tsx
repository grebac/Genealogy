import Link from 'next/link'

import { TreeViewer } from '@/components/tree/TreeViewer'
import { getCurrentUser, getSettings, requireViewer } from '@/lib/auth'
import { getPeople } from '@/lib/people'

type Props = { searchParams: Promise<{ focus?: string | string[] }> }

export default async function HomePage({ searchParams }: Props) {
  await requireViewer('/')
  const [{ tree }, user, { siteTitle, startPersonId, initialZoom }, params] = await Promise.all([
    getPeople(),
    getCurrentUser(),
    getSettings(),
    searchParams,
  ])
  const focus = Array.isArray(params.focus) ? params.focus[0] : params.focus

  if (tree.length === 0) {
    return (
      <main className="mx-auto flex max-w-sm flex-col items-center px-6 py-20 text-center">
        <span className="arch arch-placeholder tone-1" style={{ '--arch-w': '120px' } as React.CSSProperties} aria-hidden />
        <h1 className="mt-10 font-display text-3xl text-balance">L’arbre est encore vide</h1>
        {user ? (
          <>
            <p className="mt-3 text-ink-soft text-pretty">
              Ajoutez la personne la plus âgée de la famille, puis ses enfants : l’arbre se dessine tout seul.
            </p>
            <Link href="/ajouter?lien=first" className="btn btn-primary mt-8">
              Ajouter la première personne
            </Link>
          </>
        ) : (
          <p className="mt-3 text-ink-soft text-pretty">
            Les premiers membres de la {siteTitle} n’ont pas encore été ajoutés. Inscrivez-vous pour commencer.
          </p>
        )}
        {!user && (
          <Link href="/inscription" className="btn btn-primary mt-8">
            S’inscrire
          </Link>
        )}
      </main>
    )
  }

  return <TreeViewer people={tree} focusId={focus} startId={startPersonId ?? undefined} initialZoom={initialZoom} />
}
