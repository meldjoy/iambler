# SPDX-License-Identifier: AGPL-3.0-or-later
"""Prose-to-verse stress transformer. One encoder, three heads: prose prominence, verse beat, measured reading.
usage: 13_verse_model.py <outdir> <variant> <minutes_prose> <minutes_verse>"""
import sys,json,time,random,math,re,torch,torch.nn as nn,torch.nn.functional as F
O,VAR,MP,MV=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]); torch.set_num_threads(2); random.seed(0); torch.manual_seed(0)
LANGS=['en','de','es','cs']; BK=16384; D=128; ML=26; LEX={'m':4,'0':1,'1':2,'2':3}
def h(s):   # FNV-1a, identical in the browser
    x=2166136261
    for c in s.encode('utf8'): x=((x^c)*16777619)&0xffffffff
    return x%BK+1
cache={}
def grams(w,l):
    k=(w,l)
    if k not in cache:
        z='<'+w+'>'; g=[h(l+':'+w)]+[h(z[i:i+3]) for i in range(len(z)-2)]+[h('$'+z[-4:])]; cache[k]=(g+[0]*10)[:10]
    return cache[k]
def feat(r,l):
    G=[];S=[]
    for w,b,p in zip(r['w'],r['b'],r['p']):
        g=grams(w,l)
        for i,c in enumerate(p): G.append(g); S.append((LEX['m'] if len(p)==1 else LEX[c],min(i,5)+1,min(len(p),6),1+int(b and i==0)))
    n=len(G); return (G[:ML],S[:ML],n) if n<=ML else None
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.g=nn.Embedding(BK+1,D,padding_idx=0); s.lx=nn.Embedding(5,D); s.wi=nn.Embedding(7,D); s.wn=nn.Embedding(7,D); s.br=nn.Embedding(3,D); s.po=nn.Embedding(ML+1,D); s.rp=nn.Embedding(ML+1,D); s.la=nn.Embedding(len(LANGS),D)
        s.enc=nn.TransformerEncoder(nn.TransformerEncoderLayer(D,4,D*3,.1,'gelu',batch_first=True,norm_first=True),3,enable_nested_tensor=False); s.ln=nn.LayerNorm(D); s.head=nn.Linear(D,3)
        nn.init.normal_(s.g.weight,0,.3)
    def forward(s,G,S,n,l,wd=0.):
        m=torch.arange(G.size(1))[None]<n[:,None]; ar=torch.arange(G.size(1))[None]; r=(n[:,None]-1-ar).clamp(min=0)
        k=(G>0).float(); g=(s.g(G)*k[...,None]).sum(2)/k.sum(2,keepdim=True).clamp(min=1)
        if wd: g=g*(torch.rand(g.shape[:2])>wd)[...,None]
        x=g+s.lx(S[...,0])+s.wi(S[...,1])+s.wn(S[...,2])+s.br(S[...,3])+s.po(ar+1)+s.rp(r+1)+s.la(l)[:,None]
        return s.head(s.ln(s.enc(x,src_key_padding_mask=~m)))
def pack(b,l_of):
    n=max(x[0][2] for x in b); G=torch.zeros(len(b),n,10,dtype=torch.long); S=torch.zeros(len(b),n,4,dtype=torch.long); Y=torch.full((len(b),n),-1.); 
    for i,(f,y,l) in enumerate(b): G[i,:f[2]]=torch.tensor(f[0]); S[i,:f[2]]=torch.tensor(f[1]); Y[i,:len(y)]=torch.tensor(y)
    return G,S,torch.tensor([x[0][2] for x in b]),torch.tensor([x[2] for x in b]),Y
import numpy as np
class Pack:
    def __init__(s,R):
        N=len(R); s.G=np.zeros((N,ML,10),np.int16); s.S=np.zeros((N,ML,4),np.int8); s.Y=np.full((N,ML),-1.,np.float32); s.n=np.array([r[0][2] for r in R]); s.l=np.array([r[2] for r in R])
        for i,(f,y,_) in enumerate(R): s.G[i,:f[2]]=f[0]; s.S[i,:f[2]]=f[1]; s.Y[i,:len(y)]=y
        s.o=np.random.permutation(N); s.p=0
    def batch(s,B):
        if s.p+B>len(s.o): np.random.shuffle(s.o); s.p=0
        i=s.o[s.p:s.p+B]; s.p+=B; k=int(s.n[i].max()); t=lambda a:torch.from_numpy(a)
        return t(s.G[i,:k].astype(np.int64)),t(s.S[i,:k].astype(np.int64)),t(s.n[i]),t(s.l[i]),t(s.Y[i,:k])
def load(fn,l,kind,cap):
    R=[]
    for ln in open(f'{O}/{fn}'):
        r=json.loads(ln); f=feat(r,l)
        if not f: continue
        if kind=='prose':
            y=[]
            for p,v in zip(r['p'],r['d']):
                k=max(p.find('1'),0); y+=[(1. if v>0 else 0.) if i==k else -1. for i in range(len(p))]
        elif kind=='audio': y=r['a']
        else: y=[float(c) for c in r['y']]
        if len(y)!=f[2]: continue
        R.append((f,y,LANGS.index(l),r.get('id')))
    random.shuffle(R)
    if kind=='beat':     # whole poems are kept out for testing
        ids=sorted({x[3] for x in R}); random.Random(1).shuffle(ids); te=set(ids[:max(20,len(ids)//25)]); 
        return [x[:3] for x in R if x[3] not in te][:cap],[x[:3] for x in R if x[3] in te][:4000]
    if kind=='audio':
        te=lambda x:x[3] in('milton12',) or x[3].endswith('_sonnet_18') or x[3][-1]=='7' and 'sonnet' in x[3]; return [x[:3] for x in R if not te(x)],[x[:3] for x in R if te(x)]
    return [x[:3] for x in R][:cap],[]
net=Net(); print(VAR,'params',sum(p.numel() for p in net.parameters()),flush=True)
def train(sets,mins,lr):   # sets: [(rows, head, weight)]
    opt=torch.optim.AdamW([q for q in net.parameters() if q.requires_grad],lr,weight_decay=.01); t0=time.time(); st=0; run=0; sets=[(Pack(R),h,w) for R,h,w in sets if w>0]; W=[w for _,_,w in sets]; t0=time.time()
    while (f:=(time.time()-t0)/(mins*60))<1:
        for g in opt.param_groups: g['lr']=lr*min(1,(st+1)/100)*(.5+.5*math.cos(math.pi*f))
        k=random.choices(range(len(sets)),W)[0]; R,hd,_=sets[k]
        G,S,n,l,Y=R.batch(256); net.train(); o=net(G,S,n,l,.08)[...,hd]; m=Y>=0; loss=F.binary_cross_entropy_with_logits(o[m],Y[m]); opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(),1.); opt.step(); st+=1; run=.98*run+.02*loss.item()
        if st%250==0: print(' step',st,'loss',round(run,3),round(time.time()-t0),'s',flush=True)
    print(' steps',st,flush=True)
def predict(rows):
    net.eval(); P=[]
    with torch.no_grad():
        for i in range(0,len(rows),512): b=rows[i:i+512]; G,S,n,l,Y=pack(b,None); p=torch.sigmoid(net(G,S,n,l)); P+=[p[j,:b[j][0][2]] for j in range(len(b))]
    return P
prose,_=load('prose_360.jsonl','en','prose',150000); pt,_=load('prose_test.jsonl','en','prose',8000)
V={}; T={}
for l,cap in dict(en=250000,de=200000,es=70000,cs=200000).items(): V[l],T[l]=load(f'train_{l}.jsonl',l,'beat',cap)
aud,at=load('train_audio.jsonl','en','audio',0)
print({k:(len(V[k]),len(T[k])) for k in V},'prose',len(prose),'audio',len(aud),len(at),flush=True)
import os
CK=O+'/prose_stage.pt'
if MP and VAR!='verse_only':
    if os.path.exists(CK): net.load_state_dict(torch.load(CK)); print('prose stage loaded')
    else: print('prose stage'); train([(prose,0,1)],MP,1e-3); torch.save(net.state_dict(),CK)
def report(tag):
    R={}
    def acc(rows,hd,thr=.5):
        h=n=0
        for r,p in zip(rows,predict(rows)):
            for y,q in zip(r[1],p[:,hd].tolist()):
                if y>=0: n+=1; h+=(q>thr)==(y>=.5)
        return round(h/max(n,1),4)
    R['prose_words']=acc(pt,0); R['heldout_poems']={l:acc(T[l],1) for l in T}; R['readings_beat_head']=acc(at,1); R['readings_audio_head']=acc(at,2); R['heldout_poems_by_prose_head']={l:acc(T[l],0) for l in T}
    g=[json.loads(x) for x in open(O+'/test_gold.jsonl')]; S={}
    F_=[(feat(r,r['lang']),[float(c) for c in r['y']],LANGS.index(r['lang'])) for r in g]; ix=[i for i,f in enumerate(F_) if f[0] and f[0][2]==len(f[1])]
    P=predict([F_[i] for i in ix]); dump=open(f'{O}/pred_{VAR}.jsonl','w')
    for i,p in zip(ix,P):
        r=g[i]; s=S.setdefault(r['src'],dict(n=0,lines=0,dict_=0,engine=0,prose=0,beat=0,audio=0,mix=0,beat_line=0,engine_line=0)); y=r['y']; s['n']+=len(y); s['lines']+=1
        lx=''.join(c if len(p_)>1 else '1' for p_ in r['p'] for c in p_).replace('2','0'); s['dict_']+=sum(a==b for a,b in zip(lx,y)); s['engine']+=sum(a==b for a,b in zip(r['engine'],y))
        q=[''.join('1' if v>.5 else '0' for v in p[:,k].tolist()) for k in range(3)]; mx=''.join('1' if v>.5 else '0' for v in (0.65*p[:,1]+0.35*p[:,2]).tolist())
        for k,z in zip(('prose','beat','audio','mix'),q+[mx]): s[k]+=sum(a==b for a,b in zip(z,y))
        s['beat_line']+=q[1]==y; s['engine_line']+=r['engine']==y; dump.write(json.dumps(dict(src=r['src'],text=r['text'],w=r['w'],p=r['p'],gold=y,p3=[[round(v,3) for v in row] for row in p.tolist()]))+'\n')
    R['human_scanned']={k:{a:(b if a in('n','lines') else round(b/(s['lines'] if a.endswith('_line') else s['n']),4)) for a,b in s.items()} for k,s in S.items()}
    print(tag,json.dumps(R,indent=1),flush=True); json.dump(R,open(f'{O}/report_{VAR}_{tag}.json','w'),indent=1)
if MP and VAR!='verse_only': report('after_prose')
if VAR.startswith('gentle'):
    # copy what prose taught into the reading head, freeze everything below, then nudge only the top on the 12 hours of readings
    with torch.no_grad(): net.head.weight[2]=net.head.weight[0]; net.head.bias[2]=net.head.bias[0]
    if VAR=='gentle_frozen':
        for q in net.parameters(): q.requires_grad_(False)
        for q in [*net.enc.layers[-1].parameters(),*net.ln.parameters(),*net.head.parameters()]: q.requires_grad_(True)
    print('trainable',sum(q.numel() for q in net.parameters() if q.requires_grad)); report('before_tuning'); train([(aud,2,1)],MV,3e-4 if VAR=='gentle_frozen' else 8e-4); report('final')
elif MV:
    use=[l for l in V if not(VAR=='no_german' and l=='de') and not(VAR=='english_only' and l!='en')]
    s=[(V[l],1,dict(en=3,de=2.5,es=1,cs=1.5)[l]) for l in use]+[(prose,0,.8 if VAR!='verse_only' else 0),(aud,2,1.2)]; print('verse stage',use); train(s,MV,1e-3 if VAR=='verse_only' else 8e-4); report('final')
torch.save(dict(sd=net.state_dict(),langs=LANGS,buckets=BK,D=D,ML=ML),f'{O}/verse_{VAR}.pt')
