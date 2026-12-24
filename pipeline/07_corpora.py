# SPDX-License-Identifier: AGPL-3.0-or-later
"""One format for every collection. Poems containing a test line are marked heldout. usage: 07_corpora.py <data_dir> <gold.jsonl> <outdir>"""
import sys,json,re,glob,csv
from xml.etree import ElementTree as ET
D,GOLD,O=sys.argv[1:4]; WANT=(sys.argv[4] if len(sys.argv)>4 else 'en,de,es,cs').split(',')
key=lambda t:re.sub(r'[^\w]|_','',t.lower())
held={key(json.loads(l)['text']) for l in open(GOLD)}; held={k for k in held if len(k)>14}
def fix(t):
    t=re.sub(r"\s*[’'‘]\s+(d|s|t|ll|re|ve|st|m|n|er|ry|ring|rous)\b",r"'\1",t); t=re.sub(r"\s+([,.;:!?])",r"\1",t); return re.sub(r'\s+',' ',t).strip()
def yr(x):
    m=re.search(r'1[0-9]{3}|20\d\d',str(x or '')); return int(m.group()) if m else None
def save(lang,poems):
    seen=set(); n=l=0; A=set()
    with open(f'{O}/{lang}.jsonl','w') as f:
        for p in poems:
            shape=[len(s) for s in p['stanzas']]
            p['stanzas']=[[fix(x) for x in s if x and x.strip()] for s in p['stanzas']]; p['stanzas']=[s for s in p['stanzas'] if s]
            if 'met' in p and shape!=[len(s) for s in p['stanzas']]: p.pop('met'); p.pop('real',None)
            L=[x for s in p['stanzas'] for x in s]
            if not L: continue
            k=key(''.join(L[:3]))
            if k in seen: continue
            seen.add(k); p['lang']=lang; p['heldout']=any(key(x) in held for x in L); n+=1; l+=len(L); A.add(p.get('author')); f.write(json.dumps(p,ensure_ascii=False)+'\n')
    print(lang,'poems',n,'lines',l,'authors',len(A),flush=True)
def haider(f,lang,pre):
    d=json.load(open(f))
    for k,p in d.items():
        m=p['metadata']; a=m['author']; 
        if lang=='de' and isinstance(m.get('language'),list) and m['language'] and not str(m['language'][0]).startswith('de'): continue
        na=lambda x:None if x in(None,'N.A.','') else x
        t=m.get('title'); t=' '.join(map(str,t)) if isinstance(t,list) else t
        st=[[ (ln.get('text') or '') if isinstance(ln,dict) else str(ln) for ln in s.values()] for s in p['poem'].values()]
        yield dict(id=pre+k,author=a.get('name'),birth=yr(a.get('birth')),death=yr(a.get('death')),title=na(t),year=yr(m.get('pub_year')),book=na(m.get('booktitle')),stanzas=st)
if 'en' in WANT: save('en',haider(D+'/gut/eng_gutenberg_measures_all.json','en','gut.'))
def de():
    for f in sorted(glob.glob(D+'/dlk/*.json')): yield from haider(f,'de','dlk.')
if 'de' in WANT: save('de',de())
def disco():
    am={r['aid']:r for r in csv.DictReader(open(D+'/pruizf_disco/author_metadata.tsv',encoding='utf8'),delimiter='\t')}
    NS='{http://www.tei-c.org/ns/1.0}'
    fs=[f for c in('15th-17th','18th','19th','20th') for f in glob.glob(f'{D}/pruizf_disco/tei/{c}/**/*.xml',recursive=True)]
    for f in sorted(fs):
        try:t=ET.parse(f).getroot()
        except ET.ParseError: continue
        i=re.search(r'(\d{3}[a-z])',f.split('/')[-1]); a=am.get(i.group(1),{}) if i else {}
        whole=[g for g in t.iter(NS+'lg') if g.find(NS+'lg') is not None] or [t]
        for qi,poem in enumerate(whole):
         st=[];met=[]
         for g in poem.iter(NS+'lg'):
             ls=g.findall(NS+'l')
             if ls: st.append([re.sub(r'\s+',' ',''.join(l.itertext())).strip() for l in ls]); met.append([l.get('met') for l in ls])
         ti=poem.find('.//'+NS+'head')
         yield dict(id='disco.'+f.split('/')[-1][:-4]+(f'.{qi}' if len(whole)>1 else ''),author=a.get('author'),birth=yr(a.get('birth')),death=yr(a.get('death')),gender=a.get('gender') or None,country=a.get('country-birth') or None,continent=a.get('continent-birth') or None,birthplace=a.get('place-birth') or None,title=''.join(ti.itertext()).strip() if ti is not None else None,year=None,stanzas=st,met=met)
if 'es' in WANT: save('es',disco())
def czech():
    for f in sorted(glob.glob(D+'/versotym_corpusCzechVerse/ccv/*.json')):
        for p in json.load(open(f)):
            a=p['p_author'] or p['b_author'] or {}; B=p['biblio']
            yield dict(id=f"ccv.{p['book_id']}.{p['poem_id']}",author=a.get('identity') or a.get('name'),birth=yr(a.get('born')),death=yr(a.get('died')),title=B.get('p_title'),year=yr(B.get('year')),book=B.get('b_title'),stanzas=[[l['text'] for l in s] for s in p['body']],
              met=[[ (l['metre'][0]['pattern'] if l.get('metre') and l['metre'][0].get('pattern') else None) for l in s] for s in p['body']],real=[[l.get('stress') for l in s] for s in p['body']])
if 'cs' in WANT: save('cs',czech())
