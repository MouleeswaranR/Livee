"""DateE stylized multi-species vegetation and natural rock generators (LOD0 + LOD1)."""

from __future__ import annotations
import math
import random
import bpy
import bmesh
from datee_materials import get_mat
from datee_utils import (
    make_cylinder, make_ico, make_parent_empty, make_tube_between, make_box, finish_mesh
)


def make_tree(name: str, species: str = "sakura", location=(0, 0, 0), height: float = 5.2,
              seed: int = 1, col=None, lod: int = 0, parent=None) -> bpy.types.Object:
    """Build an artistic stylized tree with roots, branching trunk, and layered canopy."""
    rng = random.Random(seed)
    root = make_parent_empty(name, location=location, col=col,
                             datee_asset_type="tree", datee_species=species, datee_lod=lod)
    if parent is not None:
        root.parent = parent

    if species == "bamboo":
        stalks = 4 if lod == 1 else 7
        for i in range(stalks):
            ang = i * (2 * math.pi / stalks) + rng.uniform(-0.3, 0.3)
            rad = rng.uniform(0.18, 0.72)
            bx, by = math.cos(ang) * rad, math.sin(ang) * rad
            h = height * rng.uniform(0.75, 1.15)
            tilt_x = rng.uniform(-0.08, 0.08)
            tilt_y = rng.uniform(-0.08, 0.08)
            segs = 2 if lod == 1 else 5
            for s in range(segs):
                z0 = h * s / segs
                z1 = h * (s + 1) / segs
                p0 = (bx + tilt_x * z0, by + tilt_y * z0, z0)
                p1 = (bx + tilt_x * z1, by + tilt_y * z1, z1)
                make_tube_between(f"{name}_Stalk{i}_{s}", p0, p1, radius=0.075 - s * 0.008,
                                  segments=6, mat=get_mat("bamboo_pole"), col=col, parent=root)
                if s >= 1 and lod == 0:
                    make_ico(f"{name}_Leaf{i}_{s}", radius=(0.45, 0.18, 0.16),
                             location=(p1[0] + math.cos(ang) * 0.25, p1[1] + math.sin(ang) * 0.25, p1[2]),
                             rotation=(0, -0.3, ang), subdivisions=1, mat=get_mat("foliage_bamboo"),
                             col=col, parent=root)
        return root

    if species == "palm":
        segs = 4 if lod == 1 else 7
        pts = [(0.0, 0.0, 0.0)]
        lean_ang = rng.uniform(0, 2 * math.pi)
        lean_mag = rng.uniform(0.6, 1.4)
        for s in range(1, segs + 1):
            t = s / segs
            pts.append((math.cos(lean_ang) * lean_mag * (t ** 1.6),
                        math.sin(lean_ang) * lean_mag * (t ** 1.6),
                        height * t))
        for s in range(segs):
            r = 0.24 * (1 - s * 0.08)
            make_tube_between(f"{name}_Trunk{s}", pts[s], pts[s + 1], radius=r,
                              segments=7, mat=get_mat("bark_palm"), col=col, parent=root)
        top = pts[-1]
        fronds = 5 if lod == 1 else 8
        for i in range(fronds):
            a = i * (2 * math.pi / fronds) + rng.uniform(-0.15, 0.15)
            fx, fy = math.cos(a), math.sin(a)
            mid = (top[0] + fx * 1.45, top[1] + fy * 1.45, top[2] + 0.45)
            tip = (top[0] + fx * 2.55, top[1] + fy * 2.55, top[2] - 0.35)
            make_ico(f"{name}_FrondA{i}", radius=(1.05, 0.36, 0.12),
                     location=((top[0] + mid[0]) * 0.5, (top[1] + mid[1]) * 0.5, (top[2] + mid[2]) * 0.5),
                     rotation=(0, -0.30, a), subdivisions=1, mat=get_mat("foliage_palm"), col=col, parent=root)
            if lod == 0:
                make_ico(f"{name}_FrondB{i}", radius=(0.82, 0.26, 0.10),
                         location=((mid[0] + tip[0]) * 0.5, (mid[1] + tip[1]) * 0.5, (mid[2] + tip[2]) * 0.5),
                         rotation=(0, 0.52, a), subdivisions=1, mat=get_mat("foliage_oak_b"), col=col, parent=root)
        if lod == 0:
            for c in range(3):
                ca = c * 2.1
                make_ico(f"{name}_Coconut{c}", radius=0.14,
                         location=(top[0] + math.cos(ca) * 0.25, top[1] + math.sin(ca) * 0.25, top[2] - 0.22),
                         subdivisions=1, mat=get_mat("bark_oak"), col=col, parent=root)
        return root

    if species in ("pine", "cypress"):
        bark_mat = get_mat("bark_oak")
        trunk_r = 0.22 if species == "pine" else 0.16
        make_cylinder(f"{name}_Trunk", radius=trunk_r, radius_top=trunk_r * 0.45,
                      height=height * 0.55, segments=8, origin_bottom=True,
                      mat=bark_mat, col=col, parent=root)
        layers = 3 if lod == 1 else (5 if species == "pine" else 4)
        for i in range(layers):
            t = i / max(1, layers - 1)
            z = height * (0.28 + t * 0.56)
            base_r = (height * 0.30 * (1 - t * 0.65)) if species == "pine" else (height * 0.14 * (1 - t * 0.52))
            lh = height * 0.30 if species == "pine" else height * 0.34
            mat_key = "foliage_pine" if i % 2 == 0 else "foliage_oak_c"
            make_cylinder(f"{name}_Cone{i}", radius=base_r, radius_top=base_r * 0.14,
                          height=lh, segments=7 if lod == 1 else 9,
                          location=(0, 0, z), origin_bottom=False,
                          mat=get_mat(mat_key), col=col, smooth=False, parent=root)
        return root

    # Broadleaf / Sakura / Autumn / Magic
    palette_map = {
        "sakura": ("bark_sakura", ["sakura_light", "sakura_mid", "sakura_deep"]),
        "oak": ("bark_oak", ["foliage_oak_a", "foliage_oak_b", "foliage_oak_c"]),
        "autumn": ("bark_oak", ["foliage_autumn_gold", "foliage_autumn_red", "foliage_oak_b"]),
        "magic": ("wood_cedar_dark", ["foliage_magic", "emissive_crystal", "foliage_oak_c"]),
    }
    bark_key, leaf_keys = palette_map.get(species, palette_map["oak"])
    bark_mat = get_mat(bark_key)

    # Flared trunk
    make_cylinder(f"{name}_Trunk", radius=height * 0.068, radius_top=height * 0.038,
                  height=height * 0.54, segments=8 if lod == 0 else 6,
                  origin_bottom=True, mat=bark_mat, col=col, parent=root)
    if lod == 0:
        for r_i in range(4):
            ra = r_i * math.pi * 0.5 + rng.uniform(-0.3, 0.3)
            make_tube_between(f"{name}_Root{r_i}",
                              (0, 0, height * 0.12),
                              (math.cos(ra) * height * 0.12, math.sin(ra) * height * 0.12, 0.0),
                              radius=height * 0.025, segments=6, mat=bark_mat, col=col, parent=root)
        branches = 6
        for b_i in range(branches):
            ba = b_i * (2 * math.pi / branches) + rng.uniform(-0.3, 0.3)
            blen = height * rng.uniform(0.28, 0.40)
            p0 = (0, 0, height * rng.uniform(0.30, 0.44))
            p1 = (math.cos(ba) * blen, math.sin(ba) * blen, height * rng.uniform(0.56, 0.72))
            make_tube_between(f"{name}_Br{b_i}", p0, p1, radius=height * 0.022,
                              segments=6, mat=bark_mat, col=col, parent=root)

    clusters = 5 if lod == 1 else 13
    for c_i in range(clusters):
        if c_i == 0:
            cx, cy, cz = 0.0, 0.0, height * 0.80
            rad = (height * 0.30, height * 0.28, height * 0.22)
        else:
            ang = c_i * 2.39996 + rng.uniform(-0.2, 0.2)
            dist = height * rng.uniform(0.14, 0.34)
            cx = math.cos(ang) * dist
            cy = math.sin(ang) * dist
            cz = height * rng.uniform(0.58, 0.86) - dist * 0.18
            s = height * rng.uniform(0.14, 0.24)
            rad = (s * rng.uniform(0.95, 1.28), s * rng.uniform(0.95, 1.28), s * rng.uniform(0.75, 1.0))
        lmat = get_mat(leaf_keys[c_i % len(leaf_keys)])
        make_ico(f"{name}_Canopy{c_i}", radius=rad, location=(cx, cy, cz),
                 subdivisions=1 if lod == 1 else 2, mat=lmat, col=col,
                 jitter=0.14, seed=seed * 31 + c_i, smooth=False, parent=root)
    return root


def make_rock_cluster(name: str, location=(0, 0, 0), scale: float = 1.0, seed: int = 1,
                      mossy: bool = False, col=None, parent=None) -> bpy.types.Object:
    rng = random.Random(seed)
    root = make_parent_empty(name, location=location, col=col, datee_asset_type="rock")
    if parent is not None:
        root.parent = parent
    count = 3
    for i in range(count):
        s = scale * (1.0 if i == 0 else rng.uniform(0.45, 0.72))
        dx = 0.0 if i == 0 else rng.uniform(-scale * 0.9, scale * 0.9)
        dy = 0.0 if i == 0 else rng.uniform(-scale * 0.9, scale * 0.9)
        mat = get_mat("rock_mossy" if (mossy and i % 2 == 0) else "rock_cliff")
        make_ico(f"{name}_R{i}", radius=(s * 1.15, s * 0.92, s * 0.65),
                 location=(dx, dy, s * 0.26), rotation=(0, 0, rng.uniform(0, 6.28)),
                 subdivisions=2, jitter=0.22, seed=seed + i * 7, mat=mat, col=col, parent=root)
    return root


def make_flower_bed(name: str, location=(0, 0, 0), size=(2.6, 0.72, 0.46), seed: int = 1,
                    flower_keys=None, col=None, parent=None) -> bpy.types.Object:
    """Terracotta stone planter box overflowing with layered foliage and stylized blooms."""
    rng = random.Random(seed)
    if flower_keys is None:
        flower_keys = ["flower_rose_red", "flower_cream", "flower_blush", "flower_marigold"]
    sx, sy, sz = size
    root = make_parent_empty(name, location=location, col=col, datee_asset_type="planter")
    if parent is not None:
        root.parent = parent
    make_box(f"{name}_Box", size=(sx, sy, sz), location=(0, 0, 0), origin_bottom=True,
             bevel=0.03, mat=get_mat("stucco_terracotta"), col=col, parent=root)
    make_box(f"{name}_Rim", size=(sx + 0.12, sy + 0.12, 0.09), location=(0, 0, sz - 0.02),
             origin_bottom=True, bevel=0.02, mat=get_mat("stone_sandstone"), col=col, parent=root)
    make_box(f"{name}_Soil", size=(sx - 0.14, sy - 0.14, 0.06), location=(0, 0, sz - 0.01),
             origin_bottom=True, mat=get_mat("soil_garden"), col=col, parent=root)
    n_bushes = max(4, int(sx * 3.5))
    for i in range(n_bushes):
        fx = rng.uniform(-sx * 0.40, sx * 0.40)
        fy = rng.uniform(-sy * 0.28, sy * 0.28)
        make_ico(f"{name}_F{i}", radius=(rng.uniform(0.18, 0.28), rng.uniform(0.18, 0.28), rng.uniform(0.15, 0.24)),
                 location=(fx, fy, sz + 0.15), subdivisions=1, jitter=0.16, seed=seed + i,
                 mat=get_mat("foliage_oak_a" if i % 2 == 0 else "foliage_oak_b"), col=col, parent=root)
        for b in range(2):
            bx = fx + rng.uniform(-0.14, 0.14)
            by = fy + rng.uniform(-0.14, 0.14)
            bz = sz + rng.uniform(0.28, 0.40)
            make_ico(f"{name}_Bl{i}_{b}", radius=rng.uniform(0.06, 0.10), location=(bx, by, bz),
                     subdivisions=1, mat=get_mat(flower_keys[(i + b) % len(flower_keys)]),
                     col=col, parent=root)
    return root


def make_hedge(name: str, length: float = 3.0, width: float = 0.75, height: float = 0.95,
               location=(0, 0, 0), rotation=(0, 0, 0), col=None, seed: int = 1, parent=None):
    rng = random.Random(seed)
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="hedge")
    if parent is not None:
        root.parent = parent
    count = max(2, int(length / 0.72))
    for i in range(count):
        x = -length * 0.5 + (i + 0.5) * (length / count)
        make_ico(f"{name}_H{i}", radius=(width * 0.62, width * 0.52, height * rng.uniform(0.46, 0.56)),
                 location=(x, rng.uniform(-0.06, 0.06), height * 0.46),
                 subdivisions=2, jitter=0.12, seed=seed + i,
                 mat=get_mat("foliage_oak_c" if i % 2 else "foliage_oak_a"), col=col, parent=root)
    return root
