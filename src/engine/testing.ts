/**
 * Aides pour écrire des tests lisibles. Ne pas utiliser dans le jeu.
 */
import { posKey, type Direction, type Pos } from './geometry'
import type { GoalDefinition } from './goals/goals'
import { pieceActions, type Action } from './moves'
import type { PieceType, Side } from './pieces/pieces'
import { powerCount } from './powers/powers'
import { createLevel, findPiece, pieceAt, unitsFromAscii, type GameState, type UnitSpec } from './state'

export interface TestLevelOptions {
  /** Plateau en texte (voir `parseBoard`). */
  readonly terrain: readonly string[]
  /** Pièces en texte, alignées sur le plateau (voir `unitsFromAscii`). */
  readonly units: readonly string[]
  /** Case du héros ; par défaut la première pièce du joueur en ordre de lecture. */
  readonly hero?: Pos
  /** Par défaut : le joueur avance vers le haut, l'ennemi vers le bas. */
  readonly forward?: Readonly<Record<Side, Direction>>
  /** Par défaut : capturer toutes les pièces adverses. */
  readonly goal?: GoalDefinition
  /** Statistiques et pouvoirs à forcer, par case « x,y ». */
  readonly stats?: Readonly<
    Record<string, Partial<Pick<UnitSpec, 'id' | 'hp' | 'maxHp' | 'atk' | 'def' | 'res' | 'spd' | 'powers'>>>
  >
  /**
   * Barème des statistiques. `classic` (par défaut) : petits PV et ATQ d'origine,
   * DÉF, RÉS et VIT à 0, donc dégâts = ATQ et jamais de double attaque — pour tester
   * les règles sans dépendre de l'équilibrage. `real` : statistiques du jeu.
   */
  readonly scale?: 'classic' | 'real'
}

/** Barème classique des tests : PV et ATQ d'origine des pièces. */
export const CLASSIC_STATS: Readonly<Record<PieceType, { readonly hp: number; readonly atk: number }>> = {
  king: { hp: 4, atk: 1 },
  queen: { hp: 3, atk: 3 },
  rook: { hp: 3, atk: 2 },
  bishop: { hp: 2, atk: 2 },
  knight: { hp: 2, atk: 2 },
  pawn: { hp: 1, atk: 1 },
}
/** Vigueur et Force dans le barème classique. */
export const CLASSIC_VIGOR = 2
export const CLASSIC_STRENGTH = 1

export function testLevel(options: TestLevelOptions): GameState {
  const classic = (options.scale ?? 'classic') === 'classic'
  const units = unitsFromAscii(options.units).map((unit) => {
    const forced = options.stats?.[posKey(unit.at)]
    if (!classic) return { ...unit, ...forced }
    const powers = forced?.powers ?? []
    const base = CLASSIC_STATS[unit.type]
    const maxHp = base.hp + CLASSIC_VIGOR * powerCount(powers, 'vigor')
    return {
      ...unit,
      maxHp,
      hp: maxHp,
      atk: base.atk + CLASSIC_STRENGTH * powerCount(powers, 'strength'),
      def: 0,
      res: 0,
      spd: 0,
      ...forced,
      // Des PV forcés sans PV max : le maximum suit.
      ...(forced?.hp !== undefined && forced.maxHp === undefined ? { maxHp: Math.max(forced.hp, maxHp) } : {}),
    }
  })
  const firstPlayer = units.find((unit) => unit.side === 'player')
  const hero = options.hero ?? firstPlayer?.at
  if (!hero) throw new Error('Niveau de test sans pièce du joueur')
  return createLevel({
    terrain: options.terrain,
    units,
    hero,
    forward: options.forward ?? { player: 'up', enemy: 'down' },
    goal: options.goal ?? { kind: 'eliminate' },
  })
}

/** Identifiant de la pièce sur une case (lève une erreur s'il n'y en a pas). */
export function idAt(state: GameState, x: number, y: number): string {
  const piece = pieceAt(state, { x, y })
  if (!piece) throw new Error(`Aucune pièce en (${x}, ${y})`)
  return piece.id
}

/** Cases (« x,y », triées) où la pièce peut se déplacer sans attaquer. */
export function moveKeys(state: GameState, pieceId: string): string[] {
  return pieceActions(state, pieceId)
    .flatMap((action) => (action.kind === 'move' ? [posKey(action.to)] : []))
    .sort()
}

/** Cases (« x,y », triées, sans doublon) des pièces que la pièce peut attaquer. */
export function attackKeys(state: GameState, pieceId: string): string[] {
  const keys = pieceActions(state, pieceId).flatMap((action) =>
    action.kind === 'attack' ? [posKey(action.target)] : [],
  )
  return [...new Set(keys)].sort()
}

/** Actions d'attaque d'une pièce contre une case donnée. */
export function attacksOn(state: GameState, pieceId: string, target: Pos): Action[] {
  return pieceActions(state, pieceId).filter(
    (action) => action.kind === 'attack' && posKey(action.target) === posKey(target),
  )
}

/** Case actuelle d'une pièce, en « x,y ». */
export function where(state: GameState, pieceId: string): string | undefined {
  const piece = findPiece(state, pieceId)
  return piece ? posKey(piece.pos) : undefined
}
