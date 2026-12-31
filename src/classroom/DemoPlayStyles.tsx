"use client";

const styles = [
  ["classic","Classic"],
  ["racing","Racing Mode"],
  ["boss","Boss Battle"],
  ["tug","Tug of War"],
  ["bingo","Bingo"],
] as const;

// Demo-only navigation: each style has its own isolated rehearsal and saved
// state. Full navigation also disposes any previous demo timers and channels.
export function DemoPlayStyles({student=false}:{student?:boolean}) {
  const current=typeof window==="undefined"?"classic":new URLSearchParams(window.location.search).get("mode")||"classic";
  function href(mode:string) {
    const params=new URLSearchParams(window.location.search);
    params.set("mode",mode);
    return (student?"/demo/student":"/demo")+"?"+params.toString();
  }
  return <section className="team-options">
    <strong>Play style</strong>
    <div className="line" role="group" aria-label="Demo play style">
      {styles.map(([mode,label])=><a key={mode} className="btn" aria-current={current===mode?"true":undefined}
        style={current===mode?{outline:"2px solid #75e6d3",outlineOffset:"-2px"}:undefined}
        href={typeof window==="undefined"?(student?"/demo/student":"/demo")+"?mode="+mode:href(mode)}>{label}</a>)}
    </div>
    <p>{current==="bingo"?"Correct answers unlock a draw. Complete a line to win.":"Choose a demo game. Switching starts or restores that style’s separate rehearsal."}</p>
  </section>;
}
