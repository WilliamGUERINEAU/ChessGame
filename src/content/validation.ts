import {
  boardCells,
  createLevel,
  isStandable,
  parseBoard,
  pieceActions,
  posKey,
  type LevelDefinition,
  type PieceType,
  type Pos,
  type PowerId,
} from '../engine'
import { add, ALL_DIRECTIONS } from '../engine/geometry'

/** Pièces « sondes » : les plus longues portées possibles au premier coup. */
const PROBES: ReadonlyArray<readonly [PieceType, readonly PowerId[]]> = [
  ['queen', ['forester']],
  ['knight', []],
  ['king', ['reach']],
  ['pawn', ['reach', 'forester']],
]

/**
 * Aucune pièce placée dans la zone de déploiement ne peut attaquer dès son premier
 * coup, même la plus longue portée possible, et même sans les murs (décoratifs).
 */
export function zoneIsSafe(definition: LevelDefinition, deployment: readonly Pos[]): boolean {
  const enemies = definition.units.filter((unit) => unit.side === 'enemy')
  const withoutWalls = definition.terrain.map((row) => row.replaceAll('#', '.'))
  for (const terrain of [definition.terrain, withoutWalls]) {
    for (const cell of deployment) {
      for (const [type, powers] of PROBES) {
        const state = createLevel({
          ...definition,
          terrain,
          units: [...enemies, { type, side: 'player', at: cell, powers }],
          hero: cell,
          goal: { kind: 'eliminate' },
          reinforcements: [],
        })
        const attacks = state.pieces
          .filter((piece) => piece.side === 'player')
          .flatMap((piece) => pieceActions(state, piece.id))
          .some((action) => action.kind === 'attack')
        if (attacks) return false
      }
    }
  }
  return true
}

/** Toutes les cases praticables sont reliées entre elles (pas de Roi). */
export function boardIsConnected(terrain: readonly string[]): boolean {
  const board = parseBoard(terrain)
  const cells = boardCells(board).filter((p) => isStandable(board, p))
  if (cells.length === 0) return false
  const seen = new Set([posKey(cells[0])])
  const queue = [cells[0]]
  while (queue.length > 0) {
    const current = queue.shift() as Pos
    for (const v of ALL_DIRECTIONS) {
      const next = add(current, v)
      if (isStandable(board, next) && !seen.has(posKey(next))) {
        seen.add(posKey(next))
        queue.push(next)
      }
    }
  }
  return seen.size === cells.length
}
