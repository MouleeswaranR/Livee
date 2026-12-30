"""DateE modular residential 4-room apartment and all 16 profession interior generators."""

from __future__ import annotations
import math
import bpy
from datee_materials import get_mat, make_artwork_mat
from datee_utils import make_box, make_cylinder, make_ico, make_parent_empty, make_empty
from datee_props_gen import make_sofa, make_bistro_table, make_cafe_chair, make_photo_frame, make_pendant_light


PROFESSIONS = [
    "software_engineer", "doctor", "architect", "chef", "astronomer", "scientist",
    "photographer", "artist", "fashion_designer", "musician", "writer", "entrepreneur",
    "farmer", "pilot", "detective", "filmmaker",
]


def _room_shell(name: str, w: float = 5.4, d: float = 4.8, h: float = 3.0,
                wall_key: str = "stucco_cream", floor_key: str = "wood_floor_warm",
                location=(0, 0, 0), col=None, parent=None, open_front: bool = True):
    root = make_parent_empty(name, location=location, col=col, parent=parent, datee_asset_type="room_module")
    make_box(f"{name}_Floor", size=(w, d, 0.14), location=(0, 0, -0.07), mat=get_mat(floor_key), col=col, parent=root)
    make_box(f"{name}_WallBack", size=(w, 0.18, h), location=(0, d * 0.5, h * 0.5), mat=get_mat(wall_key), col=col, parent=root)
    for s in (-1, 1):
        make_box(f"{name}_WallSide{s}", size=(0.18, d, h), location=(s * w * 0.5, 0, h * 0.5), mat=get_mat(wall_key), col=col, parent=root)
    if not open_front:
        make_box(f"{name}_WallFront", size=(w, 0.18, h), location=(0, -d * 0.5, h * 0.5), mat=get_mat(wall_key), col=col, parent=root)
    # Recessed window on back wall
    make_box(f"{name}_WinFrame", size=(1.9, 0.12, 1.35), location=(0, d * 0.5 - 0.08, 1.72), mat=get_mat("stucco_ivory"), col=col, parent=root)
    make_box(f"{name}_WinGlass", size=(1.7, 0.06, 1.15), location=(0, d * 0.5 - 0.10, 1.72), mat=get_mat("glass_warm_glow"), col=col, parent=root)
    make_box(f"{name}_Rug", size=(2.6, 1.9, 0.03), location=(0, -0.2, 0.02), mat=get_mat("fabric_sage"), col=col, parent=root)
    make_empty(f"{name}_INTERACT", location=(0, -0.4, 0.0), col=col, parent=root,
               datee_id=f"{name}.interact", datee_anchor_kind="activity")
    return root


def make_profession_module(name: str, profession: str, location=(0, 0, 0), col=None, parent=None):
    """Build an interchangeable 5.4m x 4.8m interior module tailored to a specific profession."""
    wall_map = {
        "software_engineer": "stucco_sky", "doctor": "stucco_ivory", "architect": "stucco_cream",
        "chef": "stucco_peach", "astronomer": "stucco_charcoal", "scientist": "stucco_white_modern",
        "photographer": "stucco_charcoal", "artist": "stucco_apricot", "fashion_designer": "stucco_rose",
        "musician": "stucco_lavender", "writer": "stucco_sage", "entrepreneur": "stucco_ivory",
        "farmer": "stucco_cream", "pilot": "stucco_sky", "detective": "brick_warm", "filmmaker": "stucco_charcoal",
    }
    root = _room_shell(name, wall_key=wall_map.get(profession, "stucco_cream"),
                       location=location, col=col, parent=parent)
    root["datee_profession"] = profession
    wood = get_mat("wood_oak")
    dark = get_mat("metal_iron_dark")

    if profession == "software_engineer":
        make_box(f"{name}_Desk", size=(2.2, 0.82, 0.08), location=(0, 1.55, 0.76), mat=wood, col=col, parent=root)
        for dx in (-0.52, 0.0, 0.52):
            make_box(f"{name}_Mon{dx:.2f}", size=(0.50, 0.04, 0.34), location=(dx, 1.72, 1.12), mat=get_mat("emissive_screen"), col=col, parent=root)
        make_box(f"{name}_Server", size=(0.75, 0.85, 2.05), location=(-2.05, 1.65, 1.02), mat=dark, col=col, parent=root)
        for i in range(6):
            make_box(f"{name}_Led{i}", size=(0.55, 0.04, 0.05), location=(-2.05, 1.21, 0.45 + i * 0.25),
                     mat=get_mat("emissive_neon_cyan" if i % 2 == 0 else "emissive_mushroom"), col=col, parent=root)
        make_box(f"{name}_RobotBench", size=(1.3, 0.7, 0.78), location=(1.8, 0.3, 0.39), mat=get_mat("metal_steel"), col=col, parent=root)
        make_cafe_chair(f"{name}_Chair", location=(0, 0.85, 0), rotation=(0, 0, math.pi), col=col, parent=root)

    elif profession == "doctor":
        make_box(f"{name}_ExamBed", size=(1.95, 0.76, 0.74), location=(-1.25, 0.9, 0.37), bevel=0.04, mat=get_mat("stucco_white_modern"), col=col, parent=root)
        make_box(f"{name}_MedShelf", size=(1.5, 0.42, 1.85), location=(1.65, 1.95, 0.92), mat=wood, col=col, parent=root)
        make_cylinder(f"{name}_AnatStand", radius=0.22, height=1.65, origin_bottom=True, location=(-2.0, -0.4, 0.0), mat=get_mat("fabric_coral"), col=col, parent=root)
        make_box(f"{name}_Desk", size=(1.3, 0.72, 0.75), location=(0.5, 1.5, 0.375), mat=wood, col=col, parent=root)

    elif profession == "architect":
        make_box(f"{name}_DraftTbl", size=(1.9, 0.95, 0.92), location=(-0.5, 1.35, 0.46), rotation=(0.16, 0, 0), mat=get_mat("wood_hinoki"), col=col, parent=root)
        make_box(f"{name}_ModelPed", size=(1.2, 1.2, 0.75), location=(1.45, -0.2, 0.375), mat=get_mat("stucco_white_modern"), col=col, parent=root)
        make_box(f"{name}_Maq1", size=(0.35, 0.35, 0.65), location=(1.25, -0.2, 1.07), mat=get_mat("stucco_cream"), col=col, parent=root)
        make_box(f"{name}_Maq2", size=(0.42, 0.28, 0.42), location=(1.65, -0.05, 0.96), mat=get_mat("stucco_apricot"), col=col, parent=root)

    elif profession == "chef":
        make_box(f"{name}_Island", size=(2.1, 0.92, 0.92), location=(0, 0.2, 0.46), mat=get_mat("marble_cream"), col=col, parent=root)
        make_box(f"{name}_Range", size=(1.45, 0.78, 0.92), location=(-1.4, 1.9, 0.46), mat=get_mat("metal_steel"), col=col, parent=root)
        make_box(f"{name}_Hood", size=(1.55, 0.85, 0.45), location=(-1.4, 1.9, 2.25), mat=get_mat("metal_copper"), col=col, parent=root)
        make_box(f"{name}_SpiceShelf", size=(1.8, 0.36, 1.95), location=(1.4, 2.0, 0.975), mat=wood, col=col, parent=root)

    elif profession == "astronomer":
        make_cylinder(f"{name}_Pier", radius=0.22, height=1.25, origin_bottom=True, location=(0.2, 1.1, 0.0), mat=get_mat("metal_brass"), col=col, parent=root)
        make_cylinder(f"{name}_Scope", radius=0.14, radius_top=0.18, height=1.65, location=(0.2, 1.1, 1.55), rotation=(0.95, 0, 0.2), mat=get_mat("futuristic_pearl"), col=col, parent=root)
        make_ico(f"{name}_Planet1", radius=0.24, location=(-1.7, 1.4, 1.6), mat=get_mat("stucco_mustard"), col=col, parent=root)
        make_photo_frame(f"{name}_StarMap", location=(1.8, 2.28, 1.7), size=(1.35, 0.95), seed=0, col=col, parent=root)

    elif profession == "scientist":
        make_box(f"{name}_LabBench", size=(2.6, 0.85, 0.88), location=(0, 1.5, 0.44), mat=get_mat("stucco_white_modern"), col=col, parent=root)
        for i, mat_k in enumerate(["emissive_neon_cyan", "emissive_mushroom", "emissive_neon_pink"]):
            make_cylinder(f"{name}_Flask{i}", radius=0.09, radius_top=0.035, height=0.28,
                          location=(-0.7 + i * 0.45, 1.5, 1.02), mat=get_mat(mat_k), col=col, parent=root)
        make_cylinder(f"{name}_Micro", radius=0.11, height=0.38, location=(0.8, 1.5, 1.07), mat=dark, col=col, parent=root)

    elif profession == "photographer":
        make_box(f"{name}_Backdrop", size=(2.8, 0.08, 2.5), location=(0, 2.15, 1.25), mat=get_mat("stucco_white_modern"), col=col, parent=root)
        make_cylinder(f"{name}_Tripod", radius=0.04, height=1.45, origin_bottom=True, location=(0, -0.4, 0.0), mat=dark, col=col, parent=root)
        make_box(f"{name}_Camera", size=(0.28, 0.34, 0.20), location=(0, -0.4, 1.50), mat=dark, col=col, parent=root)
        make_cylinder(f"{name}_Light", radius=0.36, height=0.18, location=(-1.55, 0.4, 1.85), rotation=(0.4, 0, -0.7), mat=get_mat("emissive_string_bulb"), col=col, parent=root)
        make_photo_frame(f"{name}_Gal1", location=(2.58, 0.4, 1.65), rotation=(0, 0, math.pi * 0.5), seed=1, col=col, parent=root)

    elif profession == "artist":
        make_box(f"{name}_Easel", size=(0.75, 0.14, 1.65), location=(-0.6, 1.0, 0.92), rotation=(-0.15, 0, 0.2), mat=wood, col=col, parent=root)
        make_photo_frame(f"{name}_Canvas", location=(-0.6, 0.92, 1.25), rotation=(-0.15, 0, 0.2), size=(0.95, 0.72), seed=2, col=col, parent=root)
        make_cylinder(f"{name}_SculpPed", radius=0.32, height=0.95, origin_bottom=True, location=(1.4, 0.8, 0.0), mat=get_mat("stone_limestone"), col=col, parent=root)
        make_ico(f"{name}_Sculp", radius=(0.24, 0.22, 0.38), location=(1.4, 0.8, 1.32), subdivisions=2, mat=get_mat("stucco_cream"), col=col, parent=root)

    elif profession == "fashion_designer":
        make_cylinder(f"{name}_RackTop", radius=0.03, height=1.8, location=(-1.3, 1.5, 1.75), rotation=(0, math.pi * 0.5, 0), mat=get_mat("metal_brass"), col=col, parent=root)
        for i, ck in enumerate(["fabric_coral", "fabric_velvet_teal", "fabric_mustard", "fabric_lavender"]):
            make_box(f"{name}_Cloth{i}", size=(0.14, 0.45, 0.92), location=(-1.85 + i * 0.36, 1.5, 1.25), mat=get_mat(ck), col=col, parent=root)
        make_cylinder(f"{name}_Manneq", radius=0.22, radius_top=0.14, height=1.15, origin_bottom=True, location=(1.1, 0.6, 0.55), mat=get_mat("fabric_cream"), col=col, parent=root)
        make_box(f"{name}_SewDesk", size=(1.35, 0.72, 0.75), location=(1.2, 1.65, 0.375), mat=wood, col=col, parent=root)

    elif profession == "musician":
        make_box(f"{name}_Piano", size=(1.55, 0.68, 1.24), location=(-1.2, 1.85, 0.62), bevel=0.03, mat=get_mat("stucco_charcoal"), col=col, parent=root)
        make_box(f"{name}_Keys", size=(1.35, 0.24, 0.08), location=(-1.2, 1.46, 0.76), mat=get_mat("porcelain_white"), col=col, parent=root)
        make_cylinder(f"{name}_Drum", radius=0.38, height=0.42, location=(1.3, 1.2, 0.42), rotation=(math.pi * 0.5, 0, 0), mat=get_mat("car_coral"), col=col, parent=root)
        make_box(f"{name}_Amp", size=(0.56, 0.38, 0.62), location=(1.9, -0.4, 0.31), mat=dark, col=col, parent=root)

    elif profession == "writer":
        make_box(f"{name}_Shelf", size=(2.6, 0.42, 2.25), location=(-1.1, 2.05, 1.125), mat=get_mat("wood_walnut"), col=col, parent=root)
        make_box(f"{name}_Desk", size=(1.45, 0.75, 0.76), location=(1.2, 1.2, 0.38), mat=wood, col=col, parent=root)
        make_sofa(f"{name}_Nook", location=(-1.25, -0.4, 0), rotation=(0, 0, math.pi * 0.5), width=1.45, fabric_key="fabric_sage", col=col, parent=root)

    elif profession == "entrepreneur":
        make_box(f"{name}_MeetTbl", size=(2.4, 1.15, 0.76), location=(0, 0.4, 0.38), bevel=0.03, mat=get_mat("wood_walnut"), col=col, parent=root)
        make_box(f"{name}_Board", size=(2.2, 0.06, 1.25), location=(0, 2.28, 1.65), mat=get_mat("stucco_white_modern"), col=col, parent=root)
        for sx in (-0.8, 0.8):
            make_cafe_chair(f"{name}_Ch{sx:.1f}", location=(sx, -0.45, 0), col=col, parent=root)

    elif profession == "farmer":
        for i in range(2):
            make_box(f"{name}_Bed{i}", size=(2.1, 0.78, 0.42), location=(-1.0 + i * 2.0, 0.9, 0.21), mat=get_mat("soil_garden"), col=col, parent=root)
            for j in range(4):
                make_ico(f"{name}_Crop{i}_{j}", radius=0.16, location=(-1.6 + i * 2.0 + j * 0.4, 0.9, 0.52), subdivisions=1,
                         mat=get_mat("foliage_oak_b" if j % 2 else "flower_sunflower"), col=col, parent=root)

    elif profession == "pilot":
        make_box(f"{name}_SimPod", size=(1.55, 1.65, 1.25), location=(0, 1.15, 0.625), bevel=0.12, mat=dark, col=col, parent=root)
        make_box(f"{name}_SimScr", size=(1.40, 0.05, 0.72), location=(0, 0.72, 1.32), mat=get_mat("emissive_screen"), col=col, parent=root)
        make_box(f"{name}_ModelPlane", size=(0.95, 0.85, 0.14), location=(1.8, -0.2, 1.18), mat=get_mat("car_coral"), col=col, parent=root)

    elif profession == "detective":
        make_box(f"{name}_EvBoard", size=(2.3, 0.08, 1.35), location=(-0.5, 2.26, 1.65), mat=get_mat("wood_oak"), col=col, parent=root)
        for i, c in enumerate(["stucco_cream", "fabric_coral", "fabric_mustard"]):
            make_box(f"{name}_Pin{i}", size=(0.32, 0.02, 0.36), location=(-1.1 + i * 0.58, 2.20, 1.65), mat=get_mat(c), col=col, parent=root)
        make_box(f"{name}_FileCab", size=(0.68, 0.58, 1.42), location=(1.95, 1.75, 0.71), mat=get_mat("metal_steel"), col=col, parent=root)
        make_box(f"{name}_Desk", size=(1.5, 0.78, 0.76), location=(0.2, 0.2, 0.38), mat=get_mat("wood_walnut"), col=col, parent=root)

    elif profession == "filmmaker":
        make_box(f"{name}_EditDesk", size=(2.2, 0.82, 0.76), location=(0, 1.55, 0.38), mat=dark, col=col, parent=root)
        make_box(f"{name}_Screen", size=(2.1, 0.05, 1.12), location=(0, 2.26, 1.65), mat=get_mat("emissive_screen"), col=col, parent=root)
        make_cylinder(f"{name}_CamStand", radius=0.04, height=1.35, origin_bottom=True, location=(-1.65, 0.1, 0.0), mat=dark, col=col, parent=root)
        make_box(f"{name}_CineCam", size=(0.36, 0.58, 0.32), location=(-1.65, 0.1, 1.48), mat=get_mat("stucco_charcoal"), col=col, parent=root)

    make_pendant_light(f"{name}_Lamp", location=(0, 0.3, 2.95), drop=0.62, col=col, parent=root)
    return root


from datee_home import make_starter_apartment
