import {useContext,useLayoutEffect,useMemo} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {Color,DepthTexture,HalfFloatType,Matrix4,ShaderMaterial,Vector2,Vector3,WebGLRenderTarget} from 'three'
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js'
import {defaults,lighting,resolveEffects} from './ultraLight'
import {LightOptions} from './UltraLighting'
import type {Daylight} from './daylight'

const vertexShader=`
varying vec2 screenUV;
void main(){
  screenUV=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`

// Only bright linear highlights feed the quarter-resolution glow.
const glowShader=`
varying vec2 screenUV;
uniform sampler2D source;
uniform vec2 stepUV;
uniform bool extractLight;
vec3 tap(float i){
  vec3 c=texture2D(source,screenUV+stepUV*i).rgb;
  if(extractLight)c=clamp(c-1.08,vec3(0.),vec3(5.));
  return c;
}
void main(){
  gl_FragColor=vec4(tap(0.)*.227+
    (tap(1.385)+tap(-1.385))*.3162+
    (tap(3.231)+tap(-3.231))*.0703,1.);
}`

const compositeShader=`
varying vec2 screenUV;
uniform sampler2D source,depthMap,halo;
uniform vec2 pixel;
uniform bool wet,ssr,bloom;
uniform mat4 unproject,project,world;
uniform vec3 horizon,zenith,lightDir,keyColour;
uniform float lampLevel;
float luma(vec3 rgb){return dot(rgb,vec3(.2126,.7152,.0722));}

// Directional subpixel filter. Preserve high-frequency detail on flat regions.
vec3 antialias(vec2 uv){
  vec3 centre=texture2D(source,uv).rgb;
  float nw=luma(texture2D(source,uv+vec2(-1.,1.)*pixel).rgb);
  float ne=luma(texture2D(source,uv+pixel).rgb);
  float sw=luma(texture2D(source,uv-pixel).rgb);
  float se=luma(texture2D(source,uv+vec2(1.,-1.)*pixel).rgb);
  float lo=min(luma(centre),min(min(nw,ne),min(sw,se)));
  float hi=max(luma(centre),max(max(nw,ne),max(sw,se)));
  if(hi-lo<max(.025,.12*hi))return centre;
  vec2 edge=vec2(sw+se-nw-ne,nw+sw-ne-se);
  vec2 d=clamp(edge/(min(abs(edge.x),abs(edge.y))+.03125*(nw+ne+sw+se)+.0078),-6.,6.)*pixel;
  vec3 a=.5*(texture2D(source,uv-d/6.).rgb+texture2D(source,uv+d/6.).rgb);
  vec3 b=.5*a+.25*(texture2D(source,uv-d*.5).rgb+texture2D(source,uv+d*.5).rgb);
  return luma(b)<lo||luma(b)>hi?a:b;
}

vec3 viewAt(vec2 uv){
  vec4 h=unproject*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
  return h.xyz/h.w;
}
float hash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise2d(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

vec3 trace(vec3 p,vec3 ray,vec3 fallback){
  float before=0.;
  for(int i=1;i<=18;i++){
    float t=float(i)*(.15+.045*float(i));
    vec3 q=p+t*ray;
    vec4 clip=project*vec4(q,1.);
    if(clip.w<=0.)break;
    vec2 uv=clip.xy/clip.w*.5+.5;
    float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    if(edge<=.001)break;
    float diff=viewAt(uv).z-q.z;
    if(diff>=0.&&before<0.){
      float a=t-(.105+.09*float(i)), b=t;
      for(int j=0;j<4;j++){
        float m=.5*(a+b);
        vec3 samplePoint=p+m*ray;
        vec4 projected=project*vec4(samplePoint,1.);
        vec2 hitUV=projected.xy/projected.w*.5+.5;
        float gap=viewAt(hitUV).z-samplePoint.z;
        if(gap>=0.){b=m;diff=gap;uv=hitUV;}else a=m;
      }
      float fade=smoothstep(.0,.11,edge)*(1.-smoothstep(9.,17.,t));
      fade*=1.-smoothstep(.05,.14+.035*t,diff);
      vec2 blur=pixel*vec2(.65,1.4);
      vec3 reflectedColour=.4*texture2D(source,uv).rgb;
      reflectedColour+=.15*(texture2D(source,uv+blur).rgb+texture2D(source,uv-blur).rgb);
      blur.x*=-1.;
      reflectedColour+=.15*(texture2D(source,uv+blur).rgb+texture2D(source,uv-blur).rgb);
      return mix(fallback,min(reflectedColour,vec3(2.)),fade*.78);
    }
    before=diff;
  }
  return fallback;
}
vec3 paving(vec3 colour){
  vec3 eye=viewAt(screenUV);
  vec3 p=(world*vec4(eye,1.)).xyz;
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  if(abs(p.y)>.095||n.y<.92||length(eye)>48.)return colour;
  float damp=noise2d(p.xz*.54)+.37*noise2d(p.xz*2.6);
  float amount=smoothstep(.28,.98,damp)*(1.-smoothstep(27.,48.,length(eye)));
  vec3 incident=mat3(world)*normalize(eye);
  vec3 normal=normalize(vec3(.013*(noise2d(p.xz*6.)-.5),1.,.012*(noise2d(p.zx*10.)-.5)));
  vec3 reflected=reflect(incident,normal);
  vec3 sky=mix(horizon,zenith,smoothstep(0.,.76,reflected.y))*.78;
  sky+=keyColour*pow(max(0.,dot(reflected,lightDir)),96.)*1.4;
  vec3 front=normalize(vec3(2.,2.85,-2.5)-p);
  sky+=vec3(1.6,.68,.24)*lampLevel*pow(max(0.,dot(reflected,front)),90.);
  if(ssr)sky=trace(eye,reflected*mat3(world),sky);
  float fresnel=pow(1.-clamp(-incident.y,0.,1.),4.);
  return mix(colour,mix(colour*.71,sky,.18+.47*fresnel),amount);
}
void main(){
  vec3 c=antialias(screenUV);
  if(wet)c=paving(c);
  if(bloom)c+=texture2D(halo,screenUV).rgb*.19;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

function makePipeline(){
  const hdr=new WebGLRenderTarget(1,1,{type:HalfFloatType,depthTexture:new DepthTexture(1,1)})
  const a=new WebGLRenderTarget(1,1,{type:HalfFloatType,depthBuffer:false})
  const b=a.clone()
  const blur={source:{value:hdr.texture},stepUV:{value:new Vector2()},extractLight:{value:true}}
  const uniforms={
    source:{value:hdr.texture},depthMap:{value:hdr.depthTexture},halo:{value:b.texture},pixel:{value:new Vector2()},
    bloom:{value:false},wet:{value:false},ssr:{value:false},
    unproject:{value:new Matrix4()},project:{value:new Matrix4()},world:{value:new Matrix4()},
    horizon:{value:new Color()},zenith:{value:new Color()},keyColour:{value:new Color()},lightDir:{value:new Vector3()},lampLevel:{value:0}
  }
  const common={vertexShader,depthTest:false,depthWrite:false}
  const blurMat=new ShaderMaterial({...common,fragmentShader:glowShader,uniforms:blur,toneMapped:false})
  const finalMat=new ShaderMaterial({...common,fragmentShader:compositeShader,uniforms})
  const quad=new FullScreenQuad(finalMat)
  return {hdr,a,b,blur,uniforms,blurMat,finalMat,quad,dispose(){
    quad.dispose();blurMat.dispose();finalMat.dispose();hdr.dispose();a.dispose();b.dispose()
  }}
}

export function UltraEffects({time='Dusk'}:{time?:Daylight}){
  const gl=useThree(s=>s.gl)
  const prefs=useContext(LightOptions)??defaults
  const flags=resolveEffects(prefs,gl.extensions.has('EXT_color_buffer_float'))
  const active=flags.bloom||flags.wet
  const pipeline=useMemo(()=>active?makePipeline():null,[active])
  const sky=lighting[time]
  useLayoutEffect(()=>{
    const exposure=gl.toneMappingExposure
    gl.toneMappingExposure=sky.exposure
    return ()=>{gl.toneMappingExposure=exposure;delete gl.domElement.dataset.lighting}
  },[gl,sky])
  useLayoutEffect(()=>()=>pipeline?.dispose(),[pipeline])
  useFrame(({scene,camera})=>{
    const meta=gl.domElement.dataset
    if(!pipeline){
      gl.render(scene,camera)
      meta.lighting=time+'-direct'
      return
    }
    const {hdr,a,b,blur,uniforms:u,blurMat,finalMat,quad}=pipeline
    const {width:w,height:h}=gl.domElement
    if(!w||!h)return
    hdr.setSize(w,h)
    u.pixel.value.set(1/w,1/h)
    u.unproject.value.copy(camera.projectionMatrixInverse)
    u.project.value.copy(camera.projectionMatrix)
    u.bloom.value=flags.bloom;u.wet.value=flags.wet;u.ssr.value=flags.ssr
    u.horizon.value.set(sky.horizon);u.zenith.value.set(sky.zenith)
    u.keyColour.value.set(sky.key);u.lightDir.value.fromArray(sky.direction).normalize()
    u.lampLevel.value=sky.glow
    const original=gl.getRenderTarget()
    try{
      gl.setRenderTarget(hdr)
      gl.render(scene,camera)
      u.world.value.copy(camera.matrixWorld)
      if(flags.bloom){
        const x=Math.ceil(w/4),y=Math.ceil(h/4)
        a.setSize(x,y);b.setSize(x,y)
        quad.material=blurMat
        blur.source.value=hdr.texture;blur.stepUV.value.set(1/x,0);blur.extractLight.value=true
        gl.setRenderTarget(a);quad.render(gl)
        blur.source.value=a.texture;blur.stepUV.value.set(0,1/y);blur.extractLight.value=false
        blurMat.uniformsNeedUpdate=true
        gl.setRenderTarget(b);quad.render(gl)
      }
      quad.material=finalMat
      gl.setRenderTarget(original);quad.render(gl)
      meta.lighting=time+(flags.ssr?'-ssr':flags.wet?'-wet':'-bloom')
    }finally{gl.setRenderTarget(original)}
  },1)
  return null
}
