"""Build DateE's 3 real-world-inspired shared Global Destinations in Blender 5.2.

Coordinate convention:
  Three.js (x, y_up, z)  <->  Blender (x, -z, y_up)
  Using helper p(x, z, y) places every object at exact Three.js coordinates
  after glTF export (export_yup=True).

Outputs (Full + Low tiers, web-friendly size):
  - santorini_terrace_{full,low}.glb  (Oia, Santorini, Greece)
  - aurora_igloos_{full,low}.glb      (Kakslauttanen, Finnish Lapland)
  - kyoto_pavilion_{full,low}.glb     (Arashiyama / Heian, Kyoto, Japan)
"""
from __future__ import annotations

import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix, Vector


OUT_DIRS = [
    r"C:\Users\ffmou\Desktop\plans\DateE\work\DateE\web\public\models\destinations",
    r"C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE\web\public\models\destinations",
]
BLEND_DIR = r"C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE\desktop-assets\blender"


def p(x: float, z: float, y: float = 0.0) -> Vector:
    """Convert Three.js (x, z, y_up) into Blender world coordinates."""
    return Vector((x, -z, y))


def clear_scene() -> None:
    """Clear scene data safely without calling read_factory_settings (keeps Blender MCP alive)."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat)
    for light in list(bpy.data.lights):
        bpy.data.lights.remove(light)
    for cam in list(bpy.data.cameras):
        bpy.data.cameras.remove(cam)
    for world in list(bpy.data.worlds):
        bpy.data.worlds.remove(world)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.engine = "BLENDER_EEVEE"


def make_mat(
    name: str,
    color: tuple[float, float, float],
    roughness: float = 0.72,
    metallic: float = 0.0,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_textured_stone_mat(
    name: str,
    c1: tuple[float, float, float],
    c2: tuple[float, float, float],
    scale: float = 12.0,
    roughness: float = 0.85,
) -> bpy.types.Material:
    """Create a glTF-friendly material using base Principled BSDF plus subtle vertex-free color."""
    # Note: procedural shader nodes don't export to glTF directly; bake into crisp image or use
    # calibrated flat PBR + bevel geometry so Three.js & Blender match closely.
    avg = ((c1[0] + c2[0]) * 0.5, (c1[1] + c2[1]) * 0.5, (c1[2] + c2[2]) * 0.5)
    return make_mat(name, avg, roughness=roughness)


def ensure_col(name: str) -> bpy.types.Collection:
    col = bpy.data.collections.get(name)
    if not col:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj: bpy.types.Object, col: bpy.types.Collection) -> bpy.types.Object:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def add_box(
    name: str,
    x: float,
    z: float,
    y_base: float,
    w: float,
    d: float,
    h: float,
    mat: bpy.types.Material,
    col: bpy.types.Collection,
    bevel: float = 0.0,
    rot_y: float = 0.0,
) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((w, d, h, 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if bevel > 0.0:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = p(x, z, y_base + h * 0.5)
    obj.rotation_euler = (0.0, 0.0, rot_y)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_cyl(
    name: str,
    x: float,
    z: float,
    y_base: float,
    r1: float,
    r2: float,
    h: float,
    segs: int,
    mat: bpy.types.Material,
    col: bpy.types.Collection,
    smooth: bool = True,
) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    obj.location = p(x, z, y_base + h * 0.5)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_dome(
    name: str,
    x: float,
    z: float,
    y_base: float,
    radius: float,
    height_scale: float,
    u_segs: int,
    v_segs: int,
    mat: bpy.types.Material,
    col: bpy.types.Collection,
) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius)
    to_del = [v for v in bm.verts if v.co.z < -0.02]
    bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    for v in bm.verts:
        if v.co.z < 0:
            v.co.z = 0
        v.co.z *= height_scale
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = p(x, z, y_base)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_blob(
    name: str,
    x: float,
    z: float,
    y_center: float,
    sx: float,
    sy: float,
    sz: float,
    subdiv: int,
    mat: bpy.types.Material,
    col: bpy.types.Collection,
    seed: int = 1,
    jitter: float = 0.14,
) -> bpy.types.Object:
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        d = 1.0 + rng.uniform(-jitter, jitter)
        v.co.x *= sx * d
        v.co.y *= sz * d
        v.co.z *= sy * d
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = p(x, z, y_center)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_arch_opening_trim(
    name: str,
    x: float,
    z: float,
    y_base: float,
    width: float,
    height: float,
    depth: float,
    axis: str,
    mat_trim: bpy.types.Material,
    mat_door: bpy.types.Material,
    col: bpy.types.Collection,
    segs: int = 14,
) -> None:
    """Create a recessed Cycladic arched doorway or window silhouette mounted flush on a facade."""
    arch_r = width * 0.5
    body_h = max(0.2, height - arch_r)
    if axis == "x":
        # Facing +X or -X
        add_box(name + "_door", x, z, y_base, depth, width, body_h, mat_door, col)
        add_box(name + "_trim_l", x, z - width * 0.53, y_base, depth + 0.06, 0.14, body_h + 0.06, mat_trim, col)
        add_box(name + "_trim_r", x, z + width * 0.53, y_base, depth + 0.06, 0.14, body_h + 0.06, mat_trim, col)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=arch_r, radius2=arch_r, depth=depth)
        mesh = bpy.data.meshes.new(name + "_top")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name + "_top", mesh)
        obj.location = p(x, z, y_base + body_h)
        obj.rotation_euler = (0.0, math.pi * 0.5, 0.0)
        obj.data.materials.append(mat_door)
        link_obj(obj, col)
    else:
        add_box(name + "_door", x, z, y_base, width, depth, body_h, mat_door, col)
        add_box(name + "_trim_l", x - width * 0.53, z, y_base, 0.14, depth + 0.06, body_h + 0.06, mat_trim, col)
        add_box(name + "_trim_r", x + width * 0.53, z, y_base, 0.14, depth + 0.06, body_h + 0.06, mat_trim, col)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=arch_r, radius2=arch_r, depth=depth)
        mesh = bpy.data.meshes.new(name + "_top")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name + "_top", mesh)
        obj.location = p(x, z, y_base + body_h)
        obj.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
        obj.data.materials.append(mat_door)
        link_obj(obj, col)


def add_preview_lighting(sun_pos: tuple[float, float, float], sun_color: tuple[float, float, float], sun_energy: float, bg: tuple[float, float, float], bg_strength: float = 1.0) -> None:
    world = bpy.data.worlds.new("PreviewWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg_node = world.node_tree.nodes.get("Background")
    bg_node.inputs["Color"].default_value = (*bg, 1.0)
    bg_node.inputs["Strength"].default_value = bg_strength
    sun_data = bpy.data.lights.new("PreviewSun", type="SUN")
    sun_data.energy = sun_energy
    sun_data.color = sun_color
    sun_obj = bpy.data.objects.new("PreviewSun", sun_data)
    sun_obj.location = p(*sun_pos)
    direction = Vector((0, 0, 1.5)) - sun_obj.location
    sun_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(sun_obj)


def export_collection_glb(col_name: str, out_name: str) -> None:
    for out_dir in OUT_DIRS:
        os.makedirs(out_dir, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    col = bpy.data.collections[col_name]
    for obj in col.all_objects:
        if obj.type == "MESH":
            obj.select_set(True)
    first_path = os.path.join(OUT_DIRS[0], out_name)
    bpy.ops.export_scene.gltf(
        filepath=first_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    with open(first_path, "rb") as src:
        raw = src.read()
    for out_dir in OUT_DIRS[1:]:
        with open(os.path.join(out_dir, out_name), "wb") as dst:
            dst.write(raw)
    print(f"Exported {out_name}: {len(raw):,} bytes")


# ---------------------------------------------------------------------------
# 1. SANTORINI CLIFFSIDE TERRACE (Oia, Greece)
# ---------------------------------------------------------------------------
def build_santorini(tier: str = "full") -> None:
    clear_scene()
    col = ensure_col("santorini_terrace")
    full = tier == "full"
    bev = 0.06 if full else 0.0
    segs = 28 if full else 14

    m_white = make_mat("San_Limewash", (0.94, 0.93, 0.90), roughness=0.84)
    m_white_warm = make_mat("San_LimewashWarm", (0.93, 0.87, 0.81), roughness=0.86)
    m_terracotta = make_mat("San_Terracotta", (0.76, 0.42, 0.31), roughness=0.80)
    m_flagstone = make_mat("San_Flagstone", (0.85, 0.81, 0.76), roughness=0.88)
    m_grout = make_mat("San_Grout", (0.64, 0.60, 0.56), roughness=0.92)
    m_cobalt = make_mat("San_CobaltDome", (0.05, 0.24, 0.66), roughness=0.34, metallic=0.05)
    m_door_blue = make_mat("San_ShutterBlue", (0.08, 0.34, 0.68), roughness=0.52)
    m_brass = make_mat("San_Brass", (0.82, 0.64, 0.28), roughness=0.28, metallic=0.92)
    m_cliff = make_mat("San_VolcanicCliff", (0.23, 0.16, 0.14), roughness=0.95)
    m_cliff_ochre = make_mat("San_CliffOchre", (0.45, 0.29, 0.22), roughness=0.92)
    m_sea = make_mat("San_AegeanSea", (0.05, 0.26, 0.48), roughness=0.14, metallic=0.1)
    m_pool = make_mat("San_InfinityPool", (0.09, 0.68, 0.79), roughness=0.08, emission=(0.08, 0.45, 0.58), emission_strength=0.35)
    m_wood = make_mat("San_Driftwood", (0.46, 0.34, 0.24), roughness=0.78)
    m_linen = make_mat("San_Linen", (0.96, 0.94, 0.89), roughness=0.9)
    m_pink = make_mat("San_Bougainvillea", (0.82, 0.12, 0.42), roughness=0.72)
    m_pink_lt = make_mat("San_BougainvilleaLight", (0.94, 0.26, 0.56), roughness=0.68)
    m_leaf = make_mat("San_OliveLeaf", (0.20, 0.38, 0.20), roughness=0.75)
    m_lantern = make_mat("San_WarmLantern", (1.0, 0.78, 0.42), roughness=0.2, emission=(1.0, 0.72, 0.34), emission_strength=4.5)
    m_win_glow = make_mat("San_WindowGlow", (1.0, 0.82, 0.52), roughness=0.25, emission=(1.0, 0.72, 0.32), emission_strength=1.8)
    m_marble = make_mat("San_Marble", (0.95, 0.95, 0.96), roughness=0.22)

    # Volcanic cliff base descending sharply under the caldera overlook
    add_box("Cliff_Core", 0, 1.5, -18.5, 31.0, 29.0, 18.5, m_cliff, col, bevel=0.35 if full else 0.0)
    rng = random.Random(42)
    for i in range(18 if full else 9):
        cx = rng.uniform(-16.5, 16.5)
        cz = rng.uniform(-14.5, -10.8) if i < 12 else rng.uniform(-9.0, 13.0)
        if i >= 12:
            cx = -16.8 if i % 2 == 0 else 16.8
        add_blob(
            f"Cliff_Crag_{i}", cx, cz, rng.uniform(-10.5, -1.5),
            rng.uniform(3.2, 6.2), rng.uniform(4.2, 8.2), rng.uniform(2.5, 4.8),
            2 if full else 1, m_cliff if i % 3 else m_cliff_ochre, col, seed=100 + i, jitter=0.22
        )

    # Deep Aegean Sea + distant Santorini headland caldera arc
    add_box("Aegean_Sea", 0, -32.0, -18.5, 220.0, 180.0, 0.5, m_sea, col)
    add_blob("Distant_Caldera_W", -38.0, -76.0, -15.5, 30.0, 9.5, 12.0, 2 if full else 1, m_cliff, col, seed=7, jitter=0.18)
    add_blob("Distant_Caldera_E", 28.0, -82.0, -16.0, 38.0, 11.0, 13.0, 2 if full else 1, m_cliff_ochre, col, seed=8, jitter=0.18)
    for i in range(8 if full else 4):
        add_box(f"Distant_Village_{i}", -48 + i * 3.8, -73.0, -6.5 + (i % 3) * 1.1, 2.2, 1.8, 1.5, m_white, col)

    # Lower cobbled promenade (y = 0.0, z in [3.0, 14.5])
    add_box("Lower_Deck", 0, 8.75, -0.35, 28.6, 11.5, 0.35, m_flagstone, col)
    # Upper caldera overlook terrace (y = 0.6, z in [-11.5, 0.5])
    add_box("Upper_Deck", 0, -5.5, -0.35, 28.6, 12.0, 0.95, m_flagstone, col)

    # Subtle Cycladic white-grout flagstone inlays on walkways
    if full:
        for rz in (5.0, 7.0, 9.0, 11.0, 13.0):
            add_box(f"Groove_L_{rz}", 0, rz, 0.002, 12.0, 0.09, 0.015, m_grout, col)
        for rx in (-4.8, -2.4, 0.0, 2.4, 4.8):
            add_box(f"Groove_L_X_{rx}", rx, 9.0, 0.002, 0.09, 10.6, 0.015, m_grout, col)
        for rz in (-5.2, -3.2, -1.2):
            add_box(f"Groove_U_{rz}", 0, rz, 0.602, 13.5, 0.09, 0.015, m_grout, col)

    # Smooth broad stone stairs (x in [-3.4, 3.4], z in [0.5, 3.0], y: 0 -> 0.6)
    n_steps = 6
    for i in range(n_steps):
        t = (i + 1) / n_steps
        sz = 3.0 - (i + 0.5) * (2.5 / n_steps)
        sh = 0.6 * t
        add_box(f"Step_{i}", 0, sz, 0.0, 6.8, 2.5 / n_steps + 0.04, sh, m_white_warm if i % 2 else m_flagstone, col, bevel=0.02 if full else 0.0)
    # Flanking curved cheek walls beside the steps
    for sx in (-3.65, 3.65):
        add_box(f"StepWall_{sx}", sx, 1.75, 0.0, 0.55, 2.6, 1.05, m_white, col, bevel=bev)
        # Brass lantern atop each stair cheek pillar
        add_box(f"StepLanternBase_{sx}", sx, 2.75, 1.05, 0.36, 0.36, 0.14, m_brass, col)
        add_cyl(f"StepLanternGlass_{sx}", sx, 2.75, 1.19, 0.13, 0.15, 0.34, 8, m_lantern, col)
        add_cyl(f"StepLanternCap_{sx}", sx, 2.75, 1.53, 0.22, 0.02, 0.14, 8, m_brass, col)

    # Retain terrace side ledges for x beyond stair width
    add_box("Terrace_Riser_W", -8.8, 1.75, 0.0, 9.6, 2.5, 0.6, m_white, col)
    add_box("Terrace_Riser_E", 8.8, 1.75, 0.0, 9.6, 2.5, 0.6, m_white, col)

    # Perimeter low whitewashed Cycladic parapet walls
    add_box("Parapet_N_W", -9.2, -11.2, 0.6, 9.8, 0.6, 0.92, m_white, col, bevel=bev)
    add_box("Parapet_N_E", 9.2, -11.2, 0.6, 9.8, 0.6, 0.92, m_white, col, bevel=bev)
    add_box("Parapet_N_Inf", 0, -10.5, 0.6, 9.4, 0.32, 0.28, m_white, col)
    add_box("Parapet_S_W", -8.5, 14.0, 0.0, 11.4, 0.65, 0.92, m_white, col, bevel=bev)
    add_box("Parapet_S_E", 8.5, 14.0, 0.0, 11.4, 0.65, 0.92, m_white, col, bevel=bev)
    add_box("Parapet_W", -13.9, 1.4, 0.0, 0.65, 25.8, 1.5, m_white, col, bevel=bev)
    add_box("Parapet_E", 13.9, 1.4, 0.0, 0.65, 25.8, 1.5, m_white, col, bevel=bev)
    # Terracotta coping accents on parapet caps
    add_box("Coping_NW", -9.2, -11.2, 1.52, 9.9, 0.72, 0.09, m_terracotta, col)
    add_box("Coping_NE", 9.2, -11.2, 1.52, 9.9, 0.72, 0.09, m_terracotta, col)

    # Infinity Caldera Reflecting Pool (x in [-4.4, 4.4], z in [-10.2, -6.2])
    add_box("Pool_Rim_S", 0, -6.15, 0.6, 9.3, 0.48, 0.22, m_white, col, bevel=0.03 if full else 0.0)
    add_box("Pool_Rim_W", -4.48, -8.2, 0.6, 0.48, 4.2, 0.22, m_white, col, bevel=0.03 if full else 0.0)
    add_box("Pool_Rim_E", 4.48, -8.2, 0.6, 0.48, 4.2, 0.22, m_white, col, bevel=0.03 if full else 0.0)
    add_box("Pool_Water", 0, -8.2, 0.62, 8.75, 4.05, 0.14, m_pool, col)

    # HERO 1: West Cobalt-Blue Domed Cycladic Church (-9.5, -3.8)
    cx, cz, cy = -9.5, -3.8, 0.6
    add_box("Church_Base", cx, cz, cy, 6.0, 6.0, 3.6, m_white, col, bevel=0.14 if full else 0.0)
    add_box("Church_Cornice", cx, cz, cy + 3.55, 6.25, 6.25, 0.22, m_white_warm, col, bevel=0.04 if full else 0.0)
    add_cyl("Church_Drum", cx, cz, cy + 3.7, 2.05, 2.0, 1.35, segs, m_white, col)
    # Small blue-trimmed drum windows
    for ang in range(0, 360, 60 if full else 90):
        rad = math.radians(ang)
        wx = cx + math.cos(rad) * 1.98
        wz = cz + math.sin(rad) * 1.98
        add_box(f"DrumWin_{ang}", wx, wz, cy + 4.1, 0.26, 0.26, 0.56, m_win_glow, col, rot_y=-rad)
    # Iconic cobalt dome + white ring + golden cross
    add_cyl("Church_DomeRing", cx, cz, cy + 4.95, 2.15, 2.15, 0.18, segs, m_white, col)
    add_dome("Church_CobaltDome", cx, cz, cy + 5.05, 2.08, 1.05, segs, 14 if full else 8, m_cobalt, col)
    add_cyl("Church_LanternBase", cx, cz, cy + 7.12, 0.34, 0.34, 0.36, 12, m_white, col)
    add_box("Church_Cross_V", cx, cz, cy + 7.42, 0.12, 0.12, 1.05, m_brass, col)
    add_box("Church_Cross_H", cx, cz, cy + 7.92, 0.65, 0.12, 0.12, m_brass, col)
    # Iconic Cycladic Bell Gable (east facade facing the plaza!)
    add_box("Belfry_Wall", cx + 2.8, cz + 0.0, cy + 3.65, 0.52, 2.9, 2.15, m_white, col, bevel=0.06 if full else 0.0)
    add_dome("Belfry_ArchTop", cx + 2.8, cz, cy + 5.75, 1.05, 0.72, 16, 8, m_white, col)
    for bz in (-0.75, 0.0, 0.75):
        add_box(f"Bell_Void_{bz}", cx + 2.86, cz + bz, cy + 4.15, 0.45, 0.5, 0.85, m_door_blue, col)
        add_cyl(f"Bell_Brass_{bz}", cx + 2.92, cz + bz, cy + 4.32, 0.16, 0.08, 0.32, 10, m_brass, col)
    # Church arched blue entry door facing east
    add_arch_opening_trim("Church_Door", cx + 3.05, cz, cy, 1.55, 2.45, 0.2, "x", m_white_warm, m_door_blue, col)
    # Side church window facing south
    add_arch_opening_trim("Church_WinS", cx, cz + 3.05, cy + 1.1, 1.05, 1.5, 0.18, "z", m_white_warm, m_win_glow, col)

    # HERO 2: West Lower Cycladic Villa (-10.5, 6.8)
    add_box("VillaW_Body", -10.5, 6.8, 0.0, 5.6, 5.8, 3.8, m_white_warm, col, bevel=0.14 if full else 0.0)
    add_box("VillaW_Upper", -10.8, 7.2, 3.8, 3.8, 3.6, 2.2, m_white, col, bevel=0.1 if full else 0.0)
    add_arch_opening_trim("VillaW_Door", -7.66, 6.8, 0.0, 1.25, 2.25, 0.2, "x", m_terracotta, m_door_blue, col)
    add_arch_opening_trim("VillaW_Win1", -7.66, 4.9, 1.35, 0.85, 1.15, 0.18, "x", m_terracotta, m_win_glow, col)
    add_arch_opening_trim("VillaW_Win2", -8.86, 7.2, 4.25, 0.8, 1.1, 0.16, "x", m_door_blue, m_win_glow, col)

    # HERO 3: East Tiered Cave Villa (10.2, 4.2)
    add_box("VillaE_Body", 10.2, 4.2, 0.0, 6.0, 7.0, 4.0, m_white, col, bevel=0.14 if full else 0.0)
    add_box("VillaE_Upper", 10.6, 4.6, 4.0, 4.4, 4.6, 2.5, m_white_warm, col, bevel=0.12 if full else 0.0)
    add_box("VillaE_BalconyRail", 8.05, 4.6, 4.0, 0.24, 4.6, 0.9, m_white, col)
    add_dome("VillaE_VaultRoof", 10.6, 4.6, 6.45, 2.1, 0.42, 18 if full else 10, 8, m_white, col)
    add_arch_opening_trim("VillaE_Door", 7.16, 4.2, 0.0, 1.35, 2.35, 0.2, "x", m_white_warm, m_door_blue, col)
    add_arch_opening_trim("VillaE_Win1", 7.16, 1.9, 1.35, 0.9, 1.25, 0.18, "x", m_door_blue, m_win_glow, col)
    add_arch_opening_trim("VillaE_Win2", 7.16, 6.3, 1.35, 0.9, 1.25, 0.18, "x", m_door_blue, m_win_glow, col)
    add_arch_opening_trim("VillaE_TopWin", 8.36, 4.6, 4.4, 1.0, 1.35, 0.18, "x", m_door_blue, m_win_glow, col)

    # East Pergola Lounge with Bougainvillea & Marble Cafe Tables (x in [6.5, 11.5], z in [-6.8, -2.2])
    py = 0.6
    for px in (6.5, 11.5):
        for pz in (-2.2, -6.8):
            add_box(f"PergolaPost_{px}_{pz}", px, pz, py, 0.48, 0.48, 2.95, m_white, col, bevel=0.04 if full else 0.0)
            add_box(f"PergolaCap_{px}_{pz}", px, pz, py + 2.95, 0.62, 0.62, 0.12, m_white_warm, col)
    # Cross beams + slats clearly visible
    for pz in (-2.2, -6.8):
        add_box(f"PergolaBeamX_{pz}", 9.0, pz, py + 3.05, 5.8, 0.28, 0.24, m_wood, col)
    for px in (6.5, 11.5):
        add_box(f"PergolaBeamZ_{px}", px, -4.5, py + 3.05, 0.28, 5.4, 0.24, m_wood, col)
    n_slats = 11 if full else 6
    for i in range(n_slats):
        sx = 6.3 + i * (5.4 / max(1, n_slats - 1))
        add_box(f"PergolaSlat_{i}", sx, -4.5, py + 3.24, 0.14, 5.5, 0.12, m_wood, col)
    # Soft white linen canopy drape stripes
    add_box("PergolaDrape1", 7.85, -4.5, py + 3.16, 1.15, 4.4, 0.04, m_linen, col)
    add_box("PergolaDrape2", 10.15, -4.5, py + 3.16, 1.15, 4.4, 0.04, m_linen, col)
    # Two marble bistro tables + cobalt-blue bistro chairs + brass lanterns
    for i, tz in enumerate((-3.5, -5.7)):
        add_cyl(f"BistroBase_{i}", 9.0, tz, py, 0.34, 0.08, 0.72, 12, m_brass, col)
        add_cyl(f"BistroTop_{i}", 9.0, tz, py + 0.72, 0.56, 0.56, 0.06, 18 if full else 10, m_marble, col)
        add_cyl(f"BistroCandle_{i}", 9.0, tz, py + 0.78, 0.07, 0.07, 0.18, 8, m_lantern, col)
        for ch_x in (8.15, 9.85):
            add_box(f"ChairSeat_{i}_{ch_x}", ch_x, tz, py + 0.42, 0.42, 0.42, 0.06, m_door_blue, col)
            add_box(f"ChairBack_{i}_{ch_x}", ch_x + (-0.18 if ch_x < 9 else 0.18), tz, py + 0.48, 0.06, 0.42, 0.48, m_door_blue, col)
            for lx in (-0.16, 0.16):
                for lz in (-0.16, 0.16):
                    add_box(f"ChairLeg_{i}_{ch_x}_{lx}_{lz}", ch_x + lx, tz + lz, py, 0.05, 0.05, 0.42, m_wood, col)

    # Terracotta amphora planters + refined clustered bougainvillea!
    def add_bougainvillea_cluster(prefix: str, cx: float, cz: float, cy0: float, scale: float, seed_base: int) -> None:
        offsets = [
            (0.0, 0.0, 0.0, 0.34, m_leaf),
            (-0.28, 0.16, -0.08, 0.24, m_leaf),
            (0.28, -0.14, 0.04, 0.26, m_pink),
            (-0.18, -0.20, 0.18, 0.28, m_pink_lt),
            (0.14, 0.22, 0.22, 0.26, m_pink),
            (0.0, 0.0, 0.32, 0.24, m_pink_lt),
        ]
        for j, (ox, oz, oy, r, mat) in enumerate(offsets):
            add_blob(f"{prefix}_{j}", cx + ox * scale, cz + oz * scale, cy0 + oy * scale, r * scale, r * 0.78 * scale, r * scale, 1, mat, col, seed=seed_base + j, jitter=0.18)

    planters = [
        (-5.8, 10.6, 0.0), (5.8, 10.6, 0.0),
        (-5.4, 3.8, 0.0), (5.6, 3.8, 0.0),
        (-6.2, -7.8, 0.6), (6.0, -7.8, 0.6),
    ]
    for i, (px, pz, py0) in enumerate(planters):
        add_cyl(f"Amphora_{i}", px, pz, py0, 0.28, 0.42, 0.68, 12, m_terracotta, col)
        add_cyl(f"AmphoraRim_{i}", px, pz, py0 + 0.68, 0.46, 0.42, 0.1, 12, m_terracotta, col)
        add_bougainvillea_cluster(f"PlanterCluster_{i}", px, pz, py0 + 0.92, 1.0, 20 + i * 7)

    # Trailing bougainvillea accent clusters draped cleanly along eaves & pergola corners
    boug_spots = [
        (7.1, 1.5, 4.05, 1.15), (7.1, 6.2, 4.1, 1.05),
        (6.5, -2.2, 3.92, 1.05), (6.5, -6.8, 3.92, 1.0),
        (-7.4, 5.2, 3.9, 1.05), (-6.4, -2.0, 4.25, 0.95),
    ]
    for i, (bx, bz, by0, sc) in enumerate(boug_spots):
        add_bougainvillea_cluster(f"BougCluster_{i}", bx, bz, by0, sc, 70 + i * 9)

    if full:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "santorini_terrace.blend"))
    export_collection_glb("santorini_terrace", f"santorini_terrace_{tier}.glb")
    add_preview_lighting((-28, -42, 17), (1.0, 0.86, 0.64), 3.4, (0.94, 0.64, 0.50), 1.1)


# ---------------------------------------------------------------------------
# 2. LAPLAND AURORA GLASS IGLOOS (Kakslauttanen, Finland)
# ---------------------------------------------------------------------------
def add_glass_igloo(prefix: str, cx: float, cz: float, radius: float, full: bool, col: bpy.types.Collection, mats: dict) -> None:
    segs = 18 if full else 10
    # Circular snow-cleared timber base ring
    add_cyl(prefix + "_Base", cx, cz, 0.0, radius + 0.25, radius + 0.18, 0.42, segs, mats["wood_dark"], col)
    # Warm wooden floor disc inside
    add_cyl(prefix + "_Floor", cx, cz, 0.42, radius - 0.08, radius - 0.08, 0.08, segs, mats["wood_warm"], col)
    # Cozy glowing bed & headboard inside the igloo!
    add_box(prefix + "_BedFrame", cx, cz - 0.2, 0.5, radius * 0.82, radius * 0.92, 0.34, mats["wood_dark"], col)
    add_box(prefix + "_Duvet", cx, cz - 0.15, 0.84, radius * 0.78, radius * 0.86, 0.24, mats["linen"], col, bevel=0.06 if full else 0.0)
    add_box(prefix + "_Pillow", cx, cz - 0.68, 1.05, radius * 0.62, 0.42, 0.18, mats["amber_glow"], col)
    # Warm pendant sphere glowing from center ceiling
    add_blob(prefix + "_Lamp", cx, cz, radius * 0.78, 0.22, 0.22, 0.22, 1, mats["lamp"], col, jitter=0.0)
    # Thermal glass dome (semi-transparent warm glow so it shines like Kakslauttanen!)
    add_dome(prefix + "_Glass", cx, cz, 0.42, radius, 0.92, segs, 10 if full else 6, mats["glass"], col)
    # Crisp geodesic dark-timber mullion ribs over glass dome
    rib_count = 10 if full else 6
    for i in range(rib_count):
        ang = (math.pi * 2.0 * i) / rib_count
        bm = bmesh.new()
        steps = 10 if full else 6
        pts = []
        for s in range(steps + 1):
            phi = (math.pi * 0.5 * s) / steps
            r_xy = (radius + 0.04) * math.cos(phi)
            y_h = 0.42 + (radius * 0.92 + 0.04) * math.sin(phi)
            pts.append(p(cx + math.cos(ang) * r_xy, cz + math.sin(ang) * r_xy, y_h))
        for s in range(steps):
            a, b = pts[s], pts[s + 1]
            mid = (a + b) * 0.5
            vec = b - a
            length = vec.length
            if length < 1e-4:
                continue
            quat = vec.normalized().to_track_quat("Z", "Y")
            m = Matrix.Translation(mid) @ quat.to_matrix().to_4x4() @ Matrix.Diagonal((0.06, 0.06, length + 0.02, 1.0))
            bmesh.ops.create_cube(bm, size=1.0, matrix=m)
        mesh = bpy.data.meshes.new(f"{prefix}_Rib_{i}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"{prefix}_Rib_{i}", mesh)
        obj.data.materials.append(mats["mullion"])
        link_obj(obj, col)
    # Horizontal mullion rings
    for phi_deg in ((24, 52) if full else (36,)):
        phi = math.radians(phi_deg)
        rr = (radius + 0.045) * math.cos(phi)
        yy = 0.42 + (radius * 0.92 + 0.045) * math.sin(phi)
        bpy.ops.mesh.primitive_torus_add(
            major_segments=segs, minor_segments=6, major_radius=rr, minor_radius=0.045, location=p(cx, cz, yy)
        )
        ring = bpy.context.active_object
        ring.name = f"{prefix}_Ring_{phi_deg}"
        ring.data.materials.append(mats["mullion"])
        link_obj(ring, col)
    # Silver-grey Kelo-pine vestibule entry facing toward the central firepit with recessed timber door
    dx, dz = -cx, -1.5 - cz
    dist = math.hypot(dx, dz) or 1.0
    ux, uz = dx / dist, dz / dist
    yaw = math.atan2(-ux, uz)
    vx, vz = cx + ux * (radius * 0.96), cz + uz * (radius * 0.96)
    add_box(prefix + "_Vestibule", vx, vz, 0.0, 1.4, 1.3, 2.05, mats["kelo"], col, rot_y=yaw)
    add_box(prefix + "_VestDoor", vx + ux * 0.62, vz + uz * 0.62, 0.12, 0.86, 0.12, 1.72, mats["wood_dark"], col, rot_y=yaw)
    add_box(prefix + "_VestWin", vx + ux * 0.66, vz + uz * 0.66, 1.18, 0.42, 0.10, 0.48, mats["amber_glow"], col, rot_y=yaw)
    add_box(prefix + "_VestRoof", vx, vz, 2.05, 1.68, 1.60, 0.26, mats["snow"], col, rot_y=yaw)


def add_snow_spruce(name: str, cx: float, cz: float, scale: float, full: bool, col: bpy.types.Collection, mats: dict) -> None:
    add_cyl(name + "_Trunk", cx, cz, 0.0, 0.22 * scale, 0.14 * scale, 1.8 * scale, 8, mats["wood_dark"], col)
    tiers = 4 if full else 3
    for t in range(tiers):
        yy = (1.35 + t * 1.15) * scale
        rr = (1.95 - t * 0.42) * scale
        hh = (1.9 - t * 0.22) * scale
        add_cyl(f"{name}_Pine_{t}", cx, cz, yy, rr, 0.08 * scale, hh, 9 if full else 6, mats["pine"], col, smooth=False)
        add_cyl(f"{name}_Snow_{t}", cx, cz, yy + hh * 0.42, rr * 0.88, 0.05 * scale, hh * 0.56, 9 if full else 6, mats["snow"], col, smooth=True)


def build_aurora(tier: str = "full") -> None:
    clear_scene()
    col = ensure_col("aurora_igloos")
    full = tier == "full"
    mats = {
        "snow": make_mat("Aur_Snow", (0.86, 0.92, 0.97), roughness=0.78),
        "snow_drift": make_mat("Aur_SnowDrift", (0.80, 0.88, 0.95), roughness=0.82),
        "kelo": make_mat("Aur_KeloPine", (0.42, 0.41, 0.40), roughness=0.90),
        "wood_dark": make_mat("Aur_DarkTimber", (0.20, 0.13, 0.09), roughness=0.82),
        "wood_warm": make_mat("Aur_WarmCedar", (0.56, 0.36, 0.20), roughness=0.68),
        "mullion": make_mat("Aur_Mullion", (0.14, 0.16, 0.20), roughness=0.45, metallic=0.45),
        "linen": make_mat("Aur_Duvet", (0.95, 0.91, 0.84), roughness=0.92),
        "pine": make_mat("Aur_Spruce", (0.09, 0.20, 0.14), roughness=0.88),
        "stone": make_mat("Aur_Stone", (0.30, 0.32, 0.36), roughness=0.92),
        "ice": make_mat("Aur_FrozenPond", (0.32, 0.56, 0.72), roughness=0.1, metallic=0.25),
        "glass": make_mat("Aur_ThermalGlass", (1.0, 0.80, 0.48), roughness=0.08, emission=(1.0, 0.68, 0.28), emission_strength=0.95, alpha=0.42),
        "amber_glow": make_mat("Aur_AmberGlow", (1.0, 0.72, 0.32), roughness=0.3, emission=(1.0, 0.66, 0.22), emission_strength=2.6),
        "lamp": make_mat("Aur_LampCore", (1.0, 0.88, 0.60), roughness=0.15, emission=(1.0, 0.80, 0.38), emission_strength=5.5),
        "ember": make_mat("Aur_Ember", (1.0, 0.36, 0.08), roughness=0.4, emission=(1.0, 0.38, 0.08), emission_strength=6.5),
    }

    # Wide snow valley floor
    add_box("Snow_Ground", 0, 0, -0.5, 96.0, 96.0, 0.5, mats["snow"], col)
    rng = random.Random(108)
    for i in range(14 if full else 7):
        ang = (math.pi * 2.0 * i) / (14 if full else 7)
        rr = rng.uniform(17.5, 22.5)
        add_blob(f"SnowBank_{i}", math.cos(ang) * rr, math.sin(ang) * rr, -0.1, rng.uniform(4.2, 6.8), rng.uniform(1.0, 2.2), rng.uniform(3.2, 5.2), 2 if full else 1, mats["snow_drift"], col, seed=200 + i)

    # Raised timber boardwalk cross-spine (y = 0.16) with crisp plank slats
    add_box("Boardwalk_NS", 0, 1.75, 0.0, 4.0, 23.5, 0.14, mats["wood_dark"], col)
    add_box("Boardwalk_EW", 0, 0.0, 0.0, 24.0, 3.2, 0.14, mats["wood_dark"], col)
    if full:
        for i in range(42):
            pz = -9.8 + i * 0.56
            add_box(f"PlankNS_{i}", 0, pz, 0.135, 3.85, 0.48, 0.03, mats["wood_warm"], col)
        for i in range(42):
            px = -11.6 + i * 0.56
            add_box(f"PlankEW_{i}", px, 0.0, 0.135, 0.48, 3.05, 0.03, mats["wood_warm"], col)
    else:
        add_box("BoardwalkTop_NS", 0, 1.75, 0.14, 3.85, 23.4, 0.025, mats["wood_warm"], col)
        add_box("BoardwalkTop_EW", 0, 0.0, 0.14, 23.8, 3.05, 0.025, mats["wood_warm"], col)
    # Central plaza plank circle around firepit
    add_cyl("Firepit_Deck", 0, -1.5, 0.0, 4.6, 4.6, 0.16, 24 if full else 14, mats["wood_warm"], col)

    # Warm wooden bollard lamps along boardwalk
    for bz in (10.5, 6.5, 2.8, -6.4, -8.8):
        for bx in (-2.15, 2.15):
            add_box(f"Bollard_{bx}_{bz}", bx, bz, 0.0, 0.16, 0.16, 0.85, mats["wood_dark"], col)
            add_box(f"BollardGlow_{bx}_{bz}", bx, bz, 0.62, 0.19, 0.19, 0.16, mats["lamp"], col)

    # Central stone firepit ring + crossed firewood logs + layered flame cones (x=0, z=-1.5)
    for i in range(12 if full else 8):
        ang = (math.pi * 2.0 * i) / (12 if full else 8)
        add_box(f"FireStone_{i}", math.cos(ang) * 0.92, -1.5 + math.sin(ang) * 0.92, 0.15, 0.42, 0.34, 0.46, mats["stone"], col, bevel=0.06 if full else 0.0, rot_y=-ang)
    add_cyl("FireEmbers", 0, -1.5, 0.16, 0.72, 0.65, 0.18, 12, mats["ember"], col)
    for li, ang in enumerate((0.2, 1.25, 2.3)):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.09, radius2=0.08, depth=1.05)
        mesh = bpy.data.meshes.new(f"FireLog_{li}")
        bm.to_mesh(mesh); bm.free()
        obj = bpy.data.objects.new(f"FireLog_{li}", mesh)
        obj.location = p(0, -1.5, 0.42)
        obj.rotation_euler = (1.18, 0.0, ang)
        obj.data.materials.append(mats["wood_dark"])
        link_obj(obj, col)
    add_cyl("FireFlameOuter", 0, -1.5, 0.38, 0.42, 0.04, 0.92, 10, mats["ember"], col)
    add_cyl("FireFlameInner", 0, -1.5, 0.42, 0.24, 0.03, 0.68, 10, mats["lamp"], col)
    # 4 rustic slatted timber benches with legs facing the firepit
    for i, ang_deg in enumerate((45, 135, 225, 315)):
        ang = math.radians(ang_deg)
        bx, bz = math.cos(ang) * 3.1, -1.5 + math.sin(ang) * 3.1
        rot = -ang + math.pi * 0.5
        add_box(f"BenchSeat_{i}", bx, bz, 0.46, 1.52, 0.48, 0.08, mats["wood_warm"], col, rot_y=rot)
        add_box(f"BenchLegL_{i}", bx - math.sin(ang) * 0.52, bz + math.cos(ang) * 0.52, 0.16, 0.14, 0.42, 0.30, mats["wood_dark"], col, rot_y=rot)
        add_box(f"BenchLegR_{i}", bx + math.sin(ang) * 0.52, bz - math.cos(ang) * 0.52, 0.16, 0.14, 0.42, 0.30, mats["wood_dark"], col, rot_y=rot)

    # 4 HERO Geodesic Thermal Glass Igloos
    add_glass_igloo("Igloo_NW", -7.8, -5.8, 2.75, full, col, mats)
    add_glass_igloo("Igloo_NE", 7.8, -5.8, 2.75, full, col, mats)
    add_glass_igloo("Igloo_W", -11.0, 4.2, 2.55, full, col, mats)
    add_glass_igloo("Igloo_E", 11.0, 4.2, 2.55, full, col, mats)

    # HERO Kelo-pine Arctic Reception Lodge (0, -11.6)
    add_box("Lodge_Base", 0, -11.6, 0.0, 10.6, 4.6, 0.38, mats["stone"], col)
    add_box("Lodge_Body", 0, -11.6, 0.38, 10.2, 4.2, 2.85, mats["kelo"], col, bevel=0.06 if full else 0.0)
    # Glowing tall Nordic lodge windows + porch door
    for wx in (-3.2, -1.6, 1.6, 3.2):
        add_box(f"Lodge_Win_{wx}", wx, -9.47, 1.05, 1.12, 0.12, 1.65, mats["amber_glow"], col)
        add_box(f"Lodge_WinBar_{wx}", wx, -9.41, 1.82, 1.18, 0.16, 0.08, mats["wood_dark"], col)
    add_box("Lodge_Door", 0, -9.47, 0.38, 1.35, 0.14, 2.25, mats["wood_dark"], col)
    add_box("Lodge_PorchLamp", 0, -9.1, 2.45, 0.35, 0.35, 0.3, mats["lamp"], col)
    # Snow-laden pitched gable roof meeting at a clean ridge beam + horizontal kelo log facade accents
    if full:
        for ly in (0.68, 1.05, 1.42, 1.79, 2.16, 2.53, 2.90):
            add_box(f"LodgeLog_{ly}", 0, -9.49, ly, 10.35, 0.12, 0.08, mats["wood_dark"], col)
    for side in (-1, 1):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((11.4, 3.25, 0.36, 1.0)))
        mesh = bpy.data.meshes.new(f"Lodge_Roof_{side}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"Lodge_Roof_{side}", mesh)
        obj.location = p(0, -11.6 + side * 1.32, 3.72)
        obj.rotation_euler = (side * 0.46, 0.0, 0.0)
        obj.data.materials.append(mats["snow"])
        link_obj(obj, col)
    # Timber gable ridge beam closing the peak cleanly
    add_box("Lodge_Ridge", 0, -11.6, 4.35, 11.6, 0.42, 0.32, mats["wood_dark"], col)
    # Stone chimney
    add_box("Lodge_Chimney", 3.4, -12.6, 2.6, 0.9, 0.9, 2.6, mats["stone"], col)

    # Ring of snow-covered Nordic spruce trees framing the entire Arctic village
    spruce_ring = [
        (-15.5, -12.5, 1.25), (-11.0, -14.8, 1.35), (-7.2, -15.2, 1.1),
        (7.2, -15.2, 1.15), (11.0, -14.8, 1.3), (15.5, -12.5, 1.2),
        (-16.2, -4.5, 1.2), (16.2, -4.5, 1.25),
        (-16.4, 9.2, 1.3), (16.4, 9.2, 1.25),
        (-11.8, 11.8, 1.15), (11.8, 11.8, 1.2),
        (-7.4, 13.0, 1.05), (7.4, 13.0, 1.1),
    ]
    for i, (sx, sz, sc) in enumerate(spruce_ring):
        add_snow_spruce(f"Spruce_{i}", sx, sz, sc, full, col, mats)

    if full:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "aurora_igloos.blend"))
    export_collection_glb("aurora_igloos", f"aurora_igloos_{tier}.glb")
    add_preview_lighting((14, -34, 26), (0.55, 1.0, 0.85), 2.0, (0.04, 0.09, 0.19), 0.95)


# ---------------------------------------------------------------------------
# 3. KYOTO SAKURA TEA PAVILION (Arashiyama / Heian, Japan)
# ---------------------------------------------------------------------------
def add_stone_lantern(name: str, cx: float, cz: float, y0: float, mat_stone: bpy.types.Material, mat_glow: bpy.types.Material, mat_moss: bpy.types.Material, col: bpy.types.Collection) -> None:
    add_cyl(name + "_Foot", cx, cz, y0, 0.36, 0.3, 0.22, 6, mat_moss, col, smooth=False)
    add_cyl(name + "_Post", cx, cz, y0 + 0.22, 0.14, 0.12, 0.68, 6, mat_stone, col, smooth=False)
    add_cyl(name + "_Tray", cx, cz, y0 + 0.9, 0.34, 0.38, 0.14, 6, mat_stone, col, smooth=False)
    add_cyl(name + "_Fire", cx, cz, y0 + 1.04, 0.2, 0.2, 0.34, 6, mat_glow, col, smooth=False)
    add_cyl(name + "_Cap", cx, cz, y0 + 1.38, 0.5, 0.08, 0.28, 6, mat_moss, col, smooth=False)
    add_blob(name + "_Finial", cx, cz, y0 + 1.68, 0.1, 0.12, 0.1, 1, mat_stone, col, jitter=0.0)


def build_kyoto(tier: str = "full") -> None:
    clear_scene()
    col = ensure_col("kyoto_pavilion")
    full = tier == "full"
    bev = 0.04 if full else 0.0

    m_gravel = make_mat("Kyo_Gravel", (0.72, 0.70, 0.67), roughness=0.95)
    m_moss = make_mat("Kyo_Moss", (0.24, 0.42, 0.20), roughness=0.92)
    m_stone = make_mat("Kyo_Stone", (0.48, 0.48, 0.47), roughness=0.88)
    m_hinoki = make_mat("Kyo_Hinoki", (0.34, 0.20, 0.12), roughness=0.68)
    m_hinoki_dark = make_mat("Kyo_HinokiDark", (0.18, 0.10, 0.07), roughness=0.72)
    m_vermilion = make_mat("Kyo_Vermilion", (0.78, 0.14, 0.09), roughness=0.38)
    m_roof = make_mat("Kyo_KawaraTile", (0.14, 0.16, 0.20), roughness=0.48, metallic=0.18)
    m_tatami = make_mat("Kyo_Tatami", (0.68, 0.65, 0.44), roughness=0.88)
    m_shoji = make_mat("Kyo_ShojiGlow", (1.0, 0.88, 0.66), roughness=0.65, emission=(1.0, 0.76, 0.42), emission_strength=1.5)
    m_lantern = make_mat("Kyo_Lantern", (1.0, 0.78, 0.42), roughness=0.3, emission=(1.0, 0.72, 0.30), emission_strength=4.8)
    m_water = make_mat("Kyo_KoiPond", (0.09, 0.26, 0.28), roughness=0.06, metallic=0.15)
    m_bamboo = make_mat("Kyo_Bamboo", (0.26, 0.50, 0.22), roughness=0.48)
    m_sakura = make_mat("Kyo_Sakura", (0.96, 0.66, 0.76), roughness=0.72)
    m_sakura_lt = make_mat("Kyo_SakuraLight", (0.99, 0.82, 0.88), roughness=0.70)
    m_maple = make_mat("Kyo_Maple", (0.76, 0.16, 0.14), roughness=0.74)
    m_plaster = make_mat("Kyo_Plaster", (0.90, 0.87, 0.81), roughness=0.86)
    m_brass = make_mat("Kyo_Brass", (0.85, 0.68, 0.28), roughness=0.25, metallic=0.9)

    # Split garden ground around the koi pond (z in [-2.2, 5.8], x in [-13.5, 13.5])
    add_box("Ground_South", 0, 10.6, -0.4, 38.0, 9.6, 0.4, m_gravel, col)
    add_box("Ground_North", 0, -9.2, -0.4, 38.0, 14.0, 0.4, m_moss, col)
    add_box("Ground_West", -16.2, 1.8, -0.4, 5.4, 8.2, 0.4, m_moss, col)
    add_box("Ground_East", 16.2, 1.8, -0.4, 5.4, 8.2, 0.4, m_moss, col)
    # Stone entry walkway from spawn across torii to bridge
    add_box("EntryPath_S", 0, 10.0, 0.01, 4.2, 8.4, 0.05, m_stone, col)
    for sz in (6.8, 8.2, 9.6, 11.0, 12.4):
        add_box(f"Flagstone_{sz}", 0, sz, 0.03, 2.8, 0.9, 0.04, m_gravel, col, bevel=0.02 if full else 0.0)

    # Koi pond basin & tranquil dark jade water
    add_box("Pond_Bottom", 0, 1.8, -0.85, 27.6, 8.4, 0.2, m_stone, col)
    add_box("Pond_Water", 0, 1.8, -0.22, 27.4, 8.2, 0.08, m_water, col)
    # Mossy boulders edging the pond bank
    rng = random.Random(77)
    for i in range(20 if full else 10):
        side = -1 if i % 2 == 0 else 1
        bx = rng.uniform(-13.2, -2.5) if i < 10 else rng.uniform(2.5, 13.2)
        bz = -2.35 if side < 0 else 5.95
        add_blob(f"PondRock_{i}", bx, bz, 0.02, rng.uniform(0.45, 0.95), rng.uniform(0.28, 0.52), rng.uniform(0.4, 0.7), 1, m_stone if i % 3 else m_moss, col, seed=300 + i)
    # Floating lily pads across the pond
    for i in range(14 if full else 7):
        lx = rng.choice([-1, 1]) * rng.uniform(3.2, 11.8)
        lz = rng.uniform(-1.4, 4.8)
        add_cyl(f"LilyPad_{i}", lx, lz, -0.14, rng.uniform(0.28, 0.48), rng.uniform(0.28, 0.48), 0.02, 10, m_moss, col)

    # HERO 1: Vermilion Arched Taiko-bashi Bridge (x in [-1.9, 1.9], z in [-2.0, 5.8], apex y = 1.45)
    n_planks = 26 if full else 14
    for i in range(n_planks):
        t = (i + 0.5) / n_planks
        tz = -2.0 + t * 7.8
        ty = 1.45 * math.sin(math.pi * t)
        slope = math.atan2(1.45 * math.pi / 7.8 * math.cos(math.pi * t), 1.0)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((3.65, 7.8 / n_planks + 0.08, 0.16, 1.0)))
        mesh = bpy.data.meshes.new(f"BridgeDeck_{i}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"BridgeDeck_{i}", mesh)
        obj.location = p(0, tz, ty - 0.07)
        obj.rotation_euler = (-slope, 0.0, 0.0)
        obj.data.materials.append(m_hinoki)
        link_obj(obj, col)
    # Sweeping vermilion side stringers + vertical posts + arched handrails
    for sx in (-1.82, 1.82):
        for i in range(n_planks):
            t = (i + 0.5) / n_planks
            tz = -2.0 + t * 7.8
            ty = 1.45 * math.sin(math.pi * t)
            slope = math.atan2(1.45 * math.pi / 7.8 * math.cos(math.pi * t), 1.0)
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((0.22, 7.8 / n_planks + 0.08, 0.34, 1.0)))
            mesh = bpy.data.meshes.new(f"BridgeBeam_{sx}_{i}")
            bm.to_mesh(mesh)
            bm.free()
            obj = bpy.data.objects.new(f"BridgeBeam_{sx}_{i}", mesh)
            obj.location = p(sx, tz, ty - 0.14)
            obj.rotation_euler = (-slope, 0.0, 0.0)
            obj.data.materials.append(m_vermilion)
            link_obj(obj, col)
            # Handrail top segment
            bm2 = bmesh.new()
            bmesh.ops.create_cube(bm2, size=1.0, matrix=Matrix.Diagonal((0.18, 7.8 / n_planks + 0.08, 0.14, 1.0)))
            mesh2 = bpy.data.meshes.new(f"BridgeRail_{sx}_{i}")
            bm2.to_mesh(mesh2)
            bm2.free()
            obj2 = bpy.data.objects.new(f"BridgeRail_{sx}_{i}", mesh2)
            obj2.location = p(sx, tz, ty + 0.92)
            obj2.rotation_euler = (-slope, 0.0, 0.0)
            obj2.data.materials.append(m_vermilion)
            link_obj(obj2, col)
        # Brass-capped giboshi posts along bridge
        for pt in (0.02, 0.26, 0.5, 0.74, 0.98):
            tz = -2.0 + pt * 7.8
            ty = 1.45 * math.sin(math.pi * pt)
            add_box(f"BridgePost_{sx}_{pt}", sx, tz, ty - 0.1, 0.24, 0.24, 1.18, m_vermilion, col)
            add_cyl(f"BridgeCap_{sx}_{pt}", sx, tz, ty + 1.08, 0.13, 0.06, 0.2, 10, m_brass, col)

    # HERO 2: Elevated Walk-in Hinoki Cypress Tea Pavilion (x in [-6.2, 6.2], z in [-11.8, -4.4], deck y = 0.55)
    add_box("Pav_Foundation", 0, -8.1, -0.1, 12.6, 7.6, 0.65, m_stone, col)
    add_box("Pav_Veranda", 0, -8.1, 0.50, 12.4, 7.4, 0.08, m_hinoki, col, bevel=bev)
    add_box("Pav_Tatami", 0, -8.6, 0.56, 10.2, 5.2, 0.04, m_tatami, col)
    # Front steps connecting north bank (z=-2.8, y=0) up to veranda (z=-4.4, y=0.55)
    for i in range(4):
        sz = -2.8 - (i + 0.5) * 0.4
        sh = (i + 1) / 4 * 0.55
        add_box(f"PavStep_{i}", 0, sz, 0.0, 4.4, 0.44, sh, m_stone, col)
    # Hinoki structural columns (open front lets visitors walk right inside!)
    for px in (-5.4, -2.7, 2.7, 5.4):
        add_box(f"PavColF_{px}", px, -5.8, 0.55, 0.34, 0.34, 3.35, m_hinoki_dark, col)
    for px in (-5.4, 5.4):
        add_box(f"PavColM_{px}", px, -8.6, 0.55, 0.34, 0.34, 3.35, m_hinoki_dark, col)
    # Back & flanking glowing shoji screen walls
    add_box("Pav_BackWall", 0, -11.4, 0.55, 11.2, 0.32, 3.35, m_shoji, col)
    for bx in (-5.4, -2.7, 0.0, 2.7, 5.4):
        add_box(f"Pav_BackBeam_{bx}", bx, -11.35, 0.55, 0.24, 0.42, 3.4, m_hinoki_dark, col)
    for by in (1.4, 2.4, 3.4):
        add_box(f"Pav_BackBar_{by}", 0, -11.35, by, 11.3, 0.42, 0.14, m_hinoki_dark, col)
    add_box("Pav_SideW", -5.4, -8.6, 0.55, 0.28, 5.4, 3.35, m_shoji, col)
    add_box("Pav_SideE", 5.4, -8.6, 0.55, 0.28, 5.4, 3.35, m_shoji, col)
    # Low central lacquer tea table inside pavilion + tea pot & red zabuton cushions
    add_box("TeaTable_Top", 0, -8.6, 0.96, 1.85, 1.15, 0.09, m_hinoki_dark, col, bevel=0.02 if full else 0.0)
    for tx in (-0.75, 0.75):
        for tz in (-9.0, -8.2):
            add_box(f"TeaLeg_{tx}_{tz}", tx, tz, 0.58, 0.12, 0.12, 0.38, m_hinoki_dark, col)
    add_cyl("TeaLantern_Center", 0, -8.6, 1.05, 0.14, 0.14, 0.28, 10, m_lantern, col)
    for cx in (-1.25, 1.25):
        add_box(f"Zabuton_{cx}", cx, -8.6, 0.58, 0.62, 0.62, 0.08, m_vermilion, col, bevel=0.02 if full else 0.0)
    # Lattice wood mullions on side shoji walls
    for sy in (1.4, 2.4, 3.4):
        add_box(f"Pav_SideBarW_{sy}", -5.36, -8.6, sy, 0.36, 5.45, 0.12, m_hinoki_dark, col)
        add_box(f"Pav_SideBarE_{sy}", 5.36, -8.6, sy, 0.36, 5.45, 0.12, m_hinoki_dark, col)
    # Hanging paper andon lanterns along front eaves
    for lx in (-4.0, 0.0, 4.0):
        add_cyl(f"EaveCord_{lx}", lx, -5.2, 3.25, 0.025, 0.025, 0.65, 6, m_hinoki_dark, col)
        add_cyl(f"EaveLantern_{lx}", lx, -5.2, 2.75, 0.22, 0.22, 0.52, 12, m_lantern, col)
    # Sweeping curved dark-kawara hip-and-gable roof with upturned sori corners
    add_box("Pav_EaveMain", 0, -8.5, 3.85, 14.2, 9.2, 0.34, m_roof, col, bevel=0.08 if full else 0.0)
    for cx in (-6.9, 6.9):
        for cz in (-12.9, -4.1):
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((1.6, 1.6, 0.22, 1.0)))
            mesh = bpy.data.meshes.new(f"Sori_{cx}_{cz}")
            bm.to_mesh(mesh); bm.free()
            obj = bpy.data.objects.new(f"Sori_{cx}_{cz}", mesh)
            obj.location = p(cx, cz, 4.12)
            obj.rotation_euler = (-0.18 if cz < -8.5 else 0.18, 0.18 if cx > 0 else -0.18, 0.0)
            obj.data.materials.append(m_roof)
            link_obj(obj, col)
    add_box("Pav_RoofTier2", 0, -8.5, 4.19, 11.4, 6.8, 0.95, m_roof, col, bevel=0.14 if full else 0.0)
    add_box("Pav_RoofTier3", 0, -8.5, 5.12, 8.2, 3.8, 0.9, m_roof, col, bevel=0.18 if full else 0.0)
    add_box("Pav_RoofRidge", 0, -8.5, 5.95, 9.0, 0.42, 0.32, m_hinoki_dark, col)
    add_cyl("Pav_FinialW", -4.5, -8.5, 5.95, 0.22, 0.08, 0.58, 10, m_brass, col)
    add_cyl("Pav_FinialE", 4.5, -8.5, 5.95, 0.22, 0.08, 0.58, 10, m_brass, col)

    # Vermilion Torii Entry Gate (0, 9.8)
    add_cyl("Torii_PillarL", -2.85, 9.8, 0.0, 0.28, 0.25, 4.75, 14, m_vermilion, col)
    add_cyl("Torii_PillarR", 2.85, 9.8, 0.0, 0.28, 0.25, 4.75, 14, m_vermilion, col)
    add_cyl("Torii_BaseL", -2.85, 9.8, 0.0, 0.38, 0.34, 0.48, 12, m_stone, col)
    add_cyl("Torii_BaseR", 2.85, 9.8, 0.0, 0.38, 0.34, 0.48, 12, m_stone, col)
    add_box("Torii_Nuki", 0, 9.8, 3.6, 7.6, 0.22, 0.3, m_vermilion, col)
    add_box("Torii_Kasagi", 0, 9.8, 4.65, 8.6, 0.56, 0.36, m_vermilion, col, bevel=0.04 if full else 0.0)
    add_box("Torii_Cap", 0, 9.8, 5.0, 8.9, 0.62, 0.14, m_roof, col)
    add_box("Torii_Plaque", 0, 9.8, 3.9, 0.68, 0.26, 0.78, m_hinoki_dark, col)

    # Traditional plaster back garden wall capped with dark tiles
    add_box("GardenWall", 0, -13.8, 0.0, 34.0, 0.65, 2.35, m_plaster, col)
    add_box("GardenWallCap", 0, -13.8, 2.35, 34.4, 1.05, 0.28, m_roof, col, bevel=0.04 if full else 0.0)

    # 6 Mossy Stone Tōrō Lanterns
    for i, (lx, lz, ly) in enumerate([(-3.2, 6.8, 0.0), (3.2, 6.8, 0.0), (-3.8, -3.4, 0.0), (3.8, -3.4, 0.0), (-5.2, -5.0, 0.55), (5.2, -5.0, 0.55)]):
        add_stone_lantern(f"Toro_{i}", lx, lz, ly, m_stone, m_lantern, m_moss, col)

    # East Arashiyama Bamboo Grove with segmented node rings
    for i in range(28 if full else 14):
        bx = rng.uniform(11.6, 16.0)
        bz = rng.uniform(-12.5, 11.5)
        bh = rng.uniform(7.0, 11.5)
        add_cyl(f"Bamboo_{i}", bx, bz, 0.0, 0.14, 0.11, bh, 8, m_bamboo, col)
        if full:
            for ny in (1.6, 3.4, 5.2, 7.0):
                if ny < bh - 0.5:
                    add_cyl(f"BNode_{i}_{ny}", bx, bz, ny, 0.155, 0.155, 0.07, 8, m_moss, col)

    # West Weeping Sakura & Crimson Maple Grove with multi-cluster organic canopies
    trees = [
        (-11.2, -5.8, m_sakura, 1.15), (-13.0, -9.8, m_sakura_lt, 1.05),
        (-10.5, 8.2, m_sakura, 1.1), (-13.4, 4.0, m_maple, 1.0),
        (9.6, -9.2, m_maple, 1.15), (9.8, 8.8, m_sakura_lt, 1.05),
    ]
    for i, (tx, tz, leaf_mat, sc) in enumerate(trees):
        add_cyl(f"TreeTrunk_{i}", tx, tz, 0.0, 0.34 * sc, 0.22 * sc, 3.0 * sc, 10, m_hinoki_dark, col)
        for b_idx, (ox, oz, oy, rx) in enumerate([
            (-1.1, 0.3, 3.0, 1.25), (1.0, -0.5, 3.3, 1.2), (0.0, 0.9, 3.7, 1.1),
            (-0.4, -0.9, 3.4, 1.05), (0.7, 0.6, 4.0, 1.0), (0.0, 0.0, 4.35, 0.95),
        ]):
            add_blob(f"TreeCrown_{i}_{b_idx}", tx + ox * sc, tz + oz * sc, oy * sc, rx * sc, 0.72 * sc, rx * 0.9 * sc, 1, leaf_mat, col, seed=400 + i * 10 + b_idx, jitter=0.22)

    if full:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "kyoto_pavilion.blend"))
    export_collection_glb("kyoto_pavilion", f"kyoto_pavilion_{tier}.glb")
    add_preview_lighting((-22, -28, 16), (1.0, 0.80, 0.66), 2.5, (0.46, 0.28, 0.44), 1.0)


def build_all() -> None:
    os.makedirs(BLEND_DIR, exist_ok=True)
    for tier in ("full", "low"):
        build_santorini(tier)
        build_aurora(tier)
        build_kyoto(tier)
    # Leave Santorini Full loaded for quick inspection
    build_santorini("full")


if __name__ == "__main__":
    build_all()
