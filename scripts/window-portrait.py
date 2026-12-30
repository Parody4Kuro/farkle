"""Rebuild the first table from the unmodified MPFB export (Blender 4.5)."""
import os, json, struct, math, hashlib, random
from pathlib import Path
import bpy
import numpy as np
from math import sin, cos, pi, exp
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'artifacts/art-source'
OUTPUT = ROOT / 'public/art/characters'
bpy.ops.wm.open_mainfile(filepath=os.environ.get('MARA_BASE', str(SOURCE/'mara.blend')))
objects = bpy.data.objects
rig = next(o for o in objects if o.type == 'ARMATURE')
body = objects['mara_skin']
assert 'blink' not in body.data.shape_keys.key_blocks, 'Start with the original MPFB export'
rng = random.Random(991)
# Recover any missing external maps from the matching original embedded GLB.
import tempfile
data=Path(os.environ.get('MARA_GLB', OUTPUT/'mara.glb')).read_bytes()
size=struct.unpack_from('<I',data,12)[0]
doc=json.loads(data[20:20+size])
with tempfile.TemporaryDirectory() as tmp:
    for image in doc['images']:
        view=doc['bufferViews'][image['bufferView']]
        start=28+size+view.get('byteOffset',0)
        name=image['name']+('.jpg' if image['mimeType']=='image/jpeg' else '.png')
        im=bpy.data.images.get(name)
        if not im: continue
        path=Path(tmp)/name
        path.write_bytes(data[start:start+view['byteLength']])
        im.filepath=str(path)
        im.reload()
        assert im.size[0]>1, name
        im.pack()
        im.filepath_raw='//textures/'+name

def activate(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True); bpy.context.view_layer.objects.active = obj

def material(name, color, rough=0.75, metal=0, texture=None):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = color
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    if texture and texture.exists():
        tex = mat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(texture), check_existing=True)
        tex.image.colorspace_settings.name = 'Non-Color'
        normal = mat.node_tree.nodes.new('ShaderNodeNormalMap'); normal.inputs['Strength'].default_value = 0.24
        mat.node_tree.links.new(tex.outputs['Color'], normal.inputs['Color'])
        mat.node_tree.links.new(normal.outputs['Normal'], bs.inputs['Normal'])
    return mat

def parent_bone(obj, rig, bone):
    # Preserve bind-space location when attaching an original accessory.
    obj.parent = rig
    group = obj.vertex_groups.new(name=bone); group.add(list(range(len(obj.data.vertices))), 1, 'REPLACE')
    modifier = obj.modifiers.new('Armature', 'ARMATURE'); modifier.object = rig

def sphere(name, center, scale, mat, rig=None, bone='head'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=center)
    obj = bpy.context.object; obj.name = name; obj.scale = scale
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.data.materials.append(mat)
    for p in obj.data.polygons: p.use_smooth = True
    if rig: parent_bone(obj, rig, bone)
    return obj

def strip(name, points, width, mat, rig, bone):
    curve = bpy.data.curves.new(name, 'CURVE'); curve.dimensions = '3D'; curve.bevel_depth = width; curve.bevel_resolution = 2
    spline = curve.splines.new('BEZIER'); spline.bezier_points.add(len(points) - 1)
    for p, pos in zip(spline.bezier_points, points): p.co = pos; p.handle_left_type = 'AUTO'; p.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new(name, curve); bpy.context.collection.objects.link(obj); activate(obj)
    bpy.ops.object.convert(target='MESH'); obj = bpy.context.object
    obj.data.materials.append(mat); parent_bone(obj, rig, bone)
    return obj

def normalize_gltf(path):
    # MPFB game-engine shaders wire image alpha even for opaque skin. Explicit
    # material modes prevent mouth/eye interior surfaces sorting over the face.
    data=path.read_bytes(); length=struct.unpack_from('<I',data,12)[0]
    model=json.loads(data[20:20+length])
    for mat in model.get('materials',[]):
        name=mat.get('name','')
        if '.body' in name:
            mat['alphaMode']='OPAQUE';mat['doubleSided']=False
        elif any(tag in name for tag in ['braid','short','bob','eyebrow']):
            mat['alphaMode']='MASK';mat['alphaCutoff']=0.45;mat['doubleSided']=True
    raw=json.dumps(model,separators=(',',':')).encode();raw+=b' '*((-len(raw))%4)
    tail=data[20+length:]
    path.write_bytes(struct.pack('<III',0x46546c67,2,20+len(raw)+len(tail))+struct.pack('<II',len(raw),0x4e4f534a)+raw+tail)

# Keep the old expression deltas while changing the neutral cheekbones, jaw,
# nasal bridge and lips. Coordinates are bind-space metres, facing -Y.
for k in body.data.shape_keys.key_blocks:
    for pt in k.data:
        x,y,z=pt.co
        if z<1.37 or y>-.07: continue
        a=abs(x)
        def falloff(cx,cz,w,h):
            return exp(-((a-cx)/w)**2-((z-cz)/h)**2)
        pt.co.x *= 1-.07*falloff(.045,1.403,.035,.031)+.035*falloff(.048,1.45,.018,.018)
        pt.co.y -= .0035*falloff(.042,1.45,.022,.013)+.002*falloff(.012,1.413,.018,.012)
        pt.co.y += .003*falloff(0,1.446,.013,.014)
        pt.co.z += .002*falloff(.022,1.414,.01,.009)
blink=body.shape_key_add(name='blink',from_mix=False)
for p in blink.data:
    x,y,z=p.co
    d=abs(x)-.029
    if abs(d)<.015 and y<-.121 and abs(z-1.474)<.012:
        w=min(1,(.015-abs(d))/.004)*min(1,(.012-abs(z-1.474))/.006)
        p.co.z += (1.4724+10*d*d-z)*w
        p.co.y -= .0028*w

# Fine pores and sebum variation packed in the source, sampled on skin UVs.
skin=bpy.data.materials['mara_skin.body']
nodes=skin.node_tree.nodes
bs=nodes['Principled BSDF']
gen=np.random.default_rng(218)
noise=gen.standard_normal((512,512))
def packed(name,channels):
    im=bpy.data.images.new(name,512,512,alpha=False)
    im.colorspace_settings.name='Non-Color'
    im.pixels.foreach_set(np.stack([*channels,np.ones_like(noise)],axis=-1).clip(0,1).astype('f').ravel())
    im.pack()
    node=nodes.new('ShaderNodeTexImage')
    node.image=im
    return node.outputs[0]
norm=nodes.new('ShaderNodeNormalMap')
norm.inputs['Strength'].default_value=.29
skin.node_tree.links.new(packed('Pores',[.5+.07*noise,.5+.07*np.roll(noise,1,0),.99+noise*0]),norm.inputs[1])
skin.node_tree.links.new(norm.outputs[0],bs.inputs['Normal'])
rough=.59+.065*noise+.055*np.repeat(np.repeat(gen.standard_normal((64,64)),8,0),8,1)
skin.node_tree.links.new(packed('Skin sheen',[rough]*3),bs.inputs['Roughness'])
eyes=bpy.data.materials['mara_skin.high-poly'].node_tree.nodes['Principled BSDF']
eyes.inputs['Roughness'].default_value=.17
hair=objects['mara_hair']
for v in hair.data.vertices:
    x,y,z=v.co
    if z>1.43:
        v.co.x*=1.045+.02*sin(z*83)
        v.co.z+=.007*exp(-((x+.03)/.054)**2)*min(1,(z-1.43)/.07)
        if y<-.1: v.co.z+=.006
# Replace the sparse eyebrow cards with tapered curves, add temple wisps.
bpy.data.objects.remove(objects['mara_eyebrows'],do_unlink=True)
umber=material('Umber',(.028,.012,.006,1),.64)
chestnut=material('Chestnut',(.066,.03,.014,1),.48)
gold=bpy.data.materials['Aged brass']
for side in [-1,1]:
    for i in range(4):
        brow=strip('Brow',[(side*x,y,z+i*.00087*(1-abs(x-.023)*29)) for x,y,z in [(.014,-.144,1.484),(.026,-.145,1.488),(.038,-.139,1.489),(.051,-.125,1.484)]],.0006,chestnut,rig,'head')
    for i in range(9):
        d=rng.uniform(-.004,.004)
        strip('Temple curl',[(side*.048,-.112,1.549),(side*(.066+d),-.099,1.492+d),(side*(.071+d),-.088,1.452),(side*(.068+d),-.089,1.423+d*3)],rng.uniform(.00023,.0008),chestnut if i%3==0 else umber,rig,'head')
    # A narrow copper fillet follows the crown and holds the side braid.
    strip('Fillet',[(side*.081,-.078,1.462),(side*.082,-.091,1.524),(side*.064,-.089,1.57),(side*.035,-.081,1.592),(0,-.080,1.597)],.0024,gold,rig,'head')
    # Hammered hoop and drop.
    strip('Hoop',[(side*(.077+.006*cos(t*pi/8)),-.055,1.424+.011*sin(t*pi/8)) for t in range(17)],.00125,gold,rig,'head')
    sphere('Amber drop',(side*.077,-.055,1.410),(.004,.004,.007),gold,rig)
coat=objects['mara_tailored_coat']
for v in coat.data.vertices:
    x,y,z=v.co
    if abs(x)<.185:
        v.co.z+=.005*max(0,min(1,(z-1.22)/.07))
    v.co+=v.normal*(.0034*sin(142*z+45*x+51*y)*sin(36*x+29*y)+.005)
wool=bpy.data.materials['mara_woven_wool']
wool.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.032,.107,.075,1)
for name in ['Stitched lapel','Stitched lapel.001','Linen merchant coif','Standing wool collar','Soft stitched collar']:
    bpy.data.objects.remove(objects[name],do_unlink=True)
# Scalloped riding mantle with two rows of woven edging. Each row is an
# elliptical section running out over the shoulders from the neck.
def mantle(t,r):
    pleat=.004*sin(22*t+r*2)*r+.002*sin(35*t-r*4)
    return ((.066+.179*r+pleat)*sin(t),-.021-(.066+.154*r+pleat)*cos(t),1.357-.119*r**1.65-.033*r*cos(2*t)-.008*sin(8*t)*r)
verts=[]; faces=[]
for row in range(17):
    for i in range(144):
        verts.append(mantle(i*pi/72,row/16))
        if row:
            j=(row-1)*144+i
            n=(row-1)*144+(i+1)%144
            faces.append((j,j+144,n+144,n))
mesh=bpy.data.meshes.new('Gathered mantle')
mesh.from_pydata(verts,[],faces); mesh.update()
obj=bpy.data.objects.new('Mantle',mesh);bpy.context.collection.objects.link(obj)
parent_bone(obj,rig,'spine_03')
for p in mesh.polygons:p.use_smooth=True
uv=mesh.uv_layers.new()
for poly in mesh.polygons:
    for li in poly.loop_indices:
        idx=mesh.loops[li].vertex_index
        u=idx%144
        uv.data[li].uv=((144 if u==0 and poly.index%144==143 else u)/36,idx//144/16)
spruce=material('Spruce wool',(.018,.068,.048,1),.94)
tex=spruce.node_tree.nodes.new('ShaderNodeTexImage')
tex.image=bpy.data.images['fabric-normal.jpg']
normal=spruce.node_tree.nodes.new('ShaderNodeNormalMap')
normal.inputs['Strength'].default_value=.85
spruce.node_tree.links.new(tex.outputs[0],normal.inputs[1])
spruce.node_tree.links.new(normal.outputs[0],spruce.node_tree.nodes['Principled BSDF'].inputs['Normal'])
# Variable dyed fibres. The weave is mapped around the gathered garment.
weave=bpy.data.images.new('Moss herringbone',512,512,alpha=False)
Y,X=np.mgrid[:512,:512]
fibre=.85+.08*np.sin((X+abs(Y%32-16))*pi/3.2)+.055*np.cos(Y*pi/2)+.11*noise
weave.pixels.foreach_set(np.stack([.13*fibre,.285*fibre,.218*fibre,0*noise+1],axis=-1).clip(0,1).astype('f').ravel())
weave.pack()
dye=spruce.node_tree.nodes.new('ShaderNodeTexImage')
dye.image=weave
spruce.node_tree.links.new(dye.outputs[0],spruce.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
mesh.materials.append(spruce)
edge=material('Ochre thread',(.37,.188,.059,1),.74)
for row in [0,1]:
    strip('Braid',[mantle(i*pi/36,row) for i in range(73)],.0026,edge,rig,'spine_03')
for side in [-1,1]:
    strip('Coin chain',[(side*.115,-.173,1.274),(side*.065,-.226,1.252),(0,-.254,1.242)],.0017,gold,rig,'spine_03')
sphere('First copper',(0,-.254,1.223),(.022,.004,.022),gold,rig,'spine_03')
strip('Coin rim',[(.018*sin(t*pi/12),-.257,1.223+.018*cos(t*pi/12)) for t in range(25)],.0015,edge,rig,'spine_03')
strip('Merchant mark',[(0,-.258,1.236),(.009,-.258,1.223),(0,-.258,1.211),(-.009,-.258,1.223),(0,-.258,1.236)],.0016,umber,rig,'spine_03')
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'mara.blend'),compress=True)
target=OUTPUT/'mara.glb'
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS',export_skins=True,export_morph=True,export_yup=True,export_apply=False,export_extras=True)
normalize_gltf(target)
meta=SOURCE/'mara.json'
record=json.loads(meta.read_text())
record.update(blender=bpy.app.version_string,triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH'))
meta.write_text(json.dumps(record,indent=2)+'\n')
manifest_path=SOURCE/'manifest.json'
manifest=json.loads(manifest_path.read_text())
for f in manifest['files']:
    path=ROOT/f['file']
    f.update(bytes=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest())
manifest_path.write_text(json.dumps(manifest,indent=2)+'\n')
