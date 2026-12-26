"""Build reference-textured, rigged 3D relief models from the supplied chibi sheet.
Run with Blender Python plus numpy, scipy and Pillow on its Python path.
"""
import bpy, os, math
from PIL import Image
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter
from mathutils import Vector

root = os.path.dirname(os.path.abspath(__file__))
source = Image.open(os.path.join(root, 'assets', 'chibi-reference.png')).convert('RGBA')
out = os.path.abspath('public/office-models')
os.makedirs(out, exist_ok=True)
N = 112
poses=[]
for row,name in enumerate(['lumi','nori']):
    for pose,file in [('idle',str(row*3)),('walk',str(row*3+1)),('type-front',str(row*3+2)),
                      ('run-back','run-back-'+str(row)),('type-back','working-back-'+str(row))]:
        poses.append((row,name,pose,os.path.abspath('public/office-characters/'+file+'.webp')))
for row, name, pose, imagefile in poses:
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    tile = Image.open(imagefile).convert('RGBA')
    texpath = os.path.join(out, name+'-'+pose+'.png')
    tile.save(texpath)
    rgba = np.asarray(tile.resize((N+1,N+1), Image.Resampling.LANCZOS))
    alpha = rgba[:,:,3]/255.
    mask = alpha > .20
    dist = gaussian_filter(distance_transform_edt(mask), 1.3)
    # Round the silhouette into a continuous convex surface.
    depth = .018 + .31*np.sqrt(np.clip(dist/32,0,1))
    depth += .07*np.exp(-((np.arange(N+1)[:,None]/N-.28)/.17)**2)*np.clip(dist/20,0,1)
    verts=[]; uv=[]; faces=[]; mats=[]; ids={}
    def vertex(x,y,back):
        k=(x,y,back)
        if k in ids:return ids[k]
        u=x/N; v=y/N
        d=float(depth[min(N,y),min(N,x)])
        co=((u-.5)*2.5, d*.9 if back else -d, (1-v)*2.5)
        ids[k]=len(verts);verts.append(co);uv.append((u,1-v))
        return ids[k]
    occupied=np.zeros((N,N),dtype=bool)
    for y in range(N):
        for x in range(N):
            occupied[y,x]=float(alpha[y:y+2,x:x+2].mean())>.20
    def face(points, material):
        faces.append([vertex(*p) for p in points]);mats.append(material)
    for y in range(N):
        for x in range(N):
            if not occupied[y,x]:continue
            # Blender front is negative Y.
            face([(x,y,False),(x,y+1,False),(x+1,y+1,False),(x+1,y,False)],0)
            face([(x+1,y,True),(x+1,y+1,True),(x,y+1,True),(x,y,True)],1)
            for nx,ny,ends in [
                (x-1,y,[(x,y),(x,y+1)]),(x+1,y,[(x+1,y+1),(x+1,y)]),
                (x,y-1,[(x+1,y),(x,y)]),(x,y+1,[(x,y+1),(x+1,y+1)])]:
                if nx<0 or ny<0 or nx>=N or ny>=N or not occupied[ny,nx]:
                    (a,b),(c,d)=ends
                    face([(a,b,False),(c,d,False),(c,d,True),(a,b,True)],1)
    data=bpy.data.meshes.new(name+' sculpted surface');data.from_pydata(verts,[],faces);data.update()
    obj=bpy.data.objects.new(name+' reference relief',data);bpy.context.collection.objects.link(obj)
    image=bpy.data.images.load(texpath);image.pack()
    front=bpy.data.materials.new('Reference color');front.use_nodes=True
    bs=front.node_tree.nodes.get('Principled BSDF')
    tex=front.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image
    bs.inputs['Base Color'].default_value=(.012,.012,.012,1)
    front.node_tree.links.new(tex.outputs['Color'],bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value=.95
    bs.inputs['Roughness'].default_value=.9
    back=bpy.data.materials.new('Sculpted hair backing');back.diffuse_color=(.08,.06,.16,1) if row else (.69,.56,.87,1)
    back.use_nodes=True;back.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=back.diffuse_color
    data.materials.append(front);data.materials.append(back)
    layer=data.uv_layers.new(name='Reference UV')
    for p,mi in zip(data.polygons,mats):
        p.material_index=mi;p.use_smooth=True
        for li in p.loop_indices:layer.data[li].uv=uv[data.loops[li].vertex_index]
    bpy.ops.object.select_all(action='DESELECT')
    arm=bpy.data.armatures.new(name+' rig');rig=bpy.data.objects.new(name+' rig',arm)
    bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for bone,h,t,parent in [
        ('root',(0,0,0),(0,0,.25),None),
        ('body',(0,0,.55),(0,0,1.3),'root'),
        ('head',(0,0,1.3),(0,0,2.2),'body'),
        ('hand.L',(-.4,0,1.15),(-.4,-.1,.9),'body'),
        ('hand.R',(.4,0,1.15),(.4,-.1,.9),'body'),
        ('legs',(0,0,.55),(0,0,.15),'body')]:
        b=arm.edit_bones.new(bone);b.head=h;b.tail=t
        if parent:b.parent=arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    groups={n:obj.vertex_groups.new(name=n) for n in ['body','head','hand.L','hand.R','legs']}
    for v in data.vertices:
        x,_,z=v.co
        head=max(0,min(1,(z-1.25)/.30))
        legs=max(0,min(1,(.65-z)/.22))
        hands=max(0,1-abs(z-.99)/.23)*max(0,1-abs(x)/.60)*.45
        weights={'head':head,'legs':legs,'hand.L':hands if x<0 else 0,'hand.R':hands if x>=0 else 0}
        weights['body']=max(0,1-sum(weights.values()))
        total=sum(weights.values()) or 1
        for n,w in weights.items():
            if w>0:groups[n].add([v.index],w/total,'REPLACE')
    obj.parent=rig;mod=obj.modifiers.new('Rig','ARMATURE');mod.object=rig
    rig.animation_data_create()
    action=bpy.data.actions.new('Pose motion');rig.animation_data.action=action
    for frame,phase in [(1,0),(15,1),(30,0),(45,-1),(60,0)]:
        rotations={'head':(0,0,phase*.035)}
        if pose in ['walk','run-back']:
            rotations.update({'body':(phase*.025,0,0),'legs':(phase*.045,0,0),
                              'hand.L':(-phase*.08,0,0),'hand.R':(phase*.08,0,0)})
        elif pose.startswith('type-'):
            rotations.update({'head':(-.08+phase*.015,0,0),
                              'hand.L':(phase*.08,0,0),'hand.R':(-phase*.08,0,0)})
        for bone,rotation in rotations.items():
            b=rig.pose.bones[bone];b.rotation_mode='XYZ';b.rotation_euler=rotation
            b.keyframe_insert(data_path='rotation_euler',frame=frame)
    rig.animation_data.action=None
    track=rig.animation_data.nla_tracks.new();track.name='Pose motion';track.strips.new('Pose motion',1,action)
    bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);obj.select_set(True)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(out,name+'-'+pose+'.glb'),export_format='GLB',
        use_selection=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_nla_strips=True,export_skins=True)
