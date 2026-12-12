group('STUDIO   /   Cycles')
scene.render.engine='CYCLES'
scene.name='S1   /   Design studio'
C=scene.cycles;C.device='CPU';C.use_denoising='raw' not in argv;C.samples=int(arg('s',4));C.max_bounces=4;C.diffuse_bounces=2;C.glossy_bounces=3;C.sample_clamp_indirect=6;C.sample_clamp_direct=20
C.use_adaptive_sampling=False
scene.render.threads_mode='FIXED';scene.render.threads=2
scene.render.image_settings.file_format='PNG'
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=w=bpy.data.worlds.new("Gallery environment")
w.use_nodes=True
nodes=w.node_tree.nodes;links=w.node_tree.links
sky=nodes['Background'];sky.inputs[0].default_value=(.145,.17,.195,1)
sky.inputs[1].default_value=.66
floor=mat('Studio | Shell grey',(.168,.176,.187),0,.31)
ground=mesh('Infinity floor',[(-350,-350,-.0003),(350,-350,-.0003),(350,350,-.0003),(-350,350,-.0003)],[(0,1,2,3)],floor,False,False)
def aim(o,p):
    o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler();return o
def card(name,pos,power,width,height,colour=(1,1,1),target=(0,0,.3),roll=0):
    lamp=bpy.data.lights.new(name,'AREA');lamp.shape='RECTANGLE';lamp.size=width;lamp.size_y=height
    lamp.energy=power;lamp.color=colour
    o=new(name,lamp);o.location=pos;aim(o,target);o.rotation_euler.rotate_axis('Z',roll)
    if 'key' in name.lower():lamp.specular_factor=.82
    return o
card("01 | Key",(-.4,-3.8,5.5),375,7.6,2.05,(.96,.98,1),roll=.29)
card("02 | Contour",(.9,4.3,3.05),362,6.2,.64,(.83,.93,1),roll=.18)
card("03 | Front",(-5.7,1.6,2.8),295,3.8,2.35,(1,.945,.87))
card("04 | Tail",(5.1,1.3,3.1),310,3.2,1.02,(1,.98,.9))
card("05 | Sweep",(1,-5,1.63),110,5,.34,(.82,.92,1))
card("06 | Ceiling",(0,0,6.9),235,6,2.6,(1,.98,.97),roll=1.57)
card("07 | Bounce",(-4,-5,2.25),95,2,3.3,(.93,.96,1))
cameras={}
def cam(name,pos,lens,target=(0,0,.555),scale=0):
    d=bpy.data.cameras.new(name);d.lens=lens;d.clip_start=.025;d.clip_end=530
    if scale:d.type='ORTHO';d.ortho_scale=scale
    o=new(name,d);o.location=pos;aim(o,target);cameras[name]=o
cam('front',(-6.82,-6.6,2.62),65,(-.23,0,.487))
cam('rear',(6.59,-6.79,2.73),64,(.27,0,.495))
cam('side',(0,-42,2.845),60,(0,0,.595),5.26)
cam('top',(0,0,10),60,(0,0,0),5.33)
cam('head',(-8,0,1.72),65,(0,0,.6))
cam('tail',(8,0,1.67),65,(0,0,.57))
cam('up',(-5.5,-6,5.5),52,(-.08,0,.53))
cam('low',(-6.39,-7.7,1.46),71,(-.15,0,.55))
cam('elevated',(-7.8,-5.2,3.89),69,(-.26,-.012,.504))
scene.camera=cameras['front']
for o in coll.objects:o.hide_set(True)
def setup(nr):
    scene.render.resolution_x=nr;scene.render.resolution_y=round(nr*float(arg('ratio',.5625)))
if 'save' in argv:
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                sp=area.spaces.active
                sp.clip_start=.008;sp.overlay.show_overlays=False
                sp.region_3d.view_distance=5.2;sp.region_3d.view_location=(-.10,0,.55);sp.region_3d.view_rotation=cameras['front'].rotation_euler.to_quaternion()
                sp.shading.light='STUDIO';sp.shading.color_type='MATERIAL';sp.shading.type='SOLID'
                sp.shading.show_cavity=True;sp.shading.cavity_type='WORLD';sp.shading.show_shadows=True
    setup(1920)
    tmp=C.samples;C.samples=48;C.use_adaptive_sampling=True;C.adaptive_threshold=.03
    bpy.context.preferences.filepaths.save_version=0
    scene.render.threads_mode='AUTO'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'S1.blend'),compress=True)
    C.samples=tmp;C.use_adaptive_sampling=False;scene.render.threads_mode='FIXED'
if 'render' in argv:
    setup(int(arg('res',820)))
    if 'fine' in argv:
        C.use_adaptive_sampling=True;C.adaptive_min_samples=5;C.adaptive_threshold=.085
    for target in arg('render','front').split(','):
        if 'deliver' in argv:
            N={'front':(1792,14),'rear':(1600,12),'side':(1440,10),'top':(1440,9),'up':(1536,12)}
            setup(N[target][0]);C.samples=N[target][1]
        scene.camera=cameras[target]
        scene.render.filepath=os.path.abspath(arg('prefix','draft-')+target+'.png')
        bpy.ops.render.render(write_still=True)
