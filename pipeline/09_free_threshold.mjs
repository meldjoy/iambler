// SPDX-License-Identifier: AGPL-3.0-or-later
// Where does prose end and metre begin? Audiobook prose chopped into ten-syllable lines versus poems.
import fs from 'fs'; import {Lexicon,scanPoem} from '../engine/scansion.mjs';
const J=f=>JSON.parse(fs.readFileSync(f)); const lex=new Lexicon({patterns:J('out/lex/en.json'),odds:J('out/odds_en_1.json')});
const words=fs.readFileSync(process.argv[2],'utf8').split('\n').slice(0,60000).filter(l=>l&&!l.startsWith('<file>')).map(l=>l.split('\t')[0]).filter(w=>/[a-z]/i.test(w));
const prose=[];let line=[],poem=[],n=0,t=[6,8,10,9,7],k=0;for(const w of words){line.push(w);n+=lex.patterns(w.toLowerCase())[0].s.length;if(n>=t[k%5]){poem.push(line.join(' '));line=[];n=0;if(poem.length===12){prose.push(poem);poem=[];k++}}}
const verse=fs.readFileSync('out/corpus/en.jsonl','utf8').split('\n').filter((_,i)=>i%60===7).map(JSON.parse).map(p=>p.stanzas.flat().slice(0,12)).filter(x=>x.length===12);
const S=a=>a.map(p=>scanPoem(p,lex).score).sort((x,y)=>x-y); const P=S(prose),V=S(verse); const q=(a,x)=>a[Math.floor(x*a.length)].toFixed(3);
console.log('prose',P.length,'5/25/50/95%',q(P,.05),q(P,.25),q(P,.5),q(P,.95),'verse',V.length,q(V,.05),q(V,.25),q(V,.5),q(V,.75),q(V,.95));
for(let c=.12;c<.3;c+=.01)console.log(c.toFixed(2),'prose called metrical',(P.filter(x=>x<c).length/P.length).toFixed(3),'verse called metrical',(V.filter(x=>x<c).length/V.length).toFixed(3));
