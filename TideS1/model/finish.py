group('08   /   Badging & panel seams')
# The drawn S monogram is also used in the viewer.
crest=[[(0,20),(18,5),(22,3),(25,2.5),(50,2.5),(43,8),(25,8),(21,9),(8,20)],[(0,27.5),(7,22),(23,22),(27,21),(39.5,10.5),(47.5,10.5),(31.5,25),(27,27),(24,27.5)],[(14.5,17.5),(21,12),(35.5,12),(29,17.5)]]
def monogram(f,rev,metal):
    for P in crest:
        decal('S1   /   Wave monogram',P,f,metal,rev,step=4)
# grained black and polished silver badge
def shield():
    P=[(-2.222,-.028),(-2.222,.028),(-2.178,.045),(-2.17,.034),(-2.17,-.034),(-2.178,-.045)]
    def bonnet(x,r,d=0):return top(x,abs(r),-1 if r<0 else 1,d+.002)
    decal('Cloisonne shield',P,bonnet,black,False,.005,.008)
    tube('Badge   /   surround',[bonnet(*v) for v in polyround(P,.008,5,.005)],.0023,alloy,True)
    monogram(lambda x,y:bonnet(-2.193-(y-15)*.00134,(25-x)*.00118,.0028),True,alloy)
    # rear registration panel lettering
    monogram(lambda x,y:Vector((2.104,(x-25)*.00275,.534+(15-y)*.00275)),True,alloy)
    for s in [-1,1]:
        plate=side(-.764,.566,s,.004)
        monogram(lambda x,y:side(-.758-s*(x-25)*.00145,.571+(15-y)*.00145,s,.0026),True,trim)
def seams(s):
    cut=spline([(-2.146,0),(-2.138,.242),(-2.113,.426),(-2.081,.507),(-2.03,.54),(-1.806,.589),(-1.548,.64),(-1.28,.693),(-1.047,.752),(-.888,.81)],12)
    panel('Bonnet   /   perimeter',[top(x,p,s,.0004) for x,p in cut],.0023)
    # small outlet over each front wheel
    P=[(-1.536,.913),(-1.49,.879),(-1.392,.866),(-1.171,.857),(-1.103,.878),(-1.155,.907),(-1.37,.924),(-1.49,.926)]
    outline=spline(P,8,True)
    decal('Pressure relief   /   recess',outline,lambda x,p:top(x,p,s,.0016),black,s<0,.011)
    tube('Pressure relief   /   lip',[top(x,p,s,.002) for x,p in outline],.0025,carbon,True)
    for j in range(5):
        x=-1.44+.058*j; r=.879-.006*j/4
        grid('Pressure relief   /   outlet louvre',[[top(x+.032*t+d,r+t*.037,s,h) for d,h in [(-.012,.001),(.004,.011),(.009,.011),(.01,.003)]] for t in ns(0,1,8)],dark,s>0)
    panel('Rear clamshell   /   margin',[top(x,p,s,.0006) for x,p in spline([(1.405,.75),(1.616,.716),(1.837,.661),(1.894,.583),(1.908,.394),(1.91,0)],13)],.0026)
    # Engine bay shoulder vents
    P=[(1.226,.71),(1.504,.674),(1.774,.614),(1.816,.594),(1.732,.506),(1.598,.44),(1.565,.461),(1.44,.548)]
    # Follows the side of the rear screen
    P=[(1.555,.573),(1.66,.454),(1.731,.316),(1.802,.283),(1.841,.487),(1.803,.584),(1.737,.626),(1.566,.672)]
    outline=spline(P,7,True)
    decal('Engine cooling   /   outlet',outline,lambda x,p:top(x,p,s,.0018),dark,s<0,.013)
    tube('Engine cooling   /   lip',[top(x,p,s,.0022) for x,p in outline],.003,black,True)
    for j in range(5):
        x=1.599+.046*j
        pmin=[.56,.499,.435,.368,.336][j];pmax=[.643,.635,.62,.605,.57][j]
        grid('Engine cooling   /   vane',[[top(x-.021*t+dx,mix(pmin,pmax,t),s,h) for dx,h in [(-.012,.002),(.009,.012),(.016,.0125),(.018,.003)]] for t in ns(0,1,14)],carbon,s>0)
for s in [-1,1]:seams(s)
shield()
