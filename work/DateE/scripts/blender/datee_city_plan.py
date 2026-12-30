"""DateE Sunbeam City — deterministic 2 km x 2 km geography, district zones, and transport network."""

from __future__ import annotations
import math

WORLD_SIZE = 2000.0
WORLD_HALF = 1000.0
CHUNK_SIZE = 128.0
CHUNK_COUNT = 16  # 16 x 16 = 256 chunks covering [-1024, +1024]
SEA_LEVEL = 0.0
CITY_SEED = 418


DISTRICTS = [
    {
        "id": "d01_central", "name": "Central District", "theme": "Mixed European / Japanese / Indian / Modern",
        "center": [0.0, 0.0], "radius": 56.0, "access": "public", "loadMode": "always_near",
        "highlights": ["Sunbeam Welcome Plaza", "Central Fountain", "Flagship Bloom Café", "8 Café Variants", "Info Center", "Metro Hub"],
    },
    {
        "id": "d02_residential", "name": "Residential District", "theme": "Diverse Neighborhoods (200-unit blocks)",
        "center": [-112.0, 0.0], "radius": 56.0, "access": "mixed_public_private", "loadMode": "chunk",
        "highlights": ["Sunset Terrace (200 units)", "Meadow Court (200 units)", "Townhouses", "Machiya", "Coastal Houses", "Cottages & Villas"],
    },
    {
        "id": "d03_entertainment", "name": "Entertainment District", "theme": "Vibrant Festival & Theme Park",
        "center": [112.0, 0.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Ferris Wheel Landmark", "Roller Coaster", "Carousel", "Cinema", "Arcade", "Concert Arena", "Ice Rink"],
    },
    {
        "id": "d04_nature", "name": "Nature District", "theme": "Forests, Bamboo, Waterfalls & Botanicals",
        "center": [112.0, 112.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Bamboo Grove", "Sakura Hills", "Waterfall Lake", "Botanical Conservatory", "Treehouses", "Forest Cabins"],
    },
    {
        "id": "d05_coastal", "name": "Coastal District", "theme": "Beaches, Marina & Headlands",
        "center": [-112.0, -112.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Sunset Beach", "Yacht Marina", "Fishing Pier", "Lighthouse", "Abandoned Lighthouse", "Underwater Restaurant"],
    },
    {
        "id": "d06_educational", "name": "Educational District", "theme": "University Quad & Science Campus",
        "center": [224.0, 0.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Virtual University", "Central Library", "Planetarium", "Observatory", "Science & History Museums"],
    },
    {
        "id": "d07_business", "name": "Business District", "theme": "Modern Skyline & Resident Storefronts",
        "center": [112.0, -112.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Office Towers", "Startup Incubator", "Tech Park", "Conference Center", "Storefront Templates"],
    },
    {
        "id": "d08_creative", "name": "Creative District", "theme": "Galleries, Studios & Craft Markets",
        "center": [0.0, -112.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Art Galleries", "Sculpture Garden", "Outdoor Stage", "Music/Film/Photo Studios", "Mural Alley"],
    },
    {
        "id": "d09_romantic", "name": "Romantic District", "theme": "Rose Gardens, Lantern Lake & Wedding Island",
        "center": [224.0, -112.0], "radius": 56.0, "access": "public_with_private_instances", "loadMode": "chunk",
        "highlights": ["Wedding Island", "Floating Lantern Lake", "Rose Gardens", "Cherry Blossom Avenue", "Proposal Platforms"],
    },
    {
        "id": "d10_adventure", "name": "Adventure District", "theme": "Alpine Peaks, Ski Village & Caves",
        "center": [-112.0, 112.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Snow Peaks", "Ski Village", "Cable Car", "Suspension Bridge", "Balloon Launchpad", "Northern Lights Camp"],
    },
    {
        "id": "d11_community", "name": "Community District", "theme": "Civic Square, Inclusivity & Festivals",
        "center": [0.0, 112.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Community Square", "LGBTQ+ Inclusive Plaza", "Amphitheater", "City Hall", "Pet Shelter", "Festival Packs"],
    },
    {
        "id": "d12_fantasy", "name": "Fantasy District", "theme": "Cloud Castle, Magical Forest and Space Station",
        "center": [224.0, 112.0], "radius": 56.0, "access": "public", "loadMode": "chunk",
        "highlights": ["Floating Islands", "Cloud Castle", "Glowing Magical Forest", "Underwater City", "Space Station", "Crystal Caves", "Dream Island"],
    },
]


def coastline_y(x: float) -> float:
    """Organic crescent bay coastline running roughly along Y ~ -355m."""
    return -355.0 + 82.0 * math.sin(x / 310.0) + 38.0 * math.cos(x / 145.0) - 0.00018 * (x * x)


def river_center_x(y: float) -> float:
    """Meandering Sunbeam River flowing from NE mountain valley to the ocean bay."""
    return 115.0 + 0.42 * y + 85.0 * math.sin(y / 210.0 + 0.4) + 30.0 * math.cos(y / 95.0)


def terrain_height(x: float, y: float) -> float:
    """Deterministic coastal heightfield with bay, islands, river channel, city terrace, and northern peaks."""
    cy = coastline_y(x)
    # Wedding Island offshore
    d_wed = math.hypot((x - 270.0) / 1.15, (y + 620.0) / 0.90)
    if d_wed < 115.0:
        t = max(0.0, 1.0 - d_wed / 115.0)
        return -1.5 + 8.5 * (t ** 1.3)

    # Abandoned Lighthouse Headland
    d_lh = math.hypot(x + 650.0, y + 610.0)
    if d_lh < 105.0:
        t = max(0.0, 1.0 - d_lh / 105.0)
        return -2.0 + 18.0 * (t ** 1.45)

    # Main coast transition
    dist_inland = y - cy
    if dist_inland < -25.0:
        return max(-14.0, -2.5 + dist_inland * 0.05)

    # Smooth beach rise -> inland terrace guaranteed well above sea level (no inland flooding!)
    if dist_inland < 90.0:
        t = max(0.0, (dist_inland + 25.0) / 115.0)
        base = -2.2 + 9.2 * (t * t * (3.0 - 2.0 * t))
    else:
        base = 7.0

    # Gentle rolling city hills away from flat central plaza (always inland safe >= 4.2m!)
    d_central = math.hypot(x, y)
    flat_mask = max(0.0, min(1.0, (d_central - 120.0) / 180.0))
    hills = (4.8 * math.sin(x / 190.0) * math.cos(y / 210.0) +
             2.4 * math.sin((x + y) / 130.0)) * flat_mask
    h = base + hills
    if dist_inland >= 90.0:
        h = max(4.6, h)

    # Northern / NW mountain range (Adventure District) with multi-octave alpine ridges
    if y > 360.0:
        mt = (y - 360.0) / 640.0
        n1 = 0.65 + 0.35 * math.cos(x / 210.0 + 0.5)
        n2 = abs(math.sin(x / 120.0 + y / 145.0)) * 34.0
        n3 = abs(math.sin(x / 58.0 - y / 72.0)) * 16.0
        n4 = (math.cos(x / 31.0 + y / 37.0) * 0.5 + 0.5) * 7.5
        ridge = 152.0 * (mt ** 1.65) * n1 + (n2 + n3 + n4) * min(1.0, mt * 1.4)
        h += ridge

    # Eastern forest hills (Nature District) with gentle organic bumps
    if x > 360.0 and y > 40.0:
        et = min(1.0, (x - 360.0) / 560.0)
        h += (42.0 * (et ** 1.35) * (0.65 + 0.35 * math.sin(y / 175.0)) +
              12.0 * et * abs(math.sin(x / 95.0 + y / 110.0)))

    # Carve Sunbeam River valley smoothly
    rx = river_center_x(y)
    rd = abs(x - rx)
    if rd < 54.0 and y > cy - 40.0 and y < 780.0:
        rt = rd / 54.0
        blend = rt * rt * (3.0 - 2.0 * rt)
        river_bed = -2.4 if rd < 20.0 else 0.8 + (rd - 20.0) * 0.12
        h = river_bed * (1.0 - blend) + h * blend

    return round(h, 3)


def terrain_vertex_color(x: float, y: float, z: float) -> tuple[float, float, float, float]:
    """Stylized biome-blended vertex color matching DateE art direction."""
    if z < -0.5:
        return (0.48, 0.44, 0.34, 1.0)  # seabed
    if z < 2.2:
        return (0.89, 0.77, 0.56, 1.0)  # sandy beach
    if z > 105.0:
        return (0.94, 0.96, 0.99, 1.0)  # snow peaks
    if z > 66.0:
        t = (z - 66.0) / 39.0
        return (0.42 * (1 - t) + 0.86 * t, 0.40 * (1 - t) + 0.88 * t, 0.39 * (1 - t) + 0.92 * t, 1.0)
    if z > 38.0:
        return (0.28, 0.46, 0.25, 1.0)  # alpine forest
    # Autumn/sakura hint near Romantic/Nature, warm lush meadow elsewhere
    if math.hypot(x - 270.0, y + 620.0) < 110.0:
        return (0.36, 0.62, 0.30, 1.0)
    if math.hypot(x - 560.0, y - 360.0) < 220.0:
        return (0.26, 0.52, 0.26, 1.0)
    t = 0.5 + 0.5 * math.sin(x / 180.0 + y / 220.0)
    return (0.30 + 0.12 * t, 0.56 + 0.06 * t, 0.25 + 0.04 * t, 1.0)


ROAD_NETWORK = {
    "central_ring": [(math.cos(a) * 145.0, math.sin(a) * 145.0) for a in [i * math.pi / 12 for i in range(25)]],
    "grand_avenue_ew": [(-760, 20), (-520, 30), (-310, 45), (0, 0), (220, -35), (420, -60), (620, 120)],
    "heritage_boulevard_ns": [(-60, -310), (-35, -140), (0, 0), (-70, 185), (-140, 390), (-120, 620)],
    "coast_promenade": [(-640, -290), (-380, -305), (-140, -320), (80, -310), (290, -255), (500, -220)],
    "university_road": [(-620, 110), (-510, 290), (-380, 410), (-140, 390), (150, 360), (480, 350)],
    "mountain_trail": [(-120, 620), (-40, 720), (40, 810), (-180, 860)],
    "metro_rail_line": [(-820, 90), (-460, 90), (-60, 50), (240, 10), (540, 180), (760, 420)],
    "cable_car_line": [(-130, 430), (-110, 680), (-80, 890)],
    "ferry_route": [(-140, -455), (40, -560), (235, -595), (-480, -590)],
}


def build_chunk_grid() -> list[dict]:
    chunks = []
    origin = -CHUNK_COUNT * CHUNK_SIZE * 0.5
    for cy in range(CHUNK_COUNT):
        for cx in range(CHUNK_COUNT):
            x0 = origin + cx * CHUNK_SIZE
            y0 = origin + cy * CHUNK_SIZE
            mx, my = x0 + CHUNK_SIZE * 0.5, y0 + CHUNK_SIZE * 0.5
            # Assign nearest district by distance
            best_id, best_d = "open_terrain", 1e9
            for d in DISTRICTS:
                if d["loadMode"] == "isolated_scene":
                    continue
                dist = math.hypot(mx - d["center"][0], my - d["center"][1]) - d["radius"]
                if dist < best_d:
                    best_d = dist
                    best_id = d["id"]
            if best_d > 140.0 and terrain_height(mx, my) < -0.5:
                best_id = "ocean_bay"
            chunks.append({
                "id": f"chunk_{cx:02d}_{cy:02d}",
                "grid": [cx, cy],
                "boundsBlenderXY": [x0, y0, x0 + CHUNK_SIZE, y0 + CHUNK_SIZE],
                "districtId": best_id,
                "sizeMeters": CHUNK_SIZE,
            })
    return chunks
