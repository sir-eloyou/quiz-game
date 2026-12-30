import type {State} from "./model";
import "./connection-panel.css";

/** The authoritative server supplies host-only recent signals, never students'
 * personal IDs/credentials. Lack of a recent signal isn't a disconnect verdict. */
export function ConnectionPanel({s,online}:{s:State;online:boolean}){
  if(!s.host||s.phase==="finished"||!s.connectionRecent)return null;
  const joined=s.board.length;
  const recent=s.board.filter(p=>s.connectionRecent?.[p.id]===true).length;
  return <details className="sheet cq-connection-panel">
    <summary><span>Classroom attendance</span><strong>{joined} joined{s.enrolled!=null?" / "+s.enrolled+" enrolled":""}</strong></summary>
    {s.enrolled!=null&&<p>{Math.max(0,s.enrolled-joined)} {s.phase==="lobby"?"waiting to join":"did not join"} · based on this room’s roster</p>}
    <p>{online?recent+" recent signal"+(recent===1?"":"s"):"Connection interrupted · showing last confirmed signals"}</p>
    <small>“No recent signal” means no update in 15 seconds. A phone may be in the background, so this is not a confirmed disconnection.</small>
    <ul aria-label="Teacher-only player connections">
      {s.board.map(p=><li key={p.id}><span>{p.name}</span><strong data-recent={!!s.connectionRecent?.[p.id]}>{s.connectionRecent?.[p.id]?"Recent signal":"No recent signal"}</strong></li>)}
    </ul>
  </details>;
}
