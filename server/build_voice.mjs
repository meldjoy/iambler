// SPDX-License-Identifier: AGPL-3.0-or-later
// Measure every English poem's habits. usage: node server/build_voice.mjs <shard> <shards>
import fs from 'fs'; import readline from 'readline'; import {Lexicon} from '../engine/scansion.mjs'; import {voice} from '../engine/voice.mjs';
const [,,s,S]=process.argv.map(Number); const J=f=>JSON.parse(fs.readFileSync(f)); const lex=new Lexicon({patterns:J('out/lex/en_full.json'),odds:J('out/odds_en_2.json')}),rt=new Map(Object.entries(J('out/rhyme_en.json')));
const keep=new Set(fs.readFileSync('out/index_en.jsonl','utf8').trim().split('\n').map(l=>/"id":"([^"]+)"/.exec(l)[1])); const out=fs.createWriteStream(`out/voice_${s}.jsonl`);let i=0;
for await(const l of readline.createInterface({input:fs.createReadStream('out/corpus/en.jsonl')})){const id=/"id": ?"([^"]+)"/.exec(l)[1];if(!keep.has(id)||i++%S!==s)continue;const v=voice(JSON.parse(l),lex,rt,{maxLines:16});out.write(JSON.stringify({id,t:v.traits,x:v.traces.slice(0,3).map(z=>[z.line,z.text,z.metre,z.feet])})+'\n');}
out.end();
