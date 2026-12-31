import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { HalfFloatType, Material, Mesh, type Object3D, Sprite, Vector2, WebGLRenderTarget } from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

/**
 * Desktop-Only Ultra post-processing pipeline (zero extra npm dependencies):
 * Half-float HDR RenderPass -> patched GTAO crevice AO -> gentle selective HDR Bloom -> ACES OutputPass.
 * Uses non-MSAA target to avoid Intel UHD D3D11 depth-resolve seams inside GTAOPass.
 */
export function UltraEffects() {
  const { gl, scene, camera, size } = useThree()

  const composer = useMemo(() => {
    const w = Math.max(1, size.width)
    const h = Math.max(1, size.height)
    const target = new WebGLRenderTarget(w, h, { type: HalfFloatType })
    const comp = new EffectComposer(gl, target)
    comp.setPixelRatio(gl.getPixelRatio())
    comp.setSize(w, h)

    comp.addPass(new RenderPass(scene, camera))

    const gtao = new GTAOPass(scene, camera, w, h)
    // Skip sprites, light shafts, glass, mist, and alpha-cutout cards during GTAO's G-buffer normal pass
    // so transparent billboards never stamp dark rectangular AO shadows across the frame.
    const gtaoInternal = gtao as unknown as {
      _visibilityCache: Object3D[]
      _overrideVisibility: () => void
    }
    const baseOverride = gtaoInternal._overrideVisibility.bind(gtao)
    gtaoInternal._overrideVisibility = () => {
      baseOverride()
      scene.traverse(obj => {
        if (!obj.visible) return
        if (obj instanceof Sprite) {
          obj.visible = false
          gtaoInternal._visibilityCache.push(obj)
          return
        }
        if (obj instanceof Mesh) {
          const mat = obj.material
          const skip = (m: Material) => m.transparent || !m.depthWrite || m.alphaTest > 0
          if (Array.isArray(mat) ? mat.some(skip) : (mat instanceof Material && skip(mat))) {
            obj.visible = false
            gtaoInternal._visibilityCache.push(obj)
          }
        }
      })
    }
    gtao.output = GTAOPass.OUTPUT.Default
    gtao.blendIntensity = 0.34
    gtao.updateGtaoMaterial({
      radius: 0.48,
      distanceExponent: 1.9,
      thickness: 0.9,
      scale: 1.0,
      samples: 8,
      distanceFallOff: 1.0,
      screenSpaceRadius: false,
    })
    comp.addPass(gtao)

    // High threshold so only HDR emissive bulbs, warm lanterns, and bright specular glints bloom softly.
    const bloom = new UnrealBloomPass(new Vector2(w, h), 0.16, 0.34, 1.08)
    comp.addPass(bloom)

    comp.addPass(new OutputPass())
    return comp
  }, [gl, scene, camera])

  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio())
    composer.setSize(size.width, size.height)
  }, [composer, gl, size.width, size.height])

  useEffect(() => () => {
    composer.dispose()
  }, [composer])

  useFrame(() => {
    composer.render()
  }, 1)

  return null
}
