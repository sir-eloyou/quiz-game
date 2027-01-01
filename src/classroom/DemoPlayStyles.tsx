"use client";
import {GameScenePicker} from "@/components/GameScenePicker";
import type {HomeGameMode} from "@/lib/homeGameModes";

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
  const mode:HomeGameMode=current==="racing"||current==="boss"||current==="tug"||current==="bingo"?current:"classic";
  return <section className="team-options">
    <strong>Play style</strong>
    <GameScenePicker current={mode} onChoose={choose} label="Demo play style"/>
  </section>;
}
