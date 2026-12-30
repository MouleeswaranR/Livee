"""DateE hero plaza, café interior, romantic, festival, and relationship-memory prop generators."""

from __future__ import annotations
import math
import random
import bpy
from datee_materials import get_mat, make_artwork_mat, make_sign_mat, make_striped_awning_mat
from datee_utils import (
    make_box, make_cylinder, make_ico, make_uv_sphere, make_lathe,
    make_tube_between, make_parent_empty, make_empty
)


def make_fountain(name: str = "CentralFountain", location=(0, 0, 0), col=None, parent=None):
    """Ornate 2-tier limestone & brass central plaza fountain with shimmering water arcs."""
    root = make_parent_empty(name, location=location, col=col, datee_asset_type="fountain")
    if parent:
        root.parent = parent
    # Basin profile
    basin = make_lathe(f"{name}_Basin", [
        (0.0, 0.0), (2.45, 0.0), (2.55, 0.14), (2.32, 0.18), (2.38, 0.62),
        (2.58, 0.72), (2.52, 0.84), (2.06, 0.84), (2.00, 0.24), (0.0, 0.24)
    ], segments=24, mat=get_mat("stone_limestone"), col=col, parent=root)
    make_cylinder(f"{name}_WaterLow", radius=2.04, height=0.08, segments=24,
                  location=(0, 0, 0.64), mat=get_mat("water_fountain"), col=col, parent=root)
    # Central column + upper bowl
    make_lathe(f"{name}_Column", [
        (0.0, 0.22), (0.62, 0.22), (0.50, 0.42), (0.34, 1.05), (0.98, 1.38),
        (1.06, 1.50), (0.92, 1.56), (0.24, 1.36), (0.22, 2.28), (0.46, 2.48), (0.0, 2.75)
    ], segments=20, mat=get_mat("stucco_cream"), col=col, parent=root)
    make_cylinder(f"{name}_WaterHigh", radius=0.90, height=0.06, segments=20,
                  location=(0, 0, 1.48), mat=get_mat("water_fountain"), col=col, parent=root)
    make_uv_sphere(f"{name}_Finial", radius=(0.20, 0.20, 0.30), location=(0, 0, 2.86),
                   mat=get_mat("metal_brass"), col=col, parent=root)
    # 12 parabolic water streams
    for i in range(12):
        a = i * math.pi / 6
        ca, sa = math.cos(a), math.sin(a)
        for j in range(6):
            t0, t1 = j / 6, (j + 1) / 6
            r0, r1 = 0.88 + 0.68 * t0, 0.88 + 0.68 * t1
            z0 = 1.50 + 0.34 * t0 - 1.18 * t0 * t0
            z1 = 1.50 + 0.34 * t1 - 1.18 * t1 * t1
            make_tube_between(f"{name}_Jet_{i}_{j}",
                              (ca * r0, sa * r0, z0), (ca * r1, sa * r1, z1),
                              radius=0.028, segments=5, mat=get_mat("water_foam"), col=col, parent=root)
    return root


def make_streetlamp(name: str, location=(0, 0, 0), rotation=(0, 0, 0), col=None, parent=None):
    """European ornate wrought-iron & brass globe streetlamp."""
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="streetlamp")
    if parent:
        root.parent = parent
    iron = get_mat("metal_iron_dark")
    brass = get_mat("metal_brass")
    make_cylinder(f"{name}_Base", radius=0.22, radius_top=0.14, height=0.68, segments=10,
                  origin_bottom=True, mat=iron, col=col, parent=root)
    make_cylinder(f"{name}_Collar", radius=0.17, height=0.09, segments=10,
                  location=(0, 0, 0.70), mat=brass, col=col, parent=root)
    make_cylinder(f"{name}_Pole", radius=0.075, radius_top=0.055, height=2.95, segments=10,
                  location=(0, 0, 0.72), origin_bottom=True, mat=iron, col=col, parent=root)
    make_cylinder(f"{name}_Ring", radius=0.28, height=0.08, segments=10,
                  location=(0, 0, 3.68), mat=brass, col=col, parent=root)
    make_cylinder(f"{name}_Glass", radius=0.19, radius_top=0.24, height=0.58, segments=8,
                  location=(0, 0, 4.00), mat=get_mat("emissive_lantern"), col=col, parent=root)
    for i in range(4):
        a = i * math.pi * 0.5 + math.pi * 0.25
        make_box(f"{name}_Strut{i}", size=(0.032, 0.032, 0.60),
                 location=(math.cos(a) * 0.22, math.sin(a) * 0.22, 4.00), mat=iron, col=col, parent=root)
    make_cylinder(f"{name}_Cap", radius=0.38, radius_top=0.06, height=0.34, segments=8,
                  location=(0, 0, 4.46), mat=iron, col=col, parent=root)
    make_uv_sphere(f"{name}_Finial", radius=0.085, location=(0, 0, 4.68), mat=brass, col=col, parent=root)
    return root


def make_bench(name: str, location=(0, 0, 0), rotation=(0, 0, 0), col=None, parent=None, add_anchors: bool = True):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="bench")
    if parent:
        root.parent = parent
    wood = get_mat("wood_teak")
    iron = get_mat("metal_iron_dark")
    for s in (-0.82, 0.82):
        make_box(f"{name}_LegF{s:.2f}", size=(0.08, 0.08, 0.44), location=(s, -0.22, 0.22), mat=iron, col=col, parent=root)
        make_box(f"{name}_LegB{s:.2f}", size=(0.08, 0.08, 0.88), location=(s, 0.22, 0.44), mat=iron, col=col, parent=root)
        make_box(f"{name}_Arm{s:.2f}", size=(0.08, 0.52, 0.06), location=(s, 0.0, 0.64), mat=iron, col=col, parent=root)
    for i in range(4):
        make_box(f"{name}_Seat{i}", size=(1.96, 0.11, 0.045), location=(0, -0.21 + i * 0.13, 0.45),
                 bevel=0.008, mat=wood, col=col, parent=root)
    for i in range(3):
        make_box(f"{name}_Back{i}", size=(1.96, 0.045, 0.11), location=(0, 0.24, 0.58 + i * 0.14),
                 rotation=(-0.12, 0, 0), bevel=0.008, mat=wood, col=col, parent=root)
    if add_anchors:
        for i, sx in enumerate((-0.46, 0.46)):
            make_empty(f"{name}_SEAT_{i}", location=(sx, -0.02, 0.48), col=col, parent=root,
                       datee_id=f"{name}.seat.{i}", datee_anchor_kind="seat")
            make_empty(f"{name}_CHAT_{i}", location=(sx, -0.02, 1.82), col=col, parent=root,
                       datee_id=f"{name}.chat.{i}", datee_anchor_kind="chat_bubble")
    return root


def make_cafe_chair(name: str, location=(0, 0, 0), rotation=(0, 0, 0), cushion_key: str = "fabric_velvet_teal",
                    col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="chair")
    if parent:
        root.parent = parent
    wood = get_mat("wood_walnut")
    for lx in (-0.19, 0.19):
        for ly in (-0.19, 0.19):
            make_cylinder(f"{name}_L_{lx:.2f}_{ly:.2f}", radius=0.024, height=0.45,
                          location=(lx, ly, 0.225), mat=wood, col=col, parent=root)
    make_cylinder(f"{name}_Seat", radius=0.25, height=0.075, segments=16,
                  location=(0, 0, 0.46), bevel=0.015, mat=get_mat(cushion_key), col=col, parent=root)
    make_box(f"{name}_BackRing", size=(0.42, 0.06, 0.22), location=(0, 0.22, 0.76),
             bevel=0.02, mat=wood, col=col, parent=root)
    for sx in (-0.17, 0.17):
        make_cylinder(f"{name}_BP{sx:.2f}", radius=0.020, height=0.34,
                      location=(sx, 0.22, 0.62), mat=wood, col=col, parent=root)
    return root


def make_bistro_table(name: str, location=(0, 0, 0), round_top: bool = True, col=None, parent=None,
                      add_cups: bool = True):
    root = make_parent_empty(name, location=location, col=col, datee_asset_type="table")
    if parent:
        root.parent = parent
    make_cylinder(f"{name}_Base", radius=0.30, height=0.06, segments=16, origin_bottom=True,
                  mat=get_mat("metal_iron_dark"), col=col, parent=root)
    make_cylinder(f"{name}_Stem", radius=0.048, height=0.72, segments=12, origin_bottom=True,
                  mat=get_mat("metal_brass"), col=col, parent=root)
    if round_top:
        make_cylinder(f"{name}_Top", radius=0.52, height=0.055, segments=22,
                      location=(0, 0, 0.73), bevel=0.01, mat=get_mat("marble_cream"), col=col, parent=root)
    else:
        make_box(f"{name}_Top", size=(1.15, 0.80, 0.055), location=(0, 0, 0.74),
                 bevel=0.012, mat=get_mat("wood_oak"), col=col, parent=root)
    if add_cups:
        for sx in (-0.24, 0.24):
            make_cylinder(f"{name}_Saucer{sx:.2f}", radius=0.09, height=0.015, segments=14,
                          location=(sx, 0.02 * (1 if sx > 0 else -1), 0.768),
                          mat=get_mat("porcelain_white"), col=col, parent=root)
            make_cylinder(f"{name}_Cup{sx:.2f}", radius=0.055, radius_top=0.062, height=0.085, segments=12,
                          location=(sx, 0.02 * (1 if sx > 0 else -1), 0.815),
                          mat=get_mat("porcelain_white"), col=col, parent=root)
            make_cylinder(f"{name}_Coffee{sx:.2f}", radius=0.049, height=0.012, segments=12,
                          location=(sx, 0.02 * (1 if sx > 0 else -1), 0.854),
                          mat=get_mat("coffee_dark"), col=col, parent=root)
        # Small vase + blush rose
        make_cylinder(f"{name}_Vase", radius=0.036, radius_top=0.024, height=0.14, segments=10,
                      location=(0, 0, 0.83), mat=get_mat("glass_showcase"), col=col, parent=root)
        make_ico(f"{name}_Rose", radius=0.045, location=(0, 0, 0.94), subdivisions=1,
                 mat=get_mat("flower_rose_red"), col=col, parent=root)
    return root


def make_espresso_machine(name: str = "EspressoMachine", location=(0, 0, 0), rotation=(0, 0, 0),
                          col=None, parent=None):
    """Hero dual-group brass & teal espresso machine with portafilters and cup warmer."""
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="prop_cafe")
    if parent:
        root.parent = parent
    teal = get_mat("wood_painted_teal")
    brass = get_mat("metal_brass")
    chrome = get_mat("metal_chrome")
    make_box(f"{name}_Base", size=(0.92, 0.56, 0.14), location=(0, 0, 0.07), bevel=0.015, mat=chrome, col=col, parent=root)
    make_box(f"{name}_Body", size=(0.88, 0.50, 0.44), location=(0, 0.02, 0.34), bevel=0.03, mat=teal, col=col, parent=root)
    make_box(f"{name}_Face", size=(0.84, 0.08, 0.16), location=(0, -0.25, 0.42), bevel=0.01, mat=brass, col=col, parent=root)
    # 2 group heads & portafilters
    for sx in (-0.22, 0.22):
        make_cylinder(f"{name}_Grp{sx:.2f}", radius=0.07, height=0.09, location=(sx, -0.27, 0.31), mat=chrome, col=col, parent=root)
        make_cylinder(f"{name}_PF{sx:.2f}", radius=0.018, height=0.20, location=(sx, -0.37, 0.28),
                      rotation=(math.pi * 0.5, 0, 0), mat=get_mat("wood_walnut"), col=col, parent=root)
        make_cylinder(f"{name}_WarmCup{sx:.2f}", radius=0.052, height=0.08, location=(sx, 0.0, 0.60),
                      mat=get_mat("porcelain_white"), col=col, parent=root)
    # Steam wand
    make_tube_between(f"{name}_Wand", (-0.36, -0.22, 0.36), (-0.42, -0.34, 0.18),
                      radius=0.012, mat=chrome, col=col, parent=root)
    # Top rail
    make_box(f"{name}_Rail", size=(0.88, 0.03, 0.06), location=(0, -0.22, 0.59), mat=brass, col=col, parent=root)
    return root


def make_pastry_case(name: str = "PastryCase", location=(0, 0, 0), rotation=(0, 0, 0), col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="prop_cafe")
    if parent:
        root.parent = parent
    make_box(f"{name}_Base", size=(1.35, 0.72, 0.88), origin_bottom=True, bevel=0.02,
             mat=get_mat("wood_oak"), col=col, parent=root)
    make_box(f"{name}_Glass", size=(1.30, 0.66, 0.56), location=(0, 0, 0.88), origin_bottom=True,
             mat=get_mat("glass_showcase"), col=col, parent=root)
    make_box(f"{name}_Shelf", size=(1.22, 0.54, 0.03), location=(0, 0, 1.15),
             mat=get_mat("marble_cream"), col=col, parent=root)
    # Tiered cake + croissants + berry tarts
    make_cylinder(f"{name}_Cake1", radius=0.17, height=0.14, location=(-0.36, 0, 0.96),
                  mat=get_mat("pastry_cream"), col=col, parent=root)
    make_cylinder(f"{name}_Cake2", radius=0.11, height=0.11, location=(-0.36, 0, 1.08),
                  mat=get_mat("flower_blush"), col=col, parent=root)
    for i in range(3):
        make_ico(f"{name}_Crois{i}", radius=(0.09, 0.055, 0.045),
                 location=(0.12 + i * 0.20, 0.0, 0.93), subdivisions=1,
                 mat=get_mat("pastry_gold"), col=col, parent=root)
        make_cylinder(f"{name}_Tart{i}", radius=0.068, height=0.045,
                      location=(-0.18 + i * 0.26, 0.0, 1.19),
                      mat=get_mat("pastry_berry" if i % 2 == 0 else "pastry_cream"), col=col, parent=root)
    return root


def make_pendant_light(name: str, location=(0, 0, 0), drop: float = 0.85, col=None, parent=None):
    root = make_parent_empty(name, location=location, col=col, datee_asset_type="pendant")
    if parent:
        root.parent = parent
    make_cylinder(f"{name}_Cord", radius=0.014, height=drop, location=(0, 0, -drop * 0.5),
                  mat=get_mat("metal_iron_dark"), col=col, parent=root)
    make_cylinder(f"{name}_Shade", radius=0.28, radius_top=0.09, height=0.22, segments=16,
                  location=(0, 0, -drop), mat=get_mat("wood_painted_teal"), col=col, parent=root)
    make_uv_sphere(f"{name}_Bulb", radius=0.09, location=(0, 0, -drop - 0.10),
                   mat=get_mat("emissive_string_bulb"), col=col, parent=root)
    return root


def make_sofa(name: str, location=(0, 0, 0), rotation=(0, 0, 0), fabric_key: str = "fabric_coral",
              width: float = 1.95, col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="sofa")
    if parent:
        root.parent = parent
    fab = get_mat(fabric_key)
    wood = get_mat("wood_walnut")
    for sx in (-width * 0.44, width * 0.44):
        for sy in (-0.34, 0.34):
            make_cylinder(f"{name}_Leg_{sx:.2f}_{sy:.2f}", radius=0.032, height=0.16,
                          origin_bottom=True, location=(sx, sy, 0.0), mat=wood, col=col, parent=root)
    make_box(f"{name}_Base", size=(width, 0.86, 0.24), location=(0, 0, 0.28), bevel=0.04, mat=fab, col=col, parent=root)
    make_box(f"{name}_Back", size=(width, 0.22, 0.56), location=(0, 0.34, 0.64), bevel=0.05, mat=fab, col=col, parent=root)
    for s in (-1, 1):
        make_box(f"{name}_Arm{s}", size=(0.18, 0.86, 0.42), location=(s * (width * 0.5 - 0.09), 0, 0.48),
                 bevel=0.04, mat=fab, col=col, parent=root)
    for i in range(2):
        cx = (-0.42 if i == 0 else 0.42) * (width / 1.95)
        make_box(f"{name}_Cush{i}", size=(width * 0.41, 0.66, 0.14), location=(cx, -0.06, 0.44),
                 bevel=0.04, mat=get_mat("fabric_cream" if i == 0 and fabric_key == "fabric_velvet_teal" else fabric_key),
                 col=col, parent=root)
    return root


def make_welcome_arch(name: str = "DateEWelcomeArch", location=(0, 0, 0), rotation=(0, 0, 0),
                      width: float = 8.4, height: float = 6.2, col=None, parent=None,
                      festive: bool = False):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="arch")
    if parent:
        root.parent = parent
    stone = get_mat("stone_limestone")
    cream = get_mat("stucco_cream")
    brass = get_mat("metal_brass")
    for s in (-1, 1):
        x = s * (width * 0.5 - 0.65)
        make_box(f"{name}_Plinth{s}", size=(1.55, 1.55, 0.85), location=(x, 0, 0), origin_bottom=True,
                 bevel=0.04, mat=stone, col=col, parent=root)
        make_box(f"{name}_Pillar{s}", size=(1.08, 1.08, height - 1.2), location=(x, 0, 0.85), origin_bottom=True,
                 bevel=0.04, mat=cream, col=col, parent=root)
        make_box(f"{name}_Cap{s}", size=(1.42, 1.42, 0.34), location=(x, 0, height - 0.45),
                 bevel=0.03, mat=stone, col=col, parent=root)
    # Arch segments forming a crisp smooth radial curve
    n_seg = 14
    rad_x = width * 0.5 - 0.65
    rad_z = 1.95
    for i in range(n_seg):
        am = math.pi * (i + 0.5) / n_seg
        px = math.cos(am) * rad_x
        pz = (height - 0.30) + math.sin(am) * rad_z
        # Tangent vector points (-sin(am)*rad_x, 0, cos(am)*rad_z)
        ang_y = math.atan2(-math.cos(am) * rad_z, math.sin(am) * rad_x)
        make_box(f"{name}_Vous{i}", size=(0.82, 0.96, 0.68), location=(px, 0, pz),
                 rotation=(0, ang_y, 0), bevel=0.03,
                 mat=brass if i in (n_seg // 2 - 1, n_seg // 2) else cream, col=col, parent=root)
        if festive and i % 2 == 0:
            make_ico(f"{name}_Flw{i}", radius=0.25, location=(px, -0.52, pz + 0.08),
                     subdivisions=1, mat=get_mat(["flower_rose_red", "flower_blush", "flower_cream"][(i // 2) % 3]),
                     col=col, parent=root)
    # Sign plaque cleanly centered on crown arch
    make_box(f"{name}_Banner", size=(3.6, 0.24, 0.88), location=(0, -0.58, height + 1.65),
             bevel=0.03, mat=make_sign_mat("city_info"), col=col, parent=root, fit_front_uv=True)
    return root


def make_string_lights(name: str, p0, p1, bulbs: int = 12, sag: float = 0.75, col=None, parent=None):
    root = make_parent_empty(name, col=col, parent=parent, datee_asset_type="string_lights")
    iron = get_mat("metal_iron_dark")
    glow = get_mat("emissive_string_bulb")
    pts = []
    for i in range(bulbs + 1):
        t = i / bulbs
        x = p0[0] + (p1[0] - p0[0]) * t
        y = p0[1] + (p1[1] - p0[1]) * t
        z = p0[2] + (p1[2] - p0[2]) * t - sag * math.sin(math.pi * t)
        pts.append((x, y, z))
    for i in range(bulbs):
        make_tube_between(f"{name}_Wire{i}", pts[i], pts[i + 1], radius=0.016, segments=5, mat=iron, col=col, parent=root)
        if i > 0:
            p = pts[i]
            make_uv_sphere(f"{name}_Bulb{i}", radius=0.095, location=(p[0], p[1], p[2] - 0.12),
                           segments=8, rings=6, mat=glow, col=col, parent=root)
    return root


def make_food_stall(name: str, location=(0, 0, 0), rotation=(0, 0, 0), awning_key: str = "awning_mustard_cream",
                    col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="stall")
    if parent:
        root.parent = parent
    wood = get_mat("wood_oak")
    make_box(f"{name}_Cart", size=(2.6, 1.35, 1.05), origin_bottom=True, bevel=0.02, mat=wood, col=col, parent=root)
    make_box(f"{name}_Counter", size=(2.8, 1.50, 0.08), location=(0, 0, 1.06), bevel=0.015, mat=get_mat("marble_cream"), col=col, parent=root)
    for sx in (-1.22, 1.22):
        for sy in (-0.58, 0.58):
            make_cylinder(f"{name}_P_{sx:.1f}_{sy:.1f}", radius=0.045, height=1.45,
                          location=(sx, sy, 1.08), origin_bottom=True, mat=get_mat("wood_walnut"), col=col, parent=root)
    make_box(f"{name}_Roof", size=(3.1, 2.05, 0.12), location=(0, -0.05, 2.58),
             rotation=(0.18, 0, 0), bevel=0.02, mat=make_striped_awning_mat(awning_key), col=col, parent=root)
    make_uv_sphere(f"{name}_Lantern", radius=0.14, location=(0, -0.78, 2.30),
                   mat=get_mat("emissive_paper_lantern"), col=col, parent=root)
    return root


def make_kiosk(name: str = "InfoCenter", location=(0, 0, 0), rotation=(0, 0, 0), col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="kiosk")
    if parent:
        root.parent = parent
    make_cylinder(f"{name}_Plinth", radius=2.15, height=0.22, segments=8, origin_bottom=True,
                  mat=get_mat("stone_limestone"), col=col, parent=root)
    make_cylinder(f"{name}_Wall", radius=1.78, height=1.12, segments=8, location=(0, 0, 0.22),
                  origin_bottom=True, mat=get_mat("wood_painted_teal"), col=col, parent=root)
    make_cylinder(f"{name}_Counter", radius=1.96, height=0.10, segments=8, location=(0, 0, 1.34),
                  mat=get_mat("marble_cream"), col=col, parent=root)
    for i in range(8):
        a = i * math.pi / 4
        make_cylinder(f"{name}_Col{i}", radius=0.075, height=1.85,
                      location=(math.cos(a) * 1.65, math.sin(a) * 1.65, 1.38), origin_bottom=True,
                      mat=get_mat("stucco_cream"), col=col, parent=root)
    make_cylinder(f"{name}_Roof", radius=2.45, radius_top=0.22, height=1.35, segments=8,
                  location=(0, 0, 3.22), origin_bottom=True, mat=get_mat("roof_terracotta"), col=col, parent=root)
    make_uv_sphere(f"{name}_Finial", radius=0.16, location=(0, 0, 4.65), mat=get_mat("metal_brass"), col=col, parent=root)
    return root


def make_relationship_tree(name: str, stage: int = 2, location=(0, 0, 0), col=None, parent=None):
    """Persistent relationship memory tree across 4 growth stages (0=sapling .. 3=grand blossom)."""
    from datee_nature_gen import make_tree
    heights = [1.8, 3.4, 5.2, 7.0]
    h = heights[max(0, min(3, stage))]
    tree = make_tree(name, species="sakura", location=location, height=h, seed=400 + stage,
                     col=col, lod=0, parent=parent)
    tree["datee_memory_asset"] = "relationship_tree"
    tree["datee_growth_stage"] = stage
    # Stone planter ring with engraved brass plaque
    make_cylinder(f"{name}_Ring", radius=0.65 + stage * 0.25, height=0.28, segments=12,
                  origin_bottom=True, mat=get_mat("stone_limestone"), col=col, parent=tree)
    make_box(f"{name}_Plaque", size=(0.48, 0.08, 0.30),
             location=(0, -(0.65 + stage * 0.25 + 0.08), 0.38), rotation=(-0.4, 0, 0),
             mat=get_mat("metal_brass"), col=col, parent=tree)
    return tree


def make_noticeboard(name: str, location=(0, 0, 0), rotation=(0, 0, 0), col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col, datee_asset_type="noticeboard")
    if parent:
        root.parent = parent
    wood = get_mat("wood_walnut")
    for s in (-0.65, 0.65):
        make_box(f"{name}_Post{s}", size=(0.10, 0.10, 2.05), location=(s, 0, 0), origin_bottom=True,
                 mat=wood, col=col, parent=root)
    make_box(f"{name}_Board", size=(1.35, 0.12, 0.96), location=(0, 0, 1.45), bevel=0.015,
             mat=get_mat("chalkboard"), col=col, parent=root)
    make_box(f"{name}_Cap", size=(1.62, 0.42, 0.14), location=(0, 0, 2.08), bevel=0.02,
             mat=get_mat("roof_terracotta"), col=col, parent=root)
    # Pinned colorful flyers
    for i, c in enumerate(["stucco_cream", "fabric_pink_soft", "fabric_mustard"]):
        make_box(f"{name}_Note{i}", size=(0.28, 0.02, 0.36), location=(-0.36 + i * 0.36, -0.07, 1.46),
                 mat=get_mat(c), col=col, parent=root)
    return root


def make_mailbox(name: str, location=(0, 0, 0), rotation=(0, 0, 0), col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col,
                             datee_asset_type="mailbox", datee_memory_asset="mailbox")
    if parent:
        root.parent = parent
    make_cylinder(f"{name}_Post", radius=0.055, height=1.08, origin_bottom=True,
                  mat=get_mat("wood_walnut"), col=col, parent=root)
    make_box(f"{name}_Box", size=(0.30, 0.52, 0.26), location=(0, 0, 1.18), bevel=0.05,
             mat=get_mat("wood_painted_coral"), col=col, parent=root)
    make_box(f"{name}_Flag", size=(0.03, 0.12, 0.20), location=(0.17, 0.10, 1.28),
             mat=get_mat("metal_brass"), col=col, parent=root)
    return root


def make_wedding_arch(name: str = "WeddingArch", location=(0, 0, 0), rotation=(0, 0, 0), col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col,
                             datee_asset_type="wedding_arch", datee_configurable=True)
    if parent:
        root.parent = parent
    cream = get_mat("stucco_ivory")
    gold = get_mat("metal_gold")
    for s in (-1, 1):
        make_cylinder(f"{name}_Col{s}", radius=0.14, height=2.65, location=(s * 1.45, 0, 0),
                      origin_bottom=True, mat=cream, col=col, parent=root)
        make_cylinder(f"{name}_Base{s}", radius=0.24, height=0.18, location=(s * 1.45, 0, 0),
                      origin_bottom=True, mat=gold, col=col, parent=root)
    for i in range(11):
        a = math.pi * i / 10
        x = math.cos(a) * 1.45
        z = 2.60 + math.sin(a) * 1.35
        make_ico(f"{name}_Garland{i}", radius=(0.24, 0.20, 0.22), location=(x, 0, z),
                 subdivisions=1, mat=get_mat("foliage_oak_a" if i % 2 == 0 else "flower_cream"), col=col, parent=root)
        if i % 2 == 1:
            make_ico(f"{name}_Rose{i}", radius=0.12, location=(x, -0.15, z + 0.05),
                     subdivisions=1, mat=get_mat("flower_blush" if i % 3 else "flower_rose_red"), col=col, parent=root)
    return root


def make_time_capsule(name: str = "TimeCapsule", location=(0, 0, 0), col=None, parent=None):
    root = make_parent_empty(name, location=location, col=col, datee_memory_asset="time_capsule")
    if parent:
        root.parent = parent
    make_cylinder(f"{name}_Pedestal", radius=0.45, height=0.65, segments=12, origin_bottom=True,
                  mat=get_mat("stone_limestone"), col=col, parent=root)
    make_cylinder(f"{name}_Cyl", radius=0.22, height=0.58, segments=16, location=(0, 0, 0.92),
                  mat=get_mat("metal_brass"), col=col, parent=root)
    make_uv_sphere(f"{name}_CapT", radius=0.22, location=(0, 0, 1.21), mat=get_mat("metal_gold"), col=col, parent=root)
    return root


def make_photo_frame(name: str, location=(0, 0, 0), rotation=(0, 0, 0), size=(1.1, 0.8),
                     seed: int = 0, col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col,
                             datee_memory_asset="photo_frame", datee_dynamic_surface="artwork")
    if parent:
        root.parent = parent
    w, h = size
    make_box(f"{name}_Frame", size=(w + 0.14, 0.08, h + 0.14), bevel=0.015,
             mat=get_mat("metal_brass"), col=col, parent=root)
    make_box(f"{name}_Canvas", size=(w, 0.03, h), location=(0, -0.04, 0),
             mat=make_artwork_mat(f"canvas_{seed % 3}", seed=seed), col=col, parent=root, fit_front_uv=True)
    return root
