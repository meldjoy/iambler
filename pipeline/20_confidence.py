# SPDX-License-Identifier: AGPL-3.0-or-later
import json,zlib,torch,sys
O='out'; src=open('pipeline/19_project.py').read(); sys.argv=['x',O]; exec(src[:src.index('rep={}')])
lex=json.load(open(O+'/lex/en.json')); te=[w for w in lex if 2<=len(w)<=24 and zlib.crc32(('en'+w[:5]).encode())%20==0]; P=wm(te,'en'); one=lambda a:a.replace('2','0')
for t in(0,.6,.8,.9,.95):
    k=[w for w in te if P[w][1]>=t]; print(t,'kept',round(len(k)/len(te),3),'agree with CMU',round(sum(any(one(P[w][0])==one(z) for z in lex[w].split(',')) for w in k)/len(k),4))
print('all held-out CMU words',len(te))
