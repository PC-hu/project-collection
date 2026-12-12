def decal(name,points,func,m,rev=False,step=.014,r=None):
    if r!=None:points=polyround(points,r,4,step)
    x,y=zip(*points)
    xx,yy=ns(min(x),max(x),max(2,ceil((max(x)-min(x))/step))),ns(min(y),max(y),max(2,ceil((max(y)-min(y))/step)))
    vv,ff=cdt(points,[],[(a,b) for a in xx[1:-1] for b in yy[1:-1]])
    return mesh(name,[func(*v) for v in vv],ff,m,rev)
def panel(name,path,r=.00275,material=rubber):
    return tube(name,path,r,material,False,6)
def doors(s):
    # Travel over the wing sweep before turning down the shoulder
    mount=[]
    for x1,x2 in [(-.815,-.836),(.444,.529)]:
        mount.append([top(mix(x1,x2,sm(t)),mix(rf(belt(x1)/width(x1)),M,t),s,.0004) for t in ns(0,1,30)])
    trimpath=[(-.836,shoulder(-.836)),(-.831,.581),(-.806,.452),(-.777,.321),(-.749,.267),(-.701,.242),(-.269,.238),(.027,.255),(.122,.279),(.21,.33),(.374,.496),(.505,.616),(.529,shoulder(.529))]
    panel('Door cut',[*mount[0]]+[side(x,z,s,.0007) for x,z in spline(trimpath,10)[1:-1]]+mount[1][::-1],.00255)
    # Handles
    o=ball('Handle   /   recess',side(.326,.663,s,.001),(.092,.0045,.016),black)
    o.rotation_euler[1]=-.039
    o.rotation_euler[2]=s*.036
    o=box('Handle   /   pull',side(.324,.664,s,.004),(.133,.011,.015),trim,.005)
    o.rotation_euler[1]=-.039
    o.rotation_euler[2]=s*.036
    # Side air channel and leading edge
    contour=[(.187,.287),(.357,.415),(.547,.562),(.727,.658),(.849,.682),(.853,.627),(.81,.474),(.755,.329),(.665,.298),(.387,.269)]
    poly=spline(contour,9,True)
    decal('Side channel   /   shadow',poly,lambda x,z:side(x,z,s,.0022),void,s>0,.015)
    tube('Intake   /   inner lip',[side(x,z,s,.0029) for x,z in poly],.0044,carbon,True)
    # Dark blade sitting over the recess
    sweep=[(.156,.266),(.31,.273),(.53,.288),(.654,.311),(.714,.345),(.766,.456),(.817,.595),(.866,.678)]
    sweep2=[(.14,.241),(.31,.235),(.539,.238),(.72,.263),(.777,.311),(.822,.433),(.86,.581),(.87,.685)]
    rows=[]
    for pt,(a,b) in enumerate(zip(spline(sweep,6),spline(sweep2,6))):
        k=sin(pi*pt/42)**.7
        def l(t,d):
            x,z=a.lerp(b,t)
            return side(x,z,s,d*k+.001)
        rows.append([l(t,d) for t,d in [(0,.006),(.04,.037),(.136,.049),(.45,.046),(.86,.021),(1,-.001)]])
    grid('Cove   /   flying blade',rows,carbon,s<0)
    tube('Cove   /   outer edge',[r[2] for r in rows],.0025,trim)
    rows=[]
    for i,t in enumerate(ns(0,1,45)):
        x=.19+.665*t
        z=curve([(.19,.287),(.357,.415),(.547,.562),(.727,.658),(.849,.682)],x)
        g=sin(t*pi)**.7
        rows.append([side(x,z+h*g,s,d*g+.001) for h,d in [(-.011,.012),(-.001,.024),(.007,.025),(.022,.015),(.051,-.003)]])
    grid('Cove   /   turning shoulder',rows,paint,s>0)
    for j in range(3):
        k= .36+.067*j
        path=[side(x,k+(x-.46)*.128,s,.0052) for x in ns(.36+.087*j,.751+.02*j,18)]
        tube('Cove   /   fin',path,.004,dark)
    # Lower sill with a rising winglet
    rows=[]
    for x in ns(-.948,.931,84):
        b=sm((x-.194)/.721);q=sm((-x-.32)/.64)
        h=.164+.064*b+.018*q
        L=.022+.044*b+.009*q
        rows.append([side(x,z,s,d) for z,d in [(h+.003,-.014),(h,.002),(h-.028,.024),(.128+.008*b,L),(.106+.004*b,L-.005),(.102,-.051),(.122,-.213),(.168,-.213)]])
    grid('Rocker   /   Ground effect',rows,skirting,s<0,True)
    for row in (rows[0],rows[-1]):mesh('Rocker   /   endplate',row,[tuple(range(len(row)))],dark,smooth=False)
    tube('Rocker   /   highlight',[r[3] for r in rows],.0027,trim)
    aero=[]
    for t in ns(0,1,58):
        x=-.36+1.27*t
        b=sm((x-.194)/.721)
        power=sm((t-.08)/.36)*sm((1-t)/.09)
        base=.143+.035*b
        height=(.029+.142*t**4.1)*power
        fade=sm((x+.32)/.665)*sm((.909-x)/.1)
        section=[]
        for h,w in [(1.05,-.3),(1,.05),(.945,.3),(.7,.49),(.38,.71),(.18,.82),(.093,.72),(.085,-.8)]:
            z=base+height*h
            d=fade*(.029+.053*b)*w+.0035-.028*(1-power)
            section.append(side(x,z,s,d))
        aero.append(section)
    grid('Rocker   /   swept fin',aero,paint,s<0,True)
    if s>0:
        tube('Fuel filler   /   outline',[top(1.682+.073*cos(t),.967+.061*sin(t),s,.0006) for t in ns(0,pi*2,54)[:-1]],.002,rubber,True)
def mirrors(s):
    base=window(-.702,.124,s,.002)
    ball('Mirror   /   base',base,(.059,.018,.028),black)
    # Shaped aero support
    rows=[]
    for t in ns(0,1,22):
        p=base.lerp(Vector((-.551,.964*s,.923)),t)
        p.z-=.016*sin(t*pi)
        w=.046-.026*sin(pi*t)**.4;h=.017-.006*sin(pi*t)**.4
        rows.append([p+Vector((w*cos(u),-.33*s*w*cos(u),h*sin(u))) for u in ns(0,2*pi,12)[:-1]])
    grid('Mirror   /   pylon',rows,carbon,False,True)
    def shell(t,u):
        center=Vector((-.531+.081*t,s, .932+.009*t))
        r=sqrt(1-t*t)
        y=.125*r*cos(u)
        center.z+=.051*r*sin(u)+y*.085
        center.x+=.284*y
        center.y+=s*y
        return center
    for start,end,m in [(0,pi,paint),(pi,pi*2,black)]:
        grid('Mirror   /   fairing',[[shell(t,u) for u in ns(start,end,25)] for t in ease(-.9999,.34,19)],m,s>0)
    def face(t,d):return [offset(shell(.34,u).lerp(Vector((-.504,s,.935)),t),x=d) for u in ns(0,2*pi,48)[:-1]]
    grid('Mirror   /   lip',[face(0,0),face(.015,.004),face(.063,.006),face(.128,.002),face(.14,-.003)],black,s>0,True)
    grid('Mirror   /   lens',[face(.129,-.002),face(.55,.001),face(.999,.002)],silver,s>0,True)
    tube('Mirror   /   repeater',[offset(shell(t,.148),y=s*.0014) for t in ns(-.871,.112,24)],.0029,lowled)
group('05   /   Doors & side air inlets')
for s in [-1,1]:doors(s)
group('06   /   Mirrors')
for s in [-1,1]:mirrors(s)
