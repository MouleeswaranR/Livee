import { plaza, walkable, type Checkpoint, type Snapshot } from '../shared/scene'
export { garden,issue } from './garden'
export { resident } from './residents'
export { access,authDevice,authEmail,authGoogle,authCustom,operator } from './access'
export { cafe,cafeMatch } from './cafe'
export { cityPresenceRpc,cityMatch } from './city_presence'
export { premiumPlaceRpc,premiumPlaceMatch } from './premium_places'
export { life } from './life'
export { relationship } from './relationship'
export { sharedHome } from './shared_home'
export { family } from './family'
export { memories } from './memories'
export { world } from './world'
export { economy } from './economy'
export { pilot14 } from './pilot_ops'
import { assertSession } from './store'
const scene = plaza()
export const handle: nkruntime.RpcFunction = (ctx, _log, nk, payload) => {
    if (!ctx.userId) throw { code: 16, message: 'Sign in first' }
    assertSession(ctx, nk)
    const fixture = ctx.env.DATEE_MODE === 'test'
    const now = fixture ? Number(ctx.env.DATEE_TIME) : Date.now()
    const key = { collection: fixture ? 'test_visits' : 'visits', key: 'plaza_v1', userId: ctx.userId }
    const request = JSON.parse(payload || '{}')
    if (request.action === 'reset' && fixture) nk.storageDelete([key])
    else if (request.action === 'save') {
      const p = request.position
      if (request.scene !== scene.id || !walkable(scene, p))
        throw { code: 3, message: 'Invalid plaza position' }
      const value: Checkpoint = { version: 1, scene: scene.id, position: { x: p.x, z: p.z }, savedAt: now }
      nk.storageWrite([{ ...key, value, permissionRead: 0, permissionWrite: 0 }])
    } else if (request.action !== 'read') throw { code: 3, message: 'Unknown action' }
    const record = nk.storageRead([key])[0]
    const checkpoint = record ? record.value as Checkpoint : null
    return JSON.stringify({ scene, checkpoint, now } satisfies Snapshot)
}
