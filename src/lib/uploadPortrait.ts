/** Envoi d'un portrait (déjà recadré et réduit dans le navigateur) puis rattachement à la personne. */

export const photoError = (status: number) =>
  status === 401 || status === 403
    ? 'Votre session a expiré. Reconnectez-vous, puis réessayez.'
    : status === 413
      ? 'Cette photo est trop lourde. Essayez-en une autre.'
      : 'La photo n’a pas pu être enregistrée. Vérifiez votre connexion et réessayez.'

const NETWORK = 'Connexion impossible. Vérifiez votre réseau et réessayez.'

async function send(url: string, init: RequestInit) {
  try {
    return await fetch(url, { ...init, credentials: 'include' })
  } catch {
    throw new Error(NETWORK)
  }
}

export async function uploadPortrait(blob: Blob, personId: string, alt: string): Promise<void> {
  const body = new FormData()
  body.append('file', blob, `${personId}.jpg`)
  body.append('_payload', JSON.stringify({ alt }))
  const up = await send('/api/media', { method: 'POST', body })
  if (!up.ok) throw new Error(photoError(up.status))
  let id: number | string
  try {
    id = ((await up.json()) as { doc: { id: number | string } }).doc.id
  } catch {
    throw new Error(photoError(500))
  }

  const patch = await send(`/api/people/${personId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ photo: id }),
  })
  if (!patch.ok) throw new Error(photoError(patch.status))
}
