# SPDX-License-Identifier: AGPL-3.0-or-later
"""Cast stress onto the full vocabulary: word model for unknown words, verse model averaged over real lines for emphasis.
usage: 19_project.py <outdir>"""
import sys,json,re,torch,random,torch.nn as nn
from collections import Counter,defaultdict
O=sys.argv[1]; torch.set_num_threads(2); tok=lambda t:[w.strip("'") for w in re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)*",t.lower().replace('’',"'"))]
# --- word model
src=open('pipeline/10_word_model.py').read(); c=torch.load(O+'/word_model.pt'); chars,pats,LANGS=c['chars'],c['pats'],c['langs']; D=128;H=4;N=3;M=26; F=torch.nn.functional
exec(src[src.index('class Net'):src.index('net=Net()')]); W=Net(); W.load_state_dict(c['sd']); W.eval(); ci={x:i for i,x in enumerate(chars)}
def wm(ws,l,B=1024):
    ws=sorted(ws,key=len); R={}
    with torch.no_grad():
        for i in range(0,len(ws),B):
            b=ws[i:i+B]; x=torch.zeros(len(b),max(map(len,b)),dtype=torch.long)
            for j,w in enumerate(b): x[j,:len(w)]=torch.tensor([ci.get(z,1) for z in w])
            p=W(x,torch.full((len(b),),LANGS.index(l))).softmax(1); v,k=p.max(1)
            for w,a,q in zip(b,v.tolist(),k.tolist()): R[w]=(pats[q],round(a,3))
    return R
rep={}
for l in('en','de','es'):
    lex=json.load(open(f'{O}/lex/{l}.json')); cnt=Counter()
    for ln in open(f'{O}/corpus/{l}.jsonl'):
        for s in json.loads(ln)['stanzas']:
            for t in s: cnt.update(tok(t))
    miss=[w for w,n in cnt.items() if w not in lex and w.replace("'",'') not in lex and n>=2 and 2<=len(w)<=24]
    P=wm(miss,l); sure={w:p for w,(p,q) in P.items() if q>=.6}
    tot=sum(cnt.values()); a=sum(n for w,n in cnt.items() if w in lex); b=a+sum(n for w,n in cnt.items() if w not in lex and w in P)
    json.dump({w:list(P[w]) for w in sorted(P)},open(f'{O}/projected_{l}.json','w'),ensure_ascii=False); full={**{w:p for w,(p,q) in P.items()},**lex}; json.dump(full,open(f'{O}/lex/{l}_full.json','w'),ensure_ascii=False)
    rep[l]=dict(verse_words=tot,distinct=len(cnt),dictionary=len(lex),added_by_model=len(P),confident=len(sure),coverage_before=round(100*a/tot,2),coverage_after=round(100*b/tot,2),total=len(full)); print(l,rep[l],flush=True)
# --- emphasis table, English
src=open('pipeline/13_verse_model.py').read(); sys.argv=['x',O,'none','0','0']; exec(src[src.index('LANGS='):src.index('net=Net()')]); 
LANGS=['en','de','es','cs']; net=Net(); net.load_state_dict(torch.load(O+'/verse_prose_then_verse.pt')['sd']); net.eval()
R=[json.loads(x) for x in open(O+'/train_en.jsonl')]; random.Random(0).shuffle(R); R=R[:200000]; A=defaultdict(lambda:[0,0.,0.])
rows=[(feat(r,'en'),r) for r in R]; rows=[x for x in rows if x[0]]; rows.sort(key=lambda x:x[0][2])
with torch.no_grad():
    for i in range(0,len(rows),1024):
        b=rows[i:i+1024]; G,S,n,l,Y=pack([(f,[0.]*f[2],0) for f,_ in b],None); p=torch.sigmoid(net(G,S,n,l)).numpy()
        for j,(f,r) in enumerate(b):
            k=0
            for w,q in zip(r['w'],r['p']):
                m=k+max(q.find('1'),0); a=A[w]; a[0]+=1; a[1]+=p[j,m,1]; a[2]+=p[j,m,2]; k+=len(q)
pr=defaultdict(lambda:[0,0])
for fn in('prose_360','prose_100'):
    for x in open(f'{O}/{fn}.jsonl'):
        r=json.loads(x)
        for w,d in zip(r['w'],r['d']): pr[w][0]+=1; pr[w][1]+=d>0
lex=json.load(open(O+'/lex/en_full.json')); T={w:dict(pattern=lex.get(w,'').split(',')[0],verse_lines=a[0],verse_beat=round(float(a[1]/a[0]),3),verse_reading=round(float(a[2]/a[0]),3),prose=round(pr[w][1]/pr[w][0],3) if w in pr and pr[w][0]>=5 else None) for w,a in A.items() if a[0]>=5}
json.dump(T,open(O+'/emphasis_en.json','w')); rep['emphasis_words']=len(T); rep['with_prose']=sum(v['prose'] is not None for v in T.values())
mono=[(w,v) for w,v in T.items() if len(v['pattern'])==1 and v['prose'] is not None and v['verse_lines']>=100]; mono.sort(key=lambda x:x[1]['verse_reading']-x[1]['prose'])
rep['lose_most']=[(w,v['prose'],v['verse_reading']) for w,v in mono[:12]]; rep['gain_most']=[(w,v['prose'],v['verse_reading']) for w,v in mono[-12:]]; print(json.dumps(rep,ensure_ascii=False,indent=1)); json.dump(rep,open(O+'/project_report.json','w'),ensure_ascii=False,indent=1)
