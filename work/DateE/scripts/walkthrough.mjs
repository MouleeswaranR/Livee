// Run from work/DateE with node scripts/walkthrough.mjs
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const source=readFileSync('../../docs/WALKTHROUGH.md','utf8').replaceAll('\r','')
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const format=s=>escape(s)
  .replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>')
  .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\((http:\/\/127\.0\.0\.1:5173\/[^)]*)\)/g,'<a target="_blank" rel="noopener" href="$2">$1 ↗</a>')
  .replace('[operator guide](../work/DateE/docs/OPERATOR_GUIDE.md)','<a href="../docs/OPERATOR_GUIDE.md">operator guide</a>')
const parts=source.split(/^## /m)
const intro=parts.shift().split('\n\n')[1]
let count=0
const nav=[]
const body=parts.map((part,i)=>{
  const [title,...lines]=part.trim().split('\n')
  nav.push('<option value="s'+i+'">'+escape(title)+'</option>')
  let shell=false
  let html='<section id="s'+i+'"><h2>'+escape(title)+'</h2>'
  for(const line of lines){
    if(line.startsWith('```')){html+=shell?'</pre>':'<pre>';shell=!shell;continue}
    if(shell){html+=escape(line)+'\n';continue}
    if(!line)continue
    if(line.startsWith('- [ ]')){
      const [,id,role,instruction]=line.match(/^- \[ \] \*\*(\d+) · ([^*]+)\*\* (.*)$/)
      if(++count!==Number(id))throw Error('Check step numbering at '+id)
      html+='<article id="step'+id+'"><div><b>'+id+'</b><span>'+role+'</span></div><div>'+format(instruction)
    }else if(line.startsWith('  **Expect**')){
      html+='<p class="expect">'+format(line.trim())+'</p></div><select aria-label="Result for step '+count+'"><option>Not run</option><option>Passed</option><option>Failed</option><option>Blocked</option></select></article>'
    }else html+='<p>'+format(line.replace(/^- /,''))+'</p>'
  }
  return html+'</section>'
}).join('')
const page=`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DateE • Manual walkthrough</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1100px;padding:32px 4vw;background:#fffaf3;color:#31283a;font:16px/1.55 system-ui}
h1,h2{font-family:Georgia,serif;line-height:1.18}h1{font-size:clamp(34px,5vw,64px);font-weight:400;margin:10px 0}h2{font-size:27px;margin:34px 0 12px}
small,b,a{color:#9d3045}small{font-weight:750;letter-spacing:2px}a{text-underline-offset:3px;font-weight:650}pre,code{background:#f1e7dc;padding:2px 4px;border-radius:4px;overflow-wrap:anywhere}pre{padding:14px;white-space:pre-wrap}
header{position:sticky;top:0;background:#34253a;color:white;display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:14px;border-radius:14px;z-index:1}
select,button{font:inherit;font-size:14px;border:1px solid #c7b7ac;color:#38293b;background:white;border-radius:8px;padding:8px;cursor:pointer;max-width:100%}
button{background:#ffd8c1;border:none;font-weight:650}output{flex:1;min-width:210px;font-size:14px}article,section{scroll-margin-top:145px}
article{display:grid;grid-template-columns:70px 1fr 106px;gap:14px;align-items:start;border-top:1px solid #e3d3c5;padding:18px 0}
b{font:26px Georgia}span{display:block;font-size:14px;font-weight:700}p.expect{color:#295951;margin:6px 0 0;font-size:15px}
article[data-state="Passed"] select{background:#ceeddc}article[data-state="Failed"] select{background:#ffc9cc}article[data-state="Blocked"] select{background:#fce8b5}
@media(max-width:720px){article{grid-template-columns:1fr auto;gap:8px}article div+div{grid-row:2;grid-column:1/-1}span{display:inline;margin-left:12px}header{position:static}article,section{scroll-margin-top:12px}header select{width:100%}}
@media print{header,footer{display:none}article{break-inside:avoid}body{padding:0;font-size:12px}}
</style>
<small>DATEE &nbsp; / &nbsp; MANUAL TEST RUN</small><h1>From the first page to sign-out</h1>
<p>${escape(intro)}</p>
<p id="hint">Keep this guide open in one browser. Links open in its current profile. For another resident, copy the link into their separate Chrome profile. Results are saved only in this browser.</p>
<header><select id="jump" aria-label="Jump to section">${nav.join('')}</select><button id="next">Next untested</button><output aria-live="polite"></output></header>
<main>${body}</main><footer><button id="save">Download results</button> <button id="reset">Reset checklist</button></footer>
<script>
const rows=[...document.querySelectorAll('article')],key='datee-manual-v1'
const result=row=>row.querySelector('select')
function update(){
  const totals={'Not run':0,Passed:0,Failed:0,Blocked:0}
  const saved={}
  rows.forEach(row=>{
    const state=result(row).value
    row.dataset.state=state
    totals[state]++
    saved[row.id]=state
  })
  document.querySelector('output').textContent=Object.entries(totals).map(([name,n])=>n+' '+name.toLowerCase()).join(' · ')
  try{localStorage.setItem(key,JSON.stringify(saved))}catch{document.querySelector('#hint').textContent='Storage unavailable. Download your results before closing. Open links in the correct Chrome profile.'}
}
let saved={}
try{saved=JSON.parse(localStorage.getItem(key)||'{}')}catch{}
rows.forEach(row=>{
  result(row).value=saved[row.id]||'Not run'
  result(row).onchange=update
})
update()
document.querySelector('#jump').onchange=e=>document.getElementById(e.target.value).scrollIntoView()
document.querySelector('#next').onclick=()=>{
  const row=rows.find(r=>result(r).value==='Not run')
  if(!row)return alert('All steps have a result. Review failed and blocked steps.')
  row.scrollIntoView()
  result(row).focus({preventScroll:true})
}
document.querySelector('#reset').onclick=()=>{
  if(!confirm('Clear only the walkthrough results in this browser?'))return
  rows.forEach(r=>result(r).selectedIndex=0)
  update()
}
document.querySelector('#save').onclick=()=>{
  const csv='Step,Profile,Result\\n'+rows.map(r=>[r.id,r.querySelector('span').textContent,result(r).value].join(',')).join('\\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
  a.download='DateE-walkthrough.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
</script></html>`
mkdirSync('.local',{recursive:true})
writeFileSync('.local/walkthrough.html',page)
console.log('Saved '+count+' steps to .local/walkthrough.html')
