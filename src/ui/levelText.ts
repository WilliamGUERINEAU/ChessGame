import type { TFunction } from 'i18next'
import { boardCells, parseBoard, terrainAt, type PieceType, type Terrain } from '../engine'
import type { LevelContent } from '../content/levels'

export function levelName(level: LevelContent, t: TFunction): string {
  return t(level.nameKey)
}

/** Description du niveau : texte écrit pour un niveau fixe, composée d'après le contenu pour un niveau généré. */
export function levelDescription(level: LevelContent, t: TFunction): string {
  if (level.descriptionKey) return t(level.descriptionKey)
  const { definition } = level
  const enemies = definition.units.filter((unit) => unit.side === 'enemy')
  const counts = new Map<PieceType, number>()
  for (const unit of enemies) counts.set(unit.type, (counts.get(unit.type) ?? 0) + 1)
  const pieces = [...counts]
    .map(([type, count]) => (count > 1 ? `${t(`pieces.${type}`)} ×${count}` : t(`pieces.${type}`)))
    .join(', ')
  const board = parseBoard(definition.terrain)
  const terrains = [
    ...new Set(boardCells(board).map((p) => terrainAt(board, p)).filter((x): x is Terrain => x !== null && x !== 'floor')),
  ]
  const parts = [t('gen.enemies', { count: enemies.length, pieces })]
  const waves = (definition.reinforcements ?? []).reduce((sum, wave) => sum + wave.units.length, 0)
  if (waves > 0) parts.push(t('gen.reinforcements', { count: waves }))
  parts.push(
    terrains.length > 0
      ? t('gen.terrains', { terrains: terrains.map((terrain) => t(`terrain.${terrain}.name`).toLowerCase()).join(', ') })
      : t('gen.open'),
  )
  return parts.join(' ')
}
