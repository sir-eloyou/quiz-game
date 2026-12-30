"use client";
import {setDataSaver,useDataSaver} from "@/lib/dataSaver";
export function DataSaverToggle({compact=false}:{compact?:boolean}={}){
  const enabled=useDataSaver();
  return <button type="button" className="data-saver-toggle" aria-pressed={enabled} aria-label={compact?("Data Saver "+(enabled?"on":"off")):undefined}
    title="Uses lightweight hero illustrations and fewer background requests; questions and scoring stay the same."
    onClick={()=>setDataSaver(!enabled)}>{compact?<><span className="match-control-label">Data Saver</span><span className="match-control-status">{enabled?"On":"Off"}</span></>:<>Data Saver {enabled?"on":"off"}</>}</button>;
}
