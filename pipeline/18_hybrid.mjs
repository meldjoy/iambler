// SPDX-License-Identifier: AGPL-3.0-or-later
// Rules alone versus rules plus the model's opinion of the little words. Weight chosen on epg64 only.
import fs from 'fs'; import {Lexicon,scanLine} from '../engine/scansion.mjs';
const J=f=>JSON.parse(fs.readFileSync(f)); const lex={en:new Lexicon({patterns:J('out/lex/en.json'),odds:J('out/odds_en_2.json')}),de:new Lexicon({patterns:J('out/lex/de.json'),odds:{...J('engine/de_odds.json'),...J('out/odds_de_1.json')}})};
const R=fs.readFileSync(`out/pred_${process.argv[2]||'prose_then_verse'}.jsonl`,'utf8').trim().split('\n').map(JSON.parse);
const run=(src,mode,w)=>{let n=0,h=0,ex=0,L=0,alt=0,t3=0;for(const r of R){if(r.src!==src)continue;L++;const lx=lex[src==='antik_de'?'de':'en'];let ctx=null;
 if(mode){ctx=[];let k=0;for(let i=0;i<r.w.length;i++){const p=r.p3[k];k+=r.p[i].length;const m=mode==='beat'?p[1]:mode==='reading'?p[2]:mode==='prose'?p[0]:(p[1]+p[2])/2;ctx.push((1-w)*lx.odds(r.w[i])+w*m);}}
 const q=scanLine(r.text,lx,{context:ctx}).readings,b=q[0].beats.replace(/s/g,'1').replace(/w/g,'0');n+=r.gold.length;const c=(x)=>{let z=0;for(let i=0;i<r.gold.length;i++)z+=x[i]===r.gold[i];return z};
 alt+=Math.max(c('01'.repeat(20)),c('10'.repeat(20))); if(q.some(x=>x.beats.replace(/s/g,'1').replace(/w/g,'0')===r.gold))t3++; if(b.length!==r.gold.length)continue;const z=c(b);h+=z;ex+=z===r.gold.length;}
 return{syl:+(100*h/n).toFixed(1),line:+(100*ex/L).toFixed(1),top3:+(100*t3/L).toFixed(1),alternation:+(100*alt/n).toFixed(1)}};
console.log('dev  rules',run('epg64'));let best=[0];for(const m of['beat','reading','both'])for(const w of[.3,.5,.7,1]){const s=run('epg64',m,w);if(s.syl+s.line>best[0])best=[s.syl+s.line,m,w,s];}console.log('dev best',best);
const o={};for(const s of['4b4v','prosodic','antik_de','epg64']){o[s]={rules:run(s),hybrid:run(s,best[1],best[2])};console.log(s,o[s]);}fs.writeFileSync('out/hybrid.json',JSON.stringify({mode:best[1],w:best[2],scores:o},null,1));
