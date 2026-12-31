"""Phase 3 — Build & export DateE modular asset libraries (8 cafés, 12 housing archetypes,
16 profession interiors, 4-room apartment, furniture, memory assets, LOD vegetation,
13 rigged vehicles, and 3 rigged pets).
"""

from __future__ import annotations
import os
import sys
import math
import bpy

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GEN_DIR = os.path.join(REPO, "assets", "blender", "generators")
if GEN_DIR not in sys.path:
    sys.path.insert(0, GEN_DIR)

from datee_materials import build_core_library
from datee_utils import (
    reset_scene, get_collection, export_glb, save_blend, write_json, count_tris, render_preview
)
from datee_arch_gen import make_building
from datee_nature_gen import make_tree, make_rock_cluster, make_flower_bed
from datee_props_gen import (
    make_fountain, make_streetlamp, make_bench, make_cafe_chair, make_bistro_table,
    make_espresso_machine, make_pastry_case, make_sofa, make_welcome_arch,
    make_relationship_tree, make_mailbox, make_noticeboard, make_wedding_arch,
    make_time_capsule, make_photo_frame
)
from datee_vehicles_gen import make_vehicle
from datee_interiors_gen import PROFESSIONS, make_profession_module, make_starter_apartment
from datee_pets_gen import make_pet


def build_cafe_and_housing_library(catalog: dict):
    reset_scene()
    build_core_library()
    cafe_col = get_collection("Cafe_Variants")
    cafes = [
        ("cafe_modern", 10, 8, 2), ("cafe_japanese", 10, 8, 2),
        ("cafe_european", 11, 8, 2), ("cafe_indian", 11, 8, 2),
        ("cafe_bookstore", 10, 8, 2), ("cafe_waterfront", 10, 7.5, 2),
        ("cafe_rooftop", 11, 8, 3), ("cafe_forest", 9.5, 7.5, 2),
    ]
    for i, (st, w, d, fl) in enumerate(cafes):
        obj = make_building(f"Cafe_{st}", style=st, width=w, depth=d, floors=fl,
                            location=((i % 4) * 16 - 24, (i // 4) * 16 - 8, 0),
                            seed=100 + i, col=cafe_col, is_cafe=True, add_collision=True)
        # Export individually at origin by temporarily zeroing position
        orig = obj.location.copy()
        obj.location = (0, 0, 0)
        bpy.context.view_layer.update()
        out = os.path.join(REPO, "web", "public", "models", "buildings", f"{st}.glb")
        objs = [obj] + list(obj.children_recursive)
        info = export_glb(out, objects=[o for o in objs if not o.name.startswith("COL_")], merge_by_material=True)
        catalog["buildings"].append({"id": st, "kind": "cafe_variant", "glb": f"/models/buildings/{st}.glb",
                                     "bytes": info["bytes"], "tris": count_tris(objs)})
        obj.location = orig

    save_blend(os.path.join(REPO, "assets", "blender", "buildings", "cafe_variants_8.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "lib_cafes_8.png"),
                   (-26, -34, 20), (0, 2, 4), lens=26, res=(960, 540), mood="golden_hour", samples=12)

    # 12 Residential housing archetypes (including 200-unit canonical apartment tower!)
    reset_scene()
    build_core_library()
    house_col = get_collection("Housing_Archetypes")
    housing = [
        ("apt_sunset_terrace_200", "european", 22, 14, 10),
        ("apt_meadow_court_200", "modern", 22, 14, 10),
        ("house_starter", "european_rose", 8.5, 7.0, 2),
        ("house_townhouse_euro", "european", 7.0, 9.5, 3),
        ("house_japanese_machiya", "japanese", 8.5, 9.0, 2),
        ("house_indian_coastal", "indian_coastal", 10.0, 8.5, 2),
        ("house_cottage", "cottage", 8.0, 6.8, 1),
        ("house_luxury_villa", "villa", 14.0, 11.0, 2),
        ("house_mountain_cabin", "mountain_cabin", 9.0, 7.5, 2),
        ("house_waterfront", "waterfront", 10.0, 8.0, 2),
        ("house_futuristic_smart", "futuristic", 11.0, 9.0, 2),
        ("house_artist_loft", "artist_loft", 11.0, 9.5, 3),
        ("house_rooftop_penthouse", "penthouse", 13.0, 10.0, 2),
    ]
    for i, (hid, st, w, d, fl) in enumerate(housing):
        gx, gy = (i % 5) * 26 - 52, (i // 5) * 24 - 24
        obj = make_building(hid, style=st, width=w, depth=d, floors=fl,
                            location=(gx, gy, 0), seed=200 + i, col=house_col, add_collision=True)
        orig = obj.location.copy()
        obj.location = (0, 0, 0)
        bpy.context.view_layer.update()
        out = os.path.join(REPO, "web", "public", "models", "buildings", f"{hid}.glb")
        objs = [obj] + list(obj.children_recursive)
        info = export_glb(out, objects=[o for o in objs if not o.name.startswith("COL_")], merge_by_material=True)
        catalog["buildings"].append({"id": hid, "kind": "residential", "style": st, "floors": fl,
                                     "capacityUnits": 200 if "200" in hid else 1,
                                     "glb": f"/models/buildings/{hid}.glb",
                                     "bytes": info["bytes"], "tris": count_tris(objs)})
        obj.location = orig

    save_blend(os.path.join(REPO, "assets", "blender", "buildings", "residential_archetypes.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "lib_housing_12.png"),
                   (-56, -78, 42), (0, 6, 8), lens=24, res=(960, 540), mood="day", samples=12)


def build_vegetation_and_props_library(catalog: dict):
    reset_scene()
    build_core_library()
    vcol = get_collection("Vegetation_Library")
    species = ["sakura", "oak", "pine", "cypress", "palm", "bamboo", "autumn", "magic"]
    for i, sp in enumerate(species):
        for lod in (0, 1):
            t = make_tree(f"Tree_{sp}_LOD{lod}", species=sp, location=(i * 7.5 - 26, lod * 8.0, 0),
                          height=5.6, seed=700 + i, col=vcol, lod=lod)
            orig = t.location.copy()
            t.location = (0, 0, 0)
            bpy.context.view_layer.update()
            out = os.path.join(REPO, "web", "public", "models", "vegetation", f"tree_{sp}_lod{lod}.glb")
            objs = [t] + list(t.children_recursive)
            info = export_glb(out, objects=objs)
            catalog["vegetation"].append({"id": f"tree_{sp}_lod{lod}", "species": sp, "lod": lod,
                                          "glb": f"/models/vegetation/tree_{sp}_lod{lod}.glb",
                                          "bytes": info["bytes"], "tris": count_tris(objs)})
            t.location = orig

    make_rock_cluster("Rock_Coastal", location=(-10, -8, 0), scale=1.4, seed=1, col=vcol)
    make_rock_cluster("Rock_Mossy", location=(-4, -8, 0), scale=1.3, seed=2, mossy=True, col=vcol)
    make_flower_bed("Planter_Hero", location=(4, -8, 0), size=(3.2, 0.85, 0.48), seed=5, col=vcol)
    save_blend(os.path.join(REPO, "assets", "blender", "vegetation", "vegetation_library.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "lib_vegetation.png"),
                   (-14, -28, 12), (2, 2, 3), lens=26, res=(960, 540), mood="golden_hour", samples=12)

    # Furniture + Memory Props library
    reset_scene()
    build_core_library()
    fcol = get_collection("Furniture_And_Memory_Props")
    items = [
        ("fountain_central", lambda: make_fountain("Prop_Fountain", (0, 0, 0), col=fcol)),
        ("streetlamp_ornate", lambda: make_streetlamp("Prop_Lamp", (0, 0, 0), col=fcol)),
        ("bench_park", lambda: make_bench("Prop_Bench", (0, 0, 0), col=fcol)),
        ("cafe_chair_velvet", lambda: make_cafe_chair("Prop_Chair", (0, 0, 0), col=fcol)),
        ("bistro_table_cups", lambda: make_bistro_table("Prop_Table", (0, 0, 0), col=fcol)),
        ("espresso_machine", lambda: make_espresso_machine("Prop_Espresso", (0, 0, 0), col=fcol)),
        ("pastry_case", lambda: make_pastry_case("Prop_Pastry", (0, 0, 0), col=fcol)),
        ("sofa_velvet_teal", lambda: make_sofa("Prop_Sofa", (0, 0, 0), fabric_key="fabric_velvet_teal", col=fcol)),
        ("welcome_arch", lambda: make_welcome_arch("Prop_WelcomeArch", (0, 0, 0), col=fcol, festive=True)),
        ("wedding_arch", lambda: make_wedding_arch("Prop_WeddingArch", (0, 0, 0), col=fcol)),
        ("mailbox_coral", lambda: make_mailbox("Prop_Mailbox", (0, 0, 0), col=fcol)),
        ("noticeboard", lambda: make_noticeboard("Prop_Noticeboard", (0, 0, 0), col=fcol)),
        ("time_capsule", lambda: make_time_capsule("Prop_TimeCapsule", (0, 0, 0), col=fcol)),
        ("photo_frame_dyn", lambda: make_photo_frame("Prop_PhotoFrame", (0, 0, 0), col=fcol)),
    ]
    for stg in range(4):
        items.append((f"relationship_tree_stage{stg}", lambda s=stg: make_relationship_tree(f"Prop_RelTree_{s}", stage=s, col=fcol)))
    for i, (pid, builder) in enumerate(items):
        obj = builder()
        out = os.path.join(REPO, "web", "public", "models", "furniture", f"{pid}.glb")
        objs = [obj] + list(obj.children_recursive)
        info = export_glb(out, objects=objs)
        catalog["furniture"].append({"id": pid, "glb": f"/models/furniture/{pid}.glb",
                                     "bytes": info["bytes"], "tris": count_tris(objs)})
        obj.location = ((i % 6) * 5.2 - 12, (i // 6) * 6.5 - 6, 0)
    save_blend(os.path.join(REPO, "assets", "blender", "furniture", "furniture_and_memory_library.blend"))


def build_vehicles_and_pets_library(catalog: dict):
    reset_scene()
    build_core_library()
    vcol = get_collection("Transportation_Fleet")
    kinds = [
        "bicycle", "motorcycle", "car", "taxi", "bus", "metro_train",
        "passenger_train", "sailboat", "yacht", "helicopter", "aircraft",
        "cable_car", "hot_air_balloon",
    ]
    for i, vk in enumerate(kinds):
        obj = make_vehicle(f"Veh_{vk}", kind=vk, location=(0, 0, 0), col=vcol, add_collision=True)
        out = os.path.join(REPO, "web", "public", "models", "vehicles", f"vehicle_{vk}.glb")
        objs = [obj] + list(obj.children_recursive)
        info = export_glb(out, objects=[o for o in objs if not o.name.startswith("COL_")], merge_by_material=True)
        catalog["vehicles"].append({"id": vk, "glb": f"/models/vehicles/vehicle_{vk}.glb",
                                    "bytes": info["bytes"], "tris": count_tris(objs)})
        obj.location = ((i % 5) * 12.0 - 24, (i // 5) * 15.0 - 12, 0)
    save_blend(os.path.join(REPO, "assets", "blender", "transportation", "transportation_fleet.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "lib_vehicles.png"),
                   (-28, -36, 16), (0, 2, 2), lens=26, res=(960, 540), mood="day", samples=12)

    # Stylized pets with armatures
    reset_scene()
    build_core_library()
    pcol = get_collection("Pets_Library")
    for i, sp in enumerate(["dog", "cat", "rabbit"]):
        p = make_pet(f"Pet_{sp}", species=sp, location=(0, 0, 0), col=pcol)
        out = os.path.join(REPO, "web", "public", "models", "shared", f"pet_{sp}.glb")
        objs = [p] + list(p.children_recursive)
        info = export_glb(out, objects=objs)
        catalog["pets"].append({"id": sp, "glb": f"/models/shared/pet_{sp}.glb",
                                "bytes": info["bytes"], "tris": count_tris(objs)})
        p.location = ((i - 1) * 1.4, 0, 0)
    save_blend(os.path.join(REPO, "assets", "blender", "pets", "pets_library.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "lib_pets.png"),
                   (0.6, -2.8, 1.0), (0, 0, 0.35), lens=35, res=(960, 540), mood="golden_hour", samples=16)


def build_interiors_library(catalog: dict):
    reset_scene()
    build_core_library()
    icol = get_collection("Profession_Interiors")
    for i, prof in enumerate(PROFESSIONS):
        mod = make_profession_module(f"Prof_{prof}", prof, location=(0, 0, 0), col=icol)
        out = os.path.join(REPO, "web", "public", "models", "interiors", f"prof_{prof}.glb")
        objs = [mod] + list(mod.children_recursive)
        info = export_glb(out, objects=objs)
        catalog["interiors"].append({"id": f"prof_{prof}", "profession": prof,
                                     "glb": f"/models/interiors/prof_{prof}.glb",
                                     "bytes": info["bytes"], "tris": count_tris(objs)})
        mod.location = ((i % 4) * 7.2 - 11, (i // 4) * 6.8 - 10, 0)
    save_blend(os.path.join(REPO, "assets", "blender", "interiors", "profession_modules_16.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "lib_professions_16.png"),
                   (-12, -26, 16), (0, 0, 1.2), lens=26, res=(960, 540), mood="golden_hour", samples=12)

    # Canonical 4-room Starter Apartment
    reset_scene()
    build_core_library()
    acol = get_collection("Starter_Apartment_4Room")
    apt = make_starter_apartment("StarterApartment_001", (0, 0, 0), col=acol)
    out = os.path.join(REPO, "web", "public", "models", "interiors", "starter_apartment_4room.glb")
    objs = [apt] + list(apt.children_recursive)
    info = export_glb(out, objects=objs, merge_by_material=True)
    catalog["interiors"].append({"id": "starter_apartment_4room", "rooms": ["hall", "bedroom", "kitchen", "restroom"],
                                 "glb": "/models/interiors/starter_apartment_4room.glb",
                                 "bytes": info["bytes"], "tris": count_tris(objs)})
    save_blend(os.path.join(REPO, "assets", "blender", "interiors", "starter_apartment_4room.blend"))
    render_preview(os.path.join(REPO, "assets", "previews", "lib_apartment_4room.png"),
                   (0, -14, 15), (0, -1, 0.8), lens=26, res=(960, 540), mood="golden_hour", samples=16)


def main():
    catalog = {"schemaVersion": "1.0", "buildings": [], "vegetation": [], "furniture": [], "vehicles": [], "pets": [], "interiors": []}
    build_cafe_and_housing_library(catalog)
    build_vegetation_and_props_library(catalog)
    build_vehicles_and_pets_library(catalog)
    build_interiors_library(catalog)
    write_json(os.path.join(REPO, "web", "public", "world", "manifests", "asset_library_catalog.json"), catalog)
    print(
        f"PHASE 3 COMPLETE | buildings={len(catalog['buildings'])} | veg={len(catalog['vegetation'])} | "
        f"furniture={len(catalog['furniture'])} | vehicles={len(catalog['vehicles'])} | "
        f"pets={len(catalog['pets'])} | interiors={len(catalog['interiors'])}"
    )


if __name__ == "__main__":
    main()
