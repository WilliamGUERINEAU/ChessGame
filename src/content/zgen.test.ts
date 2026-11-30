import { it } from 'vitest'
import { createLevel } from '../engine'
import { generateRun } from './generator'

it('échantillon', () => {
  const start = performance.now()
  const goals: Record<string, number> = {}
  const themes: Record<string, number> = {}
  let maxRun = 0
  for (let seed = 1; seed <= 40; seed++) {
    const t0 = performance.now()
    const run = generateRun(seed)
    maxRun = Math.max(maxRun, performance.now() - t0)
    for (const level of run) {
      createLevel(level.definition)
      const key = `${level.id}:${level.definition.goal.kind}`
      goals[key] = (goals[key] ?? 0) + 1
      themes[level.theme] = (themes[level.theme] ?? 0) + 1
    }
  }
  console.log('G temps moyen par run', ((performance.now() - start) / 40).toFixed(0), 'ms, max', maxRun.toFixed(0), 'ms')
  console.log('G objectifs', JSON.stringify(goals))
  console.log('G thèmes', JSON.stringify(themes))
  for (const level of generateRun(7)) {
    const grid = level.definition.terrain.map((row) => [...row])
    for (const unit of level.definition.units) {
      const ch = { king: 'k', queen: 'q', rook: 'r', bishop: 'b', knight: 'n', pawn: 'p' }[unit.type]
      grid[unit.at.y][unit.at.x] = unit.side === 'player' ? ch.toUpperCase() : ch
    }
    console.log('G', level.id, level.definition.goal.kind, level.theme, level.nameKey, JSON.stringify(level.definition.goal))
    for (const row of grid) console.log('G   ' + row.join(''))
    if (level.definition.reinforcements) console.log('G   renforts', JSON.stringify(level.definition.reinforcements.map((w) => [w.round, w.units.map((u) => `${u.type}@${u.at.x},${u.at.y}`)])))
  }
}, 600000)
