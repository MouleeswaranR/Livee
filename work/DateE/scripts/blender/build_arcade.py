"""DateE 03. Run with Blender --background --factory-startup --python-exit-code 1 --python scripts/blender/build_arcade.py"""
from pathlib import Path
from math import sin, cos, tau
import sys
import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'desktop-assets/models/arcade'
OUT.mkdir(parents=True, exist_ok=True)
assert bpy.app.background, 'Use a separate background process'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
bpy.context.preferences.filepaths.save_version = 0

# Design coordinates are in metres, +Y up and +Z towards the pavement.
def xyz(x, y, z):
    return Vector((x, -z, y))

palette = dict(paving='dfba95',plaster='f7d799', trim='fff1cf', timber='673528', oak='bd713d',
               paint='236854', stripe='bd4537', tile='ae4427', iron='302d37',
               brass='e1a249', glass='345361', glow='ffbe61', leaf='417340',
               flower='ff836c', stone='b68b72', cloth='9b4554', skin='c8845e')
mats = {}
for key, color in palette.items():
    m = bpy.data.materials.new('Arc_' + key)
    m.use_nodes = True
    bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    rgb = tuple(((int(color[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4)) + (1,)
    m.diffuse_color = bs.inputs['Base Color'].default_value = rgb
    bs.inputs['Roughness'].default_value = dict(glass=.23, iron=.38, brass=.3).get(key,.74)
    bs.inputs['Metallic'].default_value = dict(iron=.65, brass=.7).get(key,0)
    if key == 'glow':
        bs.inputs['Emission Color'].default_value = rgb
        bs.inputs['Emission Strength'].default_value = .65
    mats[key] = m

def begin(name, w, h, d, role='solid'):
    global part, bm, colors, bounds
    part, bounds = name, (w,h,d,role)
    bm, colors = bmesh.new(), []

def shape(key, x,y,z, w,h,d, angle=0, roundness=0):
    m = mats[key]
    if m not in colors:
        colors.append(m)
    op = bmesh.ops
    if roundness:
        verts = op.create_uvsphere(bm, u_segments=roundness, v_segments=6 if close else 4, radius=.5)['verts']
    else:
        verts = op.create_cube(bm, size=1)['verts']
    for v in verts:
        v.co.x *= w
        v.co.y *= d
        v.co.z *= h
        a,b = v.co.z,-v.co.y
        v.co.z, v.co.y = a*cos(angle)-b*sin(angle), -a*sin(angle)-b*cos(angle)
        v.co += xyz(x,y,z)
        for f in v.link_faces:
            f.material_index = colors.index(m)

def pin(parent, label, x,y,z):
    o = bpy.data.objects.new(parent.name+'__'+label, None)
    scene.collection.objects.link(o)
    o.parent = parent
    o.location = xyz(x,y,z)
    o.empty_display_size = .09
    o['socket'] = label
    return o

def finish(**anchors):
    name = prefix+part
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    assert all(e.is_manifold for e in bm.edges), name
    assert all(f.calc_area()>0 for f in bm.faces), name
    # Bevel once on each library mesh. Linked instances keep sharing its GLB buffers.
    if close and part not in ('Flowers','Buns','Avatar','Roof','Awning','Lamp','ChairCafe','Walkway'):
        bmesh.ops.bevel(bm, geom=list(bm.edges),offset=.009,segments=1,affect='EDGES',clamp_overlap=True)
        bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for m in colors:
        mesh.materials.append(m)
    uv = mesh.uv_layers.new(name='Metres')
    for f in mesh.polygons:
        n = max(range(3), key=lambda i: abs(f.normal[i]))
        a,b = ((1,2),(0,2),(0,1))[n]
        for j in f.loop_indices:
            p = mesh.vertices[mesh.loops[j].vertex_index].co
            uv.data[j].uv = p[a],p[b]
    o = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(o)
    o['part'] = part
    w,h,d,role = bounds
    o['collider'] = role
    o['size_m'] = [float(w),float(h),float(d)]
    # Snap sockets stay independent of the visual geometry.
    if w == 3.2:
        anchors.update(left=(-1.6,0,0), right=(1.6,0,0))
    for label,p in anchors.items():
        pin(o,label,*p)
    o.location = xyz((len(parts)%6)*5,0,-(len(parts)//6)*5.6-offset)
    parts.append(o)
    return o

def export(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
        for child in o.children:
            child.select_set(True)
    bpy.context.view_layer.update()
    path = OUT/(name+'.glb')
    result = bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',
        use_selection=True,export_extras=True,export_yup=True,export_apply=False,
        export_cameras=False,export_lights=False)
    assert 'FINISHED' in result and path.read_bytes()[:4]==b'glTF'
    print('ARCADE',name,len(objects),path.stat().st_size)

def essentials():
    begin('Doorway', 3.2,3.6,.34,'portal')
    for s in (-1,1):
        shape('plaster',s*1.15,1.8,0,.9,3.6,.24)
        shape('paint',s*.68,1.21,.14,.12,2.42,.15)
        shape('stone',s*1.16,.19,.035,.88,.38,.29)
    shape('plaster',0,3,0,1.4,1.2,.24)
    shape('paint',0,2.45,.14,1.52,.14,.18)
    shape('oak',0,2.62,.12,1.62,.09,.22)
    finish(hinge=(-.61,.01,.085),entry=(0,0,.6),sign=(0,3.07,.34))
    begin('Door',1.22,2.36,.115,'swing')
    shape('paint',.61,1.18,0,1.21,2.36,.08)
    shape('glass',.61,1.53,.048,.97,1.38,.022)
    shape('timber',.61,.42,.05,.98,.52,.025)
    shape('stripe',.61,.42,.068,.89,.435,.022)
    if not far:
        for x in (.44,.78):
            shape('oak',x,1.53,.076,.04,1.39,.047)
        for y in (.82,1.26,1.74,2.22):
            shape('oak',.61,y,.076,.99,.045,.047)
        shape('brass',1.1,1,.11,.072,.3,.115)
    finish(handle=(1.1,1,.18))
    for style in ('Chair','ChairCafe'):
        begin(style,.54,.98,.53,'seat')
        shape('oak',0,.41,0,.52,.08,.5)
        for s in (-1,1):
            for t in (-1,1):
                shape('timber',s*.215,.21,t*.2,.056,.42,.056)
            shape('timber',s*.215,.68,-.2,.052,.58,.06)
        if style=='Chair':
            for y in (.7,.84,.96):
                shape('oak',0,y,-.2,.49,.075,.06)
        else:
            shape('cloth',0,.79,-.2,.49,.36,.086,0,12)
            shape('brass',0,.99,-.2,.53,.05,.055)
        finish(seat=(0,.45,0))

parts, prefix, offset, close, far = [], 'Fit_', 0, True, False
essentials()
begin('Avatar',.55,1.76,.32,'reference')
for s in (-1,1):
    shape('glass',s*.115,.43,0,.18,.86,.21)
    shape('iron',s*.115,.065,.043,.19,.13,.3)
    shape('cloth',s*.244,1.12,0,.14,.59,.18,0,12)
shape('cloth',0,1.13,0,.5,.77,.36,0,16)
shape('skin',0,1.575,0,.33,.37,.31,0,16)
shape('timber',0,1.693,-.02,.355,.14,.31,0,16)
for s in (-1,1):
    shape('iron',s*.064,1.59,.145,.028,.033,.03,0,8)
finish(hip=(0,.85,0))
for o,p in zip(parts,[(0,0,0),(-.61,.01,.085),(1.1,0,.8),(-1.1,0,.8),(0,0,.68)]):
    o.location = xyz(*p)
# Neutral seated mannequin. Feet rest at zero and the contact plane is 45 cm.
begin('Sitter',.55,1.38,.72,'reference')
for s in (-1,1):
    shape('glass',s*.107,.54,.15,.17,.18,.49)
    shape('glass',s*.107,.26,.34,.17,.47,.17)
    shape('iron',s*.107,.057,.402,.17,.114,.28)
    shape('cloth',s*.24,.8,0,.139,.48,.17,0,12)
shape('cloth',0,.84,0,.46,.64,.31,0,16)
shape('skin',0,1.215,0,.33,.36,.31,0,16)
shape('timber',0,1.32,-.02,.36,.16,.32,0,16)
sitter=finish(hip=(0,.45,0))
sitter.location=parts[2].location.copy()
export('fit',parts)
if '--fit-only' in sys.argv:
    sys.exit(0)


def architecture():
    begin('Wall',3.2,3.6,.26)
    shape('plaster',0,1.8,0,3.2,3.6,.26)
    shape('stone',0,.27,.025,3.2,.54,.3)
    shape('trim',0,3.5,.08,3.2,.18,.23)
    finish(top=(0,3.6,0))
    begin('Corner',.34,3.6,.36)
    shape('trim',0,1.8,0,.27,3.6,.29)
    if not far:
        for j in range(9):
            shape('stone',0,.19+j*.4,0,.34,.37,.36)
    finish()
    begin('Window',3.2,3.6,.42)
    for s in (-1,1):
        shape('plaster',1.4*s,1.8,0,.4,3.6,.28)
        shape('trim',1.19*s,1.68,.11,.16,2.28,.22)
        shape('paint',1.07*s,1.68,.055,.11,2.15,.16)
    shape('plaster',0,.32,0,2.4,.64,.28)
    shape('plaster',0,3.16,0,2.4,.88,.28)
    shape('glass',0,1.66,-.14,2.34,2.18,.06)
    shape('glow',0,1.63,-.094,2.07,1.94,.02)
    for y in (.6,2.73):
        shape('trim',0,y,.14,2.65,.15,.39)
        shape('paint',0,y+.09,.1,2.41,.07,.22)
    for x in (-.56,0,.56):
        shape('timber',x,1.63,.024,.06,2.08,.09)
    if not far:
        for y in (1.42,2.13):
            shape('timber',0,y,.04,2.15,.065,.09)
        for s in (-1,1):
            shape('stripe',s*.88,1.69,-.048,.32,1.97,.035)
    finish(display=(0,.69,.18),canopy=(0,2.9,.14))
    begin('Rail',3.2,1,.76)
    shape('stone',0,.06,.38,3.06,.12,.76)
    shape('iron',0,.94,.72,3,.06,.06)
    shape('oak',0,1,.72,3.05,.07,.1)
    for j in range(17 if close else 9):
        shape('iron',-1.44+j*(.18 if close else .36),.5,.72,.038,.9,.04)
    for s in (-1,1):
        shape('iron',1.44*s,.96,.36,.06,.07,.72)
    finish()
    begin('Gable',.22,1.23,8.44,'overhead')
    verts = [bm.verts.new(xyz(x,y,z)) for x in (-.11,.11) for y,z in [(0,-4.22),(0,4.22),(1.23,0)]]
    colors.append(mats['plaster'])
    for face in ((0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)):
        bm.faces.new([verts[i] for i in face])
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    finish()
    begin('Roof',3.2,1.33,8.8,'overhead')
    for s in (-1,1):
        shape('tile',0,.61,s*2.17,3.2,.18,4.62,.275*s)
        if not far:
            for j in range(9 if close else 5):
                shape('tile',-1.56+j*(.39 if close else .78),.7,s*2.17,.085,.095,4.6,.275*s)
            if close:
                for j in range(1,12):
                    shape('tile',0,1.33-.102*j,s*.36*j,3.2,.058,.071,.275*s)
    finish(ridge=(0,1.28,0))
    for name,width,height,depth,tint in [('Ridge',3.2,.23,.38,'tile'),('Gutter',3.2,.16,.19,'iron'),
                                         ('Downpipe',.12,3.6,.12,'iron'),('Cornice',3.2,.24,.4,'trim')]:
        begin(name,width,height,depth,'trim')
        shape(tint,0,height/2,0,width,height,depth)
        if name=='Cornice':
            shape('timber',0,.05,.12,3.2,.075,.24)
            if close:
                for j in range(12):
                    shape('trim',-1.46+j*.265,-.045,.15,.13,.12,.16)
        finish()
    begin('Awning',3.2,.65,1.1,'overhead')
    for i in range(11):
        x=(i-5)*.269
        c='trim' if i%2 else 'stripe'
        shape(c,x,-.184,.51,.269,.072,1.1,.34)
        shape(c,x,-.44,1.016,.269,.18,.079)
        if not far:
            shape(c,x,-.51,1.016,.27,.21,.084,0,12)
    finish()
    begin('Sign',3.05,.81,.25,'overhead')
    shape('timber',0,0,0,3.05,.81,.18)
    shape('brass',0,0,.105,2.97,.72,.055)
    shape('paint',0,0,.147,2.9,.65,.052)
    for s in (-1,1):
        shape('brass',1.34*s,0,.18,.09,.09,.05,0,8)
    finish(lettering=(0,0,.18))
    begin('Shutter',.36,2,.12)
    shape('paint',0,1,0,.36,2,.09)
    if not far:
        for i in range(13):
            shape('stripe',0,.15+.14*i,.055,.3,.07,.04,.29)
    finish()

def street():
    begin('Stair',1.6,.3,.65)
    for i in (0,1):
        shape('stone',0,.075*(i+1),.325*(1-i),1.6,.15*(i+1),.325)
    finish(upper=(0,.3,-.16))
    begin('Ramp',1.6,.3,3.6,'slope')
    shape('stone',0,.09,0,1.6,.12,3.612,.08314)
    finish(upper=(0,.3,-1.8),lower=(0,0,1.8))
    begin('Kerb',1.6,.14,.24)
    shape('stone',0,.07,0,1.596,.14,.24)
    finish()
    begin('Curve',1.72,.14,1.72)
    for i in range(8):
        a=(i+.5)*tau/32
        n=len(bm.verts)
        shape('stone',0,.07,0,.31,.14,.24)
        for v in list(bm.verts)[n:]:
            x,z=v.co.x,-v.co.y+1.6
            v.co.x,v.co.y=x*cos(a)+z*sin(a),x*sin(a)-z*cos(a)
    finish(start=(0,0,1.6),end=(1.6,0,0))
    begin('Drain',.64,.05,.36)
    shape('iron',0,.016,0,.64,.03,.36)
    for j in range(9):
        shape('stone',-.28+j*.07,.04,0,.022,.018,.32)
    finish()
    begin('Paver',.8,.055,.4)
    shape('stone',0,.027,0,.794,.054,.394)
    finish()
    begin('Planter',1.88,.31,.31)
    shape('timber',0,.14,0,1.84,.28,.29)
    shape('oak',0,.28,0,1.9,.065,.33)
    if close:
        for x in (-.8,-.55,-.3,0,.3,.55,.8):
            shape('brass',x,.155,.15,.044,.27,.018)
    finish(soil=(0,.31,0))
    begin('Flowers',1.89,.46,.39,'decor')
    for i in range(9 if not far else 5):
        x=-.84+i*(.21 if not far else .42)
        shape('leaf',x,.1,0,.34 if not far else .46,.24,.35,0,8)
        shape('flower' if i%3 else 'trim',x,.25+.08*sin(i*4),.08,.19,.19,.17,0,8)
        if close:
            shape('brass',x,.25+.08*sin(i*4),.154,.066,.07,.065,0,8)
            shape('leaf',x,-.01,.146,.079,.37,.09,.28,8)
    finish()
    begin('Lamp',.32,.67,.36,'overhead')
    shape('iron',0,.44,.1,.066,.44,.23)
    shape('glow',0,.26,.22,.21,.32,.2)
    for y in (.08,.43):
        shape('iron',0,y,.22,.31,.067,.31)
    shape('brass',0,.52,.22,.235,.14,.22,0,8)
    if not far:
        for s in (-1,1):
            shape('iron',s*.102,.26,.32,.03,.32,.025)
    finish(light=(0,.26,.22))
    begin('Bench',1.8,.92,.56,'seat')
    for s in (-1,1):
        shape('iron',s*.69,.23,0,.11,.46,.5)
        shape('iron',s*.69,.65,-.22,.08,.5,.07)
    for j in range(3):
        shape('oak',0,.42,-.17+.17*j,1.8,.06,.15)
        shape('oak',0,.6+.13*j,-.18,1.8,.104,.066)
    finish(seat=(0,.45,0))
    begin('Stall',2.2,2.44,.8)
    for s in (-1,1):
        shape('oak',s,1.2,0,.09,2.4,.09)
    shape('paint',0,.48,0,2.1,.96,.59)
    shape('oak',0,.98,0,2.2,.09,.71)
    shape('stripe',0,2.36,0,2.2,.13,.8,.16)
    finish(counter=(0,1.04,.24))
    begin('Counter',2.8,2.64,.52,'solid')
    shape('timber',0,1.32,0,2.8,2.64,.11)
    shape('glow',0,1.52,.067,2.56,1.84,.035)
    shape('paint',0,.38,.18,2.6,.76,.26)
    for x in (-1.22,-.47,.47,1.22):
        shape('oak',x,1.54,.12,.075,1.86,.12)
    for y in (.77,1.26,1.75,2.24):
        shape('timber',0,y,.24,2.56,.07,.43)
        shape('brass',0,y,.464,2.5,.024,.022)
    finish(display=(0,.805,.26))
    begin('Walkway',10,.04,10,'surface')
    shape('stone',0,-.008,0,10,.024,10)
    if not far:
        for j in range(20):
            for k in range(11):
                x=-5+k+.5*(j%2)
                if x>5: continue
                if abs(x)==5: x*=.95
                shape('trim' if j in (0,19) else 'paving',x,-.004,-4.75+j*.5,
                      .49 if abs(x)==4.75 else .99,.024,.49)
    finish()
    begin('Buns',1.9,.35,.32,'decor')
    for j in range(5):
        shape('oak',-.72+j*.36,.1,0,.35,.23,.29,0,12)
        if close:
            for x in (-.06,.06):
                shape('plaster',-.72+j*.36+x,.194,.043,.032,.043,.132,.34)
    finish()
    begin('Books',1.8,.44,.2,'decor')
    for j in range(14):
        h=.34+.07*sin(j*7)
        x=(j-6.5)*.129
        shape(['paint','stripe','timber','oak'][j%4],x,h/2,0,.122,h,.185)
        if not far:
            shape('brass',x,h*.73,.096,.11,.024,.012)
    finish()


def assemble(i, shop, stories):
    library = {p['part']:p for p in parts}
    group = bpy.data.objects.new(prefix+shop,None)
    scene.collection.objects.link(group)
    group.location = xyz(10*i,0,-offset-31)
    group['store'] = shop
    group['collider'] = 'box'
    group['size_m'] = [9.8, stories*3.6, 8.6]
    objects = [group]
    def place(name,x,y,z,turn=0):
        source = library[name]
        o = source.copy()
        scene.collection.objects.link(o)
        o.parent = group
        o.location = xyz(x,y,z)
        o.rotation_euler.z = turn
        objects.append(o)
        for socket in source.children:
            pin(o,socket['socket'],socket.location.x,socket.location.z,-socket.location.y)
        return o
    # Full-depth shell. Leave a shallow recessed shopfront on the existing 9.8 x 8.6 lot.
    for j in range(stories):
        y=j*3.6
        for x in (-3.2,0,3.2):
            place('Wall',x,y,-4.06,tau/2)
            if j==0 and x==0:
                place('Doorway',0,0,3.16)
                place('Door',-.61,.01,3.245)
                place('Sign',0,3.07,3.5)
                place('Counter',0,0,1.27)
                if not far:
                    for h in (.81,1.30,1.79):
                        place(['Flowers','Buns','Books'][i],0,h,1.52)
                    for s in (-1,1):
                        place('Wall',1.49*s,0,1.64,s*tau/4)
            else:
                place('Window',x,y,3.16)
                if j==0:
                    if i!=2 or x<0:
                        place('Awning',x,y+2.91,3.28)
                    place('Planter',x,.715,3.38)
                    place(['Flowers','Buns','Books'][i],x,1.02,3.38)
                    if i==2:
                        place('Books',x,1.55,3.32)
                elif not far:
                    if (x==0 and i!=0) or (x!=0 and i==0):
                        place('Rail',x,y+.16,3.24)
                    if i!=1:
                        for s in (-1,1):
                            place('Shutter',x+s*1.4,y+.64,3.35)
                    if close and (i==0 or x==0):
                        place('Planter',x,y+.35,3.45)
                        place('Flowers',x,y+.66,3.45)
            place('Cornice',x,y+3.38,3.32)
        for s in (-1,1):
            for z in (-2.56,.64,2.76):
                side = place('Wall',s*4.67,y,z,s*tau/4)
                if z==2.76:
                    side.scale.x=.325
            place('Corner',s*4.71,y,3.38)
            if not far:
                place('Downpipe',s*4.44,y,3.48)
    for x in (-3.2,0,3.2):
        place('Roof',x,stories*3.6,-.39)
        place('Ridge',x,stories*3.6+1.19,-.39)
        place('Gutter',x,stories*3.6-.05,4.04)
    for s in (-1,1):
        place('Gable',s*4.68,stories*3.6,-.39)
        place('Lamp',s*1.11,1.74,3.35)
        if not far and i==0:
            place('Planter',s*3.2,.04,3.97)
            place('Flowers',s*3.2,.35,3.97)
    place('Walkway',0,0,5.8)
    place('ChairCafe' if i==1 else 'Chair',1.57,.03,3.96)
    if i==2 and not far:
        place('Bench',-3.2,.03,3.94)
    return objects

for level,offset in enumerate([9,66,123]):
    tier = ('close','middle','distant')[level]
    close, far = level==0,level==2
    prefix,parts = tier+'_',[]
    essentials()
    architecture()
    street()
    row = []
    for i,(shop,stories) in enumerate([('Posy',2),('Hearth',3),('Folio',2)]):
        row.extend(assemble(i,shop,stories))
    export(tier,parts+row)
bpy.ops.object.select_all(action='DESELECT')
# Keep an art-directed camera view linked to the same editable close-up meshes.
scene.name = '03 - Parts and scale references'
scene.use_fake_user = True
view = bpy.data.scenes.new('01 - Sunbeam Arcade')
view.unit_settings.system = 'METRIC'
view.world = bpy.data.worlds.new('Peach evening')
view.world.use_nodes = True
sky = next(n for n in view.world.node_tree.nodes if n.type=='BACKGROUND')
sky.inputs[0].default_value = (.88,.69,.58,1)
sky.inputs[1].default_value = .77
view.render.engine = 'CYCLES'
view.cycles.samples = 8
view.cycles.max_bounces = 3
view.cycles.use_denoising = True
view.render.resolution_x = 1600
view.render.resolution_y = 800
view.render.resolution_percentage = 100
view.render.threads_mode = 'FIXED'
view.render.threads = 3
view.render.filepath = str(ROOT/'.local/arcade/blender-row.png')

def link(name,data,x,y,z):
    obj = bpy.data.objects.new(name,data)
    view.collection.objects.link(obj)
    obj.location = xyz(x,y,z)
    return obj

camera = link('Storefronts',bpy.data.cameras.new('Street elevation'),19,9.6,48)
camera.rotation_euler = (xyz(10,5.45,2)-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens = 48
view.camera = camera
sun = link('Afternoon',bpy.data.lights.new('Golden sun','SUN'),-10,18,16)
sun.rotation_euler = (xyz(4,0,0)-sun.location).to_track_quat('-Z','Y').to_euler()
sun.data.energy = 3.3
sun.data.angle = .1
sun.data.color = (1,.82,.65)
tile = bpy.data.meshes.new('Studio ground')
tile.from_pydata([(-100,-100,-.02),(100,-100,-.02),(100,100,-.02),(-100,100,-.02)],[],[(0,1,2,3)])
tile.materials.append(mats['paving'])
link('Stage',tile,0,0,0)

styles = [
    ('Posy Florist','225743','e58585','f2c9a8','a64831'),
    ('Hearth Bakery','732d2a','e6a235','e7a577','753d35'),
    ('Folio Books','153f57','4b9c9a','acccc2','424757'),
]
for i,(label,*swatches) in enumerate(styles):
    source = bpy.data.objects['close_'+label.split()[0]]
    facade = link(label,None,10*i,0,0)
    paint = {}
    for key,color in zip(('paint','stripe','plaster','tile'),swatches):
        m = mats[key].copy()
        m.name = label+' '+key
        bs = next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        rgb = tuple(((int(color[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4)) + (1,)
        m.diffuse_color = bs.inputs['Base Color'].default_value = rgb
        paint[mats[key].name] = m
    for o in source.children:
        copy = o.copy()
        copy.parent = facade
        view.collection.objects.link(copy)
        for slot in copy.material_slots:
            name = slot.material.name
            if name in paint:
                slot.link = 'OBJECT'
                slot.material = paint[name]
    letters = bpy.data.curves.new(label,'FONT')
    letters.body = label
    letters.align_x = 'CENTER'
    letters.align_y = 'CENTER'
    letters.size = .42
    letters.extrude = .018
    letters.bevel_depth = .004
    letters.materials.append(mats['trim'])
    text = link(label+' sign',letters,0,3.07,3.68)
    text.parent=facade
    text.rotation_euler.x=tau/4
bpy.context.window.scene = view
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
        area.spaces.active.shading.color_type = 'MATERIAL'
        area.spaces.active.overlay.show_overlays = False
target = ROOT/'assets/blender/buildings/sunbeam_arcade.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
if '--render-preview' in sys.argv:
    bpy.ops.render.render(write_still=True)

