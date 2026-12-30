"""DateE procedural PBR material and programmatic texture library.

Blender 5.2+ safe: looks up shader nodes by type, never localized names,
and handles missing/renamed sockets defensively. Designed so materials
export cleanly to glTF 2.0 / Three.js MeshStandardMaterial.
"""

from __future__ import annotations
import math
import bpy


# (name, rgba, metallic, roughness, emission_rgba, emission_strength, alpha, transmission)
PALETTE = {
    # Architectural stucco / plaster / walls
    "stucco_apricot":       ((0.91, 0.56, 0.40, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "stucco_terracotta":    ((0.78, 0.37, 0.25, 1.0), 0.0, 0.80, None, 0.0, 1.0, 0.0),
    "stucco_cream":         ((0.96, 0.90, 0.78, 1.0), 0.0, 0.75, None, 0.0, 1.0, 0.0),
    "stucco_peach":         ((0.95, 0.71, 0.57, 1.0), 0.0, 0.76, None, 0.0, 1.0, 0.0),
    "stucco_sage":          ((0.58, 0.70, 0.57, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "stucco_rose":          ((0.86, 0.62, 0.64, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "stucco_lavender":      ((0.68, 0.63, 0.78, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "stucco_ivory":         ((0.95, 0.92, 0.86, 1.0), 0.0, 0.74, None, 0.0, 1.0, 0.0),
    "stucco_seafoam":       ((0.50, 0.75, 0.71, 1.0), 0.0, 0.76, None, 0.0, 1.0, 0.0),
    "stucco_mustard":       ((0.90, 0.70, 0.30, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "stucco_sky":           ((0.55, 0.73, 0.86, 1.0), 0.0, 0.76, None, 0.0, 1.0, 0.0),
    "stucco_charcoal":      ((0.18, 0.19, 0.23, 1.0), 0.0, 0.72, None, 0.0, 1.0, 0.0),
    "stucco_white_modern":  ((0.92, 0.91, 0.89, 1.0), 0.0, 0.55, None, 0.0, 1.0, 0.0),
    "futuristic_pearl":     ((0.88, 0.92, 0.96, 1.0), 0.22, 0.26, None, 0.0, 1.0, 0.0),
    "brick_warm":           ((0.62, 0.29, 0.22, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "concrete_arch":        ((0.62, 0.61, 0.59, 1.0), 0.0, 0.82, None, 0.0, 1.0, 0.0),
    "stone_limestone":      ((0.79, 0.74, 0.65, 1.0), 0.0, 0.82, None, 0.0, 1.0, 0.0),
    "stone_sandstone":      ((0.82, 0.67, 0.50, 1.0), 0.0, 0.84, None, 0.0, 1.0, 0.0),
    "stone_granite":        ((0.40, 0.41, 0.44, 1.0), 0.0, 0.88, None, 0.0, 1.0, 0.0),
    "stone_cobble_a":       ((0.76, 0.60, 0.48, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "stone_cobble_b":       ((0.84, 0.70, 0.56, 1.0), 0.0, 0.85, None, 0.0, 1.0, 0.0),
    "stone_cobble_border":  ((0.66, 0.43, 0.32, 1.0), 0.0, 0.84, None, 0.0, 1.0, 0.0),
    "marble_cream":         ((0.95, 0.92, 0.88, 1.0), 0.0, 0.22, None, 0.0, 1.0, 0.0),
    "asphalt_road":         ((0.20, 0.21, 0.24, 1.0), 0.0, 0.88, None, 0.0, 1.0, 0.0),
    "road_marking":         ((0.94, 0.89, 0.76, 1.0), 0.0, 0.70, None, 0.0, 1.0, 0.0),
    "bike_lane_teal":       ((0.22, 0.55, 0.54, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "rail_ballast":         ((0.38, 0.36, 0.34, 1.0), 0.0, 0.95, None, 0.0, 1.0, 0.0),
    "chalkboard":           ((0.11, 0.20, 0.19, 1.0), 0.0, 0.92, None, 0.0, 1.0, 0.0),

    # Woods
    "wood_walnut":          ((0.28, 0.15, 0.10, 1.0), 0.0, 0.58, None, 0.0, 1.0, 0.0),
    "wood_oak":             ((0.63, 0.42, 0.25, 1.0), 0.0, 0.62, None, 0.0, 1.0, 0.0),
    "wood_teak":            ((0.48, 0.26, 0.14, 1.0), 0.0, 0.54, None, 0.0, 1.0, 0.0),
    "wood_cedar_dark":      ((0.20, 0.13, 0.10, 1.0), 0.0, 0.68, None, 0.0, 1.0, 0.0),
    "wood_hinoki":          ((0.82, 0.68, 0.48, 1.0), 0.0, 0.58, None, 0.0, 1.0, 0.0),
    "wood_painted_teal":    ((0.11, 0.33, 0.34, 1.0), 0.0, 0.48, None, 0.0, 1.0, 0.0),
    "wood_painted_coral":   ((0.82, 0.34, 0.28, 1.0), 0.0, 0.52, None, 0.0, 1.0, 0.0),
    "wood_floor_warm":      ((0.72, 0.48, 0.29, 1.0), 0.0, 0.42, None, 0.0, 1.0, 0.0),
    "wood_driftwood":       ((0.52, 0.46, 0.40, 1.0), 0.0, 0.85, None, 0.0, 1.0, 0.0),
    "bamboo_pole":          ((0.44, 0.62, 0.28, 1.0), 0.0, 0.48, None, 0.0, 1.0, 0.0),

    # Metals
    "metal_brass":          ((0.82, 0.59, 0.26, 1.0), 0.92, 0.28, None, 0.0, 1.0, 0.0),
    "metal_copper":         ((0.78, 0.41, 0.28, 1.0), 0.90, 0.30, None, 0.0, 1.0, 0.0),
    "metal_iron_dark":      ((0.13, 0.13, 0.16, 1.0), 0.80, 0.46, None, 0.0, 1.0, 0.0),
    "metal_steel":          ((0.68, 0.71, 0.75, 1.0), 0.88, 0.32, None, 0.0, 1.0, 0.0),
    "metal_chrome":         ((0.90, 0.92, 0.95, 1.0), 1.0, 0.12, None, 0.0, 1.0, 0.0),
    "metal_gold":           ((0.92, 0.74, 0.30, 1.0), 0.95, 0.22, None, 0.0, 1.0, 0.0),
    "metal_copper_patina":  ((0.30, 0.58, 0.52, 1.0), 0.45, 0.55, None, 0.0, 1.0, 0.0),
    "metal_rose_gold":      ((0.88, 0.62, 0.54, 1.0), 0.90, 0.26, None, 0.0, 1.0, 0.0),
    "rubber_tire":          ((0.10, 0.10, 0.11, 1.0), 0.0, 0.90, None, 0.0, 1.0, 0.0),

    # Roofs
    "roof_terracotta":      ((0.67, 0.25, 0.19, 1.0), 0.0, 0.72, None, 0.0, 1.0, 0.0),
    "roof_terracotta_alt":  ((0.76, 0.31, 0.22, 1.0), 0.0, 0.70, None, 0.0, 1.0, 0.0),
    "roof_slate_blue":      ((0.20, 0.26, 0.34, 1.0), 0.0, 0.62, None, 0.0, 1.0, 0.0),
    "roof_japanese_tile":   ((0.16, 0.18, 0.22, 1.0), 0.05, 0.52, None, 0.0, 1.0, 0.0),
    "roof_thatch":          ((0.72, 0.58, 0.34, 1.0), 0.0, 0.95, None, 0.0, 1.0, 0.0),
    "roof_teal":            ((0.14, 0.42, 0.44, 1.0), 0.1, 0.50, None, 0.0, 1.0, 0.0),
    "solar_panel":          ((0.08, 0.14, 0.26, 1.0), 0.35, 0.18, None, 0.0, 1.0, 0.0),

    # Textiles / Furniture / Food
    "awning_red":           ((0.80, 0.22, 0.19, 1.0), 0.0, 0.85, None, 0.0, 1.0, 0.0),
    "awning_cream":         ((0.97, 0.93, 0.82, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "awning_teal":          ((0.15, 0.46, 0.48, 1.0), 0.0, 0.84, None, 0.0, 1.0, 0.0),
    "fabric_velvet_teal":   ((0.12, 0.40, 0.41, 1.0), 0.0, 0.82, None, 0.0, 1.0, 0.0),
    "fabric_coral":         ((0.88, 0.40, 0.36, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "fabric_mustard":       ((0.90, 0.67, 0.25, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "fabric_sage":          ((0.46, 0.62, 0.47, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "fabric_cream":         ((0.95, 0.91, 0.84, 1.0), 0.0, 0.88, None, 0.0, 1.0, 0.0),
    "fabric_navy":          ((0.14, 0.20, 0.36, 1.0), 0.0, 0.84, None, 0.0, 1.0, 0.0),
    "fabric_pink_soft":     ((0.95, 0.68, 0.74, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "fabric_lavender":      ((0.68, 0.58, 0.84, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "porcelain_white":      ((0.97, 0.96, 0.93, 1.0), 0.0, 0.14, None, 0.0, 1.0, 0.0),
    "coffee_dark":          ((0.18, 0.08, 0.04, 1.0), 0.0, 0.18, None, 0.0, 1.0, 0.0),
    "pastry_gold":          ((0.84, 0.56, 0.26, 1.0), 0.0, 0.65, None, 0.0, 1.0, 0.0),
    "pastry_berry":         ((0.76, 0.16, 0.28, 1.0), 0.0, 0.38, None, 0.0, 1.0, 0.0),
    "pastry_cream":         ((0.98, 0.94, 0.84, 1.0), 0.0, 0.52, None, 0.0, 1.0, 0.0),
    "leather_cognac":       ((0.50, 0.25, 0.12, 1.0), 0.0, 0.48, None, 0.0, 1.0, 0.0),

    # Glass & Water
    "glass_window":         ((0.58, 0.78, 0.88, 1.0), 0.10, 0.06, None, 0.0, 0.42, 0.65),
    "glass_office":         ((0.36, 0.62, 0.78, 1.0), 0.28, 0.05, None, 0.0, 0.82, 0.30),
    "glass_showcase":       ((0.88, 0.96, 1.00, 1.0), 0.0, 0.04, None, 0.0, 0.20, 0.90),
    "glass_warm_glow":      ((1.00, 0.80, 0.52, 1.0), 0.0, 0.18, (1.00, 0.72, 0.36, 1.0), 2.2, 1.0, 0.0),
    "glass_amber_soft":     ((0.98, 0.68, 0.42, 1.0), 0.0, 0.22, (1.00, 0.62, 0.28, 1.0), 1.4, 1.0, 0.0),
    "water_ocean":          ((0.08, 0.46, 0.62, 1.0), 0.0, 0.08, None, 0.0, 0.86, 0.55),
    "water_river":          ((0.15, 0.60, 0.68, 1.0), 0.0, 0.07, None, 0.0, 0.82, 0.60),
    "water_fountain":       ((0.32, 0.82, 0.86, 1.0), 0.0, 0.05, (0.35, 0.85, 0.90, 1.0), 0.35, 0.75, 0.65),
    "water_foam":           ((0.92, 0.97, 0.99, 1.0), 0.0, 0.35, None, 0.0, 0.85, 0.0),

    # Emissive / Lamps / Fantasy / Vehicles
    "emissive_lantern":     ((1.00, 0.94, 0.72, 1.0), 0.0, 0.20, (1.00, 0.84, 0.48, 1.0), 5.5, 1.0, 0.0),
    "emissive_string_bulb": ((1.00, 0.96, 0.78, 1.0), 0.0, 0.15, (1.00, 0.88, 0.52, 1.0), 6.0, 1.0, 0.0),
    "emissive_neon_cyan":   ((0.28, 0.95, 1.00, 1.0), 0.0, 0.18, (0.20, 0.90, 1.00, 1.0), 4.8, 1.0, 0.0),
    "emissive_neon_pink":   ((1.00, 0.38, 0.66, 1.0), 0.0, 0.18, (1.00, 0.30, 0.60, 1.0), 4.5, 1.0, 0.0),
    "emissive_crystal":     ((0.52, 0.84, 1.00, 1.0), 0.0, 0.12, (0.35, 0.78, 1.00, 1.0), 3.6, 0.88, 0.4),
    "emissive_mushroom":    ((0.46, 1.00, 0.82, 1.0), 0.0, 0.30, (0.32, 0.96, 0.74, 1.0), 4.2, 1.0, 0.0),
    "emissive_screen":      ((0.24, 0.56, 0.88, 1.0), 0.0, 0.20, (0.24, 0.64, 0.96, 1.0), 2.4, 1.0, 0.0),
    "emissive_taillight":   ((0.95, 0.15, 0.12, 1.0), 0.0, 0.20, (1.00, 0.12, 0.08, 1.0), 4.0, 1.0, 0.0),
    "emissive_headlight":   ((1.00, 0.98, 0.86, 1.0), 0.0, 0.15, (1.00, 0.96, 0.78, 1.0), 5.0, 1.0, 0.0),
    "emissive_paper_lantern": ((1.00, 0.62, 0.28, 1.0), 0.0, 0.65, (1.00, 0.54, 0.20, 1.0), 4.8, 1.0, 0.0),
    "emissive_beacon":      ((1.00, 0.90, 0.56, 1.0), 0.0, 0.18, (1.00, 0.82, 0.42, 1.0), 8.0, 1.0, 0.0),

    # Nature / Terrain / Vegetation
    "grass_lush":           ((0.30, 0.56, 0.25, 1.0), 0.0, 0.90, None, 0.0, 1.0, 0.0),
    "grass_warm":           ((0.46, 0.62, 0.26, 1.0), 0.0, 0.90, None, 0.0, 1.0, 0.0),
    "grass_meadow":         ((0.38, 0.60, 0.30, 1.0), 0.0, 0.88, None, 0.0, 1.0, 0.0),
    "sand_dry":             ((0.90, 0.78, 0.57, 1.0), 0.0, 0.92, None, 0.0, 1.0, 0.0),
    "sand_wet":             ((0.68, 0.55, 0.38, 1.0), 0.0, 0.46, None, 0.0, 1.0, 0.0),
    "soil_garden":          ((0.30, 0.19, 0.12, 1.0), 0.0, 0.96, None, 0.0, 1.0, 0.0),
    "trail_dirt":           ((0.58, 0.44, 0.30, 1.0), 0.0, 0.94, None, 0.0, 1.0, 0.0),
    "rock_cliff":           ((0.42, 0.39, 0.38, 1.0), 0.0, 0.90, None, 0.0, 1.0, 0.0),
    "rock_mossy":           ((0.38, 0.44, 0.34, 1.0), 0.0, 0.88, None, 0.0, 1.0, 0.0),
    "snow_peak":            ((0.94, 0.96, 0.99, 1.0), 0.0, 0.62, None, 0.0, 1.0, 0.0),
    "ice_rink":             ((0.76, 0.91, 0.98, 1.0), 0.0, 0.10, None, 0.0, 0.92, 0.25),
    "bark_oak":             ((0.32, 0.21, 0.14, 1.0), 0.0, 0.92, None, 0.0, 1.0, 0.0),
    "bark_sakura":          ((0.27, 0.17, 0.16, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "bark_palm":            ((0.46, 0.35, 0.24, 1.0), 0.0, 0.90, None, 0.0, 1.0, 0.0),
    "foliage_oak_a":        ((0.26, 0.52, 0.24, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "foliage_oak_b":        ((0.42, 0.62, 0.26, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "foliage_oak_c":        ((0.18, 0.42, 0.22, 1.0), 0.0, 0.80, None, 0.0, 1.0, 0.0),
    "foliage_pine":         ((0.14, 0.34, 0.22, 1.0), 0.0, 0.84, None, 0.0, 1.0, 0.0),
    "foliage_palm":         ((0.28, 0.58, 0.22, 1.0), 0.0, 0.72, None, 0.0, 1.0, 0.0),
    "foliage_bamboo":       ((0.34, 0.64, 0.28, 1.0), 0.0, 0.68, None, 0.0, 1.0, 0.0),
    "foliage_autumn_gold":  ((0.88, 0.62, 0.18, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "foliage_autumn_red":   ((0.78, 0.28, 0.16, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "foliage_magic":        ((0.22, 0.56, 0.62, 1.0), 0.0, 0.70, (0.14, 0.62, 0.68, 1.0), 0.75, 1.0, 0.0),
    "sakura_light":         ((1.00, 0.76, 0.82, 1.0), 0.0, 0.72, None, 0.0, 1.0, 0.0),
    "sakura_mid":           ((0.97, 0.56, 0.66, 1.0), 0.0, 0.72, None, 0.0, 1.0, 0.0),
    "sakura_deep":          ((0.91, 0.40, 0.54, 1.0), 0.0, 0.74, None, 0.0, 1.0, 0.0),
    "flower_rose_red":      ((0.86, 0.16, 0.24, 1.0), 0.0, 0.68, None, 0.0, 1.0, 0.0),
    "flower_marigold":      ((0.96, 0.52, 0.10, 1.0), 0.0, 0.70, None, 0.0, 1.0, 0.0),
    "flower_lavender":      ((0.56, 0.40, 0.82, 1.0), 0.0, 0.72, None, 0.0, 1.0, 0.0),
    "flower_sunflower":     ((0.98, 0.78, 0.14, 1.0), 0.0, 0.70, None, 0.0, 1.0, 0.0),
    "flower_cream":         ((0.98, 0.94, 0.82, 1.0), 0.0, 0.72, None, 0.0, 1.0, 0.0),
    "flower_blush":         ((0.99, 0.66, 0.72, 1.0), 0.0, 0.70, None, 0.0, 1.0, 0.0),

    # Vehicles
    "car_coral":            ((0.86, 0.34, 0.28, 1.0), 0.35, 0.24, None, 0.0, 1.0, 0.0),
    "car_teal":             ((0.14, 0.52, 0.56, 1.0), 0.40, 0.22, None, 0.0, 1.0, 0.0),
    "car_cream":            ((0.94, 0.89, 0.78, 1.0), 0.20, 0.26, None, 0.0, 1.0, 0.0),
    "taxi_yellow":          ((0.95, 0.74, 0.14, 1.0), 0.28, 0.26, None, 0.0, 1.0, 0.0),
    "metro_blue":           ((0.18, 0.40, 0.72, 1.0), 0.42, 0.25, None, 0.0, 1.0, 0.0),
    "bus_mint":             ((0.26, 0.66, 0.56, 1.0), 0.28, 0.28, None, 0.0, 1.0, 0.0),
    "yacht_white":          ((0.96, 0.97, 0.98, 1.0), 0.15, 0.20, None, 0.0, 1.0, 0.0),
    "balloon_coral":        ((0.92, 0.38, 0.30, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "balloon_gold":         ((0.96, 0.76, 0.24, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),
    "balloon_sky":          ((0.30, 0.66, 0.86, 1.0), 0.0, 0.78, None, 0.0, 1.0, 0.0),

    # Pets
    "pet_golden":           ((0.84, 0.62, 0.32, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "pet_cream":            ((0.95, 0.90, 0.80, 1.0), 0.0, 0.88, None, 0.0, 1.0, 0.0),
    "pet_ginger":           ((0.82, 0.44, 0.20, 1.0), 0.0, 0.84, None, 0.0, 1.0, 0.0),
    "pet_charcoal":         ((0.18, 0.18, 0.21, 1.0), 0.0, 0.86, None, 0.0, 1.0, 0.0),
    "pet_nose":             ((0.12, 0.09, 0.09, 1.0), 0.0, 0.28, None, 0.0, 1.0, 0.0),
}


def _principled(mat: bpy.types.Material):
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return bsdf


def _set_input(node, name: str, value):
    sock = node.inputs.get(name)
    if sock is not None:
        sock.default_value = value


def get_mat(name: str) -> bpy.types.Material:
    """Return existing or newly created material from the curated DateE palette."""
    mat_name = f"DE_{name}"
    existing = bpy.data.materials.get(mat_name)
    if existing is not None:
        return existing
    if name not in PALETTE:
        raise KeyError(f"Unknown DateE material key: {name}")
    rgba, metallic, roughness, em_rgba, em_str, alpha, trans = PALETTE[name]
    mat = bpy.data.materials.new(mat_name)
    bsdf = _principled(mat)
    _set_input(bsdf, "Base Color", rgba)
    _set_input(bsdf, "Metallic", metallic)
    _set_input(bsdf, "Roughness", roughness)
    _set_input(bsdf, "Alpha", alpha)
    if "Transmission Weight" in bsdf.inputs and trans > 0.0:
        _set_input(bsdf, "Transmission Weight", trans)
    if em_rgba is not None and em_str > 0.0:
        _set_input(bsdf, "Emission Color", em_rgba)
        _set_input(bsdf, "Emission Strength", em_str)
    # Viewport fallback color
    mat.diffuse_color = rgba
    if alpha < 1.0:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
    # Store metadata for browser shader handoff
    mat["datee_material_key"] = name
    mat["datee_base_emission"] = float(em_str)
    if name.startswith("water_"):
        mat["datee_shader_hint"] = "water_wave_foam"
        mat["datee_wave_speed"] = 0.7 if name == "water_ocean" else 1.2
        mat["datee_wave_height"] = 0.14 if name == "water_ocean" else 0.04
        mat["datee_foam_edge"] = 0.45
    return mat


def make_striped_awning_mat(name: str, color_a=(0.80, 0.22, 0.19, 1.0), color_b=(0.97, 0.93, 0.82, 1.0), stripes: int = 8) -> bpy.types.Material:
    mat_name = f"DE_tex_{name}"
    existing = bpy.data.materials.get(mat_name)
    if existing is not None:
        return existing
    w, h = 256, 64
    img = bpy.data.images.new(f"DE_img_{name}", width=w, height=h, alpha=False)
    pixels = [0.0] * (w * h * 4)
    stripe_w = max(1, w // stripes)
    for y in range(h):
        shade = 0.92 + 0.08 * math.sin(y / h * math.pi)
        for x in range(w):
            col = color_a if (x // stripe_w) % 2 == 0 else color_b
            idx = (y * w + x) * 4
            pixels[idx] = col[0] * shade
            pixels[idx + 1] = col[1] * shade
            pixels[idx + 2] = col[2] * shade
            pixels[idx + 3] = 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    mat = bpy.data.materials.new(mat_name)
    bsdf = _principled(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, "Roughness", 0.82)
    mat.diffuse_color = color_a
    mat["datee_material_key"] = name
    return mat


def make_sign_mat(name: str, bg=(0.09, 0.27, 0.28, 1.0), fg=(1.0, 0.92, 0.72, 1.0), border=(0.92, 0.72, 0.34, 1.0)) -> bpy.types.Material:
    """Create a framed painted signboard material (actual text can be baked via canvas or kept as crisp emblem)."""
    mat_name = f"DE_sign_{name}"
    existing = bpy.data.materials.get(mat_name)
    if existing is not None:
        return existing
    w, h = 256, 96
    img = bpy.data.images.new(f"DE_img_sign_{name}", width=w, height=h, alpha=False)
    pixels = [0.0] * (w * h * 4)
    for y in range(h):
        for x in range(w):
            is_border = x < 6 or x >= w - 6 or y < 6 or y >= h - 6
            is_inner_line = (11 <= x <= 13 or w - 14 <= x <= w - 12 or 11 <= y <= 13 or h - 14 <= y <= h - 12) and not is_border
            # Subtle warm medallion emblem on center
            dx = (x - w * 0.5) / 28.0
            dy = (y - h * 0.5) / 28.0
            d2 = dx * dx + dy * dy
            col = bg
            if is_border or is_inner_line:
                col = border
            elif 0.72 < d2 < 1.0:
                col = fg
            elif d2 < 0.20:
                col = border
            # Stylized side lines
            elif (abs(y - h * 0.5) < 2) and (26 < x < w * 0.34 or w * 0.66 < x < w - 26):
                col = fg
            idx = (y * w + x) * 4
            pixels[idx] = col[0]
            pixels[idx + 1] = col[1]
            pixels[idx + 2] = col[2]
            pixels[idx + 3] = 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    mat = bpy.data.materials.new(mat_name)
    bsdf = _principled(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, "Roughness", 0.42)
    _set_input(bsdf, "Emission Color", fg)
    _set_input(bsdf, "Emission Strength", 0.12)
    mat["datee_material_key"] = name
    mat["datee_dynamic_surface"] = "signage"
    return mat


def make_artwork_mat(name: str, seed: int = 1) -> bpy.types.Material:
    """Create a vibrant stylized sunset/botanical canvas texture for replaceable murals & frames."""
    mat_name = f"DE_art_{name}"
    existing = bpy.data.materials.get(mat_name)
    if existing is not None:
        return existing
    w, h = 128, 128
    img = bpy.data.images.new(f"DE_img_art_{name}", width=w, height=h, alpha=False)
    pixels = [0.0] * (w * h * 4)
    for y in range(h):
        t = y / (h - 1)
        for x in range(w):
            u = x / (w - 1)
            if seed % 3 == 0:
                # Warm sunset over ocean
                r = 0.96 * (1 - t * 0.4) + 0.18 * t
                g = 0.56 + 0.25 * math.sin(t * math.pi)
                b = 0.42 + 0.45 * t
                sun = math.hypot(u - 0.5, t - 0.52)
                if sun < 0.18:
                    r, g, b = 1.0, 0.92, 0.65
                elif t < 0.35:
                    wave = 0.04 * math.sin(u * 22.0 + t * 30.0)
                    r, g, b = 0.16 + wave, 0.44 + 0.2 * t, 0.58 + 0.1 * wave
            elif seed % 3 == 1:
                # Sakura silhouette sky
                r = 0.54 + 0.36 * (1 - t)
                g = 0.68 + 0.18 * (1 - t)
                b = 0.90 - 0.10 * t
                if math.hypot(u - 0.35, t - 0.62) < 0.22 or math.hypot(u - 0.65, t - 0.58) < 0.19:
                    r, g, b = 0.98, 0.62, 0.72
            else:
                # Geometric mid-century arch
                r, g, b = 0.95, 0.89, 0.78
                if 0.25 < u < 0.75 and t < 0.65:
                    r, g, b = 0.15, 0.42, 0.44
                if math.hypot(u - 0.5, t - 0.65) < 0.25:
                    r, g, b = 0.86, 0.42, 0.28
            idx = (y * w + x) * 4
            pixels[idx] = max(0.0, min(1.0, r))
            pixels[idx + 1] = max(0.0, min(1.0, g))
            pixels[idx + 2] = max(0.0, min(1.0, b))
            pixels[idx + 3] = 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    mat = bpy.data.materials.new(mat_name)
    bsdf = _principled(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, "Roughness", 0.75)
    mat["datee_material_key"] = name
    mat["datee_dynamic_surface"] = "artwork"
    return mat


def make_menu_board_mat(name: str = "cafe_menu") -> bpy.types.Material:
    """Create a rich stylized chalkboard menu texture with chalk header, rows, and price dots."""
    mat_name = f"DE_menu_{name}"
    existing = bpy.data.materials.get(mat_name)
    if existing is not None:
        return existing
    w, h = 256, 128
    img = bpy.data.images.new(f"DE_img_menu_{name}", width=w, height=h, alpha=False)
    pixels = [0.0] * (w * h * 4)
    bg = (0.09, 0.17, 0.16)
    chalk = (0.96, 0.92, 0.80)
    gold = (0.98, 0.78, 0.42)
    coral = (0.96, 0.56, 0.48)
    for y in range(h):
        for x in range(w):
            col = bg
            if 10 <= x < w - 10 and (y in (8, 9, h - 10, h - 9)):
                col = gold
            elif 8 <= y < h - 8 and (x in (8, 9, w - 10, w - 9)):
                col = gold
            # Header bar (centered stylized flourish)
            elif h - 30 <= y <= h - 22 and 68 <= x <= w - 68:
                col = gold
            elif h - 38 <= y <= h - 35 and 92 <= x <= w - 92:
                col = coral
            # Menu rows left & right
            else:
                for row_y in (74, 58, 42, 26):
                    if row_y <= y <= row_y + 4:
                        if 22 <= x <= 96 or 140 <= x <= 212:
                            if (x % 14) < 11:
                                col = chalk
                        elif 106 <= x <= 118 or 222 <= x <= 234:
                            col = gold
            idx = (y * w + x) * 4
            pixels[idx], pixels[idx + 1], pixels[idx + 2], pixels[idx + 3] = col[0], col[1], col[2], 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    mat = bpy.data.materials.new(mat_name)
    bsdf = _principled(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, "Roughness", 0.88)
    mat["datee_material_key"] = name
    mat["datee_dynamic_surface"] = "menu"
    return mat


def make_cobble_mat(name: str = "plaza_cobble") -> bpy.types.Material:
    """Tileable warm herringbone cobblestone texture (slashing draw calls & tris vs 500 cubes!)."""
    mat_name = f"DE_tex_{name}"
    existing = bpy.data.materials.get(mat_name)
    if existing is not None:
        return existing
    w, h = 256, 256
    img = bpy.data.images.new(f"DE_img_{name}", width=w, height=h, alpha=False)
    pixels = [0.0] * (w * h * 4)
    tones = [(0.80, 0.64, 0.50), (0.86, 0.72, 0.57), (0.74, 0.57, 0.44), (0.83, 0.67, 0.53)]
    grout = (0.56, 0.44, 0.36)
    bh, bw = 32, 64
    for y in range(h):
        row = y // bh
        off = (bw // 2) if (row % 2) else 0
        for x in range(w):
            lx = (x + off) % bw
            ly = y % bh
            is_grout = lx < 3 or ly < 3
            col = grout if is_grout else tones[((x + off) // bw + row * 3) % len(tones)]
            idx = (y * w + x) * 4
            pixels[idx], pixels[idx + 1], pixels[idx + 2], pixels[idx + 3] = col[0], col[1], col[2], 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    mat = bpy.data.materials.new(mat_name)
    bsdf = _principled(mat)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, "Roughness", 0.84)
    mat.diffuse_color = (0.80, 0.64, 0.50, 1.0)
    mat["datee_material_key"] = name
    return mat


def make_terrain_blend_mat(name: str = "terrain_coastal") -> bpy.types.Material:
    """Vertex-color-driven terrain shader (works cleanly in glTF COLOR_0!)."""
    mat_name = f"DE_{name}"
    existing = bpy.data.materials.get(mat_name)
    if existing is not None:
        return existing
    mat = bpy.data.materials.new(mat_name)
    bsdf = _principled(mat)
    vcol = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    mat.node_tree.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    _set_input(bsdf, "Roughness", 0.90)
    mat.diffuse_color = (0.36, 0.58, 0.30, 1.0)
    mat["datee_material_key"] = name
    return mat


def set_emissive_time_of_day(mode: str = "golden_hour"):
    """Scale emissive materials for day / golden_hour / sunset / night lighting previews."""
    scale_map = {
        "day": 0.15,
        "sunrise": 0.75,
        "golden_hour": 0.95,
        "sunset": 1.35,
        "night": 2.40,
        "overcast_rain": 1.20,
        "snow": 0.90,
        "aurora": 2.20,
    }
    mul = scale_map.get(mode, 1.0)
    for mat in bpy.data.materials:
        base = mat.get("datee_base_emission")
        if base and base > 0.0 and mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf is not None:
                _set_input(bsdf, "Emission Strength", float(base) * mul)


def build_core_library():
    for key in PALETTE:
        get_mat(key)
    make_striped_awning_mat("awning_red_cream", (0.80, 0.22, 0.19, 1.0), (0.97, 0.93, 0.82, 1.0), 10)
    make_striped_awning_mat("awning_teal_cream", (0.14, 0.44, 0.46, 1.0), (0.97, 0.93, 0.82, 1.0), 10)
    make_striped_awning_mat("awning_mustard_cream", (0.88, 0.64, 0.22, 1.0), (0.97, 0.93, 0.82, 1.0), 10)
    make_sign_mat("bloom_cafe")
    make_sign_mat("city_info", bg=(0.14, 0.24, 0.42, 1.0), fg=(1.0, 0.95, 0.82, 1.0), border=(0.86, 0.68, 0.30, 1.0))
    for i in range(3):
        make_artwork_mat(f"canvas_{i}", seed=i)
    make_terrain_blend_mat()
    return len(bpy.data.materials)
