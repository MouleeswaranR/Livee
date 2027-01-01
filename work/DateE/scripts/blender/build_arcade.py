"""DateE 03. Run with Blender --background --factory-startup --python-exit-code 1 --python scripts/blender/build_arcade.py"""
from pathlib import Path
from math import sin, cos, tau, pi, atan2, sqrt
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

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

def add_mat(key):
    m = mats[key]
    if m not in colors:
        colors.append(m)
    return colors.index(m)

def assign_mat(verts, mi):
    for v in verts:
        for f in v.link_faces:
            f.material_index = mi

def add_box(key, x, y, z, w, h, d, rx=0.0, ry=0.0, rz=0.0):
    mi = add_mat(key)
    verts = bmesh.ops.create_cube(bm, size=1.0)['verts']
    rot = Matrix.Rotation(rz, 4, 'Y') @ Matrix.Rotation(ry, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X')
    mat = Matrix.Translation(Vector((x, y, z))) @ rot @ Matrix.Diagonal((w, h, d, 1.0))
    for v in verts:
        p = mat @ v.co
        v.co = xyz(p.x, p.y, p.z)
    assign_mat(verts, mi)

def add_cyl(key, p0, p1, r0, r1=None, segs=12):
    if r1 is None:
        r1 = r0
    mi = add_mat(key)
    a, b = Vector(p0), Vector(p1)
    d = b - a
    if d.length < 1e-6:
        return
    u = d.normalized()
    ref = Vector((0, 0, 1)) if abs(u.z) < 0.9 else Vector((1, 0, 0))
    n1 = u.cross(ref).normalized()
    n2 = u.cross(n1).normalized()
    rings = [
        [bm.verts.new(xyz(*((a + d * t) + (n1 * cos(i * tau / segs) + n2 * sin(i * tau / segs)) * r)))
         for i in range(segs)]
        for t, r in ((0.0, r0), (1.0, r1))
    ]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new([rings[0][i], rings[0][j], rings[1][j], rings[1][i]]).material_index = mi
    bm.faces.new(rings[0][::-1]).material_index = mi
    bm.faces.new(rings[1]).material_index = mi

def add_tube(key, pts, radii, segs=10):
    """Parallel-transport swept tube so frames never twist across vertical tangents."""
    mi = add_mat(key)
    P = [Vector(p) for p in pts]
    R = radii if isinstance(radii, (list, tuple)) else [radii] * len(P)
    N = len(P)
    tangs = [
        (P[1] - P[0] if i == 0 else P[-1] - P[-2] if i == N - 1 else P[i + 1] - P[i - 1]).normalized()
        for i in range(N)
    ]
    ref = Vector((0, 0, 1)) if abs(tangs[0].z) < 0.9 else Vector((1, 0, 0))
    n1 = tangs[0].cross(ref).normalized()
    n2 = tangs[0].cross(n1).normalized()
    rings = []
    for i in range(N):
        if i > 0:
            axis = tangs[i - 1].cross(tangs[i])
            if axis.length > 1e-6:
                ang = atan2(axis.length, max(-1.0, min(1.0, tangs[i - 1].dot(tangs[i]))))
                n1 = (Matrix.Rotation(ang, 3, axis.normalized()) @ n1).normalized()
                n2 = tangs[i].cross(n1).normalized()
        rings.append([
            bm.verts.new(xyz(*(P[i] + (n1 * cos(k * tau / segs) + n2 * sin(k * tau / segs)) * R[i])))
            for k in range(segs)
        ])
    for i in range(N - 1):
        for k in range(segs):
            kn = (k + 1) % segs
            bm.faces.new([rings[i][k], rings[i][kn], rings[i + 1][kn], rings[i + 1][k]]).material_index = mi
    bm.faces.new(rings[0][::-1]).material_index = mi
    bm.faces.new(rings[-1]).material_index = mi

def add_sphere(key, x, y, z, rx, ry, rz, u=10, v=6):
    mi = add_mat(key)
    verts = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=0.5)['verts']
    mat = Matrix.Translation(Vector((x, y, z))) @ Matrix.Diagonal((rx * 2, ry * 2, rz * 2, 1.0))
    for vt in verts:
        p = mat @ vt.co
        vt.co = xyz(p.x, p.y, p.z)
    assign_mat(verts, mi)

def add_leaf_blade(key, base, dir_vec, length, width, arch=0.04, thick=0.010):
    mi = add_mat(key)
    d = Vector(dir_vec).normalized()
    up = Vector((0, 1, 0)) if abs(d.y) < 0.92 else Vector((0, 0, 1))
    side = d.cross(up).normalized()
    norm = side.cross(d).normalized()
    stations = ((0.0, 0.25, 0.0), (0.35, 1.0, 0.65), (0.72, 0.72, 1.0), (1.0, 0.14, 0.45))
    rings = []
    for t, wf, af in stations:
        c = Vector(base) + d * (length * t) + norm * (arch * af)
        hw = width * 0.5 * wf
        ht = thick * (0.5 if t < 0.9 else 0.25)
        rings.append([bm.verts.new(xyz(*p)) for p in (c + side * hw, c + norm * ht, c - side * hw, c - norm * ht)])
    for i in range(len(rings) - 1):
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new([rings[i][k], rings[i][kn], rings[i + 1][kn], rings[i + 1][k]]).material_index = mi
    bm.faces.new(rings[0][::-1]).material_index = mi
    bm.faces.new(rings[-1]).material_index = mi

def add_curved_slat(key, pts, height, thick):
    mi = add_mat(key)
    hh, ht = height * 0.5, thick * 0.5
    rings = [[
        bm.verts.new(xyz(x, y - hh, z + ht)),
        bm.verts.new(xyz(x, y + hh, z + ht)),
        bm.verts.new(xyz(x, y + hh, z - ht)),
        bm.verts.new(xyz(x, y - hh, z - ht)),
    ] for x, y, z in pts]
    for i in range(len(rings) - 1):
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new([rings[i][k], rings[i][kn], rings[i + 1][kn], rings[i + 1][k]]).material_index = mi
    bm.faces.new(rings[0][::-1]).material_index = mi
    bm.faces.new(rings[-1]).material_index = mi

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
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    assert all(e.is_manifold for e in bm.edges), name
    assert all(f.calc_area()>0 for f in bm.faces), name
    # Bevel once on each library mesh. Linked instances keep sharing its GLB buffers.
    if close and part not in ('Flowers','Buns','Books','Avatar','Sitter','Roof','Awning','Lamp','Chair','ChairCafe','Bench','Walkway'):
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
        if far:
            add_cyl('oak' if style=='Chair' else 'timber',(0,.385,0),(0,.435,0),.238,.244,segs=8)
            for sx in (-1,1):
                for sz in (-1,1):
                    add_cyl('timber',(sx*.21,.0,sz*.2),(sx*.165,.395,sz*.155),.019,.025,segs=5)
                add_cyl('timber',(sx*.182,.39,-.175),(sx*.196,.95,-.235),.019,.017,segs=5)
            for sy in (.67,.88):
                add_box('cloth' if style=='ChairCafe' else 'oak',0,sy,-.215,.39,.09,.03)
        elif style=='Chair':
            add_cyl('oak',(0,.39,0),(0,.435,0),.238,.244,segs=18 if close else 12)
            add_cyl('timber',(0,.37,0),(0,.395,0),.228,.232,segs=18 if close else 12)
            for sx in (-1,1):
                for sz in (-1,1):
                    add_cyl('timber',(sx*.212,.075,sz*.202),(sx*.162,.395,sz*.152),.018,.025,segs=10 if close else 6)
                    add_cyl('brass',(sx*.218,.0,sz*.208),(sx*.212,.075,sz*.202),.019,.019,segs=10 if close else 6)
            for z in (-.18,.18):
                add_cyl('timber',(-.195,.15,z),(.195,.15,z),.011,.011,segs=8 if close else 6)
            for x in (-.195,.195):
                add_cyl('timber',(x,.15,-.18),(x,.15,.18),.011,.011,segs=8 if close else 6)
            for sx in (-1,1):
                add_tube('timber',[(sx*.182,.39,-.175),(sx*.192,.65,-.206),(sx*.200,.96,-.244)],
                         [.020,.018,.017],segs=8 if close else 6)
            for sy in (.64,.78,.92):
                sz_base=-.175-(sy-.39)*.12
                seg_n=8 if close else 4
                pts=[(-.202+.404*(k/seg_n),sy,sz_base-.026*sin((k/seg_n)*pi)) for k in range(seg_n+1)]
                add_curved_slat('oak',pts,.068,.022)
        else:
            add_cyl('timber',(0,.375,0),(0,.425,0),.242,.248,segs=20 if close else 12)
            add_sphere('cloth',0,.422,0,.222,.040,.218,u=18 if close else 10,v=6 if close else 4)
            for sx in (-1,1):
                for sz in (-1,1):
                    add_cyl('timber',(sx*.212,.075,sz*.202),(sx*.162,.405,sz*.152),.018,.026,segs=10 if close else 6)
                    add_cyl('brass',(sx*.218,.0,sz*.208),(sx*.212,.075,sz*.202),.019,.019,segs=10 if close else 6)
            add_cyl('timber',(-.195,.145,-.185),(.195,.145,.185),.011,.011,segs=8 if close else 6)
            add_cyl('timber',(-.195,.145,.185),(.195,.145,-.185),.011,.011,segs=8 if close else 6)
            arch_n=19 if close else 13
            arch_pts=[]
            for k in range(arch_n):
                u=k/(arch_n-1)
                if u<.2:
                    t=u/.2; y=.39+.17*t; x=-.195
                elif u>.8:
                    t=(1.0-u)/.2; y=.39+.17*t; x=.195
                else:
                    ta=(u-.2)/.6*pi; x=-cos(ta)*.195; y=.56+sin(ta)*.385
                arch_pts.append((x,y,-.175-(y-.39)*.12))
            add_tube('timber',arch_pts,.019,segs=10 if close else 6)
            for sx in (-.10,.0,.10):
                frac=max(-.99,min(.99,sx/.195))
                top_y=.56+sqrt(1.0-frac*frac)*.380
                add_cyl('timber',(sx,.405,-.178),(sx,top_y,-.175-(top_y-.39)*.12),.009,.008,segs=8 if close else 5)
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
    add_box('timber',0,.03,.02,3.16,.065,.055)
    stripes=11
    sw=3.08/stripes
    def awning_profile(t):
        return (.03-.44*(t**1.25),.02+1.01*t)
    steps=8 if close else (4 if not far else 1)
    val_n=6 if close else (4 if not far else 1)
    for i in range(stripes):
        x0,x1=-1.54+i*sw,-1.54+(i+1)*sw
        mi=add_mat('trim' if i%2 else 'stripe')
        thick=.022
        top_l,top_r,bot_l,bot_r=[],[],[],[]
        for k in range(steps+1):
            y,z=awning_profile(k/steps)
            top_l.append(bm.verts.new(xyz(x0,y,z))); top_r.append(bm.verts.new(xyz(x1,y,z)))
            bot_l.append(bm.verts.new(xyz(x0,y-thick,z-.008))); bot_r.append(bm.verts.new(xyz(x1,y-thick,z-.008)))
        for k in range(steps):
            for quad in ([top_l[k],top_r[k],top_r[k+1],top_l[k+1]],[bot_l[k+1],bot_r[k+1],bot_r[k],bot_l[k]],
                         [top_l[k],top_l[k+1],bot_l[k+1],bot_l[k]],[top_r[k+1],top_r[k],bot_r[k],bot_r[k+1]]):
                bm.faces.new(quad).material_index=mi
        bm.faces.new([top_l[0],bot_l[0],bot_r[0],top_r[0]]).material_index=mi
        bm.faces.new([top_l[-1],top_r[-1],bot_r[-1],bot_l[-1]]).material_index=mi
        yc,zc=awning_profile(1.0)
        if far:
            add_box('trim' if i%2 else 'stripe',(x0+x1)*.5,yc-.085,zc-.011,sw,.15,.022)
        else:
            val_l=[bm.verts.new(xyz(x0+sw*(k/val_n),yc-.01,zc)) for k in range(val_n+1)]
            val_r=[bm.verts.new(xyz(x0+sw*(k/val_n),yc-(.14+.065*sin((k/val_n)*pi)),zc)) for k in range(val_n+1)]
            val_lb=[bm.verts.new(xyz(x0+sw*(k/val_n),yc-.01,zc-.022)) for k in range(val_n+1)]
            val_rb=[bm.verts.new(xyz(x0+sw*(k/val_n),yc-(.14+.065*sin((k/val_n)*pi)),zc-.022)) for k in range(val_n+1)]
            for k in range(val_n):
                for quad in ([val_l[k],val_r[k],val_r[k+1],val_l[k+1]],[val_lb[k+1],val_rb[k+1],val_rb[k],val_lb[k]],
                             [val_l[k],val_l[k+1],val_lb[k+1],val_lb[k]],[val_r[k+1],val_r[k],val_rb[k],val_rb[k+1]]):
                    bm.faces.new(quad).material_index=mi
            bm.faces.new([val_l[0],val_lb[0],val_rb[0],val_r[0]]).material_index=mi
            bm.faces.new([val_l[-1],val_r[-1],val_rb[-1],val_lb[-1]]).material_index=mi
    if not far:
        for s in (-1,1):
            sx=s*1.52
            add_cyl('iron',(sx,-.42,.04),(sx,-.42,.99),.015,.015,segs=6)
            add_cyl('iron',(sx,-.02,.04),(sx,-.42,.04),.015,.015,segs=6)
            add_cyl('iron',(sx,-.42,.04),(sx,-.20,.56),.012,.012,segs=6)
    finish()
    begin('Sign',3.05,.81,.25,'overhead')
    shape('timber',0,0,0,3.05,.81,.18)
    shape('brass',0,0,.105,2.97,.72,.055)
    shape('paint',0,0,.147,2.9,.65,.052)
    for s in (-1,1):
        shape('brass',1.43*s,0,.156,.042,.63,.046)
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
    tufts=9 if close else (7 if not far else 5)
    leaves=7 if close else (5 if not far else 3)
    petals=5 if close else (4 if not far else 0)
    for i in range(tufts):
        cx=-.82+i*(1.64/max(1,tufts-1))
        cz=.02*sin(i*1.9)
        for k in range(leaves):
            ang=k*tau/leaves+i*.45
            elev=.48+.28*(k%2)
            add_leaf_blade('leaf',(cx,.01,cz),(cos(ang),elev,sin(ang)*.85),.23+.04*(k%2),.098,arch=.048,thick=.012)
        if close and i%2==0:
            for s in (-1,1):
                add_leaf_blade('leaf',(cx+s*.04,.04,.11),(s*.26,-.52,.72),.23,.10,arch=.055,thick=.010)
        by=.22+.075*(.5+.5*sin(i*2.5))
        bz=.055+.045*cos(i*1.7)
        fc='flower' if i%3 else 'trim'
        if not far:
            add_cyl('leaf',(cx,.04,cz),(cx,by-.02,bz),.013,.010,segs=5)
            for p in range(petals):
                pa=p*tau/petals+i*.5
                pd=Vector((cos(pa)*.88,.42,sin(pa)*.88)).normalized()
                add_leaf_blade(fc,(cx,by,bz),pd,.102,.092,arch=-.026,thick=.015)
            add_sphere('brass',cx,by+.026,bz,.028,.023,.028,u=7 if close else 5,v=4)
        else:
            add_sphere(fc,cx,by,bz,.095,.055,.095,u=6,v=4)
    finish()
    begin('Lamp',.32,.67,.36,'overhead')
    add_box('iron',0,.37,.015,.11,.27,.032)
    if not far:
        add_box('iron',0,.37,.036,.068,.18,.018)
        arm_pts=[Vector((0,.40,.032)),Vector((0,.39,.09)),Vector((0,.42,.15)),Vector((0,.47,.19)),Vector((0,.495,.22))]
        add_tube('iron',arm_pts,[.018,.015,.014,.014,.015],segs=8 if close else 5)
        if close:
            brace_pts=[Vector((0,.31,.035)),Vector((0,.33,.095)),Vector((0,.385,.135)),Vector((0,.42,.155))]
            add_tube('iron',brace_pts,.0085,segs=6)
    else:
        add_cyl('iron',(0,.42,.025),(0,.47,.22),.016,.015,segs=5)
    add_cyl('glow',(0,.13,.22),(0,.385,.22),.082,.112,segs=6)
    add_cyl('iron',(0,.09,.22),(0,.135,.22),.065,.118,segs=6)
    add_cyl('iron',(0,.385,.22),(0,.47,.22),.172,.056,segs=6)
    add_cyl('brass',(0,.468,.22),(0,.515,.22),.044,.022,segs=6)
    if not far:
        add_sphere('brass',0,.535,.22,.028,.028,.028,u=8 if close else 6,v=5 if close else 4)
        add_sphere('brass',0,.073,.22,.024,.022,.024,u=8 if close else 6,v=5 if close else 4)
        for k in range(6 if close else 3):
            a=k*tau/(6 if close else 3)
            add_cyl('iron',(cos(a)*.092,.125,.22+sin(a)*.092),(cos(a)*.122,.39,.22+sin(a)*.122),.0085,.0085,segs=6 if close else 4)
    finish(light=(0,.26,.22))
    begin('Bench',1.8,.92,.56,'seat')
    if far:
        for fx in (-.74,.74):
            add_box('iron',fx,.21,0,.06,.42,.44)
            add_box('iron',fx,.65,-.22,.05,.46,.06)
        add_box('oak',0,.43,0,1.8,.05,.44)
        add_box('oak',0,.73,-.23,1.8,.28,.045,rx=-.20)
    else:
        for fx in ((-.74,0.0,.74) if close else (-.74,.74)):
            is_end=abs(fx)>.1
            segs=8 if close else 5
            add_tube('iron',[(fx,.0,.23),(fx,.22,.20),(fx,.41,.19)],.020 if is_end else .015,segs=segs)
            add_tube('iron',[(fx,.0,-.22),(fx,.24,-.18),(fx,.41,-.17),(fx,.66,-.22),(fx,.89,-.28)],.020 if is_end else .015,segs=segs)
            add_tube('iron',[(fx,.41,.21),(fx,.39,.04),(fx,.405,-.18)],.017 if is_end else .013,segs=6 if close else 4)
            if is_end:
                add_tube('iron',[(fx,.41,.19),(fx,.58,.18),(fx,.635,.11),(fx,.64,-.06),(fx,.63,-.21)],.018,segs=segs)
                if close:
                    add_tube('iron',[(fx,.16,.20),(fx,.28,.02),(fx,.16,-.18)],.011,segs=6)
        add_cyl('iron',(-.74,.22,-.02),(.74,.22,-.02),.014,.014,segs=8 if close else 5)
        for sy,sz,rx in ((.432,.185,.10),(.422,.065,.03),(.420,-.055,-.02),(.430,-.165,-.08)):
            add_box('oak',0,sy,sz,1.80,.036,.095,rx=rx)
        for sy,sz in ((.62,-.205),(.75,-.238),(.88,-.272)):
            add_box('oak',0,sy,sz,1.80,.092,.034,rx=-.22)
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
    add_box('timber',0,.014,0,1.84,.028,.30)
    if not far:
        for s in (-1,1):
            add_box('timber',0,.036,s*.142,1.84,.024,.018)
            add_box('timber',s*.912,.036,0,.018,.024,.30)
    for j in range(5):
        bx=-.70+j*.35
        if far:
            add_sphere('oak',bx,.088,0,.13,.068,.12,u=8,v=4)
        elif j%2==0:
            h=.088+.010*((j//2)%2)
            cy=.028+h*.88
            add_sphere('oak',bx,cy,0,.132,h,.125,u=14 if close else 10,v=7 if close else 5)
            for ang in (.48,-.48):
                pts=[]
                for t in (-.80,-.40,.0,.40,.80):
                    rr=.095*t
                    yy=cy+h*sqrt(max(.05,1.0-(rr/.132)**2))-.002
                    pts.append((bx+rr*cos(ang),yy,rr*sin(ang)))
                add_tube('plaster',pts,[.006,.010,.011,.010,.006],segs=5 if close else 4)
        else:
            N=13 if close else 9
            pts,rads=[],[]
            for k in range(N):
                u=k/(N-1)
                a=-1.32+u*2.64
                cx=bx+sin(a)*.122
                cz=-.025+cos(a)*.082
                rib=1.0+.08*sin(u*pi*6.0)
                r=(.018+.044*sin(u*pi))*rib
                pts.append((cx,.028+r*.86,cz)); rads.append(r)
            add_tube('oak',pts,rads,segs=8 if close else 6)
            if close:
                for k in (4,6,8):
                    p=pts[k]
                    add_sphere('brass',p[0],p[1]+rads[k]*.62,p[2],.020,.009,.024,u=6,v=4)
    finish()
    begin('Books',1.8,.44,.2,'decor')
    book_cols=('paint','stripe','timber','oak')
    if far:
        for j in range(11):
            h=.32+.08*sin(j*7)
            x=(j-5)*.158
            add_box(book_cols[j%4],x,h*.5,0,.135,h,.18)
    else:
        specs=[
            (-.84,.065,.33,0.0),(-.76,.056,.37,0.0),(-.68,.062,.31,0.0),
            (-.60,.058,.39,0.0),(-.50,.052,.34,.19),(-.40,.058,.32,.28),
            (-.12,.32,.055,'flat',.028),(-.11,.28,.048,'flat',.080),
            (.18,.058,.36,-.18),(.27,.064,.39,0.0),(.35,.052,.31,0.0),
            (.43,.066,.35,0.0),(.52,.056,.40,0.0),(.60,.060,.33,0.0),
            (.70,.055,.37,.16),(.81,.062,.34,0.0),
        ]
        if close:
            specs.insert(8,(-.13,.24,.044,'flat',.126))
        for idx,sp in enumerate(specs):
            col=book_cols[idx%4]
            if len(sp)==5 and sp[3]=='flat':
                cx,bw,bh,_,cy=sp
                add_box(col,cx,cy,0.0,bw,bh,.18)
                add_box('plaster',cx+.008,cy,.002,bw-.016,bh-.012,.17)
                if close:
                    add_box('brass',cx,cy,.092,bw*.72,.009,.008)
            else:
                cx,bw,bh,tilt=sp
                cy=bh*.5*cos(tilt)+bw*.5*abs(sin(tilt))
                add_box(col,cx,cy,0.0,bw,bh,.175,ry=tilt)
                if close:
                    dy=bh*.5-.005
                    add_box('plaster',cx-sin(tilt)*dy,cy+cos(tilt)*dy,-.004,bw*.78,.014,.155,ry=tilt)
                for f in ((.28,-.28) if close else (.28,)):
                    oy=bh*f
                    add_box('brass',cx-sin(tilt)*oy,cy+cos(tilt)*oy,.090,bw*.94,.014,.010,ry=tilt)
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

