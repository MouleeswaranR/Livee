"""Apartment in shared/apartment.ts meters. The game replaces HallPreview with the saved hall."""
from datee_materials import get_mat
from datee_utils import make_box, make_cylinder, make_empty
from datee_props_gen import make_sofa, make_photo_frame


def make_starter_apartment(name="StarterApartment_001", location=(0, 0, 0), col=None):
    root = make_empty(name, location=location, col=col, datee_asset_type="apartment",
                      datee_rooms=4, datee_capacity_block=200)
    oak, walnut, teal = "wood_oak", "wood_walnut", "wood_painted_teal"
    ivory, white, brass = "marble_cream", "porcelain_white", "metal_brass"
    dark, cream, pink = "metal_iron_dark", "fabric_cream", "fabric_pink_soft"

    def room(label):
        return make_empty(label, col=col, parent=root)

    # Pass game coordinates x, height, z. Positive Blender Y points north.
    def box(label, material, x, y, z, w, h, d, bevel=0):
        make_box(label, size=(w, d, h), location=(x, -z, y), bevel=bevel, segments=2,
                 mat=get_mat(material), col=col, parent=group)

    def disk(label, material, x, y, z, radius, height):
        make_cylinder(label, radius=radius, height=height, location=(x, -z, y),
                      mat=get_mat(material), col=col, parent=group)

    def window(x, z, width):
        box("Light", "glass_warm_glow", x, 2.42, z, width, 2.25, .08)
        for dx in (-width/2, 0, width/2):
            box("Mullion", ivory, x+dx, 2.42, z+.065, .08, 2.4, .08)
        for dy in (1.26, 2.54, 3.58):
            box("Rail", ivory, x, dy, z+.065, width+.22, .1, .1)
        for side in (-1, 1):
            for k in range(4):
                box("Curtain", pink, x+side*(width/2+.14-k*.12), 2.32, z+.18+k%2*.06, .17, 2.86, .1, .035)

    group = room("HallPreview")
    group["datee_layer"] = "HallPreview"
    for i in range(20):
        box("Floor", "wood_floor_warm", 0, -.08, -3.8+i*.4, 8.9, .16, .397)
    box("HallWall", "stucco_peach", 0, 2.25, -4, 8.9, 4.5, .16)
    window(0, -3.86, 3.5)
    for s in (-1, 1):
        box("Partition", "stucco_peach", 4.45*s, 2.25, -1.05, .16, 4.5, 5.9)
        box("Lintel", walnut, 4.45*s, 2.96, 2.75, .21, .18, 1.74)
        for z in (1.9, 3.6):
            box("Jamb", walnut, 4.45*s, 1.45, z, .24, 2.9, .1)
    for x, w in [(-2.65, 3.6), (1.3, .9), (3.95, 1)]:
        box("Rail", "stucco_peach", x, .55, 4, w, 1.1, .16)
    make_sofa("Sofa", location=(-3.1, 0, 0), rotation=(0, 0, 1.5708),
              width=3.3, col=col, parent=group, fabric_key="fabric_velvet_teal")
    box("Rug", "fabric_sage", 0, .017, .2, 3.8, .034, 4.2)
    box("Desk", walnut, 2.58, 1.05, -2.72, 2.9, .16, 1.14)
    for x in (1.33, 3.8):
        box("Leg", oak, x, .52, -2.72, .12, 1.04, 1)
    make_photo_frame("Art", location=(2.9, 3.86, 2.52), seed=1, col=col, parent=group)
    box("Shelf", walnut, -3.1, 1.25, -3.4, 1.95, 2.5, .68)
    for y in (.52, 1.28, 2.04):
        for i in range(9):
            box("Book", [cream, teal, pink, oak][i%4], -3.84+i*.18, y, -3.05, .15, .54, .27)
    group = room("Bedroom")
    for i in range(18):
        box("Plank", "wood_floor_warm", -7.625, -.09, -3+i*.4, 6.35, .18, .397)
    box("BedroomBack", "stucco_lavender", -7.625, 2.1, -3.2, 6.35, 4.2, .16)
    box("BedroomWest", "stucco_lavender", -10.8, 2.1, .4, .16, 4.2, 7.2)
    box("BedroomRail", "stucco_lavender", -7.625, .55, 4, 6.35, 1.1, .16)
    window(-6.04, -3.06, 2.34)
    box("Rug", "fabric_sage", -8, .025, -.27, 3.87, .05, 3.6, .02)
    box("Frame", walnut, -8.65, .31, -1.35, 2.4, .46, 2.8, .06)
    box("Mattress", cream, -8.65, .63, -1.35, 2.31, .32, 2.73, .13)
    box("Quilt", pink, -8.65, .82, -.92, 2.33, .26, 1.93, .11)
    box("Throw", "fabric_velvet_teal", -8.65, .969, -.46, 2.32, .08, .59, .035)
    for i in range(8):
        box("Tuft", teal, -9.7+i*.30, 1.04, -2.78, .297, 1.72, .22, .07)
    for x in (-9.19, -8.11):
        box("Pillow", cream, x, .94, -2.24, .97, .33, .61, .14)
    box("Nightstand", oak, -6.55, .48, -2.2, .9, .91, .8, .04)
    disk("Lamp", brass, -6.55, 1.17, -2.2, .055, .53)
    disk("Shade", "emissive_lantern", -6.55, 1.52, -2.2, .29, .38)
    box("Wardrobe", walnut, -9.9, 1.42, 2.25, 1, 2.84, 2.2, .045)
    for s in (-1, 1):
        box("Door", oak, -9.38, 1.42, 2.25+s*.54, .065, 2.72, 1.04)
        box("Pull", brass, -9.31, 1.42, 2.25+s*.13, .06, .46, .05)
    group = room("Kitchen")
    for i in range(6):
        for j in range(7):
            box("Tile", ivory if (i+j)%2 else "stone_limestone", 4.98+i*1.058, -.09, -2.685+j*1.029, 1.05, .18, 1.02)
    box("KitchenWall", "stucco_cream", 7.625, 2.1, -3.2, 6.35, 4.2, .16)
    box("KitchenEast", "stucco_cream", 10.8, 2.1, .4, .16, 4.2, 7.2)
    box("KitchenRail", "stucco_cream", 7.625, .55, 4, 6.35, 1.1, .16)
    box("Splashback", "stucco_seafoam", 7.45, 1.58, -3.09, 4.8, 1.3, .06)
    for i in range(6):
        x = 5.45+i*.8
        box("Cupboard", teal, x, .51, -2.55, .785, 1, .98, .028)
        box("Handle", brass, x, .84, -2.04, .32, .046, .06)
        box("Overhead", oak, x, 2.65, -2.86, .785, 1.17, .5, .024)
        box("Handle", brass, x, 2.21, -2.59, .32, .046, .06)
    box("Worktop", ivory, 7.45, 1.04, -2.55, 4.85, .09, 1.06, .024)
    box("Oven", dark, 6.25, .5, -2.03, 1.05, .73, .08)
    box("Hob", dark, 6.25, 1.1, -2.55, 1.13, .06, .77)
    for x in (6, 6.5):
        for z in (-2.73, -2.38):
            disk("Burner", "metal_steel", x, 1.14, z, .15, .03)
    box("Sink", "metal_steel", 8.3, 1.1, -2.55, 1.1, .05, .62, .024)
    disk("Tap", brass, 8.3, 1.3, -2.88, .04, .43)
    box("Spout", brass, 8.3, 1.5, -2.73, .08, .08, .36)
    box("Fridge", white, 10.1, 1.18, -.45, .98, 2.36, 1.08, .07)
    box("Grip", dark, 9.58, 1.34, -.06, .08, .56, .05)
    box("Table", oak, 7.35, .78, .85, 1.7, .12, 1.1, .05)
    for x in (6.65, 8.05):
        for z in (.45, 1.25):
            box("Leg", walnut, x, .38, z, .12, .76, .12)
    for x in (6.9, 7.8):
        disk("Plate", white, x, .855, .85, .21, .03)
        disk("Stool", teal, x, .48, 1.37, .26, .12)
        disk("Pedestal", walnut, x, .23, 1.37, .09, .46)
    group = room("Restroom")
    box("BathFloor", ivory, 2.7, -.085, 5.8, 3.5, .17, 3.6)
    for x in (.95, 4.45):
        box("BathroomWall", "stucco_seafoam", x, 1.65, 5.8, .16, 3.3, 3.6)
    box("BathRail", "stucco_seafoam", 2.7, .55, 7.6, 3.6, 1.1, .16)
    box("Vanity", teal, 3.85, .5, 5.4, .8, 1, 1.25, .05)
    disk("Sink", white, 3.85, 1.09, 5.4, .34, .19)
    disk("Tap", brass, 4.14, 1.22, 5.4, .04, .45)
    box("Mirror", "glass_office", 4.34, 1.96, 5.4, .06, 1.3, 1.07)
    box("ShowerTray", white, 1.65, .12, 6.75, 1.22, .24, 1.26, .04)
    box("Glass", "glass_office", 2.25, 1.15, 6.75, .055, 2.24, 1.23)
    disk("Pipe", brass, 1.19, 1.37, 6.75, .035, 2.35)
    box("PipeArm", brass, 1.42, 2.52, 6.75, .49, .06, .06)
    disk("RainHead", "metal_steel", 1.64, 2.47, 6.75, .22, .06)
    disk("Bowl", white, 3.77, .32, 6.85, .34, .59)
    disk("Seat", ivory, 3.77, .64, 6.85, .37, .08)
    box("Tank", white, 4.13, .62, 6.85, .28, 1.14, .6, .05)
    for aid, x, z in [("hall.exit", 0, 4), ("hall.to_bed", -4.45, 2.75),
                      ("hall.to_kit", 4.45, 2.75), ("hall.to_bath", 2.6, 4)]:
        make_empty(aid, location=(x, -z, 0), col=col, parent=root, datee_id=aid, datee_anchor_kind="door")
    return root
