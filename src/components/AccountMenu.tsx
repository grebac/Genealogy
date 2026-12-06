'use client'

import { useEffect, useRef, useState } from 'react'

type Props = { user: { name: string; role: 'admin' | 'family' } | null }

export function AccountMenu({ user }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <a href="/connexion" className="btn btn-quiet !min-h-10 !px-4 !text-[15px]">
          Se connecter
        </a>
        <a href="/inscription" className="btn btn-primary !hidden !min-h-10 !px-4 !text-[15px] sm:!inline-flex">
          S’inscrire
        </a>
      </div>
    )
  }

  const logout = async () => {
    try {
      await fetch('/api/users/logout', { method: 'POST', credentials: 'include' })
    } finally {
      window.location.assign('/')
    }
  }

  const initial = user.name.trim()[0]?.toUpperCase() ?? '?'

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        className="fab !h-10 !w-10 font-display text-base"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Mon compte"
        onClick={() => setOpen((v) => !v)}
      >
        {initial}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-12 z-50 w-60 rounded-2xl border border-sand bg-paper p-2 shadow-soft"
        >
          <p className="truncate px-3 py-2 text-sm text-ink-soft">{user.name}</p>
          {user.role === 'admin' && (
            <a role="menuitem" href="/admin" className="block rounded-xl px-3 py-3 text-ink no-underline hover:bg-paper-deep">
              Administration
            </a>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={logout}
            className="block w-full rounded-xl px-3 py-3 text-left font-[inherit] text-base text-ink hover:bg-paper-deep"
          >
            Se déconnecter
          </button>
        </div>
      )}
    </div>
  )
}
