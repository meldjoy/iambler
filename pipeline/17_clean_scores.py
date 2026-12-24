# SPDX-License-Identifier: AGPL-3.0-or-later
"""Rescore on human-scanned lines, leaving out any line that also occurs in the recorded readings."""
import json,re,glob,sys,random
K=lambda t:re.sub('[^a-z]','',t.lower())
aud={K(json.loads(l)['text']) for l in open('out/audio_lines.jsonl')}
eng={}
for l in open('out/test_gold.jsonl'): r=json.loads(l); eng[(r['src'],r['text'])]=r
OUT={}
for v in sys.argv[1:]:
    S={}; 
    for l in open(f'out/pred_{v}.jsonl'):
        r=json.loads(l); 
        if K(r['text']) in aud: S.setdefault('_overlap',[0])[0]+=1; continue
        s=S.setdefault(r['src'],dict(lines=0,n=0,dictionary=0,engine=0,prose=0,beat=0,reading=0)); y=r['gold']; s['lines']+=1; s['n']+=len(y)
        d=''.join(c if len(p)>1 else '1' for p in r['p'] for c in p).replace('2','0'); s['dictionary']+=sum(a==b for a,b in zip(d,y)); s['engine']+=sum(a==b for a,b in zip(eng[(r['src'],r['text'])]['engine'],y))
        for k,n in enumerate(('prose','beat','reading')): s[n]+=sum((p[k]>.5)==(b=='1') for p,b in zip(r['p3'],y))
    OUT[v]={k:({a:(b if a in('lines','n') else round(100*b/s['n'],1)) for a,b in s.items()} if isinstance(s,dict) else s) for k,s in S.items()}
    print(v); [print('  ',k,x) for k,x in OUT[v].items()]
json.dump(OUT,open('out/clean_scores.json','w'),indent=1)
