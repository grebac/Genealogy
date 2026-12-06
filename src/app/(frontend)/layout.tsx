import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'

import { SiteHeader } from '@/components/SiteHeader'
import { getSettings } from '@/lib/auth'

import './globals.css'

// Le titre et l'accès (arbre public ou non) se règlent dans l'admin : jamais de version figée au build.
export const dynamic = 'force-dynamic'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f7f1e3',
}

export async function generateMetadata(): Promise<Metadata> {
  const { siteTitle, tagline } = await getSettings()
  return {
    title: { default: siteTitle, template: `%s — ${siteTitle}` },
    description: tagline || `L'arbre généalogique de la ${siteTitle}`,
    robots: { index: false, follow: false }, // site familial privé
  }
}

export default function FrontendLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <SiteHeader />
        {children}
      </body>
    </html>
  )
}
