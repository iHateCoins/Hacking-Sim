// M25.4 D: fictional segment membership and directional routing.
// Existing networks without a layout remain one flat LAN. No host networking.
export const segmentFor=(net,lan)=>net.segments?.find(s=>s.members.includes(lan))||null;
export function virtualReachable(g,net,source,user){
 const powered=m=>g.devicePowered(net,m);
 if(!Array.isArray(net.segments))return net.machines.filter(powered).map(m=>({m,segment:null,routed:false}));
 const gateway=net.machines.find(m=>m.isRouter),from=segmentFor(net,source);
 const routerRoot=source===gateway?.lan&&user==='root'&&powered(gateway);
 const reachable=to=>!!to&&(routerRoot||to.id===from?.id||!!(from&&gateway&&powered(gateway)&&net.routes?.some(r=>r.from===from.id&&r.to===to.id&&(!r.user||r.user===user))));
 return net.machines.filter(powered).flatMap(m=>{
  if(m===gateway)return from||routerRoot||source===m.lan?[{m,segment:null,routed:false}]:[];
  const to=segmentFor(net,m.lan);
  return reachable(to)?[{m,segment:to.id,routed:!!from&&from.id!==to.id}]:m.lan===source?[{m,segment:null,routed:false}]:[];
 });
}
export function segmentLabel(net,lan){return segmentFor(net,lan)?.id||null;}
