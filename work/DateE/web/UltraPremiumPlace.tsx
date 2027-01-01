import { readStreetQuality } from './desktop'
import { PremiumPlaceShell, type QualityTier } from './PremiumPlace'

/** Desktop-only wrapper exposing Low, Full, and Ultra destination tiers (Bloom Café pipeline). */
export default function UltraPremiumPlace({ placeId }: { placeId: string }) {
  const initial: QualityTier = readStreetQuality()
  return (
    <PremiumPlaceShell
      placeId={placeId}
      initialTier={initial}
      allowedTiers={['low', 'full', 'ultra']}
      resolveModelUrl={(place, tier) =>
        tier === 'ultra'
          ? `/models/destinations/${place.id}_ultra.glb`
          : tier === 'low'
            ? place.modelLow
            : place.modelFull
      }
    />
  )
}
