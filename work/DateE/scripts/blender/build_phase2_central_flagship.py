"""Phase 2 — Build hero-quality Central District Plaza + Flagship Bloom Café Interior & Export.

Aligns with DateE's existing shared/scene.ts coordinates (entrance at glTF (2, 0, -4) -> Blender (2, 4, 0),
fountain at glTF (-5.8, 0, -1) -> Blender (-5.8, 1.0, 0)).
Renders Aerial, Street-level, Eye-level Avatar, Interior Close-up, Day, Sunset, and Night previews!
"""

from __future__ import annotations
import os
import sys
import math
import random
import bpy

REPO = r"C:\Users\ffmou\Desktop\plans\DateE\work\DateE"
GEN_DIR = os.path.join(REPO, "assets", "blender", "generators")
for p in (GEN_DIR,):
    if p not in sys.path:
        sys.path.insert(0, p)

from datee_materials import build_core_library, get_mat, make_striped_awning_mat, make_sign_mat, make_menu_board_mat, make_cobble_mat
from datee_utils import (
    reset_scene, get_collection, make_box, make_cylinder, make_ico, make_uv_sphere,
    make_parent_empty, make_empty, make_collision_box, setup_mood, render_preview,
    export_glb, save_blend, write_json, count_tris, extract_anchors, b_to_gltf_pos
)
from datee_arch_gen import make_building
from datee_nature_gen import make_tree, make_flower_bed, make_hedge
from datee_props_gen import (
    make_fountain, make_streetlamp, make_bench, make_cafe_chair, make_bistro_table,
    make_espresso_machine, make_pastry_case, make_pendant_light, make_sofa,
    make_welcome_arch, make_string_lights, make_food_stall, make_kiosk,
    make_noticeboard, make_photo_frame
)


def build_flagship_bloom_cafe(col, col_collision, anc_col, origin=(2.0, 4.0, 0.0)):
    """Hero walkable exterior + detailed interior for Flagship Bloom Café."""
    ox, oy, oz = origin
    cafe = make_parent_empty("BloomCafe_Flagship", location=(ox, oy, oz), col=col,
                             datee_asset_type="flagship_cafe", datee_building_id="bloom",
                             datee_access="public_with_private_tables")

    w, d, h = 10.6, 7.6, 4.35
    cream = get_mat("stucco_cream")
    apricot = get_mat("stucco_apricot")
    terracotta = get_mat("stucco_terracotta")
    teal = get_mat("wood_painted_teal")
    walnut = get_mat("wood_walnut")
    floor_m = get_mat("wood_floor_warm")

    # Floor slab
    make_box("BC_Floor", size=(w, d, 0.14), location=(0, d * 0.5, 0.0), origin_bottom=True,
             mat=floor_m, col=col, parent=cafe)
    # Front plaza patio apron
    make_box("BC_Patio", size=(w + 1.4, 2.2, 0.08), location=(0, -1.1, 0.0), origin_bottom=True,
             mat=get_mat("stone_cobble_b"), col=col, parent=cafe)

    # Back wall & Side walls (thick beveled masonry)
    make_box("BC_WallBack", size=(w, 0.34, h), location=(0, d, 0.0), origin_bottom=True,
             bevel=0.02, mat=terracotta, col=col, parent=cafe)
    for s in (-1, 1):
        make_box(f"BC_WallSide{s}", size=(0.30, d, h), location=(s * w * 0.5, d * 0.5, 0.0),
                 origin_bottom=True, bevel=0.02, mat=apricot, col=col, parent=cafe)
        # Front flanking walls around wide 2.2m open doorway — with REAL OPEN WINDOW CUTOUTS!
        make_box(f"BC_FrontWLow{s}", size=(4.15, 0.32, 0.72), location=(s * 3.18, 0.0, 0.0),
                 origin_bottom=True, bevel=0.02, mat=apricot, col=col, parent=cafe)
        make_box(f"BC_FrontWTop{s}", size=(4.15, 0.32, 1.05), location=(s * 3.18, 0.0, 3.30),
                 origin_bottom=True, bevel=0.02, mat=apricot, col=col, parent=cafe)
        make_box(f"BC_FrontWOut{s}", size=(0.55, 0.32, 2.65), location=(s * 4.98, 0.0, 0.70),
                 origin_bottom=True, bevel=0.02, mat=apricot, col=col, parent=cafe)
        make_box(f"BC_FrontWIn{s}", size=(0.35, 0.32, 2.65), location=(s * 1.28, 0.0, 0.70),
                 origin_bottom=True, bevel=0.02, mat=apricot, col=col, parent=cafe)
        # Hollow 4-bar teal storefront frame + transparent glass so you see right inside!
        make_box(f"BC_ShopSill{s}", size=(3.48, 0.28, 0.14), location=(s * 3.18, -0.06, 0.70),
                 origin_bottom=True, bevel=0.015, mat=teal, col=col, parent=cafe)
        make_box(f"BC_ShopHead{s}", size=(3.48, 0.26, 0.16), location=(s * 3.18, -0.06, 3.18),
                 origin_bottom=True, bevel=0.015, mat=teal, col=col, parent=cafe)
        for ex in (-1.66, 1.66):
            make_box(f"BC_ShopJamb{s}_{ex:.1f}", size=(0.14, 0.24, 2.52), location=(s * 3.18 + ex, -0.06, 0.76),
                     origin_bottom=True, bevel=0.01, mat=teal, col=col, parent=cafe)
        make_box(f"BC_ShopGlass{s}", size=(3.20, 0.04, 2.40), location=(s * 3.18, -0.06, 0.82),
                 origin_bottom=True, mat=get_mat("glass_showcase"), col=col, parent=cafe)
        for mx in (-1.04, 0.0, 1.04):
            make_box(f"BC_Mul{s}_{mx:.1f}", size=(0.07, 0.10, 2.44), location=(s * 3.18 + mx, -0.08, 0.82),
                     origin_bottom=True, mat=teal, col=col, parent=cafe)
        # Window flower box
        make_flower_bed(f"BC_WinBox{s}", location=(s * 3.18, -0.78, 0.0), size=(3.3, 0.65, 0.44),
                        seed=20 + s, col=col, parent=cafe)

    # Doorway lintel + transom
    make_box("BC_DoorLintel", size=(2.35, 0.38, 1.05), location=(0, -0.02, 3.32),
             origin_bottom=True, bevel=0.02, mat=teal, col=col, parent=cafe)
    make_box("BC_DoorTrim", size=(2.48, 0.44, 0.14), location=(0, -0.04, 3.22),
             bevel=0.02, mat=cream, col=col, parent=cafe)

    # Striped scalloped red/cream café awning across full front
    awning_m = make_striped_awning_mat("awning_red_cream", (0.82, 0.22, 0.20, 1.0), (0.98, 0.94, 0.84, 1.0), 14)
    make_box("BC_Awning", size=(w + 0.3, 1.65, 0.11), location=(0, -0.82, 3.62),
             rotation=(0.30, 0, 0), bevel=0.02, mat=awning_m, col=col, parent=cafe)
    make_box("BC_AwningValance", size=(w + 0.3, 0.08, 0.30), location=(0, -1.58, 3.24),
             mat=awning_m, col=col, parent=cafe)

    # Grand Bloom Café fascia sign with glowing bulbs (planar [0..1] UV, clear of upper flower boxes!)
    make_box("BC_SignFrame", size=(5.2, 0.24, 0.92), location=(0, -0.52, 4.32),
             bevel=0.03, mat=get_mat("metal_brass"), col=col, parent=cafe)
    make_box("BC_SignFace", size=(4.92, 0.06, 0.74), location=(0, -0.64, 4.32),
             mat=make_sign_mat("bloom_cafe"), col=col, parent=cafe, fit_front_uv=True)
    for sx in (-2.28, 2.28):
        make_uv_sphere(f"BC_SignBulb{sx}", radius=0.10, location=(sx, -0.68, 4.32),
                       mat=get_mat("emissive_lantern"), col=col, parent=cafe)

    # Upper apartment story + tiled roof (separate group so browser can hide/fade when indoors!)
    upper = make_parent_empty("BC_UpperRoof", location=(0, 0, 0), col=col, parent=cafe, datee_hide_indoor=True)
    make_box("BC_UpperBody", size=(w + 0.04, d + 0.06, 3.05), location=(0, d * 0.5, 4.35),
             origin_bottom=True, bevel=0.03, mat=get_mat("stucco_peach"), col=col, parent=upper)
    for zc in (4.35, 7.38):
        make_box(f"BC_Cornice_{zc:.1f}", size=(w + 0.55, d + 0.55, 0.24), location=(0, d * 0.5, zc),
                 bevel=0.025, mat=cream, col=col, parent=upper)
    for i, dx in enumerate((-3.8, -1.9, 0.0, 1.9, 3.8)):
        make_box(f"BC_UWinFrm_{i}", size=(1.36, 0.16, 1.82), location=(dx, -0.05, 5.88),
                 bevel=0.02, mat=cream, col=col, parent=upper)
        make_box(f"BC_UWinGlow_{i}", size=(1.04, 0.08, 1.48), location=(dx, -0.10, 5.88),
                 mat=get_mat("glass_warm_glow"), col=col, parent=upper)
        make_box(f"BC_UWinMulH_{i}", size=(1.10, 0.10, 0.07), location=(dx, -0.13, 5.95), mat=teal, col=col, parent=upper)
        make_box(f"BC_UWinMulV_{i}", size=(0.07, 0.10, 1.54), location=(dx, -0.13, 5.88), mat=teal, col=col, parent=upper)
        make_flower_bed(f"BC_UBox_{i}", location=(dx, -0.35, 4.82), size=(1.38, 0.42, 0.26),
                        seed=50 + i, col=col, parent=upper)
    # Stepped terracotta hipped roof + chimney
    for i in range(6):
        make_box(f"BC_RoofTier_{i}", size=(w + 0.9 - i * 0.4, d + 0.9 - i * 0.95, 0.28),
                 location=(0, d * 0.5, 7.62 + i * 0.24), bevel=0.03,
                 mat=get_mat("roof_terracotta" if i % 2 == 0 else "roof_terracotta_alt"), col=col, parent=upper)
    make_box("BC_Chimney", size=(0.95, 0.95, 2.1), location=(3.6, 5.2, 8.2), origin_bottom=True,
             bevel=0.02, mat=get_mat("brick_warm"), col=col, parent=upper)
    make_box("BC_ChimCap", size=(1.18, 1.18, 0.22), location=(3.6, 5.2, 10.3), origin_bottom=True,
             mat=cream, col=col, parent=upper)

    # ===== HERO INTERIOR (Detailed Coffee Shop) =====
    # Service counter + marble lip + ribbed wood slats
    make_box("BC_CounterBase", size=(3.4, 1.18, 1.05), location=(2.9, 5.3, 0.14), origin_bottom=True,
             bevel=0.02, mat=walnut, col=col, parent=cafe)
    make_box("BC_CounterTop", size=(3.55, 1.32, 0.09), location=(2.9, 5.3, 1.19), origin_bottom=True,
             bevel=0.015, mat=get_mat("marble_cream"), col=col, parent=cafe)
    for i in range(9):
        make_box(f"BC_Slat{i}", size=(0.24, 0.06, 0.92), location=(1.55 + i * 0.34, 4.68, 0.18),
                 origin_bottom=True, mat=get_mat("wood_teak"), col=col, parent=cafe)

    # Dual-group brass espresso machine & glass pastry showcase
    make_espresso_machine("BC_Espresso", location=(3.65, 5.32, 1.28), col=col, parent=cafe)
    make_pastry_case("BC_PastryCase", location=(1.95, 5.30, 0.14), col=col, parent=cafe)

    # Back wall menu chalkboard (planar [0..1] chalk texture!), shelves, coffee canisters, jars, wainscot
    make_box("BC_Wainscot", size=(w - 0.5, 0.14, 1.02), location=(0, d - 0.22, 0.14), origin_bottom=True,
             mat=walnut, col=col, parent=cafe)
    make_box("BC_MenuBoard", size=(3.9, 0.08, 1.85), location=(0, d - 0.30, 2.75),
             mat=make_menu_board_mat("bloom_menu"), col=col, parent=cafe, fit_front_uv=True)
    make_box("BC_MenuFrame", size=(4.12, 0.10, 2.08), location=(0, d - 0.22, 2.75), bevel=0.02,
             mat=get_mat("metal_brass"), col=col, parent=cafe)
    for sx in (-3.35, 3.35):
        for sy_z in (1.95, 2.95):
            make_box(f"BC_Shelf_{sx}_{sy_z}", size=(2.25, 0.42, 0.08), location=(sx, d - 0.42, sy_z),
                     mat=walnut, col=col, parent=cafe)
            for j in range(5):
                jx = sx - 0.8 + j * 0.4
                make_cylinder(f"BC_Jar_{sx}_{sy_z}_{j}", radius=0.11, height=0.28, origin_bottom=True,
                              location=(jx, d - 0.42, sy_z + 0.04),
                              mat=get_mat(["stucco_cream", "stucco_apricot", "wood_painted_teal"][j % 3]),
                              col=col, parent=cafe)
        # Hanging pendant lights over counter & seating
        make_pendant_light(f"BC_Pend_C_{sx}", location=(sx, 5.2, 4.25), drop=1.05, col=col, parent=cafe)

    # Hero Private Two-Person Window Table (chair backrests oriented OUTWARD facing table center!)
    make_bistro_table("BC_WindowTable", location=(-2.7, 2.0, 0.14), round_top=True, col=col, parent=cafe, add_cups=True)
    make_cafe_chair("BC_WindowChair_0", location=(-3.65, 2.0, 0.14), rotation=(0, 0, math.pi * 0.5),
                    cushion_key="fabric_velvet_teal", col=col, parent=cafe)
    make_cafe_chair("BC_WindowChair_1", location=(-1.75, 2.0, 0.14), rotation=(0, 0, -math.pi * 0.5),
                    cushion_key="fabric_coral", col=col, parent=cafe)
    make_pendant_light("BC_Pend_Win", location=(-2.7, 2.0, 4.25), drop=1.22, col=col, parent=cafe)

    # Second cozy sofa nook + coffee table + inward-facing wall artwork!
    make_sofa("BC_CozySofa", location=(-3.5, 5.4, 0.14), rotation=(0, 0, math.pi),
              fabric_key="fabric_velvet_teal", width=1.85, col=col, parent=cafe)
    make_bistro_table("BC_NookTable", location=(-3.5, 4.25, 0.14), round_top=False, col=col, parent=cafe, add_cups=True)
    make_photo_frame("BC_WallArt_L", location=(-4.95, 3.6, 2.25), rotation=(0, 0, math.pi * 0.5), size=(1.15, 0.85), seed=0, col=col, parent=cafe)
    make_photo_frame("BC_WallArt_R", location=(4.95, 3.2, 2.25), rotation=(0, 0, -math.pi * 0.5), size=(1.15, 0.85), seed=1, col=col, parent=cafe)

    # Potted indoor plants
    for pname, px, py in [("BC_PlantL", -4.4, 0.85), ("BC_PlantR", 4.4, 0.85)]:
        make_cylinder(f"{pname}_Pot", radius=0.28, radius_top=0.34, height=0.48, origin_bottom=True,
                      location=(px, py, 0.14), mat=get_mat("stucco_terracotta"), col=col, parent=cafe)
        for l in range(5):
            la = l * 2 * math.pi / 5
            make_ico(f"{pname}_Lf{l}", radius=(0.18, 0.34, 0.10),
                     location=(px + math.cos(la) * 0.24, py + math.sin(la) * 0.24, 0.78 + (l % 2) * 0.18),
                     rotation=(0.45, 0, la), subdivisions=1, mat=get_mat("foliage_oak_a"), col=col, parent=cafe)

    # Sidewalk menu board + outdoor seating pair
    make_noticeboard("BC_SideMenu", location=(1.75, -1.65, 0.0), rotation=(0, 0, -0.25), col=col, parent=cafe)
    make_bistro_table("BC_PatioTable", location=(3.6, -1.35, 0.08), round_top=True, col=col, parent=cafe)
    make_cafe_chair("BC_PatioC0", location=(2.9, -1.35, 0.08), rotation=(0, 0, -math.pi * 0.5), cushion_key="fabric_mustard", col=col, parent=cafe)
    make_cafe_chair("BC_PatioC1", location=(4.3, -1.35, 0.08), rotation=(0, 0, math.pi * 0.5), cushion_key="fabric_mustard", col=col, parent=cafe)

    # Exact DateE interior point lights for warm inviting renders
    lcol = get_collection("Cafe_Lights")
    for idx, (lx, ly, lz, pwr) in enumerate([
        (ox - 2.7, oy + 2.0, 2.75, 85.0),
        (ox + 2.8, oy + 4.8, 2.85, 110.0),
        (ox - 3.3, oy + 4.8, 2.75, 65.0),
        (ox, oy - 1.2, 2.95, 55.0),
    ]):
        ld = bpy.data.lights.new(f"BC_Light_{idx}", type="POINT")
        ld.color = (1.0, 0.78, 0.48)
        ld.energy = pwr
        ld.shadow_soft_size = 0.45
        lo = bpy.data.objects.new(f"BC_Light_{idx}", ld)
        lo.location = (lx, ly, lz)
        lcol.objects.link(lo)

    # Canonical DateE Interaction Anchors (exported into manifest + GLB extras!)
    anchor_defs = [
        ("bloom.door", "entrance", (ox, oy - 0.5, 0.0), 0.0, {"datee_venue": "bloom"}),
        ("bloom.exit", "exit", (ox, oy + 1.0, 0.14), 180.0, {"datee_venue": "bloom"}),
        ("bloom.window.0", "seat", (ox - 3.55, oy + 2.0, 0.52), -90.0, {"datee_private_table": "bloom_table_w0"}),
        ("bloom.window.1", "seat", (ox - 1.85, oy + 2.0, 0.52), 90.0, {"datee_private_table": "bloom_table_w0"}),
        ("bloom.window.0.approach", "approach", (ox - 3.9, oy + 1.15, 0.14), 0.0, {}),
        ("bloom.window.1.approach", "approach", (ox - 1.5, oy + 1.15, 0.14), 0.0, {}),
        ("bloom.window.table", "table_interact", (ox - 2.7, oy + 2.0, 0.90), 0.0, {"datee_private_table": "bloom_table_w0"}),
        ("bloom.window.0.chat", "chat_bubble", (ox - 3.55, oy + 2.0, 1.92), 0.0, {}),
        ("bloom.window.1.chat", "chat_bubble", (ox - 1.85, oy + 2.0, 1.92), 0.0, {}),
        ("bloom.cam.window_pair", "camera", (ox - 2.7, oy - 0.5, 1.85), 0.0, {}),
        ("bloom.nook.0", "seat", (ox - 3.95, oy + 5.3, 0.52), 180.0, {"datee_private_table": "bloom_table_n0"}),
        ("bloom.nook.1", "seat", (ox - 3.05, oy + 5.3, 0.52), 180.0, {"datee_private_table": "bloom_table_n0"}),
    ]
    for aid, kind, pos, yaw, extra in anchor_defs:
        make_empty(aid, location=pos, rotation=(0, 0, math.radians(yaw)), col=anc_col,
                   datee_id=aid, datee_anchor_kind=kind, **extra)

    # Collision proxies
    make_collision_box("COL_BC_WallBack", size=(w, 0.4, h), location=(ox, oy + d, 0), col=col_collision)
    make_collision_box("COL_BC_WallW", size=(0.35, d, h), location=(ox - w * 0.5, oy + d * 0.5, 0), col=col_collision)
    make_collision_box("COL_BC_WallE", size=(0.35, d, h), location=(ox + w * 0.5, oy + d * 0.5, 0), col=col_collision)
    make_collision_box("COL_BC_Counter", size=(3.5, 1.3, 1.25), location=(ox + 2.9, oy + 5.3, 0), col=col_collision)
    make_collision_box("COL_BC_WinTable", size=(1.1, 1.1, 0.9), location=(ox - 2.7, oy + 2.0, 0), col=col_collision)
    return cafe


def build_central_plaza():
    scene = reset_scene()
    build_core_library()

    plaza_col = get_collection("D01_Plaza_Ground")
    hero_col = get_collection("D01_BloomCafe_Hero")
    surr_col = get_collection("D01_Surrounding_Streets")
    veg_col = get_collection("D01_Vegetation")
    props_col = get_collection("D01_Plaza_Props")
    anc_col = get_collection("D01_Anchors")
    col_col = get_collection("D01_Collisions")

    # Single textured herringbone cobblestone plaza plane (slashing ~500 draw calls!) + decorative borders
    make_box("Plaza_Base", size=(120, 120, 0.4), location=(0, 0, -0.21), mat=make_cobble_mat("plaza_cobble"), col=plaza_col, uv_scale=0.38)
    for bx, by, sx, sy in [(0, -6.4, 34, 0.9), (0, 2.6, 34, 0.9), (-9.2, -1.9, 0.9, 10.0), (9.2, -1.9, 0.9, 10.0)]:
        make_box(f"Plaza_Border_{bx:.0f}_{by:.0f}", size=(sx, sy, 0.05), location=(bx, by, -0.01),
                 bevel=0.01, mat=get_mat("stone_cobble_border"), col=plaza_col)
    # Lush lawn verges surrounding the central pedestrian plaza
    for side in (-1, 1):
        make_box(f"Plaza_Lawn_{side}", size=(28, 120, 0.08), location=(side * 44, 0, -0.02),
                 mat=get_mat("grass_lush"), col=plaza_col)

    # Flagship Bloom Café (matching DateE's canonical coordinates!)
    build_flagship_bloom_cafe(hero_col, col_col, anc_col, origin=(2.0, 4.0, 0.0))

    # Central ornate fountain (DateE shared/scene.ts (-5.8, -1) -> Blender (-5.8, 1.0))
    make_fountain("D01_CentralFountain", location=(-5.8, 1.0, 0.0), col=props_col)
    make_collision_box("COL_Fountain", size=(4.8, 4.8, 1.2), location=(-5.8, 1.0, 0.0), col=col_col)

    # Grand DateE Welcome Arch at south plaza entrance
    make_welcome_arch("D01_WelcomeArch", location=(0.0, -13.5, 0.0), width=8.6, height=6.2, col=props_col, festive=True)
    make_empty("south.walk", location=(0.0, -5.4, 0.0), col=anc_col, datee_id="south.walk", datee_anchor_kind="spawn")

    # Information Center kiosk + street food stalls + public benches + noticeboard
    make_kiosk("D01_InfoCenter", location=(11.5, -6.5, 0.0), col=props_col)
    make_food_stall("D01_FoodStall_1", location=(-11.5, -5.2, 0.0), rotation=(0, 0, 0.45), awning_key="awning_mustard_cream", col=props_col)
    make_food_stall("D01_FoodStall_2", location=(12.2, 1.8, 0.0), rotation=(0, 0, -0.65), awning_key="awning_teal_cream", col=props_col)
    make_bench("D01_Bench_East", location=(7.6, -2.9, 0.0), rotation=(0, 0, -0.22), col=props_col)
    make_bench("D01_Bench_West", location=(-8.8, -2.5, 0.0), rotation=(0, 0, 0.45), col=props_col)
    make_bench("D01_Bench_FountainN", location=(-5.8, 5.2, 0.0), rotation=(0, 0, 0.0), col=props_col)
    make_noticeboard("D01_Noticeboard", location=(-1.8, -8.8, 0.0), rotation=(0, 0, 0.25), col=props_col)

    # Ornate wrought-iron streetlamps & festoon string lights framing Bloom Café
    for idx, (lx, ly) in enumerate([(-3.2, 3.6), (8.2, 2.2), (-3.8, -6.8), (4.6, -6.8), (-11.0, 4.5), (14.5, -1.5)]):
        make_streetlamp(f"D01_Lamp_{idx}", location=(lx, ly, 0.0), col=props_col)
    make_string_lights("D01_String_W", (-3.2, 3.6, 4.15), (-3.8, -6.8, 4.15), bulbs=11, sag=0.72, col=props_col)
    make_string_lights("D01_String_E", (8.2, 2.2, 4.15), (4.6, -6.8, 4.15), bulbs=10, sag=0.68, col=props_col)
    make_string_lights("D01_String_S", (-3.8, -6.8, 4.15), (4.6, -6.8, 4.15), bulbs=10, sag=0.55, col=props_col)

    # Lush cherry blossoms & broadleaf oaks + hedges
    for name, sp, loc, h in [
        ("D01_Sakura_SW", "sakura", (-9.4, -3.6, 0.0), 5.6),
        ("D01_Sakura_SE", "sakura", (10.5, 0.7, 0.0), 5.8),
        ("D01_Oak_NW", "oak", (-10.2, 8.8, 0.0), 6.2),
        ("D01_Sakura_NE", "sakura", (11.2, 8.2, 0.0), 5.4),
        ("D01_Oak_SW2", "oak", (-15.5, -10.0, 0.0), 6.0),
        ("D01_Sakura_SE2", "sakura", (16.5, -9.8, 0.0), 5.5),
    ]:
        make_tree(name, species=sp, location=loc, height=h, seed=hash(name) % 9999, col=veg_col, lod=0)
    make_hedge("D01_Hedge_W", length=6.0, location=(-14.5, 1.5, 0.0), rotation=(0, 0, math.pi * 0.5), col=veg_col, seed=11)
    make_hedge("D01_Hedge_E", length=5.0, location=(15.5, 4.5, 0.0), rotation=(0, 0, math.pi * 0.5), col=veg_col, seed=12)

    # Diverse surrounding European / Japanese / Indian-coastal / Modern storefronts & cafés!
    street_buildings = [
        ("D01_Bakery_Euro", "european_rose", 10.5, 8.5, 3, (-14.5, 16.0, 0.0), -0.22),
        ("D01_Bookstore_Cafe", "cafe_bookstore", 11.0, 8.0, 2, (16.5, 15.0, 0.0), 0.18),
        ("D01_Japanese_Cafe", "cafe_japanese", 10.0, 8.5, 2, (-22.0, 4.0, 0.0), -math.pi * 0.5 + 0.12),
        ("D01_IndianGarden_Cafe", "cafe_indian", 11.5, 8.5, 2, (23.5, 3.5, 0.0), math.pi * 0.5 - 0.08),
        ("D01_Modern_Mall", "modern", 16.0, 10.0, 3, (-29.0, -14.0, 0.0), -math.pi * 0.44),
        ("D01_FlowerShop", "european", 9.0, 7.5, 2, (22.0, -14.0, 0.0), math.pi * 0.40),
        ("D01_Rooftop_Sunset", "cafe_rooftop", 11.5, 8.0, 3, (-16.0, 28.0, 0.0), -0.10),
        ("D01_Boutique_North", "indian_coastal", 12.0, 8.5, 3, (4.0, 28.5, 0.0), 0.05),
    ]
    for i, (bname, st, bw, bd, fl, loc, rz) in enumerate(street_buildings):
        make_building(bname, style=st, width=bw, depth=bd, floors=fl, location=loc,
                      rotation=(0, 0, rz), seed=300 + i, col=surr_col, add_collision=True,
                      col_collection=col_col, is_cafe=("Cafe" in bname))

    # Save complete District 01 blend file
    d01_path = os.path.join(REPO, "assets", "blender", "districts", "d01_central.blend")
    save_blend(d01_path)

    # Render required visual QA suite (clear unobstructed camera sightlines!)
    prev_dir = os.path.join(REPO, "assets", "previews")
    render_preview(os.path.join(prev_dir, "d01_aerial_golden.png"), (-18, -28, 25), (0, 2, 2), lens=24, res=(960, 540), mood="golden_hour", samples=14)
    render_preview(os.path.join(prev_dir, "d01_street_day.png"), (-2.2, -10.8, 2.0), (1.2, 4.0, 2.6), lens=26, res=(960, 540), mood="day", samples=14)
    render_preview(os.path.join(prev_dir, "d01_eyelevel_sunset.png"), (0.5, -7.2, 1.75), (2.0, 4.0, 2.5), lens=26, res=(960, 540), mood="sunset", samples=14)
    render_preview(os.path.join(prev_dir, "d01_street_night.png"), (-1.5, -10.4, 2.6), (1.8, 4.0, 2.5), lens=25, res=(960, 540), mood="night", samples=14)
    render_preview(os.path.join(prev_dir, "d01_interior_cafe.png"), (1.2, 4.9, 1.75), (1.8, 8.8, 1.45), lens=22, res=(960, 540), mood="golden_hour", samples=16)
    render_preview(os.path.join(prev_dir, "d01_interior_window_pair.png"), (2.8, 6.2, 1.65), (-0.7, 6.0, 1.15), lens=24, res=(960, 540), mood="sunset", samples=16)

    # Export District 01 & Flagship Café GLBs
    d01_glb = os.path.join(REPO, "web", "public", "models", "districts", "d01_central.glb")
    cafe_glb = os.path.join(REPO, "web", "public", "models", "interiors", "bloom_cafe_flagship.glb")
    col_glb = os.path.join(REPO, "web", "public", "models", "districts", "d01_central_collisions.glb")
    d01_info = export_glb(d01_glb, collections=[plaza_col, hero_col, surr_col, veg_col, props_col, anc_col])
    cafe_info = export_glb(cafe_glb, collections=[hero_col, anc_col])
    col_info = export_glb(col_glb, collections=[col_col])

    # Export standalone Bloom Café .blend
    save_blend(os.path.join(REPO, "assets", "blender", "interiors", "bloom_cafe_flagship.blend"))

    # Write district & interaction manifests
    anchors = extract_anchors()
    manifest = {
        "schemaVersion": "1.0",
        "districtId": "d01_central",
        "districtName": "Central District (Sunbeam Plaza)",
        "worldBoundsGltf": {"minX": -40, "maxX": 40, "minZ": -40, "maxZ": 40},
        "chunkIds": ["chunk_07_07", "chunk_08_07", "chunk_07_08", "chunk_08_08"],
        "assets": {
            "districtGlb": "/models/districts/d01_central.glb",
            "flagshipCafeGlb": "/models/interiors/bloom_cafe_flagship.glb",
            "collisionsGlb": "/models/districts/d01_central_collisions.glb",
        },
        "sizesBytes": {"district": d01_info["bytes"], "flagshipCafe": cafe_info["bytes"], "collisions": col_info["bytes"]},
        "triangles": count_tris(),
        "anchors": anchors,
        "accessClassification": "public_with_private_tables",
        "assetVersion": "1.0.0",
        "license": "Original procedural DateE asset (local workspace)",
    }
    write_json(os.path.join(REPO, "web", "public", "world", "manifests", "d01_central_manifest.json"), manifest)
    write_json(os.path.join(REPO, "web", "public", "world", "interactions", "bloom_cafe_anchors.json"), {"venue": "bloom", "anchors": anchors})
    print(f"PHASE 2 COMPLETE | tris={manifest['triangles']} | d01={d01_info['bytes']}B | cafe={cafe_info['bytes']}B | anchors={len(anchors)}")


if __name__ == "__main__":
    build_central_plaza()
