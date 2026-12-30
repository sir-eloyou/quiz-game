import type { State } from "./model";

type Versions = { version:string; boardVersion:string };
type Wire = State & {
 lobbyVersion?:string;
 lobbyBoardVersion?:string;
 lobbyUnchanged?:boolean;
 lobbyBoardUnchanged?:boolean;
 lobbyBoardColumns?:string[];
 lobbyBoardRows?:unknown[][];
};
const tag = (value:unknown): value is string => typeof value==="string" && /^[a-f0-9]{64}$/.test(value);

// Per effect/seat only, never persisted. Authorization is always server-side.
export class LobbySnapshot {
 private value?: State;
 private versions?: Versions;
 clear(){this.value=undefined;this.versions=undefined;}
 known(){return this.versions;}
 accept(wire:Wire):{state:State; unchanged:boolean}{
  const {lobbyVersion,lobbyBoardVersion,lobbyUnchanged,lobbyBoardUnchanged,lobbyBoardColumns,lobbyBoardRows,...snapshot}=wire;
  const versioned=wire.phase==="lobby"&&tag(lobbyVersion)&&tag(lobbyBoardVersion);
  if(lobbyUnchanged){
   if(!versioned||!this.value||this.versions?.version!==lobbyVersion||this.versions.boardVersion!==lobbyBoardVersion){
    this.clear();throw Error("Lobby refresh required.");
   }
   return {state:this.value,unchanged:true};
  }
  if(lobbyBoardUnchanged){
   if(!versioned||!this.value||this.versions?.boardVersion!==lobbyBoardVersion){
    this.clear();throw Error("Lobby roster refresh required.");
   }
   snapshot.board=this.value.board;
  }else if(lobbyBoardColumns!==undefined||lobbyBoardRows!==undefined){
   const cols=lobbyBoardColumns,rows=lobbyBoardRows;
   if(!versioned||!Array.isArray(cols)||!Array.isArray(rows)||!cols.includes("id")||!cols.includes("name")||!cols.includes("look")||new Set(cols).size!==cols.length||cols.some(c=>typeof c!=="string"||["__proto__","constructor","prototype"].includes(c))||!rows.every(r=>Array.isArray(r)&&r.length===cols.length)){
    this.clear();throw Error("Lobby roster refresh required.");
   }
   snapshot.board=rows.map(row=>Object.fromEntries(cols.map((column,i)=>[column,row[i]]))) as State["board"];
  }
  if(!Array.isArray(snapshot.board)){this.clear();throw Error("Room refresh required.");}
  if(versioned){this.value=snapshot;this.versions={version:lobbyVersion,boardVersion:lobbyBoardVersion};}
  else this.clear();
  return {state:snapshot,unchanged:false};
 }
}
