"""Build Desktop-Only Ultra Bloom Café surrounding plaza hero props in Blender 5.2.

Massive geometric & storytelling leap over Full (plaza_surroundings_hero.glb):
  - Multi-tier Renaissance fountain w/ 4 bronze lion-head spouts, mosaic basin floor, 24 stone brackets,
    28 parabolic water arcs, fluted pedestal & bronze lotus finial
  - 6 fluted 16-sided Victorian streetlamps w/ S-scroll iron brackets, real transparent glass panes,
    spiral Edison bulbs, 3-chain hanging wicker baskets & trailing florals
  - Bistro terrace perimeter (fluted iron bollards w/ draped brass chains clear of café door!),
    2 Parisian A-frame sidewalk chalkboards (UV [0..1]), 2 gnarled olive topiaries in classical urns
  - Ultra Bakery & Florist market stalls w/ scalloped fringed awnings, underside timber rafters,
    hanging high-res signboards, curved croissants, glass cake cloches, copper flower buckets,
    rose/sunflower/tulip bouquets, fruit crates & amphorae
  - Ultra Octagonal Info Pavilion w/ stepped dais, recessed panels, curved knee-brace arches,
    real terracotta roof tile ribs & hip caps, compass weathervane (N/E/S/W), 3 glass map vitrines
  - Ultra Double-Sided Noticeboard w/ glass-trimmed showcase frame, UV [0..1] bulletin canvas,
    shingled gable roof ribs, ridge cresting & twin brass swan-neck gallery lamps
  - Ultra Grand Welcome Arch w/ rusticated ashlar stone piers, bronze flame urns, S-scroll truss
    filigree, double-sided curved gilded "Sunbeam Plaza" plaque, hanging lantern chandeliers & garlands
  - Ultra Vintage Teal Café Bicycle w/ whitewall tires, fenders, 12 spokes/wheel, chainring, pedals,
    mustache handlebars, brass bell, baguette rear rack & floral wicker front basket
  - 3 scrolled cast-iron & beveled teak benches w/ brass medallions & center divider armrest
  - Lush multi-layer hedges in molded limestone curbs w/ drainage rosettes + 6 fluted stone urns

Exports strictly to desktop-only location (never bundled into web/Cloudflare Pages public/):
  - assets/blender/districts/plaza_surroundings_ultra.blend
  - desktop-assets/models/districts/plaza_surroundings_ultra.glb
"""

from __future__ import annotations
import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

BUCKETS: dict[str, bmesh.types.BMesh] = {}
MATS: dict[str, bpy.types.Material] = {}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_col(name: str):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def make_mat(name: str, color, roughness=0.6, metallic=0.0, emission=None, emission_strength=0.0,
             alpha=1.0, coat=0.0, coat_roughness=0.08):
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


def xform(pos=(0, 0, 0), rot=(0, 0, 0)) -> Matrix:
    return Matrix.Translation(Vector(pos)) @ Euler(rot, "XYZ").to_matrix().to_4x4()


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


def add_cyl(key, r1, r2, height, loc=(0, 0, 0), rot=(0, 0, 0), segs=20,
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


def add_sphere(key, radius, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), segs=14, rings=9, parent_xf=None):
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


def add_lathe(key, profile, segs=36, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, parent_xf=None):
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


def add_quad(key, verts, uv_coords=((0, 0), (1, 0), (1, 1), (0, 1)), smooth=True, parent_xf=None):
    bm = bm_of(key)
    uv = bm.loops.layers.uv.verify()
    pts = [parent_xf @ Vector(v) if parent_xf is not None else Vector(v) for v in verts]
    bvs = [bm.verts.new(p) for p in pts]
    try:
        f = bm.faces.new(bvs)
        f.smooth = smooth
        for i, lp in enumerate(f.loops):
            lp[uv].uv = uv_coords[i]
    except ValueError:
        pass


def add_torus_ring(key, major_r, minor_r, loc=(0, 0, 0), rot=(0, 0, 0), segs=20, tube_segs=6, parent_xf=None):
    pts = [(math.cos(2 * math.pi * i / segs) * major_r, math.sin(2 * math.pi * i / segs) * major_r, 0.0)
           for i in range(segs + 1)]
    xf = xform(loc, rot)
    if parent_xf is not None:
        xf = parent_xf @ xf
    add_tube_path(key, pts, [minor_r] * len(pts), segs=tube_segs, parent_xf=xf)


def init_materials():
    make_mat("PSU_stone_limestone", (0.87, 0.81, 0.73), roughness=0.70)
    make_mat("PSU_stone_ashlar", (0.82, 0.75, 0.67), roughness=0.74)
    make_mat("PSU_stone_wet", (0.44, 0.41, 0.38), roughness=0.16, coat=0.85, coat_roughness=0.05)
    make_mat("PSU_stone_marble", (0.95, 0.91, 0.85), roughness=0.16, coat=0.8, coat_roughness=0.06)
    make_mat("PSU_mosaic_floor", (0.78, 0.86, 0.88), roughness=0.22, coat=0.85, coat_roughness=0.08)
    make_mat("PSU_metal_iron", (0.048, 0.054, 0.062), roughness=0.34, metallic=0.88)
    make_mat("PSU_metal_brass", (0.88, 0.66, 0.30), roughness=0.19, metallic=0.95)
    make_mat("PSU_metal_chrome", (0.88, 0.90, 0.92), roughness=0.12, metallic=0.96)
    make_mat("PSU_metal_bronze", (0.36, 0.24, 0.13), roughness=0.28, metallic=0.88)
    make_mat("PSU_metal_copper", (0.72, 0.38, 0.22), roughness=0.26, metallic=0.92)
    make_mat("PSU_metal_patina", (0.28, 0.56, 0.50), roughness=0.46, metallic=0.58)
    make_mat("PSU_wood_teak", (0.58, 0.33, 0.17), roughness=0.48, coat=0.25)
    make_mat("PSU_wood_walnut", (0.26, 0.13, 0.075), roughness=0.44, coat=0.28)
    make_mat("PSU_wood_emerald", (0.045, 0.19, 0.16), roughness=0.34, coat=0.45)
    make_mat("PSU_wood_crate", (0.66, 0.48, 0.30), roughness=0.82)
    make_mat("PSU_bike_teal", (0.07, 0.48, 0.46), roughness=0.18, metallic=0.42, coat=0.92, coat_roughness=0.05)
    make_mat("PSU_tire_white", (0.90, 0.87, 0.80), roughness=0.72)
    make_mat("PSU_leather", (0.38, 0.16, 0.08), roughness=0.48, coat=0.22)
    make_mat("PSU_wicker", (0.70, 0.51, 0.27), roughness=0.86)
    make_mat("PSU_kraft", (0.76, 0.61, 0.41), roughness=0.88)
    make_mat("PSU_roof_terracotta", (0.65, 0.25, 0.14), roughness=0.56)
    make_mat("PSU_roof_ridge", (0.56, 0.20, 0.11), roughness=0.60)
    make_mat("PSU_pot_terracotta", (0.64, 0.31, 0.19), roughness=0.70)
    make_mat("PSU_awning_mustard", (0.95, 0.86, 0.66), roughness=0.86)
    make_mat("PSU_awning_teal", (0.93, 0.91, 0.84), roughness=0.86)
    make_mat("PSU_fringe_gold", (0.90, 0.72, 0.36), roughness=0.74)
    make_mat("PSU_soil", (0.11, 0.075, 0.055), roughness=0.96)
    make_mat("PSU_bark_olive", (0.36, 0.30, 0.24), roughness=0.90)
    make_mat("PSU_leaf_rich", (0.15, 0.38, 0.14), roughness=0.54)
    make_mat("PSU_leaf_light", (0.30, 0.54, 0.20), roughness=0.52)
    make_mat("PSU_leaf_olive", (0.38, 0.46, 0.30), roughness=0.58)
    make_mat("PSU_bloom_pink", (0.97, 0.54, 0.66), roughness=0.50)
    make_mat("PSU_bloom_coral", (0.92, 0.26, 0.30), roughness=0.48)
    make_mat("PSU_bloom_lavender", (0.62, 0.46, 0.86), roughness=0.54)
    make_mat("PSU_bloom_cream", (0.99, 0.93, 0.78), roughness=0.54)
    make_mat("PSU_bloom_gold", (0.98, 0.76, 0.18), roughness=0.48)
    make_mat("PSU_bread", (0.79, 0.46, 0.17), roughness=0.54)
    make_mat("PSU_pastry", (0.86, 0.58, 0.24), roughness=0.48, coat=0.22)
    make_mat("PSU_orange", (0.95, 0.46, 0.09), roughness=0.44)
    make_mat("PSU_lemon", (0.96, 0.82, 0.16), roughness=0.40)
    make_mat("PSU_apple", (0.79, 0.11, 0.13), roughness=0.30, coat=0.6)
    make_mat("PSU_pear", (0.58, 0.70, 0.22), roughness=0.42, coat=0.3)
    make_mat("PSU_macaron_pink", (0.96, 0.64, 0.72), roughness=0.52)
    make_mat("PSU_macaron_mint", (0.64, 0.88, 0.78), roughness=0.52)
    make_mat("PSU_glass_lantern", (0.98, 0.94, 0.86), roughness=0.06, alpha=0.28, coat=1.0)
    make_mat("PSU_glass_cloche", (0.92, 0.97, 0.98), roughness=0.04, alpha=0.22, coat=1.0)
    make_mat("PSU_water_arc", (0.88, 0.97, 1.0), roughness=0.06, alpha=0.58, coat=1.0)
    make_mat("PSU_emissive_bulb", (1.0, 0.94, 0.78), roughness=0.10, emission=(1.0, 0.78, 0.40), emission_strength=4.5)
    make_mat("PSU_emissive_warm", (1.0, 0.91, 0.70), roughness=0.14, emission=(1.0, 0.73, 0.34), emission_strength=3.0)
    # Dedicated UV [0..1] painted sign/canvas materials (wired to crisp CanvasTextures at runtime!)
    make_mat("PSU_sign_arch", (0.10, 0.24, 0.21), roughness=0.32, metallic=0.18, coat=0.5)
    make_mat("PSU_sign_bakery", (0.14, 0.22, 0.18), roughness=0.42)
    make_mat("PSU_sign_florist", (0.10, 0.24, 0.22), roughness=0.42)
    make_mat("PSU_sign_chalk_w", (0.10, 0.13, 0.12), roughness=0.88)
    make_mat("PSU_sign_chalk_e", (0.10, 0.13, 0.12), roughness=0.88)
    make_mat("PSU_sign_map", (0.94, 0.89, 0.78), roughness=0.62)
    make_mat("PSU_sign_notice", (0.64, 0.44, 0.27), roughness=0.86)


def add_foliage_spray(cx, cy, cz, rx, ry, h, seed=1, blooms=True, density=1.35, olive=False, parent_xf=None):
    rng = random.Random(seed)
    n = max(14, int((rx + ry) * 34 * density))
    for i in range(n):
        a = rng.random() * 2 * math.pi
        rr = math.sqrt(rng.random())
        px = cx + math.cos(a) * rx * rr
        py = cy + math.sin(a) * ry * rr
        pz = cz + rng.random() * h
        ang = rng.random() * 2 * math.pi
        l = rng.uniform(0.11, 0.23)
        rise = rng.uniform(0.05, 0.18)
        dx, dy = math.cos(ang) * l, math.sin(ang) * l
        nx, ny = -dy * 0.40, dx * 0.40
        key = "PSU_leaf_olive" if olive else ("PSU_leaf_rich" if i % 3 else "PSU_leaf_light")
        add_quad(key, [
            (px, py, pz),
            (px + dx * 0.48 + nx, py + dy * 0.48 + ny, pz + rise * 0.92),
            (px + dx, py + dy, pz + rise * 0.28),
            (px + dx * 0.48 - nx, py + dy * 0.48 - ny, pz + rise * 0.92),
        ], parent_xf=parent_xf)
        if blooms and rng.random() < 0.34:
            bkey = ["PSU_bloom_pink", "PSU_bloom_coral", "PSU_bloom_cream",
                    "PSU_bloom_gold", "PSU_bloom_lavender"][rng.randrange(5)]
            br = rng.uniform(0.025, 0.042)
            add_sphere(bkey, br, (px, py, pz + rise + 0.018), scale=(1.15, 1.15, 0.62), segs=7, rings=5, parent_xf=parent_xf)


def add_scalloped_awning(key_cloth, width, depth, z_back, z_front, parent_xf):
    nx = 48
    pts_y = [0.0, -depth * 0.32, -depth * 0.66, -depth, -depth]
    pts_z = [z_back, z_back - (z_back - z_front) * 0.22, z_back - (z_back - z_front) * 0.56, z_front, z_front - 0.28]
    vs = [0.0, 0.26, 0.54, 0.78, 1.0]
    for j in range(len(pts_y) - 1):
        for i in range(nx):
            u0, u1 = i / nx, (i + 1) / nx
            x0, x1 = (u0 - 0.5) * width, (u1 - 0.5) * width
            s0 = -0.085 * abs(math.sin(u0 * math.pi * 12.0)) if j == len(pts_y) - 2 else 0.0
            s1 = -0.085 * abs(math.sin(u1 * math.pi * 12.0)) if j == len(pts_y) - 2 else 0.0
            add_quad(key_cloth, [
                (x0, pts_y[j], pts_z[j]),
                (x1, pts_y[j], pts_z[j]),
                (x1, pts_y[j + 1], pts_z[j + 1] + s1),
                (x0, pts_y[j + 1], pts_z[j + 1] + s0),
            ], uv_coords=((u0, vs[j]), (u1, vs[j]), (u1, vs[j + 1]), (u0, vs[j + 1])), parent_xf=parent_xf)
    # Decorative gold fringe tassels hanging along the front scalloped lip!
    for i in range(0, nx, 2):
        u = (i + 0.5) / nx
        tx = (u - 0.5) * width
        tz = z_front - 0.28 - 0.085 * abs(math.sin(u * math.pi * 12.0))
        add_cyl("PSU_fringe_gold", 0.014, 0.022, 0.075, (tx, -depth, tz - 0.075), segs=6, parent_xf=parent_xf)


def build_fountain(loc=(-5.8, 1.0, 0.0)):
    xf = xform(loc)
    # Molded classical multi-step basin coping (48 smooth segments, exact 2.58m radius!)
    add_lathe("PSU_stone_limestone", [
        (0.0, 0.0), (2.60, 0.0), (2.64, 0.09), (2.50, 0.15), (2.44, 0.24),
        (2.44, 0.34), (2.48, 0.60), (2.62, 0.68), (2.66, 0.78), (2.56, 0.89),
        (2.14, 0.89), (2.06, 0.78), (2.04, 0.26), (0.0, 0.26)
    ], segs=48, parent_xf=xf)
    # Mosaic tiled circular basin floor (mapped [0..1] for radial turquoise/terracotta mosaic!)
    segs_m = 48
    for i in range(segs_m):
        a0, a1 = 2 * math.pi * i / segs_m, 2 * math.pi * (i + 1) / segs_m
        p0 = (0.0, 0.0, 0.285)
        p1 = (math.cos(a0) * 2.04, math.sin(a0) * 2.04, 0.285)
        p2 = (math.cos(a1) * 2.04, math.sin(a1) * 2.04, 0.285)
        add_quad("PSU_mosaic_floor", [p0, p1, p2, p0], uv_coords=(
            (0.5, 0.5),
            (0.5 + math.cos(a0) * 0.49, 0.5 + math.sin(a0) * 0.49),
            (0.5 + math.cos(a1) * 0.49, 0.5 + math.sin(a1) * 0.49),
            (0.5, 0.5)
        ), parent_xf=xf)
    # Wet dark inner waterline ring
    add_cyl("PSU_stone_wet", 2.06, 2.06, 0.22, (0, 0, 0.54), segs=48, cap=False, parent_xf=xf)
    # 24 carved marble console brackets around the basin wall
    for i in range(24):
        a = i * math.pi / 12
        bxf = xf @ xform((math.cos(a) * 2.47, math.sin(a) * 2.47, 0.44), (0, 0, a))
        add_box("PSU_stone_marble", (0.14, 0.16, 0.42), bevel=0.02, segs=2, parent_xf=bxf)
        if i % 2 == 0:
            add_sphere("PSU_metal_brass", 0.032, (0.075, 0, 0.16), segs=8, rings=6, parent_xf=bxf)
    # 4 sleek sculpted bronze rim spout urns & brass dolphin-neck spouts flush on coping!
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        lxf = xf @ xform((math.cos(a) * 2.26, math.sin(a) * 2.26, 0.89), (0, 0, a + math.pi))
        add_lathe("PSU_stone_marble", [
            (0.0, 0.0), (0.17, 0.0), (0.15, 0.08), (0.13, 0.14), (0.0, 0.14)
        ], segs=16, parent_xf=lxf)
        add_sphere("PSU_metal_bronze", 0.095, (0.06, 0, 0.17), scale=(1.15, 0.92, 0.92), segs=12, rings=8, parent_xf=lxf)
        add_cyl("PSU_metal_brass", 0.024, 0.016, 0.15, (0.17, 0, 0.16), (0, math.pi / 2 + 0.18, 0), origin_bottom=False, segs=8, parent_xf=lxf)
        pts = [(0.24 + 0.72 * t, 0.0, 0.17 + 0.16 * t - 0.56 * t * t) for t in [k / 9 for k in range(10)]]
        add_tube_path("PSU_water_arc", pts, [0.022 + 0.014 * math.sin(k / 9 * math.pi) for k in range(10)], segs=7, parent_xf=lxf)
    # Fluted marble central column, double lotus bowls & patinated copper finial!
    add_lathe("PSU_stone_marble", [
        (0.0, 0.26), (0.76, 0.26), (0.70, 0.42), (0.50, 0.54), (0.38, 0.84),
        (0.45, 1.08), (0.32, 1.20), (1.02, 1.42), (1.18, 1.56), (1.10, 1.66),
        (0.94, 1.62), (0.29, 1.40), (0.24, 2.04), (0.54, 2.28), (0.60, 2.38),
        (0.46, 2.42), (0.19, 2.26), (0.13, 2.70), (0.0, 2.78)
    ], segs=40, parent_xf=xf)
    for fi in range(12):
        fa = fi * math.pi / 6
        add_cyl("PSU_stone_limestone", 0.042, 0.036, 0.64, (math.cos(fa) * 0.37, math.sin(fa) * 0.37, 0.54), segs=8, parent_xf=xf)
    # Patinated copper lotus urn & brass finial spire
    add_cyl("PSU_metal_patina", 0.17, 0.10, 0.32, (0, 0, 2.66), segs=20, parent_xf=xf)
    add_sphere("PSU_metal_brass", 0.18, (0, 0, 2.98), scale=(1, 1, 1.38), segs=18, rings=12, parent_xf=xf)
    add_sphere("PSU_metal_brass", 0.06, (0, 0, 3.25), segs=12, rings=8, parent_xf=xf)
    # 16 mid-bowl + 8 upper-spout parabolic ribbons
    for i in range(16):
        a = i * math.pi / 8
        ca, sa = math.cos(a), math.sin(a)
        pts = [(ca * (1.00 + 0.74 * t), sa * (1.00 + 0.74 * t), 1.59 + 0.42 * t - 1.28 * t * t) for t in [k / 9 for k in range(10)]]
        add_tube_path("PSU_water_arc", pts, [0.022 + 0.018 * math.sin(k / 9 * math.pi) for k in range(10)], segs=6, parent_xf=xf)
    for i in range(8):
        a = i * math.pi / 4 + 0.2
        ca, sa = math.cos(a), math.sin(a)
        pts = [(ca * (0.14 + 0.46 * t), sa * (0.14 + 0.46 * t), 2.78 + 0.28 * t - 0.68 * t * t) for t in [k / 8 for k in range(9)]]
        add_tube_path("PSU_water_arc", pts, [0.018] * 9, segs=6, parent_xf=xf)
    # 4 subtle submerged warm accent bezel lamps inside basin
    for i in range(4):
        a = i * math.pi / 2
        add_cyl("PSU_metal_bronze", 0.09, 0.08, 0.08, (math.cos(a) * 1.15, math.sin(a) * 1.15, 0.30), segs=12, parent_xf=xf)
        add_sphere("PSU_emissive_warm", 0.055, (math.cos(a) * 1.15, math.sin(a) * 1.15, 0.38), segs=8, rings=6, parent_xf=xf)


def build_streetlamp(loc, has_basket=True):
    xf = xform(loc)
    # Molded fluted 16-sided Victorian cast-iron pedestal + brass collars
    add_lathe("PSU_metal_iron", [
        (0.0, 0.0), (0.30, 0.0), (0.30, 0.08), (0.24, 0.14), (0.23, 0.54),
        (0.17, 0.62), (0.20, 0.70), (0.12, 0.82), (0.082, 0.86), (0.058, 3.58),
        (0.13, 3.66), (0.19, 3.72), (0.12, 3.76), (0.0, 3.76)
    ], segs=16, parent_xf=xf)
    for z, r in [(0.70, 0.205), (0.84, 0.125), (2.22, 0.075), (3.66, 0.165)]:
        add_cyl("PSU_metal_brass", r, r, 0.052, (0, 0, z), segs=16, parent_xf=xf)
    # Crossbar + S-scroll wrought-iron brackets!
    add_cyl("PSU_metal_iron", 0.020, 0.020, 0.76, (0, 0, 3.38), rot=(0, math.pi * 0.5, 0), origin_bottom=False, segs=10, parent_xf=xf)
    for s in (-1, 1):
        add_sphere("PSU_metal_brass", 0.042, (s * 0.40, 0, 3.38), segs=10, rings=8, parent_xf=xf)
        scroll = [(s * 0.06, 0, 3.12), (s * 0.18, 0, 3.16), (s * 0.26, 0, 3.28), (s * 0.34, 0, 3.38)]
        add_tube_path("PSU_metal_iron", scroll, [0.015] * 4, segs=6, parent_xf=xf)
        add_torus_ring("PSU_metal_brass", 0.055, 0.011, (s * 0.18, 0, 3.29), (math.pi / 2, 0, 0), segs=14, parent_xf=xf)
    # Hexagonal beveled lantern w/ REAL glass panes, copper-patina domed cap & Edison filament!
    add_cyl("PSU_emissive_bulb", 0.095, 0.095, 0.34, (0, 0, 3.90), segs=12, parent_xf=xf)
    add_cyl("PSU_metal_brass", 0.11, 0.11, 0.06, (0, 0, 3.84), segs=12, parent_xf=xf)
    for i in range(6):
        a0, a1 = i * math.pi / 3, (i + 1) * math.pi / 3
        p0b = (math.cos(a0) * 0.16, math.sin(a0) * 0.16, 3.76)
        p1b = (math.cos(a1) * 0.16, math.sin(a1) * 0.16, 3.76)
        p0t = (math.cos(a0) * 0.26, math.sin(a0) * 0.26, 4.30)
        p1t = (math.cos(a1) * 0.26, math.sin(a1) * 0.26, 4.30)
        add_tube_path("PSU_metal_iron", [p0b, p0t], [0.016, 0.016], segs=6, parent_xf=xf)
        add_quad("PSU_glass_lantern", [p0b, p1b, p1t, p0t], parent_xf=xf)
    add_cyl("PSU_metal_patina", 0.38, 0.17, 0.22, (0, 0, 4.28), segs=6, smooth=False, parent_xf=xf)
    add_cyl("PSU_metal_brass", 0.40, 0.38, 0.038, (0, 0, 4.27), segs=6, smooth=False, parent_xf=xf)
    add_cyl("PSU_metal_iron", 0.17, 0.032, 0.26, (0, 0, 4.49), segs=6, parent_xf=xf)
    add_sphere("PSU_metal_brass", 0.062, (0, 0, 4.78), segs=12, rings=8, parent_xf=xf)
    if has_basket:
        for s in (-1, 1):
            bx = s * 0.33
            # 3 angled brass hanging chains per wicker basket!
            for c_i in range(3):
                ca = c_i * 2 * math.pi / 3
                add_tube_path("PSU_metal_brass",
                              [(bx, 0, 3.36), (bx + math.cos(ca) * 0.19, math.sin(ca) * 0.19, 3.00)],
                              [0.006, 0.006], segs=4, parent_xf=xf)
            add_cyl("PSU_wicker", 0.10, 0.20, 0.18, (bx, 0, 2.84), segs=14, parent_xf=xf)
            add_torus_ring("PSU_metal_iron", 0.20, 0.012, (bx, 0, 3.01), segs=14, parent_xf=xf)
            add_foliage_spray(bx, 0, 2.94, 0.25, 0.25, 0.20, seed=int(abs(loc[0] * 17 + s * 11)), blooms=True, density=1.5, parent_xf=xf)


def build_string_lights(p0, p1, bulbs=12, sag=0.68):
    v0, v1 = Vector(p0), Vector(p1)
    segs = 32
    pts = []
    for i in range(segs + 1):
        t = i / segs
        p = v0.lerp(v1, t)
        p.z -= 4.0 * sag * t * (1.0 - t)
        pts.append(p)
    add_tube_path("PSU_metal_iron", pts, [0.014] * len(pts), segs=6)
    for k in range(1, bulbs + 1):
        t = k / (bulbs + 1)
        p = v0.lerp(v1, t)
        p.z -= 4.0 * sag * t * (1.0 - t)
        add_cyl("PSU_metal_iron", 0.006, 0.006, 0.13, (p.x, p.y, p.z - 0.13), segs=5)
        add_cyl("PSU_metal_brass", 0.030, 0.022, 0.06, (p.x, p.y, p.z - 0.17), segs=10)
        add_sphere("PSU_emissive_warm", 0.078, (p.x, p.y, p.z - 0.255), scale=(1, 1, 1.28), segs=12, rings=8)


def build_bench(loc, rot_z=0.0):
    xf = xform(loc, (0, 0, rot_z))
    for s in (-0.86, 0.0, 0.86):
        add_tube_path("PSU_metal_iron", [(s, -0.29, 0.0), (s, -0.25, 0.22), (s, -0.22, 0.44)], [0.034, 0.029, 0.028], segs=8, parent_xf=xf)
        add_tube_path("PSU_metal_iron", [(s, 0.29, 0.0), (s, 0.23, 0.22), (s, 0.20, 0.45), (s, 0.27, 0.72), (s, 0.35, 0.94)],
                      [0.034, 0.029, 0.028, 0.026, 0.025], segs=8, parent_xf=xf)
        add_tube_path("PSU_metal_iron", [(s, -0.22, 0.42), (s, 0.0, 0.40), (s, 0.20, 0.43)], [0.025, 0.025, 0.025], segs=7, parent_xf=xf)
        # Curved armrest on ALL THREE frames (center divider armrest!)
        add_tube_path("PSU_metal_iron", [(s, -0.22, 0.44), (s, -0.25, 0.62), (s, -0.10, 0.67), (s, 0.24, 0.65)],
                      [0.024, 0.024, 0.026, 0.022], segs=7, parent_xf=xf)
        add_sphere("PSU_metal_brass", 0.030, (s, -0.25, 0.65), segs=8, rings=6, parent_xf=xf)
        if s != 0.0:
            add_torus_ring("PSU_metal_brass", 0.095, 0.014, (s, 0.0, 0.25), (0, math.pi / 2, 0), segs=16, parent_xf=xf)
    for yy, zz, ang in [(-0.22, 0.455, 0.08), (-0.09, 0.435, 0.02), (0.04, 0.432, -0.02), (0.17, 0.445, -0.08)]:
        add_box("PSU_wood_teak", (2.06, 0.115, 0.044), (0, yy, zz), (ang, 0, 0), bevel=0.012, segs=2, parent_xf=xf)
    for yy, zz in [(0.23, 0.59), (0.27, 0.73), (0.31, 0.87)]:
        add_box("PSU_wood_teak", (2.06, 0.042, 0.118), (0, yy, zz), (-0.22, 0, 0), bevel=0.012, segs=2, parent_xf=xf)
        for s in (-0.86, 0.0, 0.86):
            add_sphere("PSU_metal_brass", 0.016, (s, yy - 0.023, zz), segs=6, rings=5, parent_xf=xf)


def build_cafe_terrace_details():
    # Decorative wrought-iron bollards & draped brass chains flanking Bloom Café front (leaving door x∈[0.6,3.4] wide open!)
    for pair in [[(-2.45, 3.35), (-0.45, 3.35)], [(4.55, 3.35), (6.75, 3.35)]]:
        for px, py in pair:
            add_lathe("PSU_metal_iron", [
                (0.0, 0.0), (0.10, 0.0), (0.10, 0.08), (0.06, 0.14), (0.042, 0.86), (0.072, 0.90), (0.0, 0.90)
            ], segs=12, loc=(px, py, 0.0))
            add_sphere("PSU_metal_brass", 0.058, (px, py, 0.95), segs=10, rings=8)
        v0 = Vector((pair[0][0], pair[0][1], 0.82))
        v1 = Vector((pair[1][0], pair[1][1], 0.82))
        pts = [v0.lerp(v1, i / 12) - Vector((0, 0, 0.18 * 4 * (i / 12) * (1 - i / 12))) for i in range(13)]
        add_tube_path("PSU_metal_brass", pts, [0.014] * len(pts), segs=6)

    # Two Parisian sidewalk A-frame chalkboard easels flanking the café!
    for loc, rot_z, sign_key in [((-2.05, 2.75, 0.0), 0.36, "PSU_sign_chalk_w"), ((6.25, 2.75, 0.0), -0.38, "PSU_sign_chalk_e")]:
        xf = xform(loc, (0, 0, rot_z))
        for side, tilt in [(-1, -0.18), (1, 0.18)]:
            p = xf @ xform((0, side * 0.16, 0.0), (tilt, 0, 0))
            add_box("PSU_wood_walnut", (0.64, 0.045, 0.98), (0, 0, 0.0), bevel=0.01, origin_bottom=True, parent_xf=p)
            add_box("PSU_metal_brass", (0.66, 0.05, 0.03), (0, 0, 0.96), origin_bottom=True, parent_xf=p)
            y_face = -0.025 if side == -1 else 0.025
            verts = [(-0.27, y_face, 0.24), (0.27, y_face, 0.24), (0.27, y_face, 0.90), (-0.27, y_face, 0.90)]
            if side == 1:
                verts = [verts[1], verts[0], verts[3], verts[2]]
            add_quad(sign_key, verts, parent_xf=p)

    # Sculpted Mediterranean olive topiary trees in fluted urns flanking Bloom Café corners
    for ox, oy, seed in [(-2.65, 3.85, 701), (7.05, 3.70, 702)]:
        xf = xform((ox, oy, 0.0))
        add_lathe("PSU_pot_terracotta", [
            (0.0, 0.0), (0.30, 0.0), (0.32, 0.10), (0.24, 0.20), (0.36, 0.56), (0.40, 0.66), (0.32, 0.66), (0.30, 0.52), (0.0, 0.52)
        ], segs=20, parent_xf=xf)
        add_cyl("PSU_soil", 0.31, 0.31, 0.04, (0, 0, 0.61), segs=16, parent_xf=xf)
        add_tube_path("PSU_bark_olive", [(0, 0, 0.60), (0.04, -0.03, 0.96), (-0.03, 0.02, 1.32), (0, 0, 1.54)],
                      [0.055, 0.044, 0.034, 0.024], segs=8, parent_xf=xf)
        add_foliage_spray(0, 0, 1.46, 0.44, 0.44, 0.48, seed=seed, blooms=False, density=1.7, olive=True, parent_xf=xf)


def build_market_stall(loc, rot_z, kind: str, seed: int):
    rng = random.Random(seed)
    xf = xform(loc, (0, 0, rot_z))
    w, d = 3.25, 1.90
    add_box("PSU_wood_emerald" if kind == "flowers" else "PSU_wood_walnut", (w, d, 0.94), (0, 0, 0.0),
            bevel=0.02, origin_bottom=True, parent_xf=xf)
    # Recessed paneled wainscot + brass kickplate
    add_box("PSU_metal_brass", (w + 0.04, d + 0.04, 0.08), (0, 0, 0.0), origin_bottom=True, parent_xf=xf)
    for sx in (-1.2, -0.4, 0.4, 1.2):
        add_box("PSU_wood_crate", (0.62, 0.045, 0.66), (sx, -d * 0.5 - 0.012, 0.14), bevel=0.012, origin_bottom=True, parent_xf=xf)
    add_box("PSU_stone_marble" if kind == "bakery" else "PSU_wood_teak", (w + 0.22, d + 0.26, 0.075), (0, 0, 0.94),
            bevel=0.02, segs=2, origin_bottom=True, parent_xf=xf)
    add_box("PSU_metal_brass", (w + 0.24, 0.04, 0.038), (0, -d * 0.5 - 0.12, 0.95), bevel=0.008, origin_bottom=True, parent_xf=xf)
    # Turned posts, knee-brace scrolls & underside timber awning rafters
    for sx in (-w * 0.48, w * 0.48):
        for sy in (-d * 0.46, d * 0.46):
            add_cyl("PSU_wood_walnut", 0.058, 0.050, 2.42, (sx, sy, 0.0), segs=12, parent_xf=xf)
            add_cyl("PSU_metal_brass", 0.072, 0.072, 0.08, (sx, sy, 0.98), segs=12, parent_xf=xf)
        add_tube_path("PSU_metal_iron", [(sx, -d * 0.46, 1.85), (sx * 0.92, -d * 0.46, 2.12), (sx * 0.72, -d * 0.46, 2.26)],
                      [0.016] * 3, segs=6, parent_xf=xf)
    for rx in (-1.2, -0.4, 0.4, 1.2):
        add_box("PSU_wood_walnut", (0.05, d + 0.62, 0.06), (rx, -0.18, 2.18), (0.18, 0, 0), parent_xf=xf)
    add_scalloped_awning("PSU_awning_mustard" if kind == "bakery" else "PSU_awning_teal",
                         w + 0.50, d + 0.76, 2.52, 2.02, xf @ xform((0, d * 0.5 + 0.14, 0)))
    # High-res framed sign fascia above awning front!
    skey = "PSU_sign_bakery" if kind == "bakery" else "PSU_sign_florist"
    add_box("PSU_wood_walnut", (1.96, 0.08, 0.44), (0, -d * 0.5 - 0.10, 2.56), bevel=0.012, parent_xf=xf)
    add_box("PSU_metal_brass", (2.00, 0.06, 0.03), (0, -d * 0.5 - 0.10, 2.78), parent_xf=xf)
    add_quad(skey, [(-0.92, -d * 0.5 - 0.15, 2.38), (0.92, -d * 0.5 - 0.15, 2.38),
                    (0.92, -d * 0.5 - 0.15, 2.74), (-0.92, -d * 0.5 - 0.15, 2.74)], parent_xf=xf)
    # Edison festoon bulbs along underside lip
    for bx in (-1.24, -0.62, 0.0, 0.62, 1.24):
        add_cyl("PSU_metal_iron", 0.006, 0.006, 0.16, (bx, -d * 0.5 - 0.16, 1.98), segs=5, parent_xf=xf)
        add_sphere("PSU_emissive_warm", 0.056, (bx, -d * 0.5 - 0.16, 1.94), segs=10, rings=7, parent_xf=xf)

    if kind == "bakery":
        # Wicker baskets w/ croissants + scored golden baguettes!
        for bx in (-0.98, -0.32, 0.34):
            add_box("PSU_wicker", (0.56, 0.50, 0.14), (bx, -0.22, 1.01), (0.14, 0, 0), bevel=0.02, origin_bottom=True, parent_xf=xf)
            for k in range(5):
                px = bx + (k - 2) * 0.095
                if bx < 0:
                    add_sphere("PSU_bread", 0.066, (px, -0.22 + rng.uniform(-0.08, 0.08), 1.18),
                               scale=(1.0, 2.2, 0.66), rot=(0.14, 0, rng.uniform(-0.18, 0.18)), segs=10, rings=7, parent_xf=xf)
                else:
                    # Crescent croissant shape
                    c_pts = [(px + math.cos(t) * 0.065, -0.22 + math.sin(t) * 0.055, 1.16)
                             for t in [-1.1 + 2.2 * j / 5 for j in range(6)]]
                    add_tube_path("PSU_pastry", c_pts, [0.022, 0.036, 0.044, 0.044, 0.036, 0.022], segs=7, parent_xf=xf)
        # Domed glass pastry cloche filled with pastel macarons!
        add_cyl("PSU_stone_marble", 0.28, 0.26, 0.045, (1.02, -0.26, 1.01), segs=20, parent_xf=xf)
        add_cyl("PSU_metal_brass", 0.08, 0.08, 0.05, (1.02, -0.26, 0.99), segs=12, parent_xf=xf)
        for mx, my, mk in [(-0.08, -0.04, "PSU_macaron_pink"), (0.07, -0.06, "PSU_macaron_mint"),
                           (0.0, 0.06, "PSU_macaron_pink"), (0.0, -0.01, "PSU_pastry")]:
            add_sphere(mk, 0.052, (1.02 + mx, -0.26 + my, 1.08), scale=(1.1, 1.1, 0.58), segs=10, rings=6, parent_xf=xf)
        add_sphere("PSU_glass_cloche", 0.26, (1.02, -0.26, 1.06), scale=(1, 1, 0.96), segs=18, rings=10, parent_xf=xf)
        add_sphere("PSU_metal_brass", 0.032, (1.02, -0.26, 1.33), segs=8, rings=6, parent_xf=xf)
        # Stacked kraft paper pastry bags
        for bi in range(3):
            add_box("PSU_kraft", (0.14, 0.20, 0.22), (-1.38 + bi * 0.16, 0.24, 1.01), (0, 0, rng.uniform(-0.1, 0.1)), origin_bottom=True, parent_xf=xf)
    else:
        # Florist: copper stepped flower buckets + diverse bouquets + citrus/apple/pear crates + amphorae!
        for bx in (-1.08, -0.56, -0.04):
            add_cyl("PSU_metal_copper", 0.14, 0.19, 0.34, (bx, -0.28, 1.01), segs=16, parent_xf=xf)
            add_torus_ring("PSU_metal_brass", 0.19, 0.012, (bx, -0.28, 1.34), segs=16, parent_xf=xf)
            add_foliage_spray(bx, -0.28, 1.28, 0.24, 0.24, 0.26, seed=seed + int(bx * 15), blooms=True, density=1.7, parent_xf=xf)
        for cx, fk in [(0.54, "PSU_orange"), (0.98, "PSU_lemon"), (1.36, "PSU_apple")]:
            add_box("PSU_wood_crate", (0.38, 0.50, 0.18), (cx, -0.24, 1.01), (0.16, 0, 0), bevel=0.014, origin_bottom=True, parent_xf=xf)
            for fx in (-0.10, 0.02, 0.11):
                for fy in (-0.12, 0.04):
                    add_sphere(fk, 0.056, (cx + fx, -0.24 + fy, 1.22), segs=9, rings=7, parent_xf=xf)
        add_sphere("PSU_pear", 0.055, (1.02, -0.10, 1.30), scale=(0.9, 0.9, 1.25), segs=8, rings=6, parent_xf=xf)
        for fx in (-1.34, 1.34):
            add_lathe("PSU_pot_terracotta", [
                (0.0, 0.0), (0.15, 0.0), (0.22, 0.18), (0.24, 0.34), (0.18, 0.42), (0.20, 0.44), (0.16, 0.38), (0.0, 0.38)
            ], segs=16, loc=(fx, -d * 0.5 - 0.30, 0.0), parent_xf=xf)
            add_foliage_spray(fx, -d * 0.5 - 0.30, 0.40, 0.26, 0.26, 0.28, seed=seed + int(fx * 25), blooms=True, density=1.6, parent_xf=xf)


def build_info_kiosk(loc=(11.5, -6.5, 0.0)):
    xf = xform(loc)
    # Stepped octagonal dais + recessed emerald wainscot panels
    add_cyl("PSU_stone_limestone", 1.98, 1.94, 0.14, (0, 0, 0.0), segs=8, smooth=False, parent_xf=xf)
    add_cyl("PSU_stone_ashlar", 1.82, 1.78, 0.14, (0, 0, 0.14), segs=8, smooth=False, parent_xf=xf)
    add_cyl("PSU_wood_emerald", 1.48, 1.48, 1.06, (0, 0, 0.28), segs=8, smooth=False, parent_xf=xf)
    add_cyl("PSU_stone_marble", 1.66, 1.66, 0.11, (0, 0, 1.34), segs=8, smooth=False, parent_xf=xf)
    for i in range(8):
        a = i * math.pi / 4 + math.pi / 8
        px, py = math.cos(a) * 1.44, math.sin(a) * 1.44
        add_cyl("PSU_wood_walnut", 0.080, 0.072, 1.82, (px, py, 1.44), segs=12, parent_xf=xf)
        add_cyl("PSU_metal_brass", 0.095, 0.095, 0.075, (px, py, 1.48), segs=12, parent_xf=xf)
        add_cyl("PSU_metal_brass", 0.095, 0.095, 0.075, (px, py, 3.12), segs=12, parent_xf=xf)
        # Decorative brass waist boss + carved roof hip ridge rib
        am = a + math.pi / 8
        add_box("PSU_wood_walnut", (0.76, 0.04, 0.68), (math.cos(am) * 1.38, math.sin(am) * 1.38, 0.80), (0, 0, am + math.pi / 2), bevel=0.01, parent_xf=xf)
        add_tube_path("PSU_roof_ridge", [(math.cos(a) * 2.34, math.sin(a) * 2.34, 3.18), (math.cos(a) * 0.26, math.sin(a) * 0.26, 4.42)],
                      [0.055, 0.036], segs=6, parent_xf=xf)
    # Stepped overlapping terracotta pavilion roof rings (gives real tile shadow steps!)
    for tier, (rb, rt, z0, h) in enumerate([(2.32, 1.86, 3.18, 0.34), (1.92, 1.40, 3.48, 0.34),
                                            (1.46, 0.90, 3.78, 0.34), (0.96, 0.26, 4.08, 0.36)]):
        add_cyl("PSU_roof_terracotta", rb, rt, h, (0, 0, z0), segs=8, smooth=False, parent_xf=xf)
    add_cyl("PSU_metal_brass", 2.38, 2.34, 0.075, (0, 0, 3.14), segs=8, smooth=False, parent_xf=xf)
    # Patinated copper cupola + compass weathervane (N/E/S/W arms + arrow!)
    add_cyl("PSU_metal_patina", 0.32, 0.14, 0.30, (0, 0, 4.42), segs=12, parent_xf=xf)
    add_cyl("PSU_metal_brass", 0.032, 0.022, 0.92, (0, 0, 4.68), segs=10, parent_xf=xf)
    add_sphere("PSU_metal_brass", 0.13, (0, 0, 4.78), segs=14, rings=10, parent_xf=xf)
    for ang in (0.0, math.pi * 0.5):
        add_cyl("PSU_metal_iron", 0.014, 0.014, 0.78, (0, 0, 5.20), (0, math.pi / 2, ang), origin_bottom=False, segs=6, parent_xf=xf)
    add_cyl("PSU_metal_brass", 0.018, 0.018, 0.88, (0, 0, 5.48), (0, math.pi / 2, 0.5), origin_bottom=False, segs=6, parent_xf=xf)
    # 3 high-res framed Sunbeam City map vitrines w/ overhead brass map-light hoods!
    for a in (0.0, math.pi * 0.5, -math.pi * 0.5):
        pxf = xf @ xform((math.sin(a) * 1.36, -math.cos(a) * 1.36, 2.02), (0, 0, a))
        add_box("PSU_wood_walnut", (1.16, 0.09, 0.96), bevel=0.016, parent_xf=pxf)
        add_quad("PSU_sign_map", [(-0.50, -0.052, -0.40), (0.50, -0.052, -0.40), (0.50, -0.052, 0.40), (-0.50, -0.052, 0.40)], parent_xf=pxf)
        add_quad("PSU_glass_lantern", [(-0.50, -0.058, -0.40), (0.50, -0.058, -0.40), (0.50, -0.058, 0.40), (-0.50, -0.058, 0.40)], parent_xf=pxf)
        add_cyl("PSU_metal_brass", 0.032, 0.032, 0.44, (0, -0.14, 0.54), (0, math.pi / 2, 0), origin_bottom=False, segs=8, parent_xf=pxf)
        add_sphere("PSU_emissive_warm", 0.036, (0, -0.14, 0.50), segs=8, rings=6, parent_xf=pxf)
    add_sphere("PSU_emissive_bulb", 0.20, (0, 0, 2.75), segs=14, rings=10, parent_xf=xf)


def build_noticeboard(loc=(-1.8, -8.8, 0.0), rot_z=0.25):
    xf = xform(loc, (0, 0, rot_z))
    for sx in (-1.02, 1.02):
        add_box("PSU_stone_limestone", (0.28, 0.28, 0.18), (sx, 0, 0.0), bevel=0.025, origin_bottom=True, parent_xf=xf)
        add_box("PSU_wood_walnut", (0.14, 0.14, 2.14), (sx, 0, 0.16), bevel=0.018, origin_bottom=True, parent_xf=xf)
        add_box("PSU_metal_brass", (0.18, 0.18, 0.055), (sx, 0, 0.22), bevel=0.008, origin_bottom=True, parent_xf=xf)
    add_box("PSU_wood_emerald", (2.14, 0.14, 1.22), (0, 0, 1.02), bevel=0.022, origin_bottom=True, parent_xf=xf)
    # Double-sided high-res illustrated bulletin canvas + glass glazing!
    for side in (-1, 1):
        y = side * 0.076
        yg = side * 0.088
        verts = [(-0.92, y, 1.14), (0.92, y, 1.14), (0.92, y, 2.10), (-0.92, y, 2.10)]
        gverts = [(-0.92, yg, 1.14), (0.92, yg, 1.14), (0.92, yg, 2.10), (-0.92, yg, 2.10)]
        if side == 1:
            verts = [verts[1], verts[0], verts[3], verts[2]]
            gverts = [gverts[1], gverts[0], gverts[3], gverts[2]]
        add_quad("PSU_sign_notice", verts, parent_xf=xf)
        add_quad("PSU_glass_lantern", gverts, parent_xf=xf)
        # Swan-neck brass gallery lamp illuminating both sides!
        add_tube_path("PSU_metal_brass", [(0, side * 0.06, 2.16), (0, side * 0.24, 2.22), (0, side * 0.28, 2.12)], [0.014] * 3, segs=6, parent_xf=xf)
        add_cyl("PSU_metal_brass", 0.032, 0.032, 0.56, (0, side * 0.28, 2.11), (0, math.pi / 2, 0), origin_bottom=False, segs=10, parent_xf=xf)
        add_sphere("PSU_emissive_warm", 0.036, (0, side * 0.28, 2.08), segs=8, rings=6, parent_xf=xf)
    # Tightly overlapped shingled terracotta gable roof + solid walnut backing deck + brass cresting!
    for side in (-1, 1):
        add_box("PSU_wood_walnut", (2.42, 0.44, 0.036), (0, side * 0.19, 2.28),
                (side * 0.44, 0, 0), bevel=0.008, parent_xf=xf)
        for step_i in range(3):
            dist = 0.075 + step_i * 0.115
            h_drop = step_i * 0.054
            add_box("PSU_roof_terracotta", (2.48, 0.20, 0.044), (0, side * dist, 2.38 - h_drop),
                    (side * 0.44, 0, 0), bevel=0.010, parent_xf=xf)
    add_cyl("PSU_metal_brass", 0.038, 0.038, 2.52, (0, 0, 2.45), rot=(0, math.pi * 0.5, 0), origin_bottom=False, segs=12, parent_xf=xf)
    for sx in (-1.28, 0.0, 1.28):
        add_sphere("PSU_metal_brass", 0.055, (sx, 0, 2.53), segs=10, rings=8, parent_xf=xf)


def build_welcome_arch(loc=(0.0, -13.5, 0.0), width=8.6, height=6.2):
    xf = xform(loc)
    hw = width * 0.5
    for s in (-1, 1):
        px = s * hw
        # Rusticated ashlar stone piers + carved recessed panel + bronze flame urn atop pier!
        add_box("PSU_stone_ashlar", (0.84, 0.84, 0.30), (px, 0, 0.0), bevel=0.03, origin_bottom=True, parent_xf=xf)
        add_box("PSU_stone_limestone", (0.76, 0.76, 1.06), (px, 0, 0.30), bevel=0.035, origin_bottom=True, parent_xf=xf)
        add_box("PSU_stone_marble", (0.94, 0.94, 0.18), (px, 0, 1.36), bevel=0.03, origin_bottom=True, parent_xf=xf)
        add_lathe("PSU_metal_bronze", [
            (0.0, 0.0), (0.16, 0.0), (0.11, 0.12), (0.24, 0.28), (0.26, 0.42), (0.18, 0.44), (0.0, 0.40)
        ], segs=18, loc=(px + s * 0.58, 0, 0.0), parent_xf=xf)
        add_cyl("PSU_metal_iron", 0.12, 0.10, height - 1.5, (px, 0, 1.52), segs=12, parent_xf=xf)
        add_cyl("PSU_metal_brass", 0.15, 0.15, 0.08, (px, 0, 1.56), segs=12, parent_xf=xf)
        add_cyl("PSU_metal_brass", 0.15, 0.15, 0.08, (px, 0, height - 0.55), segs=12, parent_xf=xf)
        # Hanging lantern chandelier inside arch piers
        add_tube_path("PSU_metal_iron", [(px, 0, height - 0.65), (px - s * 0.46, 0, height - 0.78), (px - s * 0.52, 0, height - 0.96)],
                      [0.018] * 3, segs=6, parent_xf=xf)
        add_sphere("PSU_emissive_bulb", 0.15, (px - s * 0.52, 0, height - 1.12), scale=(1, 1, 1.28), segs=12, rings=8, parent_xf=xf)
        add_cyl("PSU_metal_patina", 0.24, 0.06, 0.16, (px - s * 0.52, 0, height - 0.92), segs=6, parent_xf=xf)
    # Double parabolic truss + wrought-iron S-scroll filigree rings!
    segs = 32
    pts_lo, pts_hi = [], []
    for i in range(segs + 1):
        t = i / segs
        a = math.pi * (1.0 - t)
        pts_lo.append((math.cos(a) * hw, 0, height - 1.45 + math.sin(a) * 1.95))
        pts_hi.append((math.cos(a) * (hw + 0.08), 0, height - 0.90 + math.sin(a) * 2.30))
    add_tube_path("PSU_metal_iron", pts_lo, [0.080] * len(pts_lo), segs=10, parent_xf=xf)
    add_tube_path("PSU_metal_iron", pts_hi, [0.070] * len(pts_hi), segs=10, parent_xf=xf)
    for i in range(1, segs, 2):
        add_tube_path("PSU_metal_brass", [pts_lo[i], pts_hi[i]], [0.024, 0.024], segs=6, parent_xf=xf)
        mx = (pts_lo[i][0] + pts_hi[i][0]) * 0.5
        mz = (pts_lo[i][2] + pts_hi[i][2]) * 0.5
        add_torus_ring("PSU_metal_brass", 0.19, 0.016, (mx, 0, mz), (math.pi / 2, 0, 0), segs=16, parent_xf=xf)
        if i % 4 == 1:
            add_foliage_spray(pts_lo[i][0], 0, pts_lo[i][2] - 0.08, 0.46, 0.30, 0.38, seed=910 + i, blooms=True, density=1.5, parent_xf=xf)
    # Grand double-sided gilded "Sunbeam Plaza" plaque mounted beneath arch apex!
    add_box("PSU_metal_iron", (3.68, 0.14, 0.96), (0, 0, height + 0.72), bevel=0.025, parent_xf=xf)
    add_box("PSU_metal_brass", (3.76, 0.08, 0.06), (0, 0, height + 1.22), parent_xf=xf)
    add_box("PSU_metal_brass", (3.76, 0.08, 0.06), (0, 0, height + 0.22), parent_xf=xf)
    for side in (-1, 1):
        y = side * 0.082
        verts = [(-1.76, y, height + 0.30), (1.76, y, height + 0.30), (1.76, y, height + 1.14), (-1.76, y, height + 1.14)]
        if side == 1:
            verts = [verts[1], verts[0], verts[3], verts[2]]
        add_quad("PSU_sign_arch", verts, parent_xf=xf)
    add_sphere("PSU_metal_brass", 0.24, (0, 0, height + 1.66), scale=(1, 0.42, 1.38), segs=14, rings=10, parent_xf=xf)


def build_hedge(loc, rot_z, length, seed):
    xf = xform(loc, (0, 0, rot_z))
    add_box("PSU_stone_limestone", (length + 0.40, 1.22, 0.34), (0, 0, 0.0), bevel=0.035, segs=2, origin_bottom=True, parent_xf=xf)
    add_box("PSU_soil", (length + 0.16, 0.96, 0.35), (0, 0, 0.0), origin_bottom=True, parent_xf=xf)
    # Bronze drainage rosettes along curb side
    for dx in (-length * 0.32, 0.0, length * 0.32):
        for side in (-1, 1):
            add_cyl("PSU_metal_bronze", 0.04, 0.04, 0.03, (dx, side * 0.62, 0.16), (math.pi / 2, 0, 0), origin_bottom=False, segs=10, parent_xf=xf)
    steps = max(6, int(length * 2.5))
    for i in range(steps):
        px = -length * 0.46 + i * (length * 0.92 / max(1, steps - 1))
        add_foliage_spray(px, 0, 0.28, 0.50, 0.44, 0.66, seed=seed + i * 7, blooms=(i % 2 == 0), density=1.5, parent_xf=xf)


def build_cafe_bicycle(loc=(7.9, 0.5, 0.0), rot_z=-0.52):
    xf = xform(loc, (0, 0, rot_z))
    for wx in (-0.52, 0.52):
        # Whitewall tire + chrome rim + 12 brass spokes + curved fender!
        pts = [(wx + math.cos(a) * 0.32, 0, 0.32 + math.sin(a) * 0.32) for a in [k * 2 * math.pi / 24 for k in range(25)]]
        add_tube_path("PSU_metal_iron", pts, [0.026] * len(pts), segs=7, parent_xf=xf)
        pts_w = [(wx + math.cos(a) * 0.292, 0, 0.32 + math.sin(a) * 0.292) for a in [k * 2 * math.pi / 24 for k in range(25)]]
        add_tube_path("PSU_tire_white", pts_w, [0.011] * len(pts_w), segs=6, parent_xf=xf)
        fend = [(wx + math.cos(a) * 0.352, 0, 0.32 + math.sin(a) * 0.352) for a in [0.15 + k * 2.4 / 12 for k in range(13)]]
        add_tube_path("PSU_metal_chrome", fend, [0.018] * len(fend), segs=6, parent_xf=xf)
        add_cyl("PSU_metal_chrome", 0.042, 0.042, 0.08, (wx, 0, 0.32), (math.pi / 2, 0, 0), origin_bottom=False, segs=10, parent_xf=xf)
        for sp in range(6):
            sa = sp * math.pi / 3
            add_tube_path("PSU_metal_brass", [(wx - math.cos(sa) * 0.29, 0, 0.32 - math.sin(sa) * 0.29),
                                              (wx + math.cos(sa) * 0.29, 0, 0.32 + math.sin(sa) * 0.29)], [0.005, 0.005], segs=4, parent_xf=xf)
    frame = [
        ((-0.52, 0, 0.32), (-0.10, 0, 0.34)), ((-0.52, 0, 0.32), (-0.18, 0, 0.74)),
        ((-0.10, 0, 0.34), (-0.18, 0, 0.80)), ((-0.10, 0, 0.34), (0.38, 0, 0.76)),
        ((0.52, 0, 0.32), (0.36, 0, 0.90)),
    ]
    for a, b in frame:
        add_tube_path("PSU_bike_teal", [a, b], [0.023, 0.023], segs=8, parent_xf=xf)
    # Chainring & pedals
    add_cyl("PSU_metal_chrome", 0.095, 0.095, 0.014, (-0.10, -0.04, 0.34), (math.pi / 2, 0, 0), origin_bottom=False, segs=14, parent_xf=xf)
    add_box("PSU_metal_iron", (0.08, 0.05, 0.02), (-0.10, -0.10, 0.20), parent_xf=xf)
    # Mustache handlebars, leather grips & tiny brass bell
    add_tube_path("PSU_metal_chrome", [(0.36, -0.25, 0.92), (0.40, -0.14, 0.96), (0.36, 0.0, 0.97), (0.40, 0.14, 0.96), (0.36, 0.25, 0.92)],
                  [0.015] * 5, segs=7, parent_xf=xf)
    for gy in (-0.23, 0.23):
        add_cyl("PSU_leather", 0.021, 0.021, 0.09, (0.37, gy, 0.93), (math.pi / 2, 0, 0.3 if gy < 0 else -0.3), origin_bottom=False, segs=8, parent_xf=xf)
    add_sphere("PSU_metal_brass", 0.028, (0.38, -0.12, 1.00), segs=8, rings=6, parent_xf=xf)
    # Sprung leather saddle + rear rack w/ kraft baguette bag!
    add_sphere("PSU_leather", 0.13, (-0.19, 0, 0.87), scale=(1.22, 0.72, 0.42), segs=12, rings=7, parent_xf=xf)
    add_box("PSU_metal_chrome", (0.34, 0.18, 0.022), (-0.52, 0, 0.70), parent_xf=xf)
    add_box("PSU_kraft", (0.20, 0.14, 0.24), (-0.52, 0, 0.71), (0, -0.18, 0), origin_bottom=True, parent_xf=xf)
    add_sphere("PSU_bread", 0.045, (-0.55, 0, 1.02), scale=(1.0, 1.0, 2.2), rot=(0, -0.22, 0), segs=8, rings=6, parent_xf=xf)
    # Woven wicker front basket overflowing with daisies & trailing greenery!
    add_box("PSU_wicker", (0.30, 0.38, 0.26), (0.50, 0, 0.74), bevel=0.03, origin_bottom=True, parent_xf=xf)
    add_foliage_spray(0.50, 0, 0.95, 0.22, 0.24, 0.19, seed=321, blooms=True, density=1.7, parent_xf=xf)


def build_urn_planter(loc, seed=1):
    xf = xform(loc)
    add_lathe("PSU_stone_limestone", [
        (0.0, 0.0), (0.36, 0.0), (0.36, 0.09), (0.21, 0.18), (0.19, 0.30),
        (0.38, 0.48), (0.42, 0.70), (0.46, 0.76), (0.35, 0.76), (0.33, 0.56), (0.0, 0.56)
    ], segs=24, parent_xf=xf)
    add_cyl("PSU_soil", 0.34, 0.34, 0.04, (0, 0, 0.70), segs=18, parent_xf=xf)
    add_foliage_spray(0, 0, 0.70, 0.44, 0.44, 0.44, seed=seed, blooms=True, density=1.55, parent_xf=xf)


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
    col = get_col("PlazaSurroundings_Ultra")
    init_materials()

    build_fountain((-5.8, 1.0, 0.0))
    for i, lp in enumerate([(-3.2, 3.6, 0.0), (8.2, 2.2, 0.0), (-3.8, -6.8, 0.0),
                            (4.6, -6.8, 0.0), (-11.0, 4.5, 0.0), (14.5, -1.5, 0.0)]):
        build_streetlamp(lp, has_basket=(i < 4))
    build_string_lights((-3.2, 3.6, 4.18), (-3.8, -6.8, 4.18), bulbs=13, sag=0.72)
    build_string_lights((8.2, 2.2, 4.18), (4.6, -6.8, 4.18), bulbs=12, sag=0.68)
    build_string_lights((-3.8, -6.8, 4.18), (4.6, -6.8, 4.18), bulbs=12, sag=0.55)
    build_bench((7.6, -2.9, 0.0), -0.22)
    build_bench((-8.8, -2.5, 0.0), 0.45)
    build_bench((-5.8, 5.2, 0.0), 0.0)
    build_cafe_terrace_details()
    build_market_stall((-11.5, -5.2, 0.0), 0.45, "bakery", seed=41)
    build_market_stall((12.2, 1.8, 0.0), -0.65, "flowers", seed=77)
    build_info_kiosk((11.5, -6.5, 0.0))
    build_noticeboard((-1.8, -8.8, 0.0), 0.25)
    build_welcome_arch((0.0, -13.5, 0.0), width=8.6, height=6.2)
    build_hedge((-14.5, 1.5, 0.0), math.pi * 0.5, 6.0, seed=101)
    build_hedge((15.5, 4.5, 0.0), math.pi * 0.5, 5.0, seed=202)
    build_cafe_bicycle((7.9, 0.5, 0.0), rot_z=-0.52)
    for i, up in enumerate([(-4.5, -13.5, 0.0), (4.5, -13.5, 0.0), (-2.6, 2.6, 0.0),
                            (7.6, 3.8, 0.0), (-8.8, 1.2, 0.0), (9.8, -3.5, 0.0)]):
        build_urn_planter(up, seed=520 + i * 19)

    tris = flush_buckets(col)
    blend_path = os.path.join(REPO, "assets", "blender", "districts", "plaza_surroundings_ultra.blend")
    glb_path = os.path.join(REPO, "desktop-assets", "models", "districts", "plaza_surroundings_ultra.glb")
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path, export_format="GLB",
        export_yup=True, export_apply=False, export_texcoords=True, export_normals=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED plaza_surroundings_ultra.glb ({os.path.getsize(glb_path)}B) | tris={tris} | meshes={len(col.objects)}")


if __name__ == "__main__":
    main()
