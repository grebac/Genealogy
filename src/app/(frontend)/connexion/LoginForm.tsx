'use client'

import { useState } from 'react'

export function LoginForm({ redirectTo }: { redirectTo: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/users/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      })
      if (res.ok) {
        window.location.assign(redirectTo) // rechargement complet : l'en-tête et les droits se mettent à jour
        return
      }
      const body = (await res.json().catch(() => null)) as { errors?: { message?: string }[] } | null
      const locked = body?.errors?.some((x) => /lock/i.test(x.message ?? ''))
      setError(
        locked
          ? 'Trop d’essais. Le compte est bloqué quelques minutes, réessayez plus tard.'
          : 'E-mail ou mot de passe incorrect.',
      )
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 flex w-full flex-col gap-5" noValidate>
      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        Adresse e-mail
        <input className="field" name="email" type="email" autoComplete="email" inputMode="email" required autoFocus />
      </label>
      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        Mot de passe
        <input className="field" name="password" type="password" autoComplete="current-password" required />
      </label>
      <p role="alert" className="min-h-5 text-sm text-danger">
        {error}
      </p>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Connexion…' : 'Se connecter'}
      </button>
    </form>
  )
}
