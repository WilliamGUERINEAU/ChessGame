import { describe, expect, it } from 'vitest'
import { applyAction } from '../apply'
import { PIECES } from '../pieces/pieces'
import { findPiece } from '../state'
import { attackKeys, idAt, moveKeys, testLevel } from '../testing'
import { strikeCount, strikeDamage, triangleBonus, weaponOf } from './combat'

const real = (terrain: string[], units: string[], stats = {}) => testLevel({ terrain, units, stats, scale: 'real' })

describe('triangle des armes', () => {
  it('épée > hache > lance > épée : ±30 % de l’ATQ', () => {
    expect(triangleBonus(7, 'sword', 'axe')).toBe(2)
    expect(triangleBonus(7, 'axe', 'sword')).toBe(-2)
    expect(triangleBonus(7, 'axe', 'lance')).toBe(2)
    expect(triangleBonus(7, 'lance', 'sword')).toBe(2)
    expect(triangleBonus(7, 'magic', 'sword')).toBe(0)
    expect(triangleBonus(7, 'sword', 'sword')).toBe(0)
  })

  it('l’arme est fixée par le type', () => {
    expect(['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].map((type) => weaponOf({ type: type as never }))).toEqual([
      'sword',
      'magic',
      'axe',
      'magic',
      'lance',
      'sword',
    ])
  })
})

describe('dégâts', () => {
  it('physique : ATQ ± triangle − DÉF ; magie : ATQ − RÉS ; jamais négatifs', () => {
    const state = real(['....', '....'], ['KRQ.', 'nbp.'])
    const [king, rook, queen] = [idAt(state, 0, 0), idAt(state, 1, 0), idAt(state, 2, 0)].map((id) => findPiece(state, id)!)
    const [knight, bishop, pawn] = [idAt(state, 0, 1), idAt(state, 1, 1), idAt(state, 2, 1)].map((id) => findPiece(state, id)!)
    // Roi (épée) contre Cavalier (lance) : désavantage.
    expect(strikeDamage(king, knight)).toBe(PIECES.king.atk - 2 - PIECES.knight.def)
    // Tour (hache) contre Cavalier (lance) : avantage.
    expect(strikeDamage(rook, knight)).toBe(PIECES.rook.atk + 2 - PIECES.knight.def)
    // Dame (magie) contre Pion : RÉS, sans triangle.
    expect(strikeDamage(queen, pawn)).toBe(PIECES.queen.atk - PIECES.pawn.res)
    // Cavalier (lance) contre Tour (hache) : désavantage, DÉF élevée → aucun dégât.
    expect(strikeDamage(knight, rook)).toBe(0)
    expect(strikeDamage(bishop, rook)).toBe(PIECES.bishop.atk - PIECES.rook.res)
  })

  it('double attaque : nettement plus rapide (+5 VIT), l’attaquant frappe deux fois', () => {
    const state = real(['.....'], ['B...r'], { '4,0': { hp: 20, maxHp: 20 } })
    const bishop = findPiece(state, idAt(state, 0, 0))!
    const rook = findPiece(state, idAt(state, 4, 0))!
    expect(strikeCount(bishop, rook)).toBe(2)
    expect(strikeCount(rook, bishop)).toBe(1)
  })

  it('une attaque à double coup inflige deux fois les dégâts', () => {
    const state = real(['....', '....', '....', '....'], ['B...', '', '', '...r'], { '3,3': { hp: 20, maxHp: 20 } })
    const { state: after, events } = applyAction(state, { kind: 'attack', pieceId: idAt(state, 0, 0), target: { x: 3, y: 3 } })
    const hits = events.filter((event) => event.type === 'attack')
    expect(hits).toHaveLength(2)
    const each = PIECES.bishop.atk - PIECES.rook.res
    expect(findPiece(after, idAt(state, 3, 3))?.hp).toBe(20 - 2 * each)
  })
})

describe('types de déplacement', () => {
  it('cavalerie : jamais dans la forêt', () => {
    const state = real(['..f.', '....', '....'], ['...p', '....', 'N...'])
    expect(moveKeys(state, idAt(state, 0, 2))).not.toContain('2,0')
    expect(moveKeys(state, idAt(state, 0, 2))).toContain('1,0')
  })

  it('volant : survole l’eau et s’y pose, la forêt ne l’arrête pas', () => {
    const flying = real(['....', '.~..', '..f.', '....'], ['B...', '', '', '...p'])
    const bishop = idAt(flying, 0, 0)
    expect(moveKeys(flying, bishop)).toEqual(['1,1', '2,2'])
    expect(attackKeys(flying, bishop)).toEqual(['3,3'])
  })

  it('cuirassé : glissades limitées à 3 cases', () => {
    const state = real(['......', '......'], ['R.....', '.....p'])
    expect(moveKeys(state, idAt(state, 0, 0)).filter((key) => key.endsWith(',0'))).toEqual(['1,0', '2,0', '3,0'])
  })
})
