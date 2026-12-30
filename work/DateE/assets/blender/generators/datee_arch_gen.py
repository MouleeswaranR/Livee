"""DateE procedural architectural building and café generator.

Supports distinct architectural styles inspired by modern European, Japanese,
Indian coastal, minimalist modern, futuristic, cottage, villa, mountain cabin,
waterfront, loft, penthouse, office tower, civic, and all 8 café variants.
Every building has plinth, pilasters, recessed windows with sills/mullions/shutters,
human-scale framed doors, balconies, cornice bands, detailed roofs, chimneys/pergolas,
and anchor metadata — zero plain cubes.
"""

from __future__ import annotations
import math
import random
import bpy
import bmesh
from datee_materials import get_mat, make_striped_awning_mat, make_sign_mat
from datee_utils import (
    make_box, make_cylinder, make_ico, make_parent_empty, make_empty,
    make_collision_box, finish_mesh
)


STYLE_PRESETS = {
    "european": {
        "wall": "stucco_apricot", "trim": "stucco_cream", "accent": "wood_painted_teal",
        "roof": "roof_terracotta", "roof_type": "hipped", "plinth": "stone_limestone",
        "awning": "awning_red_cream", "shutters": True, "balcony": True,
    },
    "european_rose": {
        "wall": "stucco_rose", "trim": "stucco_cream", "accent": "metal_iron_dark",
        "roof": "roof_slate_blue", "roof_type": "mansard", "plinth": "stone_limestone",
        "awning": "awning_teal_cream", "shutters": True, "balcony": True,
    },
    "japanese": {
        "wall": "stucco_ivory", "trim": "wood_cedar_dark", "accent": "wood_hinoki",
        "roof": "roof_japanese_tile", "roof_type": "japanese_gable", "plinth": "stone_granite",
        "awning": "awning_teal_cream", "shutters": False, "balcony": True,
    },
    "indian_coastal": {
        "wall": "stucco_peach", "trim": "stucco_ivory", "accent": "wood_teak",
        "roof": "roof_terracotta_alt", "roof_type": "hipped", "plinth": "stone_sandstone",
        "awning": "awning_mustard_cream", "shutters": True, "balcony": True,
    },
    "modern": {
        "wall": "stucco_white_modern", "trim": "stucco_charcoal", "accent": "wood_oak",
        "roof": "concrete_arch", "roof_type": "terrace", "plinth": "concrete_arch",
        "awning": "awning_teal_cream", "shutters": False, "balcony": True,
    },
    "futuristic": {
        "wall": "futuristic_pearl", "trim": "emissive_neon_cyan", "accent": "metal_steel",
        "roof": "solar_panel", "roof_type": "sloped_modern", "plinth": "metal_iron_dark",
        "awning": None, "shutters": False, "balcony": True,
    },
    "cottage": {
        "wall": "stucco_cream", "trim": "wood_walnut", "accent": "stucco_sage",
        "roof": "roof_thatch", "roof_type": "gable", "plinth": "stone_limestone",
        "awning": "awning_mustard_cream", "shutters": True, "balcony": False,
    },
    "villa": {
        "wall": "stucco_ivory", "trim": "stone_sandstone", "accent": "wood_teak",
        "roof": "roof_terracotta", "roof_type": "terrace", "plinth": "stone_limestone",
        "awning": None, "shutters": True, "balcony": True,
    },
    "mountain_cabin": {
        "wall": "wood_teak", "trim": "wood_cedar_dark", "accent": "stone_granite",
        "roof": "roof_slate_blue", "roof_type": "gable_steep", "plinth": "stone_granite",
        "awning": None, "shutters": True, "balcony": True,
    },
    "waterfront": {
        "wall": "stucco_seafoam", "trim": "stucco_ivory", "accent": "wood_driftwood",
        "roof": "roof_teal", "roof_type": "gable", "plinth": "stone_sandstone",
        "awning": "awning_teal_cream", "shutters": True, "balcony": True,
    },
    "artist_loft": {
        "wall": "brick_warm", "trim": "metal_iron_dark", "accent": "wood_oak",
        "roof": "roof_slate_blue", "roof_type": "terrace", "plinth": "stone_granite",
        "awning": "awning_red_cream", "shutters": False, "balcony": True,
    },
    "penthouse": {
        "wall": "stucco_charcoal", "trim": "metal_brass", "accent": "wood_walnut",
        "roof": "concrete_arch", "roof_type": "terrace", "plinth": "marble_cream",
        "awning": None, "shutters": False, "balcony": True,
    },
    "office_tower": {
        "wall": "glass_office", "trim": "metal_steel", "accent": "concrete_arch",
        "roof": "solar_panel", "roof_type": "terrace", "plinth": "stone_granite",
        "awning": None, "shutters": False, "balcony": False,
    },
    "civic": {
        "wall": "stone_limestone", "trim": "stucco_cream", "accent": "metal_copper_patina",
        "roof": "metal_copper_patina", "roof_type": "dome_terrace", "plinth": "stone_granite",
        "awning": None, "shutters": False, "balcony": False,
    },
    # 8 architectural café variants
    "cafe_modern": {
        "wall": "stucco_white_modern", "trim": "wood_oak", "accent": "metal_iron_dark",
        "roof": "concrete_arch", "roof_type": "terrace", "plinth": "concrete_arch",
        "awning": "awning_teal_cream", "shutters": False, "balcony": True,
    },
    "cafe_japanese": {
        "wall": "stucco_ivory", "trim": "wood_cedar_dark", "accent": "wood_hinoki",
        "roof": "roof_japanese_tile", "roof_type": "japanese_gable", "plinth": "stone_granite",
        "awning": "awning_red_cream", "shutters": False, "balcony": False,
    },
    "cafe_european": {
        "wall": "stucco_apricot", "trim": "stucco_cream", "accent": "wood_painted_teal",
        "roof": "roof_terracotta", "roof_type": "mansard", "plinth": "stone_limestone",
        "awning": "awning_red_cream", "shutters": True, "balcony": True,
    },
    "cafe_indian": {
        "wall": "stucco_mustard", "trim": "stucco_ivory", "accent": "wood_teak",
        "roof": "roof_terracotta_alt", "roof_type": "hipped", "plinth": "stone_sandstone",
        "awning": "awning_mustard_cream", "shutters": True, "balcony": True,
    },
    "cafe_bookstore": {
        "wall": "brick_warm", "trim": "wood_walnut", "accent": "wood_painted_teal",
        "roof": "roof_slate_blue", "roof_type": "gable", "plinth": "stone_granite",
        "awning": "awning_teal_cream", "shutters": True, "balcony": True,
    },
    "cafe_waterfront": {
        "wall": "stucco_sky", "trim": "stucco_ivory", "accent": "wood_driftwood",
        "roof": "roof_teal", "roof_type": "gable", "plinth": "stone_sandstone",
        "awning": "awning_teal_cream", "shutters": True, "balcony": True,
    },
    "cafe_rooftop": {
        "wall": "stucco_peach", "trim": "metal_brass", "accent": "wood_teak",
        "roof": "wood_oak", "roof_type": "terrace", "plinth": "stone_limestone",
        "awning": "awning_mustard_cream", "shutters": False, "balcony": True,
    },
    "cafe_forest": {
        "wall": "wood_cedar_dark", "trim": "wood_oak", "accent": "stucco_sage",
        "roof": "roof_thatch", "roof_type": "gable_steep", "plinth": "rock_mossy",
        "awning": None, "shutters": True, "balcony": True,
    },
}


def _make_gable_roof(name: str, w: float, d: float, h: float, z0: float, overhang: float,
                     mat, col, parent, curved: bool = False):
    hw = w * 0.5 + overhang
    hd = d * 0.5 + overhang
    bm = bmesh.new()
    if curved:
        # Japanese slightly flared eaves
        steps = 4
        rows_l, rows_r = [], []
        for s in range(steps + 1):
            t = s / steps
            x = -hw * (1.0 - t)
            z = z0 + h * (t ** 1.35)
            rows_l.append((bm.verts.new((x, -hd, z)), bm.verts.new((x, hd, z))))
            xr = hw * (1.0 - t)
            rows_r.append((bm.verts.new((xr, -hd, z)), bm.verts.new((xr, hd, z))))
        for s in range(steps):
            bm.faces.new((rows_l[s][0], rows_l[s + 1][0], rows_l[s + 1][1], rows_l[s][1]))
            bm.faces.new((rows_r[s][1], rows_r[s + 1][1], rows_r[s + 1][0], rows_r[s][0]))
        # Gable end triangles (approximated)
        for idx_y in (0, 1):
            poly = [rows_l[s][idx_y] for s in range(steps + 1)] + [rows_r[s][idx_y] for s in range(steps - 1, -1, -1)]
            if idx_y == 1:
                poly.reverse()
            bm.faces.new(poly)
    else:
        v0 = bm.verts.new((-hw, -hd, z0))
        v1 = bm.verts.new((hw, -hd, z0))
        v2 = bm.verts.new((hw, hd, z0))
        v3 = bm.verts.new((-hw, hd, z0))
        v4 = bm.verts.new((0.0, -hd, z0 + h))
        v5 = bm.verts.new((0.0, hd, z0 + h))
        bm.faces.new((v0, v4, v5, v3))
        bm.faces.new((v4, v1, v2, v5))
        bm.faces.new((v0, v1, v4))
        bm.faces.new((v2, v3, v5))
        bm.faces.new((v3, v2, v1, v0))
    return finish_mesh(name, bm, mat=mat, col=col, parent=parent, smooth=False, uv_scale=0.45)


def _make_hipped_roof(name: str, w: float, d: float, h: float, z0: float, overhang: float,
                      mat, col, parent, inset: float = 0.28):
    hw = w * 0.5 + overhang
    hd = d * 0.5 + overhang
    rw = max(0.25, hw * (1.0 - inset))
    rd = max(0.25, hd * (1.0 - inset * 1.4))
    if w >= d:
        rd = max(0.08, hd * 0.08)
    else:
        rw = max(0.08, hw * 0.08)
    bm = bmesh.new()
    b0 = bm.verts.new((-hw, -hd, z0))
    b1 = bm.verts.new((hw, -hd, z0))
    b2 = bm.verts.new((hw, hd, z0))
    b3 = bm.verts.new((-hw, hd, z0))
    t0 = bm.verts.new((-rw, -rd, z0 + h))
    t1 = bm.verts.new((rw, -rd, z0 + h))
    t2 = bm.verts.new((rw, rd, z0 + h))
    t3 = bm.verts.new((-rw, rd, z0 + h))
    bm.faces.new((b0, b1, t1, t0))
    bm.faces.new((b1, b2, t2, t1))
    bm.faces.new((b2, b3, t3, t2))
    bm.faces.new((b3, b0, t0, t3))
    bm.faces.new((t0, t1, t2, t3))
    bm.faces.new((b3, b2, b1, b0))
    return finish_mesh(name, bm, mat=mat, col=col, parent=parent, smooth=False, uv_scale=0.45)


def _add_window(name: str, loc, rot_z: float, w: float, h: float, trim_mat, accent_mat,
                glass_mat, col, parent, shutters: bool = False, flower_box: bool = False,
                glow: bool = True, seed: int = 0):
    """Add a recessed articulated window with frame, sill, mullions, optional shutters & flower box."""
    frame = make_parent_empty(name, location=loc, rotation=(0, 0, rot_z), col=col, parent=parent)
    # Outer trim border (sits slightly proud of wall face at local -Y)
    make_box(f"{name}_Casing", size=(w + 0.20, 0.14, h + 0.20), location=(0, -0.04, 0),
             bevel=0.015, mat=trim_mat, col=col, parent=frame)
    # Recessed sill
    make_box(f"{name}_Sill", size=(w + 0.34, 0.26, 0.10), location=(0, -0.10, -h * 0.5 - 0.10),
             bevel=0.015, mat=trim_mat, col=col, parent=frame)
    # Pane (warm lit or reflective)
    pane_mat = get_mat("glass_warm_glow" if glow else "glass_window")
    make_box(f"{name}_Glass", size=(w - 0.04, 0.06, h - 0.04), location=(0, -0.095, 0),
             mat=pane_mat, col=col, parent=frame)
    # Mullions
    make_box(f"{name}_MulV", size=(0.06, 0.09, h), location=(0, -0.115, 0),
             mat=accent_mat, col=col, parent=frame)
    make_box(f"{name}_MulH", size=(w, 0.09, 0.06), location=(0, -0.115, h * 0.08),
             mat=accent_mat, col=col, parent=frame)
    if shutters:
        for s in (-1, 1):
            make_box(f"{name}_Shut{s}", size=(w * 0.36, 0.06, h + 0.04),
                     location=(s * (w * 0.5 + w * 0.22 + 0.06), -0.11, 0),
                     bevel=0.01, mat=accent_mat, col=col, parent=frame)
    if flower_box:
        make_box(f"{name}_FBox", size=(w + 0.14, 0.26, 0.20),
                 location=(0, -0.22, -h * 0.5 - 0.14), bevel=0.015,
                 mat=get_mat("wood_teak"), col=col, parent=frame)
        rng = random.Random(seed)
        for i in range(4):
            fx = -w * 0.38 + i * (w * 0.76 / 3)
            make_ico(f"{name}_FL{i}", radius=(0.13, 0.11, 0.11),
                     location=(fx, -0.23, -h * 0.5 + 0.01), subdivisions=1,
                     mat=get_mat("foliage_oak_a"), col=col, parent=frame)
            if i % 2 == 0 or rng.random() > 0.35:
                make_ico(f"{name}_FB{i}", radius=0.065,
                         location=(fx + rng.uniform(-0.04, 0.04), -0.26, -h * 0.5 + 0.10),
                         subdivisions=1,
                         mat=get_mat(rng.choice(["flower_rose_red", "flower_blush", "flower_cream", "flower_marigold"])),
                         col=col, parent=frame)


def _add_balcony(name: str, loc, rot_z: float, w: float, d: float, trim_mat, rail_mat, col, parent):
    b = make_parent_empty(name, location=loc, rotation=(0, 0, rot_z), col=col, parent=parent)
    make_box(f"{name}_Slab", size=(w, d, 0.18), location=(0, -d * 0.5, 0),
             bevel=0.02, mat=trim_mat, col=col, parent=b)
    # Front and side handrails
    rh = 0.92
    make_box(f"{name}_RailF", size=(w, 0.07, 0.07), location=(0, -d + 0.06, rh),
             mat=rail_mat, col=col, parent=b)
    for s in (-1, 1):
        make_box(f"{name}_RailS{s}", size=(0.07, d, 0.07), location=(s * (w * 0.5 - 0.04), -d * 0.5, rh),
                 mat=rail_mat, col=col, parent=b)
        make_box(f"{name}_Post{s}", size=(0.08, 0.08, rh), location=(s * (w * 0.5 - 0.04), -d + 0.06, rh * 0.5),
                 mat=rail_mat, col=col, parent=b)
    n_bal = max(4, int(w / 0.28))
    for i in range(n_bal):
        bx = -w * 0.44 + i * (w * 0.88 / max(1, n_bal - 1))
        make_box(f"{name}_Bal{i}", size=(0.035, 0.035, rh), location=(bx, -d + 0.06, rh * 0.5),
                 mat=rail_mat, col=col, parent=b)


def _add_door_assembly(name: str, loc, rot_z: float, w: float, h: float, trim_mat, accent_mat,
                       awning_mat, col, parent, sign_mat=None):
    d = make_parent_empty(name, location=loc, rotation=(0, 0, rot_z), col=col, parent=parent)
    # Step
    make_box(f"{name}_Step", size=(w + 0.9, 0.65, 0.16), location=(0, -0.32, 0.08),
             bevel=0.02, mat=get_mat("stone_limestone"), col=col, parent=d)
    # Frame
    make_box(f"{name}_Frame", size=(w + 0.36, 0.24, h + 0.24), location=(0, -0.08, h * 0.5 + 0.16),
             bevel=0.02, mat=trim_mat, col=col, parent=d)
    # Door leaf
    make_box(f"{name}_Leaf", size=(w, 0.10, h), location=(0, -0.10, h * 0.5 + 0.16),
             bevel=0.015, mat=accent_mat, col=col, parent=d)
    # Glazed window inside door
    make_box(f"{name}_Glass", size=(w * 0.56, 0.05, h * 0.42), location=(0, -0.15, h * 0.68 + 0.16),
             mat=get_mat("glass_warm_glow"), col=col, parent=d)
    # Brass handle
    make_cylinder(f"{name}_Handle", radius=0.032, height=0.22, location=(w * 0.34, -0.18, 1.12),
                  mat=get_mat("metal_brass"), col=col, parent=d)
    # Wall sconces
    for s in (-1, 1):
        make_box(f"{name}_Brk{s}", size=(0.08, 0.20, 0.08), location=(s * (w * 0.5 + 0.32), -0.14, h + 0.05),
                 mat=get_mat("metal_iron_dark"), col=col, parent=d)
        make_ico(f"{name}_Bulb{s}", radius=0.09, location=(s * (w * 0.5 + 0.32), -0.22, h - 0.04),
                 subdivisions=1, mat=get_mat("emissive_lantern"), col=col, parent=d)
    if awning_mat is not None:
        make_box(f"{name}_Awning", size=(w + 1.5, 1.28, 0.10), location=(0, -0.68, h + 0.44),
                 rotation=(0.30, 0, 0), bevel=0.02, mat=awning_mat, col=col, parent=d)
    if sign_mat is not None:
        make_box(f"{name}_SignFrm", size=(w + 1.4, 0.14, 0.72), location=(0, -0.24, h + 1.05),
                 bevel=0.02, mat=get_mat("metal_brass"), col=col, parent=d)
        make_box(f"{name}_SignFace", size=(w + 1.26, 0.05, 0.58), location=(0, -0.31, h + 1.05),
                 mat=sign_mat, col=col, parent=d, fit_front_uv=True)


def make_building(name: str, style: str = "european", width: float = 9.0, depth: float = 7.5,
                  floors: int = 2, location=(0, 0, 0), rotation=(0, 0, 0), seed: int = 1,
                  col=None, add_collision: bool = True, col_collection=None,
                  is_cafe: bool = False, lit_ratio: float = 0.72,
                  wall_override: str | None = None, parent=None) -> bpy.types.Object:
    """Generate a stylized multi-floor architectural building with full facade articulation."""
    rng = random.Random(seed)
    cfg = STYLE_PRESETS.get(style, STYLE_PRESETS["european"])
    wall_mat = get_mat(wall_override or cfg["wall"])
    trim_mat = get_mat(cfg["trim"])
    accent_mat = get_mat(cfg["accent"])
    roof_mat = get_mat(cfg["roof"])
    plinth_mat = get_mat(cfg["plinth"])
    awning_mat = make_striped_awning_mat(cfg["awning"]) if cfg["awning"] else None

    floor_h = 3.25 if style != "office_tower" else 3.6
    ground_h = 3.8 if is_cafe else floor_h
    total_h = ground_h + max(0, floors - 1) * floor_h

    root = make_parent_empty(name, location=location, rotation=rotation, col=col,
                             datee_asset_type="building", datee_style=style,
                             datee_floors=floors, datee_seed=seed)
    if parent is not None:
        root.parent = parent

    # Foundation plinth
    make_box(f"{name}_Plinth", size=(width + 0.36, depth + 0.36, 0.42),
             location=(0, 0, 0), origin_bottom=True, bevel=0.03,
             mat=plinth_mat, col=col, parent=root)

    # Main wall body
    make_box(f"{name}_Body", size=(width, depth, total_h),
             location=(0, 0, 0.36), origin_bottom=True, bevel=0.04,
             mat=wall_mat, col=col, parent=root)

    # Corner pilasters (adds crisp architectural silhouette)
    if style not in ("office_tower", "futuristic"):
        for sx in (-1, 1):
            for sy in (-1, 1):
                make_box(f"{name}_Pil_{sx}_{sy}", size=(0.34, 0.34, total_h + 0.04),
                         location=(sx * (width * 0.5 - 0.06), sy * (depth * 0.5 - 0.06), 0.36),
                         origin_bottom=True, bevel=0.02, mat=trim_mat, col=col, parent=root)

    # Cornice bands between floors
    for fl in range(1, floors + 1):
        z = 0.36 + (ground_h if fl == 1 else ground_h + (fl - 1) * floor_h)
        ext = 0.48 if fl == floors else 0.28
        make_box(f"{name}_Cornice{fl}", size=(width + ext, depth + ext, 0.22 if fl < floors else 0.30),
                 location=(0, 0, z), bevel=0.025, mat=trim_mat, col=col, parent=root)

    # Front door assembly (faces -Y in local space)
    door_w = 1.45 if is_cafe else 1.12
    sign_mat = make_sign_mat("bloom_cafe") if is_cafe else None
    _add_door_assembly(f"{name}_Door", (0, -depth * 0.5, 0.0), 0.0, door_w, 2.28,
                       trim_mat, accent_mat, awning_mat, col, root, sign_mat=sign_mat)

    # Entrance anchor
    make_empty(f"{name}_ENT", location=(0, -depth * 0.5 - 1.15, 0.0),
               col=col, parent=root, datee_id=f"{name}.entrance", datee_anchor_kind="entrance")

    # Windows on all four facades
    n_front = max(2, int(width / 2.7))
    n_side = max(1, int(depth / 3.0))
    win_w, win_h = (1.15, 1.55) if style != "office_tower" else (1.45, 2.2)

    for fl in range(floors):
        fh = ground_h if fl == 0 else floor_h
        z = 0.36 + (0 if fl == 0 else ground_h + (fl - 1) * floor_h) + fh * 0.54
        # Front (-Y) and Back (+Y)
        for i in range(n_front):
            wx = -width * 0.5 + (i + 0.5) * (width / n_front)
            # Skip center window on ground floor where door lives
            if not (fl == 0 and abs(wx) < door_w * 0.85):
                is_glow = rng.random() < lit_ratio
                _add_window(f"{name}_WF_{fl}_{i}", (wx, -depth * 0.5, z), 0.0, win_w, win_h,
                            trim_mat, accent_mat, get_mat("glass_window"), col, root,
                            shutters=cfg["shutters"] and style != "office_tower",
                            flower_box=(fl == 1 and cfg["shutters"] and rng.random() > 0.35),
                            glow=is_glow, seed=seed * 100 + fl * 13 + i)
                if cfg["balcony"] and fl >= 1 and fl <= 3 and i == n_front // 2 and width >= 7.0:
                    _add_balcony(f"{name}_BalF_{fl}_{i}", (wx, -depth * 0.5, z - win_h * 0.5 - 0.14),
                                 0.0, 2.1, 0.95, trim_mat, get_mat("metal_iron_dark"), col, root)
            # Back facade
            _add_window(f"{name}_WB_{fl}_{i}", (wx, depth * 0.5, z), math.pi, win_w * 0.92, win_h * 0.92,
                        trim_mat, accent_mat, get_mat("glass_window"), col, root,
                        shutters=False, glow=rng.random() < lit_ratio * 0.85, seed=seed + 500 + fl * 7 + i)
        # Side facades (only when floors <= 6 to keep triangle counts crisp)
        if fl < 6:
            for j in range(n_side):
                wy = -depth * 0.5 + (j + 0.5) * (depth / n_side)
                for s in (-1, 1):
                    rot = -math.pi * 0.5 if s == -1 else math.pi * 0.5
                    _add_window(f"{name}_WS_{s}_{fl}_{j}", (s * width * 0.5, wy, z), rot,
                                win_w * 0.88, win_h * 0.92, trim_mat, accent_mat,
                                get_mat("glass_window"), col, root, shutters=False,
                                glow=rng.random() < lit_ratio * 0.75, seed=seed + 900 + fl * 5 + j)

    # Rooftop articulation
    rz = 0.36 + total_h + 0.12
    rtype = cfg["roof_type"]
    if rtype == "hipped":
        _make_hipped_roof(f"{name}_Roof", width, depth, min(2.6, depth * 0.32), rz, 0.55, roof_mat, col, root)
        make_box(f"{name}_Chim", size=(0.78, 0.78, 1.85),
                 location=(width * 0.28, depth * 0.18, rz + 0.9), origin_bottom=True,
                 bevel=0.02, mat=get_mat("brick_warm"), col=col, parent=root)
        make_box(f"{name}_ChimCap", size=(0.98, 0.98, 0.18),
                 location=(width * 0.28, depth * 0.18, rz + 2.75), origin_bottom=True,
                 mat=trim_mat, col=col, parent=root)
    elif rtype == "mansard":
        _make_hipped_roof(f"{name}_Roof", width, depth, 1.95, rz, 0.32, roof_mat, col, root, inset=0.14)
        for dx in (-width * 0.26, width * 0.26):
            make_box(f"{name}_Dorm{dx:.1f}", size=(1.35, 1.15, 1.25),
                     location=(dx, -depth * 0.34, rz + 0.72), bevel=0.02,
                     mat=trim_mat, col=col, parent=root)
            make_box(f"{name}_DormG{dx:.1f}", size=(0.86, 0.08, 0.86),
                     location=(dx, -depth * 0.34 - 0.58, rz + 0.72),
                     mat=get_mat("glass_warm_glow"), col=col, parent=root)
    elif rtype in ("gable", "gable_steep", "japanese_gable"):
        rh = min(3.4, depth * (0.48 if rtype == "gable_steep" else 0.30))
        _make_gable_roof(f"{name}_Roof", width, depth, rh, rz, 0.72 if rtype == "japanese_gable" else 0.48,
                         roof_mat, col, root, curved=(rtype == "japanese_gable"))
        if rtype == "japanese_gable":
            make_box(f"{name}_Ridge", size=(0.34, depth + 1.55, 0.26),
                     location=(0, 0, rz + rh + 0.08), mat=trim_mat, col=col, parent=root)
    elif rtype == "dome_terrace":
        make_box(f"{name}_Parapet", size=(width + 0.4, depth + 0.4, 0.85),
                 location=(0, 0, rz), origin_bottom=True, bevel=0.03, mat=trim_mat, col=col, parent=root)
        make_cylinder(f"{name}_Drum", radius=min(width, depth) * 0.28, height=1.8, segments=20,
                      location=(0, 0, rz + 0.7), origin_bottom=True, mat=wall_mat, col=col, parent=root)
        make_ico(f"{name}_Dome", radius=(min(width, depth) * 0.29, min(width, depth) * 0.29, min(width, depth) * 0.24),
                 location=(0, 0, rz + 2.45), subdivisions=2, mat=roof_mat, col=col, smooth=True, parent=root)
    elif rtype == "sloped_modern":
        make_box(f"{name}_RoofSlab", size=(width + 0.9, depth + 0.9, 0.38),
                 location=(0, 0, rz + 0.25), rotation=(0.10, 0, 0), bevel=0.04,
                 mat=get_mat("futuristic_pearl"), col=col, parent=root)
        make_box(f"{name}_Solar", size=(width * 0.65, depth * 0.55, 0.10),
                 location=(0, 0, rz + 0.52), rotation=(0.10, 0, 0),
                 mat=get_mat("solar_panel"), col=col, parent=root)
    else:
        # Detailed terrace rooftop (parapet + wooden pergola + planters + AC/skylight)
        for s in (-1, 1):
            make_box(f"{name}_ParaFB{s}", size=(width + 0.32, 0.28, 0.72),
                     location=(0, s * (depth * 0.5 + 0.02), rz), origin_bottom=True,
                     bevel=0.02, mat=trim_mat, col=col, parent=root)
            make_box(f"{name}_ParaLR{s}", size=(0.28, depth + 0.32, 0.72),
                     location=(s * (width * 0.5 + 0.02), 0, rz), origin_bottom=True,
                     bevel=0.02, mat=trim_mat, col=col, parent=root)
        # Roof pergola / skylight (with side girder beams connecting posts cleanly!)
        if width >= 6.0 and style != "office_tower":
            pw, pd = width * 0.48, depth * 0.46
            for px in (-pw * 0.5, pw * 0.5):
                for py in (-pd * 0.5, pd * 0.5):
                    make_box(f"{name}_PergP_{px:.1f}_{py:.1f}", size=(0.18, 0.18, 2.35),
                             location=(px, py, rz), origin_bottom=True, mat=get_mat("wood_teak"), col=col, parent=root)
                make_box(f"{name}_PergG_{px:.1f}", size=(0.18, pd + 0.36, 0.20),
                         location=(px, 0, rz + 2.32), mat=get_mat("wood_teak"), col=col, parent=root)
            for k in range(5):
                ky = -pd * 0.5 + k * (pd / 4)
                make_box(f"{name}_PergB{k}", size=(pw + 0.46, 0.12, 0.14),
                         location=(0, ky, rz + 2.46), mat=get_mat("wood_teak"), col=col, parent=root)
        else:
            make_box(f"{name}_Mech", size=(width * 0.32, depth * 0.28, 0.95),
                     location=(0, 0, rz), origin_bottom=True, mat=get_mat("metal_steel"), col=col, parent=root)

    if add_collision:
        make_collision_box(f"COL_{name}", size=(width + 0.3, depth + 0.3, total_h + 0.6),
                           location=(0, 0, 0), col=col_collection or col, parent=root, origin_bottom=True)
    return root
