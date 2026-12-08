/** Envoi d'un portrait (déjà recadré et réduit dans le navigateur) puis rattachement à la personne. */

export const photoError = (status: number) =>
  status === 401 || status === 403
    ? 'Votre session a expiré. Reconnectez-vous, puis réessayez.'
    : status === 413
      ? 'Cette photo est trop lourde. Essayez-en une autre.'
      : 'La photo n’a pas pu être enregistrée. Vérifiez votre connexion et réessayez.'

export async function uploadPortrait(blob: Blob, personId: string, alt: string): Promise<void> {
  const body = new FormData()
  body.append('file', new File([blob], `${personId}.jpg`, { type: 'image/jpeg' }))
  body.append('_payload', JSON.stringify({ alt }))
  const up = await fetch('/api/media', { method: 'POST', body, credentials: 'include' })
  if (!up.ok) throw new Error(photoError(up.status))
  const { doc } = (await up.json()) as { doc: { id: number | string } }

  const patch = await fetch(`/api/people/${personId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ photo: doc.id }),
  })
  if (!patch.ok) throw new Error(photoError(patch.status))
}
