"""Build DateE's 3 real-world-inspired Global Destinations across Low, Full & Ultra tiers.

Modeled after Bloom Café's realism recipe:
  1. True geometry & mesh density scaling (Low ~8k -> Full ~30-45k -> Ultra ~70-110k tris)
  2. Real walk-in open doorway/window cutouts with fully furnished interiors
  3. Clear glazing material slots upgraded to MeshPhysicalMaterial (clearcoat 1.0) in Three.js
  4. Multi-blade folded foliage cards / flower rosettes / drooping spruce bough fans (NO plain icosphere blobs)
  5. Scalloped catenary awnings, barrel roof tiles, carved signage, brass hardware
  6. Foreground hero framing props right along spawn sightline

Tier destinations (strict AGENTS.md hygiene):
  - low  -> DateE & DateE-Desktop web/public/models/destinations/<id>_low.glb
  - full -> DateE & DateE-Desktop web/public/models/destinations/<id>_full.glb
  - ultra -> DateE-Desktop/work/DateE/desktop-assets/models/destinations/<id>_ultra.glb ONLY

Coordinate convention:
  Three.js (x, y_up, z)  <->  Blender (x, -z, y_up)
  Helper p(x, z, y) places every object at exact Three.js coordinates after glTF export.
"""
from __future__ import annotations

import math
import os
import random
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector


WEB_DEST_DIR = r"C:\Users\ffmou\Desktop\plans\DateE\work\DateE\web\public\models\destinations"
DESK_DEST_DIR = r"C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE\web\public\models\destinations"
ULTRA_DEST_DIR = r"C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE\desktop-assets\models\destinations"
BLEND_DIR = r"C:\Users\ffmou\Desktop\plans\DateE-Desktop\work\DateE\desktop-assets\blender"


def p(x: float, z: float, y: float = 0.0) -> Vector:
    return Vector((x, -z, y))


def clear_scene() -> None:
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
    bpy.context.scene.unit_settings.system = "METRIC"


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
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


class Builder:
    """Fast batched bmesh builder keyed by material -> low draw calls, high crisp triangle fidelity!"""

    def __init__(self, col_name: str):
        self.col = bpy.data.collections.new(col_name)
        bpy.context.scene.collection.children.link(self.col)
        self.batches: dict[str, tuple[bmesh.types.BMesh, bpy.types.Material]] = {}
        self.unique_objs: list[bpy.types.Object] = []

    def _bm(self, mat: bpy.types.Material) -> bmesh.types.BMesh:
        if mat.name not in self.batches:
            self.batches[mat.name] = (bmesh.new(), mat)
        return self.batches[mat.name][0]

    def box(
        self, x: float, z: float, y_base: float, w: float, d: float, h: float,
        mat: bpy.types.Material, bevel: float = 0.0, rot_x: float = 0.0, rot_y: float = 0.0, rot_z: float = 0.0,
    ) -> None:
        rot = Euler((rot_x, rot_y, rot_z), "XYZ").to_matrix().to_4x4()
        xf = Matrix.Translation(p(x, z, y_base + h * 0.5)) @ rot @ Matrix.Diagonal((w, d, h, 1.0))
        if bevel > 0.0:
            tmp = bmesh.new()
            bmesh.ops.create_cube(tmp, size=1.0, matrix=Matrix.Diagonal((w, d, h, 1.0)))
            bmesh.ops.bevel(tmp, geom=tmp.edges[:], offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
            bmesh.ops.transform(tmp, matrix=Matrix.Translation(p(x, z, y_base + h * 0.5)) @ rot, verts=tmp.verts[:])
            bm = self._bm(mat)
            me = bpy.data.meshes.new("_tmp")
            tmp.to_mesh(me); tmp.free()
            bm.from_mesh(me); bpy.data.meshes.remove(me)
        else:
            bmesh.ops.create_cube(self._bm(mat), size=1.0, matrix=xf)

    def cyl(
        self, x: float, z: float, y_base: float, r1: float, r2: float, h: float, segs: int,
        mat: bpy.types.Material, rot_x: float = 0.0, rot_y: float = 0.0, rot_z: float = 0.0,
    ) -> None:
        rot = Euler((rot_x, rot_y, rot_z), "XYZ").to_matrix().to_4x4()
        xf = Matrix.Translation(p(x, z, y_base + h * 0.5)) @ rot
        bmesh.ops.create_cone(self._bm(mat), cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h, matrix=xf)

    def dome(
        self, x: float, z: float, y_base: float, r: float, h_scale: float, u_segs: int, v_segs: int,
        mat: bpy.types.Material, hollow_half: bool = False,
    ) -> None:
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=u_segs, v_segments=v_segs, radius=r)
        del_v = [v for v in tmp.verts if v.co.z < -0.02]
        bmesh.ops.delete(tmp, geom=del_v, context="VERTS")
        for v in tmp.verts:
            if v.co.z < 0:
                v.co.z = 0
            v.co.z *= h_scale
        if hollow_half:
            bmesh.ops.reverse_faces(tmp, faces=tmp.faces[:])
        bmesh.ops.transform(tmp, matrix=Matrix.Translation(p(x, z, y_base)), verts=tmp.verts[:])
        me = bpy.data.meshes.new("_tmp")
        tmp.to_mesh(me); tmp.free()
        self._bm(mat).from_mesh(me); bpy.data.meshes.remove(me)

    def torus_ring(
        self, x: float, z: float, y: float, major_r: float, minor_r: float,
        maj_s: int, min_s: int, mat: bpy.types.Material,
    ) -> None:
        bm = self._bm(mat)
        for i in range(maj_s):
            a0 = 2.0 * math.pi * i / maj_s
            a1 = 2.0 * math.pi * (i + 1) / maj_s
            p0 = p(x + math.cos(a0) * major_r, z + math.sin(a0) * major_r, y)
            p1 = p(x + math.cos(a1) * major_r, z + math.sin(a1) * major_r, y)
            mid = (p0 + p1) * 0.5
            vec = p1 - p0
            q = vec.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
            bmesh.ops.create_cone(
                bm, cap_ends=True, segments=min_s, radius1=minor_r, radius2=minor_r,
                depth=vec.length + minor_r * 0.4, matrix=Matrix.Translation(mid) @ q,
            )

    def strut(self, a: Vector, b: Vector, radius: float, segs: int, mat: bpy.types.Material) -> None:
        vec = b - a
        ln = vec.length
        if ln < 1e-4:
            return
        mid = (a + b) * 0.5
        q = vec.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
        bmesh.ops.create_cone(
            self._bm(mat), cap_ends=True, segments=segs, radius1=radius, radius2=radius,
            depth=ln + radius * 0.5, matrix=Matrix.Translation(mid) @ q,
        )

    def leaf_blade(
        self, origin: Vector, yaw: float, pitch: float, length: float, width: float, fold: float,
        mat: bpy.types.Material,
    ) -> None:
        """Folded multi-triangle leaf/petal blade matching Bloom Café window-box craft."""
        bm = self._bm(mat)
        rot = Euler((pitch, 0.0, yaw), "XYZ").to_matrix()
        v0 = bm.verts.new(origin)
        v1 = bm.verts.new(origin + rot @ Vector((-width * 0.5, length * 0.45, fold)))
        v2 = bm.verts.new(origin + rot @ Vector((0.0, length * 0.5, 0.0)))
        v3 = bm.verts.new(origin + rot @ Vector((width * 0.5, length * 0.45, fold)))
        v4 = bm.verts.new(origin + rot @ Vector((0.0, length, -fold * 0.7)))
        bm.faces.new((v0, v2, v1))
        bm.faces.new((v0, v3, v2))
        bm.faces.new((v2, v4, v1))
        bm.faces.new((v2, v3, v4))

    def crag_rock(
        self, x: float, z: float, y_base: float, rx: float, rz: float, h: float,
        u_segs: int, v_segs: int, mat: bpy.types.Material, seed: int, flat_top: float = 0.0,
    ) -> None:
        """Organic stratified granite/basalt boulder (no pillowy spheres or flat cube slabs)."""
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=u_segs, v_segments=v_segs, radius=1.0)
        ph1 = seed * 1.73
        ph2 = seed * 2.91
        for v in tmp.verts:
            vx, vy, vz = v.co.x, v.co.y, v.co.z
            if vz < -0.15:
                vz = -0.15
            # Stratified horizontal rock layers + angular ridge noise
            strata = 0.11 * math.sin(vz * 7.5 + ph1) + 0.06 * math.cos(vz * 13.0 + ph2)
            ridge = 0.16 * math.sin(vx * 3.1 + vy * 2.4 + ph1) * math.cos(vy * 3.7 - vz * 2.2 + ph2)
            chip = 0.09 * math.sin(vx * 6.2 - vy * 5.4 + seed)
            rad_mul = 1.0 + strata + ridge + chip
            vx *= rx * rad_mul
            vy *= rz * rad_mul
            nz = (vz + 0.15) / 1.15
            if flat_top > 0.0 and nz > 1.0 - flat_top:
                nz = (1.0 - flat_top) + (nz - (1.0 - flat_top)) * 0.25
            nz += 0.08 * math.sin(vx * 1.9 + vy * 1.7 + ph2) * nz
            v.co = Vector((vx, vy, max(0.0, nz * h)))
        bmesh.ops.transform(tmp, matrix=Matrix.Translation(p(x, z, y_base)), verts=tmp.verts[:])
        me = bpy.data.meshes.new("_tmp")
        tmp.to_mesh(me); tmp.free()
        self._bm(mat).from_mesh(me); bpy.data.meshes.remove(me)

    def waterfall_ribbon(
        self, cx: float, width: float, z_top: float, y_top: float, z_mid: float, y_mid: float,
        z_bot: float, y_bot: float, segs_u: int, segs_v: int, mat: bpy.types.Material,
    ) -> None:
        """Smooth curved UV-mapped waterfall chute ribbon so GLSL streaks scroll seamlessly down ledges."""
        bm = self._bm(mat)
        uv_layer = bm.loops.layers.uv.verify()
        grid = []
        for iv in range(segs_v + 1):
            t = iv / segs_v
            # Smooth 2-stage parabolic rock-cascade profile with outward lip flare
            if t < 0.45:
                u = t / 0.45
                z = z_top + (z_mid - z_top) * u + 0.14 * math.sin(math.pi * u)
                y = y_top + (y_mid - y_top) * (u * u)
                hw = width * (0.44 + 0.08 * u)
            else:
                u = (t - 0.45) / 0.55
                z = z_mid + (z_bot - z_mid) * u + 0.24 * math.sin(math.pi * u)
                y = y_mid + (y_bot - y_mid) * (u * u)
                hw = width * (0.52 + 0.18 * u)
            row = []
            for iu in range(segs_u + 1):
                tu = iu / segs_u
                lx = cx - hw + tu * hw * 2.0
                ripple = 0.05 * math.sin(tu * math.pi * 5.0) * math.sin(math.pi * t)
                row.append(bm.verts.new(p(lx, z + ripple, y)))
            grid.append(row)
        for iv in range(segs_v):
            for iu in range(segs_u):
                f = bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
                uvs = [
                    (iu / segs_u, iv / segs_v),
                    ((iu + 1) / segs_u, iv / segs_v),
                    ((iu + 1) / segs_u, (iv + 1) / segs_v),
                    (iu / segs_u, (iv + 1) / segs_v),
                ]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv

    def sign_quad(
        self, x: float, z: float, y_base: float, w: float, h: float, facing: str, mat: bpy.types.Material,
    ) -> None:
        """Crisp signboard face with exact [0, 1] UVs so text renders cleanly without tiling."""
        bm = self._bm(mat)
        uv_layer = bm.loops.layers.uv.verify()
        hw = w * 0.5
        if facing == "south":  # faces +Z toward spawn
            pts = [p(x - hw, z, y_base), p(x + hw, z, y_base), p(x + hw, z, y_base + h), p(x - hw, z, y_base + h)]
        elif facing == "west":  # faces -X toward plaza
            pts = [p(x, z - hw, y_base), p(x, z + hw, y_base), p(x, z + hw, y_base + h), p(x, z - hw, y_base + h)]
        else:  # faces +X
            pts = [p(x, z + hw, y_base), p(x, z - hw, y_base), p(x, z - hw, y_base + h), p(x, z + hw, y_base + h)]
        verts = [bm.verts.new(pt) for pt in pts]
        f = bm.faces.new(verts)
        for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            loop[uv_layer].uv = uv

    def rosette(
        self, x: float, z: float, y: float, n_blades: int, radius: float, width: float,
        mat_leaf: bpy.types.Material, mat_bloom: bpy.types.Material | None, seed: int, layers: int = 2,
    ) -> None:
        """Lush multi-layer folded leaf/blossom cluster (zero spiky planes, zero plain icosphere blobs!)."""
        rng = random.Random(seed)
        base = p(x, z, y)
        for li in range(layers):
            lt = li / max(1, layers - 1) if layers > 1 else 0.5
            layer_z = li * radius * 0.28
            layer_r = radius * (1.0 - li * 0.16)
            count = max(5, int(n_blades / layers))
            for i in range(count):
                ang = (2.0 * math.pi * i / count) + li * 0.55 + rng.uniform(-0.24, 0.24)
                pitch = rng.uniform(-0.18 + lt * 0.25, 0.65 + lt * 0.35)
                ln = layer_r * rng.uniform(0.78, 1.18)
                off = Vector((rng.uniform(-0.16, 0.16), rng.uniform(-0.16, 0.16), layer_z + rng.uniform(-0.08, 0.10)))
                use_bloom = mat_bloom is not None and (li > 0 or i % 2 == 0)
                self.leaf_blade(base + off, ang, pitch, ln, width * rng.uniform(0.95, 1.35), ln * 0.16, mat_bloom if use_bloom else mat_leaf)

    def scalloped_awning(
        self, x: float, z: float, y_top: float, w: float, d: float, drop: float,
        mat: bpy.types.Material, segs_u: int, segs_v: int,
    ) -> None:
        """Woven awning with real catenary sag and scalloped front valance (Bloom Café style)."""
        bm = self._bm(mat)
        grid = []
        for iv in range(segs_v + 1):
            tv = iv / segs_v
            row = []
            for iu in range(segs_u + 1):
                tu = iu / segs_u
                lx = x - w * 0.5 + tu * w
                lz = z - d * 0.5 + tv * d
                sag = -0.14 * math.sin(math.pi * tv) - 0.04 * abs(math.sin(tu * math.pi * 8.0))
                ly = y_top - tv * drop + sag
                v = bm.verts.new(p(lx, lz, ly))
                row.append(v)
            grid.append(row)
        uv_layer = bm.loops.layers.uv.verify()
        for iv in range(segs_v):
            for iu in range(segs_u):
                f = bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
                uvs = [(iu / segs_u, iv / segs_v), ((iu + 1) / segs_u, iv / segs_v), ((iu + 1) / segs_u, (iv + 1) / segs_v), (iu / segs_u, (iv + 1) / segs_v)]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv
        # Front scalloped valance strip
        val_row = []
        for iu in range(segs_u + 1):
            tu = iu / segs_u
            scallop = 0.16 * abs(math.sin(tu * math.pi * 8.0))
            val_row.append(bm.verts.new(p(x - w * 0.5 + tu * w, z + d * 0.5, y_top - drop - 0.16 - scallop)))
        for iu in range(segs_u):
            f = bm.faces.new((grid[-1][iu], grid[-1][iu + 1], val_row[iu + 1], val_row[iu]))
            for loop, uv in zip(f.loops, [(iu / segs_u, 0.85), ((iu + 1) / segs_u, 0.85), ((iu + 1) / segs_u, 1.0), (iu / segs_u, 1.0)]):
                loop[uv_layer].uv = uv

    def finish(self, smooth_mats: set[str] | None = None) -> list[bpy.types.Object]:
        objs: list[bpy.types.Object] = []
        smooth_mats = smooth_mats or set()
        for mat_name, (bm, mat) in self.batches.items():
            # Box-project clean UVs for any faces lacking UVs so procedural PBR normal/roughness maps ALWAYS look crisp!
            uv_layer = bm.loops.layers.uv.verify()
            for f in bm.faces:
                has_uv = any(abs(lp[uv_layer].uv.x) > 1e-5 or abs(lp[uv_layer].uv.y) > 1e-5 for lp in f.loops)
                if has_uv:
                    continue
                n = f.normal
                ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
                for lp in f.loops:
                    co = lp.vert.co
                    if az >= ax and az >= ay:
                        lp[uv_layer].uv = (co.x * 0.25, co.y * 0.25)
                    elif ax >= ay:
                        lp[uv_layer].uv = (co.y * 0.25, co.z * 0.25)
                    else:
                        lp[uv_layer].uv = (co.x * 0.25, co.z * 0.25)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            me = bpy.data.meshes.new(f"Mesh_{mat_name}")
            bm.to_mesh(me)
            bm.free()
            use_smooth = mat_name in smooth_mats
            for poly in me.polygons:
                poly.use_smooth = use_smooth
            obj = bpy.data.objects.new(f"Part_{mat_name}", me)
            obj.data.materials.append(mat)
            self.col.objects.link(obj)
            objs.append(obj)
        return objs


def export_tier(place_id: str, tier: str, objs: list[bpy.types.Object]) -> None:
    tri_count = 0
    for o in objs:
        o.select_set(True)
        tri_count += sum(max(0, len(poly.vertices) - 2) for poly in o.data.polygons)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    if tier == "ultra":
        os.makedirs(ULTRA_DEST_DIR, exist_ok=True)
        targets = [os.path.join(ULTRA_DEST_DIR, f"{place_id}_ultra.glb")]
    else:
        os.makedirs(WEB_DEST_DIR, exist_ok=True)
        os.makedirs(DESK_DEST_DIR, exist_ok=True)
        targets = [
            os.path.join(WEB_DEST_DIR, f"{place_id}_{tier}.glb"),
            os.path.join(DESK_DEST_DIR, f"{place_id}_{tier}.glb"),
        ]
    bpy.ops.export_scene.gltf(
        filepath=targets[0], use_selection=True, export_format="GLB",
        export_yup=True, export_apply=True, export_materials="EXPORT",
    )
    with open(targets[0], "rb") as src:
        raw = src.read()
    for t in targets[1:]:
        with open(t, "wb") as dst:
            dst.write(raw)
    print(f"EXPORT {place_id}_{tier}: {tri_count:,} tris | {len(objs)} meshes | {len(raw):,} bytes")


# ---------------------------------------------------------------------------
# 1. SANTORINI CLIFFSIDE TERRACE (Oia, Greece) — Walk-in Chapel + Café Arch
# ---------------------------------------------------------------------------
def build_santorini(tier: str) -> None:
    clear_scene()
    b = Builder("santorini_terrace")
    full = tier in ("full", "ultra")
    ultra = tier == "ultra"
    bev = 0.05 if ultra else (0.03 if full else 0.0)
    segs = 36 if ultra else (24 if full else 12)

    m_white = make_mat("San_Limewash", (0.95, 0.94, 0.91), roughness=0.84)
    m_warm = make_mat("San_LimewashWarm", (0.92, 0.86, 0.79), roughness=0.86)
    m_terra = make_mat("San_Terracotta", (0.76, 0.42, 0.30), roughness=0.78)
    m_flag = make_mat("San_Flagstone", (0.85, 0.81, 0.76), roughness=0.82)
    m_grout = make_mat("San_Grout", (0.64, 0.60, 0.56), roughness=0.92)
    m_cobalt = make_mat("San_CobaltDome", (0.05, 0.24, 0.68), roughness=0.26, metallic=0.08)
    m_blue = make_mat("San_ShutterBlue", (0.08, 0.34, 0.68), roughness=0.48)
    m_brass = make_mat("San_Brass", (0.84, 0.66, 0.30), roughness=0.22, metallic=0.92)
    m_cliff = make_mat("San_VolcanicCliff", (0.24, 0.16, 0.14), roughness=0.95)
    m_ochre = make_mat("San_CliffOchre", (0.46, 0.30, 0.22), roughness=0.92)
    m_sea = make_mat("San_AegeanSea", (0.05, 0.27, 0.50), roughness=0.12, metallic=0.12)
    m_pool = make_mat("San_InfinityPool", (0.09, 0.68, 0.80), roughness=0.08, emission=(0.08, 0.45, 0.58), emission_strength=0.35)
    m_wood = make_mat("San_Driftwood", (0.46, 0.33, 0.23), roughness=0.72)
    m_awning = make_mat("San_Awning", (0.96, 0.94, 0.89), roughness=0.88)
    m_pink = make_mat("San_Bougainvillea", (0.86, 0.12, 0.44), roughness=0.68)
    m_pink_lt = make_mat("San_BougainvilleaLight", (0.96, 0.28, 0.58), roughness=0.64)
    m_leaf = make_mat("San_OliveLeaf", (0.22, 0.40, 0.22), roughness=0.74)
    m_lantern = make_mat("San_WarmLantern", (1.0, 0.80, 0.44), roughness=0.2, emission=(1.0, 0.72, 0.34), emission_strength=4.5)
    m_win = make_mat("San_WindowGlass", (0.82, 0.94, 0.96), roughness=0.05, alpha=0.22)
    m_marble = make_mat("San_Marble", (0.96, 0.96, 0.97), roughness=0.14)
    m_sign = make_mat("San_Sign", (0.08, 0.20, 0.40), roughness=0.45)

    # Volcanic caldera cliff dropped cleanly below deck (-0.42) so zero z-fighting ever leaks through!
    b.box(0, 1.5, -18.5, 30.2, 28.0, 18.08, m_cliff, bevel=0.3 if full else 0.0)
    rng = random.Random(42)
    n_crag = 24 if ultra else (16 if full else 8)
    for i in range(n_crag):
        cx = rng.uniform(-17.0, 17.0)
        cz = rng.uniform(-15.5, -12.6) if i < n_crag * 0.65 else rng.uniform(-9.0, 13.0)
        if i >= n_crag * 0.65:
            cx = -17.4 if i % 2 == 0 else 17.4
        # Keep cliff peaks strictly BELOW upper deck horizon (-0.4 m) for dramatic open Aegean sunset vista!
        ch = rng.uniform(6.0, 10.5)
        y_top = rng.uniform(-3.6, -0.55)
        b.box(cx, cz, y_top - ch, rng.uniform(3.4, 6.2), rng.uniform(2.8, 5.2), ch,
              m_cliff if i % 3 else m_ochre, bevel=0.45 if full else 0.0, rot_z=rng.uniform(-0.4, 0.4))

    # Aegean Sea + distant Oia headland arc + tiny white cliff houses
    b.box(0, -32.0, -18.5, 240.0, 190.0, 0.5, m_sea)
    for idx, (hx, hz, hw, hh) in enumerate([(-42, -78, 46, 11), (34, -84, 52, 12), (76, -74, 34, 10)]):
        b.box(hx, hz, -18.2, hw, 18.0, hh, m_cliff if idx % 2 == 0 else m_ochre, bevel=1.2 if full else 0.0)
    for i in range(14 if ultra else (9 if full else 4)):
        b.box(-56 + i * 3.4, -73.0, -7.5 + (i % 3) * 1.1, 2.2, 1.8, 1.5, m_white)

    # Lower promenade (y=0) & Upper caldera terrace (y=0.6) — seamless Cycladic flagstone deck!
    b.box(0, 8.75, -0.40, 28.6, 11.5, 0.40, m_flag)
    b.box(0, -5.5, -0.40, 28.6, 12.0, 1.00, m_flag)
    # Center walkway limestone runner framing the stair axis cleanly (no random floating squares!)
    if full:
        b.box(0, 8.6, 0.004, 6.2, 10.6, 0.018, m_warm, bevel=0.01 if ultra else 0.0)
        b.box(0, -3.2, 0.604, 6.8, 5.2, 0.018, m_warm, bevel=0.01 if ultra else 0.0)

    # Broad stone steps + carved cheek walls + brass lanterns
    for i in range(8 if ultra else 6):
        n_s = 8 if ultra else 6
        t = (i + 1) / n_s
        b.box(0, 3.0 - (i + 0.5) * (2.5 / n_s), 0.0, 6.8, 2.5 / n_s + 0.04, 0.6 * t, m_warm if i % 2 else m_flag, bevel=0.02 if full else 0.0)
    for sx in (-3.65, 3.65):
        b.box(sx, 1.75, 0.0, 0.55, 2.6, 1.05, m_white, bevel=bev)
        b.box(sx, 2.75, 1.05, 0.36, 0.36, 0.14, m_brass)
        b.cyl(sx, 2.75, 1.19, 0.13, 0.15, 0.34, 10, m_lantern)
        b.cyl(sx, 2.75, 1.53, 0.22, 0.02, 0.14, 10, m_brass)
    b.box(-8.8, 1.75, 0.0, 9.6, 2.5, 0.6, m_white)
    b.box(8.8, 1.75, 0.0, 9.6, 2.5, 0.6, m_white)

    # Perimeter balustrades (carved stone balusters on Full/Ultra!)
    b.box(-9.2, -11.2, 0.6, 9.8, 0.56, 0.90, m_white, bevel=bev)
    b.box(9.2, -11.2, 0.6, 9.8, 0.56, 0.90, m_white, bevel=bev)
    b.box(-9.2, -11.2, 1.50, 9.9, 0.70, 0.09, m_terra)
    b.box(9.2, -11.2, 1.50, 9.9, 0.70, 0.09, m_terra)
    b.box(0, -10.5, 0.6, 9.4, 0.32, 0.28, m_white)
    b.box(-8.5, 14.0, 0.0, 11.4, 0.62, 0.92, m_white, bevel=bev)
    b.box(8.5, 14.0, 0.0, 11.4, 0.62, 0.92, m_white, bevel=bev)
    b.box(-13.9, 1.4, 0.0, 0.62, 25.8, 1.45, m_white, bevel=bev)
    b.box(13.9, 1.4, 0.0, 0.62, 25.8, 1.45, m_white, bevel=bev)
    if full:
        for bx in [-13.2 + i * 0.7 for i in range(12)] + [5.2 + i * 0.7 for i in range(12)]:
            b.cyl(bx, -11.2, 0.85, 0.09, 0.07, 0.65, 8, m_warm)

    # Caldera infinity reflecting pool + coping rim + recessed edge steps
    b.box(0, -6.15, 0.6, 9.3, 0.48, 0.24, m_marble, bevel=0.03 if full else 0.0)
    b.box(-4.48, -8.2, 0.6, 0.48, 4.2, 0.24, m_marble, bevel=0.03 if full else 0.0)
    b.box(4.48, -8.2, 0.6, 0.48, 4.2, 0.24, m_marble, bevel=0.03 if full else 0.0)
    b.box(0, -8.2, 0.62, 8.75, 4.05, 0.14, m_pool)

    # HERO 1: WALK-IN COBALT-BLUE DOMED CYCLADIC CHAPEL (-9.5, -3.8, y=0.6)
    cx, cz, cy = -9.5, -3.8, 0.6
    # True hollow walls with open east arched doorway (z in [-4.75, -2.85] wide open!)
    b.box(cx, cz - 2.95, cy, 6.2, 0.5, 3.65, m_white, bevel=bev)  # N wall
    b.box(cx, cz + 2.95, cy, 6.2, 0.5, 3.65, m_white, bevel=bev)  # S wall
    b.box(cx - 2.85, cz, cy, 0.5, 6.2, 3.65, m_white, bevel=bev)  # W wall
    b.box(cx + 2.85, cz - 1.95, cy, 0.5, 2.2, 3.65, m_white, bevel=bev)  # E-N pier
    b.box(cx + 2.85, cz + 1.95, cy, 0.5, 2.2, 3.65, m_white, bevel=bev)  # E-S pier
    b.box(cx + 2.85, cz, cy + 2.55, 0.5, 2.1, 1.10, m_white, bevel=bev)  # lintel above door
    # Vaulted ceiling slab + interior floor mosaic
    b.box(cx, cz, cy + 3.62, 6.3, 6.3, 0.24, m_warm, bevel=0.04 if full else 0.0)
    b.box(cx, cz, cy + 0.01, 5.4, 5.4, 0.04, m_marble)
    # Interior altar, glowing votive candles, chandelier!
    b.box(cx - 1.9, cz, cy + 0.04, 0.9, 1.8, 0.98, m_marble, bevel=0.03 if full else 0.0)
    b.box(cx - 1.9, cz, cy + 1.02, 0.96, 1.86, 0.06, m_blue)
    for vc_z in (-0.55, -0.25, 0.0, 0.25, 0.55):
        b.cyl(cx - 1.85, cz + vc_z, cy + 1.08, 0.04, 0.04, 0.24, 8, m_white)
        b.cyl(cx - 1.85, cz + vc_z, cy + 1.32, 0.03, 0.01, 0.09, 6, m_lantern)
    # Hanging brass nave chandelier
    b.cyl(cx, cz, cy + 2.65, 0.025, 0.025, 1.0, 8, m_brass)
    b.torus_ring(cx, cz, cy + 2.65, 0.65, 0.04, 16, 6, m_brass)
    for ang in range(0, 360, 60):
        rad = math.radians(ang)
        b.cyl(cx + math.cos(rad) * 0.65, cz + math.sin(rad) * 0.65, cy + 2.68, 0.06, 0.06, 0.16, 8, m_lantern)
    # Door jamb arch voussoirs around open chapel doorway
    if full:
        for i in range(9):
            a = math.pi * i / 8.0
            b.box(cx + 3.06, cz + math.cos(a) * 0.98, cy + 2.28 + math.sin(a) * 0.35, 0.2, 0.24, 0.22, m_blue, rot_x=a)
    # Drum + clear glass windows + cobalt ceramic dome + cross + belfry
    b.cyl(cx, cz, cy + 3.78, 2.08, 2.02, 1.35, segs, m_white)
    for ang in range(0, 360, 45 if ultra else 60):
        rad = math.radians(ang)
        b.box(cx + math.cos(rad) * 2.03, cz + math.sin(rad) * 2.03, cy + 4.12, 0.14, 0.32, 0.58, m_win, rot_z=-rad)
    b.cyl(cx, cz, cy + 5.05, 2.18, 2.18, 0.18, segs, m_white)
    b.dome(cx, cz, cy + 5.14, 2.10, 1.06, segs, 18 if ultra else 12, m_cobalt)
    b.cyl(cx, cz, cy + 7.28, 0.36, 0.34, 0.36, 12, m_white)
    b.box(cx, cz, cy + 7.58, 0.12, 0.12, 1.08, m_brass)
    b.box(cx, cz, cy + 8.08, 0.68, 0.12, 0.12, m_brass)
    # Cycladic Bell Gable facing east
    b.box(cx + 2.82, cz, cy + 3.78, 0.52, 2.95, 2.15, m_white, bevel=bev)
    b.dome(cx + 2.82, cz, cy + 5.9, 1.08, 0.72, 18, 10, m_white)
    for bz in (-0.78, 0.0, 0.78):
        b.box(cx + 2.88, cz + bz, cy + 4.25, 0.45, 0.52, 0.88, m_blue)
        b.cyl(cx + 2.94, cz + bz, cy + 4.44, 0.17, 0.08, 0.36, 10, m_brass)

    # HERO 2: WALK-IN SUNSET CAFÉ ARCH & TIERED VILLA (East: x=10.2, z=4.2, y=0)
    vx, vz = 10.2, 4.2
    b.box(vx, vz - 3.35, 0.0, 6.2, 0.5, 4.05, m_white, bevel=bev)  # N wall
    b.box(vx, vz + 3.35, 0.0, 6.2, 0.5, 4.05, m_white, bevel=bev)  # S wall
    b.box(vx + 2.85, vz, 0.0, 0.5, 7.2, 4.05, m_white, bevel=bev)  # E back wall
    b.box(vx - 2.85, vz - 2.25, 0.0, 0.5, 2.3, 4.05, m_white, bevel=bev)  # W-N pier
    b.box(vx - 2.85, vz + 2.25, 0.0, 0.5, 2.3, 4.05, m_white, bevel=bev)  # W-S pier
    b.box(vx - 2.85, vz, 2.75, 0.5, 2.4, 1.30, m_white, bevel=bev)  # arch lintel
    b.box(vx, vz, 4.02, 6.3, 7.2, 0.24, m_warm)
    # Furnished Sunset Café interior (marble bar, espresso machine, wine shelves, brass pendants!)
    b.box(vx, vz, 0.01, 5.5, 6.3, 0.04, m_flag)
    b.box(vx + 1.4, vz, 0.05, 0.9, 3.8, 0.98, m_wood, bevel=0.02 if full else 0.0)
    b.box(vx + 1.4, vz, 1.03, 1.02, 3.92, 0.08, m_marble)
    # Brass espresso machine + cups / bottles on bar
    b.box(vx + 1.35, vz - 0.9, 1.11, 0.45, 0.62, 0.42, m_brass, bevel=0.03 if full else 0.0)
    b.cyl(vx + 1.35, vz + 0.5, 1.11, 0.06, 0.06, 0.34, 8, m_blue)
    b.cyl(vx + 1.35, vz + 0.8, 1.11, 0.055, 0.055, 0.30, 8, m_terra)
    if ultra:
        for wy in (1.65, 2.25, 2.85):
            b.box(vx + 2.42, vz, wy, 0.32, 3.4, 0.06, m_wood)
            for wz in (-1.2, -0.7, -0.2, 0.3, 0.8, 1.3):
                b.cyl(vx + 2.42, vz + wz, wy + 0.06, 0.055, 0.03, 0.28, 8, m_blue if int(wz * 10) % 2 else m_terra)
    for pz in (-1.0, 0.0, 1.0):
        b.cyl(vx + 0.8, vz + pz, 2.85, 0.02, 0.02, 1.2, 6, m_brass)
        b.cyl(vx + 0.8, vz + pz, 2.65, 0.16, 0.05, 0.24, 10, m_lantern)
    # Signboard above café arch with crisp exact UVs
    b.box(vx - 3.16, vz, 2.88, 0.08, 2.0, 0.78, m_wood)
    b.sign_quad(vx - 3.21, vz, 2.91, 1.92, 0.72, "west", m_sign)
    # Tiered upper cave villa + dome vault + balcony
    b.box(vx + 0.4, vz + 0.4, 4.24, 4.4, 4.6, 2.5, m_warm, bevel=bev)
    b.dome(vx + 0.4, vz + 0.4, 6.72, 2.1, 0.42, 20 if full else 10, 8, m_white)
    b.box(vx - 2.1, vz + 0.4, 4.24, 0.24, 4.6, 0.9, m_white)
    # West Lower Villa (-10.5, 6.8) with scalloped striped canvas awning
    b.box(-10.5, 6.8, 0.0, 5.6, 5.8, 3.8, m_warm, bevel=bev)
    b.box(-10.8, 7.2, 3.8, 3.8, 3.6, 2.2, m_white, bevel=bev)
    b.box(-7.62, 6.8, 0.0, 0.16, 1.35, 2.35, m_blue)
    b.box(-7.62, 4.9, 1.35, 0.14, 0.95, 1.25, m_win)
    b.box(-8.86, 7.2, 4.25, 0.14, 0.85, 1.15, m_win)
    # Shuttered blue window trims flanking VillaW
    for sz in (4.3, 5.5):
        b.box(-7.56, sz, 1.35, 0.08, 0.24, 1.25, m_blue)

    # EAST PERGOLA LOUNGE (x in [6.5, 11.5], z in [-6.8, -2.2]) with BLOOM-STYLE SCALLOPED AWNING!
    py = 0.6
    for px in (6.5, 11.5):
        for pz in (-2.2, -6.8):
            b.box(px, pz, py, 0.48, 0.48, 2.95, m_white, bevel=bev)
            b.box(px, pz, py + 2.95, 0.62, 0.62, 0.12, m_warm)
    for pz in (-2.2, -6.8):
        b.box(9.0, pz, py + 3.05, 5.8, 0.26, 0.22, m_wood)
    for px in (6.5, 11.5):
        b.box(px, -4.5, py + 3.05, 0.26, 5.4, 0.22, m_wood)
    for i in range(13 if ultra else (9 if full else 5)):
        n_sl = 13 if ultra else (9 if full else 5)
        b.box(6.3 + i * (5.4 / max(1, n_sl - 1)), -4.5, py + 3.24, 0.14, 5.5, 0.11, m_wood)
    b.scalloped_awning(9.0, -4.5, py + 3.38, 5.1, 4.6, 0.28, m_awning, 24 if ultra else (16 if full else 8), 8 if full else 3)
    # Marble bistro tables + wrought-iron chairs + cups/candles
    for tz in (-3.5, -5.7):
        b.cyl(9.0, tz, py, 0.34, 0.08, 0.72, 14, m_brass)
        b.cyl(9.0, tz, py + 0.72, 0.56, 0.56, 0.06, 20 if full else 10, m_marble)
        b.cyl(9.0, tz, py + 0.78, 0.07, 0.07, 0.18, 8, m_lantern)
        if full:
            b.cyl(8.75, tz + 0.18, py + 0.78, 0.05, 0.04, 0.09, 8, m_white)
            b.cyl(9.25, tz - 0.18, py + 0.78, 0.05, 0.04, 0.09, 8, m_white)
        for ch_x in (8.15, 9.85):
            b.box(ch_x, tz, py + 0.42, 0.42, 0.42, 0.06, m_blue, bevel=0.02 if ultra else 0.0)
            b.box(ch_x + (-0.18 if ch_x < 9 else 0.18), tz, py + 0.48, 0.06, 0.42, 0.48, m_blue)
            for lx in (-0.16, 0.16):
                for lz in (-0.16, 0.16):
                    b.box(ch_x + lx, tz + lz, py, 0.045, 0.045, 0.42, m_brass)

    # FOREGROUND HERO FRAMING: Terracotta amphorae + LUSH multi-layer bougainvillea cascades!
    planters = [(-5.8, 10.6, 0.0), (5.8, 10.6, 0.0), (-5.4, 3.8, 0.0), (5.6, 3.8, 0.0), (-6.2, -7.8, 0.6), (6.0, -7.8, 0.6)]
    n_blades = 54 if ultra else (36 if full else 14)
    for i, (px, pz, py0) in enumerate(planters):
        b.cyl(px, pz, py0, 0.28, 0.42, 0.68, 14 if full else 8, m_terra)
        b.cyl(px, pz, py0 + 0.68, 0.46, 0.42, 0.10, 14 if full else 8, m_terra)
        b.rosette(px, pz, py0 + 0.78, n_blades, 0.64, 0.30, m_leaf, m_pink if i % 2 else m_pink_lt, 100 + i, layers=3 if full else 2)
    # Cascading bougainvillea draped abundantly over pergola & villa eaves
    for i, (bx, bz, by0) in enumerate([(7.1, 1.5, 4.0), (7.1, 6.2, 4.05), (6.5, -2.2, 3.82), (6.5, -6.8, 3.82), (-7.4, 5.2, 3.88), (-6.4, -2.0, 4.2), (9.0, -2.2, 3.82), (6.5, -4.5, 3.82)]):
        b.rosette(bx, bz, by0, n_blades, 0.86, 0.36, m_leaf, m_pink_lt if i % 2 else m_pink, 200 + i, layers=3 if full else 2)
    # Cafe menu easel board in foreground left with exact 2:1 aspect sign cleanly in front of legs
    b.box(-4.2, 9.13, 0.0, 0.06, 0.06, 1.22, m_wood, rot_x=0.10)
    b.box(-3.5, 9.13, 0.0, 0.06, 0.06, 1.22, m_wood, rot_x=0.10)
    b.box(-3.85, 9.22, 0.56, 1.12, 0.07, 0.62, m_wood)
    b.sign_quad(-3.85, 9.265, 0.59, 1.04, 0.54, "south", m_sign)

    objs = b.finish(smooth_mats={"San_CobaltDome", "San_Limewash", "San_LimewashWarm", "San_Marble", "San_Brass"})
    if tier == "full":
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "santorini_terrace_v2.blend"))
    export_tier("santorini_terrace", tier, objs)


# ---------------------------------------------------------------------------
# 2. LAPLAND AURORA GLASS IGLOOS — Walk-in Hearth Lodge + Clear Domes
# ---------------------------------------------------------------------------
def build_aurora(tier: str) -> None:
    clear_scene()
    b = Builder("aurora_igloos")
    full = tier in ("full", "ultra")
    ultra = tier == "ultra"
    bev = 0.04 if ultra else (0.02 if full else 0.0)
    segs = 26 if ultra else (18 if full else 10)

    m_snow = make_mat("Aur_Snow", (0.87, 0.93, 0.98), roughness=0.72)
    m_drift = make_mat("Aur_SnowDrift", (0.81, 0.89, 0.96), roughness=0.78)
    m_kelo = make_mat("Aur_KeloPine", (0.43, 0.42, 0.41), roughness=0.88)
    m_dark = make_mat("Aur_DarkTimber", (0.20, 0.13, 0.09), roughness=0.78)
    m_warm = make_mat("Aur_WarmCedar", (0.58, 0.38, 0.21), roughness=0.62)
    m_mul = make_mat("Aur_Mullion", (0.14, 0.16, 0.20), roughness=0.42, metallic=0.55)
    m_linen = make_mat("Aur_Duvet", (0.95, 0.91, 0.84), roughness=0.92)
    m_pine = make_mat("Aur_Spruce", (0.09, 0.22, 0.15), roughness=0.86)
    m_stone = make_mat("Aur_Stone", (0.33, 0.35, 0.39), roughness=0.90)
    m_brass = make_mat("Aur_Brass", (0.85, 0.67, 0.30), roughness=0.22, metallic=0.92)
    m_glass = make_mat("Aur_ThermalGlass", (1.0, 0.82, 0.52), roughness=0.06, emission=(1.0, 0.68, 0.28), emission_strength=0.45, alpha=0.34)
    m_amber = make_mat("Aur_AmberGlow", (1.0, 0.72, 0.32), roughness=0.3, emission=(1.0, 0.66, 0.22), emission_strength=2.6)
    m_lamp = make_mat("Aur_LampCore", (1.0, 0.88, 0.62), roughness=0.15, emission=(1.0, 0.80, 0.38), emission_strength=5.2)
    m_ember = make_mat("Aur_Ember", (1.0, 0.36, 0.08), roughness=0.4, emission=(1.0, 0.38, 0.08), emission_strength=6.2)
    m_sign = make_mat("Aur_Sign", (0.10, 0.15, 0.22), roughness=0.45)

    # Wide snow valley floor + sculpted drifts
    b.box(0, 0, -0.5, 96.0, 96.0, 0.5, m_snow)
    rng = random.Random(108)
    for i in range(20 if ultra else (14 if full else 6)):
        ang = 2.0 * math.pi * i / (20 if ultra else (14 if full else 6))
        rr = rng.uniform(17.5, 22.5)
        b.dome(math.cos(ang) * rr, math.sin(ang) * rr, -0.2, rng.uniform(3.2, 5.2), rng.uniform(0.3, 0.55), 14 if full else 8, 6, m_drift)

    # Beveled timber boardwalk cross-spine + central circular firepit deck
    b.box(0, 1.75, 0.0, 4.0, 23.5, 0.13, m_dark)
    b.box(0, 0.0, 0.0, 24.0, 3.2, 0.13, m_dark)
    if full:
        n_pl = 60 if ultra else 42
        for i in range(n_pl):
            pz = -9.8 + i * (23.0 / n_pl)
            b.box(0, pz, 0.13, 3.84, (23.0 / n_pl) - 0.06, 0.032, m_warm, bevel=0.008 if ultra else 0.0)
        for i in range(n_pl):
            px = -11.6 + i * (23.2 / n_pl)
            b.box(px, 0.0, 0.13, (23.2 / n_pl) - 0.06, 3.04, 0.032, m_warm, bevel=0.008 if ultra else 0.0)
    else:
        b.box(0, 1.75, 0.13, 3.85, 23.4, 0.03, m_warm)
        b.box(0, 0.0, 0.13, 23.8, 3.05, 0.03, m_warm)
    b.cyl(0, -1.5, 0.0, 4.6, 4.6, 0.16, segs, m_warm)

    # Copper-capped boardwalk bollard lamps
    for bz in (10.5, 6.5, 2.8, -6.4, -8.8):
        for bx in (-2.15, 2.15):
            b.box(bx, bz, 0.0, 0.16, 0.16, 0.85, m_dark)
            b.box(bx, bz, 0.62, 0.19, 0.19, 0.16, m_lamp)
            b.box(bx, bz, 0.78, 0.24, 0.24, 0.06, m_brass)

    # Central stone firepit ring + crossed firewood logs + layered flames + slatted benches
    n_st = 16 if ultra else (12 if full else 8)
    for i in range(n_st):
        ang = 2.0 * math.pi * i / n_st
        b.box(math.cos(ang) * 0.92, -1.5 + math.sin(ang) * 0.92, 0.15, 0.42, 0.34, 0.46, m_stone, bevel=0.05 if full else 0.0, rot_z=-ang)
    b.cyl(0, -1.5, 0.16, 0.72, 0.65, 0.18, 12, m_ember)
    for ang in (0.2, 1.25, 2.3):
        dx, dz = math.cos(ang) * 0.46, math.sin(ang) * 0.46
        b.strut(p(-dx, -1.5 - dz, 0.24), p(dx, -1.5 + dz, 0.52), 0.08, 8, m_dark)
    b.cyl(0, -1.5, 0.38, 0.42, 0.04, 0.92, 10, m_ember)
    b.cyl(0, -1.5, 0.42, 0.24, 0.03, 0.68, 10, m_lamp)
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        bx, bz = math.cos(ang) * 3.1, -1.5 + math.sin(ang) * 3.1
        rot = -ang + math.pi * 0.5
        b.box(bx, bz, 0.46, 1.54, 0.48, 0.08, m_warm, rot_z=rot)
        b.box(bx - math.sin(ang) * 0.52, bz + math.cos(ang) * 0.52, 0.16, 0.14, 0.42, 0.30, m_dark, rot_z=rot)
        b.box(bx + math.sin(ang) * 0.52, bz - math.cos(ang) * 0.52, 0.16, 0.14, 0.42, 0.30, m_dark, rot_z=rot)

    # 4 GEODESIC THERMAL GLASS IGLOOS with fully furnished visible bedrooms!
    igloo_specs = [(-7.8, -5.8, 2.75), (7.8, -5.8, 2.75), (-11.0, 4.2, 2.55), (11.0, 4.2, 2.55)]
    for cx, cz, r in igloo_specs:
        b.cyl(cx, cz, 0.0, r + 0.25, r + 0.18, 0.42, segs, m_dark)
        b.cyl(cx, cz, 0.42, r - 0.08, r - 0.08, 0.08, segs, m_warm)
        # Furnished bed platform + headboard + layered duvet + pillows + bedside lamps
        b.box(cx, cz - 0.2, 0.50, r * 0.84, r * 0.94, 0.30, m_dark)
        b.box(cx, cz - 0.62, 0.50, r * 0.88, 0.14, 0.88, m_warm)
        b.box(cx, cz - 0.14, 0.80, r * 0.78, r * 0.86, 0.26, m_linen, bevel=0.06 if full else 0.0)
        b.box(cx - r * 0.18, cz - 0.48, 1.05, r * 0.30, 0.38, 0.16, m_amber)
        b.box(cx + r * 0.18, cz - 0.48, 1.05, r * 0.30, 0.38, 0.16, m_amber)
        if full:
            for side in (-1, 1):
                b.box(cx + side * r * 0.56, cz - 0.48, 0.50, 0.38, 0.38, 0.46, m_dark)
                b.cyl(cx + side * r * 0.56, cz - 0.48, 0.96, 0.11, 0.08, 0.22, 8, m_lamp)
        b.dome(cx, cz, r * 0.78, 0.20, 1.0, 10, 6, m_lamp)
        b.dome(cx, cz, 0.42, r, 0.92, segs, 12 if ultra else (10 if full else 6), m_glass)
        # Geodesic strut ribs & rings
        ribs = 14 if ultra else (10 if full else 6)
        r_steps = 12 if ultra else (8 if full else 5)
        for ri in range(ribs):
            ang = 2.0 * math.pi * ri / ribs
            pts = [p(cx + math.cos(ang) * (r + 0.04) * math.cos(math.pi * 0.5 * s / r_steps),
                     cz + math.sin(ang) * (r + 0.04) * math.cos(math.pi * 0.5 * s / r_steps),
                     0.42 + (r * 0.92 + 0.04) * math.sin(math.pi * 0.5 * s / r_steps)) for s in range(r_steps + 1)]
            for s in range(r_steps):
                b.strut(pts[s], pts[s + 1], 0.035 if full else 0.04, 6, m_mul)
        for deg in ((18, 36, 56, 74) if ultra else (24, 52) if full else (38,)):
            phi = math.radians(deg)
            b.torus_ring(cx, cz, 0.42 + (r * 0.92 + 0.04) * math.sin(phi), (r + 0.04) * math.cos(phi), 0.035, segs, 6, m_mul)
        # Kelo vestibule porch facing firepit with door window & brass handle
        dx, dz = -cx, -1.5 - cz
        dist = math.hypot(dx, dz) or 1.0
        ux, uz = dx / dist, dz / dist
        yaw = math.atan2(-ux, uz)
        vx, vz = cx + ux * (r * 0.96), cz + uz * (r * 0.96)
        b.box(vx, vz, 0.0, 1.4, 1.3, 2.05, m_kelo, rot_z=yaw)
        b.box(vx + ux * 0.62, vz + uz * 0.62, 0.12, 0.86, 0.12, 1.72, m_dark, rot_z=yaw)
        b.box(vx + ux * 0.66, vz + uz * 0.66, 1.18, 0.42, 0.10, 0.48, m_amber, rot_z=yaw)
        b.box(vx, vz, 2.05, 1.70, 1.60, 0.28, m_snow, rot_z=yaw)

    # HERO WALK-IN KELO-PINE RECEPTION LODGE (0, -11.6) — open front doorway + furnished hearth!
    b.box(0, -11.6, 0.0, 10.6, 4.6, 0.36, m_stone)
    # Hollow walls with open front door x in [-1.1, 1.1]
    b.box(0, -13.65, 0.36, 10.2, 0.5, 2.9, m_kelo, bevel=bev)  # N back wall
    b.box(-4.95, -11.6, 0.36, 0.5, 4.5, 2.9, m_kelo, bevel=bev)  # W wall
    b.box(4.95, -11.6, 0.36, 0.5, 4.5, 2.9, m_kelo, bevel=bev)  # E wall
    b.box(-3.05, -9.55, 0.36, 4.0, 0.5, 2.9, m_kelo, bevel=bev)  # F-L
    b.box(3.05, -9.55, 0.36, 4.0, 0.5, 2.9, m_kelo, bevel=bev)  # F-R
    b.box(0, -9.55, 2.65, 2.3, 0.5, 0.62, m_kelo, bevel=bev)  # lintel
    # Stacked round Kelo log horizontal courses on front facade (exact world endpoints via strut!)
    if full:
        for ly in [0.55 + k * 0.30 for k in range(9)]:
            b.strut(p(-5.05, -9.28, ly), p(-1.05, -9.28, ly), 0.12, 8, m_kelo)
            b.strut(p(1.05, -9.28, ly), p(5.05, -9.28, ly), 0.12, 8, m_kelo)
    # Tall clear windows on front lodge walls + glowing sign
    for wx in (-3.2, -1.8, 1.8, 3.2):
        b.box(wx, -9.32, 1.05, 1.05, 0.10, 1.45, m_glass)
        b.box(wx, -9.26, 1.75, 1.10, 0.14, 0.08, m_dark)
    b.box(0, -9.24, 2.75, 2.2, 0.08, 0.68, m_dark)
    b.sign_quad(0, -9.19, 2.78, 2.1, 0.62, "south", m_sign)
    # Cozy furnished interior: stone hearth fireplace, leather armchairs, hot cocoa bar, brass mugs, chandelier!
    b.box(0, -11.6, 0.37, 9.5, 3.9, 0.04, m_warm)
    b.box(0, -13.05, 0.40, 1.9, 0.85, 2.35, m_stone, bevel=0.04 if full else 0.0)
    b.box(0, -12.62, 0.56, 1.05, 0.32, 0.90, m_ember)
    b.box(0, -12.92, 2.75, 2.25, 1.1, 0.14, m_warm)
    b.box(-3.3, -11.5, 0.40, 1.75, 0.72, 0.98, m_dark)
    b.box(-3.3, -11.5, 1.38, 1.85, 0.80, 0.08, m_warm)
    for mx in (-3.7, -3.3, -2.9):
        b.cyl(mx, -11.5, 1.46, 0.06, 0.06, 0.14, 8, m_brass)
    for cx in (-1.4, 1.4):
        b.box(cx, -11.4, 0.40, 0.85, 0.82, 0.58, m_dark, bevel=0.04 if full else 0.0)
        b.box(cx, -11.4, 0.98, 0.85, 0.82, 0.14, m_linen)
    # Hanging antler-ring chandelier inside lodge
    b.cyl(0, -11.4, 2.55, 0.025, 0.025, 0.85, 6, m_dark)
    b.torus_ring(0, -11.4, 2.55, 0.85, 0.04, 14, 6, m_dark)
    for ang in range(0, 360, 72):
        rad = math.radians(ang)
        b.cyl(math.cos(rad) * 0.85, -11.4 + math.sin(rad) * 0.85, 2.59, 0.06, 0.06, 0.16, 8, m_lamp)
    # Correctly pitched Λ snow-laden gable roof + dark timber ridge beam + stone chimney!
    for side in (-1, 1):
        b.box(0, -11.6 + side * 1.32, 3.60, 11.4, 3.25, 0.36, m_snow, rot_x=side * 0.46)
    b.box(0, -11.6, 4.25, 11.6, 0.42, 0.30, m_dark)
    b.box(3.4, -12.6, 2.6, 0.9, 0.9, 2.75, m_stone)

    # FOREGROUND HERO PROPS: Open-front timber firewood rack with visible stacked birch logs + wooden sled
    for rx in (-4.72, -3.28):
        b.box(rx, 9.38, 0.0, 0.12, 0.12, 1.42, m_dark)
        b.box(rx, 8.62, 0.0, 0.12, 0.12, 1.56, m_dark)
    b.box(-4.0, 8.58, 0.0, 1.56, 0.10, 1.48, m_kelo)
    b.box(-4.0, 9.0, 0.12, 1.50, 0.84, 0.08, m_warm)
    b.box(-4.0, 9.0, 1.48, 1.85, 1.18, 0.20, m_snow, rot_x=0.14)
    for fy in (0.28, 0.48, 0.68, 0.88):
        for fx in (-4.42, -4.14, -3.86, -3.58):
            b.strut(p(fx, 8.68, fy), p(fx, 9.32, fy), 0.085, 7, m_linen)
    b.box(3.8, 9.2, 0.18, 0.75, 1.65, 0.08, m_warm, rot_z=0.35)
    b.box(3.55, 9.2, 0.04, 0.06, 1.85, 0.14, m_dark, rot_z=0.35)
    b.box(4.05, 9.2, 0.04, 0.06, 1.85, 0.14, m_dark, rot_z=0.35)

    # Multi-tier drooping-bough Nordic spruce ring (layered fanned bough blades instead of smooth cones!)
    spruce_ring = [
        (-15.5, -12.5, 1.25), (-11.0, -14.8, 1.35), (-7.2, -15.2, 1.1),
        (7.2, -15.2, 1.15), (11.0, -14.8, 1.3), (15.5, -12.5, 1.2),
        (-16.2, -4.5, 1.2), (16.2, -4.5, 1.25), (-16.4, 9.2, 1.3), (16.4, 9.2, 1.25),
        (-11.8, 11.8, 1.15), (11.8, 11.8, 1.2), (-7.4, 13.0, 1.05), (7.4, 13.0, 1.1),
    ]
    bough_n = 12 if ultra else (8 if full else 5)
    for si, (sx, sz, sc) in enumerate(spruce_ring):
        b.cyl(sx, sz, 0.0, 0.22 * sc, 0.12 * sc, 5.2 * sc, 8, m_dark)
        for t in range(5 if ultra else 4):
            yy = (1.35 + t * 0.95) * sc
            rr = (2.05 - t * 0.36) * sc
            if full:
                for bi in range(bough_n):
                    ang = (2.0 * math.pi * bi / bough_n) + t * 0.4
                    b.leaf_blade(p(sx, sz, yy), ang, -0.35, rr, 0.58 * sc, 0.12 * sc, m_pine)
                    b.leaf_blade(p(sx, sz, yy + 0.09 * sc), ang + 0.06, -0.32, rr * 0.85, 0.48 * sc, 0.10 * sc, m_snow)
            else:
                b.cyl(sx, sz, yy, rr, 0.08 * sc, 1.3 * sc, 7, m_pine)
                b.cyl(sx, sz, yy + 0.65 * sc, rr * 0.82, 0.05 * sc, 0.72 * sc, 7, m_snow)

    objs = b.finish(smooth_mats={"Aur_Snow", "Aur_SnowDrift", "Aur_ThermalGlass", "Aur_Brass"})
    if tier == "full":
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "aurora_igloos_v2.blend"))
    export_tier("aurora_igloos", tier, objs)


# ---------------------------------------------------------------------------
# 3. KYOTO SAKURA TEA PAVILION — Furnished Chashitsu + Barrel Tiles + Rosettes
# ---------------------------------------------------------------------------
def build_kyoto(tier: str) -> None:
    clear_scene()
    b = Builder("kyoto_pavilion")
    full = tier in ("full", "ultra")
    ultra = tier == "ultra"
    bev = 0.03 if ultra else (0.015 if full else 0.0)

    m_gravel = make_mat("Kyo_Gravel", (0.74, 0.72, 0.68), roughness=0.94)
    m_moss = make_mat("Kyo_Moss", (0.24, 0.42, 0.20), roughness=0.92)
    m_stone = make_mat("Kyo_Stone", (0.49, 0.49, 0.47), roughness=0.88)
    m_hinoki = make_mat("Kyo_Hinoki", (0.36, 0.21, 0.12), roughness=0.60)
    m_dark = make_mat("Kyo_HinokiDark", (0.18, 0.10, 0.07), roughness=0.68)
    m_verm = make_mat("Kyo_Vermilion", (0.80, 0.14, 0.09), roughness=0.36)
    m_roof = make_mat("Kyo_KawaraTile", (0.15, 0.17, 0.22), roughness=0.42, metallic=0.22)
    m_tatami = make_mat("Kyo_Tatami", (0.70, 0.66, 0.44), roughness=0.86)
    m_shoji = make_mat("Kyo_ShojiGlow", (1.0, 0.89, 0.68), roughness=0.65, emission=(1.0, 0.76, 0.42), emission_strength=1.55)
    m_lantern = make_mat("Kyo_Lantern", (1.0, 0.80, 0.44), roughness=0.25, emission=(1.0, 0.72, 0.30), emission_strength=4.6)
    m_water = make_mat("Kyo_KoiPond", (0.08, 0.28, 0.30), roughness=0.06, metallic=0.18)
    m_wet_rock = make_mat("Kyo_WetRock", (0.21, 0.22, 0.21), roughness=0.28, metallic=0.05)
    m_waterfall = make_mat("Kyo_Waterfall", (0.64, 0.88, 0.94), roughness=0.08, alpha=0.72, emission=(0.45, 0.72, 0.82), emission_strength=0.35)
    m_foam = make_mat("Kyo_WaterfallFoam", (0.93, 0.97, 0.99), roughness=0.55, alpha=0.82, emission=(0.82, 0.90, 0.95), emission_strength=0.28)
    m_bamboo = make_mat("Kyo_Bamboo", (0.26, 0.50, 0.22), roughness=0.46)
    m_sakura = make_mat("Kyo_Sakura", (0.96, 0.64, 0.76), roughness=0.68)
    m_sakura_lt = make_mat("Kyo_SakuraLight", (0.99, 0.82, 0.88), roughness=0.66)
    m_maple = make_mat("Kyo_Maple", (0.78, 0.16, 0.14), roughness=0.72)
    m_plaster = make_mat("Kyo_Plaster", (0.90, 0.87, 0.81), roughness=0.86)
    m_brass = make_mat("Kyo_Brass", (0.85, 0.68, 0.28), roughness=0.22, metallic=0.92)
    m_noren = make_mat("Kyo_Noren", (0.14, 0.20, 0.36), roughness=0.88)
    m_sign = make_mat("Kyo_Sign", (0.10, 0.14, 0.26), roughness=0.45)

    # Split garden terrain around tranquil koi pond
    b.box(0, 10.6, -0.4, 38.0, 9.6, 0.4, m_gravel)
    b.box(0, -9.2, -0.4, 38.0, 14.0, 0.4, m_moss)
    b.box(-16.2, 1.8, -0.4, 5.4, 8.2, 0.4, m_moss)
    b.box(16.2, 1.8, -0.4, 5.4, 8.2, 0.4, m_moss)
    # Tobi-ishi stepping stones & entry walkway
    b.box(0, 10.0, 0.01, 4.2, 8.4, 0.05, m_stone)
    for sz in (6.8, 8.2, 9.6, 11.0, 12.4):
        b.box(0, sz, 0.03, 2.8, 0.9, 0.04, m_gravel, bevel=0.02 if full else 0.0)

    # Koi pond basin with sculpted submerged riverbed stones + boulders + lily pads + lotus blooms
    b.box(0, 1.8, -0.85, 27.6, 8.4, 0.2, m_stone)
    b.box(0, 1.8, -0.22, 27.4, 8.2, 0.08, m_water)
    rng = random.Random(77)
    # Submerged smooth river pebbles & gravel mounds visible through the translucent GLSL water shader!
    for i in range(52 if ultra else (32 if full else 12)):
        px = rng.uniform(-12.6, 12.6)
        pz = rng.uniform(-1.6, 5.2)
        if abs(px) < 2.2:
            continue
        b.crag_rock(px, pz, -0.66, rng.uniform(0.32, 0.72), rng.uniform(0.28, 0.64), rng.uniform(0.18, 0.36), 8, 5, m_wet_rock if i % 2 else m_stone, 300 + i, flat_top=0.35)
    for i in range(30 if ultra else (20 if full else 10)):
        bx = rng.uniform(-13.2, -2.5) if i % 2 == 0 else rng.uniform(2.5, 13.2)
        bz = -2.35 if i % 4 < 2 else 5.95
        b.crag_rock(bx, bz, -0.10, rng.uniform(0.50, 0.92), rng.uniform(0.42, 0.80), rng.uniform(0.35, 0.68), 9 if full else 6, 5, m_stone if i % 3 else m_moss, 400 + i, flat_top=0.25)
    for i in range(18 if ultra else (12 if full else 6)):
        lx = rng.choice([-1, 1]) * rng.uniform(3.2, 11.8)
        lz = rng.uniform(-1.4, 4.8)
        # Keep waterfall plunge pool (-9.6, -1.6) clear of lily pads
        if math.hypot(lx - (-9.6), lz - (-1.6)) < 2.7:
            continue
        b.cyl(lx, lz, -0.135, rng.uniform(0.28, 0.48), rng.uniform(0.28, 0.48), 0.02, 10, m_moss)
        if full and i % 3 == 0:
            b.rosette(lx, lz, -0.105, 8, 0.18, 0.09, m_moss, m_sakura_lt, 500 + i)

    # HERO WATERFALL: Organic sculpted 3-tier mossy Arashiyama cliff cascade at (-9.6, -5.0 -> -1.55)
    wx = -9.6
    r_u = 14 if ultra else (10 if full else 7)
    r_v = 9 if ultra else (7 if full else 5)
    # Stratified rock amphitheater backwall & mossy crest cushions (zero blocky slab edges!)
    headwall = [
        (wx, -4.95, -0.25, 2.55, 1.35, 3.75, m_wet_rock, 1001, 0.32),
        (wx - 2.15, -4.55, -0.20, 1.45, 1.25, 3.35, m_wet_rock, 1002, 0.22),
        (wx + 2.25, -4.50, -0.20, 1.50, 1.20, 3.15, m_wet_rock, 1003, 0.20),
        (wx - 0.95, -5.15, 2.85, 1.45, 0.95, 1.15, m_moss, 1004, 0.40),
        (wx + 1.05, -5.10, 2.75, 1.35, 0.90, 1.05, m_moss, 1005, 0.40),
        # Stepped mossy top shoulders framing the spring throat cleanly
        (wx - 1.95, -4.25, 2.40, 1.15, 0.88, 0.92, m_moss, 1006, 0.22),
        (wx + 2.00, -4.15, 2.28, 1.18, 0.84, 0.86, m_moss, 1007, 0.22),
        # Middle rock cascade shelf & flanking wet basalt buttresses
        (wx - 2.05, -3.50, -0.25, 1.25, 1.05, 2.35, m_wet_rock, 1008, 0.18),
        (wx + 2.05, -3.45, -0.25, 1.22, 1.02, 2.25, m_wet_rock, 1009, 0.18),
        (wx, -3.48, -0.25, 1.85, 0.95, 1.82, m_wet_rock, 1010, 0.45),
        # Exposed wet boulder cleanly splitting lower sheet into twin natural streams!
        (wx + 0.16, -2.32, -0.22, 0.48, 0.46, 1.56, m_wet_rock, 1011, 0.16),
        (wx + 0.16, -2.32, 1.16, 0.38, 0.34, 0.30, m_moss, 1012, 0.35),
        # Lower mossy shoreline crags hugging the plunge basin
        (wx - 2.20, -2.55, -0.25, 1.05, 0.88, 1.28, m_moss, 1013, 0.28),
        (wx + 2.15, -2.50, -0.25, 1.02, 0.86, 1.18, m_moss, 1014, 0.28),
        (wx - 1.65, -1.78, -0.40, 0.78, 0.64, 0.78, m_wet_rock, 1015, 0.25),
        (wx + 1.68, -1.72, -0.40, 0.76, 0.62, 0.74, m_wet_rock, 1016, 0.25),
        # Accent wet river stones right at plunge apron edge
        (wx - 0.98, -1.28, -0.48, 0.42, 0.32, 0.46, m_wet_rock, 1017, 0.30),
        (wx + 1.20, -1.25, -0.48, 0.38, 0.30, 0.42, m_wet_rock, 1018, 0.30),
    ]
    for rx, rz, ry, rad_x, rad_z, hh, mat, sd, flat in headwall:
        b.crag_rock(rx, rz, ry, rad_x, rad_z, hh, r_u, r_v, mat, sd, flat_top=flat)
    # Lush fern/moss leaf rosettes tucked into rock crevices along the cascade tiers
    if full:
        for fi, (fx, fz, fy, sc_f) in enumerate([
            (wx - 1.92, -3.72, 2.88, 1.05), (wx + 1.98, -3.65, 2.74, 1.02),
            (wx + 0.16, -2.30, 1.38, 0.68), (wx - 1.95, -2.35, 0.92, 1.0), (wx + 1.92, -2.30, 0.85, 0.95),
            (wx - 1.35, -4.45, 3.38, 1.15), (wx + 1.35, -4.40, 3.25, 1.1),
            (wx - 2.35, -3.10, 1.65, 0.9), (wx + 2.30, -3.00, 1.55, 0.9),
        ]):
            b.rosette(fx, fz, fy, 18 if ultra else 12, 0.54 * sc_f, 0.18 * sc_f, m_bamboo, m_moss, 1200 + fi, layers=2)
    # Organic upper spring basin + split twin waterfall curtains framing the center wet boulder!
    b.crag_rock(wx, -4.25, 3.06, 1.12, 0.72, 0.22, 14 if full else 8, 4, m_waterfall, 1299, flat_top=0.85)
    su = 20 if ultra else (14 if full else 8)
    sv = 28 if ultra else (18 if full else 10)
    b.waterfall_ribbon(wx - 0.56, 1.12, -3.88, 3.24, -2.86, 1.58, -1.58, -0.14, su, sv, m_waterfall)
    b.waterfall_ribbon(wx + 0.84, 0.78, -3.76, 3.08, -2.82, 1.48, -1.64, -0.14, max(8, int(su * 0.75)), sv, m_waterfall)
    # Organic scalloped plunge foam ring clusters (no stiff round disc!)
    for fi, (fx, fz, rx, rz) in enumerate([
        (wx - 0.58, -1.56, 0.96, 0.62),
        (wx + 0.82, -1.62, 0.72, 0.50),
        (wx - 1.05, -1.78, 0.56, 0.42),
        (wx + 0.16, -1.36, 0.92, 0.44),
    ]):
        b.crag_rock(fx, fz, -0.145, rx, rz, 0.045, 12 if full else 8, 4, m_foam, 1300 + fi, flat_top=0.8)

    # HERO 1: Vermilion Arched Taiko-bashi Bridge (x in [-1.9, 1.9], z in [-2.0, 5.8], apex y=1.45)
    n_pl = 36 if ultra else (26 if full else 14)
    for i in range(n_pl):
        t = (i + 0.5) / n_pl
        tz = -2.0 + t * 7.8
        ty = 1.45 * math.sin(math.pi * t)
        slope = math.atan2(1.45 * math.pi / 7.8 * math.cos(math.pi * t), 1.0)
        b.box(0, tz, ty - 0.14, 3.65, 7.8 / n_pl + 0.05, 0.15, m_hinoki, rot_x=-slope)
        for sx in (-1.82, 1.82):
            b.box(sx, tz, ty - 0.28, 0.22, 7.8 / n_pl + 0.08, 0.34, m_verm, rot_x=-slope)
            b.box(sx, tz, ty + 0.85, 0.18, 7.8 / n_pl + 0.08, 0.14, m_verm, rot_x=-slope)
    for sx in (-1.82, 1.82):
        for pt in (0.02, 0.26, 0.5, 0.74, 0.98):
            tz = -2.0 + pt * 7.8
            ty = 1.45 * math.sin(math.pi * pt)
            b.box(sx, tz, ty - 0.1, 0.24, 0.24, 1.18, m_verm)
            b.cyl(sx, tz, ty + 1.08, 0.13, 0.07, 0.22, 10, m_brass)

    # HERO 2: FURNISHED WALK-IN CHASHITSU TEA PAVILION (deck y=0.55)
    b.box(0, -8.1, -0.1, 12.6, 7.6, 0.65, m_stone)
    b.box(0, -8.1, 0.50, 12.4, 7.4, 0.08, m_hinoki, bevel=bev)
    b.box(0, -8.6, 0.56, 10.2, 5.2, 0.04, m_tatami)
    for i in range(4):
        b.box(0, -2.8 - (i + 0.5) * 0.4, 0.0, 4.4, 0.44, (i + 1) / 4 * 0.55, m_stone)
    for px in (-5.4, -2.7, 2.7, 5.4):
        b.box(px, -5.8, 0.55, 0.34, 0.34, 3.35, m_dark)
    for px in (-5.4, 5.4):
        b.box(px, -8.6, 0.55, 0.34, 0.34, 3.35, m_dark)
    # Glowing shoji back & side walls + dense kumiko wood mullions
    b.box(0, -11.4, 0.55, 11.2, 0.30, 3.35, m_shoji)
    b.box(-5.4, -8.6, 0.55, 0.28, 5.4, 3.35, m_shoji)
    b.box(5.4, -8.6, 0.55, 0.28, 5.4, 3.35, m_shoji)
    n_grid = 9 if ultra else 5
    for i in range(n_grid):
        bx = -5.4 + i * (10.8 / max(1, n_grid - 1))
        b.box(bx, -11.34, 0.55, 0.14 if ultra else 0.20, 0.40, 3.38, m_dark)
    for by in (1.1, 1.75, 2.4, 3.05, 3.6) if ultra else (1.4, 2.4, 3.4):
        b.box(0, -11.34, by, 11.3, 0.40, 0.10, m_dark)
        b.box(-5.36, -8.6, by, 0.36, 5.45, 0.10, m_dark)
        b.box(5.36, -8.6, by, 0.36, 5.45, 0.10, m_dark)
    # Tokonoma alcove scroll + ikebana vase + tea table with matcha teapot, cups & wagashi tray!
    b.box(0, -11.15, 1.42, 0.92, 0.05, 1.62, m_dark)
    b.sign_quad(0, -11.11, 1.46, 0.84, 1.52, "south", m_sign)
    b.box(0, -11.12, 2.98, 0.96, 0.08, 0.08, m_dark)
    b.cyl(-1.4, -10.85, 0.60, 0.16, 0.12, 0.42, 10, m_brass)
    b.rosette(-1.4, -10.85, 1.05, 10 if full else 5, 0.34, 0.14, m_bamboo, m_sakura, 610)
    b.box(0, -8.6, 0.96, 1.85, 1.15, 0.09, m_dark, bevel=0.02 if full else 0.0)
    for tx in (-0.75, 0.75):
        for tz in (-9.0, -8.2):
            b.box(tx, tz, 0.58, 0.12, 0.12, 0.38, m_dark)
    b.cyl(0, -8.6, 1.05, 0.14, 0.14, 0.28, 10, m_lantern)
    b.cyl(-0.48, -8.55, 1.05, 0.12, 0.09, 0.16, 10, m_brass)  # tetsubin teapot
    for cx, cz in ((0.45, -8.45), (0.45, -8.78), (-0.42, -8.82), (0.0, -8.25)):
        b.cyl(cx, cz, 1.05, 0.055, 0.065, 0.08, 8, m_plaster)
    for cx in (-1.28, 1.28):
        b.box(cx, -8.6, 0.58, 0.62, 0.62, 0.08, m_verm, bevel=0.02 if full else 0.0)
    # Hanging silk andon lanterns along front eaves + exposed taruki ceiling rafters
    for lx in (-4.0, 0.0, 4.0):
        b.cyl(lx, -5.2, 3.25, 0.025, 0.025, 0.65, 6, m_dark)
        b.cyl(lx, -5.2, 2.75, 0.22, 0.22, 0.52, 12, m_lantern)
    if full:
        for rx in [(-6.2 + k * 0.88) for k in range(15)]:
            b.box(rx, -5.0, 3.72, 0.12, 2.4, 0.10, m_hinoki)
    # Sweeping dark-kawara roof + individual barrel tile ribs + upturned sori corners!
    b.box(0, -8.5, 3.85, 14.2, 9.2, 0.34, m_roof, bevel=0.06 if full else 0.0)
    b.box(0, -8.5, 4.19, 11.4, 6.8, 0.95, m_roof, bevel=0.12 if full else 0.0)
    b.box(0, -8.5, 5.12, 8.2, 3.8, 0.90, m_roof, bevel=0.16 if full else 0.0)
    if full:
        n_ribs = 30 if ultra else 18
        for ri in range(n_ribs):
            tx = -6.8 + ri * (13.6 / (n_ribs - 1))
            b.strut(p(tx, -3.85, 4.02), p(tx, -5.25, 4.48), 0.072, 6, m_roof)
            b.strut(p(tx, -13.15, 4.02), p(tx, -11.75, 4.48), 0.072, 6, m_roof)
    for cx in (-6.9, 6.9):
        for cz in (-12.9, -4.1):
            b.box(cx, cz, 4.12, 1.6, 1.6, 0.22, m_roof, rot_x=-0.18 if cz < -8.5 else 0.18, rot_y=0.18 if cx > 0 else -0.18)
            b.cyl(cx * 0.96, cz + (0.4 if cz > -8 else -0.4), 3.65, 0.06, 0.08, 0.28, 8, m_brass)  # brass wind bell
    b.box(0, -8.5, 5.95, 9.0, 0.42, 0.32, m_dark)
    b.cyl(-4.5, -8.5, 5.95, 0.22, 0.08, 0.58, 10, m_brass)
    b.cyl(4.5, -8.5, 5.95, 0.22, 0.08, 0.58, 10, m_brass)

    # Vermilion Torii Gate + indigo noren banners + back plaster wall
    b.cyl(-2.85, 9.8, 0.0, 0.28, 0.25, 4.75, 14, m_verm)
    b.cyl(2.85, 9.8, 0.0, 0.28, 0.25, 4.75, 14, m_verm)
    b.cyl(-2.85, 9.8, 0.0, 0.38, 0.34, 0.48, 12, m_stone)
    b.cyl(2.85, 9.8, 0.0, 0.38, 0.34, 0.48, 12, m_stone)
    b.box(0, 9.8, 3.6, 7.6, 0.22, 0.30, m_verm)
    b.box(0, 9.8, 4.65, 8.6, 0.56, 0.36, m_verm, bevel=0.04 if full else 0.0)
    b.box(0, 9.8, 5.0, 8.9, 0.62, 0.14, m_roof)
    b.box(0, 9.8, 3.9, 0.72, 0.24, 0.80, m_brass)
    b.box(0, 9.8, 3.95, 0.60, 0.27, 0.70, m_dark)
    # Foreground tsukubai stone water basin + exact bamboo spout via strut!
    b.cyl(-3.8, 10.6, 0.0, 0.52, 0.48, 0.56, 12, m_stone)
    b.cyl(-3.8, 10.6, 0.52, 0.36, 0.36, 0.06, 12, m_water)
    b.cyl(-4.4, 10.6, 0.0, 0.07, 0.06, 0.92, 8, m_bamboo)
    b.strut(p(-4.42, 10.6, 0.80), p(-3.76, 10.6, 0.68), 0.048, 8, m_bamboo)
    b.box(3.6, 10.4, 0.0, 0.08, 0.08, 1.55, m_dark)
    b.box(3.6, 10.4, 1.15, 0.85, 0.10, 0.62, m_noren)
    b.box(0, -13.8, 0.0, 34.0, 0.65, 2.35, m_plaster)
    b.box(0, -13.8, 2.35, 34.4, 1.05, 0.28, m_roof)

    # 6 Mossy Stone Tōrō Lanterns
    for lx, lz, ly in [(-3.2, 6.8, 0.0), (3.2, 6.8, 0.0), (-3.8, -3.4, 0.0), (3.8, -3.4, 0.0), (-5.2, -5.0, 0.55), (5.2, -5.0, 0.55)]:
        b.cyl(lx, lz, ly, 0.36, 0.30, 0.22, 6, m_moss)
        b.cyl(lx, lz, ly + 0.22, 0.14, 0.12, 0.68, 6, m_stone)
        b.cyl(lx, lz, ly + 0.90, 0.34, 0.38, 0.14, 6, m_stone)
        b.cyl(lx, lz, ly + 1.04, 0.20, 0.20, 0.34, 6, m_lantern)
        b.cyl(lx, lz, ly + 1.38, 0.50, 0.08, 0.28, 6, m_moss)

    # East Arashiyama Bamboo Grove with node rings & leaf fans
    for i in range(36 if ultra else (26 if full else 14)):
        bx = rng.uniform(11.6, 16.0)
        bz = rng.uniform(-12.5, 11.5)
        bh = rng.uniform(7.2, 11.5)
        b.cyl(bx, bz, 0.0, 0.14, 0.10, bh, 8, m_bamboo)
        if full:
            for ny in (1.6, 3.4, 5.2, 7.0):
                if ny < bh - 0.6:
                    b.cyl(bx, bz, ny, 0.155, 0.155, 0.06, 8, m_moss)
            if ultra or i % 2 == 0:
                b.rosette(bx, bz, bh * 0.62, 6, 0.72, 0.18, m_bamboo, None, 800 + i)

    # Multi-branch sculpted Sakura & Crimson Maple trees with FOLDED BLOSSOM ROSETTES (zero icosphere blobs!)
    trees = [
        (-11.2, -5.8, m_sakura, 1.15), (-13.0, -9.8, m_sakura_lt, 1.05),
        (-10.5, 8.2, m_sakura, 1.1), (-13.4, 4.0, m_maple, 1.0),
        (9.6, -9.2, m_maple, 1.15), (9.8, 8.8, m_sakura_lt, 1.05),
    ]
    n_b = 54 if ultra else (34 if full else 14)
    for ti, (tx, tz, leaf_mat, sc) in enumerate(trees):
        b.cyl(tx, tz, 0.0, 0.36 * sc, 0.22 * sc, 2.8 * sc, 10, m_dark)
        for bi, (ox, oz, oy) in enumerate([(-1.1, 0.4, 3.2), (1.0, -0.5, 3.5), (0.0, 0.9, 3.9), (-0.4, -0.8, 3.6), (0.6, 0.6, 4.2)]):
            b.strut(p(tx, tz, 2.5 * sc), p(tx + ox * sc, tz + oz * sc, oy * sc), 0.11 * sc, 6, m_dark)
            b.rosette(tx + ox * sc, tz + oz * sc, oy * sc, n_b, 1.25 * sc, 0.46 * sc, leaf_mat, m_sakura_lt if leaf_mat == m_sakura else leaf_mat, 900 + ti * 13 + bi, layers=3 if full else 2)

    objs = b.finish(smooth_mats={"Kyo_KoiPond", "Kyo_Waterfall", "Kyo_WaterfallFoam", "Kyo_Brass", "Kyo_Bamboo"})
    if tier == "full":
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "kyoto_pavilion_v2.blend"))
    export_tier("kyoto_pavilion", tier, objs)


def main() -> None:
    for tier in ("low", "full", "ultra"):
        build_santorini(tier)
        build_aurora(tier)
        build_kyoto(tier)


if __name__ == "__main__":
    main()
