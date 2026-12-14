import { useTranslation } from 'react-i18next'
import {
  previewAttack,
  strikeCount,
  strikeDamage,
  triangleEdge,
  weaponOf,
  type GameState,
  type Piece,
  type Pos,
} from '../../engine'
import { PieceGlyph } from '../board/PieceGlyph'

export interface CombatForecastProps {
  readonly state: GameState
  readonly attacker: Piece
  readonly target: Pos
  readonly onConfirm: () => void
  readonly onCancel: () => void
}

/**
 * Prévision de combat, face à face : PV avant et après, dégâts par coup (×2 en double
 * attaque), avantage du triangle des armes, riposte éventuelle. Rien n'est joué avant
 * la confirmation.
 */
export function CombatForecast({ state, attacker, target, onConfirm, onCancel }: CombatForecastProps) {
  const { t } = useTranslation()
  const defender = state.pieces.find((piece) => piece.pos.x === target.x && piece.pos.y === target.y)
  const action = defender ? { kind: 'attack' as const, pieceId: attacker.id, target } : null
  if (!defender || !action) return null
  const preview = previewAttack(state, action)
  const hits = strikeCount(attacker, defender)
  const perHit = defender.shieldActive && hits === 1 ? 0 : strikeDamage(attacker, defender)
  const edge = triangleEdge(weaponOf(attacker), weaponOf(defender))
  const defenderAfter = preview.kills ? 0 : Math.max(0, defender.hp - preview.damage)
  const attackerAfter = preview.attackerDies ? 0 : Math.max(0, attacker.hp - preview.riposteDamage)

  return (
    <section className="forecast" aria-live="polite" aria-label={t('forecast.title')}>
      <div className="forecast-side forecast-side--player">
        <svg viewBox="0 0 100 100" className="forecast-glyph piece--player" aria-hidden="true">
          <PieceGlyph type={attacker.type} />
        </svg>
        <span className="forecast-name">
          {t(`pieces.${attacker.type}`)}
          {edge !== 0 && (
            <span className={edge > 0 ? 'forecast-edge forecast-edge--up' : 'forecast-edge forecast-edge--down'}>
              {edge > 0 ? '▲' : '▼'} {t(edge > 0 ? 'forecast.advantage' : 'forecast.disadvantage')}
            </span>
          )}
        </span>
        <span className="forecast-hp">
          {t('stats.hp')} {attacker.hp} → <strong>{attackerAfter}</strong>
        </span>
        <span className="forecast-dmg">
          {t('forecast.damage', { damage: perHit })}
          {hits === 2 && <strong> ×2</strong>}
        </span>
      </div>
      <div className="forecast-versus" aria-hidden="true">
        VS
      </div>
      <div className="forecast-side forecast-side--enemy">
        <svg viewBox="0 0 100 100" className="forecast-glyph piece--enemy" aria-hidden="true">
          <PieceGlyph type={defender.type} />
        </svg>
        <span className="forecast-name">{t(`pieces.${defender.type}`)}</span>
        <span className="forecast-hp">
          {t('stats.hp')} {defender.hp} → <strong>{defenderAfter}</strong>
        </span>
        <span className="forecast-dmg">
          {preview.riposteDamage > 0 ? t('forecast.riposte', { damage: preview.riposteDamage }) : t('forecast.noRiposte')}
        </span>
      </div>
      <div className="forecast-actions">
        <button type="button" className="button-primary" onClick={onConfirm}>
          {t('forecast.attack')}
        </button>
        <button type="button" className="button-secondary" onClick={onCancel}>
          {t('forecast.cancel')}
        </button>
      </div>
    </section>
  )
}
