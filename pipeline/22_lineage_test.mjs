// SPDX-License-Identifier: AGPL-3.0-or-later
// Take a poem out, hide its author, ask who it sits near. Does the real poet come up?
import fs from 'fs'; import {fingerprint,score} from '../engine/match.mjs'; import {TRAITS} from '../engine/voice.mjs';
const rd=f=>fs.readFileSync(f,'utf8').trim().split('\n').map(JSON.parse); const V=new Map([...rd('out/voice_0.jsonl'),...rd('out/voice_1.jsonl')].map(v=>[v.id,v]));
const ed=new Set(JSON.parse(fs.readFileSync('compendium/authors.json')).filter(a=>a.role==='editor').map(a=>a.poet)); const clean=a=>a?.replace(/\s*,\s*/g,', ').trim();
const P=rd('out/index_en.jsonl').filter(p=>/\w{2}/.test(p.author||'')&&!ed.has(clean(p.author))); P.forEach(p=>{p.t=V.get(p.id).t});
const by={};P.forEach(p=>(by[p.author]??=[]).push(p)); const ok=Object.entries(by).filter(([,v])=>v.length>=8).map(([k])=>k);
const free=P.filter(p=>p.metre.family==='free'); const st={};for(const k of TRAITS){const a=P.map(p=>p.t[k]),m=a.reduce((x,y)=>x+y)/a.length;st[k]=[m,Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length)];}
P.forEach(p=>p.z=TRAITS.map(k=>Math.max(-3,Math.min(3,(p.t[k]-st[k][0])/st[k][1]))));
// weight = share of a habit's spread that lies between poets rather than within one poet's work
const w=TRAITS.map((k,i)=>{let b=0,n=0;for(const a of ok){const z=by[a].map(p=>p.z[i]),m=z.reduce((x,y)=>x+y)/z.length;b+=z.length*m*m;n+=z.length;}return Math.max(0,b/n-ok.length/n)});
console.log('poets',ok.length,'weights',Object.fromEntries(TRAITS.map((k,i)=>[k,+w[i].toFixed(3)])));
fs.writeFileSync('out/voice_stats.json',JSON.stringify({stats:Object.fromEntries(TRAITS.map(k=>[k,st[k].map(x=>+x.toFixed(4))])),weights:w.map(x=>+x.toFixed(4))}));
let s=11;const rnd=()=>(s=s*16807%2147483647)/2147483647; const okS=new Set(ok),W=w.reduce((a,b)=>a+b); const pool=P;
const test=(Q,name)=>{const res={};for(const mode of['labels','habits','both'])res[mode]={top1:0,top5:0,top10:0};const q=[...Q].filter(p=>okS.has(p.author)).sort(()=>rnd()-.5).slice(0,400);let ch=0;
 for(const x of q){const f=fingerprint(x);const S=pool.map(p=>{if(p.id===x.id)return null;let d=0;for(let i=0;i<w.length;i++)d+=w[i]*(x.z[i]-p.z[i])**2;const h=-Math.sqrt(d/W),l=score(f,p).s;return{a:p.author,labels:l,habits:h,both:l/4+2.0*h}}).filter(Boolean);
  for(const m of Object.keys(res)){const top={};S.sort((a,b)=>b[m]-a[m]);const k={};for(const z of S){const v=(k[z.a]??=[]);if(v.length<3)v.push(z[m]);}const r=Object.entries(k).filter(([a,v])=>v.length===3||a===x.author).map(([a,v])=>[a,v.reduce((p,c)=>p+c,0)/v.length]).sort((a,b)=>b[1]-a[1]).findIndex(z=>z[0]===x.author);res[m].top1+=r===0;res[m].top5+=r>=0&&r<5;res[m].top10+=r>=0&&r<10;ch=Math.max(ch,Object.keys(k).length)}}
 console.log(name,'poems tested',q.length,'poets to choose from',ch);for(const[m,v]of Object.entries(res))console.log('  ',m,Object.entries(v).map(([k,c])=>k+' '+(100*c/q.length).toFixed(1)+'%').join('  '));};
test(free,'no steady meter');test(P.filter(p=>p.form.name==='free verse'),'free verse');test(P.filter(p=>p.metre.family!=='free'),'metrical');
