import {
  createLevel,
  createRng,
  isStandable,
  parseBoard,
  pieceActions,
  posKey,
  seedFromString,
  standableFor,
  type GoalDefinition,
  type LevelDefinition,
  type PieceType,
  type Pos,
  type Rng,
  type UnitSpec,
} from '../engine'
import { resolveAction } from '../engine/apply'
import { DEFAULT_LEVEL_AI, type LevelContent } from './levels'
import { withStartingPowers } from './rules'
import { boardIsConnected, zoneIsSafe } from './validation'

/**
 * Générateur de niveaux : à partir de la graine d'un run, six niveaux de 9 × 10
 * cases, de plus en plus difficiles, aux objectifs variés. Chaque niveau respecte
 * les règles vérifiées par les tests des niveaux fixes : plateau d'un seul tenant,
 * zone de déploiement praticable, aucune prise possible au premier coup depuis la
 * zone, ennemis hors de portée immédiate des sorties.
 */

export const RUN_LENGTH = 6
export type GeneratedGoal = GoalDefinition['kind']

/** Thème dominant du terrain : il donne son nom au niveau. */
export type Theme = 'plain' | 'forest' | 'lake' | 'ice' | 'ruins'

export interface GeneratedLevel extends LevelContent {
  readonly theme: Theme
}

const WIDTH = 9
const HEIGHT = 10
const HERO: Pos = { x: 4, y: 9 }
/** Zone de départ : 3 × 2 cases au centre de la dernière rangée. */
const ZONE: readonly Pos[] = [3, 4, 5].flatMap((x) => [8, 9].map((y) => ({ x, y })))
const ZONE_KEYS = new Set(ZONE.map(posKey))
/** Sorties des niveaux d'interception : les deux coins bas. */
const EXITS: readonly Pos[] = [
  { x: 0, y: 9 },
  { x: 8, y: 9 },
]

/** Coût des pièces ennemies dans le budget de difficulté. */
const COST: Readonly<Record<Exclude<PieceType, 'king'>, number>> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 8 }

interface Slot {
  /** Objectifs possibles à cette étape du run. */
  readonly goals: readonly GeneratedGoal[]
  /** Nombre d'ennemis au départ et budget de difficulté. */
  readonly enemies: number
  readonly budget: number
  /** La Dame peut-elle apparaître ? */
  readonly queen: boolean
  readonly aiDepth: number
}

/** Plan d'un run : objectifs permis et difficulté croissante, niveau par niveau. */
const RUN_PLAN: readonly Slot[] = [
  { goals: ['eliminate'], enemies: 2, budget: 4, queen: false, aiDepth: 2 },
  { goals: ['eliminate', 'intercept'], enemies: 3, budget: 7, queen: false, aiDepth: 3 },
  { goals: ['eliminate', 'survive'], enemies: 3, budget: 8, queen: false, aiDepth: 3 },
  { goals: ['intercept', 'survive', 'eliminate'], enemies: 3, budget: 9, queen: false, aiDepth: 3 },
  { goals: ['eliminate', 'survive', 'intercept'], enemies: 4, budget: 10, queen: true, aiDepth: 3 },
  // Capture : la cible (une Tour à 5 PV) et trois gardes.
  { goals: ['capture'], enemies: 4, budget: 6, queen: false, aiDepth: 3 },
]

/** Armée type du joueur à chaque étape (pour les parties simulées et l'entraînement). */
const SAMPLE_ARMIES: readonly (readonly UnitSpec[])[] = [
  ['king@4,9', 'rook@5,9'],
  ['king@4,9', 'rook@5,9', 'bishop@3,9'],
  ['king@4,9', 'rook@5,9', 'bishop@3,9', 'knight@4,8'],
  ['king@4,9', 'rook@5,9', 'bishop@3,9', 'knight@4,8', 'pawn@3,8'],
  ['king@4,9', 'rook@5,9', 'bishop@3,9', 'knight@4,8', 'pawn@3,8', 'pawn@5,8'],
  // En fin de run, l'armée compte en général une pièce lourde gagnée en récompense.
  ['king@4,9', 'rook@5,9', 'bishop@3,9', 'knight@4,8', 'queen@3,8', 'pawn@5,8'],
].map((army) =>
  army.map((spec) => {
    const [type, at] = spec.split('@')
    const [x, y] = at.split(',').map(Number)
    return withStartingPowers({ type: type as PieceType, side: 'player' as const, at: { x, y } })
  }),
)

/** Les six niveaux d'un run, entièrement déterminés par sa graine. */
export function generateRun(seed: number): GeneratedLevel[] {
  const rng = createRng(seed)
  const levels: GeneratedLevel[] = []
  let previous: GeneratedGoal | null = null
  RUN_PLAN.forEach((slot, index) => {
    // Varier : l'objectif du niveau précédent revient trois fois moins souvent.
    const weights = slot.goals.map((goal) => (goal === previous ? 1 : 3))
    let roll = rng.next() * weights.reduce((sum, w) => sum + w, 0)
    let goal = slot.goals[slot.goals.length - 1]
    for (let i = 0; i < slot.goals.length; i++) {
      roll -= weights[i]
      if (roll < 0) {
        goal = slot.goals[i]
        break
      }
    }
    levels.push(generateLevel(rng, index, goal))
    previous = goal
  })
  return levels
}

/** Graine du « Run du jour » : la même pour tout le monde à une date donnée (AAAA-MM-JJ). */
export function dailySeed(date: string): number {
  return seedFromString(`gambit-rogue:daily:${date}`)
}

/** Date locale au format AAAA-MM-JJ. */
export function localDate(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function generateLevel(rng: Rng, index: number, goal: GeneratedGoal): GeneratedLevel {
  const slot = RUN_PLAN[index]
  // Un essai peut échouer (zone exposée, sortie trop proche…) : on recommence avec la suite du hasard.
  for (let attempt = 0; attempt < 200; attempt++) {
    const level = tryLevel(rng, index, slot, goal)
    if (level) return level
  }
  throw new Error(`Génération impossible pour le niveau ${index + 1} (${goal})`)
}

function tryLevel(rng: Rng, index: number, slot: Slot, goal: GeneratedGoal): GeneratedLevel | null {
  const { terrain, theme } = generateTerrain(rng, goal)
  const board = parseBoard(terrain)
  // Les ennemis gagnent des niveaux au fil du run, au rythme de l'armée du joueur.
  const level = levelForStage(index)
  const army = SAMPLE_ARMIES[index].map((unit) => ({ ...unit, level }))

  const occupied = new Set([...ZONE_KEYS])
  const place = (type: PieceType, rows: readonly number[], columns?: readonly number[]): UnitSpec | null => {
    const candidates = rows.flatMap((y) =>
      (columns ?? [...Array(WIDTH).keys()]).map((x) => ({ x, y })),
    ).filter((p) => standableFor(board, p, { type }) && !occupied.has(posKey(p)))
    if (candidates.length === 0) return null
    const at = rng.pick(candidates)
    occupied.add(posKey(at))
    return withStartingPowers<UnitSpec>({ type, side: 'enemy', at, level })
  }

  // Survie : autant d'ennemis au départ, puis les renforts. Interception : coureurs un peu plus forts.
  const placeOnExitColor = (type: PieceType, rows: readonly number[]): UnitSpec | null => {
    const color = (EXITS[0].x + EXITS[0].y) % 2
    const columns = [...Array(WIDTH).keys()]
    for (let tries = 0; tries < 20; tries++) {
      const y = rng.pick(rows)
      const sameColor = columns.filter((x) => (x + y) % 2 === color)
      const placed = place(type, [y], sameColor)
      if (placed) return placed
    }
    return null
  }

  const enemyCount =
    goal === 'survive' ? slot.enemies : slot.enemies
  const budget =
    goal === 'survive' ? Math.round(slot.budget * 0.9) : goal === 'intercept' ? slot.budget + 2 : slot.budget
  // La Dame n'apparaît qu'en survie (au départ ou en renfort) : ailleurs, elle rend le niveau injouable.
  const types = pickEnemies(rng, enemyCount, budget, slot.queen && goal === 'survive', goal)
  const startRows = goal === 'intercept' ? [0, 1] : [0, 1, 2, 3]

  const enemies: UnitSpec[] = []
  let target: UnitSpec | null = null
  if (goal === 'capture') {
    // La cible : une Tour « boss » (24 PV, RÉS renforcée contre la magie), dans un coin du fond, qu'elle garde.
    const corner = rng.next() < 0.5 ? [0, 1] : [WIDTH - 2, WIDTH - 1]
    const placed = place('rook', [0], corner)
    if (!placed) return null
    target = { ...placed, ...CAPTURE_TARGET }
    enemies.push(target)
  }
  for (const type of types.slice(0, goal === 'capture' ? types.length - 1 : types.length)) {
    // Interception : un Fou d'une autre couleur que les sorties ne pourrait jamais les atteindre.
    const placed =
      goal === 'intercept' && type === 'bishop' ? placeOnExitColor(type, startRows) : place(type, startRows)
    if (!placed) return null
    enemies.push(placed)
  }

  const reinforcements = goal === 'survive' ? survivalWaves(rng, board, occupied, index, level) : []
  if (goal === 'survive' && reinforcements.length === 0) return null

  const goalDefinition: GoalDefinition =
    goal === 'eliminate'
      ? { kind: 'eliminate', maxRounds: 10 + 2 * enemies.length }
      : goal === 'survive'
        ? { kind: 'survive', rounds: 5 }
        : goal === 'intercept'
          ? { kind: 'intercept', exits: EXITS, rounds: 6 }
          : { kind: 'capture', target: (target as UnitSpec).at, maxRounds: 14 }

  const definition: LevelDefinition = {
    terrain,
    units: [...enemies, ...army],
    hero: HERO,
    goal: goalDefinition,
    forward: { player: 'up', enemy: 'down' },
    ...(reinforcements.length > 0 ? { reinforcements } : {}),
  }

  if (!zoneIsSafe(definition, ZONE)) return null
  if (goal === 'intercept' && !exitsAreFar(definition)) return null
  try {
    createLevel(definition)
  } catch {
    return null
  }

  const ai =
    goal === 'survive'
      ? { aggression: 2, boldness: 0.7 }
      : goal === 'capture'
        ? { aggression: 0.5, boldness: DEFAULT_LEVEL_AI.boldness }
        : { aggression: DEFAULT_LEVEL_AI.aggression, boldness: DEFAULT_LEVEL_AI.boldness }

  return {
    id: `generated-${index + 1}`,
    nameKey: `gen.names.${theme}.${rng.int(0, NAMES_PER_THEME - 1)}`,
    descriptionKey: null,
    theme,
    definition,
    deployment: ZONE,
    aiDepth: slot.aiDepth,
    aiAggression: ai.aggression,
    aiBoldness: ai.boldness,
  }
}

/** Statistiques de la cible d'un niveau de capture (une Tour renforcée). */
export const CAPTURE_TARGET = { id: 'target', hp: 24, maxHp: 24, res: 5 } as const

/** Niveau des unités (ennemis et armée type) à chaque étape du run : 1, 1, 2, 2, 3, 4. */
export function levelForStage(index: number): number {
  return 1 + Math.floor(index * 0.6)
}

/** Nombre de noms par thème dans les traductions (`gen.names.<thème>.<n>`). */
export const NAMES_PER_THEME = 6

/** Types des ennemis : au moins un Pion au début, puis selon le budget. */
function pickEnemies(rng: Rng, count: number, budget: number, queenAllowed: boolean, goal: GeneratedGoal): PieceType[] {
  // En interception : Tours, Fous (placés sur la couleur des sorties) et Cavaliers ; un Pion
  // est trop lent, une Dame trop rapide. Au moins une Tour, seule assez vive pour menacer.
  const pool: PieceType[] =
    goal === 'intercept' ? ['knight', 'bishop', 'rook'] : ['pawn', 'knight', 'bishop', 'rook', ...(queenAllowed ? (['queen'] as const) : [])]
  const types: PieceType[] = goal === 'intercept' ? ['rook'] : []
  let remaining = budget - (goal === 'intercept' ? COST.rook : 0)
  for (let i = types.length; i < count; i++) {
    const slotsLeft = count - i - 1
    const cheapest = Math.min(...pool.map((type) => COST[type as keyof typeof COST]))
    const affordable = pool.filter((type) => COST[type as keyof typeof COST] + slotsLeft * cheapest <= remaining)
    const type = affordable.length > 0 ? rng.pick(affordable) : pool.reduce((a, b) => (COST[a as keyof typeof COST] <= COST[b as keyof typeof COST] ? a : b))
    types.push(type)
    remaining -= COST[type as keyof typeof COST]
  }
  return types
}

/** Survie : des Cavaliers sur les flancs au tour 2, puis une pièce lourde et des Pions au tour 3. */
function survivalWaves(
  rng: Rng,
  board: ReturnType<typeof parseBoard>,
  occupied: Set<string>,
  index: number,
  level: number,
): { round: number; units: UnitSpec[] }[] {
  // Les renforts sont des Cavaliers, des Tours, des Dames ou des Pions : jamais en forêt pour les Cavaliers.
  const free = (p: Pos) => standableFor(board, p, { type: 'knight' }) && !occupied.has(posKey(p))
  const take = (candidates: readonly Pos[]): Pos | null => {
    const options = candidates.filter(free)
    if (options.length === 0) return null
    const p = rng.pick(options)
    occupied.add(posKey(p))
    return p
  }
  const flank = (x: number) => take([5, 6, 7].map((y) => ({ x, y })))
  const left = flank(0)
  const right = flank(WIDTH - 1)
  if (!left || !right) return []
  const heavy = take([2, 3, 4, 5, 6].map((x) => ({ x, y: 0 })))
  const pawns = [take([{ x: 1, y: 5 }, { x: 1, y: 4 }]), take([{ x: 7, y: 5 }, { x: 7, y: 4 }])]
  if (!heavy) return []
  return [
    {
      round: 2,
      units: [left, right].map((at) => ({ type: 'knight', side: 'enemy', at, level })),
    },
    {
      round: 3,
      units: [
        { type: index >= 3 ? 'queen' : 'rook', side: 'enemy', at: heavy, level },
        ...pawns.flatMap((at) => (at ? [withStartingPowers({ type: 'pawn' as const, side: 'enemy' as const, at, level })] : [])),
      ],
    },
  ]
}

/** Interception : chaque ennemi a besoin d'au moins 3 coups pour atteindre une sortie. */
export function exitsAreFar(definition: LevelDefinition): boolean {
  const state = createLevel(definition)
  const exitKeys = new Set(EXITS.map(posKey))
  for (const enemy of state.pieces.filter((piece) => piece.side === 'enemy')) {
    // Parcours en largeur des cases atteignables par la pièce seule sur le plateau.
    let frontier = [enemy.pos]
    const seen = new Set([posKey(enemy.pos)])
    for (let moves = 1; moves <= 2; moves++) {
      const next: Pos[] = []
      for (const from of frontier) {
        const alone = { ...state, sideToMove: 'enemy' as const, pieces: [{ ...enemy, pos: from }] }
        for (const action of pieceActions(alone, enemy.id)) {
          if (action.kind !== 'move') continue
          const landed = resolveAction(alone, action).state.pieces[0]?.pos ?? action.to
          if (exitKeys.has(posKey(landed))) return false
          if (!seen.has(posKey(landed))) {
            seen.add(posKey(landed))
            next.push(landed)
          }
        }
      }
      frontier = next
    }
  }
  return true
}

/** Plateau 9 × 10 : forme, puis taches de terrain selon un thème. */
function generateTerrain(rng: Rng, goal: GeneratedGoal): { terrain: string[]; theme: Theme } {
  for (;;) {
    const grid = Array.from({ length: HEIGHT }, () => Array.from({ length: WIDTH }, () => '.'))
    // Forme : rectangle, coins du haut arrondis, ou bras supérieur en L.
    const shape = rng.pick(['full', 'rounded', 'notched'] as const)
    if (shape === 'rounded') {
      grid[0][0] = ' '
      grid[0][WIDTH - 1] = ' '
    } else if (shape === 'notched') {
      const left = rng.next() < 0.5
      for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) grid[y][left ? x : WIDTH - 1 - x] = ' '
    }

    const theme = rng.pick(['plain', 'forest', 'forest', 'lake', 'ice', 'ruins'] as const)
    const middle = (x0: number, x1: number, y0: number, y1: number): Pos => ({ x: rng.int(x0, x1), y: rng.int(y0, y1) })
    const set = (p: Pos, ch: string) => {
      if (p.y >= 0 && p.y < HEIGHT && p.x >= 0 && p.x < WIDTH && grid[p.y][p.x] !== ' ') grid[p.y][p.x] = ch
    }
    // Quelques forêts éparses dans tous les thèmes, plus nombreuses dans la forêt.
    const forests = theme === 'forest' ? rng.int(5, 8) : rng.int(1, 3)
    for (let i = 0; i < forests; i++) set(middle(0, WIDTH - 1, 1, 7), 'f')
    if (theme === 'lake' || theme === 'ice') {
      const corner = middle(2, 5, 3, 4)
      const w = rng.int(2, 3)
      const h = rng.int(1, 2)
      if (theme === 'ice') {
        for (let y = corner.y - 1; y <= corner.y + h; y++) for (let x = corner.x - 1; x <= corner.x + w; x++) set({ x, y }, 'i')
      }
      for (let y = corner.y; y < corner.y + h; y++) for (let x = corner.x; x < corner.x + w; x++) set({ x, y }, '~')
    }
    if (theme === 'ruins') {
      for (let i = 0; i < rng.int(3, 5); i++) set(middle(1, WIDTH - 2, 2, 6), '#')
    }
    // Les deux dernières rangées restent du sol : zone de départ et sorties.
    for (let y = HEIGHT - 2; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (grid[y][x] !== ' ') grid[y][x] = '.'
    const terrain = grid.map((row) => row.join(''))
    if (goal === 'intercept' && !EXITS.every((exit) => isStandable(parseBoard(terrain), exit))) continue
    if (!boardIsConnected(terrain)) continue
    return { terrain, theme }
  }
}
