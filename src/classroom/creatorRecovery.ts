import type { Settings } from "./smart";
import {kinds, type Quiz, type Question} from "./model";

export type Staged = {items: Question[]; selected: number[]; tab: number; settings?: Settings};
export type Backup = {quiz: Quiz; staged?: Staged; dirty:boolean; time:number};
const key=(owner:string,id:string)=>"cq.creator.v1:"+owner+":"+id;
export function checkpoint(owner:string,quiz:Quiz,dirty:boolean,staged?:Staged){
  try {
    const name=key(owner,quiz.id);
    if(!dirty&&!staged?.items.length)sessionStorage.removeItem(name);
    else sessionStorage.setItem(name,JSON.stringify({quiz,dirty,staged,time:Date.now()}));
    return true;
  }catch{return false}
}
function valid(q:Question){
  return q && kinds.includes(q.kind) && typeof q.text==="string" &&
    Array.isArray(q.options)&&q.options.every(o=>o&&typeof o.text==="string"&&typeof o.match==="string") &&
    Array.isArray(q.key)&&q.key.every(k=>typeof k==="string");
}
export function backups(owner:string){
  const list:Backup[]=[];
  try{
    for(const name of Object.keys(sessionStorage)){
      if(!name.startsWith(key(owner,"")))continue;
      try{
        const b:Backup=JSON.parse(sessionStorage.getItem(name)??"null");
        if(!Number.isFinite(b.time)||Date.now()-b.time>86400000){sessionStorage.removeItem(name);continue}
        if(name!==key(owner,b.quiz.id)||typeof b.quiz.title!=="string"||!Array.isArray(b.quiz.questions)||!b.quiz.questions.length||!b.quiz.questions.every(valid))continue;
        if(b.staged&&(!Array.isArray(b.staged.items)||!b.staged.items.every(valid)||!Array.isArray(b.staged.selected)||
          ![0,1,2].includes(b.staged.tab)||
          !b.staged.selected.every(i=>Number.isInteger(i)&&i>=0&&i<b.staged!.items.length)))continue;
        list.push(b);
      }catch{continue}
    }
  }catch{}
  return list.sort((a,b)=>b.time-a.time);
}
