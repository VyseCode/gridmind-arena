"""Lumi: articulated, closed 3D components with reference-painted front surfaces.

Run from the repository root with Blender 5, numpy, scipy and Pillow available.
All dimensions below are in source-art pixels. Depth is an inferred 3D design.
"""
import bpy, os, math
import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates, gaussian_filter
from mathutils import Vector
from math import sin,cos,pi

ROOT=os.path.abspath('.')
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.context.preferences.filepaths.save_version=0
S=2.5/512
def xyz(x,d,y):return ((x-256)*S,d*S,(512-y)*S)
def rgbhex(h):return np.array([int(h[i:i+2],16) for i in (0,2,4)],dtype=float)
source=np.asarray(Image.open('public/office-models/lumi-idle.png').convert('RGBA')).astype(float)
# Masks identify visible areas of the front artwork for each component.
polys={
 'face':[(170,94),(210,74),(298,79),(340,98),(339,154),(320,184),(287,199),(227,199),(190,184),(176,158)],
 'hair':[(80,0),(445,0),(455,460),(107,460),(80,395)],
 'horn':[(142,0),(374,0),(375,100),(147,100)],
 'bodice':[(216,191),(294,191),(305,272),(281,287),(211,277),(207,222)],
 'sleeve':[(185,193),(229,194),(231,236),(206,249),(185,234),(284,194),(327,198),(331,233),(303,248),(285,229)],
 'arm':[(199,229),(218,235),(195,278),(184,303),(171,319),(145,330),(140,313),(162,295),
        (176,273),(189,244),(297,235),(317,229),(334,265),(350,293),(372,308),(381,325),(358,332),(329,305),(312,275)],
 'skirt':[(211,264),(295,264),(330,290),(359,323),(389,359),(404,411),(387,452),(333,460),
          (181,460),(131,451),(116,412),(133,360),(155,326),(192,288)],
 'leg':[(219,345),(261,345),(261,416),(212,421),(270,345),(308,347),(319,419),(267,420)],
 'boot':[(211,402),(253,402),(258,504),(205,504),(273,402),(312,402),(321,504),(268,504)],
 'rearhair':[], 'sole':[], 'lace':[], 'ribbon':[], 'cuff':[(170,279),(194,279),(190,302),(164,306),(318,279),(342,279),(350,307),(324,301)],
 'ornament':[(300,63),(355,63),(362,153),(310,154)],
 'plain':[]}
masks={}
for key,poly in polys.items():
 im=Image.new('L',(512,512))
 if key in ('arm','sleeve','leg','boot'):
  d=ImageDraw.Draw(im)
  # Separate left and right polygons.
  if key=='arm':
   d.polygon(poly[:9],fill=255);d.polygon(poly[9:],fill=255)
  elif key=='sleeve':
   d.polygon(poly[:5],fill=255);d.polygon(poly[5:],fill=255)
  else:d.polygon(poly[:4],fill=255);d.polygon(poly[4:],fill=255)
 elif poly:ImageDraw.Draw(im).polygon(poly,fill=255)
 masks[key]=gaussian_filter(np.asarray(im).astype(float)/255,2)
# Hair should never borrow the face, hands or dress from the front painting.
hairmask=masks['hair'].copy()
for k in ['face','bodice','sleeve','arm','skirt','leg','boot','ornament']:
 hairmask*=1-masks[k]
# Restore the fringe above the face and the outer hair alongside the dress.
yy,xx=np.mgrid[0:512,0:512]
hairmask=np.maximum(hairmask,((yy<114)&(xx>140)&(xx<370)).astype(float))
masks['hair']=hairmask
colors={'face':'efc6bc','hair':'c5a9e5','horn':'e3c9f0','bodice':'c3a4dd','sleeve':'e4cef0',
        'arm':'efc6bc','skirt':'b797d1','leg':'efc6bc','boot':'c3a7dd',
        'ornament':'e2c7ed','plain':'c5a9e5','rearhair':'c5a9e5','sole':'947ab2','cuff':'e4cef0','lace':'ead5f0','ribbon':'af8bce'}
# An atlas is painted in cylindrical UV space. Artwork is sampled only on
# forward-facing surfaces; sides and backs receive continuous material color.
T=384;GRID=8
atlas=np.zeros((T*GRID,T*GRID,3),dtype=np.uint8)
tile_count=0
tile_cache={}
def atlas_texture(fn,category):
 global tile_count
 if category in tile_cache:return tile_cache[category]
 tile=tile_count;tile_count+=1
 if tile_count>GRID*GRID:raise ValueError('Atlas full')
 row,col=divmod(tile,GRID)
 u=(np.arange(T)+.5)/T;t=(np.arange(T)+.5)/T
 U,V=np.meshgrid(u,t)
 ang=(U-.5)*2*pi
 X,D,Y=fn(V,ang)
 X=np.broadcast_to(X,U.shape);Y=np.broadcast_to(Y,U.shape)
 coord=[Y.ravel(),X.ravel()]
 sample=np.stack([map_coordinates(source[:,:,c],coord,order=1,mode='nearest').reshape(U.shape)
                  for c in range(4)],axis=-1)
 mask=map_coordinates(masks[category],coord,order=1,mode='constant').reshape(U.shape)
 forward=np.clip((np.cos(ang)-.16)/.56,0,1)
 forward=forward*forward*(3-2*forward)
 mix=forward*mask*np.clip(sample[:,:,3]/245,0,1)
 base=rgbhex(colors[category])
 # Silk highlights on the backs and sides follow each individual lock.
 shade=1+.065*np.cos(ang*5+V*4)+.025*np.cos(ang*11-V*3)
 if category in ('hair','rearhair'):
  shade=.94+.15*np.cos(ang*5+V*3)+.065*np.cos(ang*12-V*4)
 elif category not in ('horn','skirt'):shade=1+.025*np.cos(ang*3)
 bg=np.clip(base[None,None,:]*shade[:,:,None],0,255)
 out=bg*(1-mix[:,:,None])+sample[:,:,:3]*mix[:,:,None]
 # Blender UV v=0 is the image bottom. The ring parameter increases downward.
 atlas[row*T:(row+1)*T,col*T:(col+1)*T]=np.uint8(np.clip(out,0,255))
 if category in ('rearhair','sole','lace','ribbon'):tile_cache[category]=(row,col)
 return row,col

arm=bpy.data.armatures.new('Lumi sculpt skeleton');rig=bpy.data.objects.new('Lumi sculpt',arm)
bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
spec=[('root',256,510,256,485,None),('hips',256,300,256,263,'root'),
      ('spine',256,263,256,200,'hips'),('head',256,198,256,90,'spine')]
for side,s in [('L',-1),('R',1)]:
 spec += [(f'arm.{side}',256+s*40,215,256+s*66,260,'spine'),
          (f'fore.{side}',256+s*66,260,256+s*94,308,f'arm.{side}'),
          (f'leg.{side}',256+s*27,344,256+s*30,401,'hips'),
          (f'shin.{side}',256+s*30,401,256+s*30,494,f'leg.{side}')]
for name,x1,y1,x2,y2,parent in spec:
 b=arm.edit_bones.new(name);b.head=xyz(x1,0,y1);b.tail=xyz(x2,0,y2)
 if parent:b.parent=arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
mat=bpy.data.materials.new('Lumi | painted silk atlas');mat.use_nodes=True
p=mat.node_tree.nodes.get('Principled BSDF');p.inputs['Roughness'].default_value=.74
tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
mat.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color'])
mat.node_tree.links.new(tex.outputs['Color'],p.inputs['Emission Color'])
p.inputs['Emission Strength'].default_value=.08

def component(name,fn,category,bone,rows=40,cols=48,shell=False):
 row,col=atlas_texture(fn,category)
 vs=[];fs=[];uv=[]
 for i in range(rows+1):
  t=i/rows
  for j in range(cols+1):
   u=j/cols;ang=(u-.5)*2*pi
   x,d,y=fn(t,ang)
   vs.append(xyz(float(x),float(d),float(y)))
   uv.append(((col+(2+u*(T-4))/T)/GRID,1-(row+(2+t*(T-4))/T)/GRID))
 for i in range(rows):
  for j in range(cols):
   a=i*(cols+1)+j;b=a+cols+1
   fs.append((a,b,b+1,a+1))
 if shell:
  # A thin inner lining closes the fabric edges without filling the skirt.
  count=len(vs)
  for x,d,z in vs[:]:
   vs.append((x*.975,d*.975,z+.006))
  uv+=uv[:]
  fs += [tuple(count+k for k in reversed(f)) for f in fs[:]]
  for j in range(cols):
   fs.append((j,j+1,count+j+1,count+j))
   a=rows*(cols+1)+j
   fs.append((a,count+a,count+a+1,a+1))
 else:
  fs.append(tuple(range(cols,-1,-1)))
  fs.append(tuple(rows*(cols+1)+j for j in range(cols+1)))
 me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update()
 ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob);me.materials.append(mat)
 layer=me.uv_layers.new(name='Painted atlas')
 for poly in me.polygons:
  poly.use_smooth=True
  for li in poly.loop_indices:layer.data[li].uv=uv[me.loops[li].vertex_index]
 g=ob.vertex_groups.new(name=bone);g.add(list(range(len(vs))),1,'REPLACE')
 ob.parent=rig;mod=ob.modifiers.new('Lumi rig','ARMATURE');mod.object=rig

def loft(name,profile,cat,bone,pleat=0):
 # Profile rows are [image y, center x, x radius, depth center, depth radius].
 q=np.array(profile,dtype=float)
 it=[PchipInterpolator(q[:,0],q[:,i]) for i in range(1,5)]
 y0,y1=q[0,0],q[-1,0]
 def fn(t,a):
  y=y0+(y1-y0)*t;cx,rx,d,ry=[f(y) for f in it]
  ripple=1+pleat*np.cos(a*14)*(np.sin(pi*t)**2)
  return cx+rx*np.sin(a)*ripple,d-ry*np.cos(a)*ripple,y
 component(name,fn,cat,bone)
# Head and face have independent depth and an actual rounded profile.
loft('Face',[(85,256,4,-6,4),(98,256,54,-6,43),(126,256,76,-7,58),
 (152,256,75,-8,57),(173,256,59,-9,46),(188,256,34,-9,29),(195,256,2,-8,2)],'face','head')
loft('Back hair volume',[(31,256,2,15,2),(49,256,68,15,28),(83,256,100,19,39),
 (127,256,104,22,43),(172,256,94,23,40),(211,256,82,24,34),
 (256,256,89,25,30),(305,256,82,27,26),(352,256,65,28,22),
 (390,256,38,29,14),(410,256,2,29,2)],'hair','head')
# Cap above the face, separate from the fringe and the back mass.
loft('Crown hair',[(27,256,2,2,2),(39,256,52,2,29),(62,256,86,4,43),
 (89,256,100,6,48),(114,256,93,10,40),(135,256,69,17,28),(148,256,2,19,2)],'hair','head')
# Sweeping locks are closed elliptical volumes, tapering to curled tips.
for s in [-1,1]:
 def mirror(x):return 256+s*(x-256)
 for k in range(4):
  raw=[(48,208-k*4,3,0,3),(70,190-k*7,15,-20+k*3,12),
       (104,175-k*7,16,-27+k*6,14),(143,181-k*8,15,-27+k*7,13),
       (181,171-k*12,17,-20+k*8,14),(219,148-k*12,19,-8+k*9,14),
       (255,126-k*7,17,1+k*10,12),(279,128-k*7,9,5+k*10,8),
       (289,138-k*7,1,8+k*10,1)]
  prof=[(y,mirror(x),r,d,dep) for y,x,r,d,dep in raw]
  # Alternate locks continue down toward the skirt.
  if k>=2:
   prof=[(y+(k-1)*24*max(0,(y-130)/159),x,r,d+12,dep) for y,x,r,d,dep in prof]
  loft('Front curl %s %d'%(s,k),prof,'hair','head')
# Long rear locks fan out and curl independently around the skirt.
for k in range(11):
 x=151+k*21
 side=(x-256)/105
 wave=11*math.sin(k*1.8)
 loft('Rear silk lock %02d'%k,[
  (40,x*.50+256*.50,2,27,2),(73,x*.74+256*.26,15,46,12),
  (128,x*.88+256*.12,20,57,16),(187,x+wave*.4,22,61,19),
  (235,x+side*17+wave,23,56,19),(280,x+side*21-wave*.5,21,52,17),
  (321,x+side*15-wave,17,45,14),(351,x+side*5+wave,13,39,11),
  (370,x-side*5+wave,7,35,7),(381,x-side*9,1,31,1)],'rearhair','head')
# Outer curls continue down around the dress.
for s in [-1,1]:
 def m(x):return 256+s*(x-256)
 for k in range(2):
  z=k*14
  loft('Long outer curl %s %d'%(s,k),[
   (159,m(180-k*8),3,-4+k*12,3),(193,m(167-k*12),15,-8+k*12,14),
   (225,m(143-k*12),19,-6+k*12,16),(257,m(122-k*8),20,0+k*12,17),
   (287,m(111-k*4),18,5+k*12,15),(316,m(115-k*3),17,9+k*12,14),
   (343,m(130-k*3),15,12+k*12,12),(365,m(133-k*4),12,15+k*12,10),
   (384+z,m(121-k*4),7,16+k*12,7),(390+z,m(111-k*4),1,17+k*12,1)],
   'hair','head')
# Fringe sections; the reference painting is projected on each curved lock.
for k in range(6):
 x=185+k*26
 loft('Fringe %02d'%k,[(35,250+(x-250)*.3,2,-5,2),(55,250+(x-250)*.65,14,-22,12),
 (82,x,17,-37,14),(105,x+8,14,-44,12),(126+abs(k-2)*2,x+14,6,-42,6),
 (133+abs(k-2)*2,x+18,1,-38,1)],'hair','head')
# Horns and ornament.
for s in [-1,1]:
 def m(x):return 256+s*(x-256)
 loft('Curled horn '+str(s),[(2,m(225),1,0,1),(14,m(211),7,0,7),
   (29,m(199),13,-2,13),(46,m(187),17,-4,17),(62,m(183),15,-6,16),
   (75,m(187),5,-8,7)],'horn','head')
loft('Temple rose',[(65,336,2,-37,2),(72,334,13,-45,8),(84,333,15,-47,10),
                    (96,334,9,-46,7),(100,336,1,-43,1)],'ornament','head')
# Bodice, neck, sleeves and articulated arms.
loft('Neck',[(182,256,13,-5,13),(198,256,14,-5,13),(207,256,18,-4,15)],'face','spine')
loft('Bodice',[(195,256,24,-4,16),(209,256,42,-5,23),(233,256,37,-5,23),
 (256,256,32,-4,21),(274,256,43,-3,25)],'bodice','spine')
for s,side in [(1,'L'),(-1,'R')]:
 def m(x):return 256+s*(x-256)
 loft('Puff sleeve '+side,[(197,m(221),2,-5,2),(209,m(214),17,-7,17),
  (222,m(211),19,-8,19),(237,m(208),16,-9,17),(242,m(207),8,-9,10)],'sleeve','arm.'+side)
 loft('Upper arm '+side,[(227,m(211),8,-10,9),(242,m(205),11,-13,11),
  (260,m(193),11,-15,11),(270,m(188),9,-16,10)],'arm','arm.'+side)
 loft('Forearm '+side,[(257,m(195),8,-15,9),(270,m(187),10,-18,11),
  (287,m(178),9,-20,10),(302,m(169),8,-22,9)],'arm','fore.'+side)
 loft('Cuff '+side,[(280,m(180),9,-20,10),(285,m(177),14,-20,13),
  (295,m(173),13,-21,12),(300,m(170),8,-22,9)],'cuff','fore.'+side)
 loft('Hand '+side,[(295,m(173),7,-23,8),(305,m(162),14,-25,8),
  (315,m(156),14,-26,7),(323,m(154),5,-25,4),(325,m(153),1,-25,1)],'arm','fore.'+side)
# A flared skirt with a longer rear hem and modeled pleats.
for layer in range(3):
 top=263+layer*14;bottom=351+layer*48
 def skirtfn(t,a,layer=layer,top=top,bottom=bottom):
  front=(np.cos(a)+1)/2
  hem=bottom-front*(0 if layer==0 else 37 if layer==1 else 76)
  y=top+(hem-top)*t
  rx=(38+layer*4)+(44+layer*16)*t
  ry=(24+layer*3)+(20+layer*10)*t
  fold=1+(.018+.065*t)*np.cos(14*a+layer*.7)
  return 256+rx*np.sin(a)*fold, 1-ry*np.cos(a)*fold,y
 component('Pleated skirt layer %d'%layer,skirtfn,'skirt','hips',rows=32,cols=80,shell=True)
 def hemfn(t,a,fn=skirtfn):
  x,d,y=fn(np.ones_like(t),a)
  r=1+.014*np.sin(pi*t)
  return 256+(x-256)*r,d*r,y-3+5*t+1.2*np.cos(a*28)
 component('Lace edging %d'%layer,hemfn,'lace','hips',rows=5,cols=112,shell=True)

loft('Waist ribbon',[(260,256,34,-3,23),(265,256,39,-3,25),(274,256,41,-3,26)],'bodice','hips')
# Folded bow loops and hanging tails on the back of the dress.
for side in [-1,1]:
 def bx(x):return 256+side*(x-256)
 loft('Back bow loop '+str(side),[(254,bx(265),2,31,2),(258,bx(274),12,34,7),
  (265,bx(282),17,36,9),(272,bx(276),10,35,7),(275,bx(265),2,31,2)],'ribbon','hips')
 loft('Back ribbon tail '+str(side),[(268,bx(265),3,34,3),(281,bx(273),7,39,4),
  (300,bx(280),8,42,4),(314,bx(285),5,45,3),(319,bx(281),1,45,1)],'ribbon','hips')
 loft('Back boot ribbon '+str(side),[(407,bx(284),1,17,1),(412,bx(288),7,18,4),
  (417,bx(289),9,19,5),(422,bx(285),2,17,2)],'lace','shin.'+('R' if side>0 else 'L'))

for s,side in [(-1,'L'),(1,'R')]:
 x=256+s*29
 loft('Thigh '+side,[(335,x,14,0,14),(351,x,17,0,17),(378,x+s*2,16,0,16),
  (400,x+s*2,13,-1,13),(410,x+s*2,8,-1,8)],'leg','leg.'+side)
 loft('Boot '+side,[(400,x+s*2,13,-1,14),(407,x+s*2,20,-1,18),
  (419,x+s*2,18,-1,17),(451,x+s*2,16,-1,15),(470,x+s*2,17,-5,18),
  (482,x+s*2,21,-10,27),(494,x+s*2,19,-10,26),(499,x+s*2,5,-10,7)],'boot','shin.'+side)
 loft('Boot sole '+side,[(490,x+s*2,19,-10,26),(494,x+s*2,21,-10,27),
  (499,x+s*2,17,-10,23),(501,x+s*2,4,-10,6)],'sole','shin.'+side)

# Write the atlas once all components have been sampled.
path=os.path.join(ROOT,'scripts/blender/assets/lumi-sculpt-atlas.png')
Image.fromarray(atlas,'RGB').save(path)
tex.image=bpy.data.images.load(path);tex.image.pack()
# Existing office action names are retained.
def animate(label,frames):
 rig.animation_data_create();act=bpy.data.actions.new(label);rig.animation_data.action=act
 for f,values in frames:
  for n,r in values.items():
   b=rig.pose.bones[n];b.rotation_mode='XYZ';b.rotation_euler=r
   b.keyframe_insert(data_path='rotation_euler',frame=f,group=n)
 rig.animation_data.action=None
 track=rig.animation_data.nla_tracks.new();track.name=label;track.strips.new(label,1,act)
 for b in rig.pose.bones:b.rotation_euler=(0,0,0)
def gait(t,run=False):
 s=sin(t)*(.76 if run else .45)
 return {'leg.L':(s,0,0),'leg.R':(-s,0,0),
  'shin.L':(.06+.55*max(0,-cos(t))**2,0,0),'shin.R':(.06+.55*max(0,cos(t))**2,0,0),
  'arm.L':(-s,0,0),'arm.R':(s,0,0),'fore.L':(-.3,0,0),'fore.R':(-.3,0,0)}
animate('Idle',[(1,{'head':(0,0,0)}),(30,{'head':(.025,.02,0)}),(60,{'head':(0,0,0)})])
for label,n,run in [('Walk',24,False),('Run',16,True)]:
 animate(label,[(1+round(n*j/16),gait(2*pi*j/16,run)) for j in range(17)])
sit={'leg.L':(-1.15,0,0),'leg.R':(-1.15,0,0),'shin.L':(1.15,0,0),'shin.R':(1.15,0,0),
 'arm.L':(-.8,0,0),'arm.R':(-.8,0,0),'fore.L':(-.2,0,0),'fore.R':(-.2,0,0),'head':(.15,0,0)}
animate('Type',[(1+2*j,{**sit,'fore.L':(-.2-.1*sin(j*pi/4),0,0),
 'fore.R':(-.2+.1*sin(j*pi/4),0,0)}) for j in range(9)])
animate('Play',[(1,{'arm.L':(-.2,0,-.6),'head':(0,.12,0)}),
 (16,{'arm.L':(-.2,0,-1),'head':(0,-.12,0)}),(32,{'arm.L':(-.2,0,-.6),'head':(0,.12,0)})])
bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'public/office-models/lumi-idle-sculpt.glb'),
 export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS',
 export_nla_strips=True,export_skins=True,export_materials='EXPORT')
for tr in rig.animation_data.nla_tracks:tr.mute=True
rig.animation_data.action=next(t for t in rig.animation_data.nla_tracks if t.name=='Idle').strips[0].action
bpy.context.scene.frame_set(1)
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   v=area.spaces.active;v.shading.type='MATERIAL';v.region_3d.view_location=(0,0,1.25)
   v.region_3d.view_distance=4.6;v.region_3d.view_rotation=Vector((0,1,-.1)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'scripts/blender/models/lumi-idle-sculpt.blend'))
