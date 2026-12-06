import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { getCurrentUser, getSettings, safeRedirect } from '@/lib/auth'

import { LoginForm } from './LoginForm'

export const metadata: Metadata = { title: 'Connexion' }

type Props = { searchParams: Promise<{ redirect?: string | string[] }> }

export default async function LoginPage({ searchParams }: Props) {
  const target = safeRedirect((await searchParams).redirect)
  if (await getCurrentUser()) redirect(target)
  const { publicTree, siteTitle } = await getSettings()

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col items-center px-6 pb-20 pt-12">
      <span className="arch arch-placeholder tone-0" style={{ '--arch-w': '88px' } as React.CSSProperties} aria-hidden>
        {siteTitle.trim().split(/\s+/).pop()?.[0]?.toUpperCase()}
      </span>
      <h1 className="mt-9 font-display text-3xl">Connexion</h1>
      <p className="mt-3 text-center text-ink-soft text-pretty">
        {publicTree
          ? 'Connectez-vous pour ajouter des proches et des photos.'
          : 'Cet arbre est réservé à la famille. Connectez-vous pour le consulter.'}
      </p>
      <LoginForm redirectTo={target} />
      <p className="mt-8 text-center text-sm text-ink-soft">
        Pas encore de compte ?{' '}
        <Link href={`/inscription?redirect=${encodeURIComponent(target)}`} className="font-semibold text-cedar underline underline-offset-2">
          S’inscrire
        </Link>
      </p>
    </main>
  )
}
