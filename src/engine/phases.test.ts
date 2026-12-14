import { describe, expect, it } from 'vitest'
import { applyAction, IllegalActionError } from './apply'
import { legalActions, pieceActions } from './moves'
import { idAt, testLevel } from './testing'

const move = (pieceId: string, x: number, y: number) => ({ kind: 'move' as const, pieceId, to: { x, y } })
const PASS = { kind: 'pass' as const }

describe('phases', () => {
  const level = () => testLevel({ terrain: ['.....', '.....', '.....'], units: ['...rn', '', 'KR...'] })

  it('chaque unité du joueur agit une fois, puis la phase ennemie commence', () => {
    let state = level()
    const king = idAt(state, 0, 2)
    const rook = idAt(state, 1, 2)
    state = applyAction(state, move(king, 0, 1)).state
    expect(state.sideToMove).toBe('player')
    expect(state.acted).toEqual([king])
    // Le Roi a agi : il ne peut plus bouger, la Tour si.
    expect(pieceActions(state, king)).toEqual([])
    expect(() => applyAction(state, move(king, 0, 0))).toThrow(IllegalActionError)
    expect(legalActions(state).some((action) => action.kind !== 'pass' && action.pieceId === rook)).toBe(true)
    state = applyAction(state, move(rook, 1, 1)).state
    expect(state.sideToMove).toBe('enemy')
    expect(state.acted).toEqual([])
    expect(state.round).toBe(1)
  })

  it('finir le tour plus tôt : les unités restantes attendent', () => {
    let state = level()
    state = applyAction(state, move(idAt(state, 0, 2), 0, 1)).state
    state = applyAction(state, PASS).state
    expect(state.sideToMove).toBe('enemy')
    // Après la phase ennemie, un nouveau tour commence.
    state = applyAction(state, PASS).state
    expect(state.sideToMove).toBe('player')
    expect(state.round).toBe(2)
  })

  it('deux phases d’affilée sans aucune action : blocage', () => {
    let state = level()
    state = applyAction(state, PASS).state
    expect(state.consecutivePasses).toBe(1)
    state = applyAction(state, PASS).state
    expect(state).toMatchObject({ status: 'lost', endReason: 'stalemate' })
  })
})
