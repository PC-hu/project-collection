# End cap patches in coordinates (signed transverse parameter, altitude).
def facing(a,p,z,d=0):
    x=front if a<0 else back
    r=abs(p);k=yf(r)
    h=topz(x,r)
    t=clamp((h-z)/(h-low(x)))
    wish=1-sm((r-.793)/.257)
    if a<0:
        poke=curve([(0,0,.286),(.066,.012,.043),(.16,.0125),(.31,.005),(.52,-.020),(.78,-.047),(.905,-.038),(1,-.012,.33)],t)
        poke+=.009*sin(pi*t)*(sm((k-.59)/.3))
    else:
        poke=curve([(0,0,.169),(.051,.004,-.028),(.13,-.010),(.27,-.041),(.49,-.062),(.61,-.029),(.738,-.018),(.882,-.063),(1,-.093)],t)
    X=xx(x,k)+a*(poke*wish+d)
    Y=copysign(k*flank(x,mix(shoulder(x),low(x),t)),p)
    return Vector((X,Y,z))
def cdt(P,holes=[],samples=[]):
    v=[];f=[]
    for loop in [P]+holes:
        f.append(list(range(len(v),len(v)+len(loop))))
        v.extend([Vector(k) for k in loop])
        if sum(v[face-1 if face>f[-1][0] else f[-1][-1]].cross(v[face]) for face in f[-1])<0:f[-1].reverse()
    v.extend([Vector(k) for k in samples])
    vv,ee,ff,_,_,orig=delaunay_2d_cdt(v,[],f,1,1e-6,True)
    out=[]
    for ids,F in zip(orig,ff):
        if ids==[0]:
            j,k,l=[vv[n] for n in F]
            out.append(F if (k-j).cross(l-j)>0 else F[::-1])
    use=sorted(set(i for face in out for i in face));indices={k:i for i,k in enumerate(use)}
    return [vv[i] for i in use],[[indices[k] for k in face] for face in out]
def endcap(a,holes):
    x=front if a<0 else back
    bottomZ=low(x)
    pp=[-r for r in rs[:0:-1]]+rs
    outline=[(p,bottomZ) for p in pp]+[(M,mix(bottomZ,shoulder(x),v)) for v in vs[1:-1]]+[(p,topz(x,abs(p))) for p in pp[::-1]]+[(-M,mix(shoulder(x),bottomZ,v)) for v in vs[1:-1]]
    uv,ff=cdt(outline,holes,[(p,z) for p in ns(-M+.010,M-.010,99) for z in ns(bottomZ+.012,topz(x,abs(p))-.009,26 if a<0 else 36)])
    mesh('Nose   /   Radiator surround' if a<0 else 'Aft   /   Transom',[facing(a,*u) for u in uv],ff,paint,a<0)
def inset(P,sx,sz,y0,z0):
    return [Vector((y0+sx*(v.x-y0),z0+sz*(v.y-z0))) for v in P]
def backing(a,P,d,m=void,name='Intake   /   baffle'):
    vs,ff=cdt(P,[],[(p,z) for p in ns(min(k.x for k in P),max(k.x for k in P),42) for z in ns(min(k.y for k in P),max(k.y for k in P),6)])
    mesh(name,[facing(a,*v,d) for v in vs],ff,m,a<0)
def outline_tube(a,P,dep,l,m,title):
    return tube(title,[facing(a,*v,dep) for v in P],l,m,True)
def duct(a,P,cx,cz,dx,dz,depth=.11):
    def section(w,h):return [facing(a,*v,h) for v in inset(P,1-w/dx,1-w/dz,cx,cz)]
    pos=sum(P[j-1].cross(P[j]) for j in range(len(P)))>0
    flip=pos==(a<0)
    grid('Duct   /   Turned edge',[section(i,z) for i,z in [(0,0),(.004,-.001),(.008,-.004),(.012,-.011),(.014,-.018)]],paint,flip,True)
    grid('Duct   /   Carbon liner',[section(i,z) for i,z in [(.014,-.018),(.017,-.021),(.018,-.027),(.019,-.044),(.025,-depth)]],innerdark,flip,True)
    P2=inset(P,1-.025/dx,1-.025/dz,cx,cz)
    backing(a,P2,-depth)
    return P2
def inarea(u,v,poly):
    hits=0
    for j,B in enumerate(poly):
        A=poly[j-1]
        if (A.y>v)!=(B.y>v) and u<(B.x-A.x)*(v-A.y)/(B.y-A.y)+A.x:hits+=1
    return hits%2
def lattice(a,P,depth,r=.016):
    v=[];f=[]
    for j in range(ceil(min(k.y for k in P)/(1.5*r)),floor(max(k.y for k in P)/(1.5*r))+1):
        for i in range(-48,49):
            u=(i+(j%2)*.5)*sqrt(3)*r; z=1.5*r*j
            if not inarea(u,z,P):continue
            pts=[(u+sin(k*pi/3)*r,z+cos(k*pi/3)*r) for k in range(6)]
            if not all(inarea(*x,P) for x in pts):continue
            for shrink,d in [(1.006,depth),(.865,depth+.0007),(.85,depth-.005)]:
                v.extend(facing(a,mix(u,x,shrink),mix(z,y,shrink),d) for x,y in pts)
            n=len(v)-18
            for k in range(6):
                i=n+k;l=n+(k+1)%6
                f.extend([(i,l,l+6,i+6),(i+6,l+6,l+12,i+12)])
    if v:mesh('Radiator   /   Hexagonal matrix',v,f,dark,a>0,False)
def both(P):return [(-p,z) for p,z in P[:0:-1]]+P
def ends():
    group('03   /   Nose & splitter')
    A=polyround(both([(0,.362),(.255,.365),(.417,.383)])+[(.513,.161),(0,.155),(-.513,.161)],[.051,.054,.04,.054,.051,.044,.046,.044])
    # Mirror contour around the centreline without reordering its top and base
    B=[polyround([(s*p,z) for p,z in [(.478,.392),(.904,.451),(.961,.421),(.939,.235),(.823,.156),(.575,.161)]],[.035,.041,.042,.045,.048,.023]) for s in [-1,1]]
    endcap(-1,[A]+B)
    F=duct(-1,A,0,.246,.49,.106,.127)
    lattice(-1,F,-.11,.0135)
    for s,P in zip([-1,1],B):
        G=duct(-1,P,s*.743,.293,.217,.145,.118)
        lattice(-1,G,-.104,.014)
        for i in range(2):
            rows=[]
            for u in ns(0,1,22):
                p=mix(.59-.03*i,.91+.005*i,u)
                z=.226+i*.064+.022*u
                rows.append([facing(-1,p*s,z+dz,d) for d,dz in [(-.115,.014),(-.043,.006),(-.024,0),(-.022,-.005),(-.025,-.009),(-.087,-.017),(-.115,-.013)]])
            grid('Outboard   /   Guide vane',rows,skirting,s<0,True)
        # Carbon splitter swoops up the corners
        rows=[]
        for p in ns(0,M,61):
            def L(d,z):return facing(-1,p*s,.129,d)+Vector((0,s*.026*sm((p-.7)/.35),z-.129))
            h=.020*sm((p-.52)/.29)+.018*sm((p-.86)/.18)
            x=.017*cos(p*6)-.032*sm((p-.71)/.3)
            rows.append([L(d,z) for d,z in [(-.24,.142),(-.028,.145+h),(.009,.14+h),(.075+x,.117+h),(.078+x,.111+h),(.073+x,.10+h),(-.018,.094+h*.6),(-.24,.102)]])
        grid('Splitter   /   Ground plane',rows,skirting,s>0,True)
        # close the outer splitter around the forward corners
        a=rows[-1]
        grid('Splitter   /   fairing',[[a[k] for k in [7,6,5,4,3,2]],[(p.x-.035,p.y*.935,p.z+.018) for p in [a[k] for k in [7,6,5,4,3,2]]]],skirting)
        tube('Splitter   /   Lip',[r[4] for r in rows],.0028,trim)
        for p in [.268,.373]:
            grid('Intake   /   Fin',[[facing(-1,s*(p+(z-.248)*.271),z,d) for d in [-.112,-.058]] for z in [.174,.355]],dark,solid=.007)
    group('04   /   Transom & diffuser')
    P=polyround(both([(0,.751),(.476,.747),(.895,.733)])+[(.973,.675),(.899,.534),(.435,.452),(-.435,.452),(-.899,.534),(-.973,.675)],[.052,.072,.072,.072,.052,.041,.05,.081,.081,.05,.041])
    endcap(1,[P])
    PP=duct(1,P,0,.612,.929,.146,.112)
    lattice(1,PP,-.098,.0137)
    # Lower bumper and diffuser
    for s in [-1,1]:
        rows=[]
        for p in ns(0,M,74):
            dh=curve([(0,.361),(.381,.358),(.461,.327),(.532,.321),(.703,.355),(.793,.338),(.905,.248),(M,.227)],p)
            def diff(z,d):
                k=facing(1,s*p,z,d)
                if z<low(back):k.x-=.073*(low(back)-z)/.096
                return k
            rows.append([diff(*v) for v in [(dh,-.02),(dh,.003),(dh-.008,.014),(dh-.021,.015),(.195,.03),(.184,.029),(.128+.028*sm((p-.25)/.726),.013),(.113+.038*sm((p-.25)/.726),-.057),(.118,-.39),(.223,-.39)]])
        grid('Diffuser  /  lower valance',rows,skirting,s<0,True)
        tube('Valance   /   radius',[r[3] for r in rows],.0033,trim)
        for y in [.115,.326,.462,.784]:
            coords=[(1.69,.15),(2.23,.252),(2.223,.129),(2.132,.085),(1.769,.105)]
            vv=[(x-(.1 if y>.6 else .02),s*y+d,z) for d in [-.008,.008] for x,z in coords]
            ff=[(i,(i+1)%5,(i+1)%5+5,i+5) for i in range(5)]+[tuple(range(4,-1,-1)),tuple(range(5,10))]
            mesh('Diffuser   /   Vertical strake',vv,ff,dark,bevel=.003)
        # Ceramic-lined titanium exhaust
        for j in [0,1]:
            y=s*(.556+.138*j)
            def tubeR(r,x):
                return [(x-.038*(j-.5)-s*.018*cos(t)+.011*sin(t),y+r*cos(t),.243+r*sin(t)) for t in ns(0,pi*2,40)[:-1]]
            grid('Exhaust   /   Polished titanium',[tubeR(*pair) for pair in [(.069,2.032),(.067,2.176),(.065,2.214),(.063,2.219),(.057,2.219),(.055,2.217),(.054,2.194)]],alloy,True,True)
            grid('Exhaust   /   Ceramic',[tubeR(.054,2.194),tubeR(.052,2.178),tubeR(.001,2.176)],void,True,True)
    # Lower closure
    for a,x in [(-1,front),(1,back)]:
        vals=[-r for r in rs[:0:-1]]+rs
        def pan(t,p):
            k=facing(a,p,low(x));k.x=mix(k.x,x-a*.43,t);k.z-=.014*t
            return k
        grid('Flat floor   /   Closure',[[pan(t,p) for p in vals] for t in [0,1]],void,a<0)
ends()
