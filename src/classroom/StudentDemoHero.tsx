"use client";
import {useEffect,useRef,useState} from "react";
import {CharacterPicker} from "@/components/CharacterPicker";
import {CharacterAvatar} from "@/components/CharacterAvatar";
import {characterName,type CharacterLook} from "@/lib/characters";

export function StudentDemoHero({look,picked,onChoose}:{look:CharacterLook;picked:boolean;onChoose:(look?:CharacterLook)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const [open,setOpen]=useState(false),[draft,setDraft]=useState(look);
  useEffect(()=>{if(open&&!dialog.current?.open)dialog.current?.showModal();},[open]);
  function close(){dialog.current?.close();setOpen(false);trigger.current?.focus();}
  function choose(value?:CharacterLook){onChoose(value);close();}
  return <div className="student-demo-hero">
    <div className="student-demo-hero-label"><CharacterAvatar {...look} size={48}/><span><small>Your demo hero</small><strong>{picked?characterName(look.characterId):"Random hero"}</strong><small>{picked?"Chosen for this demo":"Choose one or let us pick"}</small></span></div>
    <button ref={trigger} type="button" className="student-demo-choose-hero" onClick={()=>{setDraft(look);setOpen(true);}}>Choose hero</button>
    {open&&<dialog className="student-demo-hero-dialog" ref={dialog} aria-labelledby="student-demo-hero-title" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
      <div className="student-demo-hero-panel">
        <header className="line"><h2 id="student-demo-hero-title">Choose your demo hero</h2><button type="button" aria-label="Close hero chooser" autoFocus onClick={close}>×</button></header>
        <p>Try any available hero. Your choice is only used in this demo.</p>
        <div className="student-demo-hero-picker"><CharacterPicker value={draft} onChange={setDraft} compact/></div>
        <footer><button type="button" onClick={()=>choose()}>Random hero</button><button type="button" className="primary" onClick={()=>choose(draft)}>Use selected hero</button></footer>
      </div>
    </dialog>}
  </div>;
}
