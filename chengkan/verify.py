"""Independent check for the binary PLY produced by export.cjs. Needs numpy."""
from pathlib import Path
import numpy as np,sys
with Path(sys.argv[1] if len(sys.argv)>1 else 'Baolun.ply').open('rb') as fp:
    for b in iter(fp.readline,b'end_header\n'):
        if not b:raise ValueError('not a binary PLY')
        if b.startswith(b'element vertex '):nv=int(b.split()[-1])
        if b.startswith(b'element face '):nf=int(b.split()[-1])
    vertices=np.fromfile(fp,dtype='<f4',count=nv*3).reshape((-1,3))
    faces=np.fromfile(fp,dtype=[('size','u1'),('v','<u4',3),('color','u1',3)],count=nf)
assert len(faces)==nf and (faces['size']==3).all() and np.isfinite(vertices).all()
assert faces['v'].max()<nv
# Exact matching of XYZ triplets and sorted face corners, including reversed windings.
xyz,lookup=np.unique(vertices,axis=0,return_inverse=True)
t=np.sort(lookup.ravel()[faces['v']],axis=1)
u=np.unique(t,axis=0)
p,q,r=[xyz[u[:,i]].astype('float64') for i in range(3)]
area=np.linalg.norm(np.cross(q-p,r-p),axis=1)/2
print('vertices',len(vertices),'different coordinates',len(xyz))
print('face records',len(faces),'exact coordinate duplicates',len(faces)-len(u))
print('zero area',int((area==0).sum()),'different positive-area triangles',int((area>0).sum()))
print('XYZ min',xyz.min(0),'max',xyz.max(0))
assert (area>0).sum()>1_000_000
