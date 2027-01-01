"""Slice DateE's organic city master plan into 40 m × 40 m LOD 1 & LOD 2 GLB chunks.

Reads single-source `shared/organicCityData.json` (exported from `shared/organicCity.ts`)
so Blender geometry matches runtime polygon quarters, angled wedge sub-blocks, S-curving
Sunbeam River, and radial arterial avenues 1:1.

Outputs:
  - web/public/models/chunks/c_{cx}_{cz}_lod1.glb  (Mid detail: roofs, bands, roads, trees)
  - web/public/models/chunks/c_{cx}_{cz}_lod2.glb  (Far skyline: simplified massing)
  - web/public/models/chunks/city_chunks.json      (Compact CDN manifest < 150 KB)
"""

from __future__ import annotations
import json
import math
import shutil
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = ROOT / "shared/organicCityData.json"
OUT_DIR = ROOT / "web/public/models/chunks"
CHUNK_SIZE = 40.0

if OUT_DIR.exists():
    shutil.rmtree(OUT_DIR)
OUT_DIR.mkdir(parents=True, exist_ok=True)


def srgb_to_lin(hx: str):
    h = hx.lstrip("#")
    return tuple(((int(h[i:i + 2], 16) / 255.0 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)) + (1.0,)


def point_in_poly(x: float, z: float, poly: list[list[float]]) -> bool:
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > z) != (yj > z)) and (x < ((xj - xi) * (z - yi)) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def dist_to_polyline(x: float, z: float, line: list[list[float]]) -> float:
    best = 1e9
    for i in range(len(line) - 1):
        ax, az = line[i]
        bx, bz = line[i + 1]
        abx, abz = bx - ax, bz - az
        l2 = abx * abx + abz * abz
        t = max(0.0, min(1.0, ((x - ax) * abx + (z - az) * abz) / l2)) if l2 > 1e-9 else 0.0
        best = min(best, math.hypot(x - (ax + abx * t), z - (az + abz * t)))
    return best


def clip_poly_rect(poly: list[list[float]], x0: float, z0: float, x1: float, z1: float) -> list[tuple[float, float]]:
    """Sutherland–Hodgman clip against axis-aligned chunk rectangle."""
    pts = [(float(p[0]), float(p[1])) for p in poly]

    def clip_edge(inp, fn, inter):
        if not inp:
            return []
        out = []
        prev = inp[-1]
        p_in = fn(prev)
        for cur in inp:
            c_in = fn(cur)
            if c_in:
                if not p_in:
                    out.append(inter(prev, cur))
                out.append(cur)
            elif p_in:
                out.append(inter(prev, cur))
            prev, p_in = cur, c_in
        return out

    def ix(a, b, x):
        t = (x - a[0]) / (b[0] - a[0] + 1e-12)
        return (x, a[1] + (b[1] - a[1]) * t)

    def iz(a, b, z):
        t = (z - a[1]) / (b[1] - a[1] + 1e-12)
        return (a[0] + (b[0] - a[0]) * t, z)

    pts = clip_edge(pts, lambda p: p[0] >= x0, lambda a, b: ix(a, b, x0))
    pts = clip_edge(pts, lambda p: p[0] <= x1, lambda a, b: ix(a, b, x1))
    pts = clip_edge(pts, lambda p: p[1] >= z0, lambda a, b: iz(a, b, z0))
    pts = clip_edge(pts, lambda p: p[1] <= z1, lambda a, b: iz(a, b, z1))
    return pts


def poly_centroid(pts: list[tuple[float, float]] | list[list[float]]):
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def chunk_height_for(qid: str, idx: int) -> float:
    base = {
        "d07_business": 22.0,
        "d06_educational": 12.0,
        "d02_residential": 10.5,
        "d03_entertainment": 11.0,
        "d01_central": 11.5,
        "d12_fantasy": 15.0,
        "d11_community": 10.0,
        "d08_creative": 9.5,
        "d05_coastal": 7.5,
        "d04_nature": 6.0,
        "d10_adventure": 8.0,
        "d09_romantic": 7.0,
    }.get(qid, 9.0)
    return base + ((idx * 37) % 5) * 2.2


def wall_hex_for(qid: str) -> str:
    return {
        "d01_central": "d7c7b5",
        "d02_residential": "d4b5a6",
        "d03_entertainment": "c2acc9",
        "d04_nature": "98b087",
        "d05_coastal": "dcd5c9",
        "d06_educational": "bebfd1",
        "d07_business": "a4b5c2",
        "d08_creative": "d6b698",
        "d09_romantic": "e0bfc6",
        "d10_adventure": "b7c2ba",
        "d11_community": "d4cca4",
        "d12_fantasy": "b9a8d4",
    }.get(qid, "cfc5b8")


def roof_hex_for(qid: str) -> str:
    return {
        "d01_central": "44505e",
        "d02_residential": "9a503a",
        "d03_entertainment": "4f3b5c",
        "d04_nature": "4c6a3f",
        "d05_coastal": "386a72",
        "d06_educational": "434a66",
        "d07_business": "394652",
        "d08_creative": "844a32",
        "d09_romantic": "8d4152",
        "d10_adventure": "3c544d",
        "d11_community": "7a5a3a",
        "d12_fantasy": "5c4285",
    }.get(qid, "4e545e")


class ChunkBuilder:
    def __init__(self, cx: int, cz: int, lod: int):
        self.cx = cx
        self.cz = cz
        self.mx = (cx + 0.5) * CHUNK_SIZE
        self.mz = (cz + 0.5) * CHUNK_SIZE
        self.lod = lod
        self.buckets: dict[str, bmesh.types.BMesh] = {}
        self.mat_defs: dict[str, tuple[str, float, float]] = {}

    def mat(self, key: str, hx: str, rough=0.80, metal=0.0):
        if key not in self.mat_defs:
            self.mat_defs[key] = (hx, rough, metal)
            self.buckets[key] = bmesh.new()
        return self.buckets[key]

    # World (wx, wy, wz) -> Blender chunk-local (lx = wx - mx, ly = -(wz - mz), lz = wy)
    # glTF export_yup maps Blender (lx, ly, lz) -> Three (lx, lz, -ly) = (wx - mx, wy, wz - mz).
    def _pt(self, wx: float, wy: float, wz: float):
        return Vector((wx - self.mx, -(wz - self.mz), wy))

    def slab(self, key: str, hx: str, pts: list[tuple[float, float]], y0: float, y1: float, rough=0.86):
        if len(pts) < 3:
            return
        bm = self.mat(key, hx, rough=rough)
        bot = [bm.verts.new(self._pt(x, y0, z)) for x, z in pts]
        top = [bm.verts.new(self._pt(x, y1, z)) for x, z in pts]
        try:
            bm.faces.new(top)
            bm.faces.new(bot[::-1])
        except ValueError:
            pass
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            try:
                bm.faces.new([bot[i], bot[j], top[j], top[i]])
            except ValueError:
                pass

    def ribbon(self, key: str, hx: str, line: list[list[float]], width: float, y: float, x0: float, z0: float, x1: float, z1: float, rough=0.82):
        hw = width * 0.5
        for i in range(len(line) - 1):
            ax, az = line[i]
            bx, bz = line[i + 1]
            # Coarse AABB reject against chunk
            if max(ax, bx) + hw < x0 or min(ax, bx) - hw > x1 or max(az, bz) + hw < z0 or min(az, bz) - hw > z1:
                continue
            dx, dz = bx - ax, bz - az
            ln = math.hypot(dx, dz) or 1.0
            nx, nz = -dz / ln * hw, dx / ln * hw
            quad = [(ax + nx, az + nz), (bx + nx, bz + nz), (bx - nx, bz - nz), (ax - nx, az - nz)]
            clipped = clip_poly_rect(quad, x0, z0, x1, z1)
            if len(clipped) >= 3:
                self.slab(key, hx, clipped, y - 0.08, y, rough=rough)

    def tree(self, wx: float, wy: float, wz: float, r: float, h: float):
        bm_t = self.mat("trunk", "6a4633", rough=0.90)
        bmesh.ops.create_cone(
            bm_t, cap_ends=True, segments=5, radius1=0.35, radius2=0.22, depth=h * 0.55,
            matrix=Matrix.Translation(self._pt(wx, wy + h * 0.275, wz))
        )
        bm_l = self.mat("foliage", "4e7840", rough=0.84)
        bmesh.ops.create_icosphere(
            bm_l, subdivisions=1, radius=r,
            matrix=Matrix.Translation(self._pt(wx, wy + h * 0.72, wz))
        )

    def export(self, filepath: Path) -> int:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        objs = []
        tris = 0
        for key, bm in self.buckets.items():
            if not bm.verts:
                bm.free()
                continue
            bm.normal_update()
            mesh = bpy.data.meshes.new(f"C_{self.cx}_{self.cz}_{self.lod}_{key}")
            bm.to_mesh(mesh)
            tris += sum(max(1, len(f.verts) - 2) for f in bm.faces)
            bm.free()
            hx, rough, metal = self.mat_defs[key]
            m = bpy.data.materials.new(f"chk_{key}")
            m.use_nodes = True
            bs = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            bs.inputs["Base Color"].default_value = srgb_to_lin(hx)
            bs.inputs["Roughness"].default_value = rough
            bs.inputs["Metallic"].default_value = metal
            mesh.materials.append(m)
            obj = bpy.data.objects.new(mesh.name, mesh)
            sc.collection.objects.link(obj)
            objs.append(obj)
        if not objs:
            return 0
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=str(filepath), export_format="GLB", use_selection=True,
            export_yup=True, export_cameras=False, export_lights=False
        )
        return tris


def main():
    data = json.loads(DATA_PATH.read_text("utf-8"))
    quarters = data["quarters"]
    river = data["river"]
    avenues = data["avenues"]

    # Determine bounding grid of 40 m chunks covering the organic city
    all_x = [p[0] for q in quarters for p in q["polygon"]]
    all_z = [p[1] for q in quarters for p in q["polygon"]]
    cx0, cx1 = math.floor(min(all_x) / CHUNK_SIZE), math.floor(max(all_x) / CHUNK_SIZE)
    cz0, cz1 = math.floor(min(all_z) / CHUNK_SIZE), math.floor(max(all_z) / CHUNK_SIZE)

    manifest_chunks = []
    total_lod1_bytes = 0
    total_lod2_bytes = 0

    for cx in range(cx0, cx1 + 1):
        for cz in range(cz0, cz1 + 1):
            x0, z0 = cx * CHUNK_SIZE, cz * CHUNK_SIZE
            x1, z1 = x0 + CHUNK_SIZE, z0 + CHUNK_SIZE
            mx, mz = (x0 + x1) * 0.5, (z0 + z1) * 0.5

            hit_quarters = []
            for q in quarters:
                clipped = clip_poly_rect(q["polygon"], x0, z0, x1, z1)
                if len(clipped) >= 3:
                    hit_quarters.append((q, clipped))
            has_river = dist_to_polyline(mx, mz, river) < CHUNK_SIZE * 0.85
            if not hit_quarters and not has_river:
                continue

            entry_paths = {}
            for lod in (2, 1):
                cb = ChunkBuilder(cx, cz, lod)
                # Landmass slices & angled wedge sub-blocks
                for qi, (q, clipped) in enumerate(hit_quarters):
                    qid = q["id"]
                    cb.slab(f"land_{qid}", q["color"], clipped, -0.35, 0.0, rough=0.92)
                    wall_hx = wall_hex_for(qid)
                    roof_hx = roof_hex_for(qid)
                    for bi, blk in enumerate(q["blocks"]):
                        bclip = clip_poly_rect(blk, x0, z0, x1, z1)
                        if len(bclip) < 3:
                            continue
                        h = chunk_height_for(qid, qi * 7 + bi)
                        cb.slab(f"wall_{qid}", wall_hx, bclip, 0.0, h, rough=0.82)
                        cb.slab(f"roof_{qid}", roof_hx, bclip, h, h + (1.2 if lod == 1 else 0.5), rough=0.58)
                        if lod == 1:
                            # Mid-range cornice/band trim + street trees for crisp skyline depth
                            cx_b, cz_b = poly_centroid(bclip)
                            if qid in ("d04_nature", "d10_adventure", "d01_central", "d02_residential", "d08_creative"):
                                cb.tree(cx_b + 3.2, 0.0, cz_b - 3.0, 2.2, 5.2)
                if has_river:
                    cb.ribbon("river", "6b9eb0", river, 18.0, -0.04, x0, z0, x1, z1, rough=0.18)
                for av in avenues:
                    cb.ribbon("road", "dfd5c6", av, 8.5 if lod == 1 else 7.5, 0.05, x0, z0, x1, z1, rough=0.86)

                fname = f"c_{cx}_{cz}_lod{lod}.glb"
                fpath = OUT_DIR / fname
                tris = cb.export(fpath)
                if tris > 0 and fpath.exists():
                    sz = fpath.stat().st_size
                    entry_paths[f"lod{lod}"] = f"/models/chunks/{fname}"
                    entry_paths[f"lod{lod}Bytes"] = sz
                    if lod == 1:
                        total_lod1_bytes += sz
                    else:
                        total_lod2_bytes += sz

            if entry_paths:
                manifest_chunks.append({
                    "key": f"{cx},{cz}",
                    "cx": cx, "cz": cz,
                    "mx": mx, "mz": mz,
                    "quarters": [q["id"] for q, _ in hit_quarters],
                    "hasRiver": has_river,
                    **entry_paths,
                })

    manifest = {
        "version": 1,
        "chunkSize": CHUNK_SIZE,
        "count": len(manifest_chunks),
        "totalLod1Bytes": total_lod1_bytes,
        "totalLod2Bytes": total_lod2_bytes,
        "chunks": manifest_chunks,
    }
    mpath = OUT_DIR / "city_chunks.json"
    mpath.write_text(json.dumps(manifest), "utf-8")
    print(f"CITY CHUNKS: count={len(manifest_chunks)} lod1={total_lod1_bytes}B lod2={total_lod2_bytes}B manifest={mpath.stat().st_size}B")


if __name__ == "__main__":
    main()
