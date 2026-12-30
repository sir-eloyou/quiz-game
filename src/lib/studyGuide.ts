// Pure shared authoring/validation helpers. Guide content is separate from quiz questions and keys.
export type ReadingLink={label:string;url:string};
export type StudyDraft={overview:string;readings:ReadingLink[];reflection:string[]};
export type EditionStudyGuide=StudyDraft&{id:string;title:string};
export const emptyStudyGuide=():StudyDraft=>({overview:"",readings:[{label:"",url:""}],reflection:[""]});
const plain=(s:unknown,min:number,max:number)=>typeof s==="string"&&s.trim().replace(/\s+/g," ").length>=min&&s.trim().replace(/\s+/g," ").length<=max&&!/[<>\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(s);
export function checkedReadingUrl(raw:string){
 const v=raw.trim();if(v.length<12||v.length>500||!v.startsWith("https://")||/[\s<>"{}|\\]/.test(v))return false;
 try{const u=new URL(v);const host=u.hostname.toLowerCase();return /^https:\/\/[^/?#]+/.test(v)&&!u.username&&!u.password&&!u.port&&
   /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,63}$/.test(host)&&
   /^https:\/\/[a-zA-Z0-9.-]+(?:[/?#]|$)/.test(v)&&!/\.(local|localhost|internal|test|invalid|lan|home)$/.test(host);
 }catch{return false}
}
export function studyGuideIssue(g:StudyDraft|undefined,questions:{text:string}[]=[]):string{
 if(!g)return "";
 if(!plain(g.overview,20,1000))return "Write a plain-text overview of 20–1,000 characters.";
 if(!Array.isArray(g.readings)||g.readings.length<1||g.readings.length>8)return "Add 1–8 reading links.";
 const urls=new Set<string>();
 for(const r of g.readings){if(!r||!plain(r.label,2,70)||typeof r.url!=="string"||!checkedReadingUrl(r.url))return "Each reading needs a label and a valid public HTTPS URL (no credentials, explicit port or local address).";if(urls.has(r.url.trim()))return "Reading links must be distinct.";urls.add(r.url.trim());}
 if(!Array.isArray(g.reflection)||g.reflection.length<1||g.reflection.length>6||g.reflection.some(p=>!plain(p,10,250)))return "Add 1–6 distinct plain-text reflections of 10–250 characters.";
 const norm=(s:string)=>s.trim().replace(/\s+/g," ").toLowerCase(),p=g.reflection.map(norm);
 if(new Set(p).size!==p.length)return "Reflection prompts must be distinct.";
 if(questions.some(q=>{const t=norm(q.text);return t.length>=8&&[norm(g.overview),...p].some(v=>v.includes(t))}))return "Do not copy quiz questions verbatim into the guide.";
 return "";
}
export function safeEditionStudyGuide(data:unknown):EditionStudyGuide|undefined{
 if(!data||typeof data!=="object")return;const d=data as EditionStudyGuide;
 if(typeof d.id!=="string"||typeof d.title!=="string"||studyGuideIssue(d))return undefined;
 return {id:d.id,title:d.title,overview:d.overview,readings:d.readings.map(r=>({label:r.label,url:r.url})),reflection:[...d.reflection]};
}
