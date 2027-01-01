import { useMemo } from 'react'
import {
  getRiverBridges, ORGANIC_AVENUES, ORGANIC_FERRY_LINK, ORGANIC_QUARTERS,
  ORGANIC_TRAM_LOOP, organicAreaShares, SUNBEAM_RIVER_SPLINE, svgPoints,
} from '../shared/organicCity'

/**
 * Full-bleed interactive 2D organic Sunbeam City map for the landing page
 * (used both when toggled to "2D map" and as the low-data / no-WebGL fallback).
 */
export function OrganicLandingMap({ interactive = true }: { interactive?: boolean }) {
  const shares = useMemo(organicAreaShares, [])
  const bridges = useMemo(getRiverBridges, [])

  return (
    <div
      className="citymap-wrap"
      aria-label="2D organic map of Sunbeam City showing irregular quarters, river, bridges, and peninsula"
      style={{
        background: 'radial-gradient(circle at 62% 48%, #4b98a8 0%, #2c6d80 62%, #1d4a5c 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <svg
        viewBox="-350 -174 660 356"
        style={{ width: '100%', height: '100%', display: 'block', userSelect: 'none' }}
        role="img"
        aria-label="Sunbeam City organic map with 12 irregular quarters, Sunbeam River, 3 bridges, Romantic Island, and Fantasy Peninsula"
      >
        <defs>
          <filter id="landShadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="3" stdDeviation="3.2" floodColor="#10323f" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* Coastal shallow water halos around every irregular quarter, island & headland */}
        {ORGANIC_QUARTERS.map(q => (
          <polygon
            key={q.id + '-halo'}
            points={svgPoints(q.polygon)}
            fill="none"
            stroke="#84cbd6"
            strokeWidth={11}
            strokeLinejoin="round"
            opacity={0.32}
          />
        ))}

        {/* S-curving Sunbeam River channel + highlight separating west mainland & east bank */}
        <polyline
          points={svgPoints(SUNBEAM_RIVER_SPLINE)}
          fill="none"
          stroke="#1f5868"
          strokeWidth={22}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.55}
        />
        <polyline
          points={svgPoints(SUNBEAM_RIVER_SPLINE)}
          fill="none"
          stroke="#75bfd0"
          strokeWidth={15}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Irregular quarter landmasses & angled wedge sub-blocks */}
        <g filter="url(#landShadow)">
          {ORGANIC_QUARTERS.map(q => {
            const inner = (
              <>
                <polygon
                  points={svgPoints(q.polygon)}
                  fill={q.color}
                  stroke={q.stroke}
                  strokeWidth={q.id === 'd01_central' ? 2.4 : 1.4}
                  strokeLinejoin="round"
                />
                {q.blocks.map((b, bi) => (
                  <polygon
                    key={bi}
                    points={svgPoints(b)}
                    fill="#fffaf1"
                    fillOpacity={0.62}
                    stroke={q.stroke}
                    strokeWidth={0.65}
                  />
                ))}
              </>
            )
            return interactive ? (
              <a key={q.id} href={'#walk/' + q.id} aria-label={`Walk ${q.name}`}>
                <g style={{ cursor: 'pointer' }}>{inner}</g>
              </a>
            ) : (
              <g key={q.id}>{inner}</g>
            )
          })}
        </g>

        {/* Curved radial arterial avenues */}
        {ORGANIC_AVENUES.map((av, i) => (
          <polyline
            key={'av' + i}
            points={svgPoints(av)}
            fill="none"
            stroke="#fffaf0"
            strokeWidth={3.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.94}
          />
        ))}

        {/* Free tram loop + ferry crossing to Romantic Island */}
        <polyline
          points={svgPoints(ORGANIC_TRAM_LOOP)}
          fill="none"
          stroke="#a63d4a"
          strokeWidth={1.6}
          strokeDasharray="5 3.5"
        />
        <polyline
          points={svgPoints(ORGANIC_FERRY_LINK)}
          fill="none"
          stroke="#154d48"
          strokeWidth={1.8}
          strokeDasharray="2.5 3"
        />

        {/* Exact 3 arched river bridge markers */}
        {bridges.map(b => (
          <g
            key={b.id}
            transform={`translate(${b.x}, ${b.z}) rotate(${(-b.angle * 180) / Math.PI})`}
          >
            <rect x={-4.6} y={-10} width={9.2} height={20} rx={1.6} fill="#efe3cf" stroke="#6e5745" strokeWidth={1.3} />
          </g>
        ))}

        {/* Water feature labels */}
        <text x={174} y={-35} fontSize={6.4} fontStyle="italic" fontWeight={700} fill="#e8f7fa" transform="rotate(-78 174 -35)" opacity={0.92}>
          Sunbeam River
        </text>
        <text x={198} y={66} fontSize={5.8} fontStyle="italic" fontWeight={700} fill="#e8f7fa" opacity={0.9}>
          Ferry
        </text>

        {/* Quarter labels & area shares above all lines */}
        {ORGANIC_QUARTERS.map(q => (
          <g key={q.id + '-lbl'} style={{ pointerEvents: 'none' }}>
            <text
              x={q.label[0]}
              y={q.label[1] - 1}
              textAnchor="middle"
              fontSize={q.id === 'd01_central' ? 8.6 : 7.4}
              fontWeight={800}
              fill={q.id === 'd01_central' ? '#7a1c34' : '#241f1c'}
              stroke="#fffaf2"
              strokeWidth={2.5}
              paintOrder="stroke"
            >
              {q.name}
            </text>
            <text
              x={q.label[0]}
              y={q.label[1] + 7.5}
              textAnchor="middle"
              fontSize={6.2}
              fontWeight={700}
              fill="#574e47"
              stroke="#fffaf2"
              strokeWidth={2.0}
              paintOrder="stroke"
            >
              {shares.get(q.id)}%
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}
