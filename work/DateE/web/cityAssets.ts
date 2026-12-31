import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'

declare const __DATEE_CITY_ASSETS__:Record<string,string>
export function cityAsset(path:string){
  return typeof __DATEE_CITY_ASSETS__==='undefined'?path:__DATEE_CITY_ASSETS__[path]??path
}

export async function unpackCityModel(response:Response){
  if(!response.ok||!response.body)throw new Error('City model unavailable')
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  if(bytes.byteLength<12||new DataView(bytes).getUint32(0,true)!==0x46546c67)throw new Error('Invalid GLB')
  return bytes
}

// Retain the canonical URL as the React Three Fiber cache key. Loading a
// neighbour ahead of time and later mounting it share one parsed scene.
export class CityLoader extends GLTFLoader{
  override load(...args:Parameters<GLTFLoader['load']>){
    const [url,done]=args
    const packed=cityAsset(url)
    if(packed===url||!packed.endsWith('.bin')||typeof DecompressionStream==='undefined'){
      super.load(...args)
      return
    }
    void fetch(packed).then(unpackCityModel)
      .then(bytes=>this.parseAsync(bytes,url.slice(0,url.lastIndexOf('/')+1)))
      .then(done,()=>super.load(...args))
  }
}
