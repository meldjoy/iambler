# SPDX-License-Identifier: AGPL-3.0-or-later
"""Spelling -> stress pattern, one small transformer for every language. Exports weights for the browser.
usage: 10_word_model.py <lexdir> <outdir> <minutes>"""
import sys,json,time,random,zlib,math,torch,torch.nn as nn,torch.nn.functional as F
L,O,MIN=sys.argv[1],sys.argv[2],float(sys.argv[3]); torch.set_num_threads(2); random.seed(0); torch.manual_seed(0)
LANGS=['en','en_UK','de','nl','pt_BR','sv','nb','fi','es']; CAP=dict(de=120000,es=60000,nl=100000,fi=60000,pt_BR=80000)
data={}
for l in LANGS:
    d=json.load(open(f'{L}/{l}.json')); it=[(w,p.split(',')) for w,p in d.items() if 2<=len(w)<=24]
    # split by the first five letters, so 'walking' cannot help with 'walked'
    te=[x for x in it if zlib.crc32((l+x[0][:5]).encode())%20==0]; tr=[x for x in it if zlib.crc32((l+x[0][:5]).encode())%20]
    random.shuffle(tr); random.shuffle(te); data[l]=(tr[:CAP.get(l,10**9)],te[:4000])
from collections import Counter
cc=Counter(c for l in LANGS for w,_ in data[l][0] for c in w); chars=['<pad>','<unk>']+[c for c,n in cc.most_common() if n>=20]; ci={c:i for i,c in enumerate(chars)}
pc=Counter(p[0] for l in LANGS for _,p in data[l][0]); pats=[p for p,n in pc.most_common() if n>=15]; pi={p:i for i,p in enumerate(pats)}
print('train',{l:len(data[l][0]) for l in LANGS},'chars',len(chars),'patterns',len(pats),flush=True)
D=128;H=4;N=3;M=26
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.ce=nn.Embedding(len(chars),D,padding_idx=0); s.pe=nn.Embedding(M,D); s.re=nn.Embedding(M,D); s.le=nn.Embedding(len(LANGS),D)
        s.enc=nn.TransformerEncoder(nn.TransformerEncoderLayer(D,H,D*3,0.05,'gelu',batch_first=True,norm_first=True),N,enable_nested_tensor=False); s.ln=nn.LayerNorm(D); s.out=nn.Linear(D,len(pats))
    def forward(s,x,l):   # slot 0 is the language token; positions count from both ends, since stress often counts back
        m=x>0; n=m.sum(1,keepdim=True); ar=torch.arange(x.size(1),device=x.device)[None]; r=(n-1-ar).clamp(min=0)
        h=s.ce(x)+s.pe(ar.clamp(max=M-2)+1)+s.re(r.clamp(max=M-1)); h=torch.cat([s.le(l)[:,None],h],1); pad=torch.cat([torch.zeros_like(m[:,:1]),~m],1)
        return s.out(s.ln(s.enc(h,src_key_padding_mask=pad)[:,0]))
net=Net(); print('params',sum(p.numel() for p in net.parameters()),flush=True)
import os
if len(sys.argv)>4: net.load_state_dict(torch.load(sys.argv[4])['sd'])
def enc(b):
    n=max(len(w) for _,w,_ in b); x=torch.zeros(len(b),n,dtype=torch.long)
    for i,(_,w,_) in enumerate(b): x[i,:len(w)]=torch.tensor([ci.get(c,1) for c in w])
    return x,torch.tensor([LANGS.index(l) for l,_,_ in b])
tr=[(l,w,p) for l in LANGS for w,p in data[l][0] if p[0] in pi]
opt=torch.optim.AdamW(net.parameters(),1e-3,weight_decay=.01); t0=time.time(); B=512; step=0; ep=0; T=MIN*60
while time.time()-t0<T:
    ep+=1; random.shuffle(tr); ch=[sorted(tr[i:i+B*20],key=lambda z:len(z[1])) for i in range(0,len(tr),B*20)]; bs=[c[i:i+B] for c in ch for i in range(0,len(c),B)]; random.shuffle(bs)
    for b in bs:
        f=(time.time()-t0)/T
        if f>=1: break
        for g in opt.param_groups: g['lr']=(1e-3 if len(sys.argv)>4 else 1.5e-3)*min(1,(step+1)/200)*(0.5+0.5*math.cos(math.pi*f))
        x,l=enc(b); y=torch.tensor([pi[p[0]] for _,_,p in b]); loss=F.cross_entropy(net(x,l),y); opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(),1.); opt.step(); step+=1
        if step%200==0: print(step,'epoch',ep,round(loss.item(),3),round(time.time()-t0),'s',flush=True)
net.eval(); rep={}
with torch.no_grad():
    for l in LANGS:
        te=data[l][1]; ex=st=sy=multi=mex=0; base=Counter()
        fb=Counter(p[0] for _,p in data[l][0])
        by={}; 
        for p,n in fb.items(): by.setdefault(len(p),Counter())[p]+=n
        bh=0
        for i in range(0,len(te),500):
            b=[(l,w,p) for w,p in te[i:i+500]]; pr=net(*enc(b)).argmax(1)
            for (_,w,p),k in zip(b,pr):
                q=pats[k]; one=lambda a:a.replace('2','0'); ok=any(one(q)==one(z) for z in p); ex+=q in p; st+=ok; sy+=any(len(q)==len(z) for z in p); 
                if len(p[0])>1: multi+=1; mex+=ok; bh+=any(one(by[len(z)].most_common(1)[0][0])==one(z) for z in p if len(z) in by)
        rep[l]=dict(tested=len(te),syllables=round(sy/len(te),4),main_stress=round(st/len(te),4),exact_incl_secondary=round(ex/len(te),4),long_words_main_stress=round(mex/multi,4),guess_commonest_pattern=round(bh/multi,4)); print(l,rep[l],flush=True)
json.dump(rep,open(O+'/word_model_report.json','w'),indent=1)
torch.save(dict(sd=net.state_dict(),chars=chars,pats=pats,langs=LANGS),O+'/word_model.pt')
