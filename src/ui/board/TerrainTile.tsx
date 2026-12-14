import type { Pos, Terrain } from '../../engine'

export const CELL = 100

/** Décor d'une case, dessiné dans son carré de CELL × CELL. */
export function TerrainTile({ pos, terrain }: { pos: Pos; terrain: Terrain }) {
  const x = pos.x * CELL
  const y = pos.y * CELL
  const square = (className: string) => (
    <rect className={className} x={x} y={y} width={CELL} height={CELL} />
  )
  const dark = (pos.x + pos.y) % 2 === 1

  switch (terrain) {
    case 'floor': {
      // Prairie : quelques touffes d'herbe placées d'après la case (toujours les mêmes).
      const seed = (pos.x * 7 + pos.y * 13) % 5
      return (
        <g>
          {square(dark ? 'tile tile-floor-dark' : 'tile tile-floor-light')}
          {seed < 2 && (
            <path
              className="grass-tuft"
              d={`M${x + 24 + seed * 30} ${y + 72} l4 -10 l3 10 m2 0 l4 -12 l3 12 m2 0 l3 -8 l3 8`}
            />
          )}
        </g>
      )
    }
    case 'forest':
      return (
        <g>
          {square(dark ? 'tile tile-forest-dark' : 'tile tile-forest')}
          {[
            [30, 40, 17],
            [70, 34, 15],
            [52, 70, 18],
          ].map(([cx, cy, r]) => (
            <g key={`${cx}-${cy}`} className="tree">
              <rect className="trunk" x={x + cx - 3} y={y + cy + r - 6} width="6" height="10" rx="2" />
              <circle className="canopy" cx={x + cx} cy={y + cy} r={r} />
              <circle className="canopy-light" cx={x + cx - r / 3} cy={y + cy - r / 3} r={r / 2.4} />
            </g>
          ))}
        </g>
      )
    case 'water':
      return (
        <g>
          {square('tile tile-water')}
          {[36, 64].map((dy) => (
            <path
              key={dy}
              className="wave"
              d={`M${x + 14} ${y + dy} q 9 -8 18 0 t 18 0 t 18 0 t 18 0`}
            />
          ))}
        </g>
      )
    case 'wall':
      return (
        <g>
          {square('tile tile-wall')}
          <path
            className="brick"
            d={`M${x} ${y + 33} H${x + CELL} M${x} ${y + 66} H${x + CELL} M${x + 50} ${y} V${y + 33} M${x + 25} ${y + 33} V${y + 66} M${x + 75} ${y + 33} V${y + 66} M${x + 50} ${y + 66} V${y + CELL}`}
          />
        </g>
      )
    case 'ice':
      return (
        <g>
          {square('tile tile-ice')}
          <path className="shine" d={`M${x + 22} ${y + 58} L${x + 48} ${y + 32} M${x + 50} ${y + 76} L${x + 80} ${y + 46}`} />
        </g>
      )
  }
}
