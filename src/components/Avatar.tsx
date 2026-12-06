import type { CSSProperties } from 'react'

import { initials, toneOf } from '@/lib/tree/labels'

type Props = {
  id: string
  firstName: string
  lastName: string
  /** URL de l'image (déjà à la bonne taille) ou null. */
  src: string | null
  alt?: string | null
  className?: string
  style?: CSSProperties
  priority?: boolean
}

/** Portrait dans une arche. Sans photo : initiales sur une teinte stable propre à la personne. */
export function Avatar({ id, firstName, lastName, src, alt, className = '', style, priority }: Props) {
  if (src) {
    return (
      <span className={`arch ${className}`} style={style}>
        <img
          src={src}
          alt={alt || `${firstName} ${lastName}`.trim()}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
        />
      </span>
    )
  }
  return (
    <span
      className={`arch arch-placeholder tone-${toneOf(id)} ${className}`}
      style={style}
      role="img"
      aria-label={`${firstName} ${lastName}`.trim()}
    >
      {initials({ firstName, lastName })}
    </span>
  )
}
