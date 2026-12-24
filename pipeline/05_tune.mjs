// SPDX-License-Identifier: AGPL-3.0-or-later
// Coordinate search on the development set only (epg64).
import fs from 'fs'; import {Lexicon,scanLine,COST} from '../engine/scansion.mjs';
const J=f=>JSON.parse(fs.readFileSync(f)); const lex=new Lexicon({patterns:J('out/lex/en.json'),odds:process.argv[2]?J(process.argv[2]):{}});
const G=fs.readFileSync('out/gold.jsonl','utf8').trim().split('\n').map(JSON.parse).filter(g=>g.src==='epg64').map(g=>({t:g.text,g:g.gold.replace(/\+/g,'s').replace(/-/g,'w')}));
const score=()=>{let h=0,n=0,e=0;for(const g of G){const r=scanLine(g.t,lex,{limit:1}).readings[0];n+=g.g.length;if(!r||r.beats.length!==g.g.length)continue;let k=0;for(let i=0;i<g.g.length;i++)k+=r.beats[i]===g.g[i];h+=k;e+=k===g.g.length;}return h/n+e/G.length;};
let best=score();console.log('start',best);
for(let round=0;round<3;round++){let moved=false;for(const k of Object.keys(COST)){if(k==='prior'){for(const m of['trochaic','anapestic','dactylic'])for(const f of[.6,1.5]){const o=COST.prior[m];COST.prior[m]=o*f;const s=score();if(s>best+5e-4){best=s;moved=true}else COST.prior[m]=o;}continue}
 for(const f of[.6,.8,1.25,1.6]){const o=COST[k];COST[k]=+(o*f).toFixed(3);const s=score();if(s>best+5e-4){best=s;moved=true}else COST[k]=o;}}console.log(round,best);if(!moved)break;}
console.log(JSON.stringify(COST));
