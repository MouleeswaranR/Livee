"""Build Bloom-Café-parity three-tier hero neighbors flanking Bloom Café in Central Plaza (d01_central).

Replaces ONLY the two immediately-adjacent legacy buildings inside d01_central.glb
at runtime (leaving d01_central.glb, Bloom Café, anchors, and collisions 100% untouched):
  - D01_Bakery_Euro     -> "Rose Bakery" (Parisian boulangerie/patisserie)
      Blender (-14.5, 16.0, 0.0), rz=-0.22 rad | 10.5m x 8.5m, 3 floors + tapered mansard
  - D01_Bookstore_Cafe  -> "Folio & Tea" (Victorian bookshop & tea café)
      Blender (16.5, 15.0, 0.0),  rz=+0.18 rad | 11.0m x 8.0m, 2 floors + pitched slate gable

Parity features matching Bloom Café (build_bloom_ultra.py / Bloom.tsx):
  1. True deep ground-floor interiors (4.2m deep) behind clear glazing:
     - Rose Bakery: checkered marble tile floor, marble patisserie counter + glass pastry
       case (boules, croissants, berry tarts, baguettes), back bread/canister wall, brass
       espresso machine, 2 interior bistro tables + chairs, hanging opal pendants, wall coves.
     - Folio & Tea: oak plank floor, floor-to-ceiling walnut bookcases packed with leaning
       books & brass rolling ladder, marble tea bar w/ brass samovar, velvet reading armchairs
       & side tables with books/teacups, hanging opal pendants, wall coves, botanical art.
  2. Real recessed upper-floor rooms (1.8m deep) with curtains, warm interior walls,
     hanging ceiling pendants, bookshelves / silhouettes & clear glazing (Full & Ultra).
  3. Continuous UV-mapped curved woven scalloped cloth awnings (matching Bloom.tsx canopy()).
  4. Multi-blade folded leaf clusters, 5-petal rosettes & trailing ivy flower boxes.
  5. Architectural richness: fluted pilasters, stone keystones, dentil cornices, iron
     balcony filigree scrolls, slate roof courses / ridge rolls, brick dormers & chimneys,
     perpendicular wrought-iron hanging blade signs, baguette crate, brass-wheeled book cart,
     and UV-mapped high-res signage/chalkboard quads.

Outputs:
  - web/public/models/districts/plaza_neighbors_low.glb       (Low, shared Web+Desktop)
  - web/public/models/districts/plaza_neighbors_full.glb      (Full, shared Web+Desktop)
  - desktop-assets/models/districts/plaza_neighbors_ultra.glb (Ultra, Desktop-only)
  - assets/blender/districts/plaza_neighbors_{low,full,ultra}.blend
  - .local/neighbors/parity_{low,full,ultra}.png (when --render-preview is passed)
"""

from __future__ import annotations
import math
import sys
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
WEB_OUT = ROOT / "web/public/models/districts"
DESK_OUT = ROOT / "desktop-assets/models/districts"
BLEND_OUT = ROOT / "assets/blender/districts"
PREV_OUT = ROOT / ".local/neighbors"
for _d in (WEB_OUT, DESK_OUT, BLEND_OUT, PREV_OUT):
    _d.mkdir(parents=True, exist_ok=True)


def srgb_to_lin(hx: str):
    return tuple(((int(hx[i:i + 2], 16) / 255.0 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)) + (1.0,)


class Builder:
    def __init__(self, tier: str):
        self.tier = tier
        self.is_low = tier == "low"
        self.is_full = tier in ("full", "ultra")
        self.is_ultra = tier == "ultra"
        self.buckets: dict[str, bmesh.types.BMesh] = {}
        self.mats: dict[str, bpy.types.Material] = {}
        self.stack: list[Matrix] = [Matrix.Identity(4)]
        self.doors: list[tuple[str, Vector, float, dict[str, bmesh.types.BMesh]]] = []

    def _mat(self, key: str, hx: str, rough=0.72, metal=0.0, em: str | None = None, em_s=0.0, alpha=1.0):
        m = bpy.data.materials.new(f"nb_{key}")
        m.use_nodes = True
        bs = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        rgb = srgb_to_lin(hx)
        m.diffuse_color = bs.inputs["Base Color"].default_value = rgb
        bs.inputs["Roughness"].default_value = rough
        bs.inputs["Metallic"].default_value = metal
        if "Alpha" in bs.inputs:
            bs.inputs["Alpha"].default_value = alpha
        if em and "Emission Color" in bs.inputs:
            bs.inputs["Emission Color"].default_value = srgb_to_lin(em)
            bs.inputs["Emission Strength"].default_value = em_s
        self.mats[key] = m
        self.buckets[key] = bmesh.new()

    def _init_materials(self):
        # Facade & stone (architectural natural tones — muted, grounded, zero cartoon saturation)
        self._mat("stucco_rose", "cfaaa8", rough=0.84)
        self._mat("stucco_cream", "e3dacb", rough=0.82)
        self._mat("brick_warm", "8b4b38", rough=0.88)
        self._mat("stone_limestone", "c7baa6", rough=0.78)
        self._mat("stone_granite", "4e4f55", rough=0.74)
        self._mat("roof_slate", "2d3946", rough=0.52)
        self._mat("roof_slate_alt", "374554", rough=0.56)
        self._mat("roof_zinc", "5a6570", rough=0.38, metal=0.60)
        self._mat("terracotta", "a6563b", rough=0.76)

        # Woods & metals
        self._mat("wood_bordeaux", "4e1f29", rough=0.38)
        self._mat("wood_teal", "204947", rough=0.42)
        self._mat("wood_walnut", "43261a", rough=0.46)
        self._mat("wood_oak", "8a613c", rough=0.48)
        self._mat("wood_floor_oak", "946b48", rough=0.44)
        self._mat("metal_iron", "22252b", rough=0.36, metal=0.82)
        self._mat("metal_brass", "cca054", rough=0.24, metal=0.92)
        self._mat("metal_chrome", "c8cdd3", rough=0.16, metal=0.95)
        self._mat("marble_cream", "e6dfd4", rough=0.18)
        self._mat("tile_floor_bordeaux", "3f3a3c", rough=0.34)
        self._mat("tile_floor_cream", "d9cfc0", rough=0.32)
        self._mat("tile_back", "e5ddd0", rough=0.26)

        # Interiors, fabrics, curtains (ZERO self-emission on walls so warm light sculpts shadows!)
        self._mat("interior_wall_rose", "d6c7be", rough=0.88)
        self._mat("interior_wall_sage", "8f9d8b", rough=0.88)
        self._mat("interior_wall_cream", "dfd6c6", rough=0.88)
        self._mat("curtain_cream", "e5dcc9", rough=0.92)
        self._mat("curtain_burgundy", "662930", rough=0.90)
        self._mat("curtain_teal", "224b47", rough=0.90)
        self._mat("fabric_velvet", "1d4b44", rough=0.88)
        self._mat("fabric_coral", "8d413b", rough=0.86)
        self._mat("fabric_mustard", "b4843d", rough=0.86)

        # Woven canvas awnings (mapped with 1024x512 stripe+weave CanvasTextures at runtime!)
        self._mat("awning_rose", "8f3545", rough=0.88)
        self._mat("awning_teal", "1b544f", rough=0.88)

        # Glass & HDR emissives
        self._mat("window_warm", "efc27e", rough=0.35, em="ffbb66", em_s=0.65)
        self._mat("window_cool", "2c424e", rough=0.22, metal=0.14)
        self._mat("glass_shop", "d6e8ec", rough=0.06, metal=0.06, alpha=0.20)
        self._mat("glass_upper", "dce8ec", rough=0.08, metal=0.12, alpha=0.28)
        self._mat("glass_pastry", "e4f2f4", rough=0.04, metal=0.05, alpha=0.14)
        self._mat("emissive_lamp", "ffecd0", rough=0.22, em="ffc46b", em_s=2.0)
        self._mat("emissive_cove", "f4dfc0", rough=0.34, em="ffb864", em_s=0.65)
        self._mat("emissive_hearth", "ff6c1e", rough=0.40, em="e84d12", em_s=2.2)
        self._mat("rug_burgundy", "5d262b", rough=0.94)
        self._mat("rug_teal", "1d4540", rough=0.94)
        self._mat("rug_gold", "b08946", rough=0.90)
        self._mat("lamp_emerald", "1e5c41", rough=0.28)

        # Foliage & flowers
        self._mat("leaf", "366832", rough=0.74)
        self._mat("leaf_light", "5b8c3b", rough=0.74)
        self._mat("flower_coral", "f07a6c", rough=0.66)
        self._mat("flower_cream", "fff2de", rough=0.66)
        self._mat("flower_rose", "d85673", rough=0.66)

        # Goods
        self._mat("pastry_gold", "cc803c", rough=0.58)
        self._mat("pastry_crust", "f3dca9", rough=0.70)
        self._mat("pastry_berry", "b8394e", rough=0.46)
        self._mat("pastry_cream", "faf1dc", rough=0.62)
        self._mat("porcelain", "f6f3ee", rough=0.18)
        self._mat("coffee_dark", "2d1a10", rough=0.14)
        self._mat("book_red", "8e2e2b", rough=0.74)
        self._mat("book_teal", "1f595e", rough=0.74)
        self._mat("book_ochre", "c98e3e", rough=0.74)
        self._mat("book_navy", "2a3c5c", rough=0.74)
        self._mat("book_plum", "663354", rough=0.74)
        self._mat("page_cream", "f3e8ce", rough=0.82)

        # UV-mapped custom signage & artwork quads (filled at runtime with CanvasTextures)
        self._mat("sign_bakery", "451822", rough=0.40)
        self._mat("sign_bookshop", "143836", rough=0.40)
        self._mat("blade_bakery", "451822", rough=0.42)
        self._mat("blade_bookshop", "143836", rough=0.42)
        self._mat("chalk_bakery", "1a2420", rough=0.86)
        self._mat("chalk_bookshop", "1a2420", rough=0.86)
        self._mat("art_bakery", "f0d9bc", rough=0.48)
        self._mat("art_bookshop", "23443c", rough=0.48)

    def push(self, loc=(0, 0, 0), rz=0.0, rx=0.0, ry=0.0):
        m = Matrix.Translation(Vector(loc)) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")
        self.stack.append(self.stack[-1] @ m)

    def pop(self):
        self.stack.pop()

    def _xf(self, p):
        return self.stack[-1] @ Vector(p)

    def _uv_box(self, bm, faces, scale=0.45):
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

    def box(self, key: str, x, y, z, w, d, h, rx=0.0, ry=0.0, rz=0.0, uv_scale=0.42):
        bm = self.buckets[key]
        verts = bmesh.ops.create_cube(bm, size=1.0)["verts"]
        rot = Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")
        mat = self.stack[-1] @ Matrix.Translation(Vector((x, y, z))) @ rot @ Matrix.Diagonal((w, d, h, 1.0))
        faces = set()
        for v in verts:
            v.co = mat @ v.co
            faces.update(v.link_faces)
        bmesh.ops.recalc_face_normals(bm, faces=list(faces))
        self._uv_box(bm, faces, uv_scale)

    def sign_quad(self, key: str, x, y, z, w, h, rx=0.0, rz=0.0):
        """Planar UV quad facing local -Y (u=0..1 left-right, v=0..1 bottom-top)."""
        bm = self.buckets[key]
        uv = bm.loops.layers.uv.verify()
        rot = Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(rx, 4, "X")
        local_pts = [(-w * 0.5, 0, -h * 0.5), (w * 0.5, 0, -h * 0.5), (w * 0.5, 0, h * 0.5), (-w * 0.5, 0, h * 0.5)]
        mat = self.stack[-1] @ Matrix.Translation(Vector((x, y, z))) @ rot
        vs = [bm.verts.new(mat @ Vector(p)) for p in local_pts]
        f = bm.faces.new(vs)
        for loop, coord in zip(f.loops, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
            loop[uv].uv = coord

    def cyl(self, key: str, p0, p1, r0, r1=None, segs=10):
        if r1 is None:
            r1 = r0
        bm = self.buckets[key]
        a, b = self._xf(p0), self._xf(p1)
        dv = b - a
        if dv.length < 1e-6:
            return
        u = dv.normalized()
        ref = Vector((0, 0, 1)) if abs(u.z) < 0.9 else Vector((1, 0, 0))
        n1 = u.cross(ref).normalized()
        n2 = u.cross(n1).normalized()
        rings = [
            [bm.verts.new((a + dv * t) + (n1 * math.cos(i * math.tau / segs) + n2 * math.sin(i * math.tau / segs)) * r)
             for i in range(segs)]
            for t, r in ((0.0, r0), (1.0, r1))
        ]
        fs = []
        for i in range(segs):
            j = (i + 1) % segs
            fs.append(bm.faces.new([rings[0][i], rings[0][j], rings[1][j], rings[1][i]]))
        fs.append(bm.faces.new(rings[0][::-1]))
        fs.append(bm.faces.new(rings[1]))
        self._uv_box(bm, fs, 0.7)

    def tube(self, key: str, pts, radii, segs=8):
        bm = self.buckets[key]
        P = [self._xf(p) for p in pts]
        R = radii if isinstance(radii, (list, tuple)) else [radii] * len(P)
        N = len(P)
        tangs = [(P[1] - P[0] if i == 0 else P[-1] - P[-2] if i == N - 1 else P[i + 1] - P[i - 1]).normalized() for i in range(N)]
        ref = Vector((0, 0, 1)) if abs(tangs[0].z) < 0.9 else Vector((1, 0, 0))
        n1 = tangs[0].cross(ref).normalized()
        n2 = tangs[0].cross(n1).normalized()
        rings = []
        for i in range(N):
            if i > 0:
                axis = tangs[i - 1].cross(tangs[i])
                if axis.length > 1e-6:
                    ang = math.atan2(axis.length, max(-1.0, min(1.0, tangs[i - 1].dot(tangs[i]))))
                    n1 = (Matrix.Rotation(ang, 3, axis.normalized()) @ n1).normalized()
                    n2 = tangs[i].cross(n1).normalized()
            rings.append([
                bm.verts.new(P[i] + (n1 * math.cos(k * math.tau / segs) + n2 * math.sin(k * math.tau / segs)) * R[i])
                for k in range(segs)
            ])
        fs = []
        for i in range(N - 1):
            for k in range(segs):
                kn = (k + 1) % segs
                fs.append(bm.faces.new([rings[i][k], rings[i][kn], rings[i + 1][kn], rings[i + 1][k]]))
        fs.append(bm.faces.new(rings[0][::-1]))
        fs.append(bm.faces.new(rings[-1]))
        self._uv_box(bm, fs, 0.8)

    def sphere(self, key: str, x, y, z, rx, ry, rz, u=10, v=6):
        bm = self.buckets[key]
        verts = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=0.5)["verts"]
        mat = self.stack[-1] @ Matrix.Translation(Vector((x, y, z))) @ Matrix.Diagonal((rx * 2, ry * 2, rz * 2, 1.0))
        faces = set()
        for vt in verts:
            vt.co = mat @ vt.co
            faces.update(vt.link_faces)
        self._uv_box(bm, faces, 1.0)

    def prism_xz(self, key: str, pts_xz, y0, y1):
        bm = self.buckets[key]
        r0 = [bm.verts.new(self._xf((x, y0, z))) for x, z in pts_xz]
        r1 = [bm.verts.new(self._xf((x, y1, z))) for x, z in pts_xz]
        fs = [bm.faces.new(r0[::-1]), bm.faces.new(r1)]
        n = len(pts_xz)
        for i in range(n):
            j = (i + 1) % n
            fs.append(bm.faces.new([r0[i], r0[j], r1[j], r1[i]]))
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        self._uv_box(bm, fs, 0.42)

    def frustum(self, key: str, bot_xy, top_xy, z0, z1, ox=0.0, oy=0.0):
        bm = self.buckets[key]
        bx, by = bot_xy[0] * 0.5, bot_xy[1] * 0.5
        tx, ty = top_xy[0] * 0.5, top_xy[1] * 0.5
        b = [bm.verts.new(self._xf(p)) for p in ((ox - bx, oy - by, z0), (ox + bx, oy - by, z0), (ox + bx, oy + by, z0), (ox - bx, oy + by, z0))]
        t = [bm.verts.new(self._xf(p)) for p in ((ox - tx, oy - ty, z1), (ox + tx, oy - ty, z1), (ox + tx, oy + ty, z1), (ox - tx, oy + ty, z1))]
        fs = [
            bm.faces.new(b[::-1]), bm.faces.new(t),
            bm.faces.new([b[0], b[1], t[1], t[0]]), bm.faces.new([b[1], b[2], t[2], t[1]]),
            bm.faces.new([b[2], b[3], t[3], t[2]]), bm.faces.new([b[3], b[0], t[0], t[3]]),
        ]
        bmesh.ops.recalc_face_normals(bm, faces=fs)
        self._uv_box(bm, fs, 0.38)

    def indoor_staircase(self, min_x, max_x, start_z_gltf, end_z_gltf, g_y, u_y, steps=16, rail_side="west"):
        """Walnut-and-iron open-tread staircase aligned exactly with manifest stair (Blender y = -gltf z)."""
        y0, y1 = -start_z_gltf, -end_z_gltf
        cx = (min_x + max_x) * 0.5
        w = max_x - min_x
        dy = (y1 - y0) / steps
        dz = (u_y - g_y) / steps
        for sx in (min_x + 0.12, max_x - 0.12):
            self.cyl("metal_iron", (sx, y0 + 0.08, g_y + 0.04), (sx, y1 - 0.04, u_y - 0.06), 0.048, 0.048, 6)
        for i in range(steps):
            ty = y0 + (i + 0.5) * dy
            tz = g_y + (i + 1) * dz
            self.box("wood_walnut", cx, ty, tz - 0.03, w, abs(dy) * 1.06, 0.06)
            if not self.is_low:
                self.box("metal_brass", cx, ty - abs(dy) * 0.45, tz + 0.005, w - 0.06, 0.025, 0.012)
        rx = min_x + 0.06 if rail_side == "west" else max_x - 0.06
        self.cyl("metal_brass", (rx, y0, g_y + 0.92), (rx, y1, u_y + 0.92), 0.026, 0.026, 7)
        for i in range(0, steps + 1, 2):
            t = i / steps
            self.cyl("metal_iron", (rx, y0 + (y1 - y0) * t, g_y + (u_y - g_y) * t),
                     (rx, y0 + (y1 - y0) * t, g_y + (u_y - g_y) * t + 0.92), 0.016, 0.016, 5)
        self.sphere("metal_brass", rx, y0, g_y + 0.96, 0.042, 0.042, 0.042, 7, 5)

    def brick_hearth_oven(self, cx, cy_b, base_z):
        """Arched brick artisan bread oven w/ glowing embers, chimney hood, peel & loaf rack."""
        self.box("brick_warm", cx, cy_b, base_z + 0.50, 2.74, 1.12, 1.00)
        self.box("stone_limestone", cx, cy_b, base_z + 1.04, 2.86, 1.22, 0.09)
        self.box("brick_warm", cx, cy_b + 0.08, base_z + 1.72, 2.40, 0.96, 1.32)
        self.box("metal_iron", cx, cy_b - 0.36, base_z + 1.48, 1.24, 0.14, 0.72)
        # Glowing charred logs & layered deep amber embers cleanly in front of dark iron backplate!
        self.cyl("metal_iron", (cx - 0.42, cy_b - 0.44, base_z + 1.24), (cx + 0.42, cy_b - 0.44, base_z + 1.22), 0.055, 0.048, 7)
        self.box("emissive_hearth", cx, cy_b - 0.45, base_z + 1.20, 0.98, 0.08, 0.14)
        self.box("emissive_hearth", cx - 0.08, cy_b - 0.46, base_z + 1.32, 0.56, 0.05, 0.16)
        self.box("metal_iron", cx, cy_b - 0.48, base_z + 1.84, 1.28, 0.06, 0.06)
        for s in (-0.61, 0.61):
            self.box("metal_iron", cx + s, cy_b - 0.48, base_z + 1.48, 0.06, 0.06, 0.72)
        self.frustum("brick_warm", (2.1, 0.92), (0.85, 0.58), base_z + 2.38, base_z + 3.74, ox=cx, oy=cy_b + 0.10)
        self.cyl("wood_oak", (cx + 1.12, cy_b - 0.52, base_z), (cx + 0.98, cy_b - 0.32, base_z + 2.05), 0.022, 0.020, 6)
        self.box("wood_oak", cx + 1.12, cy_b - 0.54, base_z + 0.16, 0.32, 0.03, 0.38, rx=0.12)
        for lx in (-0.85, -0.52):
            self.sphere("pastry_gold", cx + lx, cy_b - 0.42, base_z + 1.16, 0.15, 0.13, 0.09, 8, 5)

    def victorian_fireplace(self, cx, cy_b, base_z):
        """Carved limestone Victorian hearth fireplace w/ brass grate, glowing embers & mantel."""
        self.box("stone_limestone", cx, cy_b + 0.10, base_z + 0.86, 2.18, 0.72, 1.72)
        self.box("stone_limestone", cx, cy_b - 0.18, base_z + 1.76, 2.34, 0.46, 0.12)
        self.box("stone_granite", cx, cy_b - 0.28, base_z + 0.04, 2.24, 0.90, 0.08)
        self.box("metal_iron", cx, cy_b - 0.16, base_z + 0.62, 1.14, 0.14, 0.96)
        # Glowing charred logs & layered amber embers cleanly in front of dark iron recess + brass grate!
        self.cyl("metal_iron", (cx - 0.36, cy_b - 0.25, base_z + 0.24), (cx + 0.36, cy_b - 0.24, base_z + 0.22), 0.055, 0.048, 7)
        self.box("emissive_hearth", cx, cy_b - 0.25, base_z + 0.22, 0.78, 0.08, 0.14)
        self.box("emissive_hearth", cx - 0.08, cy_b - 0.26, base_z + 0.33, 0.44, 0.05, 0.14)
        self.box("metal_brass", cx, cy_b - 0.32, base_z + 0.24, 0.96, 0.04, 0.04)
        for gx in (-0.34, -0.17, 0.0, 0.17, 0.34):
            self.cyl("metal_iron", (cx + gx, cy_b - 0.31, base_z + 0.12), (cx + gx, cy_b - 0.31, base_z + 0.34), 0.012, 0.012, 5)
        for sx in (-0.82, 0.82):
            self.cyl("metal_brass", (cx + sx, cy_b - 0.18, base_z + 1.82), (cx + sx, cy_b - 0.18, base_z + 2.08), 0.045, 0.022, 6)
            self.sphere("emissive_lamp", cx + sx, cy_b - 0.18, base_z + 2.12, 0.04, 0.04, 0.05, 6, 4)
        self.box("metal_brass", cx, cy_b + 0.02, base_z + 2.58, 1.24, 0.06, 1.12)
        self.sign_quad("art_bookshop", cx, cy_b - 0.02, base_z + 2.58, 1.10, 0.98)

    def woven_rug(self, cx, cy_b, z, w, d, main_k="rug_burgundy", border_k="rug_gold"):
        self.box(border_k, cx, cy_b, z + 0.008, w + 0.14, d + 0.14, 0.012)
        self.box(main_k, cx, cy_b, z + 0.012, w, d, 0.012)

    def book_island(self, cx, cy_b, z, book_keys):
        """Stepped walnut display table piled with hardcover books & an antique brass globe."""
        self.box("wood_walnut", cx, cy_b, z + 0.42, 1.66, 0.90, 0.80)
        self.box("wood_oak", cx, cy_b, z + 0.84, 1.72, 0.96, 0.06)
        self.box("wood_walnut", cx, cy_b, z + 1.04, 1.10, 0.48, 0.34)
        for bi in range(8):
            bx = cx - 0.52 + bi * 0.15
            self.box(book_keys[bi % len(book_keys)], bx, cy_b - 0.28, z + 0.93, 0.11, 0.18, 0.14, rz=0.12 if bi % 3 == 0 else -0.08)
        for bi in range(5):
            bx = cx - 0.36 + bi * 0.18
            self.box(book_keys[(bi + 2) % len(book_keys)], bx, cy_b + 0.02, z + 1.28, 0.14, 0.22, 0.16, ry=0.18 if bi == 4 else 0.0)
        self.cyl("metal_brass", (cx + 0.62, cy_b + 0.24, z + 0.87), (cx + 0.62, cy_b + 0.24, z + 1.02), 0.05, 0.02, 6)
        self.sphere("book_teal", cx + 0.62, cy_b + 0.24, z + 1.10, 0.095, 0.095, 0.095, 8, 6)

    def sofa_nook(self, cx, cy_b, z, fabric_k="fabric_coral", pillow_k="fabric_mustard", rz=0.0):
        self.push((cx, cy_b, z), rz=rz)
        self.box(fabric_k, 0, 0, 0.25, 2.16, 0.86, 0.26)
        self.box(fabric_k, 0, 0.33, 0.58, 2.16, 0.20, 0.62)
        for s in (-1, 1):
            self.box(fabric_k, s * 0.98, 0, 0.44, 0.20, 0.86, 0.46)
            for ty in (-0.32, 0.32):
                self.cyl("wood_walnut", (s * 0.92, ty, 0.0), (s * 0.92, ty, 0.16), 0.032, 0.028, 6)
        self.box(pillow_k, -0.58, 0.14, 0.52, 0.34, 0.14, 0.30, rx=-0.22, rz=0.18)
        self.pop()

    def coffee_table_props(self, cx, cy_b, z, top_k="marble_cream", teapot=False):
        self.box("wood_walnut", cx, cy_b, z + 0.22, 1.24, 0.68, 0.40)
        self.box(top_k, cx, cy_b, z + 0.44, 1.32, 0.74, 0.05)
        self.box("metal_brass", cx, cy_b, z + 0.42, 1.35, 0.77, 0.02)
        if teapot:
            self.cyl("porcelain", (cx - 0.16, cy_b, z + 0.47), (cx - 0.16, cy_b, z + 0.62), 0.075, 0.055, 8)
            self.cyl("porcelain", (cx + 0.18, cy_b, z + 0.47), (cx + 0.18, cy_b, z + 0.54), 0.042, 0.048, 7)
        else:
            self.cyl("metal_brass", (cx, cy_b, z + 0.47), (cx, cy_b, z + 0.68), 0.022, 0.018, 6)
            self.cyl("porcelain", (cx, cy_b, z + 0.52), (cx, cy_b, z + 0.54), 0.16, 0.16, 10)
            self.cyl("porcelain", (cx, cy_b, z + 0.66), (cx, cy_b, z + 0.68), 0.11, 0.11, 10)
            self.sphere("pastry_berry", cx, cy_b, z + 0.71, 0.045, 0.045, 0.04, 6, 4)

    def banker_lamp(self, cx, cy_b, z):
        self.cyl("metal_brass", (cx, cy_b, z), (cx, cy_b, z + 0.03), 0.08, 0.06, 8)
        self.cyl("metal_brass", (cx, cy_b, z + 0.03), (cx, cy_b, z + 0.34), 0.015, 0.012, 6)
        self.box("lamp_emerald", cx, cy_b, z + 0.36, 0.24, 0.14, 0.09)
        self.box("emissive_lamp", cx, cy_b, z + 0.31, 0.18, 0.10, 0.02)

    def salon_booth(self, cx, cy_b, z):
        """Tufted burgundy velvet wall booth bench + marble tasting table + 2 bentwood chairs."""
        self.box("wood_walnut", cx - 0.58, cy_b, z + 0.46, 0.58, 1.54, 0.90)
        self.box("fabric_coral", cx - 0.50, cy_b, z + 0.42, 0.52, 1.46, 0.16)
        self.box("fabric_coral", cx - 0.74, cy_b, z + 0.76, 0.18, 1.46, 0.58)
        self.cyl("metal_iron", (cx + 0.14, cy_b, z), (cx + 0.14, cy_b, z + 0.72), 0.04, 0.036, 8)
        self.box("marble_cream", cx + 0.14, cy_b, z + 0.74, 0.78, 1.38, 0.05)
        self.box("metal_brass", cx + 0.14, cy_b, z + 0.72, 0.81, 1.41, 0.02)
        for dy in (-0.34, 0.34):
            self.cyl("porcelain", (cx + 0.14, cy_b + dy, z + 0.77), (cx + 0.14, cy_b + dy, z + 0.84), 0.044, 0.050, 7)
            self.cyl("wood_walnut", (cx + 0.72, cy_b + dy, z + 0.42), (cx + 0.72, cy_b + dy, z + 0.46), 0.19, 0.19, 10)
            self.sphere("fabric_mustard", cx + 0.72, cy_b + dy, z + 0.46, 0.17, 0.17, 0.03, 8, 4)
            for lx in (-0.12, 0.12):
                for ly in (-0.12, 0.12):
                    self.cyl("wood_walnut", (cx + 0.72 + lx, cy_b + dy + ly, z), (cx + 0.72 + lx * 0.85, cy_b + dy + ly * 0.85, z + 0.42), 0.016, 0.02, 5)

    def upper_table(self, cx, cy_b, z, seats=4, fabric_a="fabric_coral", fabric_b="fabric_mustard"):
        self.cyl("metal_iron", (cx, cy_b, z), (cx, cy_b, z + 0.05), 0.28, 0.22, 10)
        self.cyl("metal_brass", (cx, cy_b, z + 0.05), (cx, cy_b, z + 0.72), 0.04, 0.036, 8)
        self.cyl("marble_cream", (cx, cy_b, z + 0.72), (cx, cy_b, z + 0.76), 0.56, 0.56, 16)
        self.cyl("metal_brass", (cx, cy_b, z + 0.715), (cx, cy_b, z + 0.755), 0.575, 0.575, 16)
        offs = [(-0.62, 0, fabric_a), (0.62, 0, fabric_b)] + ([(0, -0.62, fabric_b), (0, 0.62, fabric_a)] if seats == 4 else [])
        for dx, dy, fk in offs:
            self.cyl("wood_walnut", (cx + dx, cy_b + dy, z + 0.40), (cx + dx, cy_b + dy, z + 0.44), 0.20, 0.20, 10)
            self.sphere(fk, cx + dx, cy_b + dy, z + 0.44, 0.18, 0.18, 0.03, 8, 4)
            for lx in (-0.13, 0.13):
                for ly in (-0.13, 0.13):
                    self.cyl("wood_walnut", (cx + dx + lx, cy_b + dy + ly, z), (cx + dx + lx * 0.85, cy_b + dy + ly * 0.85, z + 0.40), 0.016, 0.02, 5)
            self.cyl("porcelain", (cx + dx * 0.42, cy_b + dy * 0.42, z + 0.76), (cx + dx * 0.42, cy_b + dy * 0.42, z + 0.84), 0.042, 0.048, 7)

    def olive_tree_pot(self, cx, cy_b, z):
        self.cyl("terracotta", (cx, cy_b, z), (cx, cy_b, z + 0.52), 0.20, 0.28, 12)
        self.cyl("terracotta", (cx, cy_b, z + 0.50), (cx, cy_b, z + 0.58), 0.30, 0.28, 12)
        self.cyl("wood_walnut", (cx, cy_b, z + 0.56), (cx, cy_b, z + 1.56), 0.055, 0.036, 7)
        for k in range(10 if self.is_ultra else 6):
            a = k * math.tau / (10 if self.is_ultra else 6)
            elev = 0.25 + 0.45 * (k % 3) / 2.0
            self.leaf("leaf" if k % 2 else "leaf_light",
                      (cx + math.cos(a) * 0.14, cy_b + math.sin(a) * 0.14, z + 1.48 + elev * 0.25),
                      (math.cos(a), math.sin(a), elev), 0.32, 0.12, arch=0.05)

    def leaf(self, key: str, base, dir_v, length, width, arch=0.04, thick=0.011):
        bm = self.buckets[key]
        d = Vector(dir_v).normalized()
        up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
        side = d.cross(up).normalized()
        norm = side.cross(d).normalized()
        stations = ((0.0, 0.25, 0.0), (0.38, 1.0, 0.72), (0.74, 0.72, 1.0), (1.0, 0.14, 0.48))
        rings = []
        for t, wf, af in stations:
            c = Vector(base) + d * (length * t) + norm * (arch * af)
            hw, ht = width * 0.5 * wf, thick * (0.5 if t < 0.9 else 0.25)
            rings.append([bm.verts.new(self._xf(p)) for p in (c + side * hw, c + norm * ht, c - side * hw, c - norm * ht)])
        fs = []
        for i in range(len(rings) - 1):
            for k in range(4):
                kn = (k + 1) % 4
                fs.append(bm.faces.new([rings[i][k], rings[i][kn], rings[i + 1][kn], rings[i + 1][k]]))
        fs.append(bm.faces.new(rings[0][::-1]))
        fs.append(bm.faces.new(rings[-1]))
        self._uv_box(bm, fs, 1.5)

    # ===== BLOOM-PARITY WOVEN SCALLOPED AWNING =====

    def woven_awning(self, mat_key: str, x0, x1, y_wall, z_top, proj, drop, stripes=10):
        """Continuous curved draped canopy with UV-mapped woven stripes & scalloped piped valance."""
        self.box("wood_walnut", (x0 + x1) * 0.5, y_wall - 0.03, z_top + 0.02, x1 - x0 + 0.08, 0.06, 0.065)
        nx = (stripes * 6) if self.is_ultra else ((stripes * 4) if self.is_full else stripes * 2)
        ribs = [
            (0.00, 0.00, 1.00),
            (0.28, 0.12, 0.80),
            (0.58, 0.36, 0.58),
            (0.84, 0.66, 0.36),
            (0.98, 0.92, 0.22),
            (1.00, 1.00, 0.18),
            (1.00, 1.00, 0.00),  # vertical valance skirt bottom
        ]
        bm = self.buckets[mat_key]
        uv = bm.loops.layers.uv.verify()
        grid = []
        for j, (ty, tz, v_coord) in enumerate(ribs):
            row = []
            for i in range(nx + 1):
                u = i / nx
                x = x0 + (x1 - x0) * u
                y = y_wall - proj * ty
                z = z_top - drop * tz
                if j == 6:
                    # Smooth scalloped droop per stripe cycle (matches Bloom.tsx canopy!)
                    scallop = abs(math.sin(u * stripes * math.pi * 0.5)) if self.is_low else math.sin((u * stripes % 1.0) * math.pi)
                    z -= 0.16 + 0.11 * max(0.0, scallop)
                # Subtle fabric sag between side iron arms
                if 1 <= j <= 4:
                    z -= 0.025 * math.sin(u * math.pi)
                row.append(bm.verts.new(self._xf((x, y, z))))
            grid.append(row)
        # Double-sided cloth thickness handled via DoubleSide in Three.js (clean zero z-fighting!)
        for j in range(len(ribs) - 1):
            v0, v1 = ribs[j][2], ribs[j + 1][2]
            for i in range(nx):
                u0 = (i / nx) * (stripes / 4.0)
                u1 = ((i + 1) / nx) * (stripes / 4.0)
                f = bm.faces.new([grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]])
                for loop, coord in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                    loop[uv].uv = coord
        # Scrolled wrought-iron support arms + brass tip finials
        for sx in (x0 + 0.04, x1 - 0.04):
            self.cyl("metal_iron", (sx, y_wall, z_top - drop), (sx, y_wall - proj + 0.02, z_top - drop), 0.018, 0.018, 6)
            self.cyl("metal_iron", (sx, y_wall, z_top - drop), (sx, y_wall - proj * 0.52, z_top - drop * 0.40), 0.014, 0.014, 6)
            if not self.is_low:
                self.sphere("metal_brass", sx, y_wall - proj, z_top - drop, 0.028, 0.028, 0.028, 7, 4)

    # ===== SHARED ARCHITECTURAL DETAILS =====

    def carriage_lantern(self, x, y_wall, z):
        self.box("metal_iron", x, y_wall - 0.02, z + 0.10, 0.10, 0.036, 0.25)
        if not self.is_low:
            self.tube("metal_iron",
                      [(x, y_wall - 0.03, z + 0.16), (x, y_wall - 0.12, z + 0.18), (x, y_wall - 0.20, z + 0.24), (x, y_wall - 0.22, z + 0.26)],
                      [0.016, 0.013, 0.013, 0.014], segs=6)
            if self.is_ultra:
                self.tube("metal_iron",
                          [(x, y_wall - 0.03, z + 0.04), (x, y_wall - 0.10, z + 0.07), (x, y_wall - 0.16, z + 0.14)],
                          0.0085, segs=5)
        else:
            self.cyl("metal_iron", (x, y_wall - 0.02, z + 0.18), (x, y_wall - 0.22, z + 0.24), 0.014, 0.014, 5)
        cy = y_wall - 0.22
        self.cyl("emissive_lamp", (x, cy, z - 0.11), (x, cy, z + 0.14), 0.078, 0.108, 6)
        self.cyl("metal_iron", (x, cy, z - 0.15), (x, cy, z - 0.105), 0.062, 0.116, 6)
        self.cyl("metal_iron", (x, cy, z + 0.14), (x, cy, z + 0.225), 0.165, 0.055, 6)
        self.cyl("metal_brass", (x, cy, z + 0.22), (x, cy, z + 0.268), 0.042, 0.022, 6)
        if not self.is_low:
            self.sphere("metal_brass", x, cy, z + 0.286, 0.026, 0.026, 0.026, 7, 4)
            self.sphere("metal_brass", x, cy, z - 0.165, 0.022, 0.022, 0.022, 7, 4)
            for k in range(6):
                a = k * math.tau / 6
                self.cyl("metal_iron",
                         (x + math.cos(a) * 0.088, cy + math.sin(a) * 0.088, z - 0.115),
                         (x + math.cos(a) * 0.118, cy + math.sin(a) * 0.118, z + 0.145),
                         0.008, 0.008, 5)

    def blade_sign(self, blade_key: str, x, y_wall, z):
        """Hanging wrought-iron bracket + perpendicular double-sided brass-framed shop blade sign."""
        self.cyl("metal_iron", (x, y_wall, z + 0.34), (x, y_wall - 0.92, z + 0.34), 0.022, 0.020, 6)
        self.tube("metal_iron", [(x, y_wall - 0.02, z + 0.05), (x, y_wall - 0.26, z + 0.14), (x, y_wall - 0.45, z + 0.33)], 0.013, segs=5)
        self.sphere("metal_brass", x, y_wall - 0.94, z + 0.34, 0.036, 0.036, 0.036, 6, 4)
        for ry in (y_wall - 0.28, y_wall - 0.72):
            self.cyl("metal_brass", (x, ry, z + 0.24), (x, ry, z + 0.34), 0.010, 0.010, 5)
        self.box("metal_brass", x, y_wall - 0.50, z, 0.06, 0.66, 0.48)
        self.box(blade_key, x, y_wall - 0.50, z, 0.072, 0.58, 0.40)

    def window_box_flowers(self, x, y, z, width=1.46, seed=0):
        """Bloom-Café-level dense multi-blade leaves, 5-petal rosettes & cascading ivy vines."""
        self.box("wood_walnut", x, y, z + 0.11, width, 0.26, 0.22)
        self.box("wood_oak", x, y, z + 0.23, width + 0.06, 0.30, 0.045)
        if self.is_low:
            for i in range(4):
                fx = x - width * 0.38 + i * (width * 0.76 / 3)
                self.sphere("leaf", fx, y, z + 0.32, 0.18, 0.14, 0.11, 6, 4)
                fc = ("flower_coral", "flower_cream", "flower_rose")[(i + seed) % 3]
                self.sphere(fc, fx, y - 0.03, z + 0.41, 0.075, 0.075, 0.06, 6, 3)
            return
        tufts = 9 if self.is_ultra else 6
        leaves = 7 if self.is_ultra else 5
        for i in range(tufts):
            fx = x - width * 0.44 + i * (width * 0.88 / max(1, tufts - 1))
            fy = y + 0.02 * math.sin(i * 1.9 + seed)
            lk = "leaf" if i % 2 == 0 else "leaf_light"
            for k in range(leaves):
                a = k * math.tau / leaves + i * 0.45 + seed * 0.2
                self.leaf(lk, (fx, fy, z + 0.24), (math.cos(a), math.sin(a) * 0.8, 0.50 + 0.26 * (k % 2)),
                          0.21 + 0.04 * (k % 2), 0.088, arch=0.045, thick=0.011)
            if i % 2 == 0:
                for s in (-1, 1):
                    # Cascading trailing ivy sprig drooping down over the front of the box!
                    self.leaf("leaf", (fx + s * 0.03, y - 0.11, z + 0.23),
                              (s * 0.22, -0.78, -0.58), 0.26 if self.is_ultra else 0.20, 0.084, arch=0.048, thick=0.010)
                    if self.is_ultra:
                        self.leaf("leaf_light", (fx + s * 0.05, y - 0.20, z + 0.08),
                                  (s * 0.12, -0.45, -0.88), 0.18, 0.068, arch=0.032, thick=0.009)
            fc = ("flower_coral", "flower_cream", "flower_rose")[(i + seed) % 3]
            bz = z + 0.41 + 0.065 * (0.5 + 0.5 * math.sin(i * 2.5 + seed))
            by = y - 0.05
            self.cyl("leaf", (fx, fy, z + 0.25), (fx, by, bz - 0.02), 0.011, 0.008, 5)
            petals = 5 if self.is_ultra else 4
            for p in range(petals):
                pa = p * math.tau / petals + i * 0.5
                self.leaf(fc, (fx, by, bz), (math.cos(pa) * 0.9, math.sin(pa) * 0.9, 0.36),
                          0.086, 0.076, arch=-0.022, thick=0.012)
            self.sphere("metal_brass", fx, by, bz + 0.020, 0.022, 0.022, 0.018, 6, 4)

    def recessed_room_window(self, cx, y_wall, cz, w, h, frame_k, shutter_k: str | None = None,
                             room_wall_k="interior_wall_cream", curtain_k="curtain_cream", lit=True, depth=1.55,
                             open_through=False):
        """Real deep furnished room cavity OR open see-through glass pane for walkable upper floors!"""
        iw, ih = w - 0.14, h - 0.14
        if self.is_low:
            self.box("window_warm" if lit else "window_cool", cx, y_wall + 0.10, cz, iw, 0.05, ih)
        elif open_through:
            # Walkable 2nd-floor window: NO solid backing box so players look clearly out to the plaza!
            for s in (-1, 1):
                cw = iw * 0.18
                self.box(curtain_k, cx + s * (iw * 0.5 - cw * 0.52), y_wall + 0.24, cz + 0.03, cw, 0.07, ih - 0.04)
            self.cyl("metal_brass", (cx - iw * 0.48, y_wall + 0.21, cz + ih * 0.46), (cx + iw * 0.48, y_wall + 0.21, cz + ih * 0.46), 0.016, 0.016, 6)
            self.box("glass_upper", cx, y_wall + 0.07, cz, iw, 0.035, ih)
        else:
            # Interior ceiling, floor, back wall, side walls
            self.box(room_wall_k, cx, y_wall + depth, cz, iw + 0.1, 0.08, ih + 0.1)
            self.box("wood_floor_oak", cx, y_wall + depth * 0.5, cz - ih * 0.5, iw + 0.1, depth, 0.08)
            self.box("stucco_cream", cx, y_wall + depth * 0.5, cz + ih * 0.5, iw + 0.1, depth, 0.08)
            for s in (-1, 1):
                self.box(room_wall_k, cx + s * (iw * 0.5), y_wall + depth * 0.5, cz, 0.08, depth, ih + 0.1)
            # Draped curtains inside the jambs!
            for s in (-1, 1):
                cw = iw * 0.22
                self.box(curtain_k, cx + s * (iw * 0.5 - cw * 0.52), y_wall + 0.22, cz + 0.03, cw, 0.09, ih - 0.04)
                if self.is_ultra:
                    self.box(curtain_k, cx + s * (iw * 0.5 - cw * 0.24), y_wall + 0.19, cz + 0.03, cw * 0.42, 0.12, ih - 0.04)
            self.cyl("metal_brass", (cx - iw * 0.48, y_wall + 0.19, cz + ih * 0.46), (cx + iw * 0.48, y_wall + 0.19, cz + ih * 0.46), 0.018, 0.018, 6)
            # Interior pendant lamp & room silhouette furniture (bookshelf / sideboard)
            if lit:
                lp = y_wall + min(0.85, depth * 0.55)
                self.cyl("metal_brass", (cx, lp, cz + ih * 0.5), (cx, lp, cz + ih * 0.20), 0.014, 0.014, 5)
                self.sphere("emissive_lamp", cx, lp, cz + ih * 0.16, 0.13, 0.13, 0.12, 8, 5)
                self.box("emissive_cove", cx, y_wall + depth - 0.10, cz + ih * 0.42, iw * 0.85, 0.06, 0.05)
            # Subtle interior bookcase or sideboard visible through clear glazing
            if depth >= 1.1:
                self.box("wood_walnut", cx + 0.22, y_wall + depth - 0.24, cz - ih * 0.24, iw * 0.44, 0.26, ih * 0.50)
                if self.is_ultra:
                    for b_i in range(4):
                        self.box(("book_red", "book_teal", "book_ochre", "book_navy")[b_i],
                                 cx + 0.04 + b_i * 0.12, y_wall + depth - 0.32, cz - ih * 0.10, 0.07, 0.18, 0.22)
            # Clear glossy glass pane in front of room cavity!
            self.box("glass_upper", cx, y_wall + 0.07, cz, iw, 0.035, ih)

        # Articulated 4-bar hollow window frame + mullions + carved keystone/brackets
        self.box(frame_k, cx, y_wall - 0.06, cz - h * 0.5 + 0.05, w + 0.18, 0.30, 0.13)
        self.box(frame_k, cx, y_wall - 0.04, cz + h * 0.5 - 0.04, w + 0.12, 0.24, 0.15)
        for s in (-1, 1):
            self.box(frame_k, cx + s * (w * 0.5 - 0.06), y_wall - 0.03, cz, 0.12, 0.22, h - 0.08)
        self.box(frame_k, cx, y_wall + 0.02, cz, 0.062, 0.07, ih)
        self.box(frame_k, cx, y_wall + 0.02, cz + h * 0.08, iw, 0.07, 0.058)
        if not self.is_low:
            self.box(frame_k, cx, y_wall + 0.02, cz - h * 0.20, iw, 0.055, 0.048)
        if self.is_ultra:
            self.box("stone_limestone", cx, y_wall - 0.15, cz + h * 0.5 + 0.06, 0.26, 0.14, 0.26)
            for s in (-1, 1):
                self.box("stone_limestone", cx + s * (w * 0.42), y_wall - 0.13, cz - h * 0.5 - 0.07, 0.14, 0.18, 0.18)
        if shutter_k:
            for s in (-1, 1):
                sx = cx + s * (w * 0.5 + 0.23)
                self.box(shutter_k, sx, y_wall - 0.05, cz, 0.42, 0.075, h - 0.08)
                if not self.is_low:
                    slats = 11 if self.is_ultra else 6
                    for j in range(slats):
                        sz = cz - h * 0.40 + j * (h * 0.80 / max(1, slats - 1))
                        self.box("wood_walnut" if shutter_k == "wood_teal" else "metal_iron", sx, y_wall - 0.095, sz, 0.32, 0.032, 0.044, rx=0.28)

    def fluted_pilaster(self, x, y_wall, z_bot, height, body_k, cap_k="stone_limestone", base_k="stone_granite", width=0.58):
        self.box(base_k, x, y_wall - 0.09, z_bot + 0.29, width + 0.14, 0.46, 0.58)
        self.box(body_k, x, y_wall - 0.05, z_bot + height * 0.5, width, 0.38, height)
        self.box(cap_k, x, y_wall - 0.11, z_bot + height - 0.12, width + 0.16, 0.48, 0.24)
        if not self.is_low:
            flutes = 5 if self.is_ultra else 3
            for i in range(flutes):
                fx = x - width * 0.32 + i * (width * 0.64 / max(1, flutes - 1))
                self.box(cap_k if self.is_ultra else body_k, fx, y_wall - 0.24, z_bot + height * 0.50, 0.042, 0.04, height - 1.10)

    def bistro_set_inside(self, cx, cy, cz, fabric_k="fabric_coral"):
        """Marble-topped round pedestal café table + 2 curved bentwood chairs + cups inside window bay."""
        self.cyl("metal_iron", (cx, cy, cz), (cx, cy, cz + 0.05), 0.24, 0.20, 10)
        self.cyl("metal_iron", (cx, cy, cz + 0.05), (cx, cy, cz + 0.72), 0.036, 0.032, 8)
        self.cyl("marble_cream", (cx, cy, cz + 0.72), (cx, cy, cz + 0.76), 0.42, 0.42, 16)
        self.cyl("metal_brass", (cx, cy, cz + 0.715), (cx, cy, cz + 0.755), 0.435, 0.435, 16)
        # Porcelain teacup & saucer + tiny vase
        self.cyl("porcelain", (cx - 0.14, cy + 0.06, cz + 0.76), (cx - 0.14, cy + 0.06, cz + 0.78), 0.065, 0.075, 8)
        self.cyl("porcelain", (cx - 0.14, cy + 0.06, cz + 0.78), (cx - 0.14, cy + 0.06, cz + 0.85), 0.042, 0.050, 8)
        self.cyl("coffee_dark", (cx - 0.14, cy + 0.06, cz + 0.84), (cx - 0.14, cy + 0.06, cz + 0.852), 0.040, 0.040, 8)
        if self.is_ultra:
            self.cyl("porcelain", (cx, cy, cz + 0.76), (cx, cy, cz + 0.90), 0.038, 0.025, 8)
            self.sphere("flower_rose", cx, cy, cz + 0.95, 0.045, 0.045, 0.045, 6, 4)
        for s in (-1, 1):
            chx = cx + s * 0.62
            self.cyl("wood_walnut", (chx, cy, cz + 0.40), (chx, cy, cz + 0.44), 0.21, 0.21, 12)
            self.sphere(fabric_k, chx, cy, cz + 0.44, 0.19, 0.19, 0.032, 10, 5)
            for lx in (-0.14, 0.14):
                for ly in (-0.14, 0.14):
                    self.cyl("wood_walnut", (chx + lx, cy + ly, cz), (chx + lx * 0.85, cy + ly * 0.85, cz + 0.41), 0.017, 0.022, 6)
            # Arched backrest tube facing table
            bx = chx + s * 0.17
            self.tube("wood_walnut", [(bx, cy - 0.16, cz + 0.42), (bx + s * 0.04, cy - 0.14, cz + 0.72),
                                      (bx + s * 0.05, cy, cz + 0.88), (bx + s * 0.04, cy + 0.14, cz + 0.72),
                                      (bx, cy + 0.16, cz + 0.42)], 0.016, segs=6)

    def reading_armchair(self, cx, cy, cz, fabric_k="fabric_velvet", rz=0.0):
        """Plush upholstered reading armchair for Folio & Tea window nooks."""
        self.push((cx, cy, cz), rz=rz)
        self.box(fabric_k, 0, 0, 0.30, 0.76, 0.74, 0.28)
        self.box(fabric_k, 0, 0.26, 0.62, 0.76, 0.22, 0.62)
        for s in (-1, 1):
            self.box(fabric_k, s * 0.34, -0.02, 0.48, 0.14, 0.68, 0.32)
            for t in (-1, 1):
                self.cyl("wood_walnut", (s * 0.30, t * 0.28, 0.0), (s * 0.28, t * 0.26, 0.18), 0.028, 0.036, 6)
        self.box("fabric_mustard", -0.10, 0.09, 0.54, 0.32, 0.12, 0.30, rx=0.22, rz=0.18)
        self.pop()

    def chalkboard(self, chalk_key: str, x, y, z, rz=0.0):
        self.push((x, y, z), rz=rz)
        for s in (-1, 1):
            self.box("wood_walnut", 0, s * 0.20, 0.52, 0.62, 0.04, 1.04, rx=s * 0.16)
        self.sign_quad(chalk_key, 0, -0.226, 0.56, 0.52, 0.78, rx=-0.16)
        self.box("metal_brass", 0, 0.0, 0.22, 0.54, 0.30, 0.02)
        self.pop()

    def build_hinged_door(self, door_id: str, hinge_x: float, hinge_y: float,
                          leaf_w: float, leaf_h: float, swing_dir: int, wood_k: str):
        """Build an independently hinged French door leaf pivoted exactly at its outer vertical edge."""
        parent_xf = self.stack[-1]
        wp = parent_xf @ Vector((hinge_x, hinge_y, 0.0))
        rz = parent_xf.to_euler("XYZ").z
        saved_buckets = self.buckets
        saved_stack = self.stack
        local_buckets = {k: bmesh.new() for k in self.mats}
        self.buckets = local_buckets
        self.stack = [Matrix.Identity(4)]

        cx = swing_dir * (leaf_w * 0.5)
        hx = swing_dir * (leaf_w - 0.09)
        glass_w = leaf_w - 0.40
        glass_h = leaf_h - 1.24
        glass_cz = 1.00 + glass_h * 0.5 + 0.06
        if not self.is_low:
            self.box(wood_k, cx, 0.0, 0.56, leaf_w, 0.12, 1.00)
            self.box(wood_k, cx, 0.0, leaf_h - 0.10, leaf_w, 0.12, 0.28)
            for ex in (-leaf_w * 0.5 + 0.10, leaf_w * 0.5 - 0.10):
                self.box(wood_k, cx + ex, 0.0, glass_cz, 0.20, 0.12, glass_h + 0.04)
            self.box("glass_shop", cx, 0.0, glass_cz, glass_w, 0.04, glass_h)
            self.box(wood_k, cx, 0.0, glass_cz, glass_w, 0.065, 0.05)
        else:
            self.box(wood_k, cx, 0.0, 0.04 + leaf_h * 0.5, leaf_w, 0.12, leaf_h)
            self.box("window_warm", cx, -0.06, glass_cz + 0.08, glass_w - 0.06, 0.04, glass_h + 0.10)
            # Also add interior glass pane on back of Low door so it reads nicely from inside!
            self.box("window_warm", cx, 0.06, glass_cz + 0.08, glass_w - 0.06, 0.04, glass_h + 0.10)
        # Brass kickplate & double-sided brass handles (visible both outdoors & indoors!)
        for sy in (-1, 1):
            self.box("metal_brass", cx, sy * 0.072, 0.32, leaf_w * 0.72, 0.025, 0.28)
            self.box("metal_brass", hx, sy * 0.10, 1.12, 0.056, 0.075, 0.36)

        self.buckets = saved_buckets
        self.stack = saved_stack
        self.doors.append((door_id, wp, rz, local_buckets))

    def potted_urn(self, x, y, z, seed=0):
        self.cyl("stone_limestone", (x, y, z), (x, y, z + 0.12), 0.22, 0.19, 8)
        self.cyl("terracotta", (x, y, z + 0.12), (x, y, z + 0.48), 0.16, 0.26, 10)
        self.cyl("terracotta", (x, y, z + 0.48), (x, y, z + 0.56), 0.28, 0.25, 10)
        self.cyl("wood_walnut", (x, y, z + 0.54), (x, y, z + 0.88), 0.045, 0.038, 6)
        # Low keeps a lightweight static sphere; Full & Ultra get lush animated HeroPottedLeaves sprigs!
        if self.is_low:
            self.sphere("leaf", x, y, z + 1.04, 0.28, 0.28, 0.28, 7, 5)
            return
        for k in range(3):
            a = k * math.tau / 3 + seed * 0.7
            self.cyl("wood_walnut", (x, y, z + 0.82), (x + math.cos(a) * 0.12, y + math.sin(a) * 0.12, z + 0.98), 0.022, 0.014, 5)

    def downpipe(self, x, y, height):
        self.cyl("metal_iron", (x, y, 0.0), (x, y, height), 0.055, 0.055, 7)
        for zh in (1.2, 3.8, height - 0.6):
            if zh < height:
                self.cyl("metal_iron", (x, y, zh), (x, y, zh + 0.08), 0.072, 0.072, 7)

    def balcony_scrolls(self, wx, y_front, bz, width, bars):
        """Wrought-iron Juliet/continuous balcony railing with circular filigree top band."""
        self.box("stone_limestone", wx, y_front + 0.18, bz + 0.02, width + 0.12, 0.50, 0.13)
        self.box("metal_iron", wx, y_front, bz + 0.72, width, 0.058, 0.058)
        if not self.is_low:
            self.box("metal_iron", wx, y_front, bz + 0.56, width, 0.036, 0.036)
        for bi in range(bars):
            bx = wx - (width - 0.12) * 0.5 + bi * ((width - 0.12) / max(1, bars - 1))
            self.box("metal_iron", bx, y_front, bz + 0.38, 0.034, 0.034, 0.68)
            if self.is_ultra and bi < bars - 1 and bi % 2 == 0:
                rx = bx + ((width - 0.12) / max(1, bars - 1)) * 0.5
                self.sphere("metal_brass", rx, y_front, bz + 0.64, 0.042, 0.022, 0.042, 6, 4)

    def perforated_wall(self, wall_k: str, w: float, z0: float, z1: float, y_center: float, thick: float,
                        openings: list[tuple[float, float, float, float]]):
        """Build a solid exterior wall slab with TRUE open cutouts for (cx, cz, ow, oh) windows."""
        # Sort openings left-to-right; keep low spandrel, top lintel, vertical piers, and band between openings
        y0, y1 = y_center, y_center
        if not openings:
            self.box(wall_k, 0, y0, (z0 + z1) * 0.5, w, thick, z1 - z0)
            return
        # Group openings by vertical band (cz, oh) so multi-story walls work in one call
        bands: list[tuple[float, float, list[tuple[float, float, float, float]]]] = []
        for op in sorted(openings, key=lambda o: (round(o[1], 2), o[0])):
            if bands and abs(bands[-1][0] - op[1]) < 0.2:
                bands[-1][2].append(op)
            else:
                bands.append((op[1], op[3], [op]))
        bands.sort(key=lambda b: b[0])
        cur_z = z0
        for cz, oh, row in bands:
            oz0, oz1 = cz - oh * 0.5, cz + oh * 0.5
            if oz0 > cur_z + 0.01:
                self.box(wall_k, 0, y0, (cur_z + oz0) * 0.5, w, thick, oz0 - cur_z)
            # Piers across this horizontal window band
            cur_x = -w * 0.5
            for cx, _, ow, _ in sorted(row, key=lambda o: o[0]):
                ox0, ox1 = cx - ow * 0.5, cx + ow * 0.5
                if ox0 > cur_x + 0.01:
                    self.box(wall_k, (cur_x + ox0) * 0.5, y0, (oz0 + oz1) * 0.5, ox0 - cur_x, thick, oz1 - oz0)
                cur_x = ox1
            if w * 0.5 > cur_x + 0.01:
                self.box(wall_k, (cur_x + w * 0.5) * 0.5, y0, (oz0 + oz1) * 0.5, w * 0.5 - cur_x, thick, oz1 - oz0)
            cur_z = oz1
        if z1 > cur_z + 0.01:
            self.box(wall_k, 0, y0, (cur_z + z1) * 0.5, w, thick, z1 - cur_z)

    def _dormer_roof(self, dx, y0, y1, z_base, z_peak, half_w=0.80, key="roof_zinc"):
        self.push((dx, 0.0, 0.0))
        self.prism_xz(key, [(-half_w, z_base), (half_w, z_base), (0.0, z_peak)], y0, y1)
        self.pop()

    # ===== HERO BUILDING 1: ROSE BAKERY (D01_Bakery_Euro) =====

    def build_rose_bakery(self):
        self.push((-14.5, 16.0, 0.0), rz=-0.22)
        W, D = 10.5, 9.5
        yc = 0.50  # front stays locked at y=-4.25; rear expands to y=+5.25 (9.5m deep!)
        # Hollow 2-story shell with TRUE perforated front & side upper windows!
        self.box("stone_limestone", 0, yc, 0.10, W, D, 0.20)
        self.box("stucco_rose", 0, 5.25 - 0.22, 5.25, W, 0.44, 10.50)   # full rear wall (back @ +5.25)
        self.box("stucco_rose", 0, yc, 10.5 - 0.15, W, D, 0.30)         # attic cap slab
        for s in (-1, 1):
            # Side ground-floor solid walls (full 9.5m depth!)
            self.box("stucco_rose", s * (W * 0.5 - 0.22), yc, 2.05, 0.44, D, 4.10)
            # Side upper walls perforated around 2-story side windows (centered around yc)
            self.push((s * (W * 0.5 - 0.22), yc, 0.0), rz=s * math.pi * 0.5)
            side_ops = [
                (-2.0, 4.65 + 1.05, 1.38, 1.82), (2.0, 4.65 + 1.05, 1.38, 1.82),
                (-2.0, 4.65 + 3.25 + 1.05, 1.38, 1.82), (2.0, 4.65 + 3.25 + 1.05, 1.38, 1.82),
            ]
            self.perforated_wall("stucco_rose", D, 4.0, 10.5, 0.0, 0.44, side_ops)
            self.pop()
        # Perforated front upper wall locked at y=-4.25
        front_ops = [(wx, 4.65 + fl * 3.25 + 1.05, 1.60, 2.00) for fl in (0, 1) for wx in (-3.28, 0.0, 3.28)]
        self.perforated_wall("stucco_rose", W, 4.0, 10.5, -4.25 + 0.22, 0.44, front_ops)

        # ---- FULL 10.5 x 9.5m TWO-STORY PARISIAN BOULANGERIE & PATISSERIE SALON ----
        if not self.is_low:
            # Checkered Parisian marble tile floor across FULL 9.4m hall!
            cols, rows = (8, 8) if not self.is_ultra else (10, 10)
            tw, td = (W - 0.96) / cols, 9.0 / rows
            for r in range(rows):
                for c in range(cols):
                    k = "tile_floor_cream" if (r + c) % 2 == 0 else "tile_floor_bordeaux"
                    self.box(k, -(W - 0.96) * 0.5 + (c + 0.5) * tw, -4.20 + (r + 0.5) * td, 0.21, tw - 0.01, td - 0.01, 0.03)
            # Subway-tile dado + rose plaster walls along sides & back + warm cove strips!
            self.box("tile_back", 0, 4.78, 1.45, W - 0.96, 0.08, 2.50)
            self.box("interior_wall_rose", 0, 4.78, 3.30, W - 0.96, 0.08, 1.40)
            self.box("interior_wall_rose", 0, 4.78, 5.70, W - 0.96, 0.08, 3.10)
            self.box("emissive_cove", 0, 4.66, 3.92, W - 1.4, 0.09, 0.07)
            for s in (-1, 1):
                self.box("tile_back", s * (W * 0.5 - 0.46), yc, 1.10, 0.06, D - 0.70, 1.80)
                self.box("interior_wall_rose", s * (W * 0.5 - 0.46), yc, 2.95, 0.06, D - 0.70, 2.00)
                # Perforate upper interior lining around the exact 2nd-floor side window cutouts!
                self.push((s * (W * 0.5 - 0.46), yc, 0.0), rz=s * math.pi * 0.5)
                self.perforated_wall("interior_wall_cream", D - 0.70, 4.15, 7.25, 0.0, 0.06,
                                     [(-2.0, 4.65 + 1.05, 1.38, 1.82), (2.0, 4.65 + 1.05, 1.38, 1.82)])
                self.pop()
            # Mezzanine floor slab (y from -4.20 to +4.80) leaving exact east stairwell void x in [3.45, 4.77], y_b in [-0.60, +3.80]!
            self.box("wood_floor_oak", -0.66, 0.30, 4.10, 8.22, 9.00, 0.16)   # west main slab (-4.77 to +3.45)
            self.box("wood_floor_oak", 4.11, -2.40, 4.10, 1.32, 3.60, 0.16)   # front east bay (y=-4.20 to -0.60)
            self.box("wood_floor_oak", 4.11, 4.30, 4.10, 1.32, 1.00, 0.16)    # north landing (y=+3.80 to +4.80)
            # Ground-floor ceiling cove under slab + upper salon ceiling (z=7.22)
            self.box("stucco_cream", -0.66, 0.30, 7.22, W - 0.90, D - 0.60, 0.14)
            # Mezzanine brass & iron balustrade guarding the stairwell!
            self.cyl("metal_brass", (3.45, -0.60, 5.08), (3.45, 3.80, 5.08), 0.025, 0.025, 7)
            for bi in range(9):
                self.cyl("metal_iron", (3.45, -0.60 + bi * 0.55, 4.18), (3.45, -0.60 + bi * 0.55, 5.08), 0.015, 0.015, 5)
            self.cyl("metal_brass", (3.45, -0.60, 5.08), (4.76, -0.60, 5.08), 0.025, 0.025, 7)

            # Walnut & brass staircase on East wall (gltf startZ=0.60 -> endZ=-3.80!)
            self.indoor_staircase(3.55, 4.65, 0.60, -3.80, 0.225, 4.18, steps=16, rail_side="west")

            # GRAND PATISSERIE SHOWCASE & ESPRESSO BAR (x=-1.45, gltf z=0.25 -> y_b=-0.25!)
            self.box("wood_walnut", -1.45, -0.25, 0.72, 4.66, 0.96, 1.02)
            self.box("marble_cream", -1.45, -0.25, 1.26, 4.80, 1.10, 0.08)
            for si in range(8):
                self.box("wood_oak", -3.45 + si * 0.57, -0.74, 0.72, 0.26, 0.05, 0.88)
            self.box("glass_pastry", -2.25, -0.25, 1.62, 2.72, 0.74, 0.64)
            # Hollow 4-bar brass rim around clear top glass so pastries show through cleanly!
            for sy in (-0.37, 0.37):
                self.box("metal_brass", -2.25, -0.25 + sy, 1.94, 2.76, 0.032, 0.032)
            for sx in (-1.37, 1.37):
                self.box("metal_brass", -2.25 + sx, -0.25, 1.94, 0.032, 0.76, 0.032)
            for shz in (1.34, 1.62):
                self.box("marble_cream", -2.25, -0.25, shz, 2.58, 0.58, 0.03)
                for pi in range(6 if self.is_ultra else 4):
                    px = -3.22 + pi * (1.94 / max(1, (5 if self.is_ultra else 3)))
                    if pi % 2 == 0:
                        self.sphere("pastry_gold", px, -0.26, shz + 0.09, 0.12, 0.11, 0.08, 8, 5)
                    else:
                        self.cyl("pastry_cream", (px, -0.26, shz + 0.02), (px, -0.26, shz + 0.10), 0.10, 0.10, 8)
                        self.sphere("pastry_berry", px, -0.26, shz + 0.12, 0.08, 0.08, 0.04, 7, 4)
            self.box("metal_chrome", 0.25, -0.20, 1.56, 0.96, 0.52, 0.54)
            self.box("metal_brass", 0.25, -0.46, 1.62, 0.98, 0.05, 0.14)
            for gx in (0.02, 0.48):
                self.cyl("porcelain", (gx, -0.26, 1.83), (gx, -0.26, 1.91), 0.045, 0.055, 7)

            # ARCHED BRICK ARTISAN HEARTH OVEN (x=-0.30, gltf z=-4.15 -> y_b=+4.15!)
            self.brick_hearth_oven(-0.30, 4.15, 0.225)

            # Tall walnut bread cooling rack loaded with golden boules (x=+2.20, y_b=+4.25)
            self.box("wood_walnut", 2.20, 4.25, 1.48, 1.44, 0.58, 2.50)
            for shz in (0.85, 1.42, 1.98, 2.52):
                self.box("wood_oak", 2.20, 4.25, shz, 1.38, 0.54, 0.05)
                for bi in range(4):
                    self.sphere("pastry_gold", 1.72 + bi * 0.32, 4.18, shz + 0.12, 0.13, 0.12, 0.09, 7, 4)

            # Tufted burgundy salon booth & tasting table (x=-3.35, y_b=+2.55!)
            self.salon_booth(-3.35, 2.55, 0.225)
            # Potted indoor olive tree in NW corner (x=-4.12, y_b=+4.20)
            self.olive_tree_pot(-4.12, 4.20, 0.225)

            # Framed Parisian pastry art along west & east walls
            for sx in (-1, 1):
                self.box("metal_brass", sx * 4.70, 0.85, 2.55, 0.06, 1.08, 1.32)
                self.sign_quad("art_bakery", sx * 4.66, 0.85, 2.55, 0.96, 1.18, rz=sx * math.pi * 0.5)

            # Foreground bistro sets visible straight through bay windows!
            self.bistro_set_inside(-3.28, -3.16, 0.225, "fabric_coral")
            self.bistro_set_inside(3.28, -3.16, 0.225, "fabric_mustard")

            # Ground hanging opal brass pendant globes (tucked high enough to stay clear of camera!)
            for px, py in ((-3.28, -3.16), (3.28, -3.16), (-1.45, -0.25), (0.0, -2.50), (-2.80, 2.55), (-0.30, 2.75)):
                self.cyl("metal_brass", (px, py, 4.02), (px, py, 3.30), 0.014, 0.014, 5)
                self.sphere("emissive_lamp", px, py, 3.19, 0.11, 0.11, 0.11, 10 if self.is_ultra else 7, 6)
                self.cyl("metal_brass", (px, py, 3.31), (px, py, 3.36), 0.05, 0.025, 6)

            # ---- UPPER PASTRY SALON MEZZANINE (y_b = -gltf_z, z=4.18) ----
            self.woven_rug(-2.20, 3.15, 4.18, 2.50, 2.30, "rug_burgundy", "rug_gold")
            self.upper_table(-2.90, -2.15, 4.18, seats=4, fabric_a="fabric_coral", fabric_b="fabric_mustard")
            self.upper_table(0.15, -2.15, 4.18, seats=2, fabric_a="fabric_mustard", fabric_b="fabric_coral")
            self.upper_table(3.00, -2.15, 4.18, seats=2, fabric_a="fabric_coral", fabric_b="fabric_mustard")
            self.sofa_nook(-2.20, 3.85, 4.18, "fabric_coral", "fabric_mustard", rz=math.pi)
            self.coffee_table_props(-2.20, 2.55, 4.18, "marble_cream", teapot=False)
            self.upper_table(1.15, 2.20, 4.18, seats=4, fabric_a="fabric_coral", fabric_b="fabric_mustard")
            self.box("metal_brass", -2.20, 4.72, 5.95, 1.32, 0.06, 1.18)
            self.sign_quad("art_bakery", -2.20, 4.68, 5.95, 1.20, 1.06)
            for px, py in ((-2.90, -2.15), (0.15, -2.15), (1.15, 2.20), (-2.20, 2.85)):
                self.cyl("metal_brass", (px, py, 7.15), (px, py, 6.25), 0.014, 0.014, 5)
                self.sphere("emissive_lamp", px, py, 6.13, 0.14, 0.14, 0.14, 8, 5)
        else:
            # Roomy Low walk-in bakery hall with hearth oven & mezzanine staircase silhouette!
            self.box("tile_floor_cream", 0, yc, 0.21, W - 0.96, 9.0, 0.03)
            self.box("interior_wall_rose", 0, 4.78, 2.05, W - 0.96, 0.10, 3.80)
            self.box("stucco_cream", 0, yc, 4.02, W - 0.96, 9.0, 0.14)
            for s in (-1, 1):
                self.box("interior_wall_cream", s * (W * 0.5 - 0.46), yc, 2.05, 0.08, 9.0, 3.80)
            self.box("wood_walnut", -1.45, -0.25, 0.72, 4.66, 0.96, 1.02)
            self.box("marble_cream", -1.45, -0.25, 1.26, 4.80, 1.10, 0.08)
            self.brick_hearth_oven(-0.30, 4.15, 0.225)
            self.indoor_staircase(3.55, 4.65, 0.60, -3.80, 0.225, 4.18, steps=16, rail_side="west")

        # ---- EXTERIOR STOREFRONT (LOCKED AT y=-4.25) ----
        for px in (-4.92, -1.62, 1.62, 4.92):
            self.fluted_pilaster(px, -4.18, 0.0, 4.0, "wood_bordeaux", "stone_limestone", "stone_granite", 0.58)
        self.box("wood_bordeaux", 0, -4.16, 3.76, W - 0.08, 0.36, 0.50)
        self.box("metal_brass", 0, -4.40, 4.20, 6.2, 0.22, 0.90)
        self.box("wood_bordeaux", 0, -4.46, 4.20, 5.96, 0.12, 0.74)
        self.sign_quad("sign_bakery", 0, -4.53, 4.20, 5.86, 0.68)
        if not self.is_low:
            for s in (-1, 1):
                self.sphere("emissive_lamp", s * 2.78, -4.55, 4.20, 0.06, 0.06, 0.06, 7, 4)

        for sx in (-3.28, 3.28):
            self.box("wood_bordeaux", sx, -4.16, 0.36, 2.76, 0.32, 0.72)
            self.box("stone_limestone", sx, -4.24, 0.75, 2.90, 0.38, 0.11)
            if not self.is_low:
                self.box("glass_shop", sx, -4.18, 2.12, 2.66, 0.04, 2.62)
            else:
                self.box("window_warm", sx, -4.08, 2.12, 2.62, 0.08, 2.58)
            self.box("wood_bordeaux", sx, -4.22, 2.12, 0.062, 0.09, 2.64)
            self.box("wood_bordeaux", sx, -4.22, 2.74, 2.72, 0.09, 0.065)
            self.woven_awning("awning_rose", sx - 1.46, sx + 1.46, -4.26, 3.62, 1.24, 0.50, stripes=10)

        # Center bordeaux French double doorway (independently hinged swinging doors!)
        self.box("stone_limestone", 0, -4.26, 0.06, 2.90, 0.48, 0.12)
        self.build_hinged_door("RoseBakery_L", -1.24, -4.18, 1.18, 2.56, 1, "wood_bordeaux")
        self.build_hinged_door("RoseBakery_R", 1.24, -4.18, 1.18, 2.56, -1, "wood_bordeaux")
        self.box("wood_bordeaux", 0, -4.22, 2.64, 2.68, 0.20, 0.12)
        self.box("glass_shop" if not self.is_low else "window_warm", 0, -4.20, 3.00, 2.28, 0.05, 0.62)
        if not self.is_low:
            for k in range(5):
                ang = (k - 2) * 0.42
                self.cyl("metal_brass", (0, -4.25, 2.72), (math.sin(ang) * 0.82, -4.25, 2.72 + math.cos(ang) * 0.54), 0.014, 0.014, 5)

        for lx in (-1.38, 1.38):
            self.carriage_lantern(lx, -4.26, 2.48)

        if not self.is_low:
            self.potted_urn(-4.95, -4.64, 0.0, seed=1)
            self.potted_urn(4.95, -4.64, 0.0, seed=2)
            self.chalkboard("chalk_bakery", -1.96, -4.74, 0.0, rz=0.14)
            self.blade_sign("blade_bakery", -4.92, -4.28, 3.85)
            self.box("wood_oak", 3.30, -4.54, 0.22, 0.92, 0.42, 0.42)
            for b_i in range(5):
                self.cyl("pastry_gold", (2.98 + b_i * 0.16, -4.54, 0.30), (2.98 + b_i * 0.16 + 0.05, -4.50, 0.72), 0.048, 0.042, 7)

        for fz in (4.0, 7.25, 10.5):
            self.box("stone_limestone", 0, yc, fz, W + 0.46, D + 0.46, 0.28)
            if self.is_ultra and fz in (4.0, 10.5):
                for cx in range(-12, 13):
                    self.box("stone_limestone", cx * 0.42, -4.34, fz - 0.18, 0.14, 0.24, 0.18)
        if not self.is_low:
            for sx in (-1, 1):
                for q in range(12):
                    qz = 4.35 + q * 0.52
                    self.box("stone_limestone", sx * (W * 0.5 - 0.12), -4.18, qz, 0.36 if q % 2 == 0 else 0.26, 0.24, 0.36)
                self.downpipe(sx * (W * 0.5 - 0.10), -4.28, 10.5)

        # Upper front windows looking straight out from the live Pastry Salon!
        for fl in (0, 1):
            bz = 4.65 + fl * 3.25
            for wx in (-3.28, 0.0, 3.28):
                lit = (fl + (1 if wx == 0 else 0)) % 2 == 0
                curt = "curtain_cream" if fl == 0 else "curtain_burgundy"
                self.recessed_room_window(wx, -4.34, bz + 1.05, 1.72, 2.12, "stucco_cream", "roof_slate",
                                          room_wall_k="interior_wall_rose" if fl == 0 else "interior_wall_cream",
                                          curtain_k=curt, lit=lit, depth=0.32 if fl == 0 else 1.45,
                                          open_through=(fl == 0))
                self.balcony_scrolls(wx, -4.62, bz, 1.92, 11 if self.is_ultra else (7 if self.is_full else 5))
                self.window_box_flowers(wx, -4.46, bz + 0.10, width=1.46, seed=fl * 5 + int(wx))

        # Side walls — ground + 2 upper floors (fl==0 open_through for Pastry Salon views!)
        for sx in (-1, 1):
            self.push((sx * W * 0.5, yc, 0.0), rz=sx * math.pi * 0.5)
            for fl in (0, 1):
                bz = 4.65 + fl * 3.25
                for wx in (-2.0, 2.0):
                    self.recessed_room_window(wx, -0.14, bz + 1.05, 1.48, 1.92, "stucco_cream",
                                              "roof_slate" if not self.is_low else None,
                                              room_wall_k="interior_wall_cream", curtain_k="curtain_cream",
                                              lit=(fl == 0 and wx < 0), depth=0.32 if fl == 0 else 1.25,
                                              open_through=(fl == 0))
            for wx in (-2.0, 2.0):
                self.recessed_room_window(wx, -0.14, 2.18, 1.48, 1.92, "stucco_cream",
                                          "roof_slate" if not self.is_low else None,
                                          room_wall_k="interior_wall_rose", curtain_k="curtain_burgundy",
                                          lit=(wx > 0), depth=0.32)
            self.pop()

        # Tapered Haussmann mansard roof centered over expanded 9.5m footprint!
        self.frustum("roof_slate", (W - 0.06, D - 0.06), (W - 1.55, D - 1.55), 10.64, 12.55, ox=0.0, oy=yc)
        self.box("roof_zinc", 0, yc, 12.60, W - 1.52, D - 1.52, 0.18)
        self.box("metal_brass", 0, yc - (D - 1.55) * 0.5, 12.78, W - 1.60, 0.06, 0.14)
        if self.is_ultra:
            for i in range(19):
                fx = -4.3 + i * 0.48
                self.cyl("metal_brass", (fx, yc - (D - 1.55) * 0.5, 12.84), (fx, yc - (D - 1.55) * 0.5, 13.08), 0.024, 0.008, 5)
            for i in range(15):
                rx = -4.75 + i * 0.68
                self.cyl("roof_slate_alt", (rx, yc - D * 0.5 + 0.02, 10.68), (rx * 0.85, yc - (D - 1.55) * 0.5 - 0.01, 12.54), 0.032, 0.028, 4)
        for dx in (-3.28, 0.0, 3.28):
            for s in (-1, 1):
                self.box("stucco_cream", dx + s * 0.62, -3.96, 11.46, 0.16, 1.05, 1.38)
            self.box("stucco_cream", dx, -3.96, 12.10, 1.40, 1.05, 0.14)
            self.box("stucco_cream", dx, -3.96, 10.82, 1.40, 1.05, 0.14)
            self.box("interior_wall_cream", dx, -3.48, 11.46, 1.12, 0.08, 1.18)
            self._dormer_roof(dx, -4.58, -3.36, 12.15, 12.68, 0.82, "roof_zinc")
            self.recessed_room_window(dx, -4.44, 11.44, 0.94, 0.96, "stucco_cream", room_wall_k="interior_wall_cream", lit=(dx == 0.0), depth=0.80)
        for cx in (-3.8, 3.8):
            self.box("brick_warm", cx, 2.5, 13.15, 0.88, 0.88, 1.85)
            self.box("stone_limestone", cx, 2.5, 14.12, 1.04, 1.04, 0.16)
            for p_off in (-0.20, 0.20):
                self.cyl("terracotta", (cx + p_off, 2.5, 14.20), (cx + p_off, 2.5, 14.66), 0.125, 0.095, 8)
                if self.is_ultra:
                    self.cyl("terracotta", (cx + p_off, 2.5, 14.62), (cx + p_off, 2.5, 14.70), 0.115, 0.115, 8)
        self.pop()

    # ===== HERO BUILDING 2: FOLIO & TEA BOOKSHOP (D01_Bookstore_Cafe) =====

    def build_folio_tea(self):
        self.push((16.5, 15.0, 0.0), rz=0.18)
        W, D = 11.0, 10.0
        yc = 1.00  # front stays locked at y=-4.00; rear expands to y=+6.00 (10m deep!)
        self.box("stone_granite", 0, yc, 0.10, W, D, 0.20)
        # Full-depth 2-story Victorian brick shell with TRUE perforated front & side upper windows!
        self.box("brick_warm", 0, 6.00 - 0.22, 3.75, W, 0.44, 7.50)   # full rear wall (back @ +6.00)
        self.box("brick_warm", 0, yc, 7.50 - 0.15, W, D, 0.30)        # roof cap slab
        for s in (-1, 1):
            self.box("brick_warm", s * (W * 0.5 - 0.22), yc, 2.05, 0.44, D, 4.10)
            self.push((s * (W * 0.5 - 0.22), yc, 0.0), rz=s * math.pi * 0.5)
            self.perforated_wall("brick_warm", D, 4.10, 7.50, 0.0, 0.44, [(-2.0, 5.82, 1.38, 1.82), (2.0, 5.82, 1.38, 1.82)])
            self.pop()
        self.perforated_wall("brick_warm", W, 4.10, 7.50, -4.00 + 0.22, 0.44,
                             [(wx, 5.82, 1.68, 2.00) for wx in (-3.40, 0.0, 3.40)])

        book_keys = ("book_red", "book_teal", "book_ochre", "book_navy", "book_plum")

        # ---- FULL 11.0 x 10.0m TWO-STORY VICTORIAN BOOKSHOP & TEA SANCTUARY ----
        # Dark-teal wainscot + crisp oak dado chair rail + heritage sage plaster walls
        if not self.is_low:
            # Warm oak plank floor across entire 10m depth!
            self.box("wood_floor_oak", 0, yc, 0.21, W - 0.96, D - 0.48, 0.04)
            # Dark-teal wainscot & sage plaster interior walls + proud dado rail (prevents dusk trim aliasing)
            self.box("wood_teal", 0, 5.54, 0.95, W - 0.96, 0.08, 1.50)
            self.box("wood_walnut", 0, 5.49, 1.72, W - 0.96, 0.12, 0.07)
            self.box("interior_wall_sage", 0, 5.54, 4.50, W - 0.96, 0.08, 5.80)
            self.box("emissive_cove", 0, 5.42, 3.92, W - 1.4, 0.06, 0.04)
            for s in (-1, 1):
                self.box("wood_teal", s * (W * 0.5 - 0.48), yc, 0.95, 0.06, D - 0.50, 1.50)
                self.box("wood_walnut", s * (W * 0.5 - 0.52), yc, 1.72, 0.12, D - 0.50, 0.07)
                # Perforate upper interior lining around the exact 2nd-floor side window cutouts!
                self.push((s * (W * 0.5 - 0.48), yc, 0.0), rz=s * math.pi * 0.5)
                self.perforated_wall("interior_wall_sage", D - 0.50, 1.60, 7.40, 0.0, 0.06,
                                     [(-2.0, 5.82, 1.38, 1.82), (2.0, 5.82, 1.38, 1.82)])
                self.pop()
            # Mezzanine reading gallery floor (y=-3.96 to +5.54) leaving WEST stairwell void x in [-5.02, -3.70], y_b in [-0.20, +4.20]!
            self.box("wood_floor_oak", 0.66, 0.79, 4.10, 8.72, 9.50, 0.16)     # main east/center slab (-3.70 to +5.02)
            self.box("wood_floor_oak", -4.36, -2.08, 4.10, 1.32, 3.76, 0.16)   # front west bay (y=-3.96 to -0.20)
            self.box("wood_floor_oak", -4.36, 4.87, 4.10, 1.32, 1.34, 0.16)    # north landing (y=+4.20 to +5.54)
            self.box("interior_wall_cream", 0, yc, 7.36, W - 0.96, D - 0.50, 0.14)
            # Brass & dark-teal balustrade around stairwell
            self.cyl("metal_brass", (-3.70, -0.20, 5.08), (-3.70, 4.20, 5.08), 0.025, 0.025, 7)
            for bi in range(9):
                self.cyl("metal_iron", (-3.70, -0.20 + bi * 0.55, 4.18), (-3.70, -0.20 + bi * 0.55, 5.08), 0.015, 0.015, 5)
            self.cyl("metal_brass", (-5.01, -0.20, 5.08), (-3.70, -0.20, 5.08), 0.025, 0.025, 7)

            # Walnut & brass staircase on WEST wall (distinct from Bloom Café & Rose Bakery!)
            self.indoor_staircase(-4.90, -3.80, 0.20, -4.20, 0.23, 4.18, steps=16, rail_side="east")

            # Woven Persian-style reading rugs defining zones
            self.woven_rug(0.0, -0.90, 0.23, 5.80, 2.20, "rug_teal", "rug_gold")
            self.woven_rug(-1.60, 3.65, 0.23, 3.40, 2.30, "rug_burgundy", "rug_gold")

            # Front reading armchairs + glowing brass mushroom side lamps
            self.reading_armchair(-3.45, -2.95, 0.23, "fabric_velvet", rz=0.35)
            self.reading_armchair(3.45, -2.95, 0.23, "fabric_coral", rz=-0.35)
            for tx in (-2.65, 2.65):
                self.cyl("wood_walnut", (tx, -3.12, 0.23), (tx, -3.12, 0.72), 0.036, 0.032, 8)
                self.cyl("wood_oak", (tx, -3.12, 0.72), (tx, -3.12, 0.76), 0.28, 0.28, 12)
                self.box("book_red", tx, -3.12, 0.79, 0.18, 0.24, 0.04, rz=0.25)
                self.cyl("metal_brass", (tx + 0.06, -3.05, 0.76), (tx + 0.06, -3.05, 1.04), 0.015, 0.012, 6)
                self.sphere("emissive_lamp", tx + 0.06, -3.05, 1.08, 0.11, 0.11, 0.09, 8, 5)

            # Central stepped book display island tables (x=±1.65, gltf z=0.90 -> y_b=-0.90!)
            self.book_island(-1.65, -0.90, 0.23, book_keys)
            self.book_island(1.65, -0.90, 0.23, book_keys)

            # Tall floor-to-ceiling East wall walnut bookcase (x=+4.68, y_b from -1.00 to +4.20!)
            self.box("wood_walnut", 4.74, 1.60, 2.05, 0.36, 5.10, 3.64)
            for shz in (0.78, 1.38, 1.98, 2.58, 3.18):
                self.box("wood_oak", 4.68, 1.60, shz, 0.44, 5.04, 0.05)
                nb = 18 if self.is_ultra else 12
                for bi in range(nb):
                    by = -0.80 + bi * (4.80 / max(1, nb - 1))
                    bh = 0.26 + 0.11 * ((bi * 3 + int(shz * 2)) % 3)
                    self.box(book_keys[(bi + int(shz * 3)) % 5], 4.64, by, shz + 0.03 + bh * 0.5, 0.20, 0.15, bh, rx=0.14 if bi % 7 == 2 else 0.0)
            # Rolling brass library ladder on east shelves
            self.cyl("metal_brass", (4.42, -0.90, 3.12), (4.42, 4.10, 3.12), 0.018, 0.018, 6)
            for sy in (1.42, 1.88):
                self.cyl("wood_oak", (4.06, sy, 0.23), (4.42, sy, 3.14), 0.024, 0.024, 6)
            for r_i in range(8):
                t = (r_i + 1) / 9.0
                self.cyl("wood_oak", (4.06 + 0.36 * t, 1.42, 0.23 + 2.91 * t), (4.06 + 0.36 * t, 1.88, 0.23 + 2.91 * t), 0.016, 0.016, 5)

            # Rear Apothecary Tea Counter & Brass Samovar Bar (x=+2.35, gltf z=-3.45 -> y_b=+3.45!)
            self.box("wood_teal", 2.35, 3.45, 0.72, 3.08, 0.94, 1.02)
            self.box("marble_cream", 2.35, 3.45, 1.26, 3.20, 1.06, 0.08)
            self.cyl("metal_brass", (1.65, 3.42, 1.30), (1.65, 3.42, 1.66), 0.15, 0.11, 10)
            self.sphere("metal_brass", 1.65, 3.42, 1.69, 0.08, 0.08, 0.05, 8, 5)
            for tx in (2.35, 2.75, 3.15):
                self.cyl("porcelain", (tx, 3.46, 1.30), (tx, 3.46, 1.38), 0.048, 0.056, 7)
            # Tea-tin apothecary shelf on back wall behind tea bar
            for shz in (1.55, 2.15, 2.75):
                self.box("wood_walnut", 2.35, 5.28, shz, 3.40, 0.38, 0.05)
                for ti in range(7):
                    self.cyl(("metal_brass", "wood_teal", "terracotta")[ti % 3],
                             (0.95 + ti * 0.46, 5.26, shz + 0.03), (0.95 + ti * 0.46, 5.26, shz + 0.25), 0.085, 0.085, 8)

            # Carved Limestone Victorian Fireplace Hearth & Reading Lounge (x=-1.60, gltf z=-4.92 -> y_b=+4.92!)
            self.victorian_fireplace(-1.60, 4.92, 0.23)
            self.reading_armchair(-2.75, 3.35, 0.23, "fabric_velvet", rz=-0.65)
            self.reading_armchair(-0.45, 3.35, 0.23, "fabric_coral", rz=0.65)
            self.cyl("wood_walnut", (-1.60, 3.35, 0.23), (-1.60, 3.35, 0.62), 0.06, 0.05, 8)
            self.cyl("wood_oak", (-1.60, 3.35, 0.62), (-1.60, 3.35, 0.67), 0.42, 0.42, 14)
            self.box("book_ochre", -1.60, 3.35, 0.70, 0.24, 0.18, 0.04, rz=0.35)

            # Ground hanging opal brass pendants (tucked high enough to stay clear of camera!)
            for px, py in ((-3.40, -3.00), (3.40, -3.00), (-1.65, -0.90), (1.65, -0.90), (2.35, 3.45), (-1.60, 3.35)):
                self.cyl("metal_brass", (px, py, 4.02), (px, py, 3.30), 0.014, 0.014, 5)
                self.sphere("emissive_lamp", px, py, 3.19, 0.11, 0.11, 0.11, 10 if self.is_ultra else 7, 6)
                self.cyl("metal_brass", (px, py, 3.31), (px, py, 3.36), 0.05, 0.025, 6)

            # ---- UPPER READING GALLERY MEZZANINE (y_b = -gltf_z, z=4.18) ----
            self.woven_rug(-1.50, -1.90, 4.18, 3.80, 2.20, "rug_burgundy", "rug_gold")
            # Long communal oak study desk w/ green-shaded brass banker's lamps!
            self.box("wood_walnut", -1.50, -1.90, 4.56, 3.12, 0.96, 0.74)
            self.box("wood_oak", -1.50, -1.90, 4.94, 3.20, 1.00, 0.05)
            for lx in (-2.45, -0.55):
                self.banker_lamp(lx, -1.90, 4.97)
                self.box("book_navy", lx + 0.35, -1.80, 4.99, 0.22, 0.16, 0.04, rz=0.18)
            self.upper_table(2.70, -1.95, 4.18, seats=4, fabric_a="fabric_velvet", fabric_b="fabric_coral")
            self.sofa_nook(0.80, 4.55, 4.18, "fabric_velvet", "fabric_mustard", rz=math.pi)
            self.coffee_table_props(0.80, 3.25, 4.18, "wood_oak", teapot=True)
            # Upper East wall walnut library bookcase (x=+4.68, y_b=-0.80 to +4.40)
            self.box("wood_walnut", 4.74, 1.80, 5.72, 0.36, 5.10, 3.04)
            for shz in (4.65, 5.25, 5.85, 6.45):
                self.box("wood_oak", 4.68, 1.80, shz, 0.44, 5.04, 0.05)
                for bi in range(14 if self.is_ultra else 9):
                    by = -0.60 + bi * (4.80 / max(1, (13 if self.is_ultra else 8)))
                    bh = 0.26 + 0.11 * ((bi + int(shz)) % 3)
                    self.box(book_keys[(bi + int(shz)) % 5], 4.64, by, shz + 0.03 + bh * 0.5, 0.20, 0.15, bh)
            # Upper North alcove bookcase (x=-1.80, y_b=+5.20)
            self.box("wood_walnut", -1.80, 5.24, 5.65, 2.74, 0.40, 2.90)
            for shz in (4.68, 5.30, 5.92, 6.54):
                self.box("wood_oak", -1.80, 5.20, shz, 2.68, 0.46, 0.05)
                for bi in range(10):
                    bx = -2.95 + bi * 0.25
                    self.box(book_keys[(bi + int(shz)) % 5], bx, 5.16, shz + 0.18, 0.15, 0.20, 0.30)
            for px, py in ((-1.50, -1.90), (2.70, -1.95), (0.80, 3.55)):
                self.cyl("metal_brass", (px, py, 7.30), (px, py, 6.38), 0.014, 0.014, 5)
                self.sphere("emissive_lamp", px, py, 6.26, 0.14, 0.14, 0.14, 8, 5)
        else:
            # Roomy Low walk-in bookshop hall w/ tea bar, book islands, fireplace & staircase!
            self.box("wood_floor_oak", 0, yc, 0.21, W - 0.96, D - 0.48, 0.04)
            self.box("interior_wall_sage", 0, 5.54, 2.05, W - 0.96, 0.10, 3.80)
            self.box("interior_wall_cream", 0, yc, 4.02, W - 0.96, D - 0.48, 0.14)
            for s in (-1, 1):
                self.box("interior_wall_sage", s * (W * 0.5 - 0.48), yc, 2.05, 0.08, D - 0.48, 3.80)
            self.box("wood_teal", 2.35, 3.45, 0.72, 3.08, 0.94, 1.02)
            self.box("marble_cream", 2.35, 3.45, 1.26, 3.20, 1.06, 0.08)
            self.book_island(-1.65, -0.90, 0.23, book_keys)
            self.book_island(1.65, -0.90, 0.23, book_keys)
            self.victorian_fireplace(-1.60, 4.92, 0.23)
            self.indoor_staircase(-4.90, -3.80, 0.20, -4.20, 0.23, 4.18, steps=16, rail_side="east")

        # ---- EXTERIOR STOREFRONT (LOCKED AT y=-4.00) ----
        for px in (-5.12, -1.68, 1.68, 5.12):
            self.fluted_pilaster(px, -3.96, 0.0, 4.10, "wood_teal", "metal_brass", "stone_granite", 0.58)
        self.box("wood_teal", 0, -3.94, 3.86, W - 0.08, 0.36, 0.50)
        self.box("metal_brass", 0, -4.18, 4.28, 6.2, 0.22, 0.90)
        self.box("wood_teal", 0, -4.24, 4.28, 5.96, 0.12, 0.74)
        self.sign_quad("sign_bookshop", 0, -4.31, 4.28, 5.86, 0.68)
        if not self.is_low:
            for s in (-1, 1):
                self.sphere("emissive_lamp", s * 2.78, -4.33, 4.28, 0.06, 0.06, 0.06, 7, 4)

        for sx in (-3.40, 3.40):
            self.box("wood_teal", sx, -3.94, 0.36, 2.86, 0.32, 0.72)
            self.box("stone_limestone", sx, -4.02, 0.75, 2.98, 0.38, 0.11)
            if not self.is_low:
                self.box("glass_shop", sx, -3.96, 2.15, 2.74, 0.04, 2.66)
            else:
                self.box("window_warm", sx, -3.86, 2.15, 2.70, 0.08, 2.62)
            self.box("wood_teal", sx, -4.00, 2.15, 0.062, 0.09, 2.68)
            self.box("wood_teal", sx, -4.00, 2.78, 2.80, 0.09, 0.065)
            self.woven_awning("awning_teal", sx - 1.50, sx + 1.50, -4.04, 3.68, 1.24, 0.48, stripes=10)

        self.box("stone_limestone", 0, -4.02, 0.06, 2.92, 0.48, 0.12)
        self.build_hinged_door("FolioTea_L", -1.26, -3.96, 1.20, 2.60, 1, "wood_teal")
        self.build_hinged_door("FolioTea_R", 1.26, -3.96, 1.20, 2.60, -1, "wood_teal")
        self.box("wood_teal", 0, -4.00, 2.68, 2.70, 0.20, 0.12)
        self.box("glass_shop" if not self.is_low else "window_warm", 0, -3.98, 3.04, 2.30, 0.05, 0.62)
        if not self.is_low:
            for k in range(5):
                ang = (k - 2) * 0.42
                self.cyl("metal_brass", (0, -4.03, 2.74), (math.sin(ang) * 0.84, -4.03, 2.74 + math.cos(ang) * 0.54), 0.014, 0.014, 5)

        for lx in (-1.42, 1.42):
            self.carriage_lantern(lx, -4.04, 2.50)

        if not self.is_low:
            self.potted_urn(-5.15, -4.42, 0.0, seed=3)
            self.potted_urn(5.15, -4.42, 0.0, seed=4)
            self.chalkboard("chalk_bookshop", 2.02, -4.52, 0.0, rz=-0.16)
            self.blade_sign("blade_bookshop", 5.12, -4.04, 3.92)
            self.push((-3.40, -4.50, 0.0))
            self.box("wood_walnut", 0, 0.0, 0.56, 1.72, 0.52, 0.08)
            self.box("wood_oak", 0, 0.0, 0.90, 1.66, 0.44, 0.05)
            for s in (-1, 1):
                for t in (-1, 1):
                    self.cyl("metal_iron", (s * 0.78, t * 0.21, 0.08), (s * 0.78, t * 0.21, 0.92), 0.025, 0.025, 6)
                self.cyl("metal_iron", (s * 0.78, -0.24, 0.11), (s * 0.78, 0.24, 0.11), 0.02, 0.02, 6)
                for t in (-1, 1):
                    self.cyl("metal_brass", (s * 0.78, t * 0.23, 0.11), (s * 0.78, t * 0.27, 0.11), 0.11, 0.11, 10)
            for bi in range(12):
                bx = -0.70 + bi * 0.128
                bh = 0.24 + 0.08 * (bi % 3)
                self.box(book_keys[bi % 5], bx, 0.0, 0.93 + bh * 0.5, 0.095, 0.18, bh, ry=0.14 if bi == 11 else 0.0)
                if self.is_ultra:
                    self.box("page_cream", bx, 0.0, 0.93 + bh - 0.01, 0.07, 0.16, 0.012, ry=0.14 if bi == 11 else 0.0)
            self.pop()

        for fz in (4.10, 7.50):
            self.box("stone_limestone", 0, yc, fz, W + 0.46, D + 0.46, 0.28)
            if self.is_ultra and fz == 7.50:
                for cx in range(-12, 13):
                    self.box("stone_limestone", cx * 0.44, -4.12, fz - 0.18, 0.14, 0.24, 0.18)
        if not self.is_low:
            for sx in (-1, 1):
                for q in range(7):
                    self.box("stone_limestone", sx * (W * 0.5 - 0.12), -3.96, 4.45 + q * 0.46, 0.34 if q % 2 == 0 else 0.24, 0.24, 0.34)
                self.downpipe(sx * (W * 0.5 - 0.10), -4.06, 7.50)

        for wx in (-3.40, 0.0, 3.40):
            self.recessed_room_window(wx, -4.12, 5.82, 1.80, 2.12, "stucco_cream", "wood_teal",
                                      room_wall_k="interior_wall_sage" if wx != 0 else "interior_wall_cream",
                                      curtain_k="curtain_teal" if wx != 0 else "curtain_cream",
                                      lit=(wx == 0.0), depth=0.32, open_through=True)

        self.balcony_scrolls(0, -4.58, 4.56, 8.0, 29 if self.is_ultra else (19 if self.is_full else 11))
        for wx in (-3.40, 0.0, 3.40):
            self.window_box_flowers(wx, -4.40, 4.66, width=1.42, seed=20 + int(wx))

        for sx in (-1, 1):
            self.push((sx * W * 0.5, yc, 0.0), rz=sx * math.pi * 0.5)
            for wx in (-2.0, 2.0):
                self.recessed_room_window(wx, -0.14, 5.82, 1.48, 1.92, "stucco_cream",
                                          "wood_teal" if not self.is_low else None,
                                          room_wall_k="interior_wall_sage", curtain_k="curtain_cream",
                                          lit=(wx > 0), depth=0.32, open_through=True)
                self.recessed_room_window(wx, -0.14, 2.22, 1.48, 1.92, "stucco_cream",
                                          "wood_teal" if not self.is_low else None,
                                          room_wall_k="interior_wall_cream", curtain_k="curtain_teal", lit=(wx < 0), depth=0.32)
            self.pop()

        for sx in (-1, 1):
            self.push((sx * (W * 0.5 - 0.12), yc, 0.0), rz=math.pi * 0.5)
            self.prism_xz("brick_warm", [(-D * 0.5 + 0.06, 7.50), (D * 0.5 - 0.06, 7.50), (0.0, 9.75)], -0.14, 0.14)
            self.pop()

        # Pitched slate gable roof centered over expanded 10m footprint!
        slope_ang = math.atan2(2.25, D * 0.5)
        slope_len = math.hypot(D * 0.5, 2.25) + 0.35
        for s in (-1, 1):
            self.box("roof_slate", 0, yc + s * (D * 0.25 + 0.08), 8.66, W + 0.56, slope_len, 0.24, rx=-s * slope_ang)
            if self.is_ultra:
                for ri in range(15):
                    rx = -5.0 + ri * 0.72
                    self.box("roof_slate_alt", rx, yc + s * (D * 0.25 + 0.08), 8.79, 0.065, slope_len - 0.04, 0.055, rx=-s * slope_ang)
        self.box("roof_slate", 0, yc, 9.80, W + 0.58, 0.34, 0.24)
        if self.is_ultra:
            for ri in range(18):
                rx = -5.1 + ri * 0.60
                self.cyl("roof_zinc", (rx, yc, 9.94), (rx + 0.52, yc, 9.94), 0.135, 0.135, 6)
        self._dormer_roof(0.0, -3.72, -1.60, 9.02, 9.78, 1.06, "roof_slate")
        for s in (-1, 1):
            self.box("stucco_cream", s * 0.78, -2.86, 8.62, 0.18, 1.24, 0.90)
        self.box("stucco_cream", 0.0, -2.86, 9.02, 1.72, 1.24, 0.12)
        self.box("stucco_cream", 0.0, -2.86, 8.22, 1.72, 1.24, 0.12)
        self.box("interior_wall_cream", 0.0, -2.26, 8.62, 1.48, 0.08, 0.76)
        self.recessed_room_window(0.0, -3.58, 8.68, 0.96, 0.72, "stucco_cream", room_wall_k="interior_wall_cream", lit=True, depth=1.10)

        self.box("brick_warm", 3.9, 2.2, 10.15, 0.90, 0.90, 2.2)
        self.box("stone_limestone", 3.9, 2.2, 11.30, 1.08, 1.08, 0.18)
        for p_off in (-0.20, 0.20):
            self.cyl("terracotta", (3.9 + p_off, 2.2, 11.38), (3.9 + p_off, 2.2, 11.84), 0.125, 0.095, 8)
            if self.is_ultra:
                self.cyl("terracotta", (3.9 + p_off, 2.2, 11.80), (3.9 + p_off, 2.2, 11.88), 0.115, 0.115, 8)
        self.pop()

    def build(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        sc.unit_settings.system = "METRIC"
        self.mats.clear()
        self.buckets.clear()
        self.doors.clear()
        self._init_materials()
        self.build_rose_bakery()
        self.build_folio_tea()

        col = bpy.data.collections.new(f"Neighbors_{self.tier}")
        sc.collection.children.link(col)
        total_tris = 0
        objs = []
        for key, bm in self.buckets.items():
            if not bm.verts:
                bm.free()
                continue
            bm.normal_update()
            mesh = bpy.data.meshes.new(f"NB_{key}")
            bm.to_mesh(mesh)
            tris = sum(max(1, len(f.verts) - 2) for f in bm.faces)
            total_tris += tris
            bm.free()
            mesh.materials.append(self.mats[key])
            obj = bpy.data.objects.new(f"NB_{key}", mesh)
            col.objects.link(obj)
            objs.append(obj)

        for door_id, wp, rz, d_buckets in self.doors:
            pivot = bpy.data.objects.new(f"NB_Door_{door_id}", None)
            pivot.location = wp
            pivot.rotation_euler = (0.0, 0.0, rz)
            col.objects.link(pivot)
            objs.append(pivot)
            for key, bm in d_buckets.items():
                if not bm.verts:
                    bm.free()
                    continue
                bm.normal_update()
                mesh = bpy.data.meshes.new(f"NB_DoorMesh_{door_id}_{key}")
                bm.to_mesh(mesh)
                tris = sum(max(1, len(f.verts) - 2) for f in bm.faces)
                total_tris += tris
                bm.free()
                mesh.materials.append(self.mats[key])
                child = bpy.data.objects.new(f"NB_DoorMesh_{door_id}_{key}", mesh)
                child.parent = pivot
                col.objects.link(child)
                objs.append(child)

        out_dir = DESK_OUT if self.is_ultra else WEB_OUT
        glb_path = out_dir / f"plaza_neighbors_{self.tier}.glb"
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.update()
        res = bpy.ops.export_scene.gltf(
            filepath=str(glb_path), export_format="GLB", use_selection=True,
            export_yup=True, export_apply=False, export_cameras=False, export_lights=False
        )
        assert "FINISHED" in res and glb_path.read_bytes()[:4] == b"glTF"
        blend_path = BLEND_OUT / f"plaza_neighbors_{self.tier}.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path), compress=True)
        print(f"PARITY NEIGHBORS {self.tier}: meshes={len(objs)} tris={total_tris} bytes={glb_path.stat().st_size}")

        if "--render-preview" in sys.argv:
            w = bpy.data.worlds.new("QA")
            w.use_nodes = True
            bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
            bg.inputs[0].default_value = (0.78, 0.56, 0.44, 1.0)
            bg.inputs[1].default_value = 0.78
            sc.world = w
            g_bm = bmesh.new()
            bmesh.ops.create_cube(g_bm, size=1.0, matrix=Matrix.Translation((0, 8, -0.05)) @ Matrix.Diagonal((90, 90, 0.1, 1)))
            g_m = bpy.data.meshes.new("QA_Ground")
            g_bm.to_mesh(g_m)
            g_bm.free()
            g_m.materials.append(self.mats["stone_limestone"])
            sc.collection.objects.link(bpy.data.objects.new("QA_Ground", g_m))

            sun_d = bpy.data.lights.new("QA_Sun", "SUN")
            sun_d.energy = 3.1
            sun_d.color = (1.0, 0.84, 0.66)
            sun_d.angle = 0.08
            sun = bpy.data.objects.new("QA_Sun", sun_d)
            sc.collection.objects.link(sun)
            sun.location = (-16, -24, 24)
            sun.rotation_euler = (Vector((2, 12, 0)) - sun.location).to_track_quat("-Z", "Y").to_euler()

            cam_d = bpy.data.cameras.new("QA_Cam")
            cam_d.lens = 24
            cam = bpy.data.objects.new("QA_Cam", cam_d)
            sc.collection.objects.link(cam)
            cam.location = Vector((1.5, -18.5, 5.2))
            cam.rotation_euler = (Vector((1.0, 14.0, 4.5)) - cam.location).to_track_quat("-Z", "Y").to_euler()
            sc.camera = cam
            sc.render.engine = "CYCLES"
            sc.cycles.samples = 10
            sc.cycles.max_bounces = 3
            sc.cycles.use_denoising = True
            sc.render.resolution_x = 1280
            sc.render.resolution_y = 640
            sc.render.threads_mode = "FIXED"
            sc.render.threads = 3
            sc.render.filepath = str(PREV_OUT / f"parity_{self.tier}.png")
            bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    tier = "all"
    if "--tier" in args:
        tier = args[args.index("--tier") + 1]
    tiers = ("low", "full", "ultra") if tier == "all" else (tier,)
    for t in tiers:
        Builder(t).build()


if __name__ == "__main__":
    main()
