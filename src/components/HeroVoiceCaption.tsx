"use client";
import type { HeroVoice } from "./useHeroVoice";

export function HeroVoiceCaption({voice}:{voice:HeroVoice}){
  const {line,revealed,status}=voice;
  const quote=line.kind!=="Inspired reflection"&&line.kind!=="Original hero encouragement";
  return <section className="hero-voice-panel" aria-label="Hero voice and caption">
    <div className="hero-voice-bar">
      <span className="hero-voice-title"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3ZM16 9c2 1 2 5 0 6m3-9c4 3 4 9 0 12"/></svg> Hero voice</span>
      <button type="button" aria-label="Hero voice" aria-pressed={voice.voice} onClick={voice.toggle}>{voice.voice?"Voice on":"Voice off"}</button>
    </div>
    <div aria-live="polite" className="hero-voice-message">
      {revealed?<><p className="hero-voice-line">{quote?<q>{line.text}</q>:line.text}</p><p className="hero-voice-source">{line.kind}{line.reference&&<> · <a href={line.source} target="_blank" rel="noreferrer">{line.reference}</a></>}</p></>:<p>Tap the hero to hear a short inspiring message and see the caption.</p>}
      <small>{!voice.effects?"Effects are off; captions only.":!voice.voice?"Muted; captions still work.":status==="unavailable"?"A local speech voice is unavailable; read the caption instead.":status==="speaking"?"Speaking…":"Uses the device’s local voice."}</small>
    </div>
    <button type="button" className="hero-voice-play" onClick={voice.play} aria-label={revealed?"Replay hero message":"Hear hero message"}>{revealed?"Replay message":"Hear message"} <span aria-hidden="true">▶</span></button>
  </section>;
}
