import { buildRelations, comparePeople } from './relations'
import type { TreePerson } from './types'

/**
 * Mise en page de l'arbre : fonction pure, sans DOM, exécutée dans le navigateur
 * (ce qui permet de replier / déplier des branches sans aller-retour serveur).
 *
 * Principe
 *  - Un « bloc » (unit) = une personne et son ou ses partenaires, affichés côte à côte.
 *  - Chaque personne est dessinée UNE seule fois. Le bloc d'un couple est rattaché sous les parents
 *    de celui des deux qui a des parents (le plus bas dans l'arbre en cas d'égalité).
 *  - Si l'autre conjoint a lui aussi des parents (cousins qui se marient, très fréquent), son trait
 *    vers ses parents est simplement plus long : il traverse l'arbre jusqu'à sa carte, sans doublon.
 *  - Largeur de chaque sous-arbre = max(largeur du bloc, somme des largeurs des enfants) ;
 *    le bloc est centré au-dessus de ses enfants. Classique, stable, lisible.
 */

export const METRICS = {
  cardW: 120,
  cardH: 184,
  /** Ordonnée (dans la carte) du centre de la photo : c'est là que passe le trait du couple. */
  avatarCy: 60,
  partnerGap: 44,
  siblingGap: 24,
  rootGap: 80,
  rowGap: 88,
  pad: 48,
} as const

export type PlacedCard = { key: string; personId: string; x: number; y: number }
export type Couple = { x1: number; x2: number; y: number }
/** `from` : ordonnée d'où part le trait vers les enfants (milieu du couple, ou bas de la carte). */
export type Toggle = { key: string; x: number; y: number; from: number; collapsed: boolean; count: number }
export type Branch = { personId: string; x: number; y: number }

export type TreeLayout = {
  width: number
  height: number
  cards: PlacedCard[]
  /** Chemins SVG des liens parents → enfants (coins arrondis). */
  links: string[]
  couples: Couple[]
  toggles: Toggle[]
  /** Points d'entrée de navigation : les grandes branches. */
  branches: Branch[]
  /** Point de départ du regard (haut du premier couple). */
  focus: { x: number; y: number }
  /** Pour chaque personne affichée : centre du bloc (couple) et haut de la rangée. */
  centres: Record<string, { x: number; y: number }>
  /**
   * Pour chaque personne : clés des blocs qu'il faut déplier pour la voir (du plus haut au plus bas).
   * Significatif sur une mise en page sans repli.
   */
  ancestry: Record<string, string[]>
}

type Node = {
  key: string
  /** Personne pour laquelle ce bloc est accroché sous ses parents (null = bloc racine). */
  personId: string | null
  members: string[]
  gen: number
  children: Node[]
  /** Nombre de personnes dans tous les blocs descendants. */
  desc: number
  width: number
  childrenW: number
  x: number
  y: number
}

const R = 14 // rayon des coins des liens
const round = (n: number) => Math.round(n * 10) / 10

const elbow = (sx: number, sy: number, tx: number, ty: number, busY: number) => {
  const dx = tx - sx
  if (Math.abs(dx) < 1) return `M${round(sx)} ${round(sy)}V${round(ty)}`
  const dir = Math.sign(dx)
  const r = Math.min(R, Math.abs(dx) / 2)
  return (
    `M${round(sx)} ${round(sy)}V${round(busY - r)}` +
    `Q${round(sx)} ${round(busY)} ${round(sx + dir * r)} ${round(busY)}` +
    `H${round(tx - dir * r)}` +
    `Q${round(tx)} ${round(busY)} ${round(tx)} ${round(busY + r)}` +
    `V${round(ty)}`
  )
}

export function buildTreeLayout(
  people: TreePerson[],
  opts: { collapsed?: ReadonlySet<string> } = {},
): TreeLayout {
  const { cardW, cardH, avatarCy, partnerGap, siblingGap, rootGap, rowGap, pad } = METRICS
  const collapsed = opts.collapsed ?? new Set<string>()

  if (people.length === 0) {
    return { width: 0, height: 0, cards: [], links: [], couples: [], toggles: [], branches: [], focus: { x: 0, y: 0 }, centres: {}, ancestry: {} }
  }

  const byId = new Map(people.map((p) => [p.id, p]))
  const rel = buildRelations(people)
  const sorted = [...people].sort(comparePeople)
  const cmp = (a: string, b: string) => comparePeople(byId.get(a)!, byId.get(b)!)

  // 1. Blocs : composantes connexes du graphe des partenaires ---------------------------------
  const unitIdx = new Map<string, number>()
  const units: string[][] = []
  for (const p of sorted) {
    if (unitIdx.has(p.id)) continue
    const idx = units.length
    const members: string[] = []
    const queue = [p.id]
    unitIdx.set(p.id, idx)
    while (queue.length) {
      const cur = queue.shift()!
      members.push(cur)
      for (const q of [...rel.partners.get(cur)!].sort(cmp)) {
        if (!unitIdx.has(q)) {
          unitIdx.set(q, idx)
          queue.push(q)
        }
      }
    }
    units.push(members)
  }

  // 2. Générations (relaxation bornée : protège contre une saisie incohérente) ------------------
  const gen = new Map(people.map((p) => [p.id, 0]))
  const unitGen = (i: number) => Math.max(...units[i].map((m) => gen.get(m)!))
  for (let pass = 0; pass <= people.length; pass++) {
    let changed = false
    for (const p of people) {
      const ps = rel.parents.get(p.id)!
      if (ps.length === 0) continue
      const g = 1 + Math.max(...ps.map((x) => unitGen(unitIdx.get(x)!)))
      if (g !== gen.get(p.id)) {
        gen.set(p.id, g)
        changed = true
      }
    }
    if (!changed) break
  }

  // 3. Hôte de chaque bloc : celui qui l'accroche à l'arbre -----------------------------------
  const isBlood = (id: string) => rel.parents.get(id)!.length > 0
  const hostOf: (string | null)[] = units.map((ms) => {
    const blood = ms.filter(isBlood).sort((a, b) => gen.get(b)! - gen.get(a)! || cmp(a, b))
    return blood[0] ?? null
  })

  const kidsOfUnit = new Map<number, string[]>()
  for (const p of sorted) {
    const ps = rel.parents.get(p.id)!
    if (ps.length === 0) continue
    const u = unitIdx.get(ps[0])!
    if (!kidsOfUnit.has(u)) kidsOfUnit.set(u, [])
    kidsOfUnit.get(u)!.push(p.id)
  }

  // 4. Ordre des membres dans un bloc ------------------------------------------------------------
  const orderMembers = (u: number, host: string | null): string[] => {
    const ms = units[u]
    if (ms.length === 1) return [...ms]
    const nbrs = (m: string) => [...rel.partners.get(m)!].filter((x) => unitIdx.get(x) === u)
    const edges = ms.reduce((s, m) => s + nbrs(m).length, 0) / 2
    const maxDeg = Math.max(...ms.map((m) => nbrs(m).length))
    if (maxDeg <= 2 && edges === ms.length - 1) {
      // Chaîne (A – B – C) : on la déroule dans l'ordre.
      const ends = ms.filter((m) => nbrs(m).length === 1).sort(cmp)
      const start = host && ends.includes(host) ? host : ends[0]
      const out = [start]
      let prev: string | null = null
      let cur = start
      for (;;) {
        const next = nbrs(cur).find((x) => x !== prev && !out.includes(x))
        if (!next) break
        out.push(next)
        prev = cur
        cur = next
      }
      return out
    }
    // Cas complexe : l'hôte au centre, les autres de part et d'autre.
    const centre = host ?? ms[0]
    const others = ms.filter((m) => m !== centre).sort(cmp)
    return [
      ...others.filter((_, i) => i % 2 === 0).reverse(),
      centre,
      ...others.filter((_, i) => i % 2 === 1),
    ]
  }

  // 5. Construction de l'arbre de blocs ------------------------------------------------------------
  const placedUnits = new Set<number>()

  const blank = (key: string, personId: string | null, members: string[], g: number): Node => ({
    key, personId, members, gen: g, children: [], desc: 0, width: 0, childrenW: 0, x: 0, y: 0,
  })

  const makeFull = (u: number): Node => {
    placedUnits.add(u)
    const host = hostOf[u]
    const n = blank(`u${u}`, host, orderMembers(u, host), unitGen(u))
    for (const c of kidsOfUnit.get(u) ?? []) {
      const cu = unitIdx.get(c)!
      // Seul l'hôte d'un bloc l'accroche sous ses parents ; l'autre conjoint y est relié par un trait long.
      if (hostOf[cu] === c && !placedUnits.has(cu)) n.children.push(makeFull(cu))
    }
    return n
  }

  const roots: Node[] = []
  units.forEach((_, u) => {
    if (hostOf[u] === null && !placedUnits.has(u)) roots.push(makeFull(u))
  })
  // Filet de sécurité (données incohérentes, cycles) : tout le monde doit apparaître.
  units.forEach((_, u) => {
    if (!placedUnits.has(u)) roots.push(makeFull(u))
  })

  const countDesc = (n: Node): number => {
    n.desc = n.children.reduce((s, c) => s + c.members.length + countDesc(c), 0)
    return n.desc
  }
  roots.forEach(countDesc)

  // 6. Positions ---------------------------------------------------------------------------------
  const unitW = (n: Node) => n.members.length * cardW + (n.members.length - 1) * partnerGap
  const kids = (n: Node) => (collapsed.has(n.key) ? [] : n.children)

  const measure = (n: Node): number => {
    const ks = kids(n)
    n.childrenW = ks.reduce((s, c, i) => s + measure(c) + (i ? siblingGap : 0), 0)
    n.width = Math.max(unitW(n), n.childrenW)
    return n.width
  }
  const place = (n: Node, left: number) => {
    n.x = left + (n.width - unitW(n)) / 2
    n.y = pad + n.gen * (cardH + rowGap)
    let cx = left + (n.width - n.childrenW) / 2
    for (const c of kids(n)) {
      place(c, cx)
      cx += c.width + siblingGap
    }
  }

  let cursor = pad
  for (const r of roots) {
    measure(r)
    place(r, cursor)
    cursor += r.width + rootGap
  }

  // 7. Sortie : cartes, liens, couples, boutons ---------------------------------------------------
  const cardX = (n: Node, i: number) => n.x + i * (cardW + partnerGap)
  const cards: PlacedCard[] = []
  const links: string[] = []
  const couples: Couple[] = []
  const toggles: Toggle[] = []
  const centres: Record<string, { x: number; y: number }> = {}
  const ancestry: Record<string, string[]> = {}
  const drawn = new Map<number, Node>() // blocs visibles, par numéro de bloc
  const linked = new Set<string>() // enfants déjà reliés à leurs parents
  let maxY = 0

  /** Trait d'un bloc de parents vers la carte d'un enfant. */
  const linkChild = (n: Node, child: string, tx: number, ty: number) => {
    const idxs = rel.parents
      .get(child)!
      .map((pid) => n.members.indexOf(pid))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b)
    const centre = (i: number) => cardX(n, i) + cardW / 2
    let sx: number
    let sy: number
    if (idxs.length >= 2) {
      sx = (centre(idxs[0]) + centre(idxs[idxs.length - 1])) / 2 // milieu du couple
      sy = n.y + avatarCy
    } else {
      sx = idxs.length === 1 ? centre(idxs[0]) : n.x + unitW(n) / 2
      sy = n.y + cardH
    }
    links.push(elbow(sx, sy, tx, ty, n.y + cardH + rowGap / 2))
  }

  const visit = (n: Node, path: string[]) => {
    drawn.set(unitIdx.get(n.members[0])!, n)
    n.members.forEach((id, i) => {
      cards.push({ key: id, personId: id, x: cardX(n, i), y: n.y })
      centres[id] = { x: n.x + unitW(n) / 2, y: n.y }
      ancestry[id] = path
    })
    maxY = Math.max(maxY, n.y + cardH)

    for (let i = 0; i < n.members.length - 1; i++) {
      if (rel.partners.get(n.members[i])!.has(n.members[i + 1])) {
        couples.push({ x1: cardX(n, i) + cardW, x2: cardX(n, i + 1), y: n.y + avatarCy })
      }
    }

    if (n.children.length > 0) {
      toggles.push({
        key: n.key,
        x: n.x + unitW(n) / 2,
        y: n.y + cardH,
        from: n.members.length > 1 ? n.y + avatarCy : n.y + cardH,
        collapsed: collapsed.has(n.key),
        count: n.desc,
      })
    }

    for (const c of kids(n)) {
      const child = c.personId!
      linkChild(n, child, cardX(c, c.members.indexOf(child)) + cardW / 2, c.y)
      linked.add(child)
      visit(c, [...path, n.key])
    }
  }
  roots.forEach((r) => visit(r, []))

  // Conjoints qui ont aussi leurs parents dans l'arbre : trait long de leurs parents jusqu'à leur carte.
  for (const p of sorted) {
    const ps = rel.parents.get(p.id)!
    if (ps.length === 0) continue
    const cu = unitIdx.get(p.id)!
    const cn = drawn.get(cu)
    const pn = drawn.get(unitIdx.get(ps[0])!)
    if (!cn || !pn || linked.has(p.id)) continue
    const i = cn.members.indexOf(p.id)
    linkChild(pn, p.id, cardX(cn, i) + cardW / 2, cn.y)
  }

  // Une branche est visée au centre de son bloc (le couple), qui est aussi le centre de ses descendants.
  const cardCentre = (n: Node) => ({ personId: n.personId ?? n.members[0], x: n.x + unitW(n) / 2, y: n.y })
  const top = roots.length === 1 ? kids(roots[0]) : roots
  const branches: Branch[] = top.map(cardCentre)

  return {
    width: cursor - rootGap + pad,
    height: maxY + pad + 24, // 24 px : boutons de repli sous la dernière rangée
    cards,
    links,
    couples,
    toggles,
    branches,
    focus: { x: roots[0].x + unitW(roots[0]) / 2, y: roots[0].y },
    centres,
    ancestry,
  }
}
