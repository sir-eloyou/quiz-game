/** Original procedural non-musical stadium applause, no external audio assets. */
export const APPLAUSE_SECONDS=4.2;
export function crowdApplause(rate:number):[Float32Array,Float32Array] {
  const length=Math.round(rate*APPLAUSE_SECONDS);
  const left=new Float32Array(length),right=new Float32Array(length);
  let seed=0x8ecfd6a1;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  // Distant crowd and reverberant clap tails: gradually swell then fade out.
  let rumble=0,hiss=0;
  for(let n=0;n<length;n++){
    const noise=rand()*2-1;rumble=.985*rumble+.015*noise;hiss=.72*hiss+.28*noise;
    const envelope=Math.min(1,n/(rate*.22))*Math.min(1,(length-n)/(rate*.7));
    // A low, irregular non-verbal stadium swell behind the individual claps.
    const swell=.67+.21*Math.sin(n/rate*5.1)+.12*Math.sin(n/rate*8.3);
    const crowd=(rumble*.25+hiss*.075)*envelope*swell;
    left[n]=crowd;right[n]=crowd*.96;
  }
  // Many independent hands, varying pan, attack, echo and strength.
  for(let k=0;k<214;k++){
    const start=Math.floor(rate*(.055+rand()*3.95));
    const duration=Math.floor(rate*(.06+rand()*.085));
    const amp=.055+rand()*.095,pan=rand(),l=Math.sqrt(1-pan),r=Math.sqrt(pan);
    let smooth=0,body=0;
    const decay=.012+rand()*.017,delay=Math.round(rate*(.022+rand()*.052));
    for(let n=0;n<duration&&start+n<length;n++){
      const noise=rand()*2-1;smooth=.84*smooth+.16*noise;body=.56*body+.44*noise;
      const time=n/rate;
      const env=Math.min(1,time/.0025)*Math.exp(-time/decay)*Math.min(1,(length-start-n)/(rate*.21));
      const pulse=amp*((noise-smooth)*.74+body*.26)*env;
      left[start+n]+=pulse*l;right[start+n]+=pulse*r;
      if(start+n+delay<length){left[start+n+delay]+=pulse*r*.29;right[start+n+delay]+=pulse*l*.29;}
    }
  }
  // Normalize peak and apply soft limiting; preserve headroom for other effects.
  let sum=0;for(let i=0;i<length;i++)sum+=left[i]*left[i]+right[i]*right[i];
  const rms=Math.sqrt(sum/(length*2)),gain=Math.min(5.5,.18/Math.max(.001,rms));
  for(let i=0;i<length;i++){const envelope=Math.min(1,i/(rate*.04),(length-i)/(rate*.12));left[i]=Math.tanh(left[i]*gain)*.84*envelope;right[i]=Math.tanh(right[i]*gain)*.84*envelope;}
  return [left,right];
}
