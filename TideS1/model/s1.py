import bpy,bmesh,sys,os,math,time,functools
from math import *
from mathutils import Vector, Matrix,Quaternion
from mathutils.geometry import delaunay_2d_cdt
from functools import lru_cache
base=os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0,base)
os.chdir(base)
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def arg(k,de=None):return argv[argv.index(k)+1] if k in argv else de
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.length_unit='METERS'
out=os.path.abspath(arg('dir','../output'))
os.makedirs(out,exist_ok=True)
def group(name):
    global coll
    coll=bpy.data.collections.new(name)
    scene.collection.children.link(coll)
def new(name,data):
    o=bpy.data.objects.new(name,data);coll.objects.link(o);return o
def mat(name,color,metal=0,rough=.34,coat=0,emit=0,ior=1.48):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    m.diffuse_color=(*color,1);m.metallic=metal;m.roughness=rough
    for k,v in [('Base Color',(*color,1)),('Metallic',metal),('Roughness',rough),('Coat Weight',coat),('Coat Roughness',.095),('IOR',ior)]:p.inputs[k].default_value=v
    if emit:p.inputs['Emission Color'].default_value=(*color,1);p.inputs['Emission Strength'].default_value=emit
    return m
paint=mat('S1 | Tidal turquoise',(.008,.375,.378),.68,.23,.53)
dark=mat('Aero | Graphite satin',(.018,.024,.030),.45,.32,.13)
carbon=mat('Aero | Carbon black',(.009,.012,.016),.35,.265,.31)
black=mat('Ceramic | Ink',(.004,.0055,.008),.28,.145,.48)
trim=mat('Trim | Shadow chrome',(.065,.084,.095),.86,.22,.17)
alloy=mat('Trim | Palladium',(.58,.635,.67),.9,.175,.17)
silver=mat('Optics | Dichroic mirror',(.29,.34,.39),.84,.13,.28)
rubber=mat('Seals | Rubber',(.004,.006,.008),.05,.55)
void=mat('Duct | Interior',(.0018,.0023,.003),.0,.84,ior=1.18)
innerdark=mat('Duct | Absorber',(.009,.013,.018),.07,.46,ior=1.21)
skirting=mat('Aero | Sill graphite',(.012,.017,.022),.29,.36,ior=1.36)
glass=mat('Glass | Deep polar tint',(.007,.014,.022),.48,.118,.46,ior=1.49)
opt=mat('Optics | Sapphire',(.016,.031,.047),.65,.105,.32)
led=mat('Optics | Ice white',(.72,.925,1),.22,.16,.35,4.5)
lowled=mat('Optics | Matrix',(.49,.72,.83),.49,.18,.32,1.2)
redlamp=mat('Optics | Signal',(.95,.009,.004),.19,.18,.36,3.3)
ruby=mat('Optics | Ruby',(.39,.003,.006),.48,.17,.5,.19)
amber=mat('Optics | Amber',(.9,.125,.006),.3,.17,.38,.72)
def clamp(x):return max(0,min(1,x))
def sm(x):
    x=clamp(x);return x*x*(3-2*x)
def mix(a,b,t):return a+(b-a)*t
def ns(a,b,n):return [a+(b-a)*i/n for i in range(n+1)]
def ease(a,b,n):return [mix(a,b,.5-.5*cos(i*pi/n)) for i in range(n+1)]
def herm(a,b,ma,mb,t):
    return a+(b-a)*(t*t*(3-2*t))+t*(1-t)*((1-t)*ma-t*mb)
def curve(P,x):
    if x<=P[0][0]: return P[0][1]
    if x>=P[-1][0]:return P[-1][1]
    for i in range(len(P)-1):
        x1,y1,*m=P[i];x2,y2,*n=P[i+1]
        if x<=x2:
            a=P[max(i-1,0)];b=P[min(i+2,len(P)-1)]
            return herm(y1,y2,(x2-x1)*(m[0] if m else (y2-a[1])/(x2-a[0])),(x2-x1)*(n[0] if n else (b[1]-y1)/(b[0]-x1)),(x-x1)/(x2-x1))
def spline(points,n=6,cyc=False):
    pts=[Vector(x) for x in points]; result=[];l=len(pts)
    for i in range(l if cyc else l-1):
        a,b=pts[i],pts[(i+1)%l];p=pts[(i-1)%l] if cyc or i else 2*a-b
        q=pts[(i+2)%l] if cyc or i<l-2 else 2*b-a
        vl=(b-a).length
        ma=(b-p)*(vl/(vl+(p-a).length+1e-9))
        mb=(q-a)*(vl/(vl+(b-q).length+1e-9))
        result.extend([herm(a,b,ma,mb,j/n) for j in range(n)])
    if not cyc:result.append(pts[-1])
    return result
def polyround(P,r=.02,n=5,step=.018):
    A=[Vector(p) for p in P];out=[]; rr=[]
    for i,p in enumerate(A):
        d=r[i] if type(r)==list else r
        a=A[i-1]-p;b=A[(i+1)%len(A)]-p
        rr.append((p+a.normalized()*min(d,a.length*.49),p,p+b.normalized()*min(d,b.length*.49)))
    for i,(a,p,b) in enumerate(rr):
        c=rr[i-1][2]
        out.extend(c.lerp(a,t) for t in ns(0,1,max(1,ceil((c-a).length/step)))[:-1])
        out.extend(a.lerp(p,t).lerp(p.lerp(b,t),t) for t in ns(0,1,n)[:-1])
    return out
def mesh(name,verts,faces,m,rev=False,smooth=True,solid=0,bevel=0):
    d=bpy.data.meshes.new(name)
    d.from_pydata(verts,[],[f[::-1] for f in faces] if rev else faces)
    d.materials.append(m);d.update()
    if smooth:d.polygons.foreach_set('use_smooth',[True]*len(d.polygons))
    o=new(name,d)
    if solid:
        mod=o.modifiers.new('Skin thickness','SOLIDIFY');mod.thickness=solid;mod.offset=-1
    if bevel:
        mod=o.modifiers.new('Rolled edge','BEVEL');mod.width=bevel;mod.segments=3;mod.harden_normals=True
        o.modifiers.new('Surface weighting','WEIGHTED_NORMAL')
    return o
def grid(name,rows,m,rev=False,loop=False,**kw):
    L=len(rows[0]);f=[]
    for i in range(len(rows)-1):
        for j in range(L if loop else L-1):
            a=i*L+j;b=i*L+(j+1)%L
            f.append((a,a+L,b+L,b))
    return mesh(name,[x for r in rows for x in r],f,m,rev,**kw)
def tube(name,pts,r,m,loop=False,sides=7):
    points=[Vector(p) for p in pts];rows=[];pr=None
    axis=Vector((0,0,1));l=len(points)
    for i,p in enumerate(points):
        t=(points[(i+1)%l if loop else min(i+1,l-1)]-points[(i-1)%l if loop else max(i-1,0)]).normalized()
        if pr is None:pr=axis if abs(t.z)<.94 else Vector((0,1,0))
        n=t.cross(pr).normalized();pr=n.cross(t).normalized()
        radius=r[i] if type(r)==list else r
        rows.append([p+radius*(pr*cos(j*2*pi/sides)+n*sin(j*2*pi/sides)) for j in range(sides)])
    if loop:rows.append(rows[0])
    return grid(name,rows,m,True,True)
def line(name,pts,r,m,loop=False,n=6,sides=8):
    return tube(name,spline(pts,n,loop),r,m,loop,sides)
def ball(name,loc,xyz,m,seg=32,N=14):
    bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=N,radius=1)
    d=bpy.data.meshes.new(name);bm.to_mesh(d);bm.free()
    d.transform(Matrix.Diagonal(Vector((*xyz,1))))
    d.materials.append(m);d.polygons.foreach_set('use_smooth',[True]*len(d.polygons))
    o=new(name,d);o.location=loc;return o
def box(name,loc,xyz,m,bev=.0):
    a,b,c=[x/2 for x in xyz]
    vs=[(i*a,j*b,k*c) for k in [-1,1] for j in [-1,1] for i in [-1,1]]
    fs=[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(6,4,0,2),(1,3,7,5)]
    o=mesh(name,vs,fs,m,bevel=bev,smooth=bool(bev));o.location=loc;return o
def offset(vec,x=0,y=0,z=0):return Vector(vec)+Vector((x,y,z))
front=-2.235;back=2.235
axles=[(-1.34,.341,.371),(1.34,.353,.385)]
M=1.05
@lru_cache(None)
def width(x):
    return curve([(front,.925,.25),(-2.04,.962,.13),(-1.75,.977),(-1.36,.985,0),(-1.06,.979),(-.62,.95),(-.14,.942,0),(.35,.96),(.92,.997),(1.38,1.011,0),(1.81,1.001),(2.08,.976),(back,.94,-.31)],x)
@lru_cache(None)
def deck(x):
    return curve([(front,.501,1.52),(-2.18,.549,.54),(-2.02,.599,.225),(-1.69,.654),(-1.3,.694),(-.85,.749),(-.32,.758),(.44,.767),(1.13,.78),(1.63,.801),(1.99,.823),(2.16,.858,.15),(2.216,.858,-.2),(back,.829,-2.4)],x)
@lru_cache(None)
def fender(x):
    return curve([(front,.561,1.1),(-2.18,.609,.68),(-1.99,.702,.41),(-1.7,.8),(-1.35,.851,0),(-1.13,.836),(-.72,.789),(-.21,.772,0),(.28,.786),(.74,.843),(1.24,.895,0),(1.58,.882),(1.9,.849),(2.1,.84),(2.188,.851,0),(back,.796,-2.2)],x)
def bottom(x):
    return .151-.022*sm((-x-1.82)/.35)+.038*sm((x-1.76)/.42)
def yf(r):
    if r<=.95:return r
    return 1-5*(M-r)**2
def rf(y):return y if y<=.95 else M-sqrt(max(0,(1-y)*.2))
def xx(x,p):
    if -1.79<x<1.78:return x
    k=p*p
    A=.103*k+.156*(1-sqrt(max(0,1-k)))
    return x+A*clamp((-x-1.79)/.445)**1.45-.82*A*clamp((x-1.78)/.455)**1.6
def topz(x,r):
    h=deck(x);f=fender(x);v=f-h
    nose=sm((-x-.78)/.58)
    b=sm((x-.2)/.81)
    return curve([(0,h,0),(.26,h-.004),(.46,h+.033*v-.010),(.54,h+.14*v-.010),(.605,h+.383*v+.004*nose),(.69,h+.69*v+.003*nose),(.785,h+.933*v),(.848,f,0),(.917,f-.008),(.968,f-.023),(1.012,f-.049), (1.037,f-.078),(M,f-.107,-3.1)],r)
def top(x,r,s=1,d=0):
    p=yf(r)
    return Vector((xx(x,p),s*(width(x)*p+sm((r-.94)/.11)*d),topz(x,r)+d*(1-sm((r-.975)/.075))))
def shoulder(x):return fender(x)-.107
def low(x):return bottom(x)
def flank(x,z):
    h=shoulder(x)
    t=clamp((h-z)/(h-low(x)))
    body=sm((x+1.04)/.42)*sm((1.19-x)/.49)
    V=curve([(0,0,0),(.1,.002),(.36,.013),(.63,.032),(.77,.053),(.88,.056),(.947,.04),(1,.033)],t)
    W=curve([(0,0,0),(.23,.008),(.65,.019),(.895,.032),(1,.06)],t)
    cut=sm((x+.84)/1.59)*sm((.996-x)/.26)
    line=.273+.336*sm((x+.5)/1.43)
    scoop=exp(-((z-line+.053)/.14)**2)*.069*cut
    return width(x)-mix(W,V,body)-scoop
def side(x,z,s,d=0):return Vector((xx(x,1),s*(flank(x,z)+d),z))
def fraction(x,t,s,d=0):return side(x,mix(shoulder(x),low(x),t),s,d)
def arch(x,z,r):
    q=[(x-r-.022,low(x-r-.022)),(x-r-.017,.207),(x-r-.006,.268)]
    q+=[(x-r*cos(a),z+r*sin(a)) for a in ns(0,pi,60)]
    q+=[(x+r+.006,.268),(x+r+.017,.207),(x+r+.022,low(x+r+.022))]
    return q
arcs=[arch(*a) for a in axles]
xs=[(u,low(u)) for u in ns(front,arcs[0][0][0],26)[:-1]]+arcs[0]+[(u,low(u)) for u in ns(arcs[0][-1][0],arcs[1][0][0],80)[1:-1]]+arcs[1]+[(u,low(u)) for u in ns(arcs[1][-1][0],back,26)[1:]]
rs=ns(0,.90,38)+ns(.9,M,13)[1:]
vs=ns(0,1,22)
group('01   /   Sculpted body')
def body():
    shell=[]
    for x,z in xs:
        p=[top(x,r,1) for r in rs]+[side(x,mix(shoulder(x),z,t),1) for t in vs[1:]]
        shell.append([Vector((k.x,-k.y,k.z)) for k in p[:0:-1]]+p)
    grid('Monocoque   /   Haunches & deck',shell,paint)
    for s in [-1,1]:
        for arc,(a,z0,r) in zip(arcs,axles):
            lip=[];well=[]
            for x,z in arc:
                v=Vector((x-a,0,max(z-z0,0))).normalized()
                p=side(x,z,s)
                outside=side(x+v.x*.018,z+v.z*.018,s,-.0005)
                inner=p-v*.005
                lip.append([outside,side(x+v.x*.011,z+v.z*.011,s,.0015),p+Vector((0,s*.003,0)),inner+Vector((0,-s*.002,0)),inner+Vector((0,-s*.014,0))])
                well.append([lip[-1][-1],(x,s*.62,z),(x,s*.615,low(x))])
            grid('Wheel arch   /   Painted return',lip,paint,s<0)
            grid('Wheelhouse lining',well,void,s<0)
        for start,end in [(front,arcs[0][0][0]),(arcs[0][-1][0],arcs[1][0][0]),(arcs[1][-1][0],back)]:
            grid('Sill   /   Underside',[[side(x,low(x),s),(xx(x,1),s*.61,low(x)-.009)] for x in ns(start,end,42)],innerdark,s<0)
    box('Flat floor',(.015,0,.15),(3.93,1.27,.072),void,.032)
body()
def run(stage):
    path=os.path.join(base,stage+'.py')
    if os.path.exists(path):
        with open(path,encoding='utf-8') as f:exec(compile(f.read(),path,'exec'),globals())
for part in ['roof','ends','side','optics','finish']:run(part)
# Centre the origin of every trim and panel part, for further modelling.
for obj in scene.objects:
    if obj.type!='MESH' or obj.location.length>.000001:continue
    pivot=sum((Vector(q) for q in obj.bound_box),Vector())/8
    obj.data.transform(Matrix.Translation(-pivot))
    obj.location=pivot
    obj.data.update()
if 'nowheels' not in argv:
    import wheels
    wheels.build_wheels()
print('Total',len(scene.objects),'objects /',sum(len(o.data.loop_triangles) for o in scene.objects if o.type=='MESH'),'triangles',flush=True)
if 'glb' in argv:
    print('GLB...', flush=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out,'S1.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_skins=False,export_morph=False,export_texcoords=False,export_vertex_color='NONE')
run('studio')
