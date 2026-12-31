"""Phase 1 — Build master 2 km x 2 km DateE coastal city Blender scene, previews, GLB, and manifest."""

from __future__ import annotations
import os
import sys
import math
import random
import bpy
import bmesh

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GEN_DIR = os.path.join(REPO, "assets", "blender", "generators")
SCRIPT_DIR = os.path.join(REPO, "scripts", "blender")
for p in (GEN_DIR, SCRIPT_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

from datee_materials import build_core_library, get_mat, make_terrain_blend_mat
from datee_utils import (
    reset_scene, get_collection, make_box, make_cylinder, make_ico, make_ribbon,
    make_parent_empty, make_empty, setup_mood, render_preview, export_glb,
    save_blend, write_json, count_tris, b_to_gltf_pos
)
from datee_nature_gen import make_tree
from datee_arch_gen import make_building
from datee_city_plan import (
    WORLD_SIZE, WORLD_HALF, CHUNK_SIZE, CHUNK_COUNT, CITY_SEED,
    DISTRICTS, ROAD_NETWORK, terrain_height, terrain_vertex_color,
    build_chunk_grid, river_center_x, coastline_y
)


def build_terrain_mesh(col, grid_res: int = 96):
    bm = bmesh.new()
    verts = [[None] * (grid_res + 1) for _ in range(grid_res + 1)]
    step = WORLD_SIZE / grid_res
    for j in range(grid_res + 1):
        y = -WORLD_HALF + j * step
        for i in range(grid_res + 1):
            x = -WORLD_HALF + i * step
            z = terrain_height(x, y)
            verts[j][i] = bm.verts.new((x, y, z))
    bm.verts.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.new("Col")
    for j in range(grid_res):
        for i in range(grid_res):
            f = bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
            for loop in f.loops:
                v = loop.vert.co
                loop[uv_layer].uv = ((v.x + WORLD_HALF) / 100.0, (v.y + WORLD_HALF) / 100.0)
                loop[col_layer] = terrain_vertex_color(v.x, v.y, v.z)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Sunbeam_Terrain_2km")
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.materials.append(make_terrain_blend_mat())
    obj = bpy.data.objects.new("Sunbeam_Terrain_2km", mesh)
    col.objects.link(obj)
    obj["datee_asset_type"] = "terrain"
    obj["datee_world_size"] = WORLD_SIZE
    return obj


def build_water_planes(col):
    # Ocean plane extending to horizon
    make_box("Ocean_Bay", size=(WORLD_SIZE * 1.4, WORLD_SIZE * 1.4, 0.2),
             location=(0, -350.0, -0.15), mat=get_mat("water_ocean"), col=col, uv_scale=0.04)
    # River surface strip
    pts = [(river_center_x(y), y, 0.35) for y in range(-380, 740, 35)]
    make_ribbon("Sunbeam_River_Water", pts, width=36.0, thickness=0.2, mat=get_mat("water_river"), col=col, uv_scale=0.06)


def _subdivide_polyline(coords: list[tuple[float, float]], step: float = 22.0) -> list[tuple[float, float]]:
    out = [coords[0]]
    for i in range(len(coords) - 1):
        x0, y0 = coords[i]
        x1, y1 = coords[i + 1]
        dist = math.hypot(x1 - x0, y1 - y0)
        n = max(1, int(math.ceil(dist / step)))
        for k in range(1, n + 1):
            t = k / n
            out.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
    return out


def build_roads_and_transit(col):
    road_mat = get_mat("asphalt_road")
    prom_mat = get_mat("stone_cobble_b")
    rail_mat = get_mat("rail_ballast")
    trail_mat = get_mat("trail_dirt")
    bridge_mat = get_mat("stone_limestone")

    for rname, raw_coords in ROAD_NETWORK.items():
        coords = _subdivide_polyline(raw_coords, step=22.0)
        pts3 = []
        for x, y in coords:
            h = max(terrain_height(x, y), 1.0)
            if rname == "ferry_route":
                pts3.append((x, y, 0.14))
            elif rname == "cable_car_line":
                pts3.append((x, y, h + 18.0))
            elif rname == "metro_rail_line":
                pts3.append((x, y, max(h + 1.0, 7.8)))
            else:
                # Elevate gracefully across Sunbeam River bridges
                rd = abs(x - river_center_x(y))
                elev = 7.6 if (rd < 42.0 and y < 480.0) else h + 0.52
                pts3.append((x, y, elev))

        if rname == "ferry_route":
            make_ribbon(f"Route_{rname}", pts3, width=3.5, thickness=0.05, mat=get_mat("water_foam"), col=col)
            continue
        if rname == "cable_car_line":
            make_ribbon(f"Line_{rname}", pts3, width=0.55, thickness=0.35, mat=get_mat("metal_iron_dark"), col=col)
            for idx, (x, y, z) in enumerate(pts3):
                if idx % 5 == 0 or idx == len(pts3) - 1:
                    bh = terrain_height(x, y)
                    make_cylinder(f"CableTower_{idx}", radius=1.8, radius_top=0.9, height=max(4.0, z - bh),
                                  location=(x, y, bh), origin_bottom=True, mat=get_mat("metal_steel"), col=col)
            continue

        width = 14.0 if rname in ("grand_avenue_ew", "heritage_boulevard_ns") else (
                11.0 if rname == "central_ring" else (
                10.0 if rname == "coast_promenade" else (
                7.0 if rname == "metro_rail_line" else 5.5)))
        mat = prom_mat if rname == "coast_promenade" else (rail_mat if rname == "metro_rail_line" else (trail_mat if rname == "mountain_trail" else road_mat))
        make_ribbon(f"Road_{rname}", pts3, width=width, thickness=0.55, mat=mat, col=col)

    # Signature arched river bridges
    for idx, (bx, by) in enumerate([(85.0, -18.0), (195.0, 220.0), (40.0, -295.0)]):
        rx = river_center_x(by)
        make_box(f"Bridge_{idx}_Deck", size=(66.0, 15.0, 1.4), location=(rx, by, 7.6),
                 bevel=0.2, mat=bridge_mat, col=col)
        for sy in (-7.2, 7.2):
            make_box(f"Bridge_{idx}_Rail_{sy}", size=(66.0, 0.9, 1.9), location=(rx, by + sy, 8.9),
                     mat=get_mat("stucco_cream"), col=col)
            for px in (-28, 0, 28):
                make_cylinder(f"Bridge_{idx}_P_{sy}_{px}", radius=1.8, height=9.5,
                              location=(rx + px, by + sy, -1.0), origin_bottom=True, mat=bridge_mat, col=col)


def build_district_massing_and_landmarks(col):
    rng = random.Random(CITY_SEED)
    # Central plaza & Bloom Café marker
    make_cylinder("D01_PlazaPad", radius=42.0, height=0.6, segments=32,
                  location=(0, 0, max(terrain_height(0, 0), 5.0) - 0.1), mat=get_mat("stone_cobble_b"), col=col)
    make_building("D01_BloomCafe_Hero", style="cafe_european", width=11.0, depth=8.0, floors=2,
                  location=(2, 4, max(terrain_height(2, 4), 5.0)), col=col, is_cafe=True, add_collision=False, seed=418)

    # District silhouettes (real articulated buildings, not plain cubes!)
    for d in DISTRICTS:
        did = d["id"]
        if did in ("d12_fantasy", "d01_central"):
            continue
        cx, cy = d["center"]
        if did == "d02_residential":
            for i in range(10):
                ang = i * 2 * math.pi / 10
                r = 65 + (i % 2) * 58
                px, py = cx + math.cos(ang) * r, cy + math.sin(ang) * r
                if abs(px - river_center_x(py)) < 46:
                    continue
                pz = max(5.0, terrain_height(px, py))
                st = ["european", "japanese", "indian_coastal", "modern", "european_rose"][i % 5]
                make_building(f"D02_Block_{i}", style=st, width=18, depth=12, floors=3 + (i % 4),
                              location=(px, py, pz), rotation=(0, 0, ang), seed=200 + i, col=col, add_collision=False)
        elif did == "d03_entertainment":
            pz = max(5.0, terrain_height(cx, cy))
            # Iconic 46m Ferris Wheel visible city-wide!
            fw = make_parent_empty("D03_FerrisWheel_Landmark", location=(cx + 30, cy - 10, pz), col=col)
            for sx in (-4.5, 4.5):
                make_box(f"FW_LegA_{sx}", size=(1.6, 1.8, 30.0), location=(sx, -8.5, 13.5), rotation=(-0.34, 0, 0), mat=get_mat("stucco_white_modern"), col=col, parent=fw)
                make_box(f"FW_LegB_{sx}", size=(1.6, 1.8, 30.0), location=(sx, 8.5, 13.5), rotation=(0.34, 0, 0), mat=get_mat("stucco_white_modern"), col=col, parent=fw)
            wheel = make_empty("FW_WHEEL_PIVOT", location=(0, 0, 26.5), col=col, parent=fw, datee_pivot="ferris_wheel")
            for k in range(16):
                a = k * math.pi / 8
                gx, gz = math.cos(a) * 20.5, math.sin(a) * 20.5
                make_box(f"FW_Spoke{k}", size=(0.45, 0.45, 41.0), rotation=(0, a, 0), mat=get_mat("metal_brass"), col=col, parent=wheel)
                make_ico(f"FW_Gondola{k}", radius=(2.1, 2.0, 2.1), location=(gx, 0, gz), subdivisions=1,
                         mat=get_mat(["car_coral", "car_teal", "taxi_yellow", "emissive_lantern"][k % 4]), col=col, parent=wheel)
        elif did == "d05_coastal":
            # Lighthouse on headland + abandoned lighthouse
            for name, lx, ly in [("D05_Lighthouse_Main", -290, -490), ("D05_Lighthouse_Abandoned", -650, -610)]:
                lz = max(1.0, terrain_height(lx, ly))
                make_cylinder(f"{name}_Tower", radius=5.2, radius_top=3.2, height=28.0, segments=14,
                              location=(lx, ly, lz), origin_bottom=True, mat=get_mat("stucco_ivory"), col=col)
                make_cylinder(f"{name}_Lantern", radius=3.5, height=4.5, segments=12,
                              location=(lx, ly, lz + 29.0), mat=get_mat("emissive_beacon"), col=col)
                make_cylinder(f"{name}_Roof", radius=4.2, radius_top=0.4, height=4.2, segments=12,
                              location=(lx, ly, lz + 33.5), mat=get_mat("roof_terracotta"), col=col)
        elif did == "d06_educational":
            pz = max(5.0, terrain_height(cx, cy))
            make_building("D06_University_Hall", style="civic", width=34, depth=22, floors=3,
                          location=(cx, cy, pz), seed=601, col=col, add_collision=False)
            make_ico("D06_Planetarium_Dome", radius=(16, 16, 14), location=(cx + 55, cy - 25, pz + 6),
                     subdivisions=2, mat=get_mat("metal_copper_patina"), col=col, smooth=True)
        elif did == "d07_business":
            for i in range(8):
                ang = i * math.pi / 4
                r = 35 + (i % 2) * 58
                px, py = cx + math.cos(ang) * r, cy + math.sin(ang) * r
                pz = max(5.0, terrain_height(px, py))
                fl = 7 + (i % 6) * 2
                make_building(f"D07_Tower_{i}", style="office_tower" if i % 2 == 0 else "futuristic",
                              width=20, depth=18, floors=fl, location=(px, py, pz),
                              seed=700 + i, col=col, add_collision=False)
        elif did == "d08_creative":
            pz = max(5.0, terrain_height(cx, cy))
            for i in range(5):
                px = cx + (i - 2) * 32
                make_building(f"D08_Studio_{i}", style=["artist_loft", "modern", "european_rose"][i % 3],
                              width=16, depth=12, floors=2 + (i % 2), location=(px, cy + (i % 2) * 24, pz),
                              seed=800 + i, col=col, add_collision=False)
        elif did == "d09_romantic":
            # Wedding Island Gazebo Landmark
            wz = terrain_height(270, -620)
            make_cylinder("D09_WeddingIsland_Pavilion", radius=11.0, height=1.2, segments=12,
                          location=(270, -620, wz), origin_bottom=True, mat=get_mat("marble_cream"), col=col)
            make_ico("D09_WeddingDome", radius=(10.5, 10.5, 6.5), location=(270, -620, wz + 9.5),
                     subdivisions=2, mat=get_mat("stucco_ivory"), col=col, smooth=True)
        elif did == "d10_adventure":
            # Ski Village cabins + Balloon
            for i in range(5):
                px, py = cx + (i - 2) * 34, 595 + (i % 2) * 36
                make_building(f"D10_SkiCabin_{i}", style="mountain_cabin", width=11, depth=9, floors=2,
                              location=(px, py, terrain_height(px, py)), seed=1000 + i, col=col, add_collision=False)
        elif did == "d11_community":
            pz = max(5.0, terrain_height(cx, cy))
            make_building("D11_CityHall", style="civic", width=26, depth=18, floors=3,
                          location=(cx, cy, pz), seed=1101, col=col, add_collision=False)

    # Lush organic forest groves & cherry avenues (LOD1 trees)
    veg_col = get_collection("Master_Vegetation")
    for i in range(135):
        tx = rng.uniform(-780, 820)
        ty = rng.uniform(-240, 760)
        if math.hypot(tx, ty) < 68:
            continue
        if abs(tx - river_center_x(ty)) < 36:
            continue
        tz = terrain_height(tx, ty)
        if tz < 2.8 or tz > 95.0:
            continue
        if tz > 42.0:
            sp = "pine"
        elif tx > 320.0 and ty > 120.0:
            sp = rng.choice(["oak", "sakura", "bamboo", "autumn"])
        elif ty < -120.0:
            sp = "palm"
        else:
            sp = rng.choice(["oak", "sakura"])
        make_tree(f"MTree_{i}", species=sp, location=(tx, ty, tz), height=rng.uniform(11.0, 19.0),
                  seed=5000 + i, col=veg_col, lod=1)


def main():
    scene = reset_scene()
    build_core_library()

    t_col = get_collection("Terrain")
    w_col = get_collection("Water")
    r_col = get_collection("Transport_Network")
    d_col = get_collection("Districts_Overview")

    build_terrain_mesh(t_col, grid_res=120)
    build_water_planes(w_col)
    build_roads_and_transit(r_col)
    build_district_massing_and_landmarks(d_col)

    # Record district anchor markers
    anc_col = get_collection("District_Anchors")
    for d in DISTRICTS:
        if d["loadMode"] != "isolated_scene":
            x, y = d["center"]
            make_empty(f"ANC_{d['id']}", location=(x, y, max(terrain_height(x, y), 1.0) + 12.0),
                       col=anc_col, datee_id=d["id"], datee_anchor_kind="district_center")

    blend_path = os.path.join(REPO, "assets", "blender", "master", "datee_master_city.blend")
    save_blend(blend_path)

    # Renders across moods
    prev_dir = os.path.join(REPO, "assets", "previews")
    render_preview(os.path.join(prev_dir, "master_aerial_day.png"), (-680, -820, 420), (40, 80, 10), lens=26, res=(960, 540), mood="day", samples=8)
    render_preview(os.path.join(prev_dir, "master_aerial_sunset.png"), (-680, -820, 420), (40, 80, 10), lens=26, res=(960, 540), mood="sunset", samples=8)
    render_preview(os.path.join(prev_dir, "master_aerial_night.png"), (620, -760, 340), (-40, 60, 10), lens=28, res=(960, 540), mood="night", samples=8)
    render_preview(os.path.join(prev_dir, "master_bay_golden.png"), (80, -900, 185), (20, -40, 15), lens=30, res=(960, 540), mood="golden_hour", samples=8)

    # Export terrain + overview GLB
    glb_path = os.path.join(REPO, "web", "public", "models", "districts", "master_city_overview.glb")
    info = export_glb(glb_path, collections=[t_col, w_col, r_col, d_col])

    # Write city master manifest
    chunks = build_chunk_grid()
    manifest = {
        "schemaVersion": "1.0",
        "cityId": "sunbeam",
        "cityName": "Sunbeam City (DateE)",
        "seed": CITY_SEED,
        "worldSizeMeters": WORLD_SIZE,
        "chunkSizeMeters": CHUNK_SIZE,
        "chunkGrid": [CHUNK_COUNT, CHUNK_COUNT],
        "totalChunks": len(chunks),
        "coordinateConvention": {"blender": "Z-up meters", "gltf": "Y-up meters (x, z, -y)"},
        "districts": DISTRICTS,
        "roadNetworkKeys": list(ROAD_NETWORK.keys()),
        "overviewGlb": "/models/districts/master_city_overview.glb",
        "overviewBytes": info["bytes"],
        "triangles": count_tris(),
        "license": "Original procedural DateE asset (local workspace)",
    }
    write_json(os.path.join(REPO, "web", "public", "world", "manifests", "city_master_manifest.json"), manifest)
    write_json(os.path.join(REPO, "web", "public", "world", "chunks", "chunks_128m.json"), {"chunkSize": CHUNK_SIZE, "chunks": chunks})
    print(f"PHASE 1 COMPLETE | tris={manifest['triangles']} | glb={info['bytes']} bytes | chunks={len(chunks)}")


if __name__ == "__main__":
    main()
