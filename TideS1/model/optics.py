def headlamps(s):
    # LED light graphics follow the changing normal across the front fender
    def point(x,r,h=0):return top(x,r,s,.006+h)
    P=[(-2.221,.547),(-2.219,.573),(-2.208,.719),(-2.183,.873),(-2.134,.933),(-2.051,.954),(-1.838,.94),(-1.818,.927),(-1.86,.88),(-2.011,.717),(-2.1,.620),(-2.188,.554)]
    hood=spline(P,7,True)
    decal('Headlight   /   capsule',hood,point,black,s<0,.012)
    tube('Headlight   /   recessed seal',[point(*v,-.002) for v in hood],.0055,rubber,True)
    tube('Headlight   /   chrome bezel',[point(*v,.001) for v in hood],.0025,trim,True)
    P2=[(-2.201,.593),(-2.177,.748),(-2.142,.864),(-2.082,.921),(-1.927,.916),(-2.014,.783),(-2.126,.647)]
    decal('Headlight   /   sapphire well',spline(P2,6,True),lambda x,r:point(x,r,.0022),opt,s<0,.009)
    # Main LED with return
    p=spline([(-2.211,.565),(-2.197,.694),(-2.172,.83),(-2.151,.891),(-2.114,.922),(-2.07,.927),(-1.893,.931)],7)
    tube('Blade   /   chrome back',[point(*v,.003) for v in p],.013,silver)
    tube('Blade   /   white DRL',[point(*v,.0078) for v in p], [.003+.006*(sin(pi*i/(len(p)-1)))**.43 for i in range(len(p))],led)
    p=spline([(-2.166,.596),(-2.110,.644),(-2.045,.711),(-1.984,.779),(-1.895,.882),(-1.869,.916)],10)
    tube('Upper DRL   /   blade',[point(*v,.0049) for v in p], [.0013+.0043*(sin(pi*i/(len(p)-1)))**.5 for i in range(len(p))],led)
    for i in range(4):
        r=.676+.061*i
        x=-2.143+.035*i+.001*i**2
        A=[(x+dr*.516+dx,r+dr) for dx,dr in [(-.019,-.023),(-.019,.023),(.032,.023),(.031,-.023)]]
        P=polyround(A,.008,4,.009)
        decal('Pixel   /   matrix projector',P,lambda a,b:point(a,b,.006),trim,s<0,.012)
        tube('Pixel   /   silver rim',[point(*k,.0065) for k in P],.0027,alloy,True,sides=5)
        inner=inset(P,.85,.82,x,r)
        decal('Pixel   /   asphere',inner,lambda a,b:point(a,b,.008),opt,s<0,.012)
        tube('Pixel   /   light guide',[point(x+u*.516-.008,r+u,.010) for u in ns(-.016,.016,7)],.005,lowled)
    tube('Headlight   /   amber marker',[point(u,.947,.004) for u in ns(-2.052,-1.972,13)],.004,amber)
def rear_lights():
    # The full width bridge spans the open rear grille
    def mid(p):return .679-.015*p*p
    xrows=[]
    for p in ns(-.923,.923,116):
        dz=.017*sm((abs(p)-.4)/.18)
        xrows.append([facing(1,p,mid(p)+h,d) for d,h in [(-.105,.031),(-.046,.032),(-.015,.027),(-.01,.016),(-.011,-.018-dz),(-.019,-.024-dz),(-.105,-.028-dz)]])
    grid('Tail   /   full-width light bridge',xrows,black,True,True)
    tube('Light bridge   /   ruby top',[facing(1,p,mid(p)+.011,-.009) for p in ns(-.872,.872,99)],.0105,ruby)
    tube('Light bridge   /   signal strip',[facing(1,p,mid(p)+.014,.001) for p in ns(-.873,.873,110)],.0048,redlamp)
    for s in [-1,1]:
        p=spline([(.369,.67),(.687,.666),(.896,.662),(.898,.652),(.862,.635),(.814,.623),(.649,.621),(.498,.625)],8)
        tube('Tail   /   light body',[facing(1,s*y,z,-.003) for y,z in p],.013,ruby)
        tube('Tail   /   light signature',[facing(1,s*y,z,.007) for y,z in p], [.004+.0035*sin(pi*i/(len(p)-1)) for i in range(len(p))],redlamp)
        for j in range(11):
            v=.593+.022*j
            tube('Tail   /   micro prism',[facing(1,s*(v+.016*t),.639+.012*t,-.006) for t in [0,1]],.0037,ruby,sides=5)
        tube('Tail   /   reflector',[facing(1,s*y,.397+.018*sm((y-.7)/.2),.003) for y in ns(.71,.876,26)],.0095,ruby)
    # recessed centre number plate and rear fog lamp
    box('Plate   /   support',(2.069,0,.533),(.053,.384,.15),void,.014)
    box('Plate   /   satin',(2.094,0,.533),(.016,.371,.137),dark,.008)
    box('Diffuser   /   high intensity lens',(2.225,0,.216),(.021,.131,.036),rubber,.01)
    for x in range(8):
        box('Diffuser   /   LED cell',(2.236,(x-3.5)*.0138,.216),(.004,.009,.015),ruby,.001)
group('07   /   Matrix lighting')
for s in [-1,1]:headlamps(s)
rear_lights()
