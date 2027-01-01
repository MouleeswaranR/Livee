import {useEffect,useState,type FormEvent} from 'react'
import {ArrowRight,BarChart3,Check,Coins,Compass,EyeOff,Heart,Home,LogOut,Shield,ShieldAlert,Sparkles,Users,UserRound,Settings2,LockKeyhole} from 'lucide-react'
import {access,accountRpc,cafeRpc,caseList,memberKey,readAccount,switchSession} from './session'
import {readAvatar,readRoom} from './draft'
import {Portrait} from './Portrait'
import {Matches} from './Cafe'
import {PilotDashboard} from './Pilot'
import {CityHub} from './City'
import {HomeView,ShowroomDetail,ShowroomsView} from './Showroom'
import {RelationshipsView} from './Relationships'
import {DreamHomeQuiz,MailboxView,PetsView,SharedHomeView} from './SharedHome'
import {FamilyView} from './Family'
import {MemoriesView} from './Memories'
import {WorldHub} from './WorldHub'
import {EconomyView} from './Economy'
import {PilotOpsView} from './PilotOps'
import {DatesPanel} from './Guest'
import {hydrateReminderPrefs,requestBrowserNotifications,triggerInstall,updateReminderPrefs,usePwa} from './pwa'
import {categories,decisions,modes,options,textFields,type Account,type Case,type Person} from '../shared/resident'
import './resident.css'

type Update=()=>Promise<void>
const nav=[['account','My profile',UserRound],['people','Discover',Users],['matches','Matches',Heart],['safety','Safety',Shield],['settings','Account',Settings2],['moderation','Review',ShieldAlert],['pilot','Pilot',BarChart3]] as const
const lifeNav=[['home','My home',Home],['city','City & clubs',Compass],['world','Districts',Compass],['showrooms','Showrooms',Sparkles],['relationships','Relationships',Heart],['shared-home','Shared home',Home],['pets','Pets',Heart],['mailbox','Mailbox',Sparkles],['family','Family',Users],['memories','Our Story',Sparkles],['economy','Economy & shop',Coins],['pilot-ops','Real-world & links',Shield]] as const

export function QuickExit(){
  const [offline,set]=useState(false)
  async function exit(){
    document.body.classList.add('leaving')
    try{await accountRpc({action:'exit'});history.replaceState(null,'',location.pathname);location.reload()}
    catch{document.body.classList.remove('leaving');set(true)}
  }
  return offline?<div className="exit-error">Host unavailable. Visibility could not be changed. <a href="#">Leave this view</a></div>:
    <button className="panic" onClick={exit}><LogOut size={17}/>Quick exit</button>
}

export function Resident({page}:{page:string}){
  const [me,set]=useState<Account>(),[error,fail]=useState(false)
  async function refresh(){
    const data=await readAccount()
    localStorage.setItem(memberKey,'yes')
    if(data.reminders)hydrateReminderPrefs(data.reminders)
    set(data)
  }
  useEffect(()=>{
    let active=true
    async function reload(){
      try{
        const data=await readAccount()
        if(active){
          localStorage.setItem(memberKey,'yes')
          if(data.reminders)hydrateReminderPrefs(data.reminders)
          set(data);fail(false)
        }
      }catch{if(active){fail(true);set(undefined)}}
    }
    void reload()
    const timer=setInterval(reload,3000)
    window.addEventListener('pageshow',reload)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('pageshow',reload)}
  },[])
  if(!me)return <section className="panel narrow">{error?<><h2>Account unavailable</h2><a className="textLink" href="#join">Join or recover access</a></>:'Opening your account…'}</section>
  const selected=page.startsWith('person/')?'people':page.startsWith('showroom/')?'showrooms':page==='dream-home'?'shared-home':page
  return <div className="res">
    <aside>
      <div className="identity">
        {me.designs?<Portrait avatar={me.designs.avatar} trait=""/>:<span><UserRound/></span>}
        <div><b>{me.profile.name||'New resident'}</b><small>{me.suspended?'Restricted':me.profile.discover?'In discovery':'Private profile'}</small></div>
      </div>
      <nav>{nav.filter(([k])=>(k!=='moderation'&&k!=='pilot')||me.moderator).map(([k,title,Icon])=>
        <a href={'#'+k} key={k} aria-current={k===selected?'page':undefined}><Icon size={19}/>{title}</a>)}
        {lifeNav.map(([k,title,Icon])=><a href={'#'+k} key={k} aria-current={k===selected?'page':undefined}><Icon size={19}/>{title}</a>)}</nav>
      <div className="idbox"><label>Your invitation ID<input readOnly value={me.id} onFocus={e=>e.target.select()}/></label>
      <a href="#date" aria-current={selected==='date'?'page':undefined}>Plan a dream date <ArrowRight size={16}/></a>
      {(me.contact||me.backup||me.email||me.oauth)&&<button type="button" className="res-signout" onClick={async()=>{try{await access({action:'logout'})}catch{/* clear local session regardless */}switchSession()}}><LogOut size={16}/>Sign out</button>}</div>
    </aside>
    <div className="content">
      {me.suspended&&<p className="alert">Discovery and private invitations are suspended. Visit Safety to review or appeal the decision.</p>}
      {selected==='account'&&!me.suspended&&<Editor me={me} refresh={refresh}/>}
      {selected==='people'&&!me.suspended&&<Directory id={page.split('/')[1]} me={me} refresh={refresh}/>}
      {selected==='matches'&&!me.suspended&&<Matches me={me} refresh={refresh}/>}
      {selected==='date'&&!me.suspended&&<DatesPanel/>}
      {selected==='safety'&&<Safety me={me} refresh={refresh}/>}
      {selected==='settings'&&<Settings me={me} refresh={refresh}/>}
      {selected==='moderation'&&(me.moderator?<Review moderator/>:<p>Moderator access required.</p>)}
      {selected==='pilot'&&(me.moderator?<PilotDashboard/>:<p>Moderator access required.</p>)}
      {page==='city'&&<CityHub/>}
      {page==='home'&&<HomeView/>}
      {page==='showrooms'&&<ShowroomsView/>}
      {page.startsWith('showroom/')&&<ShowroomDetail id={page.slice(9)}/>}
      {page==='relationships'&&<RelationshipsView/>}
      {page==='shared-home'&&<SharedHomeView/>}
      {page==='dream-home'&&<DreamHomeQuiz/>}
      {page==='pets'&&<PetsView/>}
      {page==='mailbox'&&<MailboxView/>}
      {page==='family'&&<FamilyView/>}
      {page==='memories'&&<MemoriesView/>}
      {page==='world'&&<WorldHub/>}
      {page==='economy'&&<EconomyView/>}
      {page==='pilot-ops'&&<PilotOpsView/>}
    </div>
  </div>
}

function Editor({me,refresh}:{me:Account;refresh:Update}){
  const [form,set]=useState(me.profile),[revision,rev]=useState(me.revision),[message,notify]=useState('')
  async function save(e:FormEvent){
    e.preventDefault()
    if(!form.modes.length||form.min>form.max){notify('Choose a mode and check your age range.');return}
    try{
      await accountRpc({action:'edit',profile:form,revision})
      const saved=await readAccount()
      rev(saved.revision);set(saved.profile);await refresh();notify('Profile saved')
    }catch{notify('Check your details or reload if this profile changed in another tab.')}
  }
  const toggle=(mode:string)=>set({...form,modes:form.modes.includes(mode)?form.modes.filter(x=>x!==mode):[...form.modes,mode]})
  return <form className="panel" onSubmit={save}>
    <div className="kicker"><UserRound size={18}/>Resident studio</div><h1>My profile</h1>
    <p>Choose how you want to meet people. Your details stay private until you turn on discovery.</p>
    <div className="fields">{(Object.keys(textFields) as (keyof typeof textFields)[]).map(k=>
      <label key={k}>{textFields[k]}<input value={form[k]} required={k==='name'} maxLength={k==='name'?40:160} onChange={e=>set({...form,[k]:e.target.value})}/></label>)}</div>
    <fieldset><legend>How I want to connect</legend>
      {modes.map(mode=><label className="check" key={mode}><input type="checkbox" checked={form.modes.includes(mode)} onChange={()=>toggle(mode)}/>{mode}</label>)}
      <div className="fields">{(['min','max'] as const).map(k=><label key={k}>{k==='min'?'Minimum':'Maximum'} dating age
        <input required type="number" min="18" max="120" value={form[k]||''} onChange={e=>set({...form,[k]:Number(e.target.value)})}/></label>)}</div>
      <label>Top-ranked intention
        <select value={form.topMode&&form.modes.includes(form.topMode)?form.topMode:form.modes[0]||''} onChange={e=>set({...form,topMode:e.target.value})}>
          {form.modes.map(m=><option key={m} value={m}>{m}</option>)}
        </select>
      </label>
    </fieldset>
    <fieldset><legend>Pilot research (optional)</legend>
      <label className="check"><input type="checkbox" checked={form.analyticsOptIn===true} onChange={e=>set({...form,analyticsOptIn:e.target.checked})}/>
        Include anonymous visit counts in the pilot repeat-date dashboard (never includes messages or drawings)</label>
    </fieldset>
    <fieldset><legend>Visibility</legend><p>Discovery shows your display name and saved character. All other sharing is optional.</p>
      <div className="toggles">{(Object.keys(options) as (keyof typeof options)[]).map(k=><label className="check" key={k}>
        <input type="checkbox" checked={form[k]} onChange={e=>set({...form,[k]:e.target.checked})}/>{options[k]}</label>)}</div>
    </fieldset>
    <div className="buttons"><button className="cta"><Check size={16}/>Save profile</button>
      <button className="textLink" type="button" onClick={()=>{rev(me.revision);set(me.profile);notify('Changes discarded')}}>Discard changes</button></div>
    <p role="status">{message}</p>
  </form>
}

function Directory({id,me,refresh}:{id?:string;me:Account;refresh:Update}){
  const [items,set]=useState<Person[]>([]),[loading,busy]=useState(true),[msg,notice]=useState('')
  const [report,choose]=useState('')
  useEffect(()=>{
    let active=true,seq=0,timer:ReturnType<typeof setTimeout>|undefined,last=''
    async function load(){
      if(timer)clearTimeout(timer)
      const request=++seq
      if(document.hidden){last='';set([]);busy(true);return}
      try{
        const result=await accountRpc({action:id?'lookup':'directory',target:id})
        if(active&&request===seq&&!document.hidden){
          const snap=JSON.stringify(result.items)
          if(snap!==last){last=snap;set(result.items)}
          busy(false)
        }
      }catch{if(active&&request===seq){last='';set([]);busy(false)}}
      if(active&&request===seq&&!document.hidden)timer=setTimeout(load,1400)
    }
    const clear=()=>{seq++;if(timer)clearTimeout(timer);last='';set([]);busy(true)}
    void load()
    document.addEventListener('visibilitychange',load)
    window.addEventListener('pagehide',clear)
    window.addEventListener('pageshow',load)
    return ()=>{active=false;if(timer)clearTimeout(timer);document.removeEventListener('visibilitychange',load);window.removeEventListener('pagehide',clear);window.removeEventListener('pageshow',load)}
  },[id,me.revision])
  async function act(action:string,target:string,form?:FormData){
    try{
      await accountRpc({action,target,category:form?.get('category'),detail:form?.get('detail')})
      if(action==='block'||action==='mute')set(old=>old.filter(p=>p.id!==target))
      choose('');notice(action==='report'?'Report submitted for review.':action==='block'?'Blocked. Manage blocks in Safety.':'Mute settings updated.')
      await refresh()
    }catch{notice('This resident is unavailable.')}
  }
  return <section className="panel"><div className="kicker"><Users/>Sunbeam City</div>
    <h1>{id?'Resident profile':'Discover'}</h1>
    {id?<a className="textLink" href="#people">Back to discovery</a>:<p>Meet adults who chose to share their profiles. You can browse while keeping your own profile private.</p>}
    <p role="status">{msg}</p>
    {!items.length&&<div className="empty">{loading?'Checking visibility…':id?'This profile is unavailable.':'No visible residents yet.'}</div>}
    {items.map(person=><article className="person" key={person.id}>
      <div className="person-head">{person.avatar?<Portrait avatar={person.avatar} trait=""/>:<UserRound size={34}/>}
        <div><h2><a href={'#person/'+person.id}>{person.name}</a></h2>
          {person.online&&<span className="here">Online now</span>}
          <span>{[person.pronouns,person.gender].filter(Boolean).join(' · ')}</span>
        </div></div>
      {person.interests&&<p>{person.interests}</p>}
      {person.modes&&<p>{person.modes.join(' · ')}</p>}
      {person.attraction&&<p>Interested in {person.attraction}</p>}
      {person.occupation&&<p>{person.occupation}</p>}
      <div className="tools">
        <button onClick={()=>act(person.muted?'unmute':'mute',person.id)}>{person.muted?'Unmute':'Mute'}</button>
        <button onClick={()=>act('block',person.id)}>Block</button>
        <button onClick={()=>choose(person.id)}>Report</button>
      </div>
      {report===person.id&&<form onSubmit={e=>{e.preventDefault();void act('report',person.id,new FormData(e.currentTarget))}}>
        <label>Category<select name="category">{categories.map(c=><option key={c}>{c}</option>)}</select></label>
        <label>What happened?<textarea required maxLength={500} name="detail"/></label>
        <div className="tools"><button>Submit report</button><button type="button" onClick={()=>choose('')}>Cancel</button></div>
      </form>}
    </article>)}
  </section>
}

function Safety({me,refresh}:{me:Account;refresh:Update}){
  const [message,notify]=useState('')
  async function act(action:string,target?:string){
    try{await accountRpc({action,target});await refresh();notify('Safety settings updated.')}
    catch{notify('Could not update settings. Please retry.')}
  }
  return <><section className="panel"><div className="kicker"><Shield/>Safety</div><h1>Your boundaries</h1>
    <p>Mute hides someone from discovery and silences their invitations. Blocking also stops both of you from seeing each other or reopening old invitations.</p>
    <button className="cta secondary" onClick={()=>act('exit')}><EyeOff/>Hide profile and presence</button>
    {(['blocked','muted'] as const).map(k=><div className="boundary" key={k}><h2>{k==='blocked'?'Blocked':'Muted'}</h2>
      {!me[k].length&&<p>No residents here.</p>}
      {me[k].map(id=><div className="tools" key={id}><span>Resident · {id.slice(-8)}</span><button onClick={()=>act(k==='blocked'?'unblock':'unmute',id)}>{k==='blocked'?'Unblock':'Unmute'}</button></div>)}
    </div>)}<p role="status">{message}</p>
  </section><Review moderator={false}/></>
}

function Review({moderator}:{moderator:boolean}){
  const [items,set]=useState<Case[]>([]),[msg,notice]=useState(''),[tick,trigger]=useState(0)
  useEffect(()=>{
    let active=true
    async function load(){
      try{const result=await caseList(moderator);if(active)set(result.items)}
      catch{if(active){set([]);notice('Review is unavailable.')}}
    }
    void load()
    const timer=setInterval(load,2500)
    return ()=>{active=false;clearInterval(timer)}
  },[moderator,tick])
  async function decide(e:FormEvent<HTMLFormElement>,id:string){
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    try{
      await accountRpc({action:moderator?'decide':'appeal',id,decision:form.get('decision'),reason:form.get('reason')})
      notice(moderator?'Decision saved.':'Appeal submitted.')
      trigger(x=>x+1)
    }catch{notice('This case changed or you no longer have access.')}
  }
  return <section className="panel"><h2>{moderator?'Review queue':'Reports and appeals'}</h2>
    <p role="status">{msg}</p>{!items.length&&<p>No cases to review.</p>}
    {items.map(c=><article className="person" key={c.id}>
      <h3>{c.category} · {c.status}</h3>
      {moderator&&<><p>Reported resident {c.target}</p><p>Reported by {c.reporter}</p><p>{c.detail}</p>
        <details><summary>Audit history</summary>{c.history?.map((h,i)=><p key={i}>{new Date(h.at).toLocaleString()} · {h.by} · {h.event} · {h.reason}</p>)}</details></>}
      {c.reason&&<p>Decision · {c.reason}</p>}
      {c.appeal&&<p>Appeal · {c.appeal}</p>}
      {(moderator?['Open','Appealed'].includes(c.status):!!c.target&&['Warn','Suspend'].includes(c.status))&&
        <form onSubmit={e=>decide(e,c.id)}>
          {moderator&&<label>Decision<select name="decision">{(c.status==='Open'?decisions:['Uphold','Reverse']).map(x=><option key={x}>{x}</option>)}</select></label>}
          <label>{moderator?'Reason shared with both parties':'Why should this be reviewed?'}<textarea name="reason" maxLength={500} required/></label>
          <button className="cta">{moderator?'Save decision':'Submit appeal'}</button>
        </form>}
    </article>)}
  </section>
}

function Contact({recover=false,done}:{recover?:boolean;done?:Update}){
  const [ticket,set]=useState(''),[message,notify]=useState(''),[mobile,choose]=useState(false)
  return <form onSubmit={async e=>{
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    try{
      if(!ticket){
        const result=await access({action:'request',address:data.get('address'),purpose:recover?'recover':'verify'})
        set(result.ticket);notify('Ask the local pilot host for the test code. It expires in ten minutes.')
      }else{
        const result=await access({action:'confirm',ticket,code:String(data.get('code')).trim()})
        if(recover)switchSession(result.device)
        else{await done?.();notify('Contact verified.')}
      }
    }catch{notify('Unable to verify. Check the contact and code or start again.')}
  }}>
    {!ticket?<><label>Delivery method<select value={mobile?'mobile':'email'} onChange={e=>choose(e.target.value==='mobile')}>
      <option value="email">Test email</option><option value="mobile">Test mobile</option></select></label>
      <label>{mobile?'Mobile with country code':'Email address'}<input name="address" key={String(mobile)} type={mobile?'tel':'email'} required placeholder={mobile?'+15550102022':'river@example.test'}/></label></>:
      <><label>Local delivery ticket<input readOnly value={ticket} onFocus={e=>e.target.select()}/></label>
      <label>Verification code<input name="code" type="password" required autoComplete="off"/></label></>}
    <p role="status">{message}</p>
    <div className="tools"><button>{ticket?'Confirm code':'Request test code'}</button>
      {ticket&&<button type="button" onClick={()=>{set('');notify('')}}>Start again</button>}</div>
  </form>
}

export function Recovery(){
  const [message,notify]=useState('')
  return <section className="panel narrow res-form"><div className="kicker"><LockKeyhole/>Local pilot</div>
    <h1>Recover access</h1><p>Use your saved recovery key or a verified test contact. Recovery signs out previous sessions.</p>
    <form onSubmit={async e=>{
      e.preventDefault()
      const code=String(new FormData(e.currentTarget).get('key')).trim()
      try{const result=await access({action:'restore',code});switchSession(result.device)}
      catch{notify('Key unavailable or already used.')}
    }}>
      <label>Recovery key<input name="key" type="password" required autoComplete="off"/></label>
      <button className="cta">Use recovery key</button><p role="status">{message}</p>
    </form>
    <h2>Verified contact</h2><Contact recover/>
  </section>
}

function Settings({me,refresh}:{me:Account;refresh:Update}){
  const [msg,notify]=useState(''),[key,set]=useState(''),[removing,remove]=useState(false),[installMsg,setInstallMsg]=useState('')
  const pwa=usePwa()
  async function manage(action:string){
    try{
      if(action==='designs'){
        await accountRpc({action,designs:{avatar:readAvatar(),room:readRoom()}})
        void cafeRpc({action:'pilotEvent',kind:'avatar_saved'}).catch(()=>{})
        await refresh();notify('Current designs saved privately.')
      }else if(action==='restore'){
        localStorage.setItem('datee.avatar.v1',JSON.stringify(me.designs!.avatar))
        localStorage.setItem('datee.room.v1',JSON.stringify(me.designs!.room))
        notify('Designs restored to this browser.')
      }else if(action==='backup'){
        const result=await access({action})
        set(result.code);await refresh()
      }else{
        await access({action,confirm:action==='delete'?'DELETE':undefined})
        switchSession()
      }
    }catch{notify('Could not complete the change. Reload to check your account.')}
  }
  const saveReminders=(patch:Partial<{enabled:boolean;discreet:boolean;leadMinutes:15|60|180}>)=>{
    const next=updateReminderPrefs(patch)
    void accountRpc({action:'reminders',reminders:next}).then(()=>notify('Reminder preferences saved.')).catch(()=>{})
  }
  return <section className="panel">
    <div className="kicker"><Settings2/>Private settings</div><h1>Account</h1>
    <h2>Saved designs</h2><p>{me.designs?'Your character and apartment are saved. Restore replaces the designs in this browser.':'Your drafts are only on this browser.'}</p>
    <div className="tools"><button onClick={()=>manage('designs')}>Save current designs</button>
      {me.designs&&<button onClick={()=>manage('restore')}>Restore saved designs</button>}</div>
    <p role="status">{msg}</p>
    <h2>Optional verification</h2>
    {me.oauth&&<p>Google sign-in connected.</p>}
    {me.email&&<p>Sign-in email · {me.email} (save a recovery key below in case you lose access).</p>}
    {me.contact?<p>Verified local contact · {me.contact}</p>:<><p>Use a synthetic email or mobile for local recovery. No email or SMS is sent.</p><Contact done={refresh}/></>}
    <h2>Reminders &amp; app install</h2>
    <p>In-app reminders work in browser and installed mode and hide private message details by default.</p>
    <div className="toggles">
      <label className="check"><input type="checkbox" checked={pwa.reminders.enabled} onChange={e=>saveReminders({enabled:e.target.checked})}/>In-app visit reminders</label>
      <label className="check"><input type="checkbox" checked={pwa.reminders.discreet} onChange={e=>saveReminders({discreet:e.target.checked})}/>Hide details in reminders</label>
    </div>
    <label>Reminder lead time
      <select value={pwa.reminders.leadMinutes} onChange={e=>saveReminders({leadMinutes:Number(e.target.value) as 15|60|180})}>
        <option value={15}>15 minutes before</option>
        <option value={60}>1 hour before</option>
        <option value={180}>3 hours before</option>
      </select>
    </label>
    <div className="tools">
      <button type="button" onClick={async()=>{const res=await requestBrowserNotifications();notify(res==='granted'?'Browser notifications enabled (still discreet).':'Using in-app reminders only.')}}>
        {pwa.browserNoticePermission==='granted'?'Notifications enabled':'Enable optional browser alerts'}
      </button>
      {!pwa.installed&&<button type="button" onClick={async()=>{const r=await triggerInstall();setInstallMsg(r==='manual'?'Use your browser menu → “Install app” or “Add to Home Screen”.':r==='accepted'?'DateE installed.':'Install dismissed; browser mode remains available.')}}>Install DateE</button>}
    </div>
    {installMsg&&<p role="status">{installMsg}</p>}
    <h2>Recovery and sign-out</h2>
    <p>Keep a recovery key or verify a contact before signing out. Signing out clears local designs on this browser. Save them first if you want to keep them.</p>
    <button className="textLink" onClick={()=>manage('backup')}>{me.backup?'Replace recovery key':'Create recovery key'}</button>
    {key&&<label>Single-use recovery key<input readOnly value={key} onFocus={e=>e.target.select()}/></label>}
    <div className="tools"><button disabled={!me.contact&&!me.backup&&!me.email&&!me.oauth} onClick={()=>manage('logout')}>Sign out</button>
      <button onClick={()=>remove(true)}>Delete account</button></div>
    {removing&&<form onSubmit={e=>{e.preventDefault();void manage('delete')}}>
      <p>This permanently removes your account, designs and invitations. Restricted moderation records remain.</p>
      <label>Type DELETE to confirm<input required pattern="DELETE" autoComplete="off"/></label>
      <div className="tools"><button>Delete permanently</button><button type="button" onClick={()=>remove(false)}>Cancel</button></div></form>}
  </section>
}
