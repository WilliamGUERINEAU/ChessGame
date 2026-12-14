import { useTranslation } from 'react-i18next'
import { moveTypeOf, weaponOf, type PieceType } from '../engine'

export interface UnitStatsProps {
  readonly type: PieceType
  readonly level: number
  readonly hp: number
  readonly maxHp: number
  readonly atk: number
  readonly def: number
  readonly res: number
  readonly spd: number
  /** Expérience vers le niveau suivant (armée du run seulement). */
  readonly xp?: number
}

/** Fiche de statistiques d'une unité : niveau, arme (couleur du triangle), déplacement, stats. */
export function UnitStats({ type, level, hp, maxHp, atk, def, res, spd, xp }: UnitStatsProps) {
  const { t } = useTranslation()
  const weapon = weaponOf({ type })
  return (
    <span className="unit-stats">
      <span className="unit-stats-head">
        <span className="unit-level">{t('stats.level', { level })}</span>
        <span className={`weapon-chip weapon-chip--${weapon}`}>{t(`weapons.${weapon}`)}</span>
        <span className="move-chip">{t(`moveTypes.${moveTypeOf({ type })}`)}</span>
        {xp !== undefined && <span className="unit-xp">{t('stats.xp', { xp })}</span>}
      </span>
      <span className="unit-stats-grid">
        <span>
          {t('stats.hp')} <strong>{hp === maxHp ? maxHp : `${hp}/${maxHp}`}</strong>
        </span>
        <span>
          {t('stats.atk')} <strong>{atk}</strong>
        </span>
        <span>
          {t('stats.def')} <strong>{def}</strong>
        </span>
        <span>
          {t('stats.res')} <strong>{res}</strong>
        </span>
        <span>
          {t('stats.spd')} <strong>{spd}</strong>
        </span>
      </span>
    </span>
  )
}
