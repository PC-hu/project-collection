"""Four independent, full-scale forged wheel assemblies for Blender 4.3+."""
import bpy, math
from math import pi, sin,cos,sqrt,radians,atan2
from mathutils import Vector

def build_wheels():
    master = bpy.data.collections.new("Wheels  |  forged Y-spokes")
    bpy.context.scene.collection.children.link(master)
    def material(name, color, metallic, rough):
        m=bpy.data.materials.new("Wheel  /  "+name)
        m.use_nodes=True
        p=m.node_tree.nodes.get("Principled BSDF")
        if type(color) in (float,int): color=(color*.94,color*.975,color)
        p.inputs["Base Color"].default_value=(*color,1)
        p.inputs["Metallic"].default_value=metallic
        p.inputs["Roughness"].default_value=rough
        m.diffuse_color=(*color,1)
        m.metallic=metallic
        m.roughness=rough
        return m
    rubber=material('Rubber · sidewall',.016,0,.58)
    tread=material('Rubber · tread',.012,0,.68)
    rubbermark=material('Rubber · relief',.025,0,.49)
    rubberdark=material('Rubber · sipe',.003,0,.78)
    silver=material('Diamond cut',(.68,.685,.68),.89,.205)
    titanium=material('Satin titanium',(.38,.385,.39),.85,.285)
    smoked=material('Burnished graphite',.113,.78,.29)
    dark=material('Gunmetal',.045,.71,.33)
    alloy=material('Bell · anodized',.025,.63,.31)
    pit=material('Recesses',.003,.12,.7)
    carbon=material('Carbon ceramic',(.154,.151,.143),.52,.46)
    burn=material('Carbon ceramic · wear',(.135,.133,.126),.51,.48)
    red=material('Vermilion enamel',(.92,.054,.006),.27,.265)
    p=red.node_tree.nodes.get("Principled BSDF")
    p.inputs['Coat Weight'].default_value=.36
    deepred=material('Vermilion shadow',(.35,.018,.001),.27,.27)
    white=material('Porcelain',.86,.17,.34)
    ice=material('Enamel · turquoise',(.009,.57,.51),.33,.24)
    def xy(radius, angle):
        return radius*cos(angle),radius*sin(angle)
    def spin(x,y,a):
        return x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)

    # Local workshop coordinates are millimetres.  Depth is measured from
    # the face of the tyre towards the suspension.
    class Part:
        def __init__(self):
            self.v=[]; self.f=[]; self.m=[]; self.fs=[]
        def vert(self,x,y,d):
            n=len(self.v)
            self.v.append((x*.001,(d-H)*.001,y*.001))
            return n
        def ring(self,rad,dep,n=96,center=(0,0),phase=0):
            return [self.vert(center[0]+rad*cos(phase+2*pi*i/n),center[1]+rad*sin(phase+2*pi*i/n),dep) for i in range(n)]
        def face(self,q,m):
            self.f.append(tuple(q))
            if m not in self.m:self.m.append(m)
            self.fs.append(self.m.index(m))
        def bridge(self,a,b,m,reverse=False):
            for j in range(len(a)):
                q=(a[j-1],a[j],b[j],b[j-1])
                self.face(q[::-1] if reverse else q,m)
        def lathe(self,profile,n=96,center=(0,0),phase=0,close=True,caps=False):
            # profiles travel clockwise, starting on the inboard bead:
            # from small to large radii on the outward-facing surface.
            rings=[self.ring(r,z,n,center,phase) for r,z,m in profile]
            for i in range(len(rings) if close else len(rings)-1):
                self.bridge(rings[(i+1)%len(rings)],rings[i],profile[i][2])
            if caps:
                self.face(rings[0],profile[0][2]);self.face(rings[-1][::-1],profile[-1][2])
        def finish(self,name,sharp=43,smooth=True):
            mesh=bpy.data.meshes.new(name+" · "+axle)
            mesh.from_pydata(self.v,[],self.f)
            for m in self.m:mesh.materials.append(m)
            mesh.polygons.foreach_set("material_index",self.fs)
            if smooth:
                mesh.polygons.foreach_set('use_smooth',[True]*len(self.f))
                mesh.set_sharp_from_angle(angle=radians(sharp))
            mesh.update()
            attach(mesh,name)
    def attach(mesh,name):
        ob=bpy.data.objects.new(code+"  |  "+name,mesh)
        col.objects.link(ob)
        ob.parent=root
        if side==1:ob.rotation_euler.z=pi
        if side==-1:template.append((mesh,name))
    for rear in [False,True]:
        axle='Rear' if rear else 'Front'
        template=[]
        H=152.5 if rear else 132.5
        R=276 if rear else 264
        T=R+77
        for side in [-1,1]:
            code=('R' if rear else 'F')+('L' if side==-1 else 'R')
            col=bpy.data.collections.new("Wheel  /  "+code)
            master.children.link(col)
            root=bpy.data.objects.new("Wheel • "+code,None)
            col.objects.link(root)
            root.empty_display_type='PLAIN_AXES'
            root.empty_display_size=.09
            root.location=(1.34 if rear else -1.34,side*(.836 if rear else .831),T*.001)
            if side==1:
                for mesh,name in template: attach(mesh,name)
            else:
                tyre=Part()
                profile=[(R-7,19,rubber),(R-5,12,rubber),(R+2,6,rubber),
                  (R+4,5.2,rubbermark),(R+5,4.25,rubber),(R+7,4.2,rubber),
                  (R+10,3.5,rubber),(R+18,1.1,rubber),(R+25,0,rubber),
                  (R+34,.0,rubber),(R+43,1,rubber),(R+47,2.1,rubber),
                  (R+49,1.9,rubbermark),(R+50,2.7,rubber),
                  (R+55,4.2,rubber),(R+62,8.2,rubber),(R+67,12.5,tread),
                  (R+71,18,tread),(R+74,26,tread),(R+75.6,37,tread)]
                for loc in [.42,.81,1.19,1.58]:
                    d=H*loc
                    r=T-(1-loc)**2*2.3
                    profile.extend([(r,d-5.7,tread),(r-.75,d-4.5,rubberdark),
                        (r-7,d-3.2,rubberdark),(r-7,d+3.2,rubberdark),
                        (r-.75,d+4.5,tread),(r,d+5.7,tread)])
                    if loc==.81:profile.append((T,H,tread))
                profile.extend([(r,2*H-d,m) for r,d,m in profile[:20][::-1] if r not in (R+4,R+49)])
                tyre.lathe(profile,112)
                tyre.finish("Performance radial",51)

                relief=Part()
                # Shoulder slots follow the contour of the tyre, wrapping
                # onto the crowned tread blocks.
                for k in range(56):
                    a=2*pi*k/56
                    for flip in [False,True]:
                        aa=a+(.035 if flip else 0)
                        prev=None
                        for s,d,r in [(0,8.2,62),(1,12.5,67),(3,18,71),(6,26,74),(12,37,75.6),(22,.42*H-5.7,76.23)]:
                            w=1.75 if s else .55
                            pair=[relief.vert(*xy(R+r+.43,aa+(s+dw)/T),2*H-d if flip else d) for dw in (-w,w)]
                            if prev:
                                q=(pair[0],pair[1],prev[1],prev[0])
                                relief.face(q if flip else q[::-1],rubberdark)
                            prev=pair
                        prev=None
                        for s,d in [(0,.42*H+6),(14,.62*H),(18,.72*H)]:
                            w=1.3 if s!=18 else .2
                            pair=[relief.vert(*xy(T+.25,aa+(31+s+dw)/T),2*H-d if flip else d) for dw in (-w,w)]
                            if prev:
                                q=(pair[0],pair[1],prev[1],prev[0])
                                relief.face(q if flip else q[::-1],rubberdark)
                            prev=pair
                # Small raised, moulded shoulder marks and italic tyre script.
                glyph={
                    'V': [[(0,1),(.23,1),(.49,.22),(.75,1),(1,1),(.63,0),(.34,0)]],
                    'E': [[(0,0),(0,1),(1,1),(1,.81),(.23,.81),(.23,.6),(.88,.6),(.88,.41),(.23,.41),(.23,.19),(1,.19),(1,0)]],
                    'L': [[(0,0),(0,1),(.23,1),(.23,.21),(1,.21),(1,0)]],
                    'O': [[(0,.15),(0,.85),(.15,1),(.84,1),(1,.85),(1,.5),(.78,.5),(.78,.75),(.73,.81),(.26,.81),(.22,.75),(.22,.25),(.26,.19),(.73,.19),(.78,.25),(.78,.5),(1,.5),(1,.15),(.84,0),(.15,0)]],
                    'C': [[(0,.15),(0,.85),(.15,1),(.84,1),(1,.85),(1,.64),(.78,.64),(.78,.75),(.73,.81),(.26,.81),(.22,.75),(.22,.25),(.26,.19),(.73,.19),(.78,.25),(.78,.37),(1,.37),(1,.15),(.84,0),(.15,0)]],
                    'I': [[(0,0),(0,1),(.23,1),(.23,0)]],
                    'T': [[(.39,0),(.39,.8),(0,.8),(0,1),(1,1),(1,.8),(.61,.8),(.61,0)]],
                    'A': [[(0,0),(.35,1),(.65,1),(1,0),(.77,0),(.5,.77),(.23,0)],[(.26,.22),(.26,.39),(.72,.39),(.72,.22)]]}
                for a in (1.32,1.32+pi):
                    for i,char in enumerate("VELOCE"):
                        for glyph_part in glyph[char]:
                            pts=[relief.vert(*xy(R+21+16*y,a-((i-3)*24+20*x+5*y)/T),-.58) for x,y in glyph_part]
                            relief.face(pts[::-1],rubbermark)
                    for offset in (-1,1):
                        for j in range(6):
                            pts=[relief.vert(*xy(R+24+y*10,a+offset*(.253+j*.022)+(x+4*y)/T),-.54) for x,y in [(0,0),(3,0),(3,1),(0,1)]]
                            relief.face(pts,rubbermark)
                    for i in range(35):
                        pts=[relief.vert(*xy(R+42+y*3.1,a+.51+i*.06+(x+3*y)/T),.55) for x,y in [(0,0),(5,0),(5,1),(0,1)]]
                        relief.face(pts,rubbermark)
                relief.finish("Crown slots & sidewall relief",smooth=False)

                barrel=Part()
                barrel.lathe([(R-18,2*H-12,dark),(R-20,2*H-17,dark),
                    (R-20,82,dark),(R-23,75,dark),(R-23,52,dark),
                    (R-18,44,dark),(R-16,31,smoked),(R-14,17,smoked),
                    (R-10,12,smoked),(R-9,9.8,smoked),(R-7,9.2,dark),
                    (R-5,9.2,silver),(R-4.5,7.6,silver),(R-3.5,7.3,silver),
                    (R-1.5,7.3,titanium),(R,8.7,smoked),(R,18,dark),
                    (R-11,28,dark),(R-11,2*H-27,dark),(R,2*H-20,dark),
                    (R,2*H-14,dark),(R-2,2*H-12,dark)],112)
                barrel.finish("Stepped barrel & polished flange",39)

                blades=Part()
                # Main spoke stations (forward, outside, fork forward, inside),
                # blending from a deep bowl into two splayed forged rails.
                stations=[(34,20,34,0),(43,23,43,0),(55,23,55,0),(73,22,73,0),
                    (88,22,88,0),(100,23.5,98,0),(108,25,100,4),
                    (120,28.2,113,9),(143,35,140,17.3),(178,46,177,28.2),
                    (207,57.3,206,39.5),(224,65.3,223,45.8),
                    (233,71,232,48),(241,79,244,50),(246,83,253,50)]
                phase=radians(22 if rear else 9)
                def face_depth(r):
                    t=min(1,max(0,(r-32)/(R-48)))
                    return 8+(25 if not rear else 30)*(1-t)**2.3+2.1*t**12
                for k in range(5):
                    angle=phase+2*pi*k/5
                    def pv(u,v,d):
                        if u>100:u+=(R-264)*(u-100)/146
                        r=sqrt(u*u+v*v)
                        return blades.vert(*spin(u,v,angle),face_depth(r)+d)
                    loops=[]
                    for inset,depth in [(2.3,0),(1.0,.36),(.25,1.28),(0,2.75),
                                        (-1,5),(-2.7,18),(.1,22)]:
                        centerline=[pv(stations[i][2]-(inset if i==5 else 0),0,depth) for i in range(6)]
                        branch={}
                        for sign in [1,-1]:
                            outer=[pv(x,sign*(y-inset),depth) for x,y,u,v in stations]
                            inner=centerline+[pv(u-(.53*inset if i==6 else .15*inset),sign*(v+(.72 if i==6 else 1)*inset),depth)
                                    for i,(x,y,u,v) in enumerate(stations) if i>=6]
                            if depth in [0,22]:
                                mid=[pv((x+u)*.5,sign*((y+v)*.5-.5*inset*(i<6)),depth-(.48 if depth==0 else 0)) for i,(x,y,u,v) in enumerate(stations)]
                                for a,b in [(inner,mid),(mid,outer)]:
                                    for i in range(1,len(stations)):
                                        q=(a[i-1],a[i],b[i],b[i-1])
                                        blades.face(q if (sign==1)==(depth==0) else q[::-1],titanium if depth==0 else dark)
                                branch[sign]=[outer,inner,mid]
                            else:branch[sign]=[outer,inner,None]
                        pos,neg=branch[1],branch[-1]
                        loop=neg[0]+neg[1][:4:-1]+pos[1][6:]+pos[0][::-1]+[centerline[0]]
                        loops.append(loop)
                    for i,m in enumerate([silver,silver,titanium,smoked,smoked,dark]):
                        blades.bridge(loops[i],loops[i+1],m,True)
                blades.finish("Y5 • forged split spokes",40)

                hub=Part()
                sd=4 if rear else 0
                hub.lathe([(25,26+sd,titanium),(26,24.2+sd,titanium),(29,24.2+sd,smoked),
                        (32,25.5+sd,smoked),(49,25.5+sd,titanium),(51,26+sd,titanium),
                        (54,30+sd,smoked),(54,43+sd,dark),(65,52,dark),
                        (68,69,dark),(44,69,dark),(35,45,dark),(25,38+sd,dark)],72)
                hub.lathe([(22,22+sd,alloy),(23,22+sd,silver),(24,22.6+sd,silver),(25.6,24+sd,dark),(25.6,35+sd,dark)],
                          48,close=False,caps=True)
                for k in range(5):
                    p=xy(40.5,phase+2*pi*(k+.5)/5)
                    hub.lathe([(8,25.24+sd,pit),(9,24.7+sd,alloy),(10.4,24.7+sd,smoked),
                        (11.3,26+sd,dark)],20,p,close=False,caps=True)
                    hub.lathe([(3,25+sd,pit),(3.25,22+sd,smoked),(5.3,22+sd,titanium),
                            (6.5,23+sd,smoked),(6.5,26+sd,dark)],6,p,k,False,True)
                for s in (-1,1):
                    pts=[hub.vert(s*x,y,21.6+sd) for x,y in [(.8,-11),(4,-11),(15,10),(8,10),(.8,-4)]]
                    hub.face(pts if s==1 else pts[::-1],silver if s==1 else ice)
                hub.finish("Hub & socket bolts",36)

                rotor=Part()
                ro=202 if rear else 210
                ri=ro-79
                rotor.lathe([(ri-5,84,carbon),(ri-5,69,carbon),(ri-3,67,burn),
                    (ri,67,carbon),(ri+4,67,carbon),(ri+5,67.2,carbon),
                    (ro-6,67.2,burn),(ro-5,67,carbon),(ro-2,67,burn),
                    (ro,69,burn),(ro,77,pit),(ro-12,78,pit),
                    (ro-12,86,pit),(ro,87,burn),(ro,94,burn),(ro-2,96,burn),
                    (ri-5,96,burn)],96)
                rotor.lathe([(61,63,alloy),(83,59,alloy),(90,59,smoked),
                    (94,63,alloy),(ri-11,63,alloy),(ri-8,62,smoked),
                    (ri-4,62,smoked),(ri-3,64,alloy),(ri-3,86,dark),
                    (56,90,dark)],72)
                for i in range(12):
                    p=xy(ri-19,2*pi*i/12)
                    rotor.lathe([(3.5,60,smoked),(5,60,titanium),(6.5,61,smoked),(6.5,65,dark)],10,p,close=False,caps=True)
                rotor.finish("Floating carbon ceramics",42)

                drill=Part()
                for k in range(24):
                    for j in range(4):
                        a=2*pi*k/24+j*.031
                        c=xy(ro-14-j*16,a)
                        drill.lathe([(3.2,66.93,pit),(4.0,66.88,dark),(4.55,67.18,dark)],8,c,close=False)
                        drill.face(drill.f and [len(drill.v)-24+j for j in range(8)],pit)
                drill.finish("Rotor perforations",42)
            # The brake bridge is fixed on the inside of each axle.
            brake=Part()
            angle=(pi if rear else 0)+(pi if side==1 else 0)
            span=23 if rear else 28
            def clamp(r1,r2,a1,a2,levels,n=10):
                prev=None
                for layer,(d,margin,mat) in enumerate(levels):
                    ra,rb=r1+margin,r2-margin
                    aa,bb=radians(a1)+margin/ra,radians(a2)-margin/ra
                    curve=[brake.vert(*xy(ra,angle+aa+(bb-aa)*i/n),d) for i in range(n+1)]
                    run=[brake.vert(*xy(rb,angle+aa+(bb-aa)*i/n),d) for i in range(n+1)]
                    if layer in (0,len(levels)-1):
                        for i in range(n):
                            q=(curve[i],run[i],run[i+1],curve[i+1])
                            brake.face(q if layer==0 else q[::-1],mat)
                    outline=run+curve[::-1]
                    if prev:brake.bridge(prev,outline,mat,True)
                    prev=outline
            edge=220 if rear else 230
            clamp(edge-20,edge,-span+2,span-2,[(51,8,red),(56,3,red),(65,0,red),(99,0,deepred),(107,6,deepred)])
            clamp(edge-74,edge-3,-span,span,[(43,10,red),(44,7,red),(48,3,red),(56,0,red),(65,3,deepred)])
            for k in [-1,1]:
                a=k*(span-5)
                clamp(edge-62,edge-9,a-5,a+5,[(42,6,red),(45,2,red),(59,1,red)],4)
                for r in [edge-50,edge-24]:
                    brake.lathe([(2.4,41,pit),(3,40.5,alloy),(4.2,41,smoked),(4.5,43,smoked)],10,xy(r,angle+radians(a)),0,False,True)
            clamp(edge-17,edge+1,-9,9,[(53,5,deepred),(60,1,deepred),(104,1,deepred)],4)
            for k in [-1,1]:
                a=k*5.4
                clamp(edge-15,edge+3,a-.7,a+.7,[(53,.6,smoked),(101,.2,smoked)],1)
            for k in range(3):
                a=angle+.053*(k-1)
                pts=[brake.vert(*xy(r,a+v*.001),42.5) for r,v in [(edge-49,-26),(edge-31,0),(edge-31,29),(edge-49,3)]]
                brake.face(pts,white)
            brake.finish("Monobloc caliper",40)
