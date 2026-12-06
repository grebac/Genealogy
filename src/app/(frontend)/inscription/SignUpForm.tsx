'use client'

import { useState } from 'react'

import { signUp } from '../actions'

export function SignUpForm({ redirectTo }: { redirectTo: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const result = await signUp(form)
      if (!result.ok) {
        setError(result.error)
        return
      }
      // Compte créé : connexion immédiate, puis retour là où la personne était.
      const login = await fetch('/api/users/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: String(form.get('email')).trim().toLowerCase(), password: form.get('password') }),
      })
      if (login.ok) window.location.assign(redirectTo)
      else window.location.assign(`/connexion?redirect=${encodeURIComponent(redirectTo)}`)
    } catch {
      setError('Inscription impossible. Vérifiez votre réseau et réessayez.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 flex w-full flex-col gap-5" noValidate>
      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        Votre nom
        <input className="field" name="name" type="text" autoComplete="name" maxLength={80} required autoFocus />
      </label>
      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        Adresse e-mail
        <input className="field" name="email" type="email" autoComplete="email" inputMode="email" required />
      </label>
      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        Mot de passe
        <input className="field" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <span className="text-sm font-normal text-ink-soft">8 caractères minimum.</span>
      </label>
      {/* Piège à robots : invisible et hors parcours clavier. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Site web
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p role="alert" className="min-h-5 text-sm text-danger">
        {error}
      </p>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Création du compte…' : 'Créer mon compte'}
      </button>
    </form>
  )
}
