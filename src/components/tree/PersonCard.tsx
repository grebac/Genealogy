import Link from 'next/link'
import type { CSSProperties } from 'react'

import { Avatar } from '../Avatar'
import type { TreePerson } from '@/lib/tree/types'

type Props = {
  person: TreePerson
  role: string
  alias: boolean
  focused?: boolean
  x: number
  y: number
}

export function PersonCard({ person, role, alias, focused, x, y }: Props) {
  const style: CSSProperties = { left: x, top: y }
  return (
    <Link
      href={`/membres/${person.id}`}
      prefetch={false}
      draggable={false}
      className="person-card"
      data-alias={alias}
      data-focused={focused ? 'true' : undefined}
      data-card=""
      style={style}
      aria-label={`${person.firstName} ${person.lastName}, ${role.toLowerCase()}${alias ? ' (voir sa propre branche)' : ''}`}
    >
      <Avatar
        id={person.id}
        firstName={person.firstName}
        lastName={person.lastName}
        src={person.thumb ?? person.photo}
      />
      <span className="card-role">{role}</span>
      <span className="card-first">{person.firstName}</span>
      <span className="card-last">{person.lastName}</span>
    </Link>
  )
}
