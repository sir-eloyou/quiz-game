"use client";
import {setDataSaver,useDataSaver} from "@/lib/dataSaver";
export function DataSaverToggle(){
  const enabled=useDataSaver();
  return <button type="button" className="data-saver-toggle" aria-pressed={enabled}
    title="Uses lightweight hero illustrations and fewer background requests; questions and scoring stay the same."
    onClick={()=>setDataSaver(!enabled)}>Data Saver {enabled?"on":"off"}</button>;
}
