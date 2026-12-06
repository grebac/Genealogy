import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-sm flex-col items-center px-6 py-20 text-center">
      <span className="arch arch-placeholder tone-3" style={{ '--arch-w': '96px' } as React.CSSProperties} aria-hidden>
        ?
      </span>
      <h1 className="mt-9 font-display text-3xl text-balance">Cette page n’existe pas</h1>
      <p className="mt-3 text-ink-soft text-pretty">La personne a peut-être été retirée de l’arbre, ou le lien est incomplet.</p>
      <Link href="/" className="btn btn-primary mt-8">
        Retour à l’arbre
      </Link>
    </main>
  )
}
