type TugRow = {team?:number|null;hits?:number;last?:{correct:boolean|null}};
export type TugMotionSide = {players:number;hits:number;roundHits:number};

function sideOffset(sides:readonly TugMotionSide[], before:boolean) {
  const safe=(n:number)=>Number.isFinite(n)?Math.max(0,n):0;
  const [a,b]=sides.map(s=>Math.max(0,safe(s.hits)-(before?safe(s.roundHits):0))/Math.max(1,safe(s.players)));
  return (a-b)/Math.max(1,a,b)*33;
}

export function tugSideDirection(sides:readonly [TugMotionSide,TugMotionSide]):0|1|null {
  const change=sideOffset(sides,false)-sideOffset(sides,true);
  return Math.abs(change)<0.001?null:change>0?0:1;
}
export function tugPreviousMarker(sides:readonly [TugMotionSide,TugMotionSide]) {
  return 50-sideOffset(sides,true);
}

// Positive offset moves the rope marker left. A tie has no dragged player.
export function tugSidesFromRows(rows:readonly TugRow[]):[TugMotionSide,TugMotionSide] {
  return [0,1].map(team=>{
    const side=rows.filter(p=>p.team===team);
    return {players:side.length,hits:side.reduce((n,p)=>n+Math.max(0,p.hits??0),0),
      roundHits:side.filter(p=>p.last?.correct).length};
  }) as [TugMotionSide,TugMotionSide];
}
