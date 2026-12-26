"""Build fully volumetric, rigged anime office characters in Blender.
Run from the repository root with Blender in background mode.
Front is Blender -Y (glTF +Z). All geometry is authored in world coordinates.
"""
import bpy, os, math, random
from mathutils import Vector
from math import sin, cos, pi, sqrt

OUT=os.path.abspath('public/office-models')
os.makedirs(OUT,exist_ok=True)

def create(name,cat):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    rng=random.Random(32)
    def material(label,rgb,rough=.72,emission=0):
        m=bpy.data.materials.new(name+' '+label)
        m.diffuse_color=(*rgb,1);m.use_nodes=True
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=(*rgb,1)
        p.inputs['Roughness'].default_value=rough
        p.inputs['Emission Color'].default_value=(*rgb,1)
        p.inputs['Emission Strength'].default_value=emission
        return m
    hair=material('Midnight silk' if cat else 'Pearl silk',(.035,.028,.073) if cat else (.68,.57,.87))
    mid=material('Silk midtone',(.065,.065,.15) if cat else (.83,.73,.96))
    shine=material('Silk glints',(.12,.14,.26) if cat else (.82,.70,.94))
    cloth=material('Velvet',(.055,.038,.10) if cat else (.49,.32,.73))
    cloth2=material('Satin folds',(.12,.085,.20) if cat else (.70,.52,.89))
    lace=material('Ivory lace',(.94,.83,.92))
    accent=material('Ribbon',(.20,.59,.70) if cat else (.76,.35,.68),.4)
    gold=material('Rose gold',(.85,.55,.34),.36)
    skin=material('Porcelain',(.96,.72,.63))
    blush=material('Blush',(.93,.43,.48))
    ink=material('Eyeliner',(.038,.017,.055))
    lineart=material('Hair ink',(.11,.075,.21) if cat else (.30,.20,.43))
    eyeWhite=material('Eye ivory',(.96,.88,.88),.35,.08)
    iris=material('Iris',(.18,.23,.43) if cat else (.40,.16,.70),.28,.1)
    irisLight=material('Iris light',(.42,.53,.75) if cat else (.73,.43,.96),.28,.15)
    glint=material('Catchlight',(1,.93,.98),.25,.65)
    boot=material('Boot leather',(.075,.048,.12) if cat else (.55,.40,.72),.38)

    arm=bpy.data.armatures.new(name+' skeleton')
    rig=bpy.data.objects.new(name,arm);bpy.context.collection.objects.link(rig)
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True);bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    specs=[('root',(0,0,0),(0,0,.25),None),('hips',(0,0,.65),(0,0,.95),'root'),
      ('spine',(0,0,.95),(0,0,1.3),'hips'),('head',(0,0,1.3),(0,0,1.85),'spine')]
    for side,x in [('L',-.25),('R',.25)]:
        specs.extend([(f'arm.{side}',(x,0,1.23),(x*1.45,0,.93),'spine'),
          (f'fore.{side}',(x*1.45,0,.93),(x*1.5,-.04,.68),f'arm.{side}'),
          (f'leg.{side}',(x*.65,0,.68),(x*.65,0,.35),'hips'),
          (f'shin.{side}',(x*.65,0,.35),(x*.65,-.02,.09),f'leg.{side}')])
    for n,h,t,p in specs:
        b=arm.edit_bones.new(n);b.head=h;b.tail=t
        if p:b.parent=arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    batches={}
    def surface(verts,faces,mat,bone):
        # Accumulate geometry by material and bone for a small number of draw calls.
        key=(mat.name,bone)
        if key not in batches:batches[key]=[[],[],mat,bone]
        vs,fs,_,_=batches[key];offset=len(vs)
        vs.extend(verts);fs.extend(tuple(offset+i for i in f) for f in faces)
    def oval(c,scale,mat,bone='head',shape=None,nu=24,nv=16):
        verts=[];faces=[]
        for i in range(nv+1):
            p=pi*(.00001+(1-.00002)*i/nv)
            for j in range(nu):
                t=2*pi*j/nu
                x=sin(p)*sin(t);y=-sin(p)*cos(t);z=cos(p)
                if shape:x,y,z=shape(x,y,z)
                verts.append((c[0]+x*scale[0],c[1]+y*scale[1],c[2]+z*scale[2]))
        for i in range(nv):
            for j in range(nu):
                a=i*nu+j;b=i*nu+(j+1)%nu
                faces.append((a,a+nu,b+nu,b))
        surface(verts,faces,mat,bone)
    def catmull(points,t):
        n=len(points)-1;u=min(t*n,n-1e-8);i=int(u);f=u-i
        a,b,c,d=[Vector(points[max(0,min(n,k))]) for k in (i-1,i,i+1,i+2)]
        return .5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f*f*f)
    def sweep(points,width,thick,mat,bone='head',axis=(1,0,0),taper=True,steps=24,sides=8):
        verts=[];faces=[]
        for i in range(steps+1):
            t=i/steps;c=catmull(points,t)
            tangent=(catmull(points,min(1,t+.001))-catmull(points,max(0,t-.001))).normalized()
            w=Vector(axis);w=w-tangent*w.dot(tangent)
            if w.length<.01:w=tangent.cross(Vector((0,1,0)))
            w.normalize();n=tangent.cross(w).normalized()
            fac=max(.012,sin(pi*t)**.48) if taper else 1
            for j in range(sides):
                a=2*pi*j/sides
                verts.append(tuple(c+w*(width*fac*cos(a))+n*(thick*fac*sin(a))))
        for i in range(steps):
            for j in range(sides):
                a=i*sides+j;b=i*sides+(j+1)%sides
                faces.append((a,b,b+sides,a+sides))
        surface(verts,faces,mat,bone)
    def line(points,r,mat,bone='head',axis=(1,0,0)):
        sweep(points,r,r,mat,bone,axis,True,16,6)
    def ring(center,rx,ry,mat,bone,r=.015):
        x,y,z=center
        pts=[(x+rx*sin(2*pi*i/32),y-ry*cos(2*pi*i/32),z) for i in range(33)]
        sweep(pts,r,r,mat,bone,(0,0,1),False,64,8)

    # Curved, volumetric face with a painted facial color map. The map contains
    # only facial features. Side and rear surfaces retain the porcelain material.
    face_mat=material('Painted face', (1,1,1))
    nodes=face_mat.node_tree.nodes
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(os.path.abspath('scripts/blender/assets/'+name.lower()+'-face.png'))
    tex.image.pack()
    face_mat.node_tree.links.new(tex.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
    vs=[];fs=[];uv=[];nu=64;nv=40
    for i in range(nv+1):
        p=pi*(.00001+(1-.00002)*i/nv)
        for j in range(nu):
            a=2*pi*j/nu
            zz=cos(p);jaw=1-.14*max(0,-zz);dep=1-.08*max(0,-zz)
            x=.49*sin(p)*sin(a)*jaw
            z=1.68+.38*zz
            y=-.36*sin(p)*cos(a)*dep
            # Subtle convexity at each eye gives the painted eyes real depth.
            if cos(a)>0:
                for ex in [-.205,.205]:
                    y-=.018*math.exp(-((x-ex)/.13)**2-((z-1.62)/.065)**2)
            vs.append((x,y,z))
            uv.append(((256+x*230)/512,1-(196+(1.62-z)*230)/512))
    for i in range(nv):
        for j in range(nu):
            a=i*nu+j;b=i*nu+(j+1)%nu
            fs.append((a,a+nu,b+nu,b))
    data=bpy.data.meshes.new(name+' face');data.from_pydata(vs,[],fs);data.update()
    obj=bpy.data.objects.new(name+' painted face',data);bpy.context.collection.objects.link(obj)
    data.materials.append(face_mat);data.materials.append(skin)
    uv_layer=data.uv_layers.new(name='Face projection')
    for poly in data.polygons:
        # Keep the back half completely free of the projected face painting.
        j=poly.index%nu
        poly.material_index=0 if cos(2*pi*(j+.5)/nu)>.22 else 1
        poly.use_smooth=True
        for li in poly.loop_indices:uv_layer.data[li].uv=uv[data.loops[li].vertex_index]
    group=obj.vertex_groups.new(name='head');group.add(list(range(len(vs))),1,'REPLACE')
    obj.parent=rig;mod=obj.modifiers.new('Face rig','ARMATURE');mod.object=rig

    # Hair cap wraps the skull. Its lower edge rises over the forehead.
    verts=[];faces=[];nu=64;nv=18
    for i in range(nv+1):
        for j in range(nu):
            a=2*pi*j/nu
            limit=1.12+1.18*(1-cos(a))/2
            p=.002+(limit-.002)*i/nv
            verts.append((.53*sin(p)*sin(a),-.405*sin(p)*cos(a)+.025,1.64+.52*cos(p)))
    for i in range(nv):
        for j in range(nu):
            a=i*nu+j;b=i*nu+(j+1)%nu
            faces.append((a,a+nu,b+nu,b))
    surface(verts,faces,hair,'head')
    oval((0,.23,1.49),(.46,.24,.57),hair)
    # Long overlapping sculpted locks, tapered and curved around the body.
    for j in range(17):
        a=pi*j/16
        x=.43*cos(a);y=.10+.28*sin(a);s=1 if x>=0 else -1
        end=.48+rng.random()*.21
        pts=[(x*.78,y,2.02),(x*1.12,y+.04,1.75),(x*1.24,y+.03,1.39),
             (x*1.53+s*.045,y,1.02),(x*1.65-s*.045,y-.045,.78),(x*1.4,y-.04,end)]
        sweep(pts,.115+rng.random()*.035,.064,mid if j%4==0 else hair)
        if j%2==0:
            hp=[(px,py-.045,pz) for px,py,pz in pts]
            sweep(hp,.018,.011,shine)
    # Framing locks and layered fringe.
    for s in [-1,1]:
        for k in range(3):
            pts=[(s*(.26+k*.055),-.12+k*.05,2.10-k*.025),
                 (s*(.43+k*.055),-.31+k*.055,1.83),
                 (s*(.47+k*.07),-.27+k*.07,1.51),
                 (s*(.43+k*.08),-.19+k*.06,1.23),
                 (s*(.52+k*.06),-.15+k*.05,1.03-k*.07)]
            sweep(pts,.085,.055,mid if k==1 else hair)
            sweep([(x,y-.043,z) for x,y,z in pts],.012,.008,shine)
    # Swept, overlapping bangs with asymmetric tips and inked strand edges.
    for j in range(9):
        x=(j-4)*.10
        bend=.10 if j<6 else -.045
        pts=[(x*.30,.035,2.15),(x*.73,-.205,2.075),
             (x-bend,-.35,1.92),(x+bend,-.385,1.735+abs(x+.07)*.24)]
        sweep(pts,.108,.047,mid if j in (1,5) else hair)
        sweep([(a-.037,b-.027,c) for a,b,c in pts],.009,.007,lineart)
        if j%2==0:
            sweep([(a+.020,b-.035,c+.005) for a,b,c in pts[1:]],.009,.005,shine)
    # Curled tips and fine filaments frame the cheeks and silhouette.
    for s in [-1,1]:
        for k in range(4):
            z=1.48-k*.17
            pts=[(s*(.39+k*.025),-.22,z+.27),(s*(.52+k*.035),-.20,z+.06),
                 (s*(.62+k*.034),-.16,z-.10),(s*(.73+k*.025),-.12,z-.13),
                 (s*(.75+k*.020),-.11,z-.08)]
            sweep(pts,.063,.040,mid if k%2 else hair)
            sweep([(x,y-.032,z) for x,y,z in pts],.009,.006,shine)
        for k in range(3):
            pts=[(s*(.30+k*.07),.20,1.92),(s*(.55+k*.04),.20,1.55),
                 (s*(.68+k*.04),.19,1.22),(s*(.74+k*.03),.15,.96),
                 (s*(.63+k*.04),.10,.74)]
            sweep(pts,.075,.05,hair)
            sweep([(x,y-.043,z) for x,y,z in pts],.008,.006,lineart)
    for side in [-1,1]:
        for k in range(3):
            pts=[(side*(.41+.04*k),.04+.06*k,1.66),
                 (side*(.62+.05*k),.02+.06*k,1.29),
                 (side*(.76+.05*k),-.01+.06*k,.92),
                 (side*(.71+.04*k),-.03+.06*k,.70),
                 (side*(.59+.03*k),-.04+.06*k,.66)]
            sweep(pts,.058,.035,mid if k==1 else hair)
            sweep([(x,y-.026,z) for x,y,z in pts],.007,.004,lineart)
    # Solid tapered spiral horns or triangular furry cat ears.
    for side in [-1,1]:
        if not cat:
            vs=[];fs=[];N=40;M=24
            for i in range(N+1):
                t=i/N
                cx=side*(.28+.16*sin(t*pi*.75));cy=.015-.025*t
                z=2.04+.36*t
                for j in range(M):
                    a=2*pi*j/M
                    r=max(.001,.098*(1-t)**.72)*(1+.14*sin(6*pi*t-2*a))
                    vs.append((cx+r*cos(a),cy+r*sin(a),z))
            for i in range(N):
                for j in range(M):
                    a=i*M+j;b=i*M+(j+1)%M;fs.append((a,b,b+M,a+M))
            surface(vs,fs,lace,'head')
            pts=[]
            for i in range(25):
                t=i/24*.91;a=6*pi*t
                r=.098*(1-t)**.72
                pts.append((side*(.28+.16*sin(t*pi*.75))+r*cos(a),
                            .015-.025*t+r*sin(a),2.04+.36*t))
            sweep(pts,.009,.009,lineart)
        else:
            # Curved triangular front and back shells with a recessed inner ear.
            def ear_shell(scale,depth,mat):
                vs=[];fs=[];N=18;M=12
                for i in range(N+1):
                    t=i/N
                    for j in range(M+1):
                        u=2*j/M-1
                        xx=side*(.32+.13*t+u*.18*(1-t)*scale)
                        yy=depth+.065*(1-u*u)*sin(pi*t)
                        zz=2.00+.34*t*scale
                        vs.append((xx,yy,zz))
                for i in range(N):
                    for j in range(M):
                        a=i*(M+1)+j;f=(a,a+1,a+M+2,a+M+1)
                        fs.append(f if side>0 else tuple(reversed(f)))
                surface(vs,fs,mat,'head')
            ear_shell(1,.0,hair);ear_shell(1,.075,hair)
            ear_shell(.76,-.024,mid)
            for k in range(3):
                sweep([(side*(.24+k*.045),-.035,2.035),(side*(.30+k*.035),-.045,2.12),
                       (side*(.37+k*.025),-.03,2.19)],.024,.018,lace)
    if cat:
        # Frilled sleep mask and embroidered sleepy face on the crown.
        oval((0,-.255,2.012),(.285,.080,.13),lace)
        for k in range(20):
            a=2*pi*k/20
            oval((.268*cos(a),-.278,2.012+.112*sin(a)),(.039,.035,.037),lace,nu=16,nv=10)
        oval((0,-.314,2.016),(.244,.043,.094),ink)
        x=-.10
        line([(x-.035,-.36,2.045),(x+.03,-.36,1.99)],.010,lace)
        line([(x-.03,-.36,1.99),(x+.03,-.36,2.045)],.010,lace)
        line([(.045,-.36,2.025),(.095,-.365,2.005),(.15,-.36,2.018)],.010,lace)
        for x in [.08,.115,.145]:
            line([(x,-.36,2.01),(x+.01,-.36,1.99)],.007,lace)
    # Rose ornament, ribbons and dangling beads.
    def rose(x,y,z,bone='head',size=1):
        oval((x,y,z),(.087*size,.04*size,.087*size),accent,bone,nu=20,nv=12)
        for k in range(6):
            a=2*pi*k/6
            oval((x+.052*size*cos(a),y-.028*size,z+.052*size*sin(a)),
                 (.035*size,.025*size,.035*size),lace,bone,nu=16,nv=10)
        oval((x,y-.049*size,z),(.025*size,.016*size,.025*size),gold,bone,nu=16,nv=10)
    rose(.43,-.22,1.90,size=1.15)
    for dx in [-.04,.035]:
        line([(.43+dx,-.21,1.87),(.45+dx,-.23,1.75),(.44+dx,-.23,1.68)],.012,gold)
        oval((.44+dx,-.23,1.67),(.022,.022,.046),lace,nu=16,nv=10)
    # Bodice, layered pleated skirt, lace hem and waist roses.
    oval((0,0,1.12),(.255,.185,.285),cloth,'spine')
    oval((0,-.125,1.12),(.17,.065,.20),lace,'spine')
    for k in range(4):
        z=1.20-k*.07
        oval((0,-.192,z),(.019,.014,.019),gold,'spine',nu=12,nv=8)
    def skirt(z0,z1,r0,r1,mat,bone,pleat):
        vs=[];fs=[];N=80
        for i in range(9):
            t=i/8;z=z0+(z1-z0)*t;r=r0+(r1-r0)*t
            for j in range(N):
                a=2*pi*j/N;rr=r*(1+pleat*sin(16*a)*(1-t*.75))
                vs.append((rr*sin(a),-.72*rr*cos(a),z+.012*(1-t)*cos(16*a)))
        for i in range(8):
            for j in range(N):
                a=i*N+j;b=i*N+(j+1)%N;fs.append((a,b,b+N,a+N))
        surface(vs,fs,mat,bone)
    skirt(.55,.92,.44,.25,cloth,'hips',.075)
    skirt(.53,.61,.45,.42,lace,'hips',.08)
    skirt(.64,.94,.40,.25,cloth2,'hips',.065)
    skirt(.70,.94,.38,.245,cloth,'hips',.055)
    for j in range(32):
        a=2*pi*j/32
        x=.437*sin(a);y=-.72*.437*cos(a)
        oval((x,y,.558+.009*cos(16*a)),(.024,.024,.025),lace,'hips',nu=12,nv=8)
    for j in range(7):
        x=(j-3)*.043
        line([(x,-.188,1.23),(x*.92,-.199,1.12),(x*.83,-.181,1.01)],.006,cloth2,'spine')

    ring((0,0,.91),.26,.19,gold,'hips',.016)
    for s in [-1,1]:
        rose(s*.24,-.135,.91,'hips',.72)
        line([(s*.25,-.13,.88),(s*.29,-.17,.79),(s*.28,-.19,.72)],.012,gold,'hips')
        oval((s*.28,-.19,.71),(.026,.025,.058),lace,'hips',nu=16,nv=10)
    # Bow loops are curved, flattened ribbons.
    for s in [-1,1]:
        sweep([(0,-.193,1.27),(s*.12,-.21,1.32),(s*.17,-.20,1.25),(0,-.20,1.26)],
              .048,.021,accent,'spine',axis=(0,0,1))
        sweep([(s*.02,-.19,1.25),(s*.08,-.20,1.17),(s*.10,-.20,1.10)],
              .037,.016,accent,'spine')
    oval((0,-.22,1.27),(.049,.028,.049),gold,'spine',nu=16,nv=12)
    for side,x in [('L',-.25),('R',.25)]:
        ar='arm.'+side;fo='fore.'+side;le='leg.'+side;sh='shin.'+side
        oval((x,0,1.19),(.14,.15,.17),cloth,ar)
        oval((x*1.30,-.012,1.01),(.104,.105,.18),lace,ar)
        oval((x*1.45,-.032,.81),(.105,.105,.085),cloth2,fo)
        oval((x*1.49,-.045,.73),(.088,.09,.07),lace,fo)
        oval((x*1.52,-.06,.66),(.078,.076,.105),skin,fo)
        oval((x*1.52- .047,-.105,.67),(.034,.045,.065),skin,fo,nu=16,nv=12)
        oval((x*.65,0,.47),(.113,.113,.22),skin,le)
        oval((x*.65,-.01,.23),(.105,.11,.19),boot,sh)
        ring((x*.65,-.01,.35),.105,.11,lace,sh,.019)
        oval((x*.65,-.08,.087),(.115,.205,.085),boot,sh)
        oval((x*.65,-.095,.047),(.116,.203,.038),ink,sh)
        for k in range(3):
            z=.15+k*.053
            line([(x*.65-.052,-.113,z),(x*.65+.052,-.118,z+.018)],.012,lace,sh)
    for vs,fs,mat,bone in batches.values():
        data=bpy.data.meshes.new(name+' '+bone);data.from_pydata(vs,[],fs);data.update()
        obj=bpy.data.objects.new(name+' '+bone+' '+mat.name,data);bpy.context.collection.objects.link(obj)
        data.materials.append(mat)
        for p in data.polygons:p.use_smooth=True
        group=obj.vertex_groups.new(name=bone);group.add(list(range(len(data.vertices))),1,'REPLACE')
        obj.parent=rig;mod=obj.modifiers.new('Character rig','ARMATURE');mod.object=rig
    bpy.context.view_layer.objects.active=rig;rig.select_set(True)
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
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,name.lower()+'-detailed.glb'),export_format='GLB',
      export_animations=True,export_animation_mode='NLA_TRACKS',export_nla_strips=True,
      export_skins=True,export_materials='EXPORT',export_apply=False)
    # Open the editable file in the idle pose. Other clips remain in muted NLA tracks.
    for track in rig.animation_data.nla_tracks:track.mute=True
    idle=next(t for t in rig.animation_data.nla_tracks if t.name=='Idle')
    rig.animation_data.action=idle.strips[0].action
    bpy.context.scene.frame_set(1)
    bpy.context.preferences.filepaths.save_version=0
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.shading.type='MATERIAL'
                view.region_3d.view_location=(0,0,1.18)
                view.region_3d.view_distance=4.2
                view.region_3d.view_rotation=Vector((0,1,-.12)).to_track_quat('-Z','Y')

    blend_dir=os.path.abspath('scripts/blender/models')
    os.makedirs(blend_dir,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(blend_dir,name.lower()+'.blend'))

for name,cat in [('Lumi',False),('Nori',True)]:create(name,cat)
