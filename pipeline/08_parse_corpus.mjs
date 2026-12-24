// SPDX-License-Identifier: AGPL-3.0-or-later
// Run the rule engine over a whole collection. Finds each poem's metre, writes per-poem readings, updates the odds table.
// usage: node 08_parse_corpus.mjs <lang> <odds_in|-> <odds_out> <parsed_out|-> [every_nth]
import fs from 'fs'; import readline from 'readline'; import {Lexicon,scanPoem} from '../engine/scansion.mjs';
const [,,lang,oin,oout,pout,nth='1']=process.argv; const J=f=>JSON.parse(fs.readFileSync(f));
const base=lang==='de'?J('engine/de_odds.json'):{}; const lex=new Lexicon({patterns:J(`out/lex/${lang}.json`),odds:oin==='-'?base:{...base,...J(oin)}});
const rl=readline.createInterface({input:fs.createReadStream(`out/corpus/${lang}.jsonl`)}); const out=pout==='-'?null:fs.createWriteStream(pout);
const C=new Map(),M={},t0=Date.now(); let i=0,n=0,L=0,used=0,known=0,tot=0;
for await(const l of rl){ if(i++%+nth)continue; const p=JSON.parse(l); const lines=p.stanzas.flat().slice(0,60); if(lines.length<4)continue; const r=scanPoem(lines,lex); n++;L+=lines.length; M[r.metre]=(M[r.metre]||0)+1;
 const reg=r.metre!=='free'&&r.score<0.115&&!p.heldout; const rows=[];
 for(const x of r.lines){ if(!x.syl)continue; const w=x.syl.map(s=>s.ti); let toks=[]; x.syl.forEach((s,k)=>{(toks[s.ti]??=[s.n>1?'':null,'']);toks[s.ti][1]+=x.beats[k]==='s'?1:0;}); rows.push([x.text,x.metre,x.feet,+x.costPerSyllable.toFixed(3),x.beats]);
  if(reg&&x.costPerSyllable<0.16){used++; x.syl.forEach((s,k)=>{ if(s.n===1&&k>1&&k<x.syl.length-1){const W=x.tw?.[s.ti]; const key=x.words[s.ti]; let c=C.get(key); if(!c)C.set(key,c=[0,0]); c[0]+=x.beats[k]==='s'; c[1]++; }})}}
 if(out)out.write(JSON.stringify({id:p.id,metre:r.metre,score:+r.score.toFixed(4),heldout:p.heldout,rows})+'\n'); }
const o={}; for(const[w,[a,b]]of C)if(b>=8){const prior=lex.odds(w);o[w]=+((a+6*prior)/(b+6)).toFixed(3);} fs.writeFileSync(oout,JSON.stringify(o)); if(out)out.end();
console.log(lang,'poems',n,'lines',L,'clear-metre lines used',used,'words with odds',Object.keys(o).length,'seconds',((Date.now()-t0)/1000).toFixed(0),JSON.stringify(M));
