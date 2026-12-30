"""DateE Blender geometry, collection, anchor, collision, lighting, and glTF export helpers."""

from __future__ import annotations
import json
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler


def reset_scene():
    """Start from a clean empty scene (Blender 5.2 safe)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    try:
        scene.render.engine = "BLENDER_EEVEE"
    except TypeError:
        pass
    return scene


def get_collection(name: str, parent=None) -> bpy.types.Collection:
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        target = parent if parent is not None else bpy.context.scene.collection
        target.children.link(col)
    return col


def link_to(obj: bpy.types.Object, col: bpy.types.Collection):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def _box_project_uvs(bm: bmesh.types.BMesh, uv_scale: float = 0.5):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * uv_scale, co.y * uv_scale
            elif ax >= ay:
                u, v = co.y * uv_scale, co.z * uv_scale
            else:
                u, v = co.x * uv_scale, co.z * uv_scale
            loop[uv_layer].uv = (u, v)


def finish_mesh(name: str, bm: bmesh.types.BMesh, mat=None, col=None, location=(0, 0, 0),
                rotation=(0, 0, 0), smooth: bool = False, uv_scale: float = 0.5,
                cast_shadow: bool = True, parent=None) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _box_project_uvs(bm, uv_scale=uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    if mat is not None:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    obj.visible_shadow = cast_shadow
    if col is not None:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _fit_front_uvs(bm: bmesh.types.BMesh, sx: float, sz: float):
    """Map front/back (-Y/+Y) face directly to [0,1]x[0,1] for signs, menus, and artworks."""
    uv_layer = bm.loops.layers.uv.verify()
    hx = max(1e-4, sx * 0.5)
    hz = max(1e-4, sz * 0.5)
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = ((co.x + hx) / (2.0 * hx), (co.z + hz) / (2.0 * hz))


def make_box(name: str, size=(1, 1, 1), location=(0, 0, 0), rotation=(0, 0, 0),
             mat=None, col=None, bevel: float = 0.0, segments: int = 1,
             smooth: bool = False, uv_scale: float = 0.5, parent=None,
             origin_bottom: bool = False, fit_front_uv: bool = False) -> bpy.types.Object:
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if origin_bottom:
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0.0, 0.0, sz * 0.5))
    if bevel > 0.0:
        max_b = min(sx, sy, sz) * 0.25
        b = min(bevel, max_b)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=segments,
                        affect="EDGES", clamp_overlap=True)
    if fit_front_uv:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        _fit_front_uvs(bm, sx, sz)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        if mat is not None:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        obj.location = location
        obj.rotation_euler = rotation
        (col or bpy.context.scene.collection).objects.link(obj)
        if parent is not None:
            obj.parent = parent
        return obj
    return finish_mesh(name, bm, mat=mat, col=col, location=location, rotation=rotation,
                       smooth=smooth, uv_scale=uv_scale, parent=parent)


def make_cylinder(name: str, radius: float = 0.5, radius_top: float | None = None,
                  height: float = 1.0, segments: int = 16, location=(0, 0, 0),
                  rotation=(0, 0, 0), mat=None, col=None, bevel: float = 0.0,
                  smooth: bool = True, parent=None, origin_bottom: bool = False) -> bpy.types.Object:
    rt = radius if radius_top is None else radius_top
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments,
                          radius1=radius, radius2=rt, depth=height)
    if origin_bottom:
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0.0, 0.0, height * 0.5))
    if bevel > 0.0:
        cap_edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel, segments=1,
                            affect="EDGES", clamp_overlap=True)
    return finish_mesh(name, bm, mat=mat, col=col, location=location, rotation=rotation,
                       smooth=smooth, parent=parent)


def make_uv_sphere(name: str, radius=(1, 1, 1), location=(0, 0, 0), rotation=(0, 0, 0),
                   segments: int = 12, rings: int = 8, mat=None, col=None,
                   smooth: bool = True, parent=None) -> bpy.types.Object:
    rx, ry, rz = radius if isinstance(radius, (tuple, list)) else (radius, radius, radius)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=(rx, ry, rz), verts=bm.verts)
    return finish_mesh(name, bm, mat=mat, col=col, location=location, rotation=rotation,
                       smooth=smooth, parent=parent)


def make_ico(name: str, radius=(1, 1, 1), location=(0, 0, 0), rotation=(0, 0, 0),
             subdivisions: int = 2, mat=None, col=None, smooth: bool = False,
             jitter: float = 0.0, seed: int = 0, parent=None) -> bpy.types.Object:
    import random
    rx, ry, rz = radius if isinstance(radius, (tuple, list)) else (radius, radius, radius)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    if jitter > 0.0:
        rng = random.Random(seed)
        for v in bm.verts:
            s = 1.0 + rng.uniform(-jitter, jitter)
            v.co *= s
    bmesh.ops.scale(bm, vec=(rx, ry, rz), verts=bm.verts)
    return finish_mesh(name, bm, mat=mat, col=col, location=location, rotation=rotation,
                       smooth=smooth, parent=parent)


def make_lathe(name: str, profile: list[tuple[float, float]], segments: int = 16,
               location=(0, 0, 0), rotation=(0, 0, 0), mat=None, col=None,
               smooth: bool = True, parent=None) -> bpy.types.Object:
    """Revolve a list of (radius, z) profile points around the Z axis."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-4:
            v = bm.verts.new((0.0, 0.0, z))
            rings.append([v])
        else:
            ring = []
            for i in range(segments):
                a = 2.0 * math.pi * i / segments
                ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
            rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        if len(r0) == 1 and len(r1) > 1:
            for i in range(segments):
                bm.faces.new((r0[0], r1[(i + 1) % segments], r1[i]))
        elif len(r0) > 1 and len(r1) == 1:
            for i in range(segments):
                bm.faces.new((r0[i], r0[(i + 1) % segments], r1[0]))
        elif len(r0) > 1 and len(r1) > 1:
            for i in range(segments):
                ni = (i + 1) % segments
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    return finish_mesh(name, bm, mat=mat, col=col, location=location, rotation=rotation,
                       smooth=smooth, parent=parent)


def make_tube_between(name: str, p0, p1, radius: float = 0.05, segments: int = 8,
                      mat=None, col=None, parent=None, smooth: bool = True) -> bpy.types.Object:
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    if length < 1e-5:
        length = 1e-4
    mid = (v0 + v1) * 0.5
    quat = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    return make_cylinder(name, radius=radius, height=length, segments=segments,
                         location=mid, rotation=quat.to_euler(), mat=mat, col=col,
                         smooth=smooth, parent=parent)


def make_ribbon(name: str, points: list[tuple[float, float, float]], width: float = 6.0,
                thickness: float = 0.14, mat=None, col=None, uv_scale: float = 0.12) -> bpy.types.Object:
    """Create a smooth flat-topped extruded road / walkway ribbon along a 3D polyline."""
    bm = bmesh.new()
    top_l, top_r, bot_l, bot_r = [], [], [], []
    n = len(points)
    hw = width * 0.5
    for i, pt in enumerate(points):
        p = Vector(pt)
        if i == 0:
            t = Vector(points[1]) - p
        elif i == n - 1:
            t = p - Vector(points[-2])
        else:
            t = Vector(points[i + 1]) - Vector(points[i - 1])
        t.z = 0.0
        if t.length < 1e-5:
            t = Vector((1, 0, 0))
        else:
            t.normalize()
        side = Vector((-t.y, t.x, 0.0)) * hw
        tl = bm.verts.new(p + side)
        tr = bm.verts.new(p - side)
        bl = bm.verts.new(p + side + Vector((0, 0, -thickness)))
        br = bm.verts.new(p - side + Vector((0, 0, -thickness)))
        top_l.append(tl); top_r.append(tr); bot_l.append(bl); bot_r.append(br)
    for i in range(n - 1):
        bm.faces.new((top_l[i], top_r[i], top_r[i + 1], top_l[i + 1]))
        bm.faces.new((bot_l[i], top_l[i], top_l[i + 1], bot_l[i + 1]))
        bm.faces.new((top_r[i], bot_r[i], bot_r[i + 1], top_r[i + 1]))
    bm.faces.new((bot_l[0], bot_r[0], top_r[0], top_l[0]))
    bm.faces.new((top_l[-1], top_r[-1], bot_r[-1], bot_l[-1]))
    return finish_mesh(name, bm, mat=mat, col=col, smooth=False, uv_scale=uv_scale)


def make_empty(name: str, location=(0, 0, 0), rotation=(0, 0, 0), col=None,
               parent=None, display_size: float = 0.35, **extras) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "ARROWS"
    obj.empty_display_size = display_size
    obj.location = location
    obj.rotation_euler = rotation
    for k, v in extras.items():
        obj[k] = v
    if col is not None:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_collision_box(name: str, size=(1, 1, 1), location=(0, 0, 0), rotation=(0, 0, 0),
                       col=None, parent=None, origin_bottom: bool = True) -> bpy.types.Object:
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if origin_bottom:
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0.0, 0.0, sz * 0.5))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    obj.display_type = "WIRE"
    obj.hide_render = True
    obj.visible_shadow = False
    obj["datee_collision"] = "box"
    if col is not None:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_parent_empty(name: str, location=(0, 0, 0), rotation=(0, 0, 0), col=None, **extras) -> bpy.types.Object:
    return make_empty(name, location=location, rotation=rotation, col=col, display_size=0.5, **extras)


def count_tris(objs=None) -> int:
    if objs is None:
        objs = bpy.context.scene.objects
    total = 0
    for obj in objs:
        if obj.type == "MESH" and not obj.name.startswith("COL_"):
            obj.data.calc_loop_triangles()
            total += len(obj.data.loop_triangles)
    return total


def b_to_gltf_pos(p) -> list[float]:
    """Convert Blender Z-up (x, y, z) to glTF/Three.js Y-up (x, z, -y)."""
    return [round(float(p[0]), 4), round(float(p[2]), 4), round(float(-p[1]), 4)]


def setup_mood(scene: bpy.types.Scene, mood: str = "golden_hour"):
    """Configure sky, sun, fill light, and color management without altering geometry."""
    from datee_materials import set_emissive_time_of_day
    presets = {
        "day": {
            "sky": (0.36, 0.66, 0.98, 1.0), "world_str": 0.62,
            "sun_color": (1.0, 0.95, 0.85), "sun_energy": 5.4, "sun_rot": (0.72, 0.14, 0.72),
            "fill_color": (0.58, 0.78, 1.0), "fill_energy": 0.55,
            "exposure": -0.25,
        },
        "golden_hour": {
            "sky": (0.98, 0.60, 0.42, 1.0), "world_str": 0.52,
            "sun_color": (1.0, 0.72, 0.42), "sun_energy": 6.2, "sun_rot": (1.16, 0.12, 0.88),
            "fill_color": (0.56, 0.52, 0.92), "fill_energy": 0.36,
            "exposure": -0.20,
        },
        "sunset": {
            "sky": (0.92, 0.38, 0.38, 1.0), "world_str": 0.48,
            "sun_color": (1.0, 0.48, 0.24), "sun_energy": 5.2, "sun_rot": (1.32, 0.08, 1.02),
            "fill_color": (0.38, 0.36, 0.78), "fill_energy": 0.32,
            "exposure": -0.10,
        },
        "night": {
            "sky": (0.03, 0.05, 0.14, 1.0), "world_str": 0.38,
            "sun_color": (0.52, 0.68, 1.0), "sun_energy": 0.95, "sun_rot": (0.85, 0.25, 2.2),
            "fill_color": (0.14, 0.22, 0.48), "fill_energy": 0.22,
            "exposure": 0.25,
        },
        "overcast_rain": {
            "sky": (0.44, 0.52, 0.62, 1.0), "world_str": 0.70,
            "sun_color": (0.84, 0.88, 0.96), "sun_energy": 2.1, "sun_rot": (0.75, 0.1, 0.6),
            "fill_color": (0.54, 0.64, 0.78), "fill_energy": 0.65,
            "exposure": -0.15,
        },
    }
    cfg = presets.get(mood, presets["golden_hour"])
    world = scene.world
    if world is None:
        world = bpy.data.worlds.new("DateE_World")
        scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = next((n for n in nt.nodes if n.type == "BACKGROUND"), None)
    if bg is None:
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputWorld")
        bg = nt.nodes.new("ShaderNodeBackground")
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    # Create gradient sky using Generated Z when possible
    texcoord = next((n for n in nt.nodes if n.type == "TEX_COORD"), None) or nt.nodes.new("ShaderNodeTexCoord")
    sep = next((n for n in nt.nodes if n.type == "SEPXYZ"), None) or nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = next((n for n in nt.nodes if n.type == "VALTORGB"), None) or nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(texcoord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    c = cfg["sky"]
    zenith = (max(0.02, c[0] * 0.45), max(0.03, c[1] * 0.58), min(1.0, c[2] * 1.15), 1.0)
    horizon = (min(1.0, c[0] * 1.05), min(1.0, c[1] * 0.96), min(1.0, c[2] * 0.92), 1.0)
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = horizon
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = zenith
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = cfg["world_str"]

    light_col = get_collection("Lighting")
    sun = bpy.data.objects.get("DateE_Sun")
    if sun is None:
        ldata = bpy.data.lights.new("DateE_Sun", type="SUN")
        sun = bpy.data.objects.new("DateE_Sun", ldata)
        light_col.objects.link(sun)
    sun.data.color = cfg["sun_color"]
    sun.data.energy = cfg["sun_energy"]
    sun.data.angle = math.radians(2.2)
    sun.rotation_euler = cfg["sun_rot"]

    fill = bpy.data.objects.get("DateE_Fill")
    if fill is None:
        fdata = bpy.data.lights.new("DateE_Fill", type="SUN")
        fill = bpy.data.objects.new("DateE_Fill", fdata)
        light_col.objects.link(fill)
    fill.data.color = cfg["fill_color"]
    fill.data.energy = cfg["fill_energy"]
    fill.data.use_shadow = False
    fill.rotation_euler = (1.15, 0.0, cfg["sun_rot"][2] + math.pi)

    scene.view_settings.exposure = cfg["exposure"]
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:
        pass
    set_emissive_time_of_day(mood)


def look_camera(name: str, location, target, lens: float = 32.0, col=None) -> bpy.types.Object:
    cam = bpy.data.objects.get(name)
    if cam is None:
        cdata = bpy.data.cameras.new(name)
        cam = bpy.data.objects.new(name, cdata)
        (col or get_collection("Cameras")).objects.link(cam)
    cam.location = Vector(location)
    cam.data.lens = lens
    cam.data.clip_start = 0.1
    cam.data.clip_end = 4000.0
    direction = Vector(target) - Vector(location)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    return cam


def render_preview(filepath: str, location, target, lens: float = 32.0,
                   res=(960, 540), mood: str | None = None, samples: int = 16):
    scene = bpy.context.scene
    if mood is not None:
        setup_mood(scene, mood)
    look_camera("DateE_PreviewCam", location, target, lens=lens)
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = filepath
    if hasattr(scene, "eevee"):
        if hasattr(scene.eevee, "taa_render_samples"):
            scene.eevee.taa_render_samples = samples
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    return filepath


def _is_dynamic_or_anchor(obj: bpy.types.Object) -> bool:
    if obj.type != "MESH":
        return True
    if obj.name.startswith("COL_") or "PIVOT" in obj.name:
        return True
    cur = obj
    while cur is not None:
        if cur.get("datee_hide_indoor") or "PIVOT" in cur.name or cur.get("datee_pivot"):
            return True
        cur = cur.parent
    return False


def export_glb(filepath: str, objects=None, collections=None, export_extras: bool = True,
               export_yup: bool = True, export_apply: bool = True, merge_by_material: bool = False) -> dict:
    """Export selected objects or collections to GLB with clean glTF 2.0 settings.

    When merge_by_material=True, temporarily duplicates static meshes and joins
    them by material before export (leaving the editable .blend scene untouched!),
    dramatically cutting glTF node count, draw calls, and byte size.
    """
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    targets = []
    if collections:
        for col in collections:
            if isinstance(col, str):
                col = bpy.data.collections.get(col)
            if col is not None:
                for obj in col.all_objects:
                    targets.append(obj)
    if objects:
        targets.extend(objects)
    seen = {}
    for obj in targets:
        if obj.name not in seen:
            seen[obj.name] = obj
    target_list = list(seen.values())

    temp_objs = []
    temp_meshes = []
    bpy.ops.object.select_all(action="DESELECT")

    if merge_by_material and target_list:
        by_mat: dict[str, tuple[object, list[bpy.types.Object]]] = {}
        keep_as_is = []
        for obj in target_list:
            if _is_dynamic_or_anchor(obj):
                keep_as_is.append(obj)
                continue
            mat_obj = obj.data.materials[0] if (obj.data.materials and obj.data.materials[0]) else None
            mat_key = mat_obj.name if mat_obj else "__NOMAT__"
            # Keep optional preview layers independently hideable after batching.
            layer = obj.parent
            while layer and not layer.get("datee_layer"):
                layer = layer.parent
            if layer:
                mat_key = layer["datee_layer"] + "_" + mat_key
            if mat_key not in by_mat:
                by_mat[mat_key] = (mat_obj, [])
            by_mat[mat_key][1].append(obj)

        merged_list = []
        for mat_key, (mat_obj, group) in by_mat.items():
            # O(N) bmesh merge — avoids O(N^2) depsgraph churn from bpy.ops.object.join()!
            bm = bmesh.new()
            for obj in group:
                me_tmp = obj.data.copy()
                me_tmp.transform(obj.matrix_world)
                bm.from_mesh(me_tmp)
                bpy.data.meshes.remove(me_tmp)
            merged_me = bpy.data.meshes.new(f"Static_{mat_key}")
            bm.to_mesh(merged_me)
            bm.free()
            if mat_obj is not None:
                merged_me.materials.append(mat_obj)
            merged_obj = bpy.data.objects.new(f"Static_{mat_key}", merged_me)
            bpy.context.scene.collection.objects.link(merged_obj)
            temp_objs.append(merged_obj)
            temp_meshes.append(merged_me)
            merged_list.append(merged_obj)
        export_list = merged_list + keep_as_is
    else:
        export_list = target_list

    bpy.ops.object.select_all(action="DESELECT")
    for obj in export_list:
        obj.select_set(True)

    kwargs = dict(
        filepath=filepath,
        export_format="GLB",
        use_selection=bool(export_list),
        export_yup=export_yup,
        export_apply=export_apply,
        export_extras=export_extras,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=True,
    )
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    finally:
        for o in list(temp_objs):
            try:
                if o.name in bpy.data.objects:
                    bpy.data.objects.remove(o, do_unlink=True)
            except ReferenceError:
                pass
        for m in list(temp_meshes):
            try:
                if m.users == 0 and m.name in bpy.data.meshes:
                    bpy.data.meshes.remove(m)
            except ReferenceError:
                pass

    size_bytes = os.path.getsize(filepath)
    return {"path": filepath, "bytes": size_bytes, "objects": len(export_list)}


def save_blend(filepath: str):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=filepath)
    return filepath


def extract_anchors(prefix: str = "") -> list[dict]:
    """Collect DateE Empty anchors with both Blender and glTF coordinates."""
    anchors = []
    for obj in bpy.context.scene.objects:
        if obj.type == "EMPTY" and (not prefix or obj.name.startswith(prefix)):
            kind = obj.get("datee_anchor_kind")
            if kind:
                mw = obj.matrix_world
                pos = mw.translation
                anchors.append({
                    "id": obj.get("datee_id", obj.name),
                    "name": obj.name,
                    "kind": str(kind),
                    "blenderPos": [round(float(pos.x), 3), round(float(pos.y), 3), round(float(pos.z), 3)],
                    "gltfPos": b_to_gltf_pos(pos),
                    "yawDeg": round(math.degrees(mw.to_euler().z), 1),
                    "meta": {k: obj[k] for k in obj.keys() if k.startswith("datee_") and k not in ("datee_id", "datee_anchor_kind") and isinstance(obj[k], (str, int, float, bool))},
                })
    return anchors


def write_json(filepath: str, data):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    return filepath
