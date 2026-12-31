"""Build Ultra-detail Bloom Café surrounding plaza props in Blender 5.2.

Replaces (at runtime in Full graphics, leaving d01_central.glb & Low mode untouched):
  - D01_CentralFountain (carved multi-tier limestone & bronze fountain + parabolic ribbons)
  - D01_Lamp_0..5 (fluted Victorian cast-iron & brass lantern streetlamps + hanging floral baskets)
  - D01_String_W/E/S (smooth braided catenary cords + brass sockets + Edison teardrop bulbs)
  - D01_Bench_East/West/FountainN (scrolled cast-iron armrests + beveled curved teak slats)
  - D01_FoodStall_1 (artisan Bakery & Croissant Stall w/ scalloped mustard/cream awning & baskets)
  - D01_FoodStall_2 (artisan Flower & Citrus Stall w/ scalloped teal/cream awning & flower buckets)
  - D01_InfoCenter (octagonal/pavilion pitched terracotta Info Kiosk w/ brass weathervane & map board)
  - D01_Noticeboard (carved roofed oak bulletin board w/ cork backing, pinned flyers & pushpins)
  - D01_WelcomeArch (wrought-iron lattice arch w/ gold scrolls, hanging garlands & lanterns)
  - D01_Hedge_W/E (molded limestone planter curbs + dense sculpted multi-leaf hedges & blooms)
  - Bonus storytelling props: vintage teal café bicycle w/ wicker flower basket + 4 carved urn planters

Merges static geometry by material (~22 draw calls total!) so Intel UHD stays silky fast.

Exports:
  - assets/blender/districts/plaza_surroundings_hero.blend
  - web/public/models/districts/plaza_surroundings_hero.glb
"""

from __future__ import annotations
import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_col(name: str):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


# Material-keyed bmesh buckets so everything exports as ONE draw call per material!
BUCKETS: dict[str, bmesh.types.BMesh] = {}
MATS: dict[str, bpy.types.Material] = {}


def make_mat(name: str, color, roughness=0.6, metallic=0.0, emission=None, emission_strength=0.0,
             alpha=1.0, coat=0.0, coat_roughness=0.1):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color[:3], 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission[:3], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if coat > 0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    MATS[name] = m
    BUCKETS[name] = bmesh.new()
    return m


def bm_of(key: str) -> bmesh.types.BMesh:
    return BUCKETS[key]


def box_uv(bm, faces, scale=0.5):
    uv = bm.loops.layers.uv.verify()
    for f in faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            v = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv].uv = (v.x * scale, v.y * scale)
            elif ax >= ay:
                loop[uv].uv = (v.y * scale, v.z * scale)
            else:
                loop[uv].uv = (v.x * scale, v.z * scale)


def xform(pos=(0, 0, 0), rot=(0, 0, 0)) -> Matrix:
    return Matrix.Translation(Vector(pos)) @ Euler(rot, "XYZ").to_matrix().to_4x4()


def add_box(key, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, segs=1,
            origin_bottom=False, smooth=False, uv_scale=0.5, parent_xf=None):
    bm = bm_of(key)
    tmp = bmesh.new()
    sx, sy, sz = size
    bmesh.ops.create_cube(tmp, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if origin_bottom:
        bmesh.ops.translate(tmp, verts=tmp.verts, vec=(0, 0, sz * 0.5))
    if bevel > 0.0:
        bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=min(bevel, min(sx, sy, sz) * 0.35),
                        segments=segs, affect="EDGES", clamp_overlap=True)
    m = xform(loc, rot)
    if parent_xf is not None:
        m = parent_xf @ m
    bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
    uv = tmp.loops.layers.uv.verify()
    for f in tmp.faces:
        f.smooth = smooth
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            v = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv].uv = (v.x * uv_scale, v.y * uv_scale)
            elif ax >= ay:
                loop[uv].uv = (v.y * uv_scale, v.z * uv_scale)
            else:
                loop[uv].uv = (v.x * uv_scale, v.z * uv_scale)
    merge_tmp(bm, tmp)


def add_cyl(key, r1, r2, height, loc=(0, 0, 0), rot=(0, 0, 0), segs=16,
            origin_bottom=True, smooth=True, cap=True, parent_xf=None):
    bm = bm_of(key)
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=cap, cap_tris=False, segments=segs,
                          radius1=r1, radius2=r2, depth=height)
    if origin_bottom:
        bmesh.ops.translate(tmp, verts=tmp.verts, vec=(0, 0, height * 0.5))
    uv = tmp.loops.layers.uv.verify()
    for f in tmp.faces:
        f.smooth = smooth
        for loop in f.loops:
            v = loop.vert.co
            loop[uv].uv = (math.atan2(v.y, v.x) / (2 * math.pi) + 0.5, v.z / max(height, 1e-4))
    m = xform(loc, rot)
    if parent_xf is not None:
        m = parent_xf @ m
    bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
    merge_tmp(bm, tmp)


def add_sphere(key, radius, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), segs=12, rings=8, parent_xf=None):
    bm = bm_of(key)
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=radius)
    if scale != (1, 1, 1):
        bmesh.ops.scale(tmp, verts=tmp.verts, vec=scale)
    for f in tmp.faces:
        f.smooth = True
    m = xform(loc, rot)
    if parent_xf is not None:
        m = parent_xf @ m
    bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
    merge_tmp(bm, tmp)


def add_lathe(key, profile, segs=24, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, parent_xf=None):
    bm = bm_of(key)
    tmp = bmesh.new()
    uv = tmp.loops.layers.uv.verify()
    rings = []
    for r, z in profile:
        if r <= 1e-4:
            rings.append([tmp.verts.new((0, 0, z))])
        else:
            rings.append([tmp.verts.new((math.cos(2 * math.pi * s / segs) * r,
                                         math.sin(2 * math.pi * s / segs) * r, z)) for s in range(segs)])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        v0, v1 = i / max(1, len(rings) - 1), (i + 1) / max(1, len(rings) - 1)
        if len(r0) == 1 and len(r1) == segs:
            for s in range(segs):
                sn = (s + 1) % segs
                try:
                    f = tmp.faces.new((r0[0], r1[sn], r1[s]))
                    f.smooth = smooth
                    for lp in f.loops:
                        lp[uv].uv = (s / segs, v0)
                except ValueError:
                    pass
        elif len(r1) == 1 and len(r0) == segs:
            for s in range(segs):
                sn = (s + 1) % segs
                try:
                    f = tmp.faces.new((r0[s], r0[sn], r1[0]))
                    f.smooth = smooth
                    for lp in f.loops:
                        lp[uv].uv = (s / segs, v1)
                except ValueError:
                    pass
        elif len(r0) == segs and len(r1) == segs:
            for s in range(segs):
                sn = (s + 1) % segs
                try:
                    f = tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                    f.smooth = smooth
                    f.loops[0][uv].uv = (s / segs, v0)
                    f.loops[1][uv].uv = ((s + 1) / segs, v0)
                    f.loops[2][uv].uv = ((s + 1) / segs, v1)
                    f.loops[3][uv].uv = (s / segs, v1)
                except ValueError:
                    pass
    m = xform(loc, rot)
    if parent_xf is not None:
        m = parent_xf @ m
    bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
    merge_tmp(bm, tmp)


def add_tube_path(key, pts, radii, segs=8, smooth=True, parent_xf=None):
    bm = bm_of(key)
    tmp = bmesh.new()
    uv = tmp.loops.layers.uv.verify()
    rings = []
    prev_up = Vector((0, 0, 1))
    v_pts = [Vector(p) for p in pts]
    for i, p in enumerate(v_pts):
        if i == 0:
            tan = (v_pts[1] - v_pts[0]).normalized()
        elif i == len(v_pts) - 1:
            tan = (v_pts[-1] - v_pts[-2]).normalized()
        else:
            tan = (v_pts[i + 1] - v_pts[i - 1]).normalized()
        if tan.length < 1e-5:
            tan = Vector((0, 0, 1))
        if abs(tan.dot(prev_up)) > 0.92:
            prev_up = Vector((1, 0, 0))
        side = tan.cross(prev_up).normalized()
        up = side.cross(tan).normalized()
        prev_up = up
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        rings.append([tmp.verts.new(p + (side * math.cos(2 * math.pi * s / segs) + up * math.sin(2 * math.pi * s / segs)) * r) for s in range(segs)])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            try:
                f = tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                f.smooth = smooth
                f.loops[0][uv].uv = (s / segs, i / max(1, len(rings) - 1))
                f.loops[1][uv].uv = ((s + 1) / segs, i / max(1, len(rings) - 1))
                f.loops[2][uv].uv = ((s + 1) / segs, (i + 1) / max(1, len(rings) - 1))
                f.loops[3][uv].uv = (s / segs, (i + 1) / max(1, len(rings) - 1))
            except ValueError:
                pass
    if parent_xf is not None:
        bmesh.ops.transform(tmp, matrix=parent_xf, verts=tmp.verts)
    merge_tmp(bm, tmp)


def add_quad(key, verts, uv_coords=((0, 0), (1, 0), (1, 1), (0, 1)), parent_xf=None):
    bm = bm_of(key)
    uv = bm.loops.layers.uv.verify()
    pts = [parent_xf @ Vector(v) if parent_xf is not None else Vector(v) for v in verts]
    bvs = [bm.verts.new(p) for p in pts]
    try:
        f = bm.faces.new(bvs)
        f.smooth = True
        for i, lp in enumerate(f.loops):
            lp[uv].uv = uv_coords[i]
    except ValueError:
        pass


def merge_tmp(dst: bmesh.types.BMesh, src: bmesh.types.BMesh):
    src.verts.ensure_lookup_table()
    src.verts.index_update()
    uv_dst = dst.loops.layers.uv.verify()
    uv_src = src.loops.layers.uv.verify()
    vmap = [dst.verts.new(v.co) for v in src.verts]
    for f in src.faces:
        try:
            nf = dst.faces.new([vmap[v.index] for v in f.verts])
        except ValueError:
            nf = None
        if nf is None:
            continue
        nf.smooth = f.smooth
        for lp_dst, lp_src in zip(nf.loops, f.loops):
            lp_dst[uv_dst].uv = lp_src[uv_src].uv
    src.free()


def init_materials():
    make_mat("PS_stone_limestone", (0.86, 0.80, 0.72), roughness=0.72)
    make_mat("PS_stone_wet", (0.48, 0.44, 0.40), roughness=0.22, coat=0.7, coat_roughness=0.08)
    make_mat("PS_stone_marble", (0.94, 0.90, 0.84), roughness=0.18, coat=0.75, coat_roughness=0.08)
    make_mat("PS_metal_iron", (0.055, 0.06, 0.068), roughness=0.36, metallic=0.86)
    make_mat("PS_metal_brass", (0.84, 0.63, 0.28), roughness=0.22, metallic=0.92)
    make_mat("PS_metal_bronze", (0.36, 0.25, 0.14), roughness=0.32, metallic=0.86)
    make_mat("PS_wood_teak", (0.56, 0.32, 0.17), roughness=0.52, coat=0.2)
    make_mat("PS_wood_walnut", (0.28, 0.14, 0.08), roughness=0.48, coat=0.22)
    make_mat("PS_wood_emerald", (0.05, 0.18, 0.15), roughness=0.36, coat=0.4)
    make_mat("PS_wood_crate", (0.64, 0.46, 0.28), roughness=0.82)
    make_mat("PS_bike_teal", (0.08, 0.46, 0.44), roughness=0.22, metallic=0.35, coat=0.85, coat_roughness=0.06)
    make_mat("PS_leather", (0.36, 0.16, 0.09), roughness=0.55)
    make_mat("PS_wicker", (0.68, 0.49, 0.26), roughness=0.86)
    make_mat("PS_roof_terracotta", (0.64, 0.25, 0.14), roughness=0.58)
    make_mat("PS_pot_terracotta", (0.62, 0.30, 0.19), roughness=0.72)
    make_mat("PS_awning_mustard", (0.94, 0.84, 0.64), roughness=0.86)
    make_mat("PS_awning_teal", (0.92, 0.90, 0.82), roughness=0.86)
    make_mat("PS_cork", (0.62, 0.43, 0.26), roughness=0.90)
    make_mat("PS_paper_cream", (0.96, 0.91, 0.80), roughness=0.82)
    make_mat("PS_paper_blush", (0.96, 0.78, 0.78), roughness=0.82)
    make_mat("PS_paper_sage", (0.76, 0.86, 0.76), roughness=0.82)
    make_mat("PS_paper_sky", (0.74, 0.84, 0.92), roughness=0.82)
    make_mat("PS_soil", (0.12, 0.08, 0.06), roughness=0.96)
    make_mat("PS_leaf_rich", (0.16, 0.38, 0.14), roughness=0.58)
    make_mat("PS_leaf_light", (0.28, 0.50, 0.19), roughness=0.55)
    make_mat("PS_bloom_pink", (0.96, 0.55, 0.65), roughness=0.55)
    make_mat("PS_bloom_coral", (0.91, 0.28, 0.32), roughness=0.52)
    make_mat("PS_bloom_cream", (0.98, 0.92, 0.76), roughness=0.58)
    make_mat("PS_bloom_gold", (0.97, 0.76, 0.20), roughness=0.52)
    make_mat("PS_bread", (0.78, 0.46, 0.18), roughness=0.58)
    make_mat("PS_orange", (0.94, 0.46, 0.10), roughness=0.46)
    make_mat("PS_lemon", (0.95, 0.80, 0.18), roughness=0.42)
    make_mat("PS_apple", (0.78, 0.12, 0.14), roughness=0.34, coat=0.5)
    make_mat("PS_water_arc", (0.86, 0.97, 1.0), roughness=0.08, alpha=0.62, coat=1.0)
    make_mat("PS_emissive_bulb", (1.0, 0.93, 0.76), roughness=0.14, emission=(1.0, 0.78, 0.42), emission_strength=4.0)
    make_mat("PS_emissive_warm", (1.0, 0.90, 0.68), roughness=0.18, emission=(1.0, 0.74, 0.36), emission_strength=2.6)


def add_foliage_spray(cx, cy, cz, radius_x, radius_y, height, seed=1, blooms=True, parent_xf=None):
    rng = random.Random(seed)
    n = max(10, int((radius_x + radius_y) * 28))
    for i in range(n):
        a = rng.random() * 2 * math.pi
        rr = math.sqrt(rng.random())
        px = cx + math.cos(a) * radius_x * rr
        py = cy + math.sin(a) * radius_y * rr
        pz = cz + rng.random() * height
        ang = rng.random() * 2 * math.pi
        l = rng.uniform(0.11, 0.22)
        rise = rng.uniform(0.06, 0.18)
        dx, dy = math.cos(ang) * l, math.sin(ang) * l
        nx, ny = -dy * 0.38, dx * 0.38
        key = "PS_leaf_rich" if i % 3 else "PS_leaf_light"
        add_quad(key, [
            (px, py, pz),
            (px + dx * 0.5 + nx, py + dy * 0.5 + ny, pz + rise * 0.9),
            (px + dx, py + dy, pz + rise * 0.3),
            (px + dx * 0.5 - nx, py + dy * 0.5 - ny, pz + rise * 0.9),
        ], parent_xf=parent_xf)
        if blooms and rng.random() < 0.32:
            bkey = ["PS_bloom_pink", "PS_bloom_coral", "PS_bloom_cream", "PS_bloom_gold"][rng.randrange(4)]
            add_sphere(bkey, rng.uniform(0.045, 0.068), (px, py, pz + rise + 0.02),
                       scale=(1.1, 1.1, 0.65), segs=7, rings=5, parent_xf=parent_xf)


def add_scalloped_awning(key_cloth, width, depth, z_back, z_front, parent_xf):
    nx = 40
    pts_y = [0.0, -depth * 0.34, -depth * 0.68, -depth, -depth]
    pts_z = [z_back, z_back - (z_back - z_front) * 0.24, z_back - (z_back - z_front) * 0.60, z_front, z_front - 0.26]
    vs = [0.0, 0.28, 0.56, 0.80, 1.0]
    for j in range(len(pts_y) - 1):
        for i in range(nx):
            u0, u1 = i / nx, (i + 1) / nx
            x0, x1 = (u0 - 0.5) * width, (u1 - 0.5) * width
            s0 = -0.075 * abs(math.sin(u0 * math.pi * 10.0)) if j == len(pts_y) - 2 else 0.0
            s1 = -0.075 * abs(math.sin(u1 * math.pi * 10.0)) if j == len(pts_y) - 2 else 0.0
            t0 = -0.075 * abs(math.sin(u0 * math.pi * 10.0)) if j == len(pts_y) - 3 else 0.0
            t1 = -0.075 * abs(math.sin(u1 * math.pi * 10.0)) if j == len(pts_y) - 3 else 0.0
            add_quad(key_cloth, [
                (x0, pts_y[j], pts_z[j]),
                (x1, pts_y[j], pts_z[j]),
                (x1, pts_y[j + 1], pts_z[j + 1] + (s1 if j == len(pts_y) - 2 else 0)),
                (x0, pts_y[j + 1], pts_z[j + 1] + (s0 if j == len(pts_y) - 2 else 0)),
            ], uv_coords=((u0, vs[j]), (u1, vs[j]), (u1, vs[j + 1]), (u0, vs[j + 1])), parent_xf=parent_xf)
            del t0, t1


def build_fountain(loc=(-5.8, 1.0, 0.0)):
    xf = xform(loc)
    # Molded octagonal outer plinth & Renaissance lotus-profile coping (exact 2.55 m footprint!)
    add_lathe("PS_stone_limestone", [
        (0.0, 0.0), (2.56, 0.0), (2.60, 0.10), (2.46, 0.16), (2.42, 0.24),
        (2.44, 0.62), (2.60, 0.68), (2.64, 0.78), (2.54, 0.88), (2.12, 0.88),
        (2.04, 0.78), (2.02, 0.26), (0.0, 0.26)
    ], segs=32, parent_xf=xf)
    # Wet dark stone inner rim waterline ring
    add_cyl("PS_stone_wet", 2.07, 2.07, 0.16, (0, 0, 0.56), segs=32, cap=False, parent_xf=xf)
    # 12 decorative carved stone brackets around outer basin lip
    for i in range(12):
        a = i * math.pi / 6
        bxf = xf @ xform((math.cos(a) * 2.45, math.sin(a) * 2.45, 0.44), (0, 0, a))
        add_box("PS_stone_marble", (0.14, 0.22, 0.44), bevel=0.02, parent_xf=bxf)
    # Fluted carved central pedestal + mid bowl + upper lotus finial
    add_lathe("PS_stone_marble", [
        (0.0, 0.24), (0.72, 0.24), (0.64, 0.40), (0.48, 0.52), (0.36, 0.82),
        (0.42, 1.06), (0.32, 1.18), (0.98, 1.40), (1.14, 1.54), (1.06, 1.62),
        (0.92, 1.60), (0.28, 1.38), (0.24, 2.02), (0.50, 2.26), (0.56, 2.34),
        (0.44, 2.38), (0.18, 2.24), (0.12, 2.66), (0.0, 2.74)
    ], segs=28, parent_xf=xf)
    for f_i in range(8):
        fa = f_i * math.pi / 4
        add_cyl("PS_stone_limestone", 0.045, 0.04, 0.62, (math.cos(fa) * 0.36, math.sin(fa) * 0.36, 0.54),
                segs=8, parent_xf=xf)
    # Bronze spout ring + ornate finial urn
    add_cyl("PS_metal_bronze", 0.14, 0.09, 0.28, (0, 0, 2.62), segs=16, parent_xf=xf)
    add_sphere("PS_metal_brass", 0.16, (0, 0, 2.94), scale=(1, 1, 1.35), segs=14, rings=10, parent_xf=xf)
    add_sphere("PS_metal_brass", 0.055, (0, 0, 3.19), segs=10, rings=8, parent_xf=xf)
    # 12 graceful parabolic water ribbons from mid bowl + 6 from top spout!
    for i in range(12):
        a = i * math.pi / 6
        ca, sa = math.cos(a), math.sin(a)
        pts = [(ca * (0.98 + 0.72 * t), sa * (0.98 + 0.72 * t), 1.56 + 0.40 * t - 1.24 * t * t) for t in [k / 8 for k in range(9)]]
        radii = [0.024 + 0.018 * math.sin(k / 8 * math.pi) for k in range(9)]
        add_tube_path("PS_water_arc", pts, radii, segs=6, parent_xf=xf)
    for i in range(6):
        a = i * math.pi / 3 + 0.25
        ca, sa = math.cos(a), math.sin(a)
        pts = [(ca * (0.14 + 0.42 * t), sa * (0.14 + 0.42 * t), 2.74 + 0.24 * t - 0.62 * t * t) for t in [k / 7 for k in range(8)]]
        add_tube_path("PS_water_arc", pts, [0.018] * 8, segs=5, parent_xf=xf)


def build_streetlamp(loc, has_basket=True):
    xf = xform(loc)
    # Molded octagonal Victorian cast-iron pedestal + brass acanthus collars
    add_lathe("PS_metal_iron", [
        (0.0, 0.0), (0.28, 0.0), (0.28, 0.08), (0.22, 0.14), (0.21, 0.52),
        (0.16, 0.60), (0.18, 0.68), (0.11, 0.80), (0.078, 0.84), (0.056, 3.56),
        (0.12, 3.64), (0.18, 3.70), (0.12, 3.74), (0.0, 3.74)
    ], segs=10, parent_xf=xf)
    for z, r in [(0.68, 0.185), (0.82, 0.115), (3.66, 0.155)]:
        add_cyl("PS_metal_brass", r, r, 0.05, (0, 0, z), segs=10, parent_xf=xf)
    # Ladder rest crossbar with brass finials
    add_cyl("PS_metal_iron", 0.018, 0.018, 0.64, (0, 0, 3.38), rot=(0, math.pi * 0.5, 0), origin_bottom=False, segs=8, parent_xf=xf)
    for sx in (-0.34, 0.34):
        add_sphere("PS_metal_brass", 0.036, (sx, 0, 3.38), segs=8, rings=6, parent_xf=xf)
    # Hexagonal brass-rimmed Victorian lantern cage + warm Edison filament core + stepped cupola spire
    add_cyl("PS_emissive_bulb", 0.11, 0.11, 0.36, (0, 0, 3.88), segs=10, parent_xf=xf)
    for i in range(6):
        a = i * math.pi / 3
        add_tube_path("PS_metal_iron",
                      [(math.cos(a) * 0.15, math.sin(a) * 0.15, 3.74),
                       (math.cos(a) * 0.25, math.sin(a) * 0.25, 4.30)],
                      [0.016, 0.016], segs=5, parent_xf=xf)
    add_cyl("PS_metal_iron", 0.36, 0.16, 0.20, (0, 0, 4.28), segs=6, smooth=False, parent_xf=xf)
    add_cyl("PS_metal_brass", 0.38, 0.36, 0.035, (0, 0, 4.27), segs=6, smooth=False, parent_xf=xf)
    add_cyl("PS_metal_iron", 0.16, 0.03, 0.24, (0, 0, 4.48), segs=6, parent_xf=xf)
    add_sphere("PS_metal_brass", 0.055, (0, 0, 4.74), segs=10, rings=8, parent_xf=xf)
    if has_basket:
        for s in (-1, 1):
            bx = s * 0.28
            add_cyl("PS_metal_iron", 0.008, 0.008, 0.36, (bx, 0, 3.00), segs=6, parent_xf=xf)
            add_cyl("PS_wicker", 0.10, 0.18, 0.16, (bx, 0, 2.86), segs=10, parent_xf=xf)
            add_foliage_spray(bx, 0, 2.98, 0.22, 0.22, 0.16, seed=int(abs(loc[0] * 13 + s * 7)), blooms=True, parent_xf=xf)


def build_string_lights(p0, p1, bulbs=10, sag=0.65):
    v0, v1 = Vector(p0), Vector(p1)
    segs = 28
    pts = []
    for i in range(segs + 1):
        t = i / segs
        p = v0.lerp(v1, t)
        p.z -= 4.0 * sag * t * (1.0 - t)
        pts.append(p)
    add_tube_path("PS_metal_iron", pts, [0.014] * len(pts), segs=5)
    for k in range(1, bulbs + 1):
        t = k / (bulbs + 1)
        p = v0.lerp(v1, t)
        p.z -= 4.0 * sag * t * (1.0 - t)
        add_cyl("PS_metal_iron", 0.006, 0.006, 0.12, (p.x, p.y, p.z - 0.12), segs=5)
        add_cyl("PS_metal_brass", 0.028, 0.022, 0.055, (p.x, p.y, p.z - 0.16), segs=8)
        add_sphere("PS_emissive_warm", 0.072, (p.x, p.y, p.z - 0.24), scale=(1, 1, 1.24), segs=10, rings=8)


def build_bench(loc, rot_z=0.0):
    xf = xform(loc, (0, 0, rot_z))
    # Curved cast-iron scrollwork side frames & armrests
    for s in (-0.82, 0.0, 0.82):
        # Front curved leg
        add_tube_path("PS_metal_iron", [(s, -0.28, 0.0), (s, -0.24, 0.22), (s, -0.22, 0.44)], [0.032, 0.028, 0.028], segs=6, parent_xf=xf)
        # Back sweeping leg + backrest spine
        add_tube_path("PS_metal_iron", [(s, 0.28, 0.0), (s, 0.22, 0.22), (s, 0.20, 0.45), (s, 0.27, 0.72), (s, 0.34, 0.92)],
                      [0.032, 0.028, 0.028, 0.026, 0.024], segs=6, parent_xf=xf)
        # Under-seat support bar
        add_tube_path("PS_metal_iron", [(s, -0.22, 0.42), (s, 0.0, 0.40), (s, 0.20, 0.43)], [0.024, 0.024, 0.024], segs=6, parent_xf=xf)
        if s != 0.0:
            # Curved scrolled armrest
            add_tube_path("PS_metal_iron", [(s, -0.22, 0.44), (s, -0.24, 0.62), (s, -0.10, 0.66), (s, 0.24, 0.64)],
                          [0.024, 0.024, 0.026, 0.022], segs=6, parent_xf=xf)
            add_sphere("PS_metal_brass", 0.028, (s, -0.24, 0.64), segs=7, rings=5, parent_xf=xf)
    # Contoured beveled warm teak slats + brass carriage bolts
    for i, (yy, zz, ang) in enumerate([(-0.22, 0.455, 0.08), (-0.09, 0.435, 0.02), (0.04, 0.432, -0.02), (0.17, 0.445, -0.08)]):
        add_box("PS_wood_teak", (2.02, 0.11, 0.042), (0, yy, zz), (ang, 0, 0), bevel=0.012, parent_xf=xf)
    for i, (yy, zz) in enumerate([(0.23, 0.59), (0.27, 0.73), (0.31, 0.87)]):
        add_box("PS_wood_teak", (2.02, 0.040, 0.115), (0, yy, zz), (-0.22, 0, 0), bevel=0.012, parent_xf=xf)
        for s in (-0.82, 0.82):
            add_sphere("PS_metal_brass", 0.016, (s, yy - 0.022, zz), segs=6, rings=5, parent_xf=xf)


def build_market_stall(loc, rot_z, kind: str, seed: int):
    rng = random.Random(seed)
    xf = xform(loc, (0, 0, rot_z))
    w, d = 3.2, 1.85
    # Paneled timber counter base + brass corner guards + countertop overhang
    add_box("PS_wood_emerald" if kind == "flowers" else "PS_wood_walnut", (w, d, 0.94), (0, 0, 0.0),
            bevel=0.02, origin_bottom=True, parent_xf=xf)
    for sx in (-1.2, -0.4, 0.4, 1.2):
        add_box("PS_wood_crate", (0.62, 0.04, 0.68), (sx, -d * 0.5 - 0.01, 0.13), bevel=0.01, origin_bottom=True, parent_xf=xf)
    add_box("PS_stone_marble" if kind == "bakery" else "PS_wood_teak", (w + 0.18, d + 0.22, 0.07), (0, 0, 0.94),
            bevel=0.018, origin_bottom=True, parent_xf=xf)
    add_box("PS_metal_brass", (w + 0.20, 0.04, 0.035), (0, -d * 0.5 - 0.10, 0.95), bevel=0.006, origin_bottom=True, parent_xf=xf)
    # Turned corner posts + wrought-iron bracket scrolls + hanging corner lantern
    for sx in (-w * 0.48, w * 0.48):
        for sy in (-d * 0.46, d * 0.46):
            add_cyl("PS_wood_walnut", 0.055, 0.048, 2.38, (sx, sy, 0.0), segs=10, parent_xf=xf)
            add_cyl("PS_metal_brass", 0.068, 0.068, 0.08, (sx, sy, 0.98), segs=10, parent_xf=xf)
    # Scalloped awning cloth (mustard bakery vs teal florist)
    add_scalloped_awning("PS_awning_mustard" if kind == "bakery" else "PS_awning_teal",
                         w + 0.46, d + 0.72, 2.48, 2.02, xf @ xform((0, d * 0.5 + 0.12, 0)))
    # Hanging miniature Edison bulbs under awning lip
    for bx in (-1.1, -0.36, 0.36, 1.1):
        add_cyl("PS_metal_iron", 0.006, 0.006, 0.16, (bx, -d * 0.5 - 0.12, 1.98), segs=5, parent_xf=xf)
        add_sphere("PS_emissive_warm", 0.052, (bx, -d * 0.5 - 0.12, 1.95), segs=8, rings=6, parent_xf=xf)

    # Richly detailed artisan merchandise!
    if kind == "bakery":
        for bx in (-1.02, -0.34, 0.34, 1.02):
            add_box("PS_wicker", (0.56, 0.48, 0.14), (bx, -0.22, 1.01), (0.14, 0, 0), bevel=0.02, origin_bottom=True, parent_xf=xf)
            for k in range(5):
                px = bx + (k - 2) * 0.095
                add_sphere("PS_bread", 0.068, (px, -0.22 + rng.uniform(-0.08, 0.08), 1.18),
                           scale=(1.0, 2.1, 0.68), rot=(0.14, 0, rng.uniform(-0.22, 0.22)), segs=9, rings=6, parent_xf=xf)
        # Glass cloche / chalk price board
        add_box("PS_wood_walnut", (0.48, 0.04, 0.34), (-1.28, -0.58, 1.01), (0.18, 0, 0.25), bevel=0.01, origin_bottom=True, parent_xf=xf)
    else:
        # Florist & Citrus market: buckets overflowing with flowers + fruit crates!
        for bx in (-1.06, -0.52, 0.02):
            add_cyl("PS_metal_bronze", 0.14, 0.18, 0.30, (bx, -0.28, 1.01), segs=12, parent_xf=xf)
            add_foliage_spray(bx, -0.28, 1.26, 0.22, 0.22, 0.22, seed=seed + int(bx * 10), blooms=True, parent_xf=xf)
        for cx, fruit_key in [(0.62, "PS_orange"), (1.14, "PS_lemon")]:
            add_box("PS_wood_crate", (0.46, 0.50, 0.18), (cx, -0.24, 1.01), (0.16, 0, 0), bevel=0.015, origin_bottom=True, parent_xf=xf)
            for fx in (-0.13, 0.0, 0.13):
                for fy in (-0.12, 0.04):
                    add_sphere(fruit_key, 0.062, (cx + fx, -0.24 + fy, 1.22), segs=8, rings=6, parent_xf=xf)
        # Front ground bucket of cut roses
        for fx in (-1.3, 1.3):
            add_cyl("PS_pot_terracotta", 0.14, 0.19, 0.36, (fx, -d * 0.5 - 0.28, 0.0), segs=12, parent_xf=xf)
            add_foliage_spray(fx, -d * 0.5 - 0.28, 0.34, 0.24, 0.24, 0.24, seed=seed + int(fx * 20), blooms=True, parent_xf=xf)


def build_info_kiosk(loc=(11.5, -6.5, 0.0)):
    xf = xform(loc)
    # Molded octagonal limestone plinth + paneled emerald kiosk body
    add_cyl("PS_stone_limestone", 1.86, 1.82, 0.22, (0, 0, 0.0), segs=8, smooth=False, parent_xf=xf)
    add_cyl("PS_wood_emerald", 1.48, 1.48, 1.08, (0, 0, 0.22), segs=8, smooth=False, parent_xf=xf)
    add_cyl("PS_stone_marble", 1.62, 1.62, 0.10, (0, 0, 1.30), segs=8, smooth=False, parent_xf=xf)
    for i in range(8):
        a = i * math.pi / 4 + math.pi / 8
        px, py = math.cos(a) * 1.42, math.sin(a) * 1.42
        add_cyl("PS_wood_walnut", 0.075, 0.068, 1.80, (px, py, 1.40), segs=10, parent_xf=xf)
        add_cyl("PS_metal_brass", 0.088, 0.088, 0.07, (px, py, 3.10), segs=10, parent_xf=xf)
    # Scalloped pitched octagonal terracotta pavilion roof + copper collar + brass spire!
    add_cyl("PS_roof_terracotta", 2.28, 0.26, 1.24, (0, 0, 3.18), segs=8, smooth=False, parent_xf=xf)
    add_cyl("PS_metal_brass", 2.34, 2.30, 0.07, (0, 0, 3.14), segs=8, smooth=False, parent_xf=xf)
    add_cyl("PS_metal_brass", 0.16, 0.04, 0.72, (0, 0, 4.38), segs=12, parent_xf=xf)
    add_sphere("PS_metal_brass", 0.14, (0, 0, 4.54), segs=12, rings=8, parent_xf=xf)
    # Framed map board panels inside front faces
    for a in (0.0, math.pi * 0.5, -math.pi * 0.5):
        pxf = xf @ xform((math.sin(a) * 1.34, -math.cos(a) * 1.34, 1.98), (0, 0, a))
        add_box("PS_wood_walnut", (1.12, 0.08, 0.92), bevel=0.015, parent_xf=pxf)
        add_box("PS_paper_cream", (0.98, 0.04, 0.78), (0, -0.04, 0), parent_xf=pxf)
    # Warm interior lantern globe
    add_sphere("PS_emissive_bulb", 0.18, (0, 0, 2.75), segs=12, rings=8, parent_xf=xf)


def build_noticeboard(loc=(-1.8, -8.8, 0.0), rot_z=0.25):
    xf = xform(loc, (0, 0, rot_z))
    # Fluted walnut posts w/ stone base shoes + brass collar caps
    for sx in (-0.98, 0.98):
        add_box("PS_stone_limestone", (0.24, 0.24, 0.16), (sx, 0, 0.0), bevel=0.02, origin_bottom=True, parent_xf=xf)
        add_box("PS_wood_walnut", (0.13, 0.13, 2.08), (sx, 0, 0.14), bevel=0.016, origin_bottom=True, parent_xf=xf)
        add_box("PS_metal_brass", (0.16, 0.16, 0.05), (sx, 0, 0.20), bevel=0.008, origin_bottom=True, parent_xf=xf)
    # Deep carved emerald frame + proud cork board backing (visible both front & back!)
    add_box("PS_wood_emerald", (2.06, 0.12, 1.14), (0, 0, 1.02), bevel=0.02, origin_bottom=True, parent_xf=xf)
    add_box("PS_cork", (1.84, 0.148, 0.92), (0, 0, 1.13), origin_bottom=True, parent_xf=xf)
    # Pinned flyers, postcards & city notices with tiny brass pushpins (both sides!)
    papers = [
        (-0.56, 1.62, 0.42, 0.34, 0.05, "PS_paper_cream"),
        (-0.02, 1.64, 0.46, 0.36, -0.04, "PS_paper_blush"),
        (0.56, 1.60, 0.40, 0.32, 0.07, "PS_paper_sage"),
        (-0.46, 1.29, 0.38, 0.24, -0.06, "PS_paper_sky"),
        (0.08, 1.28, 0.36, 0.22, 0.03, "PS_paper_cream"),
        (0.54, 1.28, 0.38, 0.25, -0.05, "PS_paper_blush"),
    ]
    for side in (-1, 1):
        for px, pz, pw, ph, rot, pkey in papers:
            add_box(pkey, (pw, 0.014, ph), (px, side * 0.084, pz), (0, rot, 0), bevel=0.002, parent_xf=xf)
            add_sphere("PS_metal_brass", 0.018, (px, side * 0.098, pz + ph * 0.36), segs=6, rings=5, parent_xf=xf)
    # Miniature pitched terracotta shingled gable roof + brass ridge crest!
    for side in (-1, 1):
        add_box("PS_roof_terracotta", (2.36, 0.46, 0.075), (0, side * 0.19, 2.26), (side * 0.44, 0, 0), bevel=0.015, parent_xf=xf)
    add_cyl("PS_metal_brass", 0.036, 0.036, 2.40, (0, 0, 2.38), rot=(0, math.pi * 0.5, 0), origin_bottom=False, segs=10, parent_xf=xf)
    # Tiny glowing brass header lamp on front face
    add_cyl("PS_metal_brass", 0.035, 0.035, 0.46, (0, -0.18, 2.08), rot=(0, math.pi * 0.5, 0), origin_bottom=False, segs=8, parent_xf=xf)
    add_sphere("PS_emissive_warm", 0.04, (0, -0.18, 2.04), segs=8, rings=6, parent_xf=xf)


def build_welcome_arch(loc=(0.0, -13.5, 0.0), width=8.6, height=6.2):
    xf = xform(loc)
    hw = width * 0.5
    # Twin carved stone piers + iron lattice columns + arched crown + floral garlands & hanging lanterns!
    for s in (-1, 1):
        px = s * hw
        add_box("PS_stone_limestone", (0.76, 0.76, 1.38), (px, 0, 0.0), bevel=0.04, origin_bottom=True, parent_xf=xf)
        add_box("PS_stone_marble", (0.88, 0.88, 0.16), (px, 0, 1.36), bevel=0.025, origin_bottom=True, parent_xf=xf)
        add_cyl("PS_metal_iron", 0.11, 0.095, height - 1.5, (px, 0, 1.50), segs=10, parent_xf=xf)
        add_cyl("PS_metal_brass", 0.14, 0.14, 0.08, (px, 0, 1.54), segs=10, parent_xf=xf)
        add_cyl("PS_metal_brass", 0.14, 0.14, 0.08, (px, 0, height - 0.55), segs=10, parent_xf=xf)
        # Hanging wrought-iron lantern inside pier arch
        add_sphere("PS_emissive_bulb", 0.14, (px - s * 0.48, 0, height - 1.05), scale=(1, 1, 1.25), segs=10, rings=8, parent_xf=xf)
        add_cyl("PS_metal_iron", 0.22, 0.06, 0.14, (px - s * 0.48, 0, height - 0.88), segs=6, parent_xf=xf)
    # Double parabolic wrought-iron truss arch spanning full plaza entrance
    segs = 28
    pts_lo, pts_hi = [], []
    for i in range(segs + 1):
        t = i / segs
        a = math.pi * (1.0 - t)
        pts_lo.append((math.cos(a) * hw, 0, height - 1.45 + math.sin(a) * 1.95))
        pts_hi.append((math.cos(a) * (hw + 0.06), 0, height - 0.95 + math.sin(a) * 2.25))
    add_tube_path("PS_metal_iron", pts_lo, [0.075] * len(pts_lo), segs=8, parent_xf=xf)
    add_tube_path("PS_metal_iron", pts_hi, [0.065] * len(pts_hi), segs=8, parent_xf=xf)
    for i in range(1, segs, 2):
        add_tube_path("PS_metal_brass", [pts_lo[i], pts_hi[i]], [0.025, 0.025], segs=5, parent_xf=xf)
        if i % 4 == 1:
            p = pts_lo[i]
            add_foliage_spray(p[0], 0, p[2] - 0.08, 0.42, 0.28, 0.34, seed=900 + i, blooms=True, parent_xf=xf)
    # Central ornate brass finial crest
    add_sphere("PS_metal_brass", 0.22, (0, 0, height + 1.56), scale=(1, 0.4, 1.3), segs=12, rings=8, parent_xf=xf)


def build_hedge(loc, rot_z, length, seed):
    xf = xform(loc, (0, 0, rot_z))
    # Molded limestone raised curb bed + dark soil
    add_box("PS_stone_limestone", (length + 0.36, 1.18, 0.32), (0, 0, 0.0), bevel=0.03, origin_bottom=True, parent_xf=xf)
    add_box("PS_soil", (length + 0.12, 0.92, 0.33), (0, 0, 0.0), origin_bottom=True, parent_xf=xf)
    # Lush overlapping sculpted leafy sprigs (no boxy brick hedges!)
    steps = max(5, int(length * 2.2))
    for i in range(steps):
        px = -length * 0.46 + i * (length * 0.92 / max(1, steps - 1))
        add_foliage_spray(px, 0, 0.28, 0.48, 0.42, 0.62, seed=seed + i * 7, blooms=(i % 2 == 0), parent_xf=xf)


def build_cafe_bicycle(loc=(7.8, 0.7, 0.0), rot_z=-0.55):
    xf = xform(loc, (0, 0, rot_z))
    # Wheels (thin tires + brass rims + hub + spokes)
    for wx in (-0.52, 0.52):
        pts = [(wx + math.cos(a) * 0.32, 0, 0.32 + math.sin(a) * 0.32) for a in [k * 2 * math.pi / 20 for k in range(21)]]
        add_tube_path("PS_metal_iron", pts, [0.026] * len(pts), segs=6, parent_xf=xf)
        add_cyl("PS_metal_brass", 0.04, 0.04, 0.08, (wx, 0, 0.32), rot=(math.pi * 0.5, 0, 0), origin_bottom=False, segs=8, parent_xf=xf)
        for sp in range(6):
            sa = sp * math.pi / 3
            add_tube_path("PS_metal_brass", [(wx - math.cos(sa) * 0.30, 0, 0.32 - math.sin(sa) * 0.30),
                                             (wx + math.cos(sa) * 0.30, 0, 0.32 + math.sin(sa) * 0.30)], [0.006, 0.006], segs=4, parent_xf=xf)
    # Vintage coastal-teal step-through frame
    frame = [
        ((-0.52, 0, 0.32), (-0.10, 0, 0.34)),
        ((-0.52, 0, 0.32), (-0.18, 0, 0.74)),
        ((-0.10, 0, 0.34), (-0.18, 0, 0.80)),
        ((-0.10, 0, 0.34), (0.38, 0, 0.76)),
        ((0.52, 0, 0.32), (0.36, 0, 0.90)),
    ]
    for a, b in frame:
        add_tube_path("PS_bike_teal", [a, b], [0.022, 0.022], segs=6, parent_xf=xf)
    # Handlebars + leather saddle + wicker front basket brimming with flowers!
    add_tube_path("PS_metal_brass", [(0.36, -0.22, 0.94), (0.36, 0.0, 0.96), (0.36, 0.22, 0.94)], [0.016, 0.018, 0.016], segs=6, parent_xf=xf)
    add_sphere("PS_leather", 0.12, (-0.19, 0, 0.86), scale=(1.2, 0.7, 0.42), segs=10, rings=6, parent_xf=xf)
    add_box("PS_wicker", (0.28, 0.36, 0.24), (0.50, 0, 0.74), bevel=0.03, origin_bottom=True, parent_xf=xf)
    add_foliage_spray(0.50, 0, 0.94, 0.20, 0.22, 0.16, seed=313, blooms=True, parent_xf=xf)


def build_urn_planter(loc, seed=1):
    xf = xform(loc)
    add_lathe("PS_stone_limestone", [
        (0.0, 0.0), (0.34, 0.0), (0.34, 0.08), (0.20, 0.16), (0.18, 0.28),
        (0.36, 0.46), (0.40, 0.68), (0.44, 0.74), (0.34, 0.74), (0.32, 0.56), (0.0, 0.56)
    ], segs=18, parent_xf=xf)
    add_cyl("PS_soil", 0.33, 0.33, 0.04, (0, 0, 0.68), segs=14, parent_xf=xf)
    add_foliage_spray(0, 0, 0.68, 0.42, 0.42, 0.42, seed=seed, blooms=True, parent_xf=xf)


def flush_buckets(col):
    total_tris = 0
    for key, bm in BUCKETS.items():
        if len(bm.faces) == 0:
            bm.free()
            continue
        mesh = bpy.data.meshes.new(key)
        bm.to_mesh(mesh)
        bm.free()
        total_tris += sum(max(0, len(p.vertices) - 2) for p in mesh.polygons)
        obj = bpy.data.objects.new(key, mesh)
        obj.data.materials.append(MATS[key])
        col.objects.link(obj)
    return total_tris


def main():
    clear_scene()
    col = get_col("PlazaSurroundings_Hero")
    init_materials()

    # Exact canonical d01_central coordinates!
    build_fountain((-5.8, 1.0, 0.0))
    for i, lp in enumerate([(-3.2, 3.6, 0.0), (8.2, 2.2, 0.0), (-3.8, -6.8, 0.0),
                            (4.6, -6.8, 0.0), (-11.0, 4.5, 0.0), (14.5, -1.5, 0.0)]):
        build_streetlamp(lp, has_basket=(i < 4))
    build_string_lights((-3.2, 3.6, 4.15), (-3.8, -6.8, 4.15), bulbs=11, sag=0.72)
    build_string_lights((8.2, 2.2, 4.15), (4.6, -6.8, 4.15), bulbs=10, sag=0.68)
    build_string_lights((-3.8, -6.8, 4.15), (4.6, -6.8, 4.15), bulbs=10, sag=0.55)
    build_bench((7.6, -2.9, 0.0), -0.22)
    build_bench((-8.8, -2.5, 0.0), 0.45)
    build_bench((-5.8, 5.2, 0.0), 0.0)
    build_market_stall((-11.5, -5.2, 0.0), 0.45, "bakery", seed=41)
    build_market_stall((12.2, 1.8, 0.0), -0.65, "flowers", seed=77)
    build_info_kiosk((11.5, -6.5, 0.0))
    build_noticeboard((-1.8, -8.8, 0.0), 0.25)
    build_welcome_arch((0.0, -13.5, 0.0), width=8.6, height=6.2)
    build_hedge((-14.5, 1.5, 0.0), math.pi * 0.5, 6.0, seed=101)
    build_hedge((15.5, 4.5, 0.0), math.pi * 0.5, 5.0, seed=202)
    # Extra cozy café storytelling props (clear of all walkways & doors!)
    build_cafe_bicycle((7.9, 0.5, 0.0), rot_z=-0.52)
    for i, up in enumerate([(-4.5, -13.5, 0.0), (4.5, -13.5, 0.0), (-2.6, 2.6, 0.0), (7.6, 3.8, 0.0)]):
        build_urn_planter(up, seed=500 + i * 17)

    tris = flush_buckets(col)
    blend_path = os.path.join(REPO, "assets", "blender", "districts", "plaza_surroundings_hero.blend")
    glb_path = os.path.join(REPO, "web", "public", "models", "districts", "plaza_surroundings_hero.glb")
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path, export_format="GLB",
        export_yup=True, export_apply=False, export_texcoords=True, export_normals=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED plaza_surroundings_hero.glb ({os.path.getsize(glb_path)}B) | tris={tris} | meshes={len(col.objects)}")


if __name__ == "__main__":
    main()
