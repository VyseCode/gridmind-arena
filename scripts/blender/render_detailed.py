import bpy,os
from mathutils import Vector
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for name,x in [('lumi',-1.05),('nori',1.05)]:
 before=set(bpy.data.objects)
 bpy.ops.import_scene.gltf(filepath=os.path.abspath('public/office-models/'+name+'-detailed.glb'))
 for o in set(bpy.data.objects)-before:
  if o.parent is None:o.location.x+=x
  if o.type=='ARMATURE':
   o.animation_data_clear()
   for p in o.pose.bones:p.matrix_basis.identity()
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.mesh.primitive_plane_add(size=200)
m=bpy.data.materials.new('Floor');m.diffuse_color=(.23,.18,.32,1);bpy.context.object.data.materials.append(m)
for loc,power,size in [((0,-4,6),800,5),((-4,1,4),600,4),((4,2,4),700,4)]:
 bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object;l.data.energy=power;l.data.shape='DISK';l.data.size=size;aim(l,(0,0,1.2))
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=4.6;bpy.context.scene.camera=cam
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=32;s.cycles.use_denoising=True
s.world.color=(.3,.3,.3);s.view_settings.view_transform='AgX'
s.render.resolution_x=1100;s.render.resolution_y=660;s.render.resolution_percentage=100
for label,loc in [('front',(0,-7,2.4)),('side',(4,-6,2.8)),('back',(0,7,2.4))]:
 cam.location=loc;aim(cam,(0,0,1.18));s.render.filepath=os.path.abspath('scripts/blender/previews/'+label+'.png');bpy.ops.render.render(write_still=True)
