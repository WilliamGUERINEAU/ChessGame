import { describe, expect, it } from 'vitest'
import { applyAction, createLevel, createRng, isStandable, legalActions, parseBoard, posKey } from '../engine'
import { chooseAction } from '../engine/ai/ai'
import { MAX_ARMY } from '../run/run'
import en from '../i18n/locales/en.json'
import fr from '../i18n/locales/fr.json'
import { dailySeed, exitsAreFar, generateRun, localDate, NAMES_PER_THEME, RUN_LENGTH, type GeneratedLevel } from './generator'
import { boardIsConnected, zoneIsSafe } from './validation'

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)
const RUNS = SEEDS.map((seed) => generateRun(seed))
const LEVELS: GeneratedLevel[] = RUNS.flat()

const translate = (locale: Record<string, unknown>, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], locale)

describe('générateur de niveaux', () => {
  it('produit des runs de six niveaux, identiques pour une même graine', () => {
    for (const run of RUNS) expect(run).toHaveLength(RUN_LENGTH)
    expect(generateRun(123)).toEqual(generateRun(123))
    expect(generateRun(123)).not.toEqual(generateRun(124))
  })

  it('varie les objectifs et les thèmes, et finit toujours par une capture', () => {
    const goals = new Set(LEVELS.map((level) => level.definition.goal.kind))
    expect([...goals].sort()).toEqual(['capture', 'eliminate', 'intercept', 'survive'])
    expect(new Set(LEVELS.map((level) => level.theme)).size).toBeGreaterThanOrEqual(4)
    for (const run of RUNS) expect(run[RUN_LENGTH - 1].definition.goal.kind).toBe('capture')
    // Le premier niveau est une mise en jambes : tout capturer, deux ennemis.
    for (const run of RUNS) {
      expect(run[0].definition.goal.kind).toBe('eliminate')
      expect(run[0].definition.units.filter((unit) => unit.side === 'enemy')).toHaveLength(2)
    }
  })

  it('chaque niveau respecte les règles des niveaux fixes', () => {
    for (const level of LEVELS) {
      const { definition } = level
      const where = `${level.id} (${level.definition.goal.kind})`
      const state = createLevel(definition)
      expect(state.status, where).toBe('ongoing')
      expect(legalActions(state).some((action) => action.kind !== 'pass'), where).toBe(true)
      expect(boardIsConnected(definition.terrain), where).toBe(true)
      expect(zoneIsSafe(definition, level.deployment), where).toBe(true)
      // Zone praticable, assez grande, sans ennemi ; armée type dans la zone.
      const board = parseBoard(definition.terrain)
      const zone = new Set(level.deployment.map(posKey))
      expect(level.deployment.length).toBeGreaterThanOrEqual(MAX_ARMY)
      for (const cell of level.deployment) expect(isStandable(board, cell), where).toBe(true)
      for (const unit of definition.units) {
        expect(zone.has(posKey(unit.at)), `${where} ${unit.type}`).toBe(unit.side === 'player')
      }
      // Tous les Pions naissent avec Promotion, renforts compris.
      const all = [...definition.units, ...(definition.reinforcements ?? []).flatMap((wave) => wave.units)]
      for (const unit of all.filter((u) => u.type === 'pawn')) expect(unit.powers, where).toContain('promotion')
      if (definition.goal.kind === 'intercept') expect(exitsAreFar(definition), where).toBe(true)
      if (definition.goal.kind === 'survive') expect(definition.reinforcements?.length, where).toBeGreaterThan(0)
    }
  })

  it('chaque niveau a un nom en français et en anglais', () => {
    expect(NAMES_PER_THEME).toBeGreaterThan(0)
    for (const level of LEVELS) {
      for (const locale of [fr, en]) expect(translate(locale, level.nameKey), level.nameKey).toEqual(expect.any(String))
    }
  })

  it('le Run du jour a la même graine toute la journée, une autre le lendemain', () => {
    expect(dailySeed('2026-11-30')).toBe(dailySeed('2026-11-30'))
    expect(dailySeed('2026-11-30')).not.toBe(dailySeed('2026-12-01'))
    expect(localDate(new Date(2026, 10, 30, 23, 59))).toBe('2026-11-30')
  })

  it(
    'le joueur simulé gagne la majorité des niveaux générés (meilleure de deux forces)',
    () => {
      let wins = 0
      const levels = [generateRun(1001), generateRun(1002)].flat()
      for (const [index, level] of levels.entries()) {
        const passive = level.definition.goal.kind === 'survive' || level.definition.goal.kind === 'intercept'
        let won = false
        for (const depth of [3, 4]) {
          let state = createLevel(level.definition)
          const rng = createRng(index * 7 + depth)
          for (let ply = 0; ply < 120 && state.status === 'ongoing'; ply++) {
            const enemy = state.sideToMove === 'enemy'
            const action = chooseAction(
              state,
              enemy
                ? { depth: level.aiDepth, aggression: level.aiAggression, boldness: level.aiBoldness, rng }
                : { depth, rng, playerApproach: passive ? 0.3 : 2, heroApproach: passive ? 0 : 0.5 },
            )
            state = applyAction(state, action).state
          }
          if (state.status === 'won') {
            won = true
            break
          }
        }
        if (won) wins++
      }
      // Calibrage (12 runs) : environ deux tiers de victoires, défaites variées.
      expect(wins / levels.length).toBeGreaterThanOrEqual(0.5)
    },
    600_000,
  )
})
