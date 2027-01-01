"""Build Ultra-quality Bloom Café hero architecture + real branching moving-leaf trees in Blender 5.2.

Exports (without touching legacy d01_central.glb / low-data web builds):
  - assets/blender/interiors/bloom_cafe_ultra.blend
  - desktop-assets/models/interiors/bloom_cafe_ultra.glb
  - assets/blender/vegetation/hero_oak_ultra.blend and hero_sakura_ultra.blend
  - web/public/models/vegetation/hero_oak_ultra.glb       (branching trunk/limbs/twigs only — NO sphere core!)
  - web/public/models/vegetation/hero_sakura_ultra.glb    (branching trunk/limbs/twigs only — NO sphere core!)
  - web/public/models/vegetation/hero_oak_sprigs.json     (twig-anchored moving-leaf sprig transforms + wind weights)
  - web/public/models/vegetation/hero_sakura_sprigs.json  (twig-anchored moving-blossom sprig transforms + wind weights)
"""

from __future__ import annotations
import json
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


def link_obj(obj, col, parent=None):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def set_smooth(mesh, angle_deg: float | None = None):
    for p in mesh.polygons:
        p.use_smooth = True if angle_deg is None else False


def make_mat(name: str, color, roughness=0.6, metallic=0.0, emission=None, emission_strength=0.0,
             alpha=1.0, coat=0.0, coat_roughness=0.1, transmission=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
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
    if transmission > 0 and "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1.0:
        m.blend_method = "BLEND" if hasattr(m, "blend_method") else "HASHED"
    return m


def apply_box_uv(bm, scale=0.5):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            v = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (v.x * scale, v.y * scale)
            elif ax >= ay:
                loop[uv_layer].uv = (v.y * scale, v.z * scale)
            else:
                loop[uv_layer].uv = (v.x * scale, v.z * scale)


def make_box(name, size, loc, mat, col, parent=None, rot=(0, 0, 0), bevel=0.0, segs=2,
             origin_bottom=False, uv_scale=0.5, fit_front_uv=False, smooth=False):
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if origin_bottom:
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, sz * 0.5))
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(sx, sy, sz) * 0.35),
                        segments=segs, affect="EDGES", clamp_overlap=True)
    if fit_front_uv:
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            for loop in f.loops:
                v = loop.vert.co
                u = (v.x / max(sx, 1e-4)) + 0.5
                w = (v.z - (0.0 if origin_bottom else -sz * 0.5)) / max(sz, 1e-4)
                loop[uv_layer].uv = (u, w)
    else:
        apply_box_uv(bm, uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    return link_obj(obj, col, parent)


def make_cyl(name, r1, r2, height, loc, mat, col, parent=None, segs=16, rot=(0, 0, 0),
             origin_bottom=True, smooth=True, cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=segs,
                          radius1=r1, radius2=r2, depth=height)
    if origin_bottom:
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, height * 0.5))
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for loop in f.loops:
            v = loop.vert.co
            ang = math.atan2(v.y, v.x) / (2 * math.pi) + 0.5
            loop[uv_layer].uv = (ang, v.z / max(height, 1e-4))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    return link_obj(obj, col, parent)


def make_sphere(name, radius, loc, mat, col, parent=None, segs=18, rings=12, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, verts=bm.verts, vec=scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat)
    return link_obj(obj, col, parent)


def make_tube_path(bm, pts, radii, segs=10, uv_v_scale=0.6):
    """Sweep a smooth tapered circular tube along 3D polyline pts with continuous UVs."""
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    v_acc = 0.0
    prev_up = Vector((0, 1, 0))
    for i, p in enumerate(pts):
        if i == 0:
            tan = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tan = (pts[-1] - pts[-2]).normalized()
        else:
            tan = (pts[i + 1] - pts[i - 1]).normalized()
        if tan.length < 1e-5:
            tan = Vector((0, 0, 1))
        if abs(tan.dot(prev_up)) > 0.94:
            prev_up = Vector((1, 0, 0))
        side = tan.cross(prev_up).normalized()
        up = side.cross(tan).normalized()
        prev_up = up
        r = radii[i]
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            offset = (side * math.cos(a) + up * math.sin(a)) * r
            ring.append(bm.verts.new(p + offset))
        rings.append((ring, v_acc))
        if i < len(pts) - 1:
            v_acc += (pts[i + 1] - p).length * uv_v_scale
    for i in range(len(rings) - 1):
        r0, v0 = rings[i]
        r1, v1 = rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            try:
                f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                f.smooth = True
                u0, u1 = s / segs, (s + 1) / segs
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
            except ValueError:
                pass
    # Tip cap
    if len(rings) >= 2:
        last_ring, _ = rings[-1]
        try:
            bm.faces.new(last_ring).smooth = True
        except ValueError:
            pass


def make_curved_awning(name, width, loc, mat_cloth, mat_gold, col, parent):
    """Curved scalloped woven café awning with real cloth sag + gold piping lip."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    nx = 128
    # Blender Y forward is negative (toward street south), Z up
    profile = [
        (0.0, 3.98, 1.00),
        (-0.38, 3.94, 0.83),
        (-0.82, 3.82, 0.61),
        (-1.25, 3.63, 0.39),
        (-1.54, 3.47, 0.25),
        (-1.60, 3.38, 0.20),
        (-1.60, 3.04, 0.00),
    ]
    grid = []
    for j, (py, pz, v) in enumerate(profile):
        row = []
        for i in range(nx + 1):
            u = i / nx
            px = (u - 0.5) * width
            scallop = 0.0
            sag = math.sin(u * math.pi * 6.0) * (0.018 if 1 <= j <= 4 else 0.0)
            if j == len(profile) - 1:
                scallop = -0.105 * abs(math.sin(u * math.pi * 16.0))
            vert = bm.verts.new((px, py, pz + scallop - sag))
            row.append((vert, u * 4.0, v))
        grid.append(row)
    for j in range(len(grid) - 1):
        for i in range(nx):
            v00, u00, w00 = grid[j][i]
            v10, u10, w10 = grid[j][i + 1]
            v11, u11, w11 = grid[j + 1][i + 1]
            v01, u01, w01 = grid[j + 1][i]
            f = bm.faces.new((v00, v10, v11, v01))
            f.smooth = True
            f.loops[0][uv_layer].uv = (u00, w00)
            f.loops[1][uv_layer].uv = (u10, w10)
            f.loops[2][uv_layer].uv = (u11, w11)
            f.loops[3][uv_layer].uv = (u01, w01)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat_cloth)
    link_obj(obj, col, parent)

    # Gold piping along top bend
    make_box(name + "_PipingTop", (width + 0.04, 0.045, 0.045), (0, -1.58, 3.41),
             mat_gold, col, parent, bevel=0.015, smooth=True)
    return obj


def make_flower_cluster(bm_leaf, bm_stem, bm_blooms, cx, cy, cz, w, drop, seed):
    """Build real sculpted arched leaves, trailing ivy & multi-petal blooms (zero low-poly spheres)."""
    rng = random.Random(seed)
    n_clumps = int(w * 11)
    for _ in range(n_clumps):
        px = cx + (rng.random() - 0.5) * w * 0.92
        py = cy + (rng.random() - 0.5) * 0.24
        pz = cz + rng.random() * 0.06
        for j in range(6):
            a = j * 1.05 + rng.uniform(-0.3, 0.3)
            l = rng.uniform(0.11, 0.24)
            rise = rng.uniform(0.06, 0.22)
            dx, dy = math.cos(a) * l, math.sin(a) * l
            nx, ny = -dy * 0.32, dx * 0.32
            v0 = bm_leaf.verts.new((px, py, pz))
            v1 = bm_leaf.verts.new((px + dx * 0.52 + nx, py + dy * 0.52 + ny, pz + rise * 0.85))
            v2 = bm_leaf.verts.new((px + dx, py + dy, pz + rise * 0.45))
            v3 = bm_leaf.verts.new((px + dx * 0.52 - nx, py + dy * 0.52 - ny, pz + rise * 0.85))
            try:
                f = bm_leaf.faces.new((v0, v1, v2, v3))
                f.smooth = True
            except ValueError:
                pass
        if rng.random() < 0.72:
            bm = bm_blooms[rng.randrange(len(bm_blooms))]
            bx = px + rng.uniform(-0.08, 0.08)
            by = py + rng.uniform(-0.08, 0.08)
            bz = pz + rng.uniform(0.14, 0.26)
            for p_i in range(5):
                pa = p_i * 2 * math.pi / 5 + rng.uniform(-0.15, 0.15)
                pr = 0.055 + rng.uniform(0, 0.025)
                ca, sa = math.cos(pa), math.sin(pa)
                sx, sy = -sa * pr * 0.52, ca * pr * 0.52
                v0 = bm.verts.new((bx, by, bz))
                v1 = bm.verts.new((bx + ca * pr * 0.55 + sx, by + sa * pr * 0.55 + sy, bz + 0.015))
                v2 = bm.verts.new((bx + ca * pr, by + sa * pr, bz - 0.004))
                v3 = bm.verts.new((bx + ca * pr * 0.55 - sx, by + sa * pr * 0.55 - sy, bz + 0.015))
                try:
                    bm.faces.new((v0, v1, v2, v3)).smooth = True
                except ValueError:
                    pass
    # Trailing ivy tendrils down front face
    for _ in range(max(2, int(w * 2.5))):
        sx = cx + (rng.random() - 0.5) * w * 0.9
        sy = cy - 0.16
        length = drop * rng.uniform(0.4, 1.0)
        steps = max(4, int(length / 0.085))
        for k in range(steps):
            t = k / steps
            px = sx + math.sin(t * 7.0 + seed) * 0.045
            py = sy - 0.02 - math.sin(t * 3.1) * 0.02
            pz = cz + 0.04 - t * length
            side = 1 if k % 2 == 0 else -1
            l = rng.uniform(0.065, 0.105)
            v0 = bm_stem.verts.new((px, py, pz))
            v1 = bm_stem.verts.new((px + side * l * 0.7, py - 0.02, pz - 0.02))
            v2 = bm_stem.verts.new((px + side * l * 0.35, py - 0.035, pz - l * 0.9))
            v3 = bm_stem.verts.new((px - side * l * 0.15, py - 0.015, pz - l * 0.55))
            try:
                bm_stem.faces.new((v0, v1, v2, v3)).smooth = True
            except ValueError:
                pass


def finish_bmesh(name, bm, mat, col, parent):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    return link_obj(obj, col, parent)


def make_bentwood_chair(name, loc, rot_z, mat_wood, mat_cushion, mat_brass, col, parent):
    grp = bpy.data.objects.new(name, None)
    grp.location = loc
    grp.rotation_euler = (0, 0, rot_z)
    link_obj(grp, col, parent)
    # Tapered legs
    for lx, ly, tilt_x, tilt_y in [(-0.19, -0.18, 0.07, -0.07), (0.19, -0.18, 0.07, 0.07),
                                   (-0.18, 0.19, -0.06, -0.06), (0.18, 0.19, -0.06, 0.06)]:
        make_cyl(f"{name}_Leg", 0.019, 0.026, 0.45, (lx, ly, 0.0), mat_wood, col, grp, segs=10,
                 rot=(tilt_x, tilt_y, 0))
        make_cyl(f"{name}_Foot", 0.021, 0.019, 0.055, (lx, ly, 0.0), mat_brass, col, grp, segs=10)
    # Seat hoop + plush cushion
    make_cyl(f"{name}_Rim", 0.23, 0.235, 0.045, (0, 0, 0.43), mat_wood, col, grp, segs=22)
    make_sphere(f"{name}_Cush", 0.215, (0, 0, 0.475), mat_cushion, col, grp, segs=20, rings=10, scale=(1, 1, 0.18))
    # Curved bentwood backrest arch (smooth tube!)
    bm = bmesh.new()
    pts = []
    for k in range(15):
        t = k / 14
        a = math.pi * (0.1 + 0.8 * t)
        pts.append(Vector((math.cos(a) * 0.215, 0.18 + math.sin(a) * 0.045, 0.46 + math.sin(a) * 0.37)))
    make_tube_path(bm, pts, [0.020] * len(pts), segs=10)
    # Inner backrest spindles
    for x in (-0.11, 0.0, 0.11):
        h = 0.77 if x == 0 else 0.71
        make_tube_path(bm, [Vector((x, 0.19, 0.45)), Vector((x * 1.02, 0.22, h))], [0.011, 0.011], segs=8)
    finish_bmesh(f"{name}_Back", bm, mat_wood, col, grp)
    return grp


def make_potted_ficus(name, loc, mat_pot, mat_soil, mat_bark, mat_leaf, col, parent, scale=1.0, seed=7):
    rng = random.Random(seed)
    grp = bpy.data.objects.new(name, None)
    grp.location = loc
    grp.scale = (scale, scale, scale)
    link_obj(grp, col, parent)
    # Ribbed ceramic planter
    make_cyl(f"{name}_Pot", 0.24, 0.32, 0.48, (0, 0, 0.0), mat_pot, col, grp, segs=20)
    make_cyl(f"{name}_Rim", 0.34, 0.34, 0.06, (0, 0, 0.44), mat_pot, col, grp, segs=20)
    make_cyl(f"{name}_Soil", 0.30, 0.30, 0.03, (0, 0, 0.46), mat_soil, col, grp, segs=16)
    bm_stem = bmesh.new()
    bm_leaf = bmesh.new()
    for s in range(4):
        a = s * 1.57 + rng.uniform(-0.3, 0.3)
        h = rng.uniform(0.65, 1.05)
        r = rng.uniform(0.14, 0.28)
        pts = [
            Vector((math.cos(a) * 0.04, math.sin(a) * 0.04, 0.47)),
            Vector((math.cos(a) * r * 0.6, math.sin(a) * r * 0.6, 0.47 + h * 0.55)),
            Vector((math.cos(a) * r, math.sin(a) * r, 0.47 + h)),
        ]
        make_tube_path(bm_stem, pts, [0.022, 0.014, 0.008], segs=8)
        for k in range(3):
            la = a + (k - 1) * 0.72 + rng.uniform(-0.2, 0.2)
            base = pts[1].lerp(pts[2], 0.4 + k * 0.28)
            dx, dy = math.cos(la) * 0.24, math.sin(la) * 0.24
            sx, sy = -dy * 0.46, dx * 0.46
            v0 = bm_leaf.verts.new(base)
            v1 = bm_leaf.verts.new(base + Vector((dx * 0.38 + sx, dy * 0.38 + sy, 0.11)))
            v2 = bm_leaf.verts.new(base + Vector((dx, dy, 0.02)))
            v3 = bm_leaf.verts.new(base + Vector((dx * 0.38 - sx, dy * 0.38 - sy, 0.11)))
            try:
                bm_leaf.faces.new((v0, v1, v2, v3)).smooth = True
            except ValueError:
                pass
    finish_bmesh(f"{name}_Stems", bm_stem, mat_bark, col, grp)
    finish_bmesh(f"{name}_Leaves", bm_leaf, mat_leaf, col, grp)


def build_bloom_cafe_ultra():
    clear_scene()
    col = get_col("BloomCafe_Ultra")
    root = bpy.data.objects.new("BloomCafe_Ultra", None)
    # Exact canonical coordinate match with d01_central.blend BloomCafe_Flagship!
    root.location = (2.0, 4.0, 0.0)
    link_obj(root, col)

    # Materials (named cleanly so Three.js applies high-res Poly Haven PBR + custom canvases)
    cream = make_mat("BU_stucco_cream", (0.95, 0.89, 0.79), roughness=0.78)
    apricot = make_mat("BU_stucco_apricot", (0.87, 0.67, 0.56), roughness=0.82)
    limestone = make_mat("BU_stone_limestone", (0.84, 0.77, 0.68), roughness=0.75)
    plaster_in = make_mat("BU_plaster_warm", (0.92, 0.76, 0.64), roughness=0.80)
    enamel = make_mat("BU_wood_emerald", (0.045, 0.14, 0.115), roughness=0.34, coat=0.45, coat_roughness=0.22)
    enamel_dark = make_mat("BU_wood_dark_teal", (0.022, 0.075, 0.068), roughness=0.40, coat=0.3)
    walnut = make_mat("BU_wood_walnut", (0.28, 0.13, 0.075), roughness=0.48, coat=0.25)
    oak_floor = make_mat("BU_wood_floor_oak", (0.34, 0.20, 0.12), roughness=0.44, coat=0.25)
    brass = make_mat("BU_metal_brass", (0.82, 0.62, 0.27), roughness=0.24, metallic=0.92)
    iron = make_mat("BU_metal_iron", (0.06, 0.065, 0.07), roughness=0.38, metallic=0.85)
    copper = make_mat("BU_metal_copper", (0.58, 0.30, 0.18), roughness=0.30, metallic=0.88)
    marble = make_mat("BU_marble_cream", (0.95, 0.92, 0.87), roughness=0.14, coat=0.85, coat_roughness=0.06)
    terracotta = make_mat("BU_roof_terracotta", (0.64, 0.24, 0.14), roughness=0.58)
    terracotta_pot = make_mat("BU_pot_terracotta", (0.60, 0.29, 0.19), roughness=0.72)
    brick = make_mat("BU_brick_warm", (0.56, 0.25, 0.17), roughness=0.84)
    glass_clear = make_mat("BU_glass_storefront", (0.76, 0.93, 0.94), roughness=0.05, metallic=0.05, alpha=0.22, coat=1.0, coat_roughness=0.03)
    glass_case = make_mat("BU_glass_pastry", (0.84, 0.97, 0.98), roughness=0.04, metallic=0.04, alpha=0.16, coat=1.0, coat_roughness=0.02)
    glass_warm = make_mat("BU_glass_upper_warm", (1.0, 0.84, 0.56), roughness=0.18, emission=(1.0, 0.66, 0.24), emission_strength=2.1)
    bulb = make_mat("BU_emissive_bulb", (1.0, 0.95, 0.82), roughness=0.15, emission=(1.0, 0.80, 0.45), emission_strength=5.5)
    cove_led = make_mat("BU_emissive_cove", (1.0, 0.88, 0.66), roughness=0.2, emission=(1.0, 0.78, 0.42), emission_strength=3.6)
    awning_mat = make_mat("BU_awning_canvas", (0.94, 0.88, 0.76), roughness=0.88)
    sign_mat = make_mat("BU_sign_face", (0.04, 0.13, 0.10), roughness=0.45)
    menu_mat = make_mat("BU_menu_face", (0.04, 0.12, 0.10), roughness=0.62)
    soil = make_mat("BU_soil_dark", (0.12, 0.08, 0.06), roughness=0.96)
    bark = make_mat("BU_plant_stem", (0.20, 0.14, 0.09), roughness=0.86)
    leaf_rich = make_mat("BU_leaf_rich", (0.15, 0.36, 0.13), roughness=0.58)
    leaf_ivy = make_mat("BU_leaf_ivy", (0.11, 0.28, 0.11), roughness=0.55)
    bl_pink = make_mat("BU_bloom_pink", (0.96, 0.54, 0.64), roughness=0.55)
    bl_coral = make_mat("BU_bloom_coral", (0.90, 0.26, 0.31), roughness=0.52)
    bl_cream = make_mat("BU_bloom_cream", (0.98, 0.92, 0.78), roughness=0.58)
    velvet_teal = make_mat("BU_fabric_teal", (0.09, 0.37, 0.40), roughness=0.86)
    velvet_blush = make_mat("BU_fabric_blush", (0.86, 0.58, 0.61), roughness=0.86)
    porcelain = make_mat("BU_porcelain", (0.97, 0.95, 0.91), roughness=0.14, coat=0.9)
    espresso_col = make_mat("BU_espresso_dark", (0.16, 0.08, 0.04), roughness=0.18)
    croissant = make_mat("BU_croissant", (0.76, 0.44, 0.16), roughness=0.52)
    pastry_crust = make_mat("BU_pastry_crust", (0.84, 0.58, 0.26), roughness=0.60)
    berry = make_mat("BU_berry", (0.68, 0.07, 0.14), roughness=0.22, coat=0.7)
    lemon_curd = make_mat("BU_lemon", (0.96, 0.80, 0.22), roughness=0.28, coat=0.5)
    cream_fill = make_mat("BU_cream_fill", (0.98, 0.94, 0.84), roughness=0.65)
    art_l = make_mat("BU_artwork_l", (0.86, 0.72, 0.62), roughness=0.45)
    art_r = make_mat("BU_artwork_r", (0.76, 0.66, 0.76), roughness=0.45)

    w, d, h = 10.6, 14.0, 4.24
    h2 = 3.54
    upper_y = h + 0.14  # 4.38m walking surface of 2nd floor

    # ===== GROUND FLOOR SLAB & PATIO APRON =====
    make_box("BCU_Floor", (w, d, 0.14), (0, d * 0.5, 0.0), oak_floor, col, root, origin_bottom=True, uv_scale=0.35)
    # Recessed brass doorway threshold strip
    make_box("BCU_Threshold", (2.28, 0.36, 0.018), (0, -0.02, 0.135), brass, col, root, origin_bottom=True, bevel=0.005)
    make_box("BCU_PatioApron", (w + 1.6, 2.2, 0.08), (0, -1.1, 0.0), limestone, col, root, origin_bottom=True, bevel=0.015, uv_scale=0.4)

    # ===== STRUCTURAL WALLS (unified, thick beveled masonry, ZERO double frames!) =====
    make_box("BCU_WallBack", (w, 0.34, h), (0, d, 0.0), plaster_in, col, root, origin_bottom=True, bevel=0.025)
    for s in (-1, 1):
        make_box(f"BCU_WallSide_{s}", (0.34, d, h), (s * w * 0.5, d * 0.5, 0.0), plaster_in, col, root, origin_bottom=True, bevel=0.025)
        # Exterior limestone plinth
        make_box(f"BCU_PlinthS_{s}", (0.38, d + 0.12, 0.52), (s * w * 0.5, d * 0.5, 0.0), limestone, col, root, origin_bottom=True, bevel=0.018)
        # Front flanking walls with crisp recessed window openings (clear inside-outside sightlines!)
        make_box(f"BCU_FWLow_{s}", (4.15, 0.34, 0.72), (s * 3.18, 0.0, 0.0), apricot, col, root, origin_bottom=True, bevel=0.02)
        make_box(f"BCU_FWTop_{s}", (4.15, 0.34, 1.05), (s * 3.18, 0.0, 3.30), apricot, col, root, origin_bottom=True, bevel=0.02)
        make_box(f"BCU_FWOut_{s}", (0.62, 0.34, 2.62), (s * 4.98, 0.0, 0.70), apricot, col, root, origin_bottom=True, bevel=0.02)
        make_box(f"BCU_FWIn_{s}", (0.38, 0.34, 2.62), (s * 1.28, 0.0, 0.70), apricot, col, root, origin_bottom=True, bevel=0.02)
        # Corner limestone ashlar quoins
        for qi in range(7):
            qw = 0.48 if qi % 2 == 0 else 0.34
            make_box(f"BCU_Quoin_{s}_{qi}", (qw, 0.42, 0.46), (s * (w * 0.5 - qw * 0.18), -0.02, 0.54 + qi * 0.54),
                     limestone, col, root, origin_bottom=True, bevel=0.02)

        # Single unified emerald-teal storefront frame (recessed deep stone sill + fluted pilasters + brass trim!)
        make_box(f"BCU_WinSill_{s}", (3.62, 0.46, 0.12), (s * 3.18, -0.08, 0.68), limestone, col, root, origin_bottom=True, bevel=0.018)
        make_box(f"BCU_WinHead_{s}", (3.58, 0.32, 0.16), (s * 3.18, -0.04, 3.16), enamel, col, root, origin_bottom=True, bevel=0.015)
        for ex in (-1.66, 1.66):
            make_box(f"BCU_WinJamb_{s}_{ex:.1f}", (0.16, 0.30, 2.52), (s * 3.18 + ex, -0.04, 0.76), enamel, col, root, origin_bottom=True, bevel=0.015)
        # Interior & exterior mullions aligned cleanly inside ONE frame!
        for mx in (-0.82, 0.0, 0.82):
            make_box(f"BCU_WinMul_{s}_{mx:.2f}", (0.065, 0.10, 2.40), (s * 3.18 + mx, -0.04, 0.78), enamel, col, root, origin_bottom=True, bevel=0.008)
        make_box(f"BCU_WinTransom_{s}", (3.28, 0.10, 0.065), (s * 3.18, -0.04, 2.52), enamel, col, root, origin_bottom=True, bevel=0.008)
        # Brass diamond transom accents
        for j in range(4):
            cx = s * 3.18 - 1.23 + j * 0.82
            for diag in (-0.68, 0.68):
                make_box(f"BCU_Dia_{s}_{j}_{diag:.1f}", (0.018, 0.024, 0.62), (cx, -0.04, 2.86),
                         brass, col, root, rot=(0, diag, 0), bevel=0.004)
        # Single clean glass pane
        make_box(f"BCU_Glass_{s}", (3.26, 0.022, 2.38), (s * 3.18, -0.04, 0.78), glass_clear, col, root, origin_bottom=True)

        # Fluted emerald entry pilasters + brass plinth & capital moldings + cozy brass wall lanterns
        for px in (s * 1.26, s * 5.06):
            make_box(f"BCU_Pil_{px:.2f}", (0.44, 0.34, 3.60), (px, -0.17, 0.0), enamel, col, root, origin_bottom=True, bevel=0.018)
            for py_z in (0.18, 0.48, 3.12, 3.42):
                make_box(f"BCU_PilCap_{px:.2f}_{py_z:.2f}", (0.56, 0.42, 0.11), (px, -0.18, py_z), enamel_dark, col, root, bevel=0.015)
                make_box(f"BCU_PilTrim_{px:.2f}_{py_z:.2f}", (0.59, 0.44, 0.028), (px, -0.18, py_z + 0.065), brass, col, root, bevel=0.006)
            for fl in (-0.12, -0.04, 0.04, 0.12):
                make_box(f"BCU_PilFl_{px:.2f}_{fl:.2f}", (0.032, 0.045, 2.48), (px + fl, -0.34, 0.56), enamel_dark, col, root, origin_bottom=True, bevel=0.008)
            # Wall lantern sconce on each pilaster!
            make_box(f"BCU_LanBrk_{px:.2f}", (0.14, 0.24, 0.34), (px, -0.40, 2.24), iron, col, root, bevel=0.012)
            make_cyl(f"BCU_LanCap_{px:.2f}", 0.15, 0.05, 0.14, (px, -0.48, 2.43), iron, col, root, segs=6)
            make_cyl(f"BCU_LanGlow_{px:.2f}", 0.10, 0.085, 0.32, (px, -0.48, 2.13), bulb, col, root, segs=12)
            make_cyl(f"BCU_LanBase_{px:.2f}", 0.08, 0.11, 0.07, (px, -0.48, 2.07), brass, col, root, segs=6)

        # Ground-floor wood planter box with brass rim + sculpted multi-petal flowers & trailing ivy!
        make_box(f"BCU_Planter_{s}", (3.32, 0.52, 0.50), (s * 3.18, -0.52, 0.0), enamel, col, root, origin_bottom=True, bevel=0.018)
        make_box(f"BCU_PlanterRim_{s}", (3.40, 0.58, 0.055), (s * 3.18, -0.52, 0.49), brass, col, root, origin_bottom=True, bevel=0.012)
        make_box(f"BCU_PlanterSoil_{s}", (3.18, 0.40, 0.04), (s * 3.18, -0.52, 0.49), soil, col, root, origin_bottom=True)

        # Hinged open double entrance door leaves swung warmly inward 78 degrees!
        door_x = s * 1.04
        hinge = bpy.data.objects.new(f"BCU_Door_{s}", None)
        hinge.location = (door_x, 0.04, 0.14)
        hinge.rotation_euler = (0, 0, s * math.radians(78))
        link_obj(hinge, col, root)
        make_box(f"BCU_DoorLeaf_{s}", (0.94, 0.065, 2.48), (-s * 0.47, 0.0, 0.0), enamel, col, hinge, origin_bottom=True, bevel=0.012)
        make_box(f"BCU_DoorKick_{s}", (0.86, 0.078, 0.28), (-s * 0.47, 0.0, 0.02), brass, col, hinge, origin_bottom=True, bevel=0.004)
        make_box(f"BCU_DoorGlass_{s}", (0.62, 0.026, 1.15), (-s * 0.47, 0.0, 1.08), glass_clear, col, hinge, origin_bottom=True)
        make_cyl(f"BCU_DoorPull_{s}", 0.018, 0.018, 0.34, (-s * 0.80, -0.06, 1.02), brass, col, hinge, segs=12)

        # Interior emerald wainscoting wrapping side walls
        make_box(f"BCU_WainS_{s}", (0.10, d - 0.50, 1.12), (s * (w * 0.5 - 0.20), d * 0.5, 0.14), enamel, col, root, origin_bottom=True, bevel=0.01)
        make_box(f"BCU_WainRailS_{s}", (0.16, d - 0.48, 0.06), (s * (w * 0.5 - 0.20), d * 0.5, 1.26), brass, col, root, origin_bottom=True, bevel=0.01)
        for ri in range(13):
            make_box(f"BCU_WStileS_{s}_{ri}", (0.04, 0.05, 1.04), (s * (w * 0.5 - 0.24), 0.58 + ri * 0.54, 0.18), enamel_dark, col, root, origin_bottom=True, bevel=0.005)

    # Doorway lintel & fanlight transom frame
    make_box("BCU_DoorHead", (2.48, 0.44, 0.22), (0, -0.04, 3.16), enamel, col, root, origin_bottom=True, bevel=0.02)
    make_box("BCU_DoorTransomBox", (2.34, 0.34, 0.62), (0, -0.02, 2.66), enamel, col, root, origin_bottom=True, bevel=0.015)
    make_box("BCU_DoorTransomTrim", (2.38, 0.06, 0.03), (0, -0.20, 2.68), brass, col, root, bevel=0.006)
    make_box("BCU_DoorCornice", (2.68, 0.56, 0.14), (0, -0.10, 3.30), limestone, col, root, origin_bottom=True, bevel=0.02)

    # Curved scalloped striped awning + wrought-iron scroll brackets
    make_curved_awning("BCU_Awning", w + 0.65, (0, -0.16, 0.0), awning_mat, brass, col, root)
    for bx in (-4.8, -1.6, 1.6, 4.8):
        make_box(f"BCU_AwnBrk_{bx}", (0.06, 1.48, 0.06), (bx, -0.82, 3.42), iron, col, root, rot=(0.25, 0, 0), bevel=0.008)
        make_box(f"BCU_AwnStrut_{bx}", (0.05, 1.15, 0.05), (bx, -0.62, 3.14), iron, col, root, rot=(0.56, 0, 0), bevel=0.006)

    # Grand fascia signboard + UV-mapped front face + brass picture lamps
    make_box("BCU_FasciaBox", (w + 0.5, 0.38, 0.90), (0, -0.28, 4.35), enamel_dark, col, root, bevel=0.02)
    for yz in (3.94, 4.76):
        make_box(f"BCU_FasciaMold_{yz}", (w + 0.64, 0.44, 0.12), (0, -0.32, yz), enamel, col, root, bevel=0.015)
        make_box(f"BCU_FasciaGold_{yz}", (w + 0.68, 0.46, 0.028), (0, -0.33, yz), brass, col, root, bevel=0.006)
    make_box("BCU_SignFrame", (6.28, 0.18, 0.94), (0, -0.44, 4.35), brass, col, root, bevel=0.025)
    make_box("BCU_SignFace", (6.12, 0.04, 0.82), (0, -0.52, 4.35), sign_mat, col, root, fit_front_uv=True)
    # Decorative gold side bars flanking sign
    for s in (-1, 1):
        for j in range(3):
            make_box(f"BCU_FasciaBar_{s}_{j}", (1.58 - abs(j - 1) * 0.36, 0.04, 0.024),
                     (s * 4.25, -0.48, 4.35 + (j - 1) * 0.11), brass, col, root, bevel=0.004)
        for lx in (s * 1.9,):
            make_cyl(f"BCU_SignLampArm_{s}", 0.02, 0.02, 0.36, (lx, -0.52, 4.86), brass, col, root, rot=(math.radians(78), 0, 0), segs=8)
            make_cyl(f"BCU_SignLampShade_{s}", 0.11, 0.045, 0.09, (lx, -0.78, 4.84), brass, col, root, rot=(math.radians(-20), 0, 0), segs=12)
            make_sphere(f"BCU_SignLampBulb_{s}", 0.045, (lx, -0.77, 4.80), bulb, col, root, segs=10, rings=8)

    # ===== UPPER STORY FRONT WALL & TERRACOTTA ROOF (hideable cutaway node when looking from ground street into café) =====
    upper = bpy.data.objects.new("BC_UpperRoof", None)
    link_obj(upper, col, root)
    # Front wall with REAL clear window openings overlooking Sunbeam Plaza!
    make_box("BCU_UFrontLow", (w + 0.04, 0.34, 0.68), (0, 0.0, h), apricot, col, upper, origin_bottom=True, bevel=0.02)
    make_box("BCU_UFrontTop", (w + 0.04, 0.34, 0.90), (0, 0.0, h + 2.66), apricot, col, upper, origin_bottom=True, bevel=0.02)
    for px, pw in [(-4.95, 0.72), (-2.85, 0.56), (-0.95, 0.56), (0.95, 0.56), (2.85, 0.56), (4.95, 0.72)]:
        make_box(f"BCU_UFrontPier_{px:.2f}", (pw, 0.34, 2.02), (px, 0.0, h + 0.66), apricot, col, upper, origin_bottom=True, bevel=0.018)
    make_box("BCU_UpperCornice", (w + 0.62, d + 0.62, 0.28), (0, d * 0.5, h + h2 + 0.04), cream, col, upper, bevel=0.03)
    # Carved dentil blocks under upper cornice
    for di in range(18):
        make_box(f"BCU_Dentil_{di}", (0.24, 0.18, 0.16), (-4.76 + di * 0.56, -0.18, h + h2 - 0.16), cream, col, upper, bevel=0.01)

    bm_leaf = bmesh.new()
    bm_stem = bmesh.new()
    bm_bp = bmesh.new()
    bm_bc = bmesh.new()
    bm_bw = bmesh.new()
    for s in (-1, 1):
        make_flower_cluster(bm_leaf, bm_stem, [bm_bp, bm_bc, bm_bw], s * 3.18, -0.52, 0.51, 3.05, 0.52, seed=100 + s)

    for i, dx in enumerate((-3.8, -1.9, 0.0, 1.9, 3.8)):
        # Recessed tall molded window + keystone + dark louvered shutters + CLEAR glass pane!
        make_box(f"BCU_UWSill_{i}", (1.56, 0.32, 0.12), (dx, -0.08, h + 0.66), cream, col, upper, bevel=0.02)
        make_box(f"BCU_UWHead_{i}", (1.56, 0.28, 0.16), (dx, -0.08, h + 2.66), cream, col, upper, bevel=0.02)
        for ex in (-0.70, 0.70):
            make_box(f"BCU_UWJamb_{i}_{ex:.2f}", (0.14, 0.26, 2.02), (dx + ex, -0.08, h + 1.66), cream, col, upper, bevel=0.015)
        make_box(f"BCU_UWKey_{i}", (0.28, 0.30, 0.28), (dx, -0.10, h + 2.74), limestone, col, upper, bevel=0.018)
        make_box(f"BCU_UWGlass_{i}", (1.26, 0.024, 1.90), (dx, -0.08, h + 1.66), glass_clear, col, upper)
        make_box(f"BCU_UWMulV_{i}", (0.06, 0.09, 1.90), (dx, -0.12, h + 1.66), enamel, col, upper, bevel=0.006)
        make_box(f"BCU_UWMulH_{i}", (1.26, 0.09, 0.06), (dx, -0.12, h + 1.78), enamel, col, upper, bevel=0.006)
        for sh in (-1, 1):
            make_box(f"BCU_UWShut_{i}_{sh}", (0.32, 0.06, 1.92), (dx + sh * 0.90, -0.14, h + 1.66), enamel, col, upper, bevel=0.008)
        # Wrought-iron Juliet balcony + flower box overflowing with ivy & blooms!
        make_box(f"BCU_JulBase_{i}", (1.58, 0.36, 0.06), (dx, -0.22, h + 0.62), iron, col, upper, bevel=0.008)
        for ry in (h + 0.68, h + 1.12):
            make_box(f"BCU_JulBar_{i}_{ry:.2f}", (1.58, 0.045, 0.04), (dx, -0.37, ry), iron, col, upper, bevel=0.006)
        for bi in range(-5, 6):
            make_box(f"BCU_JulBal_{i}_{bi}", (0.025, 0.025, 0.48), (dx + bi * 0.145, -0.37, h + 0.89), iron, col, upper)
        make_box(f"BCU_UBox_{i}", (1.42, 0.30, 0.24), (dx, -0.24, h + 0.66), terracotta_pot, col, upper, origin_bottom=True, bevel=0.015)
        make_flower_cluster(bm_leaf, bm_stem, [bm_bp, bm_bc, bm_bw], dx, -0.24, h + 0.88, 1.32, 0.42, seed=200 + i)

    # Terracotta hipped roof with barrel-tile ribs, ridge caps, copper gutter & downspout
    roof_z0 = h + h2 + 0.24
    for i in range(6):
        rw = w + 1.0 - i * 0.46
        rd = d + 1.0 - i * 1.02
        make_box(f"BCU_RoofTier_{i}", (rw, rd, 0.28), (0, d * 0.5, roof_z0 + i * 0.25), terracotta, col, upper, bevel=0.035)
    for rx in range(-12, 13):
        make_cyl(f"BCU_RidgeCap_{rx}", 0.12, 0.12, 0.34, (rx * 0.31, d * 0.5, roof_z0 + 1.40), terracotta, col, upper,
                 segs=10, rot=(0, math.pi * 0.5, 0), origin_bottom=False)
    make_cyl("BCU_Gutter", 0.09, 0.09, w + 1.0, (0, -0.48, h + h2 + 0.08), copper, col, upper, segs=12, rot=(0, math.pi * 0.5, 0), origin_bottom=False)
    make_cyl("BCU_Downspout", 0.055, 0.055, h + h2 + 0.10, (-w * 0.5 - 0.16, -0.26, 0.0), copper, col, root, segs=10)
    make_box("BCU_Chimney", (1.02, 1.02, 2.2), (3.5, 11.4, roof_z0 + 0.55), brick, col, upper, origin_bottom=True, bevel=0.025)
    make_box("BCU_ChimCap", (1.24, 1.24, 0.22), (3.5, 11.4, roof_z0 + 2.75), limestone, col, upper, origin_bottom=True, bevel=0.02)
    for px in (-0.22, 0.22):
        make_cyl(f"BCU_ChimPot_{px}", 0.13, 0.10, 0.42, (3.5 + px, 11.4, roof_z0 + 2.95), terracotta_pot, col, upper, segs=12)

    # ===== SECOND FLOOR SHELL & MEZZANINE LOFT (BC_UpperInterior — ALWAYS visible!) =====
    upper_in = bpy.data.objects.new("BC_UpperInterior", None)
    link_obj(upper_in, col, root)
    make_box("BCU_UWallBack", (w, 0.34, h2), (0, d, h), plaster_in, col, upper_in, origin_bottom=True, bevel=0.025)
    for s in (-1, 1):
        make_box(f"BCU_UWallSide_{s}", (0.34, d, h2), (s * w * 0.5, d * 0.5, h), plaster_in, col, upper_in, origin_bottom=True, bevel=0.025)
        make_box(f"BCU_UWainS_{s}", (0.10, d - 0.50, 1.04), (s * (w * 0.5 - 0.20), d * 0.5, upper_y), enamel, col, upper_in, origin_bottom=True, bevel=0.01)
        make_box(f"BCU_UWainRailS_{s}", (0.16, d - 0.48, 0.055), (s * (w * 0.5 - 0.20), d * 0.5, upper_y + 1.04), brass, col, upper_in, origin_bottom=True, bevel=0.01)
    # Derive staircase & stairwell opening strictly from bloomCafeManifest.json (clear of east wainscoting wall!)
    with open(os.path.join(REPO, "shared", "bloomCafeManifest.json"), "r", encoding="utf-8") as _f:
        _cm = json.load(_f)
    _ox, _oz = _cm["origin"]["x"], _cm["origin"]["z"]
    _st = _cm["stair"]
    _iw = _cm["innerWalls"]
    _st_min_x = _st["minX"] - _ox
    _st_max_x = _st["maxX"] - _ox
    _st_rail_x = _st["railX"] - _ox
    _st_cx = (_st_min_x + _st_max_x) * 0.5
    _st_w = (_st_max_x - _st_min_x) - 0.04
    _st_y0 = _oz - _st["startZ"]
    _st_y1 = _oz - _st["endZ"]
    _st_span = _st_y1 - _st_y0
    _st_mid_y = (_st_y0 + _st_y1) * 0.5
    _east_in = _iw["eastX"] - _ox
    _east_deck_w = (w * 0.5) - _st_rail_x
    _east_deck_cx = _st_rail_x + _east_deck_w * 0.5
    _west_deck_w = _st_rail_x - (-w * 0.5)
    _west_deck_cx = -w * 0.5 + _west_deck_w * 0.5
    # Split 2nd-floor oak deck leaving stairwell void aligned to manifest!
    make_box("BCU_UFloorWest", (_west_deck_w, d, 0.14), (_west_deck_cx, d * 0.5, h), oak_floor, col, upper_in, origin_bottom=True, uv_scale=0.35)
    make_box("BCU_UFloorEastS", (_east_deck_w, _st_y0, 0.14), (_east_deck_cx, _st_y0 * 0.5, h), oak_floor, col, upper_in, origin_bottom=True, uv_scale=0.35)
    make_box("BCU_UFloorEastN", (_east_deck_w, d - _st_y1, 0.14), (_east_deck_cx, (_st_y1 + d) * 0.5, h), oak_floor, col, upper_in, origin_bottom=True, uv_scale=0.35)
    # Coffered ceiling beams on 2nd floor
    make_box("BCU_UCeiling", (w - 0.2, d - 0.2, 0.12), (0, d * 0.5, h + h2 - 0.06), plaster_in, col, upper_in, origin_bottom=True)
    for bi in range(6):
        by = 1.2 + bi * 2.3
        make_box(f"BCU_UBeamX_{bi}", (w - 0.4, 0.16, 0.18), (0, by, h + h2 - 0.16), walnut, col, upper_in, bevel=0.012)
    # Mezzanine walnut & wrought-iron balustrade around west & south of stairwell void (clear of east wainscoting!)
    _sr_len = min(_east_in - 0.03, _st_max_x) - _st_rail_x
    make_box("BCU_RailW_Top", (0.09, _st_span + 0.08, 0.075), (_st_rail_x, _st_mid_y, upper_y + 0.96), walnut, col, upper_in, bevel=0.012)
    make_box("BCU_RailW_Bot", (0.06, _st_span + 0.08, 0.055), (_st_rail_x, _st_mid_y, upper_y + 0.10), iron, col, upper_in, bevel=0.008)
    for bi in range(21):
        make_box(f"BCU_RailW_Bal_{bi}", (0.028, 0.028, 0.88), (_st_rail_x, _st_y0 + bi * (_st_span / 20.0), upper_y + 0.50), iron, col, upper_in)
    make_box("BCU_RailS_Top", (_sr_len, 0.09, 0.075), (_st_rail_x + _sr_len * 0.5, _st_y0, upper_y + 0.96), walnut, col, upper_in, bevel=0.012)
    for bi in range(6):
        make_box(f"BCU_RailS_Bal_{bi}", (0.028, 0.028, 0.88), (_st_rail_x + bi * (_sr_len / 5.0), _st_y0, upper_y + 0.50), iron, col, upper_in)
    for px, py in [(_st_rail_x, _st_y0), (_st_rail_x, _st_y1), (_st_rail_x + _sr_len, _st_y0)]:
        make_box(f"BCU_Newel_{px:.1f}_{py:.1f}", (0.11, 0.11, 1.06), (px, py, upper_y), walnut, col, upper_in, origin_bottom=True, bevel=0.015)
        make_sphere(f"BCU_NewelCap_{px:.1f}_{py:.1f}", 0.075, (px, py, upper_y + 1.12), brass, col, upper_in, segs=12, rings=8)

    # ===== OPEN-RISE WALNUT, IRON & BRASS STAIRCASE (derived from manifest — ZERO wall overlap!) =====
    stair_n = _st["steps"]
    for si in range(stair_n):
        t = (si + 0.5) / stair_n
        ty = _st_y0 + t * _st_span
        tz = 0.14 + (si + 1) * (4.24 / stair_n)
        make_box(f"BCU_StairTread_{si}", (_st_w, 0.39, 0.065), (_st_cx, ty, tz - 0.03), walnut, col, root, bevel=0.012)
        make_box(f"BCU_StairNosing_{si}", (_st_w, 0.035, 0.018), (_st_cx, ty - 0.185, tz + 0.004), brass, col, root, bevel=0.004)
        make_box(f"BCU_StairBal_{si}", (0.028, 0.028, 0.92), (_st_min_x + 0.05, ty, tz + 0.44), iron, col, root)
    slope_len = math.hypot(_st_span, 4.24)
    slope_ang = math.atan2(4.24, _st_span)
    for sx in (_st_min_x + 0.07, _st_max_x - 0.07):
        make_box(f"BCU_StairStr_{sx:.2f}", (0.075, slope_len, 0.20), (sx, _st_mid_y, 2.24), iron, col, root, rot=(slope_ang, 0, 0), bevel=0.01)
    make_cyl("BCU_StairRailW", 0.030, 0.030, slope_len, (_st_min_x + 0.05, _st_mid_y, 3.16), brass, col, root, rot=(-math.pi * 0.5 + slope_ang, 0, 0), origin_bottom=False, segs=12)
    make_cyl("BCU_StairRailE", 0.030, 0.030, slope_len, (_st_max_x - 0.05, _st_mid_y, 3.16), brass, col, root, rot=(-math.pi * 0.5 + slope_ang, 0, 0), origin_bottom=False, segs=12)

    # ===== UNIFIED EXPANDED INTERIOR (10.6 × 14.0m) =====
    make_box("BCU_WainBack", (w - 0.5, 0.12, 1.12), (0, d - 0.20, 0.14), enamel, col, root, origin_bottom=True, bevel=0.01)
    make_box("BCU_WainRailB", (w - 0.48, 0.18, 0.06), (0, d - 0.22, 1.26), brass, col, root, origin_bottom=True, bevel=0.01)
    for ri in range(19):
        make_box(f"BCU_WStileB_{ri}", (0.05, 0.04, 1.04), (-4.86 + ri * 0.54, d - 0.25, 0.18), enamel_dark, col, root, origin_bottom=True, bevel=0.005)

    # Exposed coffered walnut ceiling beams (ground ceiling splits around stairwell void!)
    make_box("BCU_CeilingW", (8.75, d - 0.2, 0.12), (-0.925, d * 0.5, h), plaster_in, col, root, origin_bottom=True)
    make_box("BCU_CeilingES", (1.85, 4.2, 0.12), (4.375, 2.1, h), plaster_in, col, root, origin_bottom=True)
    make_box("BCU_CeilingEN", (1.85, 3.4, 0.12), (4.375, 12.3, h), plaster_in, col, root, origin_bottom=True)
    for bi in range(6):
        by = 0.8 + bi * 2.3
        make_box(f"BCU_BeamX_{bi}", (8.4, 0.18, 0.22), (-0.9, by, h - 0.14), walnut, col, root, bevel=0.015)
        make_box(f"BCU_BeamG_{bi}", (8.36, 0.19, 0.025), (-0.9, by, h - 0.24), brass, col, root, bevel=0.004)
    for bx in (-4.8, -2.7, 0.0, 2.7):
        make_box(f"BCU_BeamY_{bx}", (0.16, d - 0.4, 0.18), (bx, d * 0.5, h - 0.12), walnut, col, root, bevel=0.012)

    # Snug HEAD-style framed hero back-wall menu board + twin brass picture lamps
    make_box("BCU_MenuFrame", (4.16, 0.14, 2.12), (0.0, d - 0.24, 2.76), walnut, col, root, bevel=0.025)
    make_box("BCU_MenuInnerBrass", (3.98, 0.12, 1.96), (0.0, d - 0.27, 2.76), brass, col, root, bevel=0.012)
    make_box("BCU_MenuFace", (3.88, 0.04, 1.86), (0.0, d - 0.32, 2.76), menu_mat, col, root, fit_front_uv=True)
    for lx in (-1.1, 1.1):
        make_cyl(f"BCU_MenuLampArm_{lx}", 0.016, 0.016, 0.28, (lx, d - 0.34, 3.84), brass, col, root, rot=(math.radians(82), 0, 0), segs=8)
        make_cyl(f"BCU_MenuLampHead_{lx}", 0.045, 0.045, 0.48, (lx, d - 0.52, 3.82), brass, col, root, rot=(0, math.pi * 0.5, 0), origin_bottom=False, segs=12)

    # Back-wall walnut shelving spanning full width (exact HEAD positions!)
    for sx in (-3.47, 3.47):
        make_box(f"BCU_ShelfBack_{sx}", (2.64, 0.08, 2.32), (sx, d - 0.22, 2.74), enamel_dark, col, root, bevel=0.01)
        for sd in (-1.26, 1.26):
            make_box(f"BCU_ShelfSide_{sx}_{sd}", (0.12, 0.56, 2.36), (sx + sd, d - 0.46, 2.74), walnut, col, root, bevel=0.012)
        for sz in (1.76, 2.75, 3.78):
            make_box(f"BCU_Shelf_{sx}_{sz}", (2.60, 0.62, 0.09), (sx, d - 0.48, sz), walnut, col, root, bevel=0.012)
            make_box(f"BCU_ShelfTrim_{sx}_{sz}", (2.62, 0.035, 0.03), (sx, d - 0.79, sz), brass, col, root, bevel=0.004)
            make_box(f"BCU_ShelfLed_{sx}_{sz}", (2.38, 0.08, 0.022), (sx, d - 0.68, sz - 0.052), cove_led, col, root)
            if sz < 3.5:
                for j in range(6):
                    cx = sx - 0.95 + j * 0.38
                    ch = 0.34 + ((j * 3 + int(sz)) % 3) * 0.06
                    cmat = [enamel, terracotta_pot, porcelain, enamel_dark][j % 4]
                    make_cyl(f"BCU_Can_{sx}_{sz}_{j}", 0.11, 0.11, ch, (cx, d - 0.52, sz + 0.045), cmat, col, root, segs=14)
                    make_cyl(f"BCU_CanLid_{sx}_{sz}_{j}", 0.12, 0.12, 0.045, (cx, d - 0.52, sz + 0.045 + ch), brass, col, root, segs=14)
                    make_box(f"BCU_CanLbl_{sx}_{sz}_{j}", (0.11, 0.012, 0.12), (cx, d - 0.632, sz + 0.045 + ch * 0.52), cream, col, root)
        make_flower_cluster(bm_leaf, bm_stem, [bm_bp, bm_bc, bm_bw], sx, d - 0.66, 3.82, 2.25, 0.62, seed=400 + int(sx * 10))

    # ===== EXACT HEAD EAST-SIDE FLUTED OAK & HONED MARBLE SERVICE COUNTER (flush beside east wall, snug 1.6m aisle!) =====
    ctr_x, ctr_y = 2.85, 12.0
    make_box("BCU_CtrBody", (3.64, 1.24, 1.06), (ctr_x, ctr_y, 0.14), enamel_dark, col, root, origin_bottom=True, bevel=0.018)
    for fi in range(44):
        fx = ctr_x - 1.74 + fi * 0.08
        make_cyl(f"BCU_Flute_{fi}", 0.032, 0.032, 0.92, (fx, ctr_y - 0.62, 0.21), walnut, col, root, segs=10)
    make_box("BCU_CtrTop", (3.82, 1.42, 0.095), (ctr_x, ctr_y, 1.20), marble, col, root, origin_bottom=True, bevel=0.024)
    make_box("BCU_CtrTrimTop", (3.70, 0.05, 0.045), (ctr_x, ctr_y - 0.65, 1.18), brass, col, root, bevel=0.006)
    make_box("BCU_CtrTrimBot", (3.70, 0.05, 0.048), (ctr_x, ctr_y - 0.65, 0.21), brass, col, root, bevel=0.006)
    make_cyl("BCU_FootRail", 0.026, 0.026, 3.44, (ctr_x, ctr_y - 0.86, 0.30), brass, col, root, rot=(0, math.pi * 0.5, 0), origin_bottom=False, segs=12)
    for bx in (ctr_x - 1.6, ctr_x, ctr_x + 1.6):
        make_box(f"BCU_FootBrk_{bx}", (0.045, 0.26, 0.045), (bx, ctr_y - 0.75, 0.30), brass, col, root, bevel=0.006)

    px0, py0, pz0 = ctr_x - 0.90, ctr_y - 0.05, 1.295
    make_box("BCU_CaseBase", (1.64, 0.86, 0.04), (px0, py0, pz0), brass, col, root, origin_bottom=True, bevel=0.008)
    for s_z in (0.34, 0.64):
        make_box(f"BCU_CaseSh_{s_z}", (1.58, 0.78, 0.022), (px0, py0, pz0 + s_z), marble, col, root, origin_bottom=True, bevel=0.004)
        make_box(f"BCU_CaseShTr_{s_z}", (1.60, 0.80, 0.015), (px0, py0, pz0 + s_z), brass, col, root, origin_bottom=True)
    for cx in (-0.80, 0.80):
        for cy in (-0.41, 0.41):
            make_box(f"BCU_CasePost_{cx}_{cy}", (0.032, 0.032, 0.78), (px0 + cx, py0 + cy, pz0), brass, col, root, origin_bottom=True, bevel=0.005)
    make_box("BCU_CaseTopTrim", (1.64, 0.86, 0.032), (px0, py0, pz0 + 0.78), brass, col, root, origin_bottom=True, bevel=0.006)
    make_box("BCU_CaseGlass", (1.59, 0.81, 0.75), (px0, py0, pz0 + 0.03), glass_case, col, root, origin_bottom=True)
    for j in range(5):
        tx = px0 - 0.62 + j * 0.31
        for ty in (py0 - 0.19, py0 + 0.17):
            make_cyl(f"BCU_Tart_{j}_{ty:.2f}", 0.105, 0.115, 0.068, (tx, ty, pz0 + 0.04), pastry_crust, col, root, segs=16)
            make_cyl(f"BCU_TartCream_{j}_{ty:.2f}", 0.095, 0.095, 0.022, (tx, ty, pz0 + 0.10), cream_fill, col, root, segs=16)
            for bi in range(6):
                ba = bi * math.pi / 3
                make_sphere(f"BCU_Berry_{j}_{ty:.2f}_{bi}", 0.028, (tx + math.cos(ba) * 0.052, ty + math.sin(ba) * 0.052, pz0 + 0.132), berry, col, root, segs=8, rings=6)
            for seg in range(-2, 3):
                r_c = 0.068 - abs(seg) * 0.015
                make_sphere(f"BCU_Crois_{j}_{ty:.2f}_{seg}", r_c, (tx + seg * 0.042, ty + seg * seg * 0.012, pz0 + 0.40),
                            croissant, col, root, segs=10, rings=8, scale=(1.1, 0.82, 0.78))
            make_cyl(f"BCU_LTart_{j}_{ty:.2f}", 0.095, 0.105, 0.055, (tx, ty, pz0 + 0.665), pastry_crust, col, root, segs=16)
            make_cyl(f"BCU_LCurd_{j}_{ty:.2f}", 0.088, 0.088, 0.020, (tx, ty, pz0 + 0.715), lemon_curd, col, root, segs=16)
            make_sphere(f"BCU_LMer_{j}_{ty:.2f}", 0.032, (tx, ty, pz0 + 0.742), cream_fill, col, root, segs=8, rings=6)

    ex, ey, ez = ctr_x + 0.84, ctr_y, 1.295
    make_box("BCU_EspTray", (0.98, 0.64, 0.08), (ex, ey, ez), brass, col, root, origin_bottom=True, bevel=0.014)
    make_box("BCU_EspBody", (0.92, 0.56, 0.54), (ex, ey + 0.04, ez + 0.08), enamel, col, root, origin_bottom=True, bevel=0.035)
    make_box("BCU_EspTrim", (0.94, 0.58, 0.04), (ex, ey + 0.04, ez + 0.60), brass, col, root, origin_bottom=True, bevel=0.012)
    make_box("BCU_EspRail", (0.86, 0.02, 0.08), (ex, ey - 0.22, ez + 0.66), brass, col, root, origin_bottom=True)
    for gx in (-0.24, 0.24):
        make_cyl(f"BCU_EspGrp_{gx}", 0.082, 0.082, 0.14, (ex + gx, ey - 0.26, ez + 0.34), brass, col, root, segs=14)
        make_cyl(f"BCU_EspPF_{gx}", 0.024, 0.020, 0.22, (ex + gx, ey - 0.41, ez + 0.33), walnut, col, root, rot=(math.radians(82), 0, 0), origin_bottom=False, segs=10)
        make_cyl(f"BCU_EspDial_{gx}", 0.042, 0.042, 0.02, (ex + gx * 0.6, ey - 0.25, ez + 0.50), porcelain, col, root, rot=(math.pi * 0.5, 0, 0), origin_bottom=False, segs=12)
    for cx in (-0.26, 0.0, 0.26):
        make_cyl(f"BCU_EspCup_{cx}", 0.056, 0.065, 0.075, (ex + cx, ey + 0.04, ez + 0.635), porcelain, col, root, segs=14)
    make_cyl("BCU_Grinder", 0.12, 0.11, 0.42, (ctr_x + 1.56, ctr_y, ez), enamel_dark, col, root, segs=16)
    make_cyl("BCU_GrinderHop", 0.055, 0.135, 0.24, (ctr_x + 1.56, ctr_y, ez + 0.42), glass_case, col, root, segs=16)
    for sx_b in (ctr_x + 1.72, ctr_x + 1.88):
        make_cyl(f"BCU_Syrup_{sx_b:.2f}", 0.058, 0.058, 0.32, (sx_b, ctr_y + 0.06, ez), enamel, col, root, segs=12)
        make_cyl(f"BCU_SyrupPump_{sx_b:.2f}", 0.018, 0.018, 0.12, (sx_b, ctr_y + 0.06, ez + 0.32), brass, col, root, segs=8)

    # Cozy rugs + sofas helper (fills every rear & loft gap cleanly!)
    rug_burg = make_mat("BU_rug_burgundy", (0.42, 0.16, 0.19), roughness=0.92)
    rug_teal = make_mat("BU_rug_emerald", (0.09, 0.26, 0.23), roughness=0.92)

    def make_rug(tag, rx, ry, rz, rw, rd, rmat, par):
        make_box(f"BCU_RugTrim_{tag}", (rw + 0.14, rd + 0.14, 0.014), (rx, ry, rz + 0.007), brass, col, par)
        make_box(f"BCU_Rug_{tag}", (rw, rd, 0.016), (rx, ry, rz + 0.010), rmat, col, par)

    def make_sofa_nook(tag, sx_n, sy_n, base_z, fab, pil, par):
        for lx in (-0.95, 0.95):
            for ly in (-0.34, 0.34):
                make_cyl(f"BCU_SofaLeg_{tag}_{lx}_{ly}", 0.028, 0.038, 0.10, (sx_n + lx, sy_n + ly, base_z), walnut, col, par, segs=10)
        make_box(f"BCU_SofaBase_{tag}", (2.06, 0.86, 0.28), (sx_n, sy_n, base_z + 0.10), fab, col, par, origin_bottom=True, bevel=0.05, smooth=True)
        for ci in range(4):
            make_box(f"BCU_SofaBack_{tag}_{ci}", (0.49, 0.24, 0.62), (sx_n - 0.735 + ci * 0.49, sy_n + 0.30, base_z + 0.30),
                     fab, col, par, origin_bottom=True, bevel=0.075, smooth=True)
        for arm in (-0.95, 0.95):
            make_box(f"BCU_SofaArm_{tag}_{arm}", (0.20, 0.86, 0.46), (sx_n + arm, sy_n, base_z + 0.14), fab, col, par, origin_bottom=True, bevel=0.06, smooth=True)
        make_box(f"BCU_Pillow_{tag}", (0.36, 0.16, 0.34), (sx_n + 0.56, sy_n + 0.08, base_z + 0.44), pil, col, par, rot=(0.18, 0.0, -0.22), bevel=0.06, smooth=True)
        make_box(f"BCU_NookTop_{tag}", (1.36, 0.72, 0.055), (sx_n, sy_n - 1.18, base_z + 0.42), walnut, col, par, origin_bottom=True, bevel=0.018)
        make_box(f"BCU_NookTrim_{tag}", (1.39, 0.75, 0.018), (sx_n, sy_n - 1.18, base_z + 0.41), brass, col, par, origin_bottom=True)
        for lx in (-0.56, 0.56):
            for ly in (-0.28, 0.28):
                make_cyl(f"BCU_NookLeg_{tag}_{lx}_{ly}", 0.025, 0.025, 0.42, (sx_n + lx, sy_n - 1.18 + ly, base_z), iron, col, par, segs=10)
        for cx_o in (-0.30, 0.30):
            make_cyl(f"BCU_NSauc_{tag}_{cx_o}", 0.09, 0.11, 0.018, (sx_n + cx_o, sy_n - 1.18, base_z + 0.475), porcelain, col, par, segs=14)
            make_cyl(f"BCU_NCup_{tag}_{cx_o}", 0.05, 0.064, 0.068, (sx_n + cx_o, sy_n - 1.18, base_z + 0.49), porcelain, col, par, segs=14)

    # Helper to build a hero Ultra marble/brass table + 2 or 4 snug bentwood chairs + cups/rose + optional pendant
    def make_table_setup(tag, tx, ty, base_z, ceil_z, drop, n_seats, c0, c1, par):
        make_cyl(f"BCU_TBase_{tag}", 0.30, 0.18, 0.08, (tx, ty, base_z), iron, col, par, segs=18)
        make_cyl(f"BCU_TStem_{tag}", 0.048, 0.042, 0.66, (tx, ty, base_z + 0.08), brass, col, par, segs=14)
        make_cyl(f"BCU_TTop_{tag}", 0.59, 0.59, 0.055, (tx, ty, base_z + 0.73), marble, col, par, segs=28)
        make_cyl(f"BCU_TRim_{tag}", 0.605, 0.605, 0.025, (tx, ty, base_z + 0.725), brass, col, par, segs=28)
        for cx_o in (-0.25, 0.25):
            make_cyl(f"BCU_TSauc_{tag}_{cx_o}", 0.095, 0.115, 0.018, (tx + cx_o, ty, base_z + 0.785), porcelain, col, par, segs=16)
            make_cyl(f"BCU_TCup_{tag}_{cx_o}", 0.052, 0.068, 0.072, (tx + cx_o, ty, base_z + 0.802), porcelain, col, par, segs=16)
            make_cyl(f"BCU_TLatte_{tag}_{cx_o}", 0.054, 0.054, 0.012, (tx + cx_o, ty, base_z + 0.862), espresso_col, col, par, segs=14)
        make_cyl(f"BCU_TVase_{tag}", 0.042, 0.026, 0.16, (tx, ty, base_z + 0.785), glass_case, col, par, segs=12)
        make_sphere(f"BCU_TRose_{tag}", 0.042, (tx, ty, base_z + 0.97), bl_pink, col, par, segs=10, rings=8)
        seat_defs = [(-0.58, 0.0, math.pi * 0.5, c0), (0.58, 0.0, -math.pi * 0.5, c1)]
        if n_seats == 4:
            seat_defs += [(0.0, -0.58, math.pi, c1), (0.0, 0.58, 0.0, c0)]
        for ci, (dx, dy, rz, ck) in enumerate(seat_defs):
            make_bentwood_chair(f"BCU_Ch_{tag}_{ci}", (tx + dx, ty + dy, base_z), rz, walnut, ck, brass, col, par)
        if drop > 0:
            make_cyl(f"BCU_PendCord_{tag}", 0.012, 0.012, drop, (tx, ty, ceil_z - drop), iron, col, par, segs=8)
            make_cyl(f"BCU_PendCap_{tag}", 0.085, 0.038, 0.14, (tx, ty, ceil_z - drop - 0.02), brass, col, par, segs=14)
            make_sphere(f"BCU_PendGlobe_{tag}", 0.17, (tx, ty, ceil_z - drop - 0.16), bulb, col, par, segs=16, rings=12)

    # Espresso bar pendant globes
    for pid, px in [("Bar1", ctr_x - 1.15), ("Bar2", ctr_x), ("Bar3", ctr_x + 1.15)]:
        make_cyl(f"BCU_PendCord_{pid}", 0.012, 0.012, 0.96, (px, ctr_y - 0.18, h - 0.96), iron, col, root, segs=8)
        make_cyl(f"BCU_PendCap_{pid}", 0.085, 0.038, 0.14, (px, ctr_y - 0.18, h - 0.98), brass, col, root, segs=14)
        make_sphere(f"BCU_PendGlobe_{pid}", 0.17, (px, ctr_y - 0.18, h - 1.12), bulb, col, root, segs=16, rings=12)

    # Auto-generated from shared/bloomCafeManifest.json (single source of truth for TS, Blender, and collisions!)
    with open(os.path.join(REPO, "shared", "bloomCafeManifest.json"), "r", encoding="utf-8") as _f:
        _cm = json.load(_f)
    _ox, _oz = _cm["origin"]["x"], _cm["origin"]["z"]
    _to_local = lambda wx, wz: (wx - _ox, _oz - wz)
    _mat_map = {"teal": velvet_teal, "coral": velvet_blush, "mustard": enamel}

    # Ground-floor rear-west cozy sofa nook + side console filling the back wall beside the bar!
    make_rug("GRugNook", -3.2, 11.8, 0.14, 3.2, 2.6, rug_burg, root)
    for fx in _cm["groundFixtures"]:
        fx_x, fx_y = _to_local(fx["x"], fx["z"])
        if fx["kind"] == "sofa":
            make_sofa_nook(f"G_{fx['id']}", fx_x, fx_y, 0.14, _mat_map[fx.get("color", "teal")], velvet_blush, root)
        elif fx["kind"] == "console":
            make_box(f"BCU_{fx['id']}", (fx["w"] - 0.07, fx["d"] - 0.07, 0.84), (fx_x, fx_y, 0.14), walnut, col, root, origin_bottom=True, bevel=0.018)
            make_box(f"BCU_{fx['id']}Top", (fx["w"], fx["d"] - 0.02, 0.05), (fx_x, fx_y, 0.98), marble, col, root, origin_bottom=True, bevel=0.01)
            make_flower_cluster(bm_leaf, bm_stem, [bm_bp, bm_bc, bm_bw], fx_x, fx_y, 1.03, fx["w"] - 0.57, 0.25, seed=555)
        elif fx["kind"] == "plant":
            make_potted_ficus(f"BCU_{fx['id']}", (fx_x, fx_y, 0.14), terracotta_pot, soil, bark, leaf_rich, col, root, scale=0.98, seed=11 if fx_x < 0 else 19)

    for s in _cm["groundSetups"]:
        tx, ty = _to_local(s["x"], s["z"])
        make_table_setup(s["id"], tx, ty, 0.14, h, s["drop"], s["seats"], _mat_map[s["colors"][0]], _mat_map[s["colors"][1]], root)

    # ===== DENSE GAP-FREE TOP-FLOOR LOFT (manifest-driven!) =====
    make_rug("UFront", -0.2, 2.2, upper_y, 7.6, 2.8, rug_teal, upper_in)
    make_rug("UMidW", -3.2, 7.4, upper_y, 3.4, 5.4, rug_burg, upper_in)
    make_rug("UMidC", 1.2, 7.4, upper_y, 3.2, 5.6, rug_teal, upper_in)
    make_rug("URear", -1.1, 11.9, upper_y, 6.8, 2.8, rug_burg, upper_in)
    upper_ceil = h + h2 - 0.06
    for s in _cm["upperSetups"]:
        tx, ty = _to_local(s["x"], s["z"])
        make_table_setup(s["id"], tx, ty, upper_y, upper_ceil, s["drop"], s["seats"], _mat_map[s["colors"][0]], _mat_map[s["colors"][1]], upper_in)

    for fx in _cm["upperFixtures"]:
        fx_x, fx_y = _to_local(fx["x"], fx["z"])
        if fx["kind"] == "sofa":
            c_main = velvet_teal if fx.get("color", "teal") == "teal" else velvet_blush
            c_pil = velvet_blush if fx.get("color", "teal") == "teal" else velvet_teal
            make_sofa_nook(f"U_{fx['id']}", fx_x, fx_y, upper_y, c_main, c_pil, upper_in)
        elif fx["kind"] == "bookcase":
            make_box(f"BCU_{fx['id']}", (fx["w"] - 0.05, fx["d"] - 0.06, 2.24), (fx_x, fx_y, upper_y), walnut, col, upper_in, origin_bottom=True, bevel=0.015)
            for sy_b in (0.55, 1.05, 1.55, 2.02):
                make_box(f"BCU_{fx['id']}Sh_{sy_b}", (fx["w"] - 0.15, fx["d"] - 0.08, 0.05), (fx_x, fx_y + 0.01, upper_y + sy_b), brass, col, upper_in)
        elif fx["kind"] == "plant":
            make_potted_ficus(f"BCU_{fx['id']}", (fx_x, fx_y, upper_y), terracotta_pot, soil, bark, leaf_rich, col, upper_in, scale=0.94, seed=41 if fx_x < 0 else 43)

    # Framed wall artworks (both floors — face UV mapped [0..1] facing cleanly inward!)
    for tag, side, y_pos, z_pos, amat, par in [
        ("GL1", -1, 3.8, 2.38, art_l, root),
        ("GL2", -1, 8.8, 2.38, art_r, root),
        ("GR1", 1, 3.2, 2.38, art_r, root),
        ("UL1", -1, 6.8, upper_y + 1.95, art_l, upper_in),
    ]:
        rz = side * math.pi * 0.5
        make_box(f"BCU_ArtFrm_{tag}", (1.38, 0.08, 1.04), (side * (w * 0.5 - 0.22), y_pos, z_pos), brass, col, par, rot=(0, 0, rz), bevel=0.015)
        make_box(f"BCU_ArtCanvas_{tag}", (1.24, 0.04, 0.90), (side * (w * 0.5 - 0.25), y_pos, z_pos), amat, col, par, rot=(0, 0, rz), fit_front_uv=True)

    # Outdoor urn planters
    make_potted_ficus("BCU_OutUrnL", (-5.02, -1.18, 0.08), terracotta_pot, soil, bark, leaf_rich, col, root, scale=0.92, seed=23)
    make_potted_ficus("BCU_OutUrnR", (5.02, -1.18, 0.08), terracotta_pot, soil, bark, leaf_rich, col, root, scale=0.92, seed=31)

    # Finish flower/ivy meshes cleanly
    finish_bmesh("BCU_FoliageLeaves", bm_leaf, leaf_rich, col, root)
    finish_bmesh("BCU_FoliageIvy", bm_stem, leaf_ivy, col, root)
    finish_bmesh("BCU_BloomsPink", bm_bp, bl_pink, col, root)
    finish_bmesh("BCU_BloomsCoral", bm_bc, bl_coral, col, root)
    finish_bmesh("BCU_BloomsCream", bm_bw, bl_cream, col, root)

    # Save editable .blend & export GLB
    blend_path = os.path.join(REPO, "assets", "blender", "interiors", "bloom_cafe_ultra.blend")
    glb_path = os.path.join(REPO, "desktop-assets", "models", "interiors", "bloom_cafe_ultra.glb")
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path, export_format="GLB",
        export_yup=True, export_apply=False, export_texcoords=True, export_normals=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED bloom_cafe_ultra.glb ({os.path.getsize(glb_path)} bytes)")


def build_branching_tree(species: str, height: float, seed: int):
    """Build an authentic branching tree skeleton with ZERO solid blob core + export twig sprig anchors."""
    clear_scene()
    rng = random.Random(seed)
    col = get_col(f"HeroTree_{species}")
    root = bpy.data.objects.new(f"HeroTree_{species}", None)
    link_obj(root, col)

    is_sakura = species == "sakura"
    bark_mat = make_mat(f"HT_bark_{species}", (0.28, 0.19, 0.16) if is_sakura else (0.31, 0.22, 0.16), roughness=0.88)
    bm_wood = bmesh.new()

    # Flared root buttresses gripping ground
    trunk_base_r = height * (0.056 if is_sakura else 0.062)
    for ri in range(5):
        ra = ri * 2 * math.pi / 5 + rng.uniform(-0.28, 0.28)
        r_pts = [
            Vector((math.cos(ra) * trunk_base_r * 0.45, math.sin(ra) * trunk_base_r * 0.45, height * 0.14)),
            Vector((math.cos(ra) * trunk_base_r * 1.45, math.sin(ra) * trunk_base_r * 1.45, height * 0.04)),
            Vector((math.cos(ra) * trunk_base_r * 2.35, math.sin(ra) * trunk_base_r * 2.35, -0.05)),
        ]
        make_tube_path(bm_wood, r_pts, [trunk_base_r * 0.48, trunk_base_r * 0.34, trunk_base_r * 0.16], segs=7)

    # Gently curved organic trunk
    trunk_h = height * (0.44 if is_sakura else 0.48)
    lean_x = rng.uniform(-0.18, 0.18)
    lean_y = rng.uniform(-0.18, 0.18)
    trunk_pts = []
    trunk_r = []
    for k in range(7):
        t = k / 6
        sx = math.sin(t * math.pi * 1.2) * lean_x
        sy = math.cos(t * math.pi) * lean_y - lean_y
        trunk_pts.append(Vector((sx, sy, t * trunk_h)))
        flare = 1.32 if k == 0 else (1.12 if k == 1 else 1.0)
        trunk_r.append(trunk_base_r * flare * (1.0 - t * 0.42))
    make_tube_path(bm_wood, trunk_pts, trunk_r, segs=12)

    sprigs = []  # [gx, gy, gz, yaw, pitch, roll, scale, nx, ny, nz, phase, ao, weight]
    crown_center_b = Vector((0, 0, height * 0.68))

    def record_sprig(pos_b: Vector, out_dir: Vector, scale: float, phase: float, ao: float, weight: float):
        # Convert Blender (x, y, z-up) -> glTF (x, z, -y)
        gx, gy, gz = pos_b.x, pos_b.z, -pos_b.y
        nx, ny, nz = out_dir.x, out_dir.z, -out_dir.y
        ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        nx, ny, nz = nx / ln, ny / ln, nz / ln
        yaw = math.atan2(nx, nz) + rng.uniform(-0.85, 0.85)
        pitch = -math.asin(max(-0.92, min(0.92, ny))) * 0.65 + rng.uniform(-0.45, 0.45)
        roll = rng.uniform(-0.7, 0.7)
        sprigs.append([
            round(gx, 3), round(gy, 3), round(gz, 3),
            round(yaw, 3), round(pitch, 3), round(roll, 3),
            round(scale, 3),
            round(nx, 3), round(ny, 3), round(nz, 3),
            round(phase, 3), round(ao, 3), round(weight, 3)
        ])

    # Primary limbs -> Secondary branches -> Tertiary twigs!
    n_limbs = 6 if is_sakura else 5
    for li in range(n_limbs):
        la = li * (2 * math.pi / n_limbs) + rng.uniform(-0.32, 0.32)
        attach_t = rng.uniform(0.66, 0.99)
        idx = min(len(trunk_pts) - 2, int(attach_t * (len(trunk_pts) - 1)))
        start = trunk_pts[idx].lerp(trunk_pts[idx + 1], rng.uniform(0.1, 0.9))
        limb_len = height * rng.uniform(0.36, 0.50)
        elev = rng.uniform(0.42, 0.78) if is_sakura else rng.uniform(0.55, 0.92)
        dir_l = Vector((math.cos(la) * math.cos(elev), math.sin(la) * math.cos(elev), math.sin(elev)))
        mid = start + dir_l * (limb_len * 0.52) + Vector((rng.uniform(-0.18, 0.18), rng.uniform(-0.18, 0.18), rng.uniform(0.10, 0.30)))
        end = start + dir_l * limb_len + Vector((rng.uniform(-0.22, 0.22), rng.uniform(-0.22, 0.22), rng.uniform(-0.10, 0.28) if is_sakura else rng.uniform(0.08, 0.36)))
        l_r0 = trunk_r[idx] * rng.uniform(0.54, 0.68)
        make_tube_path(bm_wood, [start, mid, end], [l_r0, l_r0 * 0.62, l_r0 * 0.34], segs=8)
        phase_l = li * 1.17 + rng.uniform(0, 1.5)

        n_sec = 4
        for si in range(n_sec):
            st = 0.35 + 0.62 * (si / (n_sec - 1))
            s_start = start.lerp(mid, st * 2) if st < 0.5 else mid.lerp(end, (st - 0.5) * 2)
            sa = la + rng.uniform(-0.95, 0.95)
            s_elev = rng.uniform(0.15, 0.85) if is_sakura else rng.uniform(0.30, 0.95)
            s_len = height * rng.uniform(0.18, 0.30)
            s_dir = Vector((math.cos(sa) * math.cos(s_elev), math.sin(sa) * math.cos(s_elev), math.sin(s_elev)))
            s_mid = s_start + s_dir * (s_len * 0.55) + Vector((0, 0, rng.uniform(0.08, 0.22)))
            s_end = s_start + s_dir * s_len
            sr0 = l_r0 * rng.uniform(0.38, 0.52)
            make_tube_path(bm_wood, [s_start, s_mid, s_end], [sr0, sr0 * 0.56, sr0 * 0.24], segs=6)

            # Tertiary twigs + rich layered sprig clusters!
            n_twigs = 3
            for ti in range(n_twigs):
                tt = 0.38 + 0.62 * (ti / (n_twigs - 1))
                t_start = s_start.lerp(s_mid, tt * 2) if tt < 0.5 else s_mid.lerp(s_end, (tt - 0.5) * 2)
                ta = sa + rng.uniform(-1.1, 1.1)
                t_elev = rng.uniform(-0.08, 0.78) if is_sakura else rng.uniform(0.1, 0.85)
                t_len = height * rng.uniform(0.09, 0.16)
                t_dir = Vector((math.cos(ta) * math.cos(t_elev), math.sin(ta) * math.cos(t_elev), math.sin(t_elev)))
                t_end = t_start + t_dir * t_len
                make_tube_path(bm_wood, [t_start, t_end], [sr0 * 0.32, sr0 * 0.12], segs=5)

                # Attach 5-7 natural overlapping leaf/blossom sprigs directly to each twig!
                count = 7 if is_sakura else 6
                for ci in range(count):
                    ct = rng.uniform(0.3, 1.15)
                    jitter = Vector((rng.uniform(-0.55, 0.55), rng.uniform(-0.55, 0.55), rng.uniform(-0.34, 0.42)))
                    sp = t_start.lerp(t_end, min(1.0, ct)) + jitter * (0.68 if is_sakura else 0.76)
                    out = (sp - crown_center_b)
                    dist_r = out.length
                    out = out.normalized() if dist_r > 1e-3 else Vector((0, 0, 1))
                    # Interior sprigs slightly darker (AO ~0.48), outer sunlit tips bright (AO ~1.0)
                    ao = max(0.45, min(1.0, (dist_r / (height * 0.42))))
                    weight = max(0.25, min(1.0, (sp.z / height)))
                    sc = rng.uniform(0.88, 1.48) if is_sakura else rng.uniform(0.95, 1.56)
                    record_sprig(sp, out, sc, phase_l + si * 0.43 + ti * 0.27, ao, weight)

    # Central crown leader branches (prevents hole right on top of trunk!)
    leader_start = trunk_pts[-1]
    for ci in range(3):
        ca = ci * 2.1 + rng.uniform(-0.3, 0.3)
        c_end = leader_start + Vector((math.cos(ca) * height * 0.16, math.sin(ca) * height * 0.16, height * rng.uniform(0.30, 0.42)))
        c_mid = leader_start.lerp(c_end, 0.5) + Vector((0, 0, 0.18))
        make_tube_path(bm_wood, [leader_start, c_mid, c_end], [trunk_r[-1] * 0.72, trunk_r[-1] * 0.42, trunk_r[-1] * 0.15], segs=7)
        for j in range(14):
            sp = c_mid.lerp(c_end, rng.uniform(0.15, 1.1)) + Vector((rng.uniform(-0.75, 0.75), rng.uniform(-0.75, 0.75), rng.uniform(-0.28, 0.52)))
            out = (sp - crown_center_b).normalized()
            record_sprig(sp, out, rng.uniform(0.96, 1.52), ci * 1.4 + j * 0.12, rng.uniform(0.65, 1.0), 0.92)

    finish_bmesh(f"HT_TrunkBranches_{species}", bm_wood, bark_mat, col, root)

    glb_path = os.path.join(REPO, "web", "public", "models", "vegetation", f"hero_{species}_ultra.glb")
    json_path = os.path.join(REPO, "web", "public", "models", "vegetation", f"hero_{species}_sprigs.json")
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path, export_format="GLB",
        export_yup=True, export_texcoords=True, export_normals=True, export_materials="EXPORT",
    )
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump({"species": species, "height": height, "crownCenter": [0, round(height * 0.68, 2), 0], "sprigs": sprigs}, f)
    print(f"EXPORTED hero_{species}_ultra.glb ({os.path.getsize(glb_path)}B) + {len(sprigs)} sprig anchors")
    return os.path.join(REPO, "assets", "blender", "vegetation", f"hero_{species}_ultra.blend")


if __name__ == "__main__":
    build_bloom_cafe_ultra()
    if not os.environ.get("DATEE_CAFE_ONLY"):
        p_oak = build_branching_tree("oak", 6.2, seed=404)
        bpy.ops.wm.save_as_mainfile(filepath=p_oak)
        p_sak = build_branching_tree("sakura", 5.6, seed=707)
        bpy.ops.wm.save_as_mainfile(filepath=p_sak)
    print("ALL ULTRA BLENDER ASSETS COMPLETE")
