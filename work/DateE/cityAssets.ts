import {loadEnv,type Plugin} from 'vite'
import {createHash} from 'node:crypto'
import {readFile, readdir} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {extname,basename} from 'node:path'

// Keep the canonical models for existing viewers, the desktop shell and fallback.
// Only the public walking assets in these directories are eligible.
export function cityAssets():Plugin {
  const files=new Map<string,Buffer>()
  return {
    name:'datee-hosted-city-art',
    apply:'build',
    async config(_config,{mode}){
      if(mode!=='hosted'&&!loadEnv(mode,process.cwd(),'VITE_').VITE_NAKAMA_HOST)return
      const {default:sharp}=await import('sharp')
      const urls:Record<string,string>={}
      for(const directory of ['models/districts','models/experiences','models/destinations','heritage','textures/floors','textures/grass']){
        for(const name of (await readdir('web/public/'+directory)).sort()){
          const model=/^(d\d\d_\w+|floating_islands|magical_forest|space_station|fantasy_\w+|santorini_terrace_(full|low)|aurora_igloos_(full|low)|kyoto_pavilion_(full|low))\.glb$/.test(name)
          if(!model&&!/\.(jpg|hdr)$/.test(name))continue
          const path='/'+directory+'/'+name
          const source=await readFile('web/public'+path)
          let data:Buffer=source,ext=extname(name)
          if(model){
            // Lossless and streamed by the browser's native decompressor. A bin
            // suffix prevents the CDN treating this as HTTP Content-Encoding.
            data=gzipSync(source,{level:9})
            ext='.bin'
          }else if(ext==='.jpg'){
            const normal=name.includes('nor_gl')
            const compressed=await sharp(source).webp({quality:normal?95:86,effort:4,smartSubsample:true}).toBuffer()
            if(compressed.length<source.length){data=compressed;ext='.webp'}
          }
          const revision=createHash('sha256').update(data).digest('hex').slice(0,16)
          const output='assets/city/'+basename(name,extname(name))+'-'+revision+ext
          urls[path]='/'+output
          files.set(output,data)
        }
      }
      return {define:{__DATEE_CITY_ASSETS__:JSON.stringify(urls)}}
    },
    generateBundle(){
      for(const [fileName,source] of files)this.emitFile({type:'asset',fileName,source})
    }
  }
}
