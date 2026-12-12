import config from '@payload-config'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import { cache } from 'react'

export const getPayloadClient = () => getPayload({ config })

/** Utilisateur connecté (cookie Payload) ou null. Mis en cache pour la durée de la requête. */
export const getCurrentUser = cache(async () => {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await headers() })
  return user
})

export const getSettings = cache(async () => {
  const payload = await getPayloadClient()
  const settings = await payload.findGlobal({ slug: 'settings', depth: 0 })
  return {
    siteTitle: settings.siteTitle || 'Famille Amrani',
    tagline: settings.tagline || '',
    publicTree: Boolean(settings.publicTree),
    startPersonId: settings.startPerson
      ? String(typeof settings.startPerson === 'object' ? settings.startPerson.id : settings.startPerson)
      : null,
    initialZoom: Math.min(200, Math.max(30, Number(settings.initialZoom) || 100)),
  }
})

/**
 * Garde d'accès des pages : compte connecté, ou arbre public (Réglages du site).
 * Sinon, redirection vers la page de connexion qui ramène ensuite ici.
 */
export async function requireViewer(returnTo: string) {
  const user = await getCurrentUser()
  if (user) return user
  const { publicTree } = await getSettings()
  if (publicTree) return null
  redirect(`/connexion?redirect=${encodeURIComponent(returnTo)}`)
}

/** N'accepte que des chemins internes (évite les redirections ouvertes). */
export const safeRedirect = (value: string | string[] | undefined, fallback = '/') => {
  const v = Array.isArray(value) ? value[0] : value
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : fallback
}
