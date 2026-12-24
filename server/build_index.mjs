// SPDX-License-Identifier: AGPL-3.0-or-later
// Label every poem and write the search index. usage: node server/build_index.mjs en 1
import fs from 'fs'; import readline from 'readline'; import {Lexicon} from '../engine/scansion.mjs'; import {rhymeKeyFromPhones} from '../engine/rhyme.mjs'; import {classify} from '../engine/taxonomy.mjs';
const [,,lang='en',nth='1']=process.argv; const J=f=>JSON.parse(fs.readFileSync(f)); const lex=new Lexicon({patterns:J(`out/lex/${lang}_full.json`),odds:J(`out/odds_${lang}_2.json`)});
const rt=new Map(); if(lang==='en')for(const l of fs.readFileSync(process.env.CMU||'/home/claude/data/cmusphinx_cmudict/cmudict.dict','utf8').split('\n')){const[w,...p]=l.split('#')[0].trim().split(' ');if(w&&!w.includes('(')){const k=rhymeKeyFromPhones(p);if(k)rt.set(w,k)}}
fs.writeFileSync(`out/rhyme_${lang}.json`,JSON.stringify(Object.fromEntries(rt)));
const out=fs.createWriteStream(`out/index_${lang}.jsonl`); const F={},T={};let n=0,i=0; const t0=Date.now();
for await(const l of readline.createInterface({input:fs.createReadStream(`out/corpus/${lang}.jsonl`)})){if(i++%+nth)continue;const p=JSON.parse(l);const N=p.stanzas.flat().length;if(N<4||N>400)continue;const T=p.stanzas.flat();if(T.filter(x=>x===x.toUpperCase()&&/[A-Z]/.test(x)).length>N*.4||/^(works by|act |scene |contents|index|notes|footnotes|by the same)/i.test((p.title||'').trim())||/^(SCENE|ACT) [IVX]/.test(T[0]))continue;const c=classify(p,lex,rt,null,lang);n++;F[c.form.name]=(F[c.form.name]||0)+1;for(const t of c.topics)T[t.topic]=(T[t.topic]||0)+1;
 out.write(JSON.stringify({id:p.id,author:p.author,birth:p.birth,death:p.death,year:p.year,title:p.title,...c,first:p.stanzas[0].slice(0,4)})+'\n');}
out.end(); console.log(lang,'poems indexed',n,'seconds',((Date.now()-t0)/1000).toFixed(0));console.log(Object.entries(F).sort((a,b)=>b[1]-a[1]).map(x=>x.join(' ')).join(' | '));console.log(Object.entries(T).sort((a,b)=>b[1]-a[1]).map(x=>x.join(' ')).join(' | '));
