group('02   /   Glasshouse')
cf=-.89;cr=1.405
@lru_cache(None)
def belt(x):
    return curve([(cf,.779,-.005),(-.47,.785,0),(.04,.782),(.55,.786),(.96,.782),(cr,.757,-.084)],x)
@lru_cache(None)
def sillZ(x):return topz(x,rf(belt(x)/width(x)))
@lru_cache(None)
def crown(x):
    return curve([(cf,sillZ(cf),.61),(-.645,.944),(-.389,1.078,.43),(-.187,1.142),(.016,1.165),(.286,1.166),(.5,1.143),(.735,1.088),(.997,.998), (1.222,.932),(cr,sillZ(cr),-.26)],x)
@lru_cache(None)
def gate(x):
    return curve([(cf,belt(cf),-.34),(-.616,.689),(-.31,.609),(-.083,.576),(.183,.57),(.43,.582),(.755,.621),(1.06,.688),(cr,belt(cr),.22)],x)
@lru_cache(None)
def span(x):
    return curve([(cf,-.32,.37),(-.54,-.187),(-.213,-.076),(.16,0),(.557,.06),(.994,.153),(cr,.298,.35)],x)
@lru_cache(None)
def spine(x):
    return curve([(cf,deck(cf+span(cf)),.715),(-.646,.896),(-.393,1.076,.639),(-.165,1.182,.245),(.02,1.209),(.23,1.216,0),(.438,1.205),(.63,1.166),(.861,1.080),(1.17,.933),(cr,deck(cr+span(cr)),-.55)],x)
def dome(x,r,s=1,d=0):
    y=r*gate(x);q=r*r
    a=x+span(x)*(1-q)
    z=mix(spine(x),crown(x),q)+(.013+.05*sm((x-cf)/.54)*sm((cr-x)/.64))*q*(1-q)
    e=cf if x<0 else cr
    f=sm(1-abs(x-e)/(.495 if x<0 else .54))
    if f:
        z+=f*(topz(e+span(e)*(1-q),rf(r*belt(e)/width(e+span(e)*(1-q))))-mix(spine(e),crown(e),q)-.013*q*(1-q))
    return Vector((a,y*s,z+d+.0015))
def window(x,t,s,d=0):
    return Vector((x,s*(mix(belt(x),gate(x),t)+(.022*sm((x-cf)/.55)*sm((cr-x)/.6))*sin(t*pi)+d),mix(sillZ(x),crown(x),t)+.0015))
def wind_edge(x):
    return curve([(cf,1.),(-.74,.984),(-.25,.963),(.1,.963),(.54,.953),(.84,.892),(1.188,.797),(cr,.738)],x)
def canopy():
    u=ns(cf,-.183,32)[:-1]+ns(-.183,.566,24)[:-1]+ns(.566,cr,38)
    for x1,x2,material,title in [(cf,-.183,glass,'Wraparound windscreen'),(-.183,.566,black,'Floating gloss roof'),(.566,cr,glass,'Engine glass')]:
        grid(title,[[dome(x,abs(t)*wind_edge(x),-1 if t<0 else 1) for t in ns(-1,1,64)] for x in u if x1-.0001<=x<=x2+.0001],material)
    for x in (cf,-.183,.566,cr):
        tube('Flush seal', [dome(x,abs(t)*wind_edge(x),-1 if t<0 else 1) for t in ns(-1,1,70)],.006 if x in [cf,cr] else .0035,rubber)
    for s in [-1,1]:
        # Painted roof rail broadens into rear pillar
        grid('Cant rail & rear buttress',[[dome(x,mix(wind_edge(x),1,t),s,.006*sin(pi*t)+.0045*t) for t in ns(0,1,10)] for x in u],paint,s<0)
        grid('Daylight opening',[[window(x,t,s) for t in ns(0,1,17)] for x in u],glass,s>0)
        tube('Windshield frit', [dome(x,wind_edge(x),s,.001) for x in u],.0055,black)
        tube('Belt seal',[window(x,0,s) for x in u],.0067,rubber)
        tube('Upper weather strip',[window(x,1,s,.003) for x in u],.0105,black)
        tube('Cant rail   /   radius',[dome(x,1,s,.006) for x in u],.009,paint,sides=12)
        # A- and C-pillars masked around the DLO
        for start,end,cap in [(cf,-.727,False),(.56,cr,True)]:
            def edge(x):
                if not cap:return sm(1-(x-start)/(end-start))*.915+.05
                return curve([(start,.058),(.692,.083),(.828,.20),(.975,.488),(1.053,.794),(1.076,1.0),(cr,1)],x)
            xx=ns(start,end,52)
            if cap:
                grid('C pillar',[[window(x,mix(1-clamp(edge(x)),1,t),s,(.002+.013*t*(1-t))*sm((cr-x)/.32)) for t in ns(0,1,12)] for x in xx],paint,s>0)
                tube('Quarter glass trim',[window(x,1-clamp(edge(x)),s,.002) for x in xx],.005,black)
            else:
                grid('A pillar mask',[[window(x,mix(1-edge(x),1,t),s,.002) for t in ns(0,1,8)] for x in xx],black,s>0)
        grid('B pillar',[[window(.435+.15*t+d,t,s,.0025) for d in [-.012,.012]] for t in ns(0,1,18)],black,s<0)
        tube('B pillar   /   satin trim',[window(.423+.15*t,t,s,.004) for t in ns(0,1,18)],.0027,rubber)
        tube('Glasshouse   /   trailing shutline',[dome(cr,t,s,.001) for t in ns(wind_edge(cr),1,22)],.0025,rubber)
    # Engine cover graphic
    for i in range(7):
        x=1.046+.045*i
        grid('Glass louvre',[[dome(x+a,abs(t)*wind_edge(x)*.87, -1 if t<0 else 1,.0025+.004*sm(a/.015)) for t in ns(-1,1,44)] for a in [0,.008,.019]],carbon,solid=.004)
canopy()
