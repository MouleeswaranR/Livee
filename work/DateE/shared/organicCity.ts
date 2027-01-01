import type { Point } from './scene.ts'

export type Vec2 = readonly [number, number]

export type OrganicQuarter = {
  id: string
  name: string
  color: string
  stroke: string
  shape: string
  elevation: number
  inspiration: string
  /** Irregular polygon vertices in DateE world coordinates (x ∈ [-166, 278], z ∈ [-166, 166]). */
  polygon: readonly Vec2[]
  /** Angled wedge sub-block polygons inside this quarter (no even squares). */
  blocks: readonly (readonly Vec2[])[]
  label: Vec2
}

/**
 * DateE world-space organic master plan derived from docs/organic-city-idea.html.
 * Maps concept SVG (0..1000 × 0..700) onto world bounds:
 *   x = (sx - 500) * 0.50 + 56   -> roughly [-194, +306]
 *   z = (sy - 350) * 0.50        -> roughly [-175, +175]
 * Keeps Central Plaza anchored near (0, 0) where Bloom Café, Rose Bakery, and
 * Folio & Tea rotated OBB manifests already live.
 */
function toWorld(sx: number, sy: number): Vec2 {
  return [Math.round(((sx - 500) * 0.5 + 56) * 10) / 10, Math.round(((sy - 350) * 0.5) * 10) / 10]
}
const poly = (...pts: Vec2[]): readonly Vec2[] => pts.map(([x, y]) => toWorld(x, y))

export const ORGANIC_QUARTERS: readonly OrganicQuarter[] = [
  {
    id: 'd01_central', name: 'Central Plaza', color: '#ebd0b3', stroke: '#9f6c47',
    shape: 'Radial Oval Piazza', elevation: 5.4,
    inspiration: 'Covent Garden, Lisbon Praça do Rossio & Montmartre wedges',
    polygon: poly([390,260],[475,245],[552,272],[578,342],[542,418],[468,438],[398,412],[365,342]),
    blocks: [
      poly([405,280],[468,266],[472,306],[418,318]),
      poly([482,268],[536,284],[526,322],[486,312]),
      poly([384,330],[422,330],[416,386],[382,374]),
      poly([518,334],[560,342],[546,396],[508,382]),
      poly([430,378],[498,388],[490,420],[432,408]),
    ],
    label: toWorld(472, 344),
  },
  {
    id: 'd02_residential', name: 'Residential Terraces', color: '#e6c9be', stroke: '#945d4a',
    shape: 'Hillside Crescent', elevation: 9.2,
    inspiration: 'Trastevere alleys & Bath Royal Crescent stepped townhomes',
    polygon: poly([122,250],[250,218],[358,242],[390,260],[365,342],[398,412],[342,472],[212,482],[128,412],[96,334]),
    blocks: [
      poly([148,272],[222,248],[232,292],[162,312]),
      poly([246,246],[332,262],[320,302],[246,294]),
      poly([130,328],[198,320],[202,376],[138,384]),
      poly([296,322],[350,328],[346,384],[292,380]),
      poly([176,406],[278,396],[296,448],[188,452]),
    ],
    label: toWorld(242, 352),
  },
  {
    id: 'd03_entertainment', name: 'Entertainment Mile', color: '#d8c5dc', stroke: '#774c82',
    shape: 'Riverfront Wedge', elevation: 3.8,
    inspiration: 'London Southbank & Vienna Prater river bend',
    polygon: poly([552,272],[642,244],[714,296],[710,378],[634,404],[578,342]),
    blocks: [
      poly([576,286],[638,268],[650,310],[592,324]),
      poly([660,296],[698,320],[688,366],[648,354]),
      poly([598,338],[640,342],[630,382],[590,368]),
    ],
    label: toWorld(638, 330),
  },
  {
    id: 'd04_nature', name: 'Nature Reserve', color: '#c4d9b5', stroke: '#547342',
    shape: 'Forested Basin', elevation: 14.0,
    inspiration: 'Kyoto Arashiyama bamboo slopes & English parkland',
    polygon: poly([420,90],[562,62],[690,104],[718,194],[642,244],[552,272],[475,245],[438,162]),
    blocks: [
      poly([480,108],[556,92],[568,128],[492,140]),
      poly([598,136],[668,126],[678,176],[610,188]),
      poly([488,184],[532,178],[538,216],[492,222]),
    ],
    label: toWorld(574, 158),
  },
  {
    id: 'd05_coastal', name: 'Coastal Promenade', color: '#bfe0df', stroke: '#2d7273',
    shape: 'Curved Cove Arc', elevation: 1.6,
    inspiration: 'Amalfi boardwalk & Brighton crescent seawall',
    polygon: poly([110,492],[212,482],[342,472],[394,520],[356,592],[222,608],[124,570]),
    blocks: [
      poly([152,510],[214,502],[218,546],[158,554]),
      poly([266,496],[340,492],[348,528],[272,534]),
      poly([296,550],[352,542],[344,576],[290,578]),
    ],
    label: toWorld(248, 540),
  },
  {
    id: 'd06_educational', name: 'University Quad', color: '#d4d7e6', stroke: '#50597f',
    shape: 'Trapezoid Terrace', elevation: 6.0,
    inspiration: 'Oxford colleges & Bologna porticoed triangle',
    polygon: poly([714,296],[812,248],[898,298],[874,404],[776,424],[710,378]),
    blocks: [
      poly([742,302],[808,272],[824,312],[758,336]),
      poly([830,294],[878,318],[864,376],[818,358]),
      poly([742,354],[804,358],[796,400],[738,384]),
    ],
    label: toWorld(806, 338),
  },
  {
    id: 'd07_business', name: 'Business District', color: '#c7d3db', stroke: '#455b6c',
    shape: 'Flatiron Triangle', elevation: 4.2,
    inspiration: 'NYC Flatiron intersection & Milan Porta Nuova plazas',
    polygon: poly([542,418],[634,404],[710,378],[742,458],[672,538],[564,536],[520,478]),
    blocks: [
      poly([570,428],[632,418],[638,464],[576,472]),
      poly([656,416],[704,404],[718,456],[664,468]),
      poly([554,486],[648,482],[642,522],[574,524]),
    ],
    label: toWorld(630, 468),
  },
  {
    id: 'd08_creative', name: 'Creative Quarter', color: '#ecd1b5', stroke: '#a06035',
    shape: 'Canal-Side Polygon', elevation: 3.1,
    inspiration: 'Amsterdam Jordaan canals & Shoreditch lanes',
    polygon: poly([398,412],[468,438],[520,478],[522,554],[422,576],[356,526],[342,472]),
    blocks: [
      poly([402,438],[456,450],[448,494],[390,480]),
      poly([466,466],[508,488],[504,534],[456,524]),
      poly([382,502],[444,516],[436,554],[374,536]),
    ],
    label: toWorld(436, 498),
  },
  {
    id: 'd09_romantic', name: 'Romantic Island', color: '#edd0d6', stroke: '#a64d62',
    shape: 'Teardrop Atoll', elevation: 2.0,
    inspiration: 'Venice Giudecca / San Giorgio Maggiore',
    polygon: poly([776,522],[838,494],[892,524],[898,584],[840,618],[776,594],[756,554]),
    blocks: [
      poly([798,526],[854,516],[864,562],[806,574]),
      poly([782,568],[830,578],[824,600],[784,590]),
    ],
    label: toWorld(828, 558),
  },
  {
    id: 'd10_adventure', name: 'Adventure Ridge', color: '#cfd9d4', stroke: '#4c6d63',
    shape: 'Alpine Spur', elevation: 24.5,
    inspiration: 'Zermatt switchback hamlet under a ridge',
    polygon: poly([78,136],[164,74],[282,86],[308,168],[250,218],[122,250],[74,202]),
    blocks: [
      poly([130,118],[190,104],[198,136],[138,148]),
      poly([214,116],[266,124],[260,158],[212,150]),
      poly([116,178],[186,168],[194,200],[124,206]),
    ],
    label: toWorld(188, 152),
  },
  {
    id: 'd11_community', name: 'Community Commons', color: '#e6deb8', stroke: '#86783c',
    shape: 'Star Crossroad', elevation: 6.8,
    inspiration: 'Bruges Markt civic triangle with diagonal lanes',
    polygon: poly([282,86],[420,90],[438,162],[475,245],[390,260],[358,242],[250,218],[308,168]),
    blocks: [
      poly([322,110],[398,108],[408,148],[332,146]),
      poly([308,168],[364,162],[368,204],[316,208]),
      poly([384,166],[432,172],[444,218],[388,218]),
    ],
    label: toWorld(368, 180),
  },
  {
    id: 'd12_fantasy', name: 'Fantasy Peninsula', color: '#d7cce8', stroke: '#6c5199',
    shape: 'Crescent Headland', elevation: 16.5,
    inspiration: 'Mont-Saint-Michel tidal headland across a lagoon',
    polygon: poly([762,102],[858,86],[924,132],[920,212],[848,236],[776,200],[742,148]),
    blocks: [
      poly([796,118],[856,112],[866,154],[804,158]),
      poly([828,168],[886,162],[882,202],[824,198]),
    ],
    label: toWorld(834, 162),
  },
]

/** S-curving Sunbeam River centerline in world coordinates (separates west & east quarters). */
export const SUNBEAM_RIVER_SPLINE: readonly Vec2[] = poly(
  [724, 62], [708, 132], [700, 198], [720, 256], [744, 326], [732, 386], [710, 430], [702, 482], [756, 574]
)

/** Main curved arterial avenues radiating from Central Plaza (replaces rigid N/S/E/W grid lines). */
export const ORGANIC_AVENUES: readonly (readonly Vec2[])[] = [
  poly([244, 352], [358, 342], [472, 344], [568, 344], [640, 330], [724, 316], [806, 338]),
  poly([368, 180], [430, 256], [472, 344], [462, 424], [436, 498], [402, 548], [248, 540]),
  poly([188, 152], [290, 168], [368, 180], [482, 174], [574, 158]),
  poly([472, 344], [548, 408], [630, 468], [716, 498], [828, 558]),
  poly([242, 352], [216, 454], [248, 540]),
  poly([640, 330], [626, 406], [630, 468]),
  poly([642, 244], [730, 212], [834, 162]),
]

/** Free tram loop linking mainland quarters + ferry crossing to Romantic Island. */
export const ORGANIC_TRAM_LOOP: readonly Vec2[] = poly(
  [242, 352], [314, 228], [368, 180], [474, 158], [574, 158],
  [638, 236], [640, 330], [646, 412], [630, 468], [528, 494],
  [436, 498], [336, 522], [248, 540], [204, 458], [242, 352]
)
export const ORGANIC_FERRY_LINK: readonly Vec2[] = poly([630, 468], [718, 522], [828, 558])

/** Ray-casting point-in-polygon check (works on concave & irregular quarters). */
export function pointInPolygon(x: number, z: number, polygon: readonly Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]
    const hit = ((yi > z) !== (yj > z)) && (x < ((xj - xi) * (z - yi)) / (yj - yi + 1e-12) + xi)
    if (hit) inside = !inside
  }
  return inside
}

/** Absolute polygon area (m²) via shoelace formula. */
export function polygonArea(polygon: readonly Vec2[]): number {
  let sum = 0
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    sum += polygon[j][0] * polygon[i][1] - polygon[i][0] * polygon[j][1]
  }
  return Math.abs(sum) * 0.5
}

/** Exact landmass area percentages across all 12 organic quarters (non-uniform). */
export function organicAreaShares(): Map<string, number> {
  const areas = ORGANIC_QUARTERS.map(q => [q.id, polygonArea(q.polygon)] as const)
  const total = areas.reduce((acc, [, a]) => acc + a, 0) || 1
  return new Map(areas.map(([id, a]) => [id, Math.round((a / total) * 1000) / 10]))
}

/** Polygon centroid for spawning, labels, and distance fallback. */
export function polygonCentroid(polygon: readonly Vec2[]): Point {
  let x = 0, z = 0
  for (const [px, pz] of polygon) { x += px; z += pz }
  const n = Math.max(1, polygon.length)
  return { x: x / n, z: z / n }
}

/** True when (x, z) lies inside any organic quarter polygon (mainland, island, or headland). */
export function isInsideLandmass(x: number, z: number): boolean {
  return ORGANIC_QUARTERS.some(q => pointInPolygon(x, z, q.polygon))
}

/** Minimum distance in meters from (x, z) to a polyline segment chain. */
export function distanceToPolyline(x: number, z: number, line: readonly Vec2[]): number {
  let best = Infinity
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i]
    const [bx, bz] = line[i + 1]
    const abx = bx - ax, abz = bz - az
    const len2 = abx * abx + abz * abz
    const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / len2)) : 0
    best = Math.min(best, Math.hypot(x - (ax + abx * t), z - (az + abz * t)))
  }
  return best
}

/** Distance from (x, z) to the S-curving Sunbeam River centerline. */
export function distanceToRiver(x: number, z: number): number {
  return distanceToPolyline(x, z, SUNBEAM_RIVER_SPLINE)
}

/** Lookup the organic quarter containing (x, z), or null over open sea/bay. */
export function organicQuarterAt(p: Point): OrganicQuarter | null {
  for (const q of ORGANIC_QUARTERS) {
    if (pointInPolygon(p.x, p.z, q.polygon)) return q
  }
  return null
}

/** Nearest organic quarter even outside shoreline bounds (safe fallback). */
export function nearestOrganicQuarter(p: Point): OrganicQuarter {
  const hit = organicQuarterAt(p)
  if (hit) return hit
  let best = ORGANIC_QUARTERS[0]
  let bestD = Infinity
  for (const q of ORGANIC_QUARTERS) {
    const c = polygonCentroid(q.polygon)
    const d = Math.hypot(c.x - p.x, c.z - p.z)
    if (d < bestD) { bestD = d; best = q }
  }
  return best
}

/**
 * Bridge Phase 1's 40 m streaming chunks directly onto Phase 2's organic layout.
 * Used by Phase 3's chunked Blender exporter to assign each tile its quarter IDs,
 * river-crossing state, and coastline state without moving to a square district grid.
 */
export function chunkOrganicInfo(cx: number, cz: number, chunkSize = 40): {
  quarters: string[]
  hasRiver: boolean
  isCoastal: boolean
} {
  const x0 = cx * chunkSize, z0 = cz * chunkSize
  const samples: Vec2[] = [
    [x0 + chunkSize * 0.5, z0 + chunkSize * 0.5],
    [x0 + chunkSize * 0.15, z0 + chunkSize * 0.15],
    [x0 + chunkSize * 0.85, z0 + chunkSize * 0.15],
    [x0 + chunkSize * 0.15, z0 + chunkSize * 0.85],
    [x0 + chunkSize * 0.85, z0 + chunkSize * 0.85],
  ]
  const set = new Set<string>()
  let waterHits = 0
  for (const [sx, sz] of samples) {
    const q = organicQuarterAt({ x: sx, z: sz })
    if (q) set.add(q.id)
    else waterHits++
  }
  return {
    quarters: [...set],
    hasRiver: distanceToRiver(samples[0][0], samples[0][1]) < chunkSize * 0.72,
    isCoastal: waterHits > 0 && set.size > 0,
  }
}

export function svgPoints(pts: readonly Vec2[]): string {
  return pts.map(([x, z]) => `${x},${z}`).join(' ')
}

export const SUNBEAM_RIVER_HALF_WIDTH = 9.0

export type RiverBridge = {
  id: string
  avenueIndex: number
  x: number
  z: number
  /** Angle (radians) along the crossing avenue direction (atan2(dx, dz)). */
  angle: number
  length: number
  width: number
}

function segmentIntersection(a: Vec2, b: Vec2, c: Vec2, d: Vec2): { x: number; z: number } | null {
  const den = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0])
  if (Math.abs(den) < 1e-9) return null
  const t = ((a[0] - c[0]) * (c[1] - d[1]) - (a[1] - c[1]) * (c[0] - d[0])) / den
  const u = -((a[0] - b[0]) * (a[1] - c[1]) - (a[1] - b[1]) * (a[0] - c[0])) / den
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { x: a[0] + t * (b[0] - a[0]), z: a[1] + t * (b[1] - a[1]) }
}

/** Exact crossings where radial arterial avenues bridge the S-curving Sunbeam River. */
export function getRiverBridges(): readonly RiverBridge[] {
  const out: RiverBridge[] = []
  for (let ai = 0; ai < ORGANIC_AVENUES.length; ai++) {
    const av = ORGANIC_AVENUES[ai]
    for (let i = 0; i < av.length - 1; i++) {
      for (let j = 0; j < SUNBEAM_RIVER_SPLINE.length - 1; j++) {
        const hit = segmentIntersection(av[i], av[i + 1], SUNBEAM_RIVER_SPLINE[j], SUNBEAM_RIVER_SPLINE[j + 1])
        if (!hit) continue
        const dx = av[i + 1][0] - av[i][0]
        const dz = av[i + 1][1] - av[i][1]
        out.push({
          id: `bridge-${ai}-${out.length}`,
          avenueIndex: ai,
          x: Math.round(hit.x * 10) / 10,
          z: Math.round(hit.z * 10) / 10,
          angle: Math.atan2(dx, dz),
          length: 26,
          width: 9.5,
        })
      }
    }
  }
  return out
}

/** True when (x, z) sits on one of the arched river bridges spanning Sunbeam River. */
export function isOnRiverBridge(x: number, z: number, bridges: readonly RiverBridge[] = getRiverBridges()): boolean {
  for (const b of bridges) {
    const dx = x - b.x
    const dz = z - b.z
    const c = Math.cos(b.angle)
    const s = Math.sin(b.angle)
    const along = dx * s + dz * c
    const across = dx * c - dz * s
    if (Math.abs(along) <= b.length * 0.5 && Math.abs(across) <= b.width * 0.5) return true
  }
  return false
}

/** True when (x, z) is open river water outside any bridge deck. */
export function isOpenRiverWater(x: number, z: number): boolean {
  return distanceToRiver(x, z) < SUNBEAM_RIVER_HALF_WIDTH && !isOnRiverBridge(x, z)
}

/** True when (x, z) sits within `pad` meters of any bridge deck (including approach apron). */
export function isNearRiverBridge(
  x: number,
  z: number,
  pad = 2.5,
  bridges: readonly RiverBridge[] = getRiverBridges(),
): boolean {
  for (const b of bridges) {
    const dx = x - b.x
    const dz = z - b.z
    const c = Math.cos(b.angle)
    const s = Math.sin(b.angle)
    const along = dx * s + dz * c
    const across = dx * c - dz * s
    if (Math.abs(along) <= b.length * 0.5 + pad && Math.abs(across) <= b.width * 0.5 + pad) return true
  }
  return false
}

/**
 * Continuous walkable road network linking all 12 district centers cleanly and
 * funneling every east-bank crossing directly over the 3 Sunbeam River bridges.
 */
export const WALKABLE_DISTRICT_ROADS: readonly (readonly Vec2[])[] = (() => {
  const b = getRiverBridges()
  const bMid = b.find(x => x.avenueIndex === 0) ?? { x: 177.1, z: -14.6 }
  const bSouth = b.find(x => x.avenueIndex === 3) ?? { x: 161.1, z: 73.0 }
  const bNorth = b.find(x => x.avenueIndex === 6) ?? { x: 159.8, z: -64.9 }
  return [
    // West / Center / East-Main / East-Bank N-S travel roads
    [[-112, -112], [-112, 0], [-112, 112]],
    [[0, -112], [0, 0], [0, 112]],
    [[112, -112], [112, 0], [112, 112]],
    [[224, -112], [224, 0], [224, 112]],
    // North highland road -> Nature <-> Bridge <-> Fantasy Peninsula
    [[-112, -112], [0, -112], [112, -112], [bNorth.x - 10, bNorth.z - 4], [bNorth.x, bNorth.z], [bNorth.x + 12, bNorth.z - 5], [224, -112]],
    // Main central road -> Residential <-> Central Plaza <-> Entertainment <-> Bridge <-> University
    [[-112, 0], [0, 0], [112, 0], [bMid.x - 12, bMid.z + 3], [bMid.x, bMid.z], [bMid.x + 12, bMid.z - 2], [224, 0]],
    // South coastal road -> Sunset Beach <-> Creative <-> Business <-> Bridge <-> Romantic Island
    [[-112, 112], [0, 112], [112, 112], [bSouth.x - 12, bSouth.z + 4], [bSouth.x, bSouth.z], [bSouth.x + 12, bSouth.z + 4], [224, 112]],
  ]
})()

/** True when (wx, wz) conflicts with a bridge deck, river water, or organic road surface. */
export function isBlockedByOrganicInfra(wx: number, wz: number, pad = 2.0, includeRoads = false): boolean {
  if (isNearRiverBridge(wx, wz, pad + 3.0)) return true
  if (distanceToRiver(wx, wz) < SUNBEAM_RIVER_HALF_WIDTH + 3.0 + pad) return true
  if (includeRoads) {
    for (const r of ORGANIC_AVENUES) {
      if (distanceToPolyline(wx, wz, r) < 4.5 + pad) return true
    }
    for (const r of WALKABLE_DISTRICT_ROADS) {
      if (distanceToPolyline(wx, wz, r) < 4.5 + pad) return true
    }
  }
  return false
}

/**
 * Globally relocate any district-local prop (tree, planter, house) that lands on a
 * bridge, open river water, or roadway onto the nearest dry, clear spot inside the
 * same district (`[-halfBound, halfBound]`). Returns null only if no dry spot exists.
 */
export function relocateClearOfOrganicInfra(
  districtX: number,
  districtZ: number,
  localX: number,
  localZ: number,
  pad = 2.0,
  halfBound = 46,
  includeRoads = false,
): { x: number; z: number } | null {
  if (!isBlockedByOrganicInfra(districtX + localX, districtZ + localZ, pad, includeRoads)) {
    return { x: localX, z: localZ }
  }
  for (let radius = 4; radius <= 44; radius += 4) {
    for (let step = 0; step < 16; step++) {
      const a = (step / 16) * Math.PI * 2
      const nx = Math.round(localX + Math.cos(a) * radius)
      const nz = Math.round(localZ + Math.sin(a) * radius)
      if (Math.abs(nx) > halfBound || Math.abs(nz) > halfBound) continue
      if (!isBlockedByOrganicInfra(districtX + nx, districtZ + nz, pad + 0.5, includeRoads)) {
        return { x: nx, z: nz }
      }
    }
  }
  return null
}
