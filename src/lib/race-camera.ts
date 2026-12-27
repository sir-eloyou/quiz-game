// Pure display-only race geometry. Scores/checkpoints are provided by the existing game.
export type TrackView = "follow"|"overview";
export const VIEW_SPAN=.42;
export const clamp=(n:number,min=0,max=1)=>Math.max(min,Math.min(max,Number.isFinite(n)?n:min));
export function scorePosition(score:number,distance:number){
 const n=Math.max(0,Number.isFinite(score)?score:0),max=Math.max(1,distance);
 return Math.min(.94,(n/(.5*max+n))*1.22);
}
export function followCamera(position:number,view:TrackView){
 return view==="overview"?0:clamp(position-VIEW_SPAN*.42,0,1-VIEW_SPAN);
}
export function raceEdge(position:number,camera:number,view:TrackView){
 if(view==="overview")return "";
 if(camera>0&&position<camera+.055)return "behind";
 if(camera<1-VIEW_SPAN-.0001&&position>camera+VIEW_SPAN-.055)return "ahead";
 return "";
}
