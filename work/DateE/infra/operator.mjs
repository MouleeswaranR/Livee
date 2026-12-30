import {readFileSync,writeFileSync} from 'node:fs'

export async function operator(mode,request){
  if(!['dev','test'].includes(mode))throw Error('Unknown stack')
  const config=readFileSync('.local/'+mode+'/nakama.yml','utf8')
  const secret=config.match(/http_key: "([a-f0-9]+)"/)[1]
  const port=mode==='dev'?7350:17350
  const url='http://127.0.0.1:'+port+'/v2/rpc/operator_v2?http_key='+secret+'&unwrap=true'
  const res=await globalThis.fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request)})
  if(!res.ok)throw Error('Operator request failed. Check the ID or ticket and its expiry.')
  return res.json()
}
if(import.meta.main){
  const [, ,command,id]=process.argv
  if(command==='inbox'){
    const result=await operator('dev',{action:'inbox',ticket:id})
    writeFileSync('.local/dev/delivery.txt',JSON.stringify(result,null,2),{flag:'wx'})
    console.log('Open .local/dev/delivery.txt privately. Remove it after use.')
  }else if(['moderator','revoke'].includes(command)){
    await operator('dev',{action:'moderator',id,revoke:command==='revoke'})
    console.log('Local moderation role updated.')
  }else throw Error('Expected inbox TICKET, moderator ID or revoke ID')
}
