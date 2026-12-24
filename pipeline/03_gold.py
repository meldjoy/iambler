# SPDX-License-Identifier: AGPL-3.0-or-later
"""Collect human-scanned lines, for testing only (these sources carry no licence, so nothing is trained on them).
usage: 03_gold.py <data_dir> <lex_en.json> <out.jsonl>"""
import sys,glob,json,re
from xml.etree import ElementTree as ET
D,L,O=sys.argv[1:4]; out=open(O,'w'); seen=set(); n={}; lex=json.load(open(L))
key=lambda t:re.sub('[^a-z]','',t.lower())
def put(**k):
    q=key(k['text'])
    if k['lang']=='en' and q in seen: return
    seen.add(q); out.write(json.dumps(k,ensure_ascii=False)+'\n'); n[k['src']]=n.get(k['src'],0)+1
NS='{http://www.tei-c.org/ns/1.0}'
def txt(e):
    s=e.text or ''
    if e.tag==NS+'l' and not s.strip(): s=''
    for c in e:
        if c.tag!=NS+'note': s+=txt(c)
        t=c.tail or ''
        s+=t if t.strip() or c.tag not in (NS+'seg',NS+'sb') else ''
    return s
for f in sorted(glob.glob(D+'/waynegraham_for_better_for_verse/poems/*.xml')):
    s=re.sub(r'<!DOCTYPE[^>]*>','',open(f,encoding='utf8',errors='replace').read()).strip().replace('&nbsp;',' ')
    try:t=ET.fromstring(s)
    except ET.ParseError as e: print('skip',f.split('/')[-1],e); continue
    for l in t.iter(NS+'l'):
        g=(l.get('real') or l.get('met') or '').split('|')[0]; g=re.sub('[^+-]','',g); m=re.sub('[^+-]','',(l.get('met')or'').split('|')[0]); x=re.sub(r'\s+',' ',txt(l)).strip()
        if len(g)>2 and x: put(src='4b4v',poem=f.split('/')[-1][:-4],lang='en',text=x,gold=g,met=m,measure='')
B=D+'/tnhaider_metrical-tagging-in-the-wild/data/'
for f in sorted(glob.glob(B+'English/SmallGold/eng_meter_3fold/*.3fold.txt')):
    src=f.split('/')[-1].split('.')[0]
    if src=='forbetter': continue
    for blk in open(f,encoding='utf8').read().split('\n\n'):
        r=[x.split('\t') for x in blk.strip().split('\n') if x.strip()]
        if not r or len(r[0])<9: continue
        sy=[x[1] for x in r]; W=[]; i=0
        while i<len(sy):
            for j in range(min(len(sy),i+5),i,-1):      # longest run of pieces that forms a real word
                c=''.join(sy[i:j]).lower()
                if j==i+1 or (c in lex and any(len(p)==j-i for p in lex[c].split(',')) and not (j==i+2 and all(s.lower() in lex for s in sy[i:j]) and r[i][5]=='0')): W.append(''.join(sy[i:j])); i=j; break
        put(src=src,lang='en',text=' '.join(W),gold=r[0][8],measure=r[0][7])
r=open(B+'German/SmallGold/antikoerperchen.lines.prosody.emotions.v4.tsv',encoding='utf8').read().split('\n'); h=r[0].split('\t')
for l in r[1:]:
    x=dict(zip(h,l.split('\t')))
    if x.get('meter') and re.fullmatch('[+-]+',x['meter']): put(src='antik_de',poem=x['poem_id'],lang='de',text=x['line_text'],gold=x['meter'],measure=x['s_measure'])
print(n)
