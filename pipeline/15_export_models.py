# SPDX-License-Identifier: AGPL-3.0-or-later
"""Pack a trained model as int8 for the browser. usage: 15_export_models.py <in.pt> <out.bin>"""
import sys,json,struct,torch,numpy as np
c=torch.load(sys.argv[1],map_location='cpu'); sd=c.pop('sd'); T={};blob=b''
for k,v in sd.items():
    a=v.float().numpy(); a2=a.reshape(a.shape[0],-1) if a.ndim>1 else a.reshape(1,-1)
    s=np.maximum(np.abs(a2).max(1),1e-8)/127; q=np.clip(np.round(a2/s[:,None]),-127,127).astype(np.int8)
    T[k]=dict(shape=list(a.shape),at=len(blob),scale=[float('%.5g'%x) for x in s]); blob+=q.tobytes()
h=dict(D=128,layers=3,tensors=T); h.update({k:v for k,v in c.items()}); j=json.dumps(h,ensure_ascii=False,separators=(',',':')).encode()
open(sys.argv[2],'wb').write(struct.pack('<I',len(j))+j+blob); print(sys.argv[2],len(j)+len(blob))
