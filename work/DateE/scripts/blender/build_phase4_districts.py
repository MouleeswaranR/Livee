"""Phase 4-6 — Build editable .blend files, previews, GLBs, and manifests for Districts 02-11
plus the three assets of the walkable Fantasy district.
"""

from __future__ import annotations
import os
import sys
import math
import random
import bpy

REPO = r"C:\Users\ffmou\Desktop\plans\DateE\work\DateE"
GEN_DIR = os.path.join(REPO, "assets", "blender", "generators")
if GEN_DIR not in sys.path:
    sys.path.insert(0, GEN_DIR)

from datee_materials import build_core_library, get_mat
from datee_utils import (
    reset_scene, get_collection, make_box, make_cylinder, make_ico, make_uv_sphere,
    make_parent_empty, make_empty, make_tube_between, render_preview, export_glb,
    save_blend, write_json, count_tris, extract_anchors
)
from datee_arch_gen import make_building
from datee_nature_gen import make_tree, make_rock_cluster, make_flower_bed, make_hedge
from datee_props_gen import (
    make_fountain, make_streetlamp, make_bench, make_wedding_arch, make_relationship_tree,
    make_time_capsule, make_welcome_arch, make_food_stall, make_kiosk, make_bistro_table
)
from datee_vehicles_gen import make_vehicle


def _finish_district(did: str, name: str, access: str, cam_pos, target, mood: str = "golden_hour"):
    if did in ("d08_creative", "d11_community"):
        col = get_collection("PublicGarden")
        for side in (-1, 1):
            for i in range(5):
                x, y = side * 18, -6 - i * 6
                make_tree(f"GardenTree{side}_{i}", "sakura" if i % 2 else "oak", (x, y, 0), seed=174+i, col=col, lod=1)
                make_streetlamp(f"GardenLamp{side}_{i}", (x + side*3, y, 0), col=col)
                make_bench(f"GardenBench{side}_{i}", (x + side*5, y, 0), col=col)
    blend_path = os.path.join(REPO, "assets", "blender", "districts", f"{did}.blend")
    save_blend(blend_path)
    prev_path = os.path.join(REPO, "assets", "previews", f"{did}.png")
    render_preview(prev_path, cam_pos, target, lens=26, res=(800, 450), mood=mood, samples=12)
    glb_path = os.path.join(REPO, "web", "public", "models", "districts", f"{did}.glb")
    cols = [c for c in bpy.data.collections if c.name not in ("Lighting", "Cameras")]
    info = export_glb(glb_path, collections=cols, merge_by_material=True)
    manifest = {
        "schemaVersion": "1.0", "districtId": did, "districtName": name,
        "glb": f"/models/districts/{did}.glb", "bytes": info["bytes"],
        "triangles": count_tris(), "anchors": extract_anchors(),
        "accessClassification": access, "assetVersion": "1.0.0",
        "license": "Original procedural DateE asset (local workspace)",
    }
    write_json(os.path.join(REPO, "web", "public", "world", "manifests", f"{did}_manifest.json"), manifest)
    print(f"BUILT {did} | tris={manifest['triangles']} | bytes={info['bytes']}")
    return manifest


def build_d02_residential():
    reset_scene(); build_core_library()
    col = get_collection("D02_Residential")
    make_box("D02_Ground", size=(150, 130, 0.4), location=(0, 0, -0.2), mat=get_mat("grass_meadow"), col=col)
    make_box("D02_Road", size=(150, 12, 0.14), location=(0, -8, 0.04), mat=get_mat("asphalt_road"), col=col)
    # Canonical 200-unit blocks: Sunset Terrace & Meadow Court
    make_building("D02_SunsetTerrace_200", style="european", width=22, depth=14, floors=10, location=(-26, 12, 0), seed=201, col=col)
    make_building("D02_MeadowCourt_200", style="modern", width=22, depth=14, floors=10, location=(26, 12, 0), seed=202, col=col)
    for side in (-1, 1):
        x = side * 26
        make_box(f"CourtPath{side}", size=(5, 7, 0.12), location=(x, 1.5, 0.04), mat=get_mat("stone_limestone"), col=col)
        make_box(f"Sidewalk{side}", size=(150, 3, 0.18), location=(0, -8 + side * 7.5, 0.05), mat=get_mat("stone_limestone"), col=col)
        for i in (-1, 1):
            make_streetlamp(f"EntryLamp{x}_{i}", (x + i * 3, 1, 0), col=col)
            make_flower_bed(f"EntryFlowers{x}_{i}", (x + i * 5, 3, 0), col=col, seed=x+i)
            make_hedge(f"EntryHedge{x}_{i}", length=5, location=(x + i * 8, 1, 0), col=col)
        for j in range(4):
            make_tree(f"Avenue{side}_{j}", "oak", (side * (7 + 12 * j), 2, 0), height=5, seed=120+j, col=col, lod=1)
    for x in range(-70, 71, 7):
        make_box(f"Stripe{x}", size=(3, .19, .02), location=(x, -8, .115), mat=get_mat("stucco_cream"), col=col)
    # Diverse neighborhood houses
    houses = [
        ("european_rose", -38, -28, 2), ("japanese", -18, -28, 2), ("indian_coastal", 2, -28, 2),
        ("cottage", 20, -28, 1), ("futuristic", 38, -28, 2), ("villa", -2, 34, 2),
    ]
    for i, (st, x, y, fl) in enumerate(houses):
        make_building(f"D02_Home_{i}_{st}", style=st, width=10, depth=8, floors=fl, location=(x, y, 0),
                      rotation=(0, 0, math.pi if y < 0 else 0), seed=220 + i, col=col)
    for i in range(10):
        make_tree(f"D02_Tree_{i}", species=["oak", "sakura"][i % 2], location=(-50 + i * 11, -18 if i % 2 else 28, 0),
                  height=6.0, seed=250 + i, col=col, lod=1)
    make_streetlamp("D02_Lamp0", (-12, -15, 0), col=col)
    make_streetlamp("D02_Lamp1", (12, -15, 0), col=col)
    return _finish_district("d02_residential", "Residential District", "mixed_public_private", (-46, -68, 34), (0, 2, 6), "golden_hour")


def build_d03_entertainment():
    reset_scene(); build_core_library()
    col = get_collection("D03_Entertainment")
    make_box("D03_Ground", size=(150, 140, 0.4), location=(0, 0, -0.2), mat=get_mat("stone_cobble_b"), col=col)
    # Hero animated Ferris Wheel landmark (46m!)
    fw = make_parent_empty("D03_FerrisWheel", location=(0, 14, 0), col=col)
    for sx in (-4.8, 4.8):
        make_box(f"FW_LegA{sx}", size=(1.5, 1.5, 30), location=(sx, -8.5, 13.5), rotation=(-0.34, 0, 0), mat=get_mat("stucco_white_modern"), col=col, parent=fw)
        make_box(f"FW_LegB{sx}", size=(1.5, 1.5, 30), location=(sx, 8.5, 13.5), rotation=(0.34, 0, 0), mat=get_mat("stucco_white_modern"), col=col, parent=fw)
    wheel = make_empty("FW_WHEEL_PIVOT", location=(0, 0, 26.5), col=col, parent=fw, datee_pivot="ferris_wheel")
    for k in range(16):
        a = k * math.pi / 8
        make_box(f"FW_Spoke{k}", size=(0.4, 0.4, 41), rotation=(0, a, 0), mat=get_mat("metal_brass"), col=col, parent=wheel)
        make_ico(f"FW_Cab{k}", radius=(2.1, 2.0, 2.1), location=(math.cos(a) * 20.5, 0, math.sin(a) * 20.5),
                 subdivisions=1, mat=get_mat(["car_coral", "car_teal", "taxi_yellow", "emissive_lantern"][k % 4]), col=col, parent=wheel)
    # Carousel + Ice rink + Cinema + Arcade + Concert Arena
    make_cylinder("D03_CarouselBase", radius=8.5, height=0.6, segments=16, location=(-28, -12, 0), origin_bottom=True, mat=get_mat("stucco_cream"), col=col)
    make_cylinder("D03_CarouselRoof", radius=9.2, radius_top=0.4, height=4.5, segments=16, location=(-28, -12, 4.5), origin_bottom=True, mat=get_mat("awning_red"), col=col)
    make_cylinder("D03_IceRink", radius=11.0, height=0.25, segments=24, location=(28, -14, 0.05), origin_bottom=True, mat=get_mat("ice_rink"), col=col)
    make_building("D03_Cinema_Arcade", style="futuristic", width=22, depth=14, floors=3, location=(-28, 22, 0), seed=301, col=col)
    make_building("D03_Concert_Arena", style="modern", width=26, depth=18, floors=2, location=(28, 22, 0), seed=302, col=col)
    for i in range(3):
        make_food_stall(f"D03_Stall_{i}", location=(-10 + i * 10, -28, 0), col=col)
    return _finish_district("d03_entertainment", "Entertainment District", "public", (-42, -74, 34), (0, 6, 12), "sunset")


def _crag_bmesh(bm, cx, cy, z_base, rx, ry, h, u_segs, v_segs, seed, flat_top=0.0):
    import bmesh
    from mathutils import Matrix
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=u_segs, v_segments=v_segs, radius=1.0)
    ph1, ph2 = seed * 1.73, seed * 2.91
    for v in tmp.verts:
        vx, vy, vz = v.co.x, v.co.y, max(-0.15, v.co.z)
        strata = 0.11 * math.sin(vz * 7.2 + ph1) + 0.06 * math.cos(vz * 12.5 + ph2)
        ridge = 0.17 * math.sin(vx * 3.0 + vy * 2.5 + ph1) * math.cos(vy * 3.4 - vz * 2.1 + ph2)
        chip = 0.08 * math.sin(vx * 6.0 - vy * 5.2 + seed)
        rm = 1.0 + strata + ridge + chip
        nz = (vz + 0.15) / 1.15
        if flat_top > 0.0 and nz > 1.0 - flat_top:
            nz = (1.0 - flat_top) + (nz - (1.0 - flat_top)) * 0.24
        nz += 0.08 * math.sin(vx * 1.8 + vy * 1.7 + ph2) * nz
        v.co = (vx * rx * rm, vy * ry * rm, max(0.0, nz * h))
    bmesh.ops.transform(tmp, matrix=Matrix.Translation((cx, cy, z_base)), verts=tmp.verts[:])
    me = bpy.data.meshes.new("_crag_tmp")
    tmp.to_mesh(me); tmp.free()
    bm.from_mesh(me); bpy.data.meshes.remove(me)


def _waterfall_ribbon_bmesh(bm, cx, width, y_top, z_top, y_mid, z_mid, y_bot, z_bot, segs_u=16, segs_v=24):
    """Curved 2-stage waterfall chute flowing south (-Y in Blender = +Z in Three.js)."""
    uv_layer = bm.loops.layers.uv.verify()
    grid = []
    for iv in range(segs_v + 1):
        t = iv / segs_v
        if t < 0.45:
            u = t / 0.45
            y = y_top + (y_mid - y_top) * u - 0.35 * math.sin(math.pi * u)
            z = z_top + (z_mid - z_top) * (u * u)
            hw = width * (0.44 + 0.08 * u)
        else:
            u = (t - 0.45) / 0.55
            y = y_mid + (y_bot - y_mid) * u - 0.52 * math.sin(math.pi * u)
            z = z_mid + (z_bot - z_mid) * (u * u)
            hw = width * (0.52 + 0.16 * u)
        row = []
        for iu in range(segs_u + 1):
            tu = iu / segs_u
            lx = cx - hw + tu * hw * 2.0
            rip = 0.08 * math.sin(tu * math.pi * 5.0) * math.sin(math.pi * t)
            row.append(bm.verts.new((lx, y - rip, z)))
        grid.append(row)
    for iv in range(segs_v):
        for iu in range(segs_u):
            f = bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
            for lp, uv in zip(f.loops, [
                (iu / segs_u, iv / segs_v),
                ((iu + 1) / segs_u, iv / segs_v),
                ((iu + 1) / segs_u, (iv + 1) / segs_v),
                (iu / segs_u, (iv + 1) / segs_v),
            ]):
                lp[uv_layer].uv = uv


def _ferns_bmesh(bm, cx, cy, z_base, n_blades, radius, width, seed):
    from mathutils import Euler, Vector
    rng = random.Random(seed)
    origin = Vector((cx, cy, z_base))
    for i in range(n_blades):
        ang = (2.0 * math.pi * i / n_blades) + rng.uniform(-0.22, 0.22)
        pitch = rng.uniform(-0.12, 0.62)
        ln = radius * rng.uniform(0.76, 1.18)
        rot = Euler((pitch, 0.0, ang), "XYZ").to_matrix()
        v0 = bm.verts.new(origin + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(-0.08, 0.12))))
        v1 = bm.verts.new(origin + rot @ Vector((-width * 0.5, ln * 0.45, ln * 0.14)))
        v2 = bm.verts.new(origin + rot @ Vector((0.0, ln * 0.5, 0.0)))
        v3 = bm.verts.new(origin + rot @ Vector((width * 0.5, ln * 0.45, ln * 0.14)))
        v4 = bm.verts.new(origin + rot @ Vector((0.0, ln, -ln * 0.11)))
        bm.faces.new((v0, v2, v1)); bm.faces.new((v0, v3, v2))
        bm.faces.new((v2, v4, v1)); bm.faces.new((v2, v3, v4))


def _is_in_d04_pond(x: float, y: float) -> bool:
    main = math.hypot(x, y + 4.0) < 17.8
    cove = ((x / 8.0) ** 2 + ((y - 14.0) / 6.3) ** 2) < 1.0
    return main or cove


def _finish_bmesh(name, bm, mat, col, smooth=False):
    import bmesh
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        if any(abs(lp[uv_layer].uv.x) > 1e-5 or abs(lp[uv_layer].uv.y) > 1e-5 for lp in f.loops):
            continue
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for lp in f.loops:
            co = lp.vert.co
            if az >= ax and az >= ay: lp[uv_layer].uv = (co.x * 0.15, co.y * 0.15)
            elif ax >= ay: lp[uv_layer].uv = (co.y * 0.15, co.z * 0.15)
            else: lp[uv_layer].uv = (co.x * 0.15, co.z * 0.15)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for poly in me.polygons: poly.use_smooth = smooth
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def _make_local_mat(name, rgba, rough=0.5, metal=0.0, alpha=1.0, emit=None, emit_str=0.0):
    mat = bpy.data.materials.get(name)
    if mat: return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if alpha < 0.999: bsdf.inputs["Alpha"].default_value = alpha
    if emit is not None and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = emit
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return mat


def build_d04_nature(skip_preview: bool = False):
    import bmesh
    reset_scene(); build_core_library()
    col = get_collection("D04_Nature")

    m_grass = get_mat("grass_lush")
    m_stone = get_mat("stone_limestone")
    m_moss = get_mat("rock_mossy")
    m_cliff = get_mat("rock_cliff")
    m_wet = _make_local_mat("DE_rock_wet", (0.19, 0.21, 0.20, 1.0), rough=0.26, metal=0.06)
    m_lake = get_mat("water_river")
    m_fall = get_mat("water_fountain")
    m_foam = get_mat("water_foam")
    m_fern = get_mat("foliage_oak_a")
    m_lotus = get_mat("sakura_light")
    m_wood = get_mat("wood_teak")

    # 1. Carved-basin ground (140x140 grid skipping cells inside main pond + northern plunge cove!)
    g_bm = bmesh.new()
    step = 1.25
    nx = int(140 / step)
    for ix in range(nx):
        x0 = -70.0 + ix * step; x1 = x0 + step
        mx = 0.5 * (x0 + x1)
        for iy in range(nx):
            y0 = -70.0 + iy * step; y1 = y0 + step
            my = 0.5 * (y0 + y1)
            if _is_in_d04_pond(mx, my):
                continue
            v0 = g_bm.verts.new((x0, y0, 0.0))
            v1 = g_bm.verts.new((x1, y0, 0.0))
            v2 = g_bm.verts.new((x1, y1, 0.0))
            v3 = g_bm.verts.new((x0, y1, 0.0))
            g_bm.faces.new((v0, v1, v2, v3))
    _finish_bmesh("D04_Ground", g_bm, m_grass, col)

    # 2. Recessed stone basin floor + 78 submerged river stones visible through translucent water!
    make_box("D04_PondBed", size=(44.0, 48.0, 0.4), location=(0, 2.0, -1.05), mat=m_stone, col=col)
    rng = random.Random(404)
    pebble_bm = bmesh.new()
    for i in range(78):
        px = rng.uniform(-16.5, 16.5)
        py = rng.uniform(-20.0, 17.5)
        if not _is_in_d04_pond(px, py):
            continue
        _crag_bmesh(pebble_bm, px, py, -0.88, rng.uniform(0.55, 1.45), rng.uniform(0.45, 1.25), rng.uniform(0.28, 0.58), 8, 5, 600 + i, flat_top=0.35)
    _finish_bmesh("D04_SubmergedRocks", pebble_bm, m_wet, col)

    # 3. Pond water surface (main circular lake r=18.5 + northern plunge cove right beneath the waterfall!)
    w_bm = bmesh.new()
    bmesh.ops.create_cone(w_bm, cap_ends=True, segments=56, radius1=18.55, radius2=18.55, depth=0.14)
    for v in w_bm.verts:
        v.co.y -= 4.0
        v.co.z += 0.03
    cove_tmp = bmesh.new()
    bmesh.ops.create_cone(cove_tmp, cap_ends=True, segments=32, radius1=1.0, radius2=1.0, depth=0.14)
    for v in cove_tmp.verts:
        v.co.x *= 8.6
        v.co.y = v.co.y * 6.7 + 14.0
        v.co.z += 0.03
    me_c = bpy.data.meshes.new("_cove_tmp"); cove_tmp.to_mesh(me_c); cove_tmp.free()
    w_bm.from_mesh(me_c); bpy.data.meshes.remove(me_c)
    _finish_bmesh("D04_Lake", w_bm, m_lake, col, smooth=True)

    # 4. Sculpted 3-tier mossy waterfall cliff amphitheater (Blender x=0, y=26 -> 15, height 10.6 m!)
    wet_bm = bmesh.new()
    moss_bm = bmesh.new()
    fern_bm = bmesh.new()
    cliff_specs = [
        # Stratified amphitheater headwall & stepped flanking buttresses
        (0.0, 24.4, -0.5, 6.4, 3.6, 11.4, wet_bm, 101, 0.28),
        (-5.6, 22.8, -0.5, 4.0, 3.2, 9.6, wet_bm, 102, 0.20),
        (5.8, 22.5, -0.5, 4.2, 3.0, 9.0, wet_bm, 103, 0.20),
        (-8.6, 19.8, -0.4, 3.4, 2.8, 6.4, wet_bm, 104, 0.22),
        (8.8, 19.5, -0.4, 3.5, 2.7, 5.8, wet_bm, 105, 0.22),
        # Middle rock cascade shelf & exposed splitting boulder!
        (0.0, 19.5, -0.5, 4.8, 2.6, 5.6, wet_bm, 106, 0.42),
        (0.32, 16.9, -0.6, 1.38, 1.22, 5.65, wet_bm, 107, 0.14),
        (0.32, 16.9, 4.15, 1.02, 0.88, 1.15, moss_bm, 108, 0.18),
        # Lower cove shoreline boulders hugging plunge pool
        (-6.2, 16.5, -0.5, 2.6, 2.2, 3.4, wet_bm, 109, 0.24),
        (6.4, 16.2, -0.5, 2.5, 2.1, 3.1, wet_bm, 110, 0.24),
        (-4.5, 14.2, -0.6, 1.8, 1.5, 1.9, moss_bm, 111, 0.28),
        (4.7, 14.0, -0.6, 1.8, 1.4, 1.8, moss_bm, 112, 0.28),
        # Mossy crest cushions framing spring throat organically
        (-3.6, 23.8, 7.6, 3.1, 2.3, 3.1, moss_bm, 113, 0.20),
        (3.8, 23.6, 7.3, 3.0, 2.2, 3.0, moss_bm, 114, 0.20),
        (-0.2, 25.0, 8.8, 3.6, 2.1, 2.6, moss_bm, 115, 0.22),
        (-6.4, 21.8, 5.4, 2.65, 2.1, 2.4, moss_bm, 116, 0.16),
        (6.6, 21.5, 5.1, 2.55, 2.0, 2.3, moss_bm, 117, 0.16),
    ]
    for cx, cy, zb, rx, ry, hh, target_bm, sd, flat in cliff_specs:
        _crag_bmesh(target_bm, cx, cy, zb, rx, ry, hh, 12, 8, sd, flat_top=flat)
    # Lush perimeter pond shoreline boulders (keeping south bridge entry clear!)
    for i in range(30):
        ang = 2.0 * math.pi * i / 30.0
        bx = math.cos(ang) * 18.2
        by = -4.0 + math.sin(ang) * 18.2
        if by > 10.5 and abs(bx) < 8.0: continue  # open cove mouth
        if by < -15.5 and abs(bx) < 9.5: continue  # open wooden bridge approach
        target_bm = moss_bm if i % 3 == 0 else wet_bm
        _crag_bmesh(target_bm, bx, by, -0.35, rng.uniform(1.0, 2.2), rng.uniform(0.9, 1.8), rng.uniform(0.75, 1.65), 9, 5, 700 + i, flat_top=0.28)
    _finish_bmesh("D04_WaterfallCliff", wet_bm, m_wet, col)
    _finish_bmesh("D04_CliffMoss", moss_bm, m_moss, col)

    # Crevice ferns & foliage framing the waterfall tiers
    for fi, (fx, fy, fz, rad) in enumerate([
        (-5.0, 21.2, 7.6, 1.85), (5.2, 21.0, 7.2, 1.8),
        (0.32, 16.8, 5.38, 1.45), (-5.8, 17.8, 3.8, 1.6), (6.0, 17.5, 3.5, 1.55),
        (-3.4, 22.8, 10.2, 1.9), (3.6, 22.6, 9.9, 1.85),
        (-7.6, 18.5, 4.9, 1.65), (7.8, 18.2, 4.6, 1.6),
    ]):
        _ferns_bmesh(fern_bm, fx, fy, fz, 16, rad, rad * 0.34, 1200 + fi)
    _finish_bmesh("D04_WaterfallFerns", fern_bm, m_fern, col)

    # 5. Twin sculpted curved waterfall ribbons + upper spring pool + organic plunge foam collar!
    fall_bm = bmesh.new()
    _crag_bmesh(fall_bm, 0.0, 21.8, 9.15, 3.4, 2.2, 0.52, 14, 4, 1299, flat_top=0.86)
    _waterfall_ribbon_bmesh(fall_bm, -1.75, 3.1, 21.1, 9.6, 18.1, 5.0, 14.8, 0.08, segs_u=16, segs_v=26)
    _waterfall_ribbon_bmesh(fall_bm, 2.05, 2.1, 20.8, 9.2, 17.9, 4.7, 14.9, 0.08, segs_u=12, segs_v=26)
    _finish_bmesh("D04_Waterfall", fall_bm, m_fall, col, smooth=True)

    foam_bm = bmesh.new()
    for fi, (fx, fy, rx, ry) in enumerate([
        (-1.75, 14.6, 2.55, 1.85),
        (2.05, 14.7, 1.95, 1.50),
        (0.15, 14.0, 2.35, 1.35),
        (-2.85, 15.2, 1.55, 1.15),
    ]):
        _crag_bmesh(foam_bm, fx, fy, 0.10, rx, ry, 0.08, 12, 4, 1300 + fi, flat_top=0.82)
    _finish_bmesh("D04_WaterfallFoam", foam_bm, m_foam, col, smooth=True)

    # 6. Floating lily pads + lotus blooms in the quiet south/east/west shallows
    lily_bm = bmesh.new()
    lotus_bm = bmesh.new()
    for i in range(22):
        ang = rng.uniform(0, 2.0 * math.pi)
        r = rng.uniform(5.5, 15.2)
        lx, ly = math.cos(ang) * r, -4.0 + math.sin(ang) * r
        if ly > 9.0 and abs(lx) < 7.0: continue
        if ly < -14.8 and abs(lx) < 8.5: continue
        rad = rng.uniform(0.52, 0.96)
        bmesh.ops.create_cone(lily_bm, cap_ends=True, segments=12, radius1=rad, radius2=rad, depth=0.04,
                              matrix=__import__("mathutils").Matrix.Translation((lx, ly, 0.12)))
        if i % 3 == 0:
            _ferns_bmesh(lotus_bm, lx, ly, 0.145, 7, rad * 0.48, rad * 0.22, 1500 + i)
    _finish_bmesh("D04_LilyPads", lily_bm, m_fern, col)
    _finish_bmesh("D04_LotusBlooms", lotus_bm, m_lotus, col)

    # 7. Wooden bridge with teak handrail posts + beams overlooking the lake & waterfall
    make_box("D04_WoodBridge", size=(14, 3.2, 0.4), location=(0, -18, 0.8), bevel=0.1, mat=m_wood, col=col)
    for px in (-6.5, -3.2, 0.0, 3.2, 6.5):
        for py in (-19.45, -16.55):
            make_box(f"D04_BrPost_{px}_{py}", size=(0.18, 0.18, 1.05), location=(px, py, 1.48), mat=m_wood, col=col)
    for py in (-19.45, -16.55):
        make_box(f"D04_BrRail_{py}", size=(13.2, 0.14, 0.10), location=(0, py, 1.98), mat=m_wood, col=col)

    for i in range(28):
        ang = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(24, 55)
        tx, ty = math.cos(ang) * r, math.sin(ang) * r
        if ty > 13.0 and abs(tx) < 12.5: continue  # keep waterfall sightline & amphitheater clear
        sp = "bamboo" if math.cos(ang) > 0.35 else ("sakura" if math.sin(ang) > 0.2 else rng.choice(["oak", "autumn", "pine"]))
        make_tree(f"D04_T{i}", species=sp, location=(tx, ty, 0),
                  height=rng.uniform(5.0, 9.0), seed=400 + i, col=col, lod=1)
    make_building("D04_ForestCabin", style="cafe_forest", width=9, depth=7, floors=1, location=(-28, 12, 0), seed=420, col=col)
    make_bench("D04_ScenicBench", location=(-10, -24, 0), col=col)
    if skip_preview:
        save_blend(os.path.join(REPO, "assets", "blender", "districts", "d04_nature.blend"))
        cols = [c for c in bpy.data.collections if c.name not in ("Lighting", "Cameras")]
        targets = [
            os.path.join(REPO, "web", "public", "models", "districts", "d04_nature.glb"),
            r"C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE\web\public\models\districts\d04_nature.glb",
        ]
        info = export_glb(targets[0], collections=cols, merge_by_material=True)
        with open(targets[0], "rb") as src: raw = src.read()
        for t in targets[1:]:
            with open(t, "wb") as dst: dst.write(raw)
        print(f"BUILT d04_nature (no preview) | tris={count_tris()} | bytes={info['bytes']}")
        return {"bytes": info["bytes"], "triangles": count_tris()}
    return _finish_district("d04_nature", "Nature District", "public", (-36, -64, 28), (0, 6, 4), "day")


def build_d05_coastal():
    reset_scene(); build_core_library()
    col = get_collection("D05_Coastal")
    make_box("D05_Ocean", size=(200, 140, 0.4), location=(0, -45, -0.3), mat=get_mat("water_ocean"), col=col)
    make_box("D05_SandBeach", size=(180, 65, 0.8), location=(0, 15, 0.1), mat=get_mat("sand_dry"), col=col)
    # Fishing pier + marina yachts
    make_box("D05_Pier", size=(7.0, 48.0, 0.6), location=(-12, -26, 1.35), bevel=0.1, mat=get_mat("wood_driftwood"), col=col)
    make_vehicle("D05_Yacht_1", kind="yacht", location=(10, -32, 0.0), rotation=(0, 0, 0.3), col=col)
    make_vehicle("D05_Sailboat_1", kind="sailboat", location=(-26, -34, 0.0), rotation=(0, 0, -0.4), col=col)
    # Working lighthouse & Beach café
    make_rock_cluster("D05_Headland", location=(36, -12, 0), scale=6.0, seed=55, col=col)
    make_cylinder("D05_LH_Tower", radius=3.0, radius_top=1.9, height=16.0, location=(36, -12, 2.2), origin_bottom=True, mat=get_mat("stucco_ivory"), col=col)
    make_cylinder("D05_LH_Glow", radius=2.1, height=2.5, location=(36, -12, 18.8), mat=get_mat("emissive_beacon"), col=col)
    make_cylinder("D05_LH_Roof", radius=2.6, radius_top=0.3, height=2.4, location=(36, -12, 21.4), mat=get_mat("roof_terracotta"), col=col)
    make_building("D05_BeachCafe", style="cafe_waterfront", width=11, depth=8, floors=2, location=(-12, 22, 0.5), seed=505, col=col, is_cafe=True)
    for i in range(8):
        make_tree(f"D05_Palm_{i}", species="palm", location=(-44 + i * 12, 10 + (i % 2) * 8, 0.4), height=6.5, seed=520 + i, col=col, lod=1)
    return _finish_district("d05_coastal", "Coastal District", "public", (-42, -74, 24), (2, -4, 4), "sunset")


def build_d06_educational():
    reset_scene(); build_core_library()
    col = get_collection("D06_Educational")
    make_box("D06_Quad", size=(150, 120, 0.4), location=(0, 0, -0.2), mat=get_mat("grass_meadow"), col=col)
    make_box("D06_Path", size=(16, 120, 0.14), location=(0, 0, 0.04), mat=get_mat("stone_cobble_b"), col=col)
    make_building("D06_University", style="civic", width=30, depth=18, floors=3, location=(0, 26, 0), seed=601, col=col)
    make_building("D06_Library", style="european", width=22, depth=14, floors=3, location=(-34, 4, 0), rotation=(0, 0, -math.pi * 0.5), seed=602, col=col)
    make_building("D06_ScienceMuseum", style="modern", width=22, depth=14, floors=2, location=(34, 4, 0), rotation=(0, 0, math.pi * 0.5), seed=603, col=col)
    # Planetarium Dome
    make_cylinder("D06_PlanBase", radius=10.5, height=4.5, segments=24, location=(28, -28, 0), origin_bottom=True, mat=get_mat("stone_limestone"), col=col)
    make_ico("D06_PlanDome", radius=(10.5, 10.5, 8.2), location=(28, -28, 4.8), subdivisions=2, mat=get_mat("metal_copper_patina"), col=col, smooth=True)
    make_fountain("D06_QuadFountain", location=(0, -6, 0), col=col)
    return _finish_district("d06_educational", "Educational District", "public", (-42, -68, 30), (0, 6, 5), "day")


def build_d07_business():
    reset_scene(); build_core_library()
    col = get_collection("D07_Business")
    make_box("D07_Plaza", size=(160, 140, 0.4), location=(0, 0, -0.2), mat=get_mat("concrete_arch"), col=col)
    towers = [(-32, 24, 12, "office_tower"), (0, 28, 16, "office_tower"), (32, 24, 10, "futuristic"),
              (-28, -16, 6, "modern"), (28, -16, 5, "modern"), (0, -24, 3, "european")]
    for i, (x, y, fl, st) in enumerate(towers):
        make_building(f"D07_Tower_{i}", style=st, width=18, depth=15, floors=fl, location=(x, y, 0), seed=700 + i, col=col)
    make_vehicle("D07_Bus", kind="bus", location=(-6, -38, 0), rotation=(0, 0, math.pi * 0.5), col=col)
    make_vehicle("D07_Taxi", kind="taxi", location=(12, -38, 0), rotation=(0, 0, -math.pi * 0.5), col=col)
    return _finish_district("d07_business", "Business District", "public", (-58, -78, 40), (0, 8, 16), "golden_hour")


def build_d08_creative():
    reset_scene(); build_core_library()
    col = get_collection("D08_Creative")
    make_box("D08_Ground", size=(130, 120, 0.4), location=(0, 0, -0.2), mat=get_mat("stone_cobble_a"), col=col)
    make_building("D08_ArtGallery", style="modern", width=22, depth=14, floors=2, location=(-24, 14, 0), seed=801, col=col)
    make_building("D08_MusicStudio", style="artist_loft", width=16, depth=12, floors=2, location=(24, 14, 0), seed=802, col=col)
    # Outdoor performance stage + sculpture garden
    make_box("D08_Stage", size=(18, 10, 1.2), location=(0, -14, 0.6), bevel=0.1, mat=get_mat("wood_teak"), col=col)
    make_box("D08_StageBack", size=(18, 0.6, 6.5), location=(0, -9, 3.8), mat=get_mat("wood_painted_teal"), col=col)
    make_cylinder("D08_Plinth", radius=3.0, height=.75, location=(0, 12, 0), origin_bottom=True, mat=get_mat("stone_limestone"), col=col)
    make_ico("D08_Sculpture", radius=(2.2, 2.0, 3.4), location=(0, 12, 3.6), subdivisions=2, mat=get_mat("metal_rose_gold"), col=col, smooth=True)
    return _finish_district("d08_creative", "Creative District", "public", (-36, -58, 22), (0, 4, 4), "golden_hour")


def build_d09_romantic():
    """Most visually enchanting district: Rose gardens, cherry blossom avenue, lantern lake & Wedding Island."""
    reset_scene(); build_core_library()
    col = get_collection("D09_Romantic")
    make_box("D09_Water", size=(180, 160, 0.4), location=(0, 0, -0.3), mat=get_mat("water_river"), col=col)
    make_cylinder("D09_WeddingIsland", radius=24, height=1.2, segments=32, location=(0, 12, -0.2), origin_bottom=True, mat=get_mat("grass_lush"), col=col)
    make_box("D09_ApproachPromenade", size=(8, 42, 0.9), location=(0, -24, 0.45), bevel=0.1, mat=get_mat("marble_cream"), col=col)
    # Wedding Pavilion + Configurable Wedding Arch + Relationship Trees
    make_cylinder("D09_PavBase", radius=8.5, height=0.6, segments=12, location=(0, 14, 0.9), origin_bottom=True, mat=get_mat("marble_cream"), col=col)
    for i in range(8):
        a = i * math.pi / 4
        make_cylinder(f"D09_Col{i}", radius=0.32, height=5.8, location=(math.cos(a) * 7.6, 14 + math.sin(a) * 7.6, 1.5), origin_bottom=True, mat=get_mat("stucco_ivory"), col=col)
    make_ico("D09_Dome", radius=(8.4, 8.4, 4.6), location=(0, 14, 7.6), subdivisions=2, mat=get_mat("flower_blush"), col=col, smooth=True)
    make_wedding_arch("D09_WeddingArch", location=(0, 2, 1.0), col=col)
    make_time_capsule("D09_TimeCapsule", location=(-7, 4, 1.0), col=col)
    make_relationship_tree("D09_RelTree_Main", stage=3, location=(11, 10, 1.0), col=col)
    # Cherry blossom avenue lining approach bridge
    for i in range(6):
        for s in (-1, 1):
            make_tree(f"D09_Sak_{i}_{s}", species="sakura", location=(s * 6.5, -36 + i * 6.5, 0.9), height=5.8, seed=900 + i * 3 + s, col=col, lod=0)
    # Floating lanterns across lake
    rng = random.Random(909)
    for i in range(24):
        ang = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(28, 52)
        make_uv_sphere(f"D09_Lantern_{i}", radius=0.45, location=(math.cos(ang) * r, math.sin(ang) * r, 0.35), mat=get_mat("emissive_paper_lantern"), col=col)
    return _finish_district("d09_romantic", "Romantic District & Wedding Island", "public_with_private_instances", (-26, -54, 19), (0, 6, 4), "sunset")


def build_d10_adventure():
    reset_scene(); build_core_library()
    col = get_collection("D10_Adventure")
    make_box("D10_SnowBase", size=(160, 150, 0.6), location=(0, 0, -0.3), mat=get_mat("snow_peak"), col=col)
    make_ico("D10_Peak", radius=(38, 30, 32), location=(0, 36, 4), subdivisions=2, jitter=0.18, seed=101, mat=get_mat("snow_peak"), col=col)
    for i in range(3):
        make_building(f"D10_SkiCabin_{i}", style="mountain_cabin", width=10, depth=8, floors=2, location=(-24 + i * 24, -8, 0), seed=1010 + i, col=col)
    make_vehicle("D10_CableCar", kind="cable_car", location=(-10, 8, 12.0), col=col)
    make_vehicle("D10_Balloon", kind="hot_air_balloon", location=(26, 2, 10.0), col=col)
    for i in range(12):
        make_tree(f"D10_Pine_{i}", species="pine", location=(-44 + i * 8, -28 + (i % 2) * 14, 0), height=8.0, seed=1050 + i, col=col, lod=1)
    return _finish_district("d10_adventure", "Adventure District", "public", (-42, -68, 28), (0, 12, 8), "golden_hour")


def build_d11_community():
    reset_scene(); build_core_library()
    col = get_collection("D11_Community")
    make_box("D11_Square", size=(140, 120, 0.4), location=(0, 0, -0.2), mat=get_mat("stone_cobble_b"), col=col)
    make_building("D11_CityHall", style="civic", width=26, depth=16, floors=3, location=(0, 26, 0), seed=1101, col=col)
    from datee_shelter import shelter
    shelter(col)
    make_building("D11_PostOffice", style="european", width=11, depth=8, floors=2, location=(28, 6, 0), seed=1103, col=col)
    # Inclusive Pride & Festival Arches + Amphitheater rings
    for i in range(4):
        make_cylinder(f"D11_Amphi_{i}", radius=19.5 - i * 2.5, height=0.45, segments=20, location=(0, -18, i * 0.42), origin_bottom=True, mat=get_mat("stone_limestone"), col=col)
    make_welcome_arch("D11_FestivalArch", location=(0, 0, 0), width=10, height=6.5, col=col, festive=True)
    return _finish_district("d11_community", "Community District", "public", (-36, -62, 26), (0, 6, 5), "day")


def build_d12_fantasy_realms():
    """Export three local models for placement together on the Fantasy hill."""
    realms = []
    # Realm 1: Floating Islands & Cloud Castle
    reset_scene(); build_core_library()
    col = get_collection("Fantasy_FloatingIslands")
    make_ico("FI_MainRock", radius=(22, 18, 12), location=(0, 0, -8), subdivisions=2, jitter=0.18, seed=1201, mat=get_mat("rock_mossy"), col=col)
    make_cylinder("FI_GrassTop", radius=20.5, height=1.2, segments=20, location=(0, 0, 3.2), mat=get_mat("grass_lush"), col=col)
    make_building("FI_CloudCastle", style="civic", width=16, depth=14, floors=4, location=(0, 2, 3.8), seed=1202, col=col)
    for i in range(4):
        ang = i * math.pi * 0.5 + 0.5
        make_ico(f"FI_Sub_{i}", radius=(6, 6, 4), location=(math.cos(ang) * 30, math.sin(ang) * 26, 6 + i * 2), subdivisions=2, jitter=0.2, seed=1210 + i, mat=get_mat("rock_cliff"), col=col)
        make_tree(f"FI_MTree_{i}", species="magic", location=(math.cos(ang) * 30, math.sin(ang) * 26, 10 + i * 2), height=5.5, seed=1220 + i, col=col, lod=1)
    save_blend(os.path.join(REPO, "assets", "blender", "districts", "d12_fantasy_floating_islands.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "d12_floating_islands.png"), (-36, -46, 22), (0, 2, 6), lens=26, res=(800, 450), mood="sunset", samples=12)
    info = export_glb(os.path.join(REPO, "web", "public", "models", "experiences", "fantasy_floating_islands.glb"), collections=[col], merge_by_material=True)
    realms.append({"id": "floating_islands", "glb": "/models/experiences/fantasy_floating_islands.glb", "bytes": info["bytes"], "tris": count_tris()})

    # Realm 2: Glowing Magical Forest + Crystal Caves
    reset_scene(); build_core_library()
    col = get_collection("Fantasy_MagicalForest")
    make_box("MF_Ground", size=(90, 90, 0.5), location=(0, 0, -0.25), mat=get_mat("grass_lush"), col=col)
    for i in range(16):
        ang = i * math.pi / 8
        r = 12 + (i % 3) * 9
        make_tree(f"MF_Tree_{i}", species="magic", location=(math.cos(ang) * r, math.sin(ang) * r, 0), height=6.5, seed=1250 + i, col=col, lod=0)
    for i in range(8):
        ang = i * math.pi / 4
        make_cylinder(f"MF_Crystal_{i}", radius=0.9, radius_top=0.1, height=4.8, segments=6,
                      location=(math.cos(ang) * 6.5, math.sin(ang) * 6.5, 0), origin_bottom=True,
                      mat=get_mat("emissive_crystal"), col=col)
    save_blend(os.path.join(REPO, "assets", "blender", "districts", "d12_fantasy_magical_forest.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "d12_magical_forest.png"), (-18, -28, 12), (0, 0, 3), lens=26, res=(800, 450), mood="night", samples=12)
    info = export_glb(os.path.join(REPO, "web", "public", "models", "experiences", "fantasy_magical_forest.glb"), collections=[col], merge_by_material=True)
    realms.append({"id": "magical_forest", "glb": "/models/experiences/fantasy_magical_forest.glb", "bytes": info["bytes"], "tris": count_tris()})

    # Realm 3: Orbital Space Station & Observation Room
    reset_scene(); build_core_library()
    col = get_collection("Fantasy_SpaceStation")
    make_cylinder("SS_Core", radius=6.5, height=18.0, segments=20, location=(0, 0, 0), mat=get_mat("futuristic_pearl"), col=col)
    make_cylinder("SS_WindowRing", radius=6.7, height=3.2, segments=20, location=(0, 0, 2.0), mat=get_mat("glass_office"), col=col)
    for i in range(4):
        a = i * math.pi * 0.5
        make_box(f"SS_Solar{i}", size=(18.0, 4.5, 0.25), location=(math.cos(a) * 15, math.sin(a) * 15, 0),
                 rotation=(0, 0, a), mat=get_mat("solar_panel"), col=col)
    save_blend(os.path.join(REPO, "assets", "blender", "districts", "d12_fantasy_space_station.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "d12_space_station.png"), (-26, -30, 18), (0, 0, 0), lens=26, res=(800, 450), mood="night", samples=12)
    info = export_glb(os.path.join(REPO, "web", "public", "models", "experiences", "fantasy_space_station.glb"), collections=[col], merge_by_material=True)
    realms.append({"id": "space_station", "glb": "/models/experiences/fantasy_space_station.glb", "bytes": info["bytes"], "tris": count_tris()})

    write_json(os.path.join(REPO, "web", "public", "world", "manifests", "d12_fantasy_manifest.json"), {
        "schemaVersion": "1.0", "districtId": "d12_fantasy", "loadMode": "chunk",
        "accessClassification": "public", "realms": realms,
        "license": "Original procedural DateE asset (local workspace)",
    })
    print(f"BUILT d12_fantasy | realms={len(realms)}")


def main():
    build_d02_residential()
    build_d03_entertainment()
    build_d04_nature()
    build_d05_coastal()
    build_d06_educational()
    build_d07_business()
    build_d08_creative()
    build_d09_romantic()
    build_d10_adventure()
    build_d11_community()
    build_d12_fantasy_realms()
    print("ALL DISTRICTS 02-12 COMPLETE!")


if __name__ == "__main__":
    main()
