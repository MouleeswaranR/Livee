import {useEffect,useState} from 'react'
import {Heart,Mail,LockKeyhole} from 'lucide-react'
import {garden,memberKey,type GardenResponse} from './session'
import {readAvatar,readRoom} from './draft'
import {Resident} from './Resident'
import {decodeDate} from '../shared/city'
import {Share,Postcard} from './Guest'

function usePilot(){
  const [profile,set]=useState<GardenResponse|null>(null)
  const [error,report]=useState('')
  useEffect(()=>{
    let alive=true
    garden({action:'profile'}).then(p=>{if(alive)set(p)}).catch(()=>{if(alive)report('The local host is unavailable. Reload to retry.')})
    return ()=>{alive=false}
  },[])
  return {profile,set,error,report}
}

export function Join(){
  const {profile,set,error,report}=usePilot()
  const [busy,wait]=useState(false)
  if(profile?.id)return <Resident page="account"/>
  return <section className="panel narrow"><div className="kicker"><Heart/>Adult pilot</div>
    <h1>Join DateE</h1>
      <p>Use an adult pilot pass from your local host. You choose when to appear in discovery.</p>
      <form onSubmit={async e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        wait(true);report('')
        try{
          const designs=form.has('import')?{avatar:readAvatar(),room:readRoom()}:undefined
          const result=await garden({action:'join',code:String(form.get('code')).trim(),adult:form.has('adult'),intent:form.get('intent'),designs})
          localStorage.setItem(memberKey,'yes')
          set(result)
          location.hash='account'
        }
        catch{report('Check your pass. It may have expired or already been used.')}
        finally{wait(false)}
      }}>
        <label>Adult pilot pass<input name="code" type="password" required autoComplete="off"/></label>
        <label>What are you looking for?<select name="intent"><option>Friendship</option><option>Dating</option><option>Both</option></select></label>
        <label className="check"><input type="checkbox" required name="adult"/>I am 18 or older.</label>
        <label className="check"><input type="checkbox" name="import"/>Save my character and apartment to my account</label>
        <button className="cta" disabled={!profile||busy}>Join the pilot</button>
      </form><a href="#recover" className="textLink">Recover my account</a><a href="#date" className="textLink">Continue as a guest</a>
    <p role="status">{error}</p>
  </section>
}

export function Seal({code}:{code:string}){
  const {profile,error,report}=usePilot()
  const [id,created]=useState(''),[busy,wait]=useState(false)
  return <div className="private"><h2><LockKeyhole size={20}/>Sealed invitation</h2>
    {!profile?.id?<p>Only invited adults can send or open a private note. <a className="textLink" href="#join">Join the pilot</a></p>:
      id?<><Share label="Private invitation link" path={'garden/'+id}/><a href={'#garden/'+id} className="textLink">Manage invitation</a></>:
      <form onSubmit={async e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        wait(true);report('')
        try{
          const result=await garden({action:'seal',to:String(form.get('recipient')).trim(),message:form.get('message'),plan:code})
          created(result.id!)
        }catch{report('Could not seal. Check the invitation ID and try again.')}
        finally{wait(false)}
      }}>
        <p>Only this recipient can open the note. It expires in 24 hours. Keep the link to revoke it.</p>
        <label>Recipient invitation ID<input required name="recipient" autoComplete="off"/></label>
        <label>Private message<textarea name="message" maxLength={500} required/></label>
        <button disabled={busy} className="cta"><Mail/>Seal invitation</button>
      </form>}
    <p role="status">{error}</p>
  </div>
}

export function Letter({id}:{id:string}){
  const [note,set]=useState<GardenResponse>({})
  const [status,tell]=useState('Checking invitation…')
  useEffect(()=>{
    let live=true
    async function check(){
      if(document.hidden){set({});return}
      try{
        const result=await garden({action:'inspect',id})
        if(live&&!document.hidden){
          set(old=>({...result,message:old.message}))
          tell('')
        }
      }catch{if(live){set({});tell('This invitation is unavailable or has expired.')}}
    }
    function clear(){set({})}
    void check()
    const timer=setInterval(check,4000)
    document.addEventListener('visibilitychange',check)
    window.addEventListener('pagehide',clear)
    window.addEventListener('pageshow',check)
    return ()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('pagehide',clear);window.removeEventListener('pageshow',check)}
  },[id])
  async function act(action:string){
    try{
      const result=await garden({action,id})
      if(result.closed){set({});tell('Invitation closed.')}
      else if(!document.hidden)set(old=>({...old,...result}))
    }catch{set({});tell('This invitation is unavailable or has expired.')}
  }
  const plan=decodeDate(note.plan||'')
  return <div className="spread">{plan&&<Postcard plan={plan}/>}
    <section className="panel"><div className="kicker"><LockKeyhole/>Private</div><h1>Secret Garden</h1>
      <p role="status">{status}</p>
      {!plan&&<a className="textLink" href="#join">Check pilot membership</a>}
      {plan&&(note.recipient?<>{note.message?<blockquote>{note.message}</blockquote>:<><p>Open the sealed note only if you want to read it.</p>
        <button className="cta" onClick={()=>act('open')}>Open note</button></>}
        <button className="textLink" onClick={()=>act('decline')}>Decline invitation</button></>:
        <><p>Your note is {note.state}.</p><button className="cta" onClick={()=>act('revoke')}>Revoke invitation</button></>)}
    </section>
  </div>
}
