// SPDX-License-Identifier: AGPL-3.0-or-later
// Syllable-level rows for the prose-to-verse transformer, plus the human-scanned test lines in the same shape.
import fs from 'fs'; import readline from 'readline'; import {Lexicon,scanPoem,scanLine} from '../engine/scansion.mjs';
const J=f=>JSON.parse(fs.readFileSync(f)); const de0=J('engine/de_odds.json');
const lex={en:new Lexicon({patterns:J('out/lex/en.json'),odds:J('out/odds_en_2.json')}),de:new Lexicon({patterns:J('out/lex/de.json'),odds:{...de0,...J('out/odds_de_1.json')}})};
const row=(tokens,r)=>{const w=tokens.map(t=>t.w),b=tokens.map(t=>+!!t.brk),p=w.map(()=>'');r.syl.forEach(s=>p[s.ti]+=s.lex);return{w,b,p,y:r.beats.replace(/s/g,'1').replace(/w/g,'0')}};
const CAP={en:260000,de:220000};
for(const lang of(process.argv[2]||'en,de').split(',')){const pn={};for(const l of fs.readFileSync(`out/parsed_${lang}.jsonl`,'utf8').split('\n')){if(!l)continue;const p=JSON.parse(l);if(!p.heldout&&p.metre!=='free'&&p.score<0.15)pn[p.id]=p;}
 const out=fs.createWriteStream(`out/train_${lang}.jsonl`);let n=0,np=0;for(const id of Object.keys(pn).sort(()=>0)){if(n>=CAP[lang])break;np++;const p=pn[id];for(const[t,m,f,c]of p.rows){if(c>0.18)continue;const q=scanLine(t,lex[lang],{metres:[m],limit:1});if(!q.readings[0])continue;out.write(JSON.stringify({id,...row(q.tokens,q.readings[0])})+'\n');n++;}}out.end();console.log(lang,'poems',np,'lines',n);}
const g=fs.createWriteStream('out/test_gold.jsonl');let k=0,a=0;
for(const l of fs.readFileSync('out/gold.jsonl','utf8').trim().split('\n')){const x=JSON.parse(l);a++;const all=scanLine(x.text,lex[x.lang],{limit:400});const top=all.readings[0];const r=all.readings.find(r=>r.beats.length===x.gold.length);if(!r)continue;const gold=x.gold.replace(/\+/g,'1').replace(/-/g,'0');g.write(JSON.stringify({src:x.src,poem:x.poem,lang:x.lang,text:x.text,...row(all.tokens,r),engine:r.beats.replace(/s/g,'1').replace(/w/g,'0'),y:gold,met:x.met?.replace(/\+/g,'1').replace(/-/g,'0'),first:top.beats.length===x.gold.length})+'\n');k++;}g.end();console.log('gold usable',k,'of',a);
