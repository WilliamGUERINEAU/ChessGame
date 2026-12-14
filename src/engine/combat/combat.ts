import { isStandable, terrainAt, type Board } from '../board/board'
import { add, ALL_DIRECTIONS, kingDistance, stepToward, type Pos } from '../geometry'
import { PIECES, type MoveType, type Piece, type PieceType, type Weapon } from '../pieces/pieces'
import { pieceAt, type GameState } from '../state'

export const weaponOf = (piece: { readonly type: PieceType }): Weapon => PIECES[piece.type].weapon
export const moveTypeOf = (piece: { readonly type: PieceType }): MoveType => PIECES[piece.type].moveType

/** Bonus (ou malus) d'ATQ du triangle des armes : 30 % de l'ATQ, arrondi à l'inférieur. */
export const TRIANGLE_RATE = 0.3
/** Écart de vitesse à partir duquel une unité frappe deux fois. */
export const DOUBLE_ATTACK_SPEED = 5

const BEATS: Readonly<Partial<Record<Weapon, Weapon>>> = { sword: 'axe', axe: 'lance', lance: 'sword' }

/** +1 si l'arme de l'attaquant domine celle de la cible, −1 si elle est dominée, 0 sinon. */
export function triangleEdge(attacker: Weapon, target: Weapon): -1 | 0 | 1 {
  if (BEATS[attacker] === target) return 1
  if (BEATS[target] === attacker) return -1
  return 0
}

/** Bonus d'ATQ du triangle pour cette ATQ : ±30 % (ATQ 7 → ±2). */
export function triangleBonus(atk: number, attacker: Weapon, target: Weapon): number {
  return triangleEdge(attacker, target) * Math.floor(atk * TRIANGLE_RATE)
}

/** Dégâts d'un coup : ATQ (± triangle) moins DÉF (ou RÉS contre la magie), jamais négatifs. */
export function strikeDamage(attacker: Piece, target: Piece): number {
  const weapon = weaponOf(attacker)
  const attack = attacker.atk + triangleBonus(attacker.atk, weapon, weaponOf(target))
  const guard = weapon === 'magic' ? target.res : target.def
  return Math.max(0, attack - guard)
}

/** Nombre de coups portés lors d'une attaque : 2 si l'attaquant est nettement plus rapide. */
export function strikeCount(attacker: Piece, target: Piece): number {
  return attacker.spd >= target.spd + DOUBLE_ATTACK_SPEED ? 2 : 1
}

/** Dégâts du premier coup réellement subis : aucun si le bouclier de la cible est encore actif. */
export function damageTaken(attacker: Piece, target: Piece): number {
  return target.shieldActive ? 0 : strikeDamage(attacker, target)
}

/** La cible tombe-t-elle sous l'attaque (double attaque comprise, bouclier compris) ? */
export function wouldKill(attacker: Piece, target: Piece): boolean {
  const damage = strikeDamage(attacker, target)
  const total = damageTaken(attacker, target) + (strikeCount(attacker, target) - 1) * damage
  return target.hp - total <= 0
}

/** La pièce peut-elle se tenir sur cette case ? Un volant se pose aussi sur l'eau ; la cavalerie évite la forêt. */
export function standableFor(board: Board, p: Pos, piece: { readonly type: PieceType }): boolean {
  const terrain = terrainAt(board, p)
  const moveType = moveTypeOf(piece)
  if (terrain === 'water') return moveType === 'flying'
  if (terrain === 'forest' && moveType === 'cavalry') return false
  return isStandable(board, p)
}

/**
 * Où finit l'attaquant quand sa cible survit :
 * - `stopBefore` : attaque en glissade depuis 2 cases ou plus → case juste avant la cible ;
 * - `land` : attaque adjacente ou saut → une des cases voisines libres de la cible
 *   (8 directions), au choix ; si `options` est vide, il reste sur sa case.
 *
 * Avec Perçage, la case juste avant la cible peut être occupée par l'allié traversé :
 * l'attaquant reste alors sur sa case.
 */
export type SurvivedApproach =
  | { readonly kind: 'stopBefore'; readonly at: Pos }
  | { readonly kind: 'land'; readonly options: readonly Pos[] }

export function survivedApproach(
  state: Pick<GameState, 'board' | 'pieces'>,
  attacker: Piece,
  target: Piece,
): SurvivedApproach {
  const movement = PIECES[attacker.type].movement
  if (movement.kind === 'slide' && kingDistance(attacker.pos, target.pos) >= 2) {
    const dir = stepToward(attacker.pos, target.pos)
    const at = { x: target.pos.x - dir.x, y: target.pos.y - dir.y }
    return pieceAt(state, at) ? { kind: 'land', options: [] } : { kind: 'stopBefore', at }
  }
  return { kind: 'land', options: landingOptions(state, attacker, target) }
}

/**
 * Cases voisines de la cible (diagonales comprises) où l'attaquant peut atterrir :
 * sur le plateau, praticables pour lui et libres. Sa propre case compte comme libre.
 */
export function landingOptions(
  state: Pick<GameState, 'board' | 'pieces'>,
  attacker: Piece,
  target: Piece,
): Pos[] {
  return ALL_DIRECTIONS.map((v) => add(target.pos, v)).filter((p) => {
    if (!standableFor(state.board, p, attacker)) return false
    const occupant = pieceAt(state, p)
    return occupant === undefined || occupant.id === attacker.id
  })
}
