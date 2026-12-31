import React from "react";

// Names come only from the verified Bingo result, never from score ranking.
export function BingoWinnersPanel({names}:{names:readonly string[]}){
 return <section className="bingo-winners-panel" aria-label="Bingo winners">
  <div className="bingo-winners-heading"><span aria-hidden="true">✦</span><div>
   <small>LINE COMPLETION</small><h2>Bingo winners</h2>
  </div></div>
  {names.length?<>
   <p>{names.length===1?"Verified winning line":"Verified winning lines · "+names.length+" winners"}</p>
   <ul>{names.map((name,i)=><li key={i+":"+name}><span aria-hidden="true">🏅</span><strong>{name}</strong></li>)}</ul>
  </>:<p role="status">No verified Bingo winner. The points podium is separate.</p>}
 </section>;
}
