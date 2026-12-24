# SPDX-License-Identifier: AGPL-3.0-or-later
"""Calibrate acoustic stress on long words (stress known from CMU), apply it to every syllable of the readings.
usage: 06_audio_stress.py <audio.jsonl> <en.json> <outdir>"""
import sys,json,re,numpy as np
from collections import defaultdict
A,L,O=sys.argv[1:4]; lex=json.load(open(L))
X=[];Y=[];meta=[];G=[]
R=[json.loads(l) for l in open(A)]; vd=defaultdict(list)
for r in R:
    for v in r['v']: vd[v[0][:2]].append(np.log(max(v[1],.02)))
mu={k:(np.mean(v),np.std(v)+.05) for k,v in vd.items()}
norm=lambda w:re.sub(r"[^\w']",'',w.lower().replace('’',"'")).strip("'")
for li,r in enumerate(R):
    toks=[t for t in r['text'].split() if norm(t)]
    if len(toks)!=r['nw'] or len(r['v'])<4: continue
    I=np.array([v[2] if v[2] is not None else np.nan for v in r['v']],float); F=np.array([v[3] if v[3] is not None else np.nan for v in r['v']],float)
    D=np.array([(np.log(max(v[1],.02))-mu[v[0][:2]][0])/mu[v[0][:2]][1] for v in r['v']])
    # reduced-vowel identity is NOT used as a feature: it would leak the dictionary's answer
    raw=np.array([np.log(max(v[1],.02)) for v in r['v']]); raw=(raw-raw.mean())/(raw.std()+.1)
    i=I-np.nanmedian(I); f=F-np.nanmedian(F) if np.isfinite(F).any() else F*0
    i=np.nan_to_num(i,nan=-6); f=np.nan_to_num(f,nan=-2); n=len(i)
    loc=lambda a:a-np.array([np.mean([a[j] for j in (k-1,k+1) if 0<=j<n]) for k in range(n)])
    pos=np.arange(n)/n
    M=np.stack([D,raw,i/6,f/4,loc(i)/6,loc(f)/4,loc(raw),pos,(np.arange(n)==n-1)*1.],1)
    by=defaultdict(list)
    for k,v in enumerate(r['v']): by[v[4]].append(k)
    for wi,t in enumerate(toks):
        ks=by.get(wi,[]); w=norm(t); ps=lex.get(w,'').split(',')
        pat=next((p for p in ps if len(p)==len(ks)),None)
        for q,k in enumerate(ks):
            lab=-1
            if pat and len(ks)>1 and pat[q]!='2': lab=int(pat[q]=='1')
            X.append(M[k]);Y.append(lab);G.append(r['src'].startswith('milton'));meta.append((li,wi,w,q,len(ks)))
X=np.array(X);Y=np.array(Y);G=np.array(G)
li=np.array([m[0] for m in meta]); te=(li//40)%5==0; lab=Y>=0
def fitlr(X,y,it=300):
    m,s=X.mean(0),X.std(0)+1e-6; Z=np.c_[(X-m)/s,np.ones(len(X))]; w=np.zeros(Z.shape[1])
    for _ in range(25):
        p=1/(1+np.exp(-Z@w)); H=(Z*(p*(1-p))[:,None]).T@Z+1e-3*np.eye(len(w)); w+=np.linalg.solve(H,Z.T@(y-p)-1e-3*w)
    return lambda Q:1/(1+np.exp(-np.c_[(Q-m)/s,np.ones(len(Q))]@w))
def auc(p,y): 
    o=np.argsort(p); r=np.empty(len(p)); r[o]=np.arange(1,len(p)+1); a=y==1; return (r[a].sum()-a.sum()*(a.sum()+1)/2)/(a.sum()*(~a).sum())
tr=lab&~te; f=fitlr(X[tr],Y[tr]); v=lab&te; p=f(X[v]); y=Y[v]
# within-word test: does the loudest-scoring syllable match the dictionary's stressed one?
P=f(X); g=defaultdict(list)
for k in np.where(te)[0]: 
    if meta[k][4]>1: g[meta[k][:2]].append(k)
h=t=0
for ks in g.values():
    if len(ks)>1 and (Y[ks]>=0).all() and (Y[ks]==1).sum()==1: t+=1; h+=Y[ks][np.argmax(P[ks])]==1
rep=dict(lines=len(set(li)),syllables=len(X),calibration=int(tr.sum()),heldout=int(v.sum()),auc=round(float(auc(p,y)),4),accuracy=round(float(((p>.5)==y).mean()),4),words_tested=t,picks_right_syllable=round(h/t,4))
for nme,k in dict(duration=1,loudness=2,pitch=3).items(): rep['auc_'+nme+'_alone']=round(float(auc(X[v][:,k],y)),4)
print(json.dumps(rep,indent=1)); json.dump(rep,open(O+'/audio_report.json','w'))
mono=defaultdict(list); lines=defaultdict(list)
for k,m in enumerate(meta):
    if m[4]==1: mono[m[2]].append(float(P[k]))
    lines[m[0]].append((m[1],m[2],m[3],m[4],round(float(P[k]),3)))
with open(O+'/audio_lines.jsonl','w') as o:
    for a,b in lines.items(): o.write(json.dumps(dict(src=R[a]['src'],text=R[a]['text'],syl=b))+'\n')
od={w:[round(float(np.mean(v)),3),len(v)] for w,v in mono.items() if len(v)>=5}; json.dump(od,open(O+'/audio_odds.json','w'))
for w in 'the of and to a in that my not no all heaven god love death then thou what shall'.split(): print(w,od.get(w),end=' | ')
# Helsinki: one-syllable words in prose readings
