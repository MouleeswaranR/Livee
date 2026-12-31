// Local to each existing district. Preserve navigation and room IDs.
export const patio=[[-1.85,1.1],[5.2,1.15]]
// District-local accessible approaches. The same dimensions drive rendering and floor height.
export const ramps=[
  {i:4,x:-12,z:-8,end:2,width:5.8,startY:.51,endY:1.65},
  {i:7,x:0,z:19,end:29,width:4,startY:1.2,endY:.024},
  {i:8,x:0,z:50,end:54,width:8,startY:.9,endY:.085},
  {i:10,x:0,z:30,end:44,width:3.4,startY:1.72,endY:.024}
]
export const docks=[{i:0,x:-7,z:10},{i:1,x:-28,z:6},{i:4,x:-20,z:3}]
export const boards=[
  [-7,10],[-28,6],[6,10],[-14,24],[-20,3],[6,18],[8,8],[-5,29],
  [2.5,34],[6,25],[-33,14],[7,19]
]
export const benches=[
  [0,7.6,2.9],[0,-8.8,2.5],[0,-5.8,-5.2],[3,-10,24],
  ...[7,10].flatMap(i=>[-23,23].flatMap(x=>[6,12,18,24,30].map(z=>[i,x,z])))
]
