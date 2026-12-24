# SPDX-License-Identifier: AGPL-3.0-or-later
"""Rows for Spanish, Czech, audiobook prose and the measured readings, same shape as 11. usage: 12 <data_dir> <outdir>"""
import sys,json,re,random
D,O=sys.argv[1:3]; random.seed(0)
src=open(__file__.replace('12_export_other','02_lexicons')).read(); a=src.index('def es(w):'); b=src.index('report={}'); import unicodedata; exec(src[a:b])
tok=lambda t:[(m.group().lower(),m.start()) for m in re.finditer(r"[^\W\d_]+(?:['’][^\W\d_]+)*",t)]
def brks(t,T): return [1]+[int(bool(re.search(r'[,.;:!?—–()-]',t[T[i-1][1]+len(T[i-1][0]):T[i][1]]))) for i in range(1,len(T))] if T else []
# Spanish: neighbouring vowels across a word gap share one syllable
UN=set('el la los las lo un una de del al a en con por sin so tras y e o u ni que si mas pero como cual cuan tan muy mi tu su mis tus sus me te se le les nos os lo es ha he no'.split())
n=0; out=open(O+'/train_es.jsonl','w'); tot=0
for l in open(O+'/corpus/es.jsonl'):
    p=json.loads(l)
    if 'met' not in p: continue
    for s,ms in zip(p['stanzas'],p['met']):
        for t,m in zip(s,ms):
            if not m or not re.fullmatch('[+-]+',m): continue
            tot+=1; T=tok(t); pats=[es(w) for w,_ in T]
            if not all(pats): continue
            cnt=[list(x) for x in pats]; need=sum(map(len,pats))-len(m)
            for i in range(1,len(T)):
                if need<=0: break
                if re.search('[aeiouáéíóúy]$',T[i-1][0]) and re.match('h?[aeiouáéíóú]|y$',T[i][0]):
                    if len(cnt[i-1])>=1 and cnt[i-1] and cnt[i]:
                        if cnt[i-1][-1]=='1' and len(cnt[i])>1: cnt[i].pop(0)
                        else: cnt[i-1].pop()
                        need-=1
            if need: continue
            P=[''.join(c) for c in cnt]; P=['0' if (w in UN and len(x)==1) else x for (w,_),x in zip(T,P)]
            P=[('1' if len(x)==1 and x=='0' else x) for x in P]
            out.write(json.dumps(dict(id=p['id'],w=[w for w,_ in T],b=brks(t,T),p=P,y=m.replace('+','1').replace('-','0')),ensure_ascii=False)+'\n'); n+=1
print('es',n,'of',tot)
cs=lambda w:len(re.findall('ou|au|eu|[aeiouyáéíóúůýěô]|(?<=[^aeiouyáéíóúůýěôrl])[rl](?![aeiouyáéíóúůýěô])',w))
n=tot=0; out=open(O+'/train_cs.jsonl','w')
for l in open(O+'/corpus/cs.jsonl'):
    if random.random()>.16: continue
    p=json.loads(l)
    if 'met' not in p: continue
    for s,ms in zip(p['stanzas'],p['met']):
        for t,m in zip(s,ms):
            if not m or not re.fullmatch('[SW]+',m): continue
            tot+=1; T=[(w,i) for w,i in tok(t)]; b=brks(t,T); K=[cs(w) for w,_ in T]
            # vowel-less prepositions (v, k, s, z) join the next word
            q=[(w,k,b[i]) for i,((w,_),k) in enumerate(zip(T,K)) if k]
            if sum(k for _,k,_ in q)!=len(m): continue
            out.write(json.dumps(dict(id=p['id'],w=[x[0] for x in q],b=[x[2] for x in q],p=['1'+'0'*(x[1]-1) for x in q],y=m.replace('S','1').replace('W','0')),ensure_ascii=False)+'\n'); n+=1
print('cs',n,'of',tot)
lex=json.load(open(O+'/lex/en.json')); FN='train_100.txt dev.txt test.txt'.split()
for fn in ['train_360.txt','train_100.txt','test.txt']:
    n=0; out=open(f"{O}/prose_{'test' if fn=='test.txt' else fn[6:9]}.jsonl",'w'); W=[]
    def flush():
        global W,n
        if len(W)>=4: out.write(json.dumps(dict(w=[x[0] for x in W],b=[x[1] for x in W],p=[x[2] for x in W],v=[x[3] for x in W],d=[x[4] for x in W]))+'\n'); n+=1
        W=[]
    brk=1
    for l in open(D+'/Helsinki-NLP_prosody/data/'+fn,encoding='utf8'):
        x=l.rstrip('\n').split('\t')
        if x[0]=='<file>': flush(); brk=1; continue
        if len(x)<5: continue
        if x[3]=='NA': 
            brk=1
            if len(W)>=9: flush()
            continue
        w=x[0].lower().replace('’',"'").strip("'\""); w=re.sub(r"[^a-z']",'',w)
        pt=lex.get(w) or lex.get(w.replace("'s",''))
        if not w or not pt: brk=1; continue
        W.append((w,brk,pt.split(',')[0],float(x[3]),int(x[1]))); brk=0
        if len(W)>=16: flush()
    flush(); print(fn,n)
n=0; out=open(O+'/train_audio.jsonl','w')
for l in open(O+'/audio_lines.jsonl'):
    r=json.loads(l); W=[];P=[];Y=[];bad=False
    T=[t for t in r['text'].split() if re.sub(r"[^\w']",'',t)]; B=[1]+[int(bool(re.search(r'[,.;:!?—-]$',t))) for t in T[:-1]]
    if len(T)!=max(s[0] for s in r['syl'])+1: continue
    pr=[];last=-1
    for wi,w,q,k,pp in r['syl']:
        if wi!=last: W.append(w);P.append('');last=wi;pr.append([])
        pr[-1].append(pp)
    for i,w in enumerate(W):
        z=next((z for z in lex.get(w,'').split(',') if len(z)==len(pr[i])),None)
        P[i]=z or '1'+'0'*(len(pr[i])-1)
    if len(W)!=len(T): continue
    out.write(json.dumps(dict(id=r['src'],w=W,b=B,p=P,a=[x for z in pr for x in z]))+'\n'); n+=1
print('audio',n)
