import bpy,os
from mathutils import Vector
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('public/office-models/lumi-idle-sculpt.glb'))
for o in bpy.context.scene.objects:
 if o.type=='ARMATURE':
  o.animation_data_clear()
  for p in o.pose.bones:p.matrix_basis.identity()
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.mesh.primitive_plane_add(size=200)
m=bpy.data.materials.new('Floor');m.diffuse_color=(.21,.17,.28,1);bpy.context.object.data.materials.append(m)
for loc,power,size in [((0,-4,6),500,5),((-4,1,4),400,4),((4,2,4),500,4)]:
 bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object;l.data.energy=power;l.data.shape='DISK';l.data.size=size;aim(l,(0,0,1.25))
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=3.25;bpy.context.scene.camera=cam
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=32;s.cycles.use_denoising=True
s.world.color=(.3,.3,.3);s.view_settings.view_transform='AgX'
s.render.resolution_x=800;s.render.resolution_y=900;s.render.resolution_percentage=100
for label,loc in [('front',(0,-7,2.5)),('side',(6,-3,2.5)),('back',(0,7,2.5))]:
 cam.location=loc;aim(cam,(0,0,1.25));s.render.filepath=os.path.abspath('scripts/blender/previews/lumi-sculpt-'+label+'.png');bpy.ops.render.render(write_still=True)
