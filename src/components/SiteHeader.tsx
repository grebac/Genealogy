import Link from 'next/link'

import { getCurrentUser, getSettings } from '@/lib/auth'

import { AccountMenu } from './AccountMenu'

export async function SiteHeader() {
  const [user, settings] = await Promise.all([getCurrentUser(), getSettings()])

  return (
    <header
      className="sticky top-0 z-40 flex items-center justify-between gap-4 border-b border-sand bg-paper/90 px-4 backdrop-blur"
      style={{ height: 'var(--header-h)', paddingTop: 'env(safe-area-inset-top)' }}
    >
      <Link href="/" className="flex min-w-0 items-baseline gap-3 no-underline text-ink">
        <span className="font-display text-[22px] leading-none">{settings.siteTitle}</span>
        {settings.tagline && (
          <span className="hidden truncate text-sm text-ink-soft sm:inline">{settings.tagline}</span>
        )}
      </Link>
      <AccountMenu user={user ? { name: user.name || user.email, role: user.role } : null} />
    </header>
  )
}
