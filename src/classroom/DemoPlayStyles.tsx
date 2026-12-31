"use client";

const styles = [
  ["classic","Classic"],
  ["racing","Racing Mode"],
  ["boss","Boss Battle"],
  ["tug","Tug of War"],
  ["bingo","Bingo"],
] as const;

export function demoStyleHref(student:boolean,mode:string,search:string) {
  const params=new URLSearchParams(search);
  params.set("mode",mode);
  return (student?"/demo/student":"/demo")+"?"+params.toString();
}

// Full navigation disposes the previous rehearsal's timers and channels.
export function DemoPlayStyles({student=false}:{student?:boolean}) {
  const current=typeof window==="undefined"?"classic":new URLSearchParams(window.location.search).get("mode")||"classic";
  function choose(mode:string) {
    if(mode===current)return;
    window.location.assign(demoStyleHref(student,mode,window.location.search));
  }
  return <section className="team-options">
    <strong>Play style</strong>
    <div className="line demo-play-style-options" role="group" aria-label="Demo play style">
      {styles.map(([mode,label])=><button key={mode} type="button"
        aria-pressed={current===mode} onClick={()=>choose(mode)}>{label}</button>)}
    </div>
    <p>{current==="bingo"?"Correct answers unlock a draw. Complete a line to win.":"Choose a demo game. Switching starts or restores that style’s separate rehearsal."}</p>
  </section>;
}
