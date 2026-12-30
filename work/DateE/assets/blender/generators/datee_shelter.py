"""Pet Shelter, front at local -Y. Dimensions in metres."""
import math
import bpy
from datee_materials import get_mat
from datee_utils import make_box, make_ico, make_cylinder, make_empty, make_tube_between


def shelter(col):
    wood, dark, trim = 'wood_teak', 'wood_walnut', 'stone_limestone'
    tile, gold, light = 'roof_terracotta', 'metal_brass', 'emissive_lantern'
    green, iron = 'wood_painted_teal', 'metal_iron_dark'
    def at(x, y, z):
        return x-28, y+6, z
    def box(name, m, x,y,z,w,d,h, bevel=0, angle=0):
        return make_box(name, (w,d,h), at(x,y,z), (angle,0,0),
                        mat=get_mat(m), col=col, bevel=bevel)
    def oval(m,x,y,z,w,d,h):
        make_ico("Detail", (w,d,h), at(x,y,z), subdivisions=2, smooth=True, mat=get_mat(m), col=col)
    def rod(m,a,b,r):
        make_tube_between("Moulding",at(*a),at(*b),radius=r,segments=10,mat=get_mat(m),col=col)
    def disc(m,x,y,z,r):
        make_cylinder("Seal", radius=r, height=.08, segments=32,
                      location=at(x,y,z),rotation=(math.pi/2,0,0),mat=get_mat(m),col=col)
    make_empty("D11_PetShelter_ENT",at(0,-5.65,0),col=col,
               datee_id="D11_PetShelter.entrance",datee_anchor_kind="entrance")
    box("COL_D11_PetShelter",trim,0,0,2,12,9,4)["datee_collision"]="box"
    box("Plaster","stucco_cream",0,0,2.21,12,9,4.42,.06)
    box("Plinth",trim,0,0,.35,12.18,9.18,.7,.04)
    for i in range(12):
        box("Ashlar",trim,i-5.5,-4.6,.35,.99,.18,.68,.025)
    for s in [-1,1]:
        for t in [-1,1]:
            box("Corner",dark,s*5.86,t*4.41,2.53,.34,.34,3.7,.035)
            box("Capital",wood,s*5.86,t*4.41,4,.61,.56,.38,.04)
        for j in [-3,0,3]:
            box("Side",wood,s*6,j,2.15,.15,1.86,1.95,.025)
            box("Glass","glass_warm_glow",s*6.09,j,2.15,.08,1.58,1.64)
            box("Bar",wood,s*6.15,j,2.15,.1,.085,1.8)
            box("Bar",wood,s*6.15,j,2.15,.1,1.66,.08)
    for i in range(-6,7):
        box("Corbel",wood,i*.94,-4.7,4.03,.18,.55,.56,.03,.27)
    box("Fascia",dark,0,0,4.32,12.95,9.97,.23,.05)
    box("Eaves",wood,0,0,4.47,13.1,10.1,.13,.035)
    # Four hipped roof faces, rounded clay channels and raised ridge caps
    v=[at(x,y,4.5) for x,y in [(-6.5,-5),(6.5,-5),(6.5,5),(-6.5,5)]]
    v.extend([at(1.5,0,6.83),at(-1.5,0,6.83)])
    mesh=bpy.data.meshes.new("Hip")
    mesh.from_pydata(v,[],[(0,1,4,5),(1,2,4),(2,3,5,4),(3,0,5)])
    mesh.materials.append(get_mat(tile))
    col.objects.link(bpy.data.objects.new("Hip",mesh))
    for s in [-1,1]:
        for i in range(-21,22):
            x=i*.3
            d=min(5,6.5-abs(x))
            rod(tile,(x,5*s,4.5),(x,(5-d)*s,4.5+.466*d),.14)
        for i in range(-16,17):
            y=i*.3
            d=5-abs(y)
            rod(tile,(6.5*s,y,4.5),((6.5-d)*s,y,4.5+.466*d),.14)
        for t in [-1,1]:
            rod(tile,(6.5*s,5*t,4.55),(1.5*s,0,6.88),.2)
        for j in range(10):
            d=j*.5
            rod(tile,(d-6.5,s*(5-d),4.62+.466*d),(6.5-d,s*(5-d),4.62+.466*d),.043)
    rod(tile,(-1.6,0,6.88),(1.6,0,6.88),.21)
    for i in range(20):
        box("Pediment","stucco_apricot",0,-4.99,4.53+i*.077,4.26-i*.21,.33,.085)
    for s in [-1,1]:
        rod(dark,(2.22*s,-5.2,4.48),(0,-5.2,6.15),.14)
        rod(wood,(2.22*s,-5.22,4.63),(0,-5.22,6.3),.095)
    disc(gold,0,-5.21,5.14,.54)
    disc(trim,0,-5.27,5.14,.47)
    oval(dark,0,-5.34,5.03,.21,.055,.145)
    for i in [-.27,-.1,.1,.27]:
        oval(dark,i,-5.34,5.39-abs(i)*.54,.065,.05,.095)
    box("Frame",gold,0,-4.98,4.01,3.98,.38,.88,.12)
    box("Board",dark,0,-5.12,4.01,3.85,.21,.77,.09)
    for s in [-1,1]:
        x=s*1.78
        oval(gold,x,-5.24,4,.055,.05,.055)
        box("Sconce",iron,x,-4.66,2.44,.14,.28,.79,.03)
        box("Lantern",light,x,-4.9,2.5,.33,.33,.51,.04)
        for t in [-1,1]:
            box("Cage",iron,x+t*.166,-5.07,2.5,.036,.04,.54)
            box("Cap",iron,x,-4.91,2.5+t*.29,.45,.44,.09,.025)
        oval(iron,x,-4.9,2.89,.22,.22,.14)
        make_cylinder("Pot",.29,.41,.63,14,at(x,-5.12,.32),mat=get_mat(tile),col=col)
        oval("foliage_oak_b",x,-5.12,.79,.46,.4,.42)
        for k in range(8):
            oval("flower_cream",x+.32*math.sin(k),-5.38,.91+.15*math.cos(k),.1,.09,.105)
    for i in range(2):
        box("Step",trim,0,-5.17+i*.19,.09+i*.18,3.12-i*.31,1.7-i*.38,.18,.025)
    for x in [-3.7,0,3.7]:
        w=2.55 if x else 1.88
        box("Frame",dark,x,-4.59,2.09 if x else 1.8,w+.23,.23,2.15 if x else 2.98,.04)
        if not x:
            box("Door",green,0,-4.73,1.83,w,.12,2.84,.025)
            box("Panel",green,0,-4.83,.79,1.48,.12,.53,.04)
            rod(gold,(-.79,-4.91,1.27),(-.79,-4.91,1.68),.055)
        pane=w-.49 if not x else w
        box("Amber","glass_warm_glow",x,-4.81,2.09,pane,.06,1.82)
        for k in range(4):
            box("Mullion",wood if x else green,x+pane*(k/3-.5),-4.89,2.09,.075,.12,1.94,.01)
            box("Transom",wood if x else green,x,-4.89,1.18+.605*k,pane+.1,.12,.079,.01)
        if x:
            box("Planter",wood,x,-4.93,1.08,2.87,.59,.29,.04)
            box("Lip",dark,x,-4.94,1.21,2.98,.64,.095,.02)
            for k in range(14):
                u=x-1.29+k*.2
                oval("foliage_oak_b",u,-5,1.35,.24,.22,.2)
                oval(["flower_blush","flower_marigold","flower_cream"][k%3],u,-5.13,1.48+.08*math.sin(k*4),.14,.12,.14)
            for u in [x-.94,x+.94]:
                for j in range(5):
                    oval("foliage_oak_a",u+.065*(-1)**j,-5.31,1.32-j*.12,.081,.075,.14)
        for k in range(9):
            u=x+(k-4)*.349
            m="flower_marigold" if k%2==0 else "flower_cream"
            box("Canopy",m,u,-5.09,3.43,.35,1.22,.12,.026,.29)
            box("Valance",m,u,-5.64,3.18,.35,.12,.23,.03)
            oval(m,u,-5.64,3.09,.175,.062,.105)
