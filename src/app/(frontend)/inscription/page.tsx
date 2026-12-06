import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { getCurrentUser, safeRedirect } from '@/lib/auth'

import { SignUpForm } from './SignUpForm'

export const metadata: Metadata = { title: 'Inscription' }

type Props = { searchParams: Promise<{ redirect?: string | string[] }> }

export default async function SignUpPage({ searchParams }: Props) {
  const target = safeRedirect((await searchParams).redirect)
  if (await getCurrentUser()) redirect(target)

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col items-center px-6 pb-20 pt-12">
      <span className="arch arch-placeholder tone-1" style={{ '--arch-w': '88px' } as React.CSSProperties} aria-hidden />
      <h1 className="mt-9 font-display text-3xl">Inscription</h1>
      <p className="mt-3 text-center text-ink-soft text-pretty">
        Un compte permet d’ajouter des proches à l’arbre et de compléter leurs photos. La consultation reste libre.
      </p>
      <SignUpForm redirectTo={target} />
      <p className="mt-8 text-center text-sm text-ink-soft">
        Déjà un compte ?{' '}
        <Link href={`/connexion?redirect=${encodeURIComponent(target)}`} className="font-semibold text-cedar underline underline-offset-2">
          Se connecter
        </Link>
      </p>
    </main>
  )
}
