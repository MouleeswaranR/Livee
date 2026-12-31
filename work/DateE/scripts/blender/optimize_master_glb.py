"""Export a lightweight (< 8 MB) master_city_overview.glb for the 2 km browser map.

Excludes tiny close-up window mullions/casings/shutters/flowerboxes from distant
overview buildings (keeping full detail inside each district's own GLB and inside
the editable datee_master_city.blend source file!).
"""
import os, sys, json, bpy, bmesh

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(REPO, "assets", "blender", "generators"))
from datee_utils import export_glb

SKIP_TOKENS = ("_MulV", "_MulH", "_Casing", "_Sill", "_Shut", "_FL", "_FB", "_FBox", "_Bal")

bpy.ops.wm.open_mainfile(filepath=os.path.join(REPO, "assets", "blender", "master", "datee_master_city.blend"))

# Decimate terrain slightly for crisp fast web loading (~20k tris)
terr = bpy.data.objects.get("Sunbeam_Terrain_2km")
if terr and terr.type == "MESH":
    mod = terr.modifiers.new("OptDec", type="DECIMATE")
    mod.ratio = 0.55
    bpy.context.view_layer.objects.active = terr
    bpy.ops.object.modifier_apply(modifier=mod.name)

mcols = [c for c in bpy.data.collections if c.name in ("Terrain", "Water", "Transport_Network", "Districts_Overview", "Master_Vegetation")]
objs = []
for c in mcols:
    for o in c.all_objects:
        if o.type == "MESH" and not any(tok in o.name for tok in SKIP_TOKENS):
            objs.append(o)

out = os.path.join(REPO, "web", "public", "models", "districts", "master_city_overview.glb")
info = export_glb(out, objects=objs, merge_by_material=True)
print(f"OPT master_city_overview.glb={info['bytes']}B ({info['objects']} nodes, from {len(objs)} filtered meshes)")

mmpath = os.path.join(REPO, "web", "public", "world", "manifests", "city_master_manifest.json")
with open(mmpath, "r", encoding="utf-8") as f:
    mm = json.load(f)
mm["overviewBytes"] = info["bytes"]
mm["optimizedMergeByMaterial"] = True
mm["overviewFilter"] = "distant_silhouette_no_mullions_terrain_decimated_0.55"
with open(mmpath, "w", encoding="utf-8") as f:
    json.dump(mm, f, indent=2)
