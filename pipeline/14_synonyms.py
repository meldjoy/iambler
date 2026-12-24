# SPDX-License-Identifier: AGPL-3.0-or-later
"""Click-to-look-up synonyms from open wordnets. No model. usage: 14_synonyms.py <data_dir> <outdir>"""
import sys,glob,re,json,gzip,os
from collections import defaultdict
D,O=sys.argv[1:3]; os.makedirs(O,exist_ok=True); W=D+'/omwn_omw-data/wns'; rep={}
def save(code,syn,src):
    m=defaultdict(list)
    for s,ws in syn.items():
        ws=list(dict.fromkeys(ws))
        if len(ws)>1:
            for w in ws: m[w].append((s[-1],[x for x in ws if x!=w]))
    words={w for v in syn.values() for w in v}
    b=json.dumps({w.lower():v for w,v in m.items()},ensure_ascii=False,separators=(',',':')).encode(); z=gzip.compress(b,9); open(f'{O}/{code}.json.gz','wb').write(z)
    rep[code]=dict(source=src,words=len(words),words_with_synonyms=len(m),download_kb=round(len(z)/1024))
for f in sorted(glob.glob(W+'/*/wn-data-*.tab')):
    code=f.split('wn-data-')[1][:-4]; d=os.path.basename(os.path.dirname(f))
    if d in('wikt','cldr'): continue
    syn=defaultdict(list)
    for l in open(f,encoding='utf8',errors='replace'):
        x=l.rstrip('\n').split('\t')
        if len(x)>=3 and not l.startswith('#') and (x[1]=='lemma' or x[1].endswith(':lemma')): syn[x[0]].append(x[2].replace('_',' ').replace('+',' ').strip())
    if syn: save(code if code not in rep else code+'_'+d,syn,d)
from xml.etree import ElementTree as ET
def lmf(fs,code,src):
    syn=defaultdict(list)
    for f in fs:
        for _,e in ET.iterparse(f):
            if e.tag=='LexicalEntry':
                w=e.find('Lemma').get('writtenForm')
                for s in e.findall('Sense'): syn[s.get('synset')].append(w)
                e.clear()
    save(code,syn,src)
g=glob.glob(D+'/hdaSprachtechnologie_odenet/odenet/wordnet/*.xml')or[D+'/hdaSprachtechnologie_odenet/odenet_oneline.xml']; lmf(g[:1],'deu','odenet')
# English: Open English WordNet, YAML source files; pull "members" lists only
syn={}
for f in glob.glob(D+'/globalwordnet_english-wordnet/src/yaml/*.yaml'):
    b=os.path.basename(f)
    if b.startswith(('entries','frames')): continue
    cur=None;mem=False
    for l in open(f,encoding='utf8'):
        if re.match(r"\S.*:$",l): cur=l.strip()[:-1].strip("'"); mem=False
        elif re.match(r'  members:',l): mem=True; syn[cur]=[]
        elif mem and re.match(r'  - ',l): syn[cur].append(l[4:].strip().strip("'\""))
        elif re.match(r'  \w',l): mem=False
save('eng',syn,'english-wordnet')
W2=D+'/omwn_omw-data/wns/wikt'; n=glob.glob(W2+'/*.tab'); print('Wiktionary-derived extra languages:',len(n))
json.dump(rep,open(O+'/report.json','w'),indent=1)
for k,v in rep.items(): print(k,v)
for d in sorted(glob.glob(W+'/*/LICENSE')): print(os.path.basename(os.path.dirname(d)),'|',re.sub(r'\s+',' ',open(d,errors='replace').read())[:110])
