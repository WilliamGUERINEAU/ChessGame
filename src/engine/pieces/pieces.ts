import { ALL_DIRECTIONS, DIAGONAL, KNIGHT_JUMPS, ORTHOGONAL, type Pos, type Vec } from '../geometry'
import type { PowerId } from '../powers/powers'

export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn'

export type Side = 'player' | 'enemy'

export const opponent = (side: Side): Side => (side === 'player' ? 'enemy' : 'player')

/**
 * Façon de se déplacer :
 * - `slide` : en ligne, case par case, jusqu'à `range` cases (Roi = 1) ;
 * - `leap` : saut direct vers la case visée, par-dessus tout (Cavalier) ;
 * - `pawn` : une case vers l'avant (deux au premier coup), attaque en diagonale avant.
 */
export type Movement =
  | { readonly kind: 'slide'; readonly vectors: readonly Vec[]; readonly range: number }
  | { readonly kind: 'leap'; readonly vectors: readonly Vec[] }
  | { readonly kind: 'pawn' }

/**
 * Arme, fixée par le type : triangle épée > hache > lance > épée (±2 ATQ) ;
 * la magie, incolore, n'est pas dans le triangle et frappe la RÉS au lieu de la DÉF.
 */
export type Weapon = 'sword' | 'axe' | 'lance' | 'magic'

/**
 * Type de déplacement, fixé par le type :
 * - fantassin : règles de base ;
 * - cavalerie : ne peut pas entrer en forêt ;
 * - volant : survole l'eau (et s'y pose), la forêt ne l'arrête pas, ne glisse pas sur la glace ;
 * - cuirassé : glissades limitées à 3 cases.
 */
export type MoveType = 'infantry' | 'cavalry' | 'flying' | 'armored'

export interface PieceDefinition {
  readonly movement: Movement
  readonly weapon: Weapon
  readonly moveType: MoveType
  /** Statistiques de base : PV, attaque, défense (coups physiques), résistance (magie), vitesse. */
  readonly hp: number
  readonly atk: number
  readonly def: number
  readonly res: number
  readonly spd: number
  /** Gains de statistiques à chaque niveau (fixes, donc prévisibles). */
  readonly growth: { readonly hp: number; readonly atk: number; readonly def: number; readonly res: number; readonly spd: number }
}

/** Niveau maximal d'une unité. */
export const MAX_LEVEL = 10

/** Portée maximale d'une glissade de cuirassé. */
export const ARMORED_RANGE = 3

export const PIECES: Readonly<Record<PieceType, PieceDefinition>> = {
  king: {
    movement: { kind: 'slide', vectors: ALL_DIRECTIONS, range: 1 },
    weapon: 'sword', moveType: 'infantry', hp: 14, atk: 7, def: 5, res: 3, spd: 5,
    growth: { hp: 2, atk: 1, def: 1, res: 0, spd: 1 },
  },
  queen: {
    movement: { kind: 'slide', vectors: ALL_DIRECTIONS, range: Infinity },
    weapon: 'magic', moveType: 'infantry', hp: 11, atk: 8, def: 2, res: 6, spd: 7,
    growth: { hp: 1, atk: 1, def: 0, res: 1, spd: 1 },
  },
  rook: {
    movement: { kind: 'slide', vectors: ORTHOGONAL, range: Infinity },
    weapon: 'axe', moveType: 'armored', hp: 14, atk: 7, def: 7, res: 1, spd: 2,
    growth: { hp: 2, atk: 1, def: 1, res: 0, spd: 0 },
  },
  bishop: {
    movement: { kind: 'slide', vectors: DIAGONAL, range: Infinity },
    weapon: 'magic', moveType: 'flying', hp: 9, atk: 6, def: 2, res: 5, spd: 8,
    growth: { hp: 1, atk: 1, def: 0, res: 1, spd: 1 },
  },
  knight: {
    movement: { kind: 'leap', vectors: KNIGHT_JUMPS },
    weapon: 'lance', moveType: 'cavalry', hp: 11, atk: 7, def: 4, res: 2, spd: 6,
    growth: { hp: 2, atk: 1, def: 1, res: 0, spd: 1 },
  },
  pawn: {
    movement: { kind: 'pawn' },
    weapon: 'sword', moveType: 'infantry', hp: 7, atk: 6, def: 2, res: 1, spd: 4,
    growth: { hp: 1, atk: 1, def: 1, res: 0, spd: 1 },
  },
}

/** Lettre de chaque pièce dans les descriptions texte (majuscule = joueur). */
export const PIECE_LETTERS: Readonly<Record<PieceType, string>> = {
  king: 'K',
  queen: 'Q',
  rook: 'R',
  bishop: 'B',
  knight: 'N',
  pawn: 'P',
}

/** Une pièce sur le plateau pendant un niveau. */
export interface Piece {
  readonly id: string
  readonly type: PieceType
  readonly side: Side
  readonly pos: Pos
  readonly hp: number
  readonly maxHp: number
  readonly atk: number
  readonly def: number
  readonly res: number
  readonly spd: number
  /** Niveau de l'unité (1 à MAX_LEVEL) : ses statistiques en dépendent. */
  readonly level: number
  /** Pièces adverses abattues pendant ce combat (pour l'expérience). */
  readonly kills: number
  /** A déjà agi pendant ce niveau (perd le double pas du pion). */
  readonly hasMoved: boolean
  /** Pouvoirs portés (un pouvoir cumulable apparaît une fois par exemplaire). */
  readonly powers: readonly PowerId[]
  /** Bouclier encore disponible pour ce niveau. */
  readonly shieldActive: boolean
}
