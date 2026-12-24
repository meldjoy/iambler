# SPDX-License-Identifier: AGPL-3.0-or-later
"""Pack everything the web page needs as static files, so no server is required. usage: 24_build_site.py (from the project folder)"""
import json,re,random,os,glob,gzip
random.seed(4); S='site/'
for f in glob.glob('engine/*.mjs'):
    if f.endswith('models.mjs'): continue
    open(S+'engine/'+os.path.basename(f)[:-4]+'.js','w').write(re.sub(r"\.mjs'",".js'",open(f).read()))
# words: pattern + rhyme group in one compact table
lex=json.load(open('site-data/en_full.json')); rh=json.load(open('site-data/rhyme_en.json')); keys={}; rows=[]; emp=json.load(open('site-data/emphasis_en.json'))
for w in sorted(lex):
    k=rh.get(w); i=keys.setdefault(k,len(keys)) if k else ''
    n=emp.get(w,{}).get('verse_lines',0); r=0 if n<5 else 1 if n<20 else 2 if n<100 else 3
    rows.append(f"{w}|{lex[w]}|{i}|{r or ''}")
json.dump(dict(rhymes=list(keys),words=rows,odds=json.load(open('site-data/odds_en.json')),voice=json.load(open('out/voice_stats.json'))),open(S+'data/words.json','w'),ensure_ascii=False,separators=(',',':'))
# synonyms, English
sy=json.loads(gzip.open('site-data/synonyms/eng.json.gz').read()); out={}
for w,g in sy.items():
    if ' ' in w or not re.fullmatch(r"[a-z'-]+",w): continue
    q=[[t]+[x for x in ws if len(x)<24][:10] for t,ws in g][:6]; q=[x for x in q if len(x)>1]
    if q: out[w]=q
open(S+'data/synonyms.json','w').write(json.dumps(out,ensure_ascii=False,separators=(',',':')))
# poems
def clean(t):
    t=re.sub(r"\s+(['’])\s*(s|d|t|ll|re|ve|st|m|n|er)\b",r"\1\2",t,flags=re.I); t=re.sub(r"\s+([,.;:!?)\]])",r"\1",t); t=re.sub(r"([(\[])\s+",r"\1",t); t=re.sub(r"(\w)\s+-\s+(\w)",r"\1-\2",t); t=re.sub(r"\s*_\s*"," ",t); t=re.sub(r"([\"“])\s+(?=\w)",r"\1",t); return re.sub(r"\s+"," ",t).strip()
def title(t):
    t=clean(t or '').strip(' .[]'); 
    if t.isupper() or not t: t=re.sub(r"(?<!^)\b(Of|The|A|An|And|In|On|To|For|With|From|At|By|Or)\b",lambda m:m.group().lower(),t.lower().title()); t=re.sub(r"['’](S|T|D|Am|Ll|Re|Ve)\b",lambda m:"’"+m.group(1).lower(),t); t=re.sub(r"\b([IVXL]{2,})\b",lambda m:m.group().upper(),t,flags=re.I) if re.search(r'\b[ivxl]{2,}$',t.lower()) and len(t)<14 else t
    return t[:90]
V={}
for l in open('out/voice_en.jsonl'): v=json.loads(l); V[v['id']]=v['t']
W=json.load(open('out/voice_stats.json')); T=['lineLength','lineVariety','runOn','midPause','alliteration','innerRhyme','opening','stanzaSize','wordLength','traceShare','pentameter','tripleTime']
P={p['poet']:p for p in json.load(open('out/poets.json'))}; by={}
def good(L):
    if len(L.split())<2 or len(L)>150: return False
    return not re.search(r'[\[\]{}*=|<>]|\d{3}|^\W+$',L) and not (L.isupper() and len(L)>3)
idx={}
for l in open('out/index_en.jsonl'):
    r=json.loads(l); a=re.sub(r'\s*,\s*',', ',r['author'] or '').strip()
    if a not in P or P[a]['role']=='editor' or not re.search(r'\w{2}',a) or r['id'] not in V: continue
    by.setdefault(a,[]).append(r)
use={}
for a,R in by.items():
    if len(R)<3: continue
    random.shuffle(R); 
    for r in R[:70]: use[r['id']]=r
full={}
for l in open('out/corpus/en.jsonl'):
    p=json.loads(l)
    if p['id'] in use: full[p['id']]=[[clean(x) for x in s] for s in p['stanzas']]
poets=[];pi={};forms=[];fi={};recs=[];shards=[[] for _ in range(60)]; TO=sorted({t['topic'] for r in use.values() for t in r['topics']}); FA=['free','iambic','trochaic','anapestic','dactylic']
for id,r in use.items():
    st=full[id]; L=[x for s in st for x in s]; k=next((i for i in range(len(L)) if all(good(x) for x in L[i:i+3]) and len(L[i:i+3])>=2),None)
    if k is None or k>12: continue
    a=re.sub(r'\s*,\s*',', ',r['author']).strip(); q=P[a]
    if a not in pi:
        nm=re.sub(r'\s*\(.*?\)','',a); nm=' '.join(reversed(nm.split(', '))) if nm.count(',')==1 else nm; pi[a]=len(poets)
        poets.append([nm,q['born'] or 0,q['died'] or 0,q['nationality'] or '',q['note'] or '',1 if 'translated' in (q['role'] or '') else 0])
    z=[max(-3,min(3,(V[id][t]-W['stats'][t][0])/(W['stats'][t][1] or 1))) for t in T]; f=fi.setdefault(r['form']['name'],len(fi)); m=r['metre']; n=len(recs); sh=n%60
    recs.append([pi[a],title(r['title']) or 'Untitled',L[k:k+3],[round(x*20) for x in z],FA.index(m['family']),m['feet'],round(m['score']*1000),round(m['steadiness']*100),r['rhyme']['stanza'][:14],round(r['rhyme']['density']*100),f,[[TO.index(t['topic']),round(t['weight']*1000)] for t in r['topics']]])
    shards[sh].append([n,[s[:150] for s in st][:60]])
with open(S+'data/poets.json','w') as o:
    o.write('{"forms":%s,"topics":%s,"families":%s,"poets":[\n'%(json.dumps(list(fi)),json.dumps(TO),json.dumps(FA))+',\n'.join(json.dumps(x,ensure_ascii=False) for x in poets)+'\n]}')
with open(S+'data/index.json','w') as o: o.write('[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in recs)+'\n]')
for i,s in enumerate(shards): open(f'{S}data/poems/{i}.json','w').write('[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in s)+'\n]')
print('poems',len(recs),'poets',len(poets)); os.system('ls -la site/data; du -sh site/data/poems site')
