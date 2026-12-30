import {readFileSync,writeFileSync} from 'node:fs'
export async function issue(mode){
  if(!['dev','test'].includes(mode))throw Error('Unknown stack')
  const settings=readFileSync('.local/'+mode+'/nakama.yml','utf8')
  const key=settings.match(/http_key: "([a-f0-9]+)"/)[1]
  const port=mode==='dev'?7350:17350
  const res=await globalThis.fetch('http://127.0.0.1:'+port+'/v2/rpc/issue_v1?http_key='+key+'&unwrap=true',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})
  if(!res.ok)throw Error('Could not issue adult pass ('+res.status+')')
  const {code}=await res.json()
  if(!code)throw Error('Missing pass')
  return code
}
if(import.meta.main){
  const pass=await issue('dev')
  writeFileSync('.local/dev/adult-pass.txt',pass,{flag:'wx'})
  console.log('One local adult pass is ready in .local/dev/adult-pass.txt. Keep private and remove after redemption.')
}
