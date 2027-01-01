import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Compass,Eye,EyeOff,Heart,KeyRound,LockKeyhole,Mail,ShieldCheck,Sparkles,Sunset} from 'lucide-react'
import {completeOAuthSignup,garden,guestGateKey,markMemberSession,signInWithEmail,signInWithGoogle,signUpWithEmail,type GardenResponse} from './session'
import {lowData,readAvatar,readRoom} from './draft'
import {Resident} from './Resident'
import {decodeDate} from '../shared/city'
import {Share,Postcard} from './Guest'
import './auth.css'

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

type GoogleIdentityApi = {
  accounts?: {
    id?: {
      initialize: (cfg: { client_id: string; callback: (res: { credential?: string }) => void }) => void
      renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void
    }
  }
}

const googleClientId = String((import.meta.env as Record<string, string | undefined>).VITE_GOOGLE_CLIENT_ID || '').trim()

function GoogleOAuthButton({ disabled, onToken, onError }: {
  disabled: boolean
  onToken: (credential: string) => void
  onError: (msg: string) => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const cbRef = useRef(onToken)
  useEffect(() => { cbRef.current = onToken }, [onToken])

  useEffect(() => {
    if (!googleClientId || !hostRef.current) return
    let active = true
    const mount = () => {
      const api = (window as unknown as { google?: GoogleIdentityApi }).google
      if (!active || !hostRef.current || !api?.accounts?.id) return
      hostRef.current.innerHTML = ''
      api.accounts.id.initialize({
        client_id: googleClientId,
        callback: (res) => {
          if (res.credential) cbRef.current(res.credential)
          else onError('Google sign-in did not return a credential.')
        }
      })
      api.accounts.id.renderButton(hostRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 280
      })
      setReady(true)
    }
    const existing = document.querySelector('script[data-datee-gsi="true"]') as HTMLScriptElement | null
    if ((window as unknown as { google?: GoogleIdentityApi }).google?.accounts?.id) {
      mount()
      return () => { active = false }
    }
    if (existing) {
      existing.addEventListener('load', mount)
      return () => { active = false; existing.removeEventListener('load', mount) }
    }
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.dataset.dateeGsi = 'true'
    script.onload = mount
    script.onerror = () => { if (active) onError('Could not load Google sign-in. Check your connection or try email sign-in.') }
    document.head.appendChild(script)
    return () => { active = false }
  }, [onError])

  if (!googleClientId) {
    return <div className="auth-oauth-hint">
      <Sparkles size={16} />
      <span>Google sign-in is ready — set <code>VITE_GOOGLE_CLIENT_ID</code> in Cloudflare Build variables (or <code>.env.local</code>) to enable it.</span>
    </div>
  }
  return <div className="auth-oauth-box" style={{ opacity: disabled ? 0.5 : 1, pointerEvents: disabled ? 'none' : 'auto' }}>
    <div ref={hostRef} aria-label="Continue with Google" />
    {!ready && <small>Loading Google sign-in…</small>}
  </div>
}

export function Join({firstVisit=false}:{firstVisit?:boolean}){
  const {profile,set,error,report}=usePilot()
  const [busy,wait]=useState(false)
  const [tab,setTab]=useState<'signin'|'signup'|'pass'>('signin')
  const [showPw,setShowPw]=useState(false)
  const [oauthOnboarding,setOauthOnboarding]=useState(false)
  const lite=lowData()
  const wander=()=>{
    localStorage.setItem(guestGateKey,'yes')
    if(firstVisit)window.dispatchEvent(new Event('datee:guest'))
  }
  if(profile?.id)return <Resident page="account"/>
  return <div className="auth-page">
    <div className="auth-shell">
      <aside className={'auth-hero '+(lite?'lite':'')}>
        <div className="auth-brand"><span><Heart size={20} fill="currentColor"/></span>DateE</div>
        <div className="auth-hero-copy">
          <div className="auth-hero-kicker"><Sunset size={16}/> Sunbeam City</div>
          <h2>Meet me at <em>golden hour.</em></h2>
          <p>Step into a cozy 3D coastal city made for real adults — wander twelve districts, meet over coffee, and shape your own home.</p>
          <div className="auth-pills">
            <span className="auth-pill"><Compass size={13}/> 12 walkable districts</span>
            <span className="auth-pill"><ShieldCheck size={13}/> Private by default</span>
            <span className="auth-pill"><KeyRound size={13}/> Remembered for 30 days</span>
          </div>
          <a href="#walk/d01_central" className="auth-wander" onClick={wander}>Wander the city first <ArrowRight size={16}/></a>
        </div>
      </aside>
      <section className="auth-card">
        {oauthOnboarding?<>
          <div className="kicker"><Heart size={16}/>Finish setup</div>
          <h1>Welcome to DateE</h1>
          <p className="auth-subtitle">Signed in. Choose what you&rsquo;re looking for and confirm you&rsquo;re 18 or older to finish setup.</p>
          <form className="auth-form" onSubmit={async e=>{
            e.preventDefault()
            const form=new FormData(e.currentTarget)
            wait(true);report('')
            try{
              const designs=form.has('import')?{avatar:readAvatar(),room:readRoom()}:undefined
              const res=await completeOAuthSignup({adult:form.has('adult'),intent:String(form.get('intent')),designs})
              set(res)
              location.hash='account'
            }catch(err){
              const status=err&&typeof err==='object'&&'status' in err?Number((err as {status:unknown}).status):0
              report(status===403?'Signups are currently paused or at capacity.':'Could not finish account setup. Try again.')
            }finally{wait(false)}
          }}>
            <label className="auth-field">What are you looking for?
              <select name="intent"><option>Friendship</option><option>Dating</option><option>Both</option></select>
            </label>
            <label className="auth-check"><input type="checkbox" required name="adult"/>I am 18 or older.</label>
            <label className="auth-check"><input type="checkbox" name="import"/>Save my character and apartment to my account</label>
            <button className="auth-submit" disabled={busy}>Enter DateE <ArrowRight size={17}/></button>
          </form>
          <p className="auth-error" role="alert">{error}</p>
        </>:<>
          <div className="kicker"><Heart size={16}/>{firstVisit?'Welcome back':'DateE Account'}</div>
          <h1>{tab==='signin'?'Sign in':tab==='pass'?'Pilot pass':'Create account'}</h1>
          <p className="auth-subtitle">{tab==='signin'?'Sign in with Google or email. This browser stays remembered for 30 days.':tab==='pass'?'Enter an adult pilot pass issued by your host.':'Join with Google or email. Your profile stays private until you opt in.'}</p>
          <div className="auth-tabs" role="tablist" aria-label="Sign in options">
            <button type="button" className="auth-tab" role="tab" aria-selected={tab==='signin'} onClick={()=>{setTab('signin');report('')}}>Sign in</button>
            <button type="button" className="auth-tab" role="tab" aria-selected={tab==='signup'} onClick={()=>{setTab('signup');report('')}}>Create account</button>
            <button type="button" className="auth-tab" role="tab" aria-selected={tab==='pass'} onClick={()=>{setTab('pass');report('')}}>Pilot pass</button>
          </div>
          {tab!=='pass'&&<>
            <GoogleOAuthButton disabled={busy} onError={report} onToken={async credential=>{
              wait(true);report('')
              try{
                const res=await signInWithGoogle(credential)
                if(res.needsOnboarding)setOauthOnboarding(true)
                else{set(res);location.hash='account'}
              }catch{report('Google sign-in failed or host is unavailable.')}
              finally{wait(false)}
            }}/>
            <div className="auth-divider">or continue with email</div>
          </>}
          {tab==='signin'&&<form className="auth-form" onSubmit={async e=>{
            e.preventDefault()
            const form=new FormData(e.currentTarget)
            const email=String(form.get('email')||'').trim()
            const password=String(form.get('password')||'')
            wait(true);report('')
            try{
              const result=await signInWithEmail({email,password})
              if(result.id){set(result);location.hash='account'}
              else{setOauthOnboarding(true);report('')}
            }catch{report('Invalid email or password, or host is unavailable.')}
            finally{wait(false)}
          }}>
            <label className="auth-field">Email
              <span className="auth-input-wrap">
                <Mail size={17} className="auth-input-icon"/>
                <input name="email" type="email" required autoComplete="email" placeholder="you@example.com"/>
              </span>
            </label>
            <label className="auth-field">Password
              <span className="auth-input-wrap">
                <LockKeyhole size={17} className="auth-input-icon"/>
                <input name="password" type={showPw?'text':'password'} required autoComplete="current-password" placeholder="Your password"/>
                <button type="button" className="auth-eye" aria-label={showPw?'Hide password':'Show password'} onClick={()=>setShowPw(v=>!v)}>{showPw?<EyeOff size={17}/>:<Eye size={17}/>}</button>
              </span>
            </label>
            <button className="auth-submit" disabled={busy}>Sign in <ArrowRight size={17}/></button>
          </form>}
          {tab==='signup'&&<form className="auth-form" onSubmit={async e=>{
            e.preventDefault()
            const form=new FormData(e.currentTarget)
            const email=String(form.get('email')||'').trim()
            const password=String(form.get('password')||'')
            if(password.length<8){report('Password must be at least 8 characters.');return}
            wait(true);report('')
            try{
              const designs=form.has('import')?{avatar:readAvatar(),room:readRoom()}:undefined
              const result=await signUpWithEmail({email,password,adult:form.has('adult'),intent:String(form.get('intent')),designs})
              if(result.needsAdultConfirm){report('Please confirm you are 18 or older to create a new account.');return}
              set(result)
              location.hash='account'
            }catch(err){
              const status=err&&typeof err==='object'&&'status' in err?Number((err as {status:unknown}).status):0
              const code=err&&typeof err==='object'&&'code' in err?String((err as {code:unknown}).code):''
              if(code==='existing_wrong_password')report('An account with that email already exists — check your password to sign in.')
              else if(status===409)report('An account with that email already exists. Try Sign in instead.')
              else if(status===403)report('Account creation was rejected by the server (paused, at capacity, or origin not allowed). Try Sign in or Continue as a guest.')
              else report('Could not create account. Check your email, password (8+ chars), and connection.')
            }finally{wait(false)}
          }}>
            <label className="auth-field">Email
              <span className="auth-input-wrap">
                <Mail size={17} className="auth-input-icon"/>
                <input name="email" type="email" required autoComplete="email" placeholder="you@example.com"/>
              </span>
            </label>
            <label className="auth-field">Password
              <span className="auth-input-wrap">
                <LockKeyhole size={17} className="auth-input-icon"/>
                <input name="password" type={showPw?'text':'password'} required minLength={8} autoComplete="new-password" placeholder="At least 8 characters"/>
                <button type="button" className="auth-eye" aria-label={showPw?'Hide password':'Show password'} onClick={()=>setShowPw(v=>!v)}>{showPw?<EyeOff size={17}/>:<Eye size={17}/>}</button>
              </span>
            </label>
            <label className="auth-field">What are you looking for?
              <select name="intent"><option>Friendship</option><option>Dating</option><option>Both</option></select>
            </label>
            <label className="auth-check"><input type="checkbox" name="adult"/>I am 18 or older (not needed if your account already exists).</label>
            <label className="auth-check"><input type="checkbox" name="import"/>Save my character and apartment to my account</label>
            <button className="auth-submit" disabled={!profile||busy}>Create account <ArrowRight size={17}/></button>
          </form>}
          {tab==='pass'&&<form className="auth-form" onSubmit={async e=>{
            e.preventDefault()
            const form=new FormData(e.currentTarget)
            wait(true);report('')
            try{
              const designs=form.has('import')?{avatar:readAvatar(),room:readRoom()}:undefined
              const result=await garden({action:'join',code:String(form.get('code')).trim(),adult:form.has('adult'),intent:form.get('intent'),designs})
              markMemberSession(result.rememberToken)
              set(result)
              location.hash='account'
            }
            catch{report('Check your pass. It may have expired or already been used.')}
            finally{wait(false)}
          }}>
            <label className="auth-field">Adult pilot pass
              <span className="auth-input-wrap">
                <KeyRound size={17} className="auth-input-icon"/>
                <input name="code" type="password" required autoComplete="off" placeholder="Paste single-use pass"/>
              </span>
            </label>
            <label className="auth-field">What are you looking for?
              <select name="intent"><option>Friendship</option><option>Dating</option><option>Both</option></select>
            </label>
            <label className="auth-check"><input type="checkbox" required name="adult"/>I am 18 or older.</label>
            <label className="auth-check"><input type="checkbox" name="import"/>Save my character and apartment to my account</label>
            <button className="auth-submit" disabled={!profile||busy}>Join the pilot <ArrowRight size={17}/></button>
          </form>}
          <p className="auth-error" role="alert">{error}</p>
          <div className="auth-links">
            <a href="#recover">Recover my account</a>
            <a href={firstVisit?'#':'#walk/d01_central'} onClick={wander}>Continue as a guest</a>
          </div>
        </>}
      </section>
    </div>
  </div>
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
