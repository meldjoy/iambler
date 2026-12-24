// SPDX-License-Identifier: AGPL-3.0-or-later
import fs from 'fs'; import {Lexicon,scanLine} from '../engine/scansion.mjs';
const [,,oddsFile]=process.argv; const J=f=>JSON.parse(fs.readFileSync(f));
const odds=oddsFile?J(oddsFile):{};
const lex={en:new Lexicon({patterns:J('out/lex/'+(process.env.LEX||'en')+'.json'),odds}),de:new Lexicon({patterns:J('out/lex/'+(process.env.LEXDE||'de')+'.json'),odds:J('engine/de_odds.json')})};
const R={}; const miss=[];
for(const l of fs.readFileSync('out/gold.jsonl','utf8').trim().split('\n')){const g=JSON.parse(l); const r=scanLine(g.text,lex[g.lang]).readings; if(!r.length)continue;
 const s=R[g.src]??={lines:0,sameCount:0,syl:0,hit:0,exact:0,top3:0,metre:0,metreN:0}; s.lines++; const gold=g.gold.replace(/\+/g,'s').replace(/-/g,'w');
 const M=!g.measure?null:{iambic:'iambic',troch:'trochaic',trochee:'trochaic',anapaest:'anapestic',dactyl:'dactylic',daktyl:'dactylic'}[g.measure.split('.')[0]]; if(M){s.metreN++; s.metre+=r[0].metre===M;}
 if(r.some(x=>x.beats===gold))s.top3++; if(r[0].beats.length!==gold.length){continue} s.sameCount++; let h=0; for(let i=0;i<gold.length;i++)h+=gold[i]===r[0].beats[i]; s.syl+=gold.length;s.hit+=h;s.exact+=h===gold.length; if(h<gold.length)miss.push([g.src,g.text,gold,r[0].beats,r[0].metre]);}
for(const[k,s]of Object.entries(R))console.log(k.padEnd(10),'lines',s.lines,'| syllable count right',(s.sameCount/s.lines).toFixed(3),'| syllables right',(s.hit/s.syl).toFixed(3),'| whole line right',(s.exact/s.lines).toFixed(3),'| in top 3',(s.top3/s.lines).toFixed(3),'| metre right',(s.metre/s.metreN).toFixed(3));
fs.writeFileSync('out/misses.json',JSON.stringify(miss.filter((_,i)=>i%40==0),null,0));
