# SPDX-License-Identifier: AGPL-3.0-or-later
"""Measure duration, loudness and pitch of every vowel in aligned poetry readings.
usage: python3 -I 01_audio_features.py <smm_dir> <out.jsonl>"""
import sys,os,re,glob,json,subprocess
import numpy as np, parselmouth
from xml.etree import ElementTree as ET
from multiprocessing import Pool
root=sys.argv[1]; out=sys.argv[2]; SR=16000
VOW=re.compile(r'^[A-Z]{2}[012]$')
def load(p,ss,dur):
    r=subprocess.run(['ffmpeg','-v','error','-ss',str(ss),'-t',str(dur),'-i',p,'-ac','1','-ar',str(SR),'-f','s16le','-'],capture_output=True).stdout
    return np.frombuffer(r,np.int16).astype(np.float64)/32768
def work(a):
    xml,mp3=a; name=os.path.basename(xml)[:-4]; res=[]
    s=open(xml,encoding='utf8',errors='replace').read(); s=re.sub(r'<!DOCTYPE[^>]*>','',s); s=re.sub(r'\sxmlns(:\w+)?="[^"]*"','',s); s=re.sub(r'\sxsi:\w+="[^"]*"','',s)
    try: t=ET.fromstring(s)
    except ET.ParseError as e: return [dict(err=f'{name} {e}')]
    lines=[]
    for l in t.iter('l'):
        ph=[(p.text or '',float(p.get('beginning')),float(p.get('end'))) for p in l.iter('phone')]
        wd=[(float(w.get('beginning')),float(w.get('end'))) for w in l.iter('word')]
        if ph and wd: lines.append(((l.text or '').strip(),ph,wd))
    # 5 minute chunks keep memory low
    i=0
    while i<len(lines):
        j=i; t0=max(0,lines[i][1][0][1]-.5)
        while j<len(lines) and lines[j][1][-1][2]-t0<300: j+=1
        j=max(j,i+1); t1=lines[j-1][1][-1][2]+.5
        x=load(mp3,t0,t1-t0)
        if len(x)<SR: i=j; continue
        snd=parselmouth.Sound(x,SR)
        inten=snd.to_intensity(75,0.01); it=inten.xs()+t0; iv=inten.values[0]
        pit=snd.to_pitch(0.01,75,400); pt=pit.xs()+t0; pv=pit.selected_array['frequency']
        for tx,ph,wd in lines[i:j]:
            v=[]
            for p,b,e in ph:
                if not VOW.match(p): continue
                a0,a1=np.searchsorted(it,[b,e]); seg=iv[a0:max(a1,a0+1)]
                c0,c1=np.searchsorted(pt,[b,e]); f=pv[c0:c1]; f=f[f>0]
                k=next((n for n,(wb,we) in enumerate(wd) if wb-1e-3<=b and e<=we+1e-3),-1)
                v.append([p,round(e-b,4),round(float(seg.max()),2) if len(seg) else None,round(float(12*np.log2(f.max()/100)),2) if len(f) else None,k])
            res.append(dict(src=name,text=re.sub(r'\s+',' ',tx),nw=len(wd),v=v))
        i=j
    return res
jobs=[]
for x in sorted(glob.glob(root+'/xml/*.xml')):
    n=re.search(r'(\d+)\.xml$',x).group(1)
    m=f'{root}/audio/correctmilton/milton_paradiselost_{n}.mp3' if 'milton' in x else f'{root}/audio/correctshakespeare/shakespeare_sonnet_{n}.mp3'
    if os.path.exists(m): jobs.append((x,m))
    else: print('no audio',x)
with Pool(2) as p, open(out,'w') as f:
    for r in p.imap_unordered(work,jobs):
        for d in r: f.write(json.dumps(d)+'\n')
        f.flush()
print('done',len(jobs))
