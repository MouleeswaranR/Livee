"""DateE animation-ready transportation vehicle asset generators.

Every vehicle includes: clean origin (ground contact Z=0, facing -Y),
wheel/rotor/door pivots, driver/passenger/boarding anchors, and collision proxies.
"""

from __future__ import annotations
import math
import bpy
from datee_materials import get_mat
from datee_utils import (
    make_box, make_cylinder, make_ico, make_uv_sphere, make_tube_between,
    make_parent_empty, make_empty, make_collision_box
)


def _wheel(name, loc, radius=0.34, width=0.22, col=None, parent=None):
    piv = make_empty(f"{name}_PIVOT", location=loc, col=col, parent=parent, datee_pivot="wheel")
    make_cylinder(f"{name}_Tire", radius=radius, height=width, segments=16,
                  rotation=(0, math.pi * 0.5, 0), mat=get_mat("rubber_tire"), col=col, parent=piv)
    make_cylinder(f"{name}_Rim", radius=radius * 0.58, height=width + 0.02, segments=12,
                  rotation=(0, math.pi * 0.5, 0), mat=get_mat("metal_steel"), col=col, parent=piv)
    return piv


def make_vehicle(name: str, kind: str = "car", location=(0, 0, 0), rotation=(0, 0, 0),
                 col=None, parent=None, add_collision: bool = True):
    root = make_parent_empty(name, location=location, rotation=rotation, col=col,
                             datee_asset_type="vehicle", datee_vehicle_kind=kind)
    if parent:
        root.parent = parent

    if kind in ("car", "taxi"):
        paint = get_mat("taxi_yellow" if kind == "taxi" else "car_coral")
        glass = get_mat("glass_office")
        make_box(f"{name}_Chassis", size=(1.82, 4.15, 0.72), location=(0, 0, 0.62), bevel=0.14, mat=paint, col=col, parent=root)
        make_box(f"{name}_Cabin", size=(1.58, 2.25, 0.68), location=(0, 0.18, 1.24), bevel=0.16, mat=paint, col=col, parent=root)
        make_box(f"{name}_Windshield", size=(1.44, 2.30, 0.50), location=(0, 0.18, 1.22), bevel=0.06, mat=glass, col=col, parent=root)
        for sx in (-0.68, 0.68):
            make_box(f"{name}_HL{sx:.2f}", size=(0.30, 0.08, 0.16), location=(sx, -2.06, 0.68), mat=get_mat("emissive_headlight"), col=col, parent=root)
            make_box(f"{name}_TL{sx:.2f}", size=(0.30, 0.08, 0.14), location=(sx, 2.06, 0.72), mat=get_mat("emissive_taillight"), col=col, parent=root)
        for sx in (-0.86, 0.86):
            for sy in (-1.28, 1.28):
                _wheel(f"{name}_W_{sx:.1f}_{sy:.1f}", (sx, sy, 0.34), radius=0.34, width=0.22, col=col, parent=root)
        if kind == "taxi":
            make_box(f"{name}_TaxiSign", size=(0.62, 0.24, 0.18), location=(0, 0.10, 1.66), mat=get_mat("emissive_lantern"), col=col, parent=root)
        make_empty(f"{name}_DRIVER", location=(-0.38, -0.15, 0.68), col=col, parent=root, datee_anchor_kind="driver")
        make_empty(f"{name}_PASS_0", location=(0.38, -0.15, 0.68), col=col, parent=root, datee_anchor_kind="passenger")
        make_empty(f"{name}_BOARD", location=(-1.45, -0.15, 0.0), col=col, parent=root, datee_anchor_kind="boarding")
        if add_collision:
            make_collision_box(f"COL_{name}", size=(1.9, 4.2, 1.65), col=col, parent=root)

    elif kind in ("bus", "metro_train", "passenger_train"):
        w = 2.55 if kind == "bus" else 2.85
        l = 10.2 if kind == "bus" else 14.5
        body_mat = get_mat("bus_mint" if kind == "bus" else ("metro_blue" if kind == "metro_train" else "car_cream"))
        accent = get_mat("stucco_cream" if kind == "bus" else "car_teal")
        make_box(f"{name}_Body", size=(w, l, 2.55), location=(0, 0, 1.72), bevel=0.18, mat=body_mat, col=col, parent=root)
        make_box(f"{name}_Stripe", size=(w + 0.04, l + 0.02, 0.36), location=(0, 0, 1.15), mat=accent, col=col, parent=root)
        make_box(f"{name}_Windows", size=(w + 0.03, l - 1.1, 1.05), location=(0, 0, 2.08), mat=get_mat("glass_office"), col=col, parent=root)
        make_box(f"{name}_RoofAC", size=(1.55, l * 0.42, 0.28), location=(0, 0, 3.12), mat=get_mat("stucco_white_modern"), col=col, parent=root)
        if kind == "bus":
            for sx in (-1.22, 1.22):
                for sy in (-3.2, 3.2):
                    _wheel(f"{name}_W_{sx:.1f}_{sy:.1f}", (sx, sy, 0.48), radius=0.48, width=0.30, col=col, parent=root)
        else:
            for sy in (-4.8, 4.8):
                make_box(f"{name}_Bogie{sy:.1f}", size=(2.2, 2.1, 0.50), location=(0, sy, 0.36), mat=get_mat("metal_iron_dark"), col=col, parent=root)
        make_empty(f"{name}_DRIVER", location=(-0.65, -l * 0.42, 1.15), col=col, parent=root, datee_anchor_kind="driver")
        for i in range(4):
            make_empty(f"{name}_PASS_{i}", location=(0.0, -l * 0.25 + i * l * 0.16, 1.15), col=col, parent=root, datee_anchor_kind="passenger")
        make_empty(f"{name}_BOARD", location=(-w * 0.5 - 0.8, -l * 0.2, 0.0), col=col, parent=root, datee_anchor_kind="boarding")
        if add_collision:
            make_collision_box(f"COL_{name}", size=(w, l, 3.2), col=col, parent=root)

    elif kind == "bicycle":
        frame_mat = get_mat("car_teal")
        for sy in (-0.54, 0.54):
            _wheel(f"{name}_W_{sy:.2f}", (0, sy, 0.34), radius=0.34, width=0.06, col=col, parent=root)
        make_tube_between(f"{name}_Bar1", (0, -0.54, 0.34), (0, -0.32, 0.88), radius=0.025, mat=frame_mat, col=col, parent=root)
        make_tube_between(f"{name}_Bar2", (0, -0.34, 0.80), (0, 0.22, 0.78), radius=0.025, mat=frame_mat, col=col, parent=root)
        make_tube_between(f"{name}_Bar3", (0, 0.22, 0.78), (0, 0.54, 0.34), radius=0.025, mat=frame_mat, col=col, parent=root)
        make_tube_between(f"{name}_Handle", (-0.28, -0.32, 0.90), (0.28, -0.32, 0.90), radius=0.022, mat=get_mat("leather_cognac"), col=col, parent=root)
        make_box(f"{name}_Seat", size=(0.18, 0.26, 0.06), location=(0, 0.22, 0.84), bevel=0.02, mat=get_mat("leather_cognac"), col=col, parent=root)
        make_box(f"{name}_Basket", size=(0.30, 0.24, 0.22), location=(0, -0.52, 0.82), mat=get_mat("wood_oak"), col=col, parent=root)
        make_empty(f"{name}_DRIVER", location=(0, 0.16, 0.86), col=col, parent=root, datee_anchor_kind="driver")

    elif kind == "motorcycle":
        for sy in (-0.72, 0.72):
            _wheel(f"{name}_W_{sy:.2f}", (0, sy, 0.32), radius=0.32, width=0.14, col=col, parent=root)
        make_box(f"{name}_Body", size=(0.48, 1.55, 0.52), location=(0, 0.02, 0.62), bevel=0.10, mat=get_mat("car_coral"), col=col, parent=root)
        make_box(f"{name}_Seat", size=(0.38, 0.72, 0.14), location=(0, 0.26, 0.90), bevel=0.04, mat=get_mat("leather_cognac"), col=col, parent=root)
        make_tube_between(f"{name}_Handle", (-0.36, -0.44, 1.05), (0.36, -0.44, 1.05), radius=0.025, mat=get_mat("metal_chrome"), col=col, parent=root)
        make_uv_sphere(f"{name}_HL", radius=0.10, location=(0, -0.80, 0.78), mat=get_mat("emissive_headlight"), col=col, parent=root)
        make_empty(f"{name}_DRIVER", location=(0, 0.10, 0.95), col=col, parent=root, datee_anchor_kind="driver")

    elif kind in ("sailboat", "yacht"):
        hull_len = 6.2 if kind == "sailboat" else 11.4
        hull_w = 2.3 if kind == "sailboat" else 3.6
        make_box(f"{name}_Hull", size=(hull_w, hull_len, 1.15), location=(0, 0, 0.42), bevel=0.32,
                 mat=get_mat("yacht_white"), col=col, parent=root)
        make_box(f"{name}_Deck", size=(hull_w - 0.24, hull_len - 0.55, 0.12), location=(0, 0, 1.02),
                 mat=get_mat("wood_teak"), col=col, parent=root)
        if kind == "sailboat":
            make_cylinder(f"{name}_Mast", radius=0.075, height=6.8, origin_bottom=True,
                          location=(0, -0.4, 1.05), mat=get_mat("metal_steel"), col=col, parent=root)
            make_box(f"{name}_Sail", size=(0.06, 2.75, 4.9), location=(0, 1.15, 4.15),
                     mat=get_mat("fabric_cream"), col=col, parent=root)
        else:
            make_box(f"{name}_Cabin1", size=(hull_w - 0.55, 5.2, 1.35), location=(0, 0.6, 1.72), bevel=0.18,
                     mat=get_mat("yacht_white"), col=col, parent=root)
            make_box(f"{name}_CabinGlass", size=(hull_w - 0.48, 4.8, 0.65), location=(0, 0.55, 1.85),
                     mat=get_mat("glass_office"), col=col, parent=root)
            make_box(f"{name}_Bridge", size=(hull_w - 1.1, 2.5, 0.92), location=(0, 0.9, 2.82), bevel=0.14,
                     mat=get_mat("yacht_white"), col=col, parent=root)
        make_empty(f"{name}_BOARD", location=(0, -hull_len * 0.42, 1.08), col=col, parent=root, datee_anchor_kind="boarding")
        make_empty(f"{name}_PASS_0", location=(-0.55, -0.9, 1.08), col=col, parent=root, datee_anchor_kind="passenger")
        make_empty(f"{name}_PASS_1", location=(0.55, -0.9, 1.08), col=col, parent=root, datee_anchor_kind="passenger")

    elif kind == "helicopter":
        make_ico(f"{name}_Fuselage", radius=(1.15, 2.35, 1.05), location=(0, -0.4, 1.65), subdivisions=2,
                 mat=get_mat("car_teal"), col=col, smooth=True, parent=root)
        make_ico(f"{name}_Canopy", radius=(0.98, 1.15, 0.72), location=(0, -1.65, 1.78), subdivisions=2,
                 mat=get_mat("glass_office"), col=col, smooth=True, parent=root)
        make_box(f"{name}_TailBoom", size=(0.45, 3.8, 0.52), location=(0, 2.95, 1.78), bevel=0.08,
                 mat=get_mat("car_teal"), col=col, parent=root)
        make_box(f"{name}_Fin", size=(0.14, 0.95, 1.45), location=(0, 4.75, 2.22), mat=get_mat("car_cream"), col=col, parent=root)
        for sx in (-0.95, 0.95):
            make_cylinder(f"{name}_Skid{sx:.1f}", radius=0.06, height=3.2, location=(sx, -0.35, 0.14),
                          rotation=(math.pi * 0.5, 0, 0), mat=get_mat("metal_iron_dark"), col=col, parent=root)
            make_tube_between(f"{name}_Strut{sx:.1f}", (sx, -0.35, 0.14), (sx * 0.7, -0.35, 0.95),
                              radius=0.05, mat=get_mat("metal_iron_dark"), col=col, parent=root)
        rotor = make_empty(f"{name}_ROTOR_PIVOT", location=(0, -0.35, 2.86), col=col, parent=root, datee_pivot="rotor")
        make_box(f"{name}_Blade1", size=(7.2, 0.24, 0.05), mat=get_mat("metal_iron_dark"), col=col, parent=rotor)
        make_box(f"{name}_Blade2", size=(0.24, 7.2, 0.05), mat=get_mat("metal_iron_dark"), col=col, parent=rotor)

    elif kind == "aircraft":
        make_cylinder(f"{name}_Body", radius=0.82, radius_top=0.52, height=7.6, location=(0, 0.2, 1.55),
                      rotation=(math.pi * 0.5, 0, 0), mat=get_mat("yacht_white"), col=col, parent=root)
        make_box(f"{name}_Wing", size=(10.2, 1.65, 0.16), location=(0, -0.5, 2.05), bevel=0.04,
                 mat=get_mat("car_coral"), col=col, parent=root)
        make_box(f"{name}_TailH", size=(3.4, 0.95, 0.12), location=(0, 3.65, 1.85), mat=get_mat("car_coral"), col=col, parent=root)
        make_box(f"{name}_TailV", size=(0.14, 1.25, 1.75), location=(0, 3.65, 2.55), mat=get_mat("car_coral"), col=col, parent=root)
        prop = make_empty(f"{name}_PROP_PIVOT", location=(0, -3.72, 1.55), col=col, parent=root, datee_pivot="propeller")
        make_box(f"{name}_Prop", size=(2.05, 0.08, 0.18), mat=get_mat("metal_iron_dark"), col=col, parent=prop)

    elif kind == "cable_car":
        make_box(f"{name}_Cabin", size=(2.45, 2.65, 2.25), location=(0, 0, 1.25), bevel=0.18,
                 mat=get_mat("car_coral"), col=col, parent=root)
        make_box(f"{name}_Glass", size=(2.50, 2.15, 1.05), location=(0, 0, 1.52),
                 mat=get_mat("glass_showcase"), col=col, parent=root)
        make_tube_between(f"{name}_Arm", (0, 0, 2.38), (0, 0, 3.95), radius=0.08,
                          mat=get_mat("metal_iron_dark"), col=col, parent=root)
        make_box(f"{name}_Grip", size=(0.38, 0.88, 0.28), location=(0, 0, 4.05),
                 mat=get_mat("metal_steel"), col=col, parent=root)
        make_empty(f"{name}_PASS_0", location=(-0.6, 0, 0.65), col=col, parent=root, datee_anchor_kind="passenger")
        make_empty(f"{name}_PASS_1", location=(0.6, 0, 0.65), col=col, parent=root, datee_anchor_kind="passenger")

    elif kind == "hot_air_balloon":
        make_box(f"{name}_Basket", size=(1.55, 1.55, 1.25), origin_bottom=True, bevel=0.06,
                 mat=get_mat("wood_oak"), col=col, parent=root)
        for sx in (-0.65, 0.65):
            for sy in (-0.65, 0.65):
                make_tube_between(f"{name}_Rope_{sx:.1f}_{sy:.1f}", (sx, sy, 1.25), (sx * 1.4, sy * 1.4, 3.85),
                                  radius=0.024, mat=get_mat("wood_driftwood"), col=col, parent=root)
        for i in range(6):
            a = i * math.pi / 3
            mat = get_mat(["balloon_coral", "balloon_gold", "balloon_sky"][i % 3])
            make_uv_sphere(f"{name}_Lobe{i}", radius=(2.15, 2.15, 4.45),
                           location=(math.cos(a) * 0.95, math.sin(a) * 0.95, 7.65),
                           segments=12, rings=10, mat=mat, col=col, parent=root)
        make_empty(f"{name}_PASS_0", location=(-0.38, 0, 0.35), col=col, parent=root, datee_anchor_kind="passenger")
        make_empty(f"{name}_PASS_1", location=(0.38, 0, 0.35), col=col, parent=root, datee_anchor_kind="passenger")

    return root
