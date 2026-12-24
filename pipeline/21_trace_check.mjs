// SPDX-License-Identifier: AGPL-3.0-or-later
// How often does a "trace of meter" turn up by accident? Prose, free verse and metrical verse, at several strictness levels.
import fs from 'fs'; import {Lexicon} from '../engine/scansion.mjs'; import {trace} from '../engine/voice.mjs';
const J=f=>JSON.parse(fs.readFileSync(f)); const lex=new Lexicon({patterns:J('out/lex/en_full.json'),odds:J('out/odds_en_2.json')});
const ws=fs.readFileSync('/home/claude/data/Helsinki-NLP_prosody/data/dev.txt','utf8').split('\n').slice(0,30000).filter(l=>l&&!l.startsWith('<file>')).map(l=>l.split('\t')[0]).filter(w=>/[a-z]/i.test(w));
const prose=[];for(let i=0;i+9<ws.length&&prose.length<700;i+=9)prose.push(ws.slice(i,i+9).join(' '));
const idx=fs.readFileSync('out/index_en.jsonl','utf8').trim().split('\n').map(JSON.parse); const free=new Set(idx.filter(p=>p.form.name==='free verse').map(p=>p.id)),met=new Set(idx.filter(p=>p.metre.family!=='free').map(p=>p.id)); const F=[],M=[];
for(const l of fs.readFileSync('out/corpus/en.jsonl','utf8').split('\n')){if(!l)continue;const id=/"id": ?"([^"]+)"/.exec(l)[1];if(free.has(id)&&F.length<700||met.has(id)&&M.length<700&&Math.random()<.05){const t=JSON.parse(l).stanzas.flat().filter(x=>x.split(' ').length>4);(free.has(id)?F:M).push(...t.slice(0,4))}}
const P={prose,free:F,metrical:M};for(const s of[6,8,10])for(const c of[.02,.05,.09]){console.log(s+' syllables, cost '+c,Object.entries(P).map(([k,v])=>k+' '+(100*v.filter(t=>trace(t,lex,{minSyllables:s,maxCost:c})).length/v.length).toFixed(0)+'%').join('  '))}
