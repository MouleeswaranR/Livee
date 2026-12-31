"""Re-export optimized merged-by-material GLBs for master_city_overview and d01_central
without modifying the editable .blend source files!
"""
import os, sys, json, bpy

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(REPO, "assets", "blender", "generators"))
from datee_utils import export_glb

# 1. Re-export optimized d01_central.glb (keeps BC_UpperRoof separate for indoor wall hide!)
bpy.ops.wm.open_mainfile(filepath=os.path.join(REPO, "assets", "blender", "districts", "d01_central.blend"))
d01_cols = [c for c in bpy.data.collections if c.name not in ("D01_Collisions", "Cafe_Lights", "Lighting", "Cameras")]
i1 = export_glb(os.path.join(REPO, "web", "public", "models", "districts", "d01_central.glb"),
                collections=d01_cols, merge_by_material=True)
i2 = export_glb(os.path.join(REPO, "web", "public", "models", "interiors", "bloom_cafe_flagship.glb"),
                collections=["D01_BloomCafe_Hero", "D01_Anchors"], merge_by_material=True)
print(f"OPT d01_central.glb={i1['bytes']}B ({i1['objects']} nodes) | bloom_cafe_flagship.glb={i2['bytes']}B ({i2['objects']} nodes)")

# Update d01 manifest sizes
mpath = os.path.join(REPO, "web", "public", "world", "manifests", "d01_central_manifest.json")
with open(mpath, "r", encoding="utf-8") as f:
    m = json.load(f)
m["sizesBytes"]["district"] = i1["bytes"]
m["sizesBytes"]["flagshipCafe"] = i2["bytes"]
m["optimizedMergeByMaterial"] = True
with open(mpath, "w", encoding="utf-8") as f:
    json.dump(m, f, indent=2)

# 2. Re-export optimized master_city_overview.glb (terrain + water + roads + landmarks + overview massing)
bpy.ops.wm.open_mainfile(filepath=os.path.join(REPO, "assets", "blender", "master", "datee_master_city.blend"))
mcols = [c for c in bpy.data.collections if c.name in ("Terrain", "Water", "Transport_Network", "Districts_Overview", "Master_Vegetation")]
im = export_glb(os.path.join(REPO, "web", "public", "models", "districts", "master_city_overview.glb"),
                collections=mcols, merge_by_material=True)
print(f"OPT master_city_overview.glb={im['bytes']}B ({im['objects']} nodes)")

mmpath = os.path.join(REPO, "web", "public", "world", "manifests", "city_master_manifest.json")
with open(mmpath, "r", encoding="utf-8") as f:
    mm = json.load(f)
mm["overviewBytes"] = im["bytes"]
mm["optimizedMergeByMaterial"] = True
with open(mmpath, "w", encoding="utf-8") as f:
    json.dump(mm, f, indent=2)
