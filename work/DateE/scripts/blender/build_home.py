"""Regenerate only the starter home and update its catalog entry."""
from pathlib import Path
import sys
import json

base = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(base / "assets/blender/generators"))
from datee_home import make_starter_apartment
from datee_materials import build_core_library
from datee_utils import reset_scene, get_collection, save_blend, render_preview, export_glb, count_tris

reset_scene()
build_core_library()
apt = make_starter_apartment(col=get_collection("Starter_Apartment_4Room"))
objects = [apt] + list(apt.children_recursive)
catalog = base / "web/public/world/manifests/asset_library_catalog.json"
data = json.loads(catalog.read_text(encoding="utf8"))
entry = next(a for a in data["interiors"] if a["id"] == "starter_apartment_4room")
info = export_glb(str(base / "web/public" / entry["glb"].lstrip("/")), objects=objects, merge_by_material=True)
entry.update(bytes=info["bytes"], tris=count_tris(objects))
catalog.write_text(json.dumps(data, indent=2), encoding="utf8")
save_blend(str(base / "assets/blender/interiors/starter_apartment_4room.blend"))
render_preview(str(base / "assets/previews/lib_apartment_4room.png"),
               (0, -14, 15), (0, -1, 0.8), lens=26, res=(960, 540), mood="golden_hour", samples=16)
