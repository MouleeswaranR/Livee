"""DateE stylized pet base models (dog, cat, rabbit) with simple animation-ready armatures."""

from __future__ import annotations
import math
import bpy
from datee_materials import get_mat
from datee_utils import make_box, make_cylinder, make_ico, make_uv_sphere, make_parent_empty


def _make_simple_pet_rig(name: str, head_pos, tail_pos, col=None, parent=None):
    arm_data = bpy.data.armatures.new(f"{name}_Arm")
    arm_obj = bpy.data.objects.new(f"{name}_Rig", arm_data)
    (col or bpy.context.scene.collection).objects.link(arm_obj)
    if parent:
        arm_obj.parent = parent
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    root_b = arm_data.edit_bones.new("root")
    root_b.head = (0, 0, 0.25)
    root_b.tail = (0, -0.15, 0.30)
    head_b = arm_data.edit_bones.new("head")
    head_b.head = (0, -0.18, 0.32)
    head_b.tail = head_pos
    head_b.parent = root_b
    tail_b = arm_data.edit_bones.new("tail")
    tail_b.head = (0, 0.22, 0.30)
    tail_b.tail = tail_pos
    tail_b.parent = root_b
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def make_pet(name: str, species: str = "dog", location=(0, 0, 0), rotation=(0, 0, 0),
             col=None, parent=None):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col,
                             datee_asset_type="pet", datee_species=species)
    if parent:
        root.parent = parent
    fur_map = {"dog": "pet_golden", "cat": "pet_ginger", "rabbit": "pet_cream"}
    fur = get_mat(fur_map.get(species, "pet_golden"))
    nose = get_mat("pet_nose")

    if species == "dog":
        make_ico(f"{name}_Body", radius=(0.18, 0.32, 0.17), location=(0, 0.0, 0.30), subdivisions=2, mat=fur, col=col, smooth=True, parent=root)
        make_ico(f"{name}_Head", radius=(0.15, 0.16, 0.14), location=(0, -0.32, 0.44), subdivisions=2, mat=fur, col=col, smooth=True, parent=root)
        make_ico(f"{name}_Snout", radius=(0.08, 0.09, 0.065), location=(0, -0.45, 0.41), subdivisions=1, mat=get_mat("pet_cream"), col=col, smooth=True, parent=root)
        make_uv_sphere(f"{name}_Nose", radius=0.032, location=(0, -0.53, 0.43), mat=nose, col=col, parent=root)
        for sx in (-0.11, 0.11):
            make_box(f"{name}_Ear{sx:.2f}", size=(0.06, 0.09, 0.16), location=(sx * 1.25, -0.30, 0.42),
                     rotation=(0.2, sx * 1.8, 0), bevel=0.02, mat=get_mat("wood_oak"), col=col, parent=root)
            for sy in (-0.18, 0.18):
                make_cylinder(f"{name}_Leg_{sx:.2f}_{sy:.2f}", radius=0.048, height=0.24, origin_bottom=True,
                              location=(sx, sy, 0.0), mat=fur, col=col, parent=root)
        make_cylinder(f"{name}_Tail", radius=0.035, radius_top=0.02, height=0.28, location=(0, 0.34, 0.42),
                      rotation=(-0.75, 0, 0), mat=fur, col=col, parent=root)
        _make_simple_pet_rig(name, (0, -0.46, 0.46), (0, 0.48, 0.56), col=col, parent=root)

    elif species == "cat":
        make_ico(f"{name}_Body", radius=(0.13, 0.25, 0.13), location=(0, 0.0, 0.24), subdivisions=2, mat=fur, col=col, smooth=True, parent=root)
        make_ico(f"{name}_Head", radius=(0.125, 0.125, 0.115), location=(0, -0.24, 0.38), subdivisions=2, mat=fur, col=col, smooth=True, parent=root)
        make_uv_sphere(f"{name}_Nose", radius=0.022, location=(0, -0.36, 0.37), mat=get_mat("flower_blush"), col=col, parent=root)
        for sx in (-0.078, 0.078):
            make_cylinder(f"{name}_Ear{sx:.2f}", radius=0.046, radius_top=0.008, height=0.10, segments=4,
                          location=(sx, -0.24, 0.50), mat=fur, col=col, parent=root)
            for sy in (-0.14, 0.14):
                make_cylinder(f"{name}_Leg_{sx:.2f}_{sy:.2f}", radius=0.034, height=0.20, origin_bottom=True,
                              location=(sx, sy, 0.0), mat=fur, col=col, parent=root)
        make_cylinder(f"{name}_Tail", radius=0.026, height=0.34, location=(0, 0.28, 0.38),
                      rotation=(-0.38, 0, 0), mat=fur, col=col, parent=root)
        _make_simple_pet_rig(name, (0, -0.34, 0.40), (0, 0.38, 0.62), col=col, parent=root)

    else:  # rabbit
        make_ico(f"{name}_Body", radius=(0.14, 0.20, 0.14), location=(0, 0.02, 0.16), subdivisions=2, mat=fur, col=col, smooth=True, parent=root)
        make_ico(f"{name}_Head", radius=(0.11, 0.12, 0.105), location=(0, -0.15, 0.28), subdivisions=2, mat=fur, col=col, smooth=True, parent=root)
        for sx in (-0.055, 0.055):
            make_ico(f"{name}_Ear{sx:.2f}", radius=(0.032, 0.022, 0.14), location=(sx, -0.13, 0.45),
                     rotation=(-0.18, sx * 1.4, 0), subdivisions=1, mat=fur, col=col, parent=root)
        make_uv_sphere(f"{name}_CottonTail", radius=0.068, location=(0, 0.22, 0.15), mat=get_mat("porcelain_white"), col=col, parent=root)
        make_uv_sphere(f"{name}_Nose", radius=0.02, location=(0, -0.26, 0.27), mat=get_mat("flower_blush"), col=col, parent=root)
        _make_simple_pet_rig(name, (0, -0.24, 0.30), (0, 0.26, 0.18), col=col, parent=root)

    return root
