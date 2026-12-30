// Local Three coordinates of the facade centre. The positive local Z axis points out.
type Site = [name:string,x:number,z:number,width?:number,yaw?:number,levels?:number,accent?:string]
const east=Math.PI/2, west=-east
export const sites:Site[][]=[
  [['Bloom Café',2,-4],['Bakery',-15.43,-11.85,10.5,-.22,3,'#b64051'],['Bookstore Café',17.22,-11.06,11,.18,2],
   ['Japanese Café',-26.22,-3.49,10,west+.12,2,'#ac3835'],['Indian Garden',27.74,-3.16,11.5,east-.08,2,'#dc7e21'],
   ['Sunbeam Mall',-33.91,14.94,16,west*.88,3],['Flower Shop',25.57,15.16,9,east*.8,2,'#b64671'],
   ['Sunset Rooftop',-16.4,-24.02,11.5,-.1,3],['Boutique',4.21,-24.26,12,.05,3,'#874065']],
  [['Sunset Terrace',-26,-5,22,0,10,'#b45043'],['Meadow Court',26,-5,22,0,10],
   ['Garden Villa',-2,-30,10,0,2],...[-38,-18,2,20,38].map((x,i):Site=>[
     ['Rose House','Maple House','Coastal House','Cottage','Sky House'][i],x,24,10,Math.PI,i===3?1:2,['#a44962','#9b3826','#de7831','#688441','#326278'][i]])],
  [['Cinema & Arcade',-28,-15,22,0,3,'#a12947'],['Concert Arena',28,-13,26,0,2,'#693e77'],['Ferris Wheel',0,-3],['Carousel',-28,21]],
  [['Forest Cabin',-28,-8.5,9,0,1,'#587136'],['Lake Bridge',0,18],['Waterfall',0,-20]],
  [['Beach Café',-12,-18,11,0,2,'#167784'],['Lighthouse',36,15],['Marina',-12,40]],
  [['University',0,-17,30,0,3,'#813846'],['Library',-41,-4,22,west,3],['Science Museum',41,-4,22,east,2,'#4c567c'],['Planetarium',28,39]],
  [['Meridian',-32,-16.5,18,0,12],['Sunbeam Tower',0,-20.5,18,0,16],['Horizon',32,-16.5,18,0,10],
   ['Exchange',-28,23.5,18,0,6],['Atelier',28,23.5,18,0,5],['Market Hall',0,31.5,18,0,3,'#ab5034']],
  [['Art Gallery',-24,-7,22,0,2,'#c55435'],['Music Studio',24,-8,16,0,2,'#784780'],['Open Stage',0,11]],
  [['Wedding Pavilion',0,-9],['Island Bridge',0,27]],
  [['Pine Lodge',-24,12,10,0,2,'#a63f3e'],['Ski Chalet',0,12,10,0,2],['Snow Cabin',24,12,10,0,2,'#615789']],
  [['Pet Shelter',-28,-1.5],['City Hall',0,-18,26,0,3,'#88412e'],['Post Office',28,-2,11,0,2,'#af3035'],['Festival Square',0,13]],
  [['Cloud Castle',0,5,16,0,4,'#704999'],['Magical Forest',-36,0],['Space Station',36,7]]
]
