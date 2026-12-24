# SPDX-License-Identifier: AGPL-3.0-or-later
"""Turn pronunciation dictionaries into {word: stress patterns}. usage: python3 -I 02_lexicons.py <data_dir> <out_dir>"""
import sys,re,json,unicodedata
from collections import defaultdict,Counter
D,O=sys.argv[1:3]
VOW='aeiouyæøœɑɐɒɔəɘɛɜɝɞɤɨɪʉɯʊʌʏɵɚɶ'
DI={'en_UK':['eɪ','aɪ','ɔɪ','əʊ','aʊ','ɪə','eə','ʊə','ɛə','oʊ'],'en_US':['eɪ','aɪ','ɔɪ','oʊ','aʊ'],
    'de':['aɪ','aʊ','ɔʏ','ɔɪ','ɔø','ʊɪ'],'sv':['aʊ','ɛʊ'],'nb':['æɪ','øʏ','æʉ','ɑɪ','ɔʏ','æi','øy','æʉ','ɑi','ɔy','eɪ','ai','au','ei'],
    'fi':['ɑi','ɑu','ei','eu','ey','ie','iu','iy','oi','ou','ui','uo','yi','yø','æi','æy','øi','øy']}
def ipa(s,lang):
    s=unicodedata.normalize('NFD',s.strip().strip('/')); 
    if '.' in s and lang in('nl','pt_BR'):
        p=''
        for y in re.split(r'[.\s]+',s.replace('ˈ','.ˈ').replace('ˌ','.ˌ').replace('..','.').strip('.')):
            if not y: continue
            if not any(c in VOW for c in y): continue
            p+='1' if 'ˈ' in y else '2' if 'ˌ' in y else '0'
        return p
    out='';pend='0';i=0;prev=False
    while i<len(s):
        c=s[i]
        if c in 'ˈˌ': pend='1' if c=='ˈ' else '2'; prev=False;i+=1;continue
        if c in VOW:
            # skip marked glides
            k=i+1; m=''
            while k<len(s) and (unicodedata.combining(s[k]) or s[k] in 'ːˑ'): m+=s[k]; k+=1
            if '\u032f' in m: i=k; prev=False; continue
            out+=pend; pend='0'
            for d in DI.get(lang,[]):
                if s[i]==d[0] and k<len(s) and s[k]==d[1] and 'ː' not in m:
                    k+=1
                    while k<len(s) and (unicodedata.combining(s[k]) or s[k]=='ː'): k+=1
                    break
            i=k; continue
        if i+1<len(s) and s[i+1]=='\u0329': out+=pend; pend='0'; i+=2; continue
        i+=1
    return out
def main1(p):   # keep a single main stress
    i=p.find('1')
    return p if i<0 else p[:i+1]+p[i+1:].replace('1','2')
def es(w):
    w=unicodedata.normalize('NFC',w.lower()); w=re.sub('qu(?=[eiéí])','k',w); w=re.sub('gu(?=[eiéí])','g',w); w=re.sub('y$','i',w)
    nuc=[];i=0; V='aeiouáéíóúü'; strong='aeoáéíóú'
    while i<len(w):
        if w[i] in V:
            j=i+1; 
            while j<len(w) and w[j] in V:
                a,b=w[j-1],w[j]
                if a in strong and b in strong: break
                if a==b: break
                j+=1
            nuc.append(w[i:j]); i=j
        else: i+=1
    n=len(nuc)
    if not n: return ''
    k=next((q for q,x in enumerate(nuc) if re.search('[áéíóú]',x)),None)
    if k is None: k=n-1 if n==1 or not re.search('[aeiouns]$',w) else n-2
    return ''.join('1' if q==k else '0' for q in range(n))
report={}
cm=defaultdict(list)
for l in open(D+'/cmusphinx_cmudict/cmudict.dict',encoding='utf8'):
    w,*ph=l.split('#')[0].split(); w=re.sub(r'\(\d+\)$','',w); p=''.join(x[-1] for x in ph if x[-1].isdigit())
    if p and p not in cm[w]: cm[w].append(p)
json.dump({w:','.join(p) for w,p in cm.items()},open(O+'/en.json','w'),ensure_ascii=False); report['en']=len(cm)
for lang in ['en_UK','de','nl','pt_BR','sv','nb','fi']:
    d={}; bad=0
    for l in open(f'{D}/open-dict-data_ipa-dict/data/{lang}.txt',encoding='utf8'):
        w,_,r=l.rstrip('\n').partition('\t'); w=w.lower().strip()
        if not w or not r or ' ' in w or not re.fullmatch(r"[^\W\d_][^\d_]*",w): continue
        ps=[]
        for x in r.split(','):
            p=main1(ipa(x,lang))
            if lang=='fi': p='1'+p[1:].replace('1','2')
            if len(p)==1: p='1'
            if p and ('1' in p) and p not in ps: ps.append(p)
        if ps: d.setdefault(w,','.join(ps[:3]))
        else: bad+=1
    json.dump(d,open(f'{O}/{lang}.json','w'),ensure_ascii=False); report[lang]=(len(d),'dropped',bad)
# Spanish: spelling decides stress; check the rule against the entries that carry a mark
d={};ok=n=0
for l in open(f'{D}/open-dict-data_ipa-dict/data/es_ES.txt',encoding='utf8'):
    w,_,r=l.rstrip('\n').partition('\t'); w=w.lower().strip()
    if not re.fullmatch(r'[a-záéíóúüñ]+',w): continue
    p=es(w)
    if not p: continue
    d[w]=p
    if 'ˈ' in r and len(p)>1: q=ipa(r.split(',')[0],'es').replace('2','0'); n+=1; ok+= p.find('1')==ipa(r.split(',')[0].split('ˈ')[0],'es').count('0')
json.dump(d,open(O+'/es.json','w'),ensure_ascii=False); report['es']=(len(d),f'spelling rule agrees with marked entries {ok}/{n}={ok/n:.4f}')
# how well do CMU and the independent UK dictionary agree on words of 2+ syllables?
uk=json.load(open(O+'/en_UK.json')); a=b=c=0
for w,p in uk.items():
    if w in cm and len(p.split(',')[0])>1:
        q=p.split(',')[0]; a+=1; b+=any(len(x)==len(q) for x in cm[w]); c+=any(len(x)==len(q) and x.find('1')==q.find('1') for x in cm[w])
report['uk_vs_cmu']=dict(words=a,same_syllables=round(b/a,4),same_syllables_and_stress=round(c/a,4))
for k,v in report.items(): print(k,v)
json.dump(report,open(O+'/report.json','w'))
