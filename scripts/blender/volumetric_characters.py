import bpy, math, random, os
from mathutils import Vector
from math import sin, cos, pi
random.seed(42)
OUT=os.path.abspath('public/office-models')
os.makedirs(OUT,exist_ok=True)

def create(name,cat):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    def mat(n,c):
        m=bpy.data.materials.new(n);m.diffuse_color=(*c,1);m.use_nodes=True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*c,1)
        m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.68
        return m
    hair=mat('Midnight hair' if cat else 'Pearl lilac hair',(.055,.045,.12) if cat else (.76,.66,.94))
    light=mat('Hair highlights',(.16,.18,.34) if cat else (.94,.85,1))
    cloth=mat('Velvet',(.075,.055,.14) if cat else (.52,.34,.82))
    trim=mat('Lace',(.92,.84,.94))
    accent=mat('Ribbon',(.18,.64,.75) if cat else (.79,.39,.85))
    skin=mat('Skin',(.99,.77,.68)); eye=mat('Iris',(.25,.31,.56) if cat else (.49,.21,.83))
    ink=mat('Ink',(.035,.022,.07)); white=mat('Eye white',(.97,.91,.91))
    arm=bpy.data.armatures.new('Skeleton');rig=bpy.data.objects.new(name,arm);bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig;rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    specs=[('root',(0,0,0),(0,0,.25),None),('hips',(0,0,.65),(0,0,.95),'root'),
      ('spine',(0,0,.95),(0,0,1.3),'hips'),('head',(0,0,1.3),(0,0,1.85),'spine')]
    for side,x in [('L',-.25),('R',.25)]:
        specs.extend([(f'arm.{side}',(x,0,1.23),(x*1.45,0, .93),'spine'),
          (f'fore.{side}',(x*1.45,0,.93),(x*1.5,-.04,.68),f'arm.{side}'),
          (f'leg.{side}',(x*.65,0,.68),(x*.65,0,.35),'hips'),
          (f'shin.{side}',(x*.65,0,.35),(x*.65,-.02,.09),f'leg.{side}')])
    for n,h,t,p in specs:
        b=arm.edit_bones.new(n);b.head=h;b.tail=t
        if p:b.parent=arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    def bind(obj,material,bone):
        obj.data.materials.append(material)
        group=obj.vertex_groups.new(name=bone);group.add(list(range(len(obj.data.vertices))),1,'REPLACE')
        obj.parent=rig
        mod=obj.modifiers.new('Character rig','ARMATURE');mod.object=rig
        if obj.type=='MESH':
            for f in obj.data.polygons:f.use_smooth=True
        return obj
    def sphere(pos,scale,m,b):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,location=pos)
        o=bpy.context.object;o.scale=scale
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        return bind(o,m,b)
    def cone(pos,r1,r2,depth,m,b):
        bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=r1,radius2=r2,depth=depth,location=pos)
        return bind(bpy.context.object,m,b)
    def strand(points,r,m,b):
        # Mesh tubes following a smooth Bezier path, rigidly weighted to the head.
        curve=bpy.data.curves.new('Lock','CURVE');curve.dimensions='3D';curve.resolution_u=12;curve.bevel_depth=r;curve.bevel_resolution=3
        sp=curve.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
        for v,p in zip(sp.bezier_points,points):v.co=p;v.handle_left_type='AUTO';v.handle_right_type='AUTO'
        o=bpy.data.objects.new('Sculpted strand',curve);bpy.context.collection.objects.link(o)
        bpy.context.view_layer.objects.active=o;o.select_set(True)
        bpy.ops.object.convert(target='MESH');bind(bpy.context.object,m,b)
    sphere((0,0,1.58),(.47,.39,.47),skin,'head')
    sphere((0,.15,1.67),(.52,.39,.52),hair,'head')
    sphere((0,.29,1.25),(.47,.24,.65),hair,'head')
    for j in range(13):
        a=pi*j/12;x=.43*cos(a);y=.18+.2*sin(a)
        strand([(x,y,1.93),(x*1.2,y+.08,1.52),(x*1.3,y+.02,1.1),(x*1.45,y-.03,.78+random.random()*.15)],.055+random.random()*.025,light if j%4==0 else hair,'head')
    for j in range(7):
        x=(j-3)*.115
        strand([(x*.8,-.12,2.02),(x,-.34,1.91),(x+.045,-.38,1.75- .04*(j%2))],.088,hair,'head')
    for x in [-.19,.19]:
        sphere((x,-.342,1.59),(.135,.055,.14),ink,'head')
        sphere((x,-.386,1.58),(.112,.038,.115),white,'head')
        sphere((x,-.415,1.59),(.079,.029,.105),eye,'head')
        sphere((x-.026,-.442,1.64),(.026,.014,.034),white,'head')
        sphere((x*1.6,-.32,1.43),(.085,.021,.035),mat('Blush'+str(x),(.94,.45,.51)),'head')
    strand([(-.05,-.376,1.39),(0,-.39,1.365),(.05,-.376,1.39)],.012,ink,'head')
    for x in [-.32,.32]:
        if cat:
            o=cone((x,.03,2.04),.19,.015,.38,hair,'head');o.rotation_euler.y=x*.45
            sphere((x,-.09,2.04),(.095,.055,.14),trim,'head')
        else:
            strand([(x*.9,.04,1.97),(x*1.2,.03,2.16),(x*.95,.01,2.29)],.095,trim,'head')
    sphere((.43,-.19,1.87),(.13,.08,.13),accent,'head')
    for k in range(5):
        a=k*2*pi/5;sphere((.43+.09*cos(a),-.25,1.87+.09*sin(a)),(.065,.045,.065),trim,'head')
    sphere((0,0,1.13),(.26,.19,.3),cloth,'spine')
    cone((0,0,.87),.33,.27,.24,trim,'hips')
    cone((0,0,.73),.41,.28,.27,cloth,'hips')
    cone((0,0,.59),.44,.42,.08,trim,'hips')
    sphere((0,-.19,1.26),(.18,.065,.085),accent,'spine')
    sphere((0,-.245,1.26),(.055,.03,.055),trim,'spine')
    for side,x in [('L',-.25),('R',.25)]:
        sphere((x,0,1.13),(.14,.15,.19),cloth,'arm.'+side)
        sphere((x*1.3,-.02,.98),(.105,.11,.22),trim,'arm.'+side)
        cone((x*1.45,-.04,.79),.115,.115,.11,accent,'fore.'+side)
        sphere((x*1.5,-.04,.67),(.09,.09,.12),skin,'fore.'+side)
        sphere((x*.65,0,.45),(.12,.13,.27),trim,'leg.'+side)
        sphere((x*.65,-.02,.19),(.11,.12,.19),cloth,'shin.'+side)
        sphere((x*.65,-.095,.09),(.12,.22,.09),ink,'shin.'+side)
    # Merge pieces sharing a bone and material to reduce WebGL draw calls.
    batches={}
    for obj in list(rig.children):
        if obj.type=='MESH' and obj.vertex_groups and obj.data.materials:
            key=(obj.vertex_groups[0].name,obj.data.materials[0].name)
            batches.setdefault(key,[]).append(obj)
    for parts in batches.values():
        if len(parts)<2:continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in parts:obj.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        bpy.ops.object.join()
    bpy.context.view_layer.objects.active=rig;rig.select_set(True)
    bpy.context.view_layer.update()
    # Actions are exported as independent glTF animation clips.
    def animate(label,frames):
        rig.animation_data_create()
        action=bpy.data.actions.new(label);rig.animation_data.action=action
        for frame,values in frames:
            for bone,rotation in values.items():
                pb=rig.pose.bones[bone];pb.rotation_mode='XYZ';pb.rotation_euler=rotation
                pb.keyframe_insert(data_path='rotation_euler',frame=frame,group=bone)
        rig.animation_data.action=None
        track=rig.animation_data.nla_tracks.new();track.name=label
        track.strips.new(label,1,action)
        for pb in rig.pose.bones:pb.rotation_euler=(0,0,0)
    def gait(phase,run=False):
        # Local bone X bends the legs forward (negative) and knees back (positive).
        stride=.88 if run else .53
        swing=sin(phase)
        def knee(p):
            return .08 + (.95 if run else .55)*max(0,-cos(p))**2
        return {'spine':(.15 if run else .06, .09*swing, 0),
          'head':(-.10 if run else -.04,-.045*swing,0),
          'leg.L':(stride*swing,0,0),'leg.R':(-stride*swing,0,0),
          'shin.L':(knee(phase),0,0),'shin.R':(knee(phase+pi),0,0),
          'arm.L':(-stride*.85*swing,0,0),'arm.R':(stride*.85*swing,0,0),
          'fore.L':(-.65 if run else -.25,0,0),'fore.R':(-.65 if run else -.25,0,0)}
    animate('Idle',[(1,{'head':(0,0,0),'spine':(0,0,0)}),(30,{'head':(.025,.04,0),'spine':(.025,0,0)}),(60,{'head':(0,0,0),'spine':(0,0,0)})])
    for label,frames,run in [('Walk',24,False),('Run',16,True)]:
        animate(label,[(1+round(frames*j/16),gait(2*pi*j/16,run)) for j in range(17)])
    sit={'leg.L':(-1.25,0,0),'leg.R':(-1.25,0,0),'shin.L':(1.25,0,0),'shin.R':(1.25,0,0),
      'arm.L':(-.85,0,0),'arm.R':(-.85,0,0),'fore.L':(-.2,0,0),'fore.R':(-.2,0,0),'head':(.18,0,0),'spine':(.08,0,0)}
    def typing(t):
        pose=dict(sit)
        pose['fore.L']=(-.22-.12*sin(t),0,0)
        pose['fore.R']=(-.22+.12*sin(t),0,0)
        pose['head']=(.18+.025*cos(t),0,0)
        return pose
    animate('Type',[(1+round(16*j/8),typing(2*pi*j/8)) for j in range(9)])
    def wave(t):
        return {'arm.L':(-.2,0,-.85-.25*sin(t)),
          'fore.L':(-.2,0,-.18*cos(t)),
          'arm.R':(-.12,0,.08),
          'spine':(.025,.06*sin(t),.035*cos(t)),
          'head':(.02,.15*cos(t),.035*sin(t))}
    animate('Play',[(1+round(32*j/12),wave(2*pi*j/12)) for j in range(13)])
    bpy.context.scene.frame_start=1;bpy.context.scene.frame_end=60
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True);bpy.context.view_layer.objects.active=rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,name.lower()+'-rigged.glb'),export_format='GLB',
      export_animations=True,export_animation_mode='NLA_TRACKS',export_nla_strips=True,
      export_skins=True,export_materials='EXPORT',export_apply=False)
for name,cat in [('Lumi',False),('Nori',True)]:create(name,cat)
