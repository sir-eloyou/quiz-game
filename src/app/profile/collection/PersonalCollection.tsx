"use client";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {HeroModel} from "@/components/CharacterPicker";
import {CharacterPicture} from "@/components/CharacterPicture";
import {ShopItemThumbnail} from "@/components/ShopItemThumbnail";
import {CHARACTERS,freeHeroes,DEFAULT_LOOK,type CharacterLook} from "@/lib/characters";
import {SHOP_ITEMS} from "@/lib/shopCatalog";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
type Kind="hero"|"cosmetic";
type Source="class"|"public";
type Receipt={kind:Kind;sku:string;sources:Source[];firstVerifiedAt:string};
type Filter="Owned"|"All"|"Locked";
const free=new Set<string>(freeHeroes.map(x=>x.id));
const known=new Set(CHARACTERS.map(x=>String(x.id)));
const cosmetics=new Set(SHOP_ITEMS.map(x=>String(x.id)));
const perPage=6;
export function PersonalCollection({account}:{account:string}){
 const [items,setItems]=useState<Receipt[]|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const [kind,setKind]=useState<Kind>("hero"),[filter,setFilter]=useState<Filter>("All"),[page,setPage]=useState(0);
 const [look,setLook]=useState<CharacterLook>(DEFAULT_LOOK),[selected,setSelected]=useState<{kind:Kind;sku:string}>({kind:"hero",sku:DEFAULT_LOOK.characterId});
 const generation=useRef(0);
 const refresh=useCallback(async()=>{
  const request=++generation.current;setLoading(true);setError("");
  try{
   const client=createBrowserSupabaseClient();const {data:{user}}=await client.auth.getUser();
   if(!user||user.id!==account||user.is_anonymous)throw Error("Sign in again to see your collection.");
   const {data,error}=await client.rpc("quest_hero_collection");
   if(error||data?.error||!Array.isArray(data?.items))throw Error(typeof data?.error==="string"?data.error:"Collection temporarily unavailable. Try again.");
   const valid:Receipt[]=data.items.filter((x:Receipt)=>x&&((x.kind==="hero"&&known.has(x.sku))||(x.kind==="cosmetic"&&cosmetics.has(x.sku)))&&Array.isArray(x.sources)&&x.sources.every(s=>s==="class"||s==="public")&&typeof x.firstVerifiedAt==="string");
   if(generation.current===request)setItems(valid);
  }catch(e){if(generation.current===request){setItems(null);setError(e instanceof Error?e.message:"Collection unavailable.");}}
  finally{if(generation.current===request)setLoading(false);}
 },[account]);
 useEffect(()=>{
  void refresh();
  const client=createBrowserSupabaseClient();
  const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||(session?.user&&session.user.id!==account)){
    generation.current++;setItems(null);setLoading(false);setError("Sign in again to see your collection.");
   }
  });
  return()=>{generation.current++;subscription.unsubscribe();};
 },[account,refresh]);
 const receipt=(k:Kind,sku:string)=>items?.find(r=>r.kind===k&&r.sku===sku);
 const owned=(k:Kind,sku:string)=>k==="hero"&&free.has(sku)||!!receipt(k,sku);
 const candidates=kind==="hero"?CHARACTERS.map(x=>({sku:x.id,title:x.name})):SHOP_ITEMS.map(x=>({sku:x.id,title:x.title}));
 const visible=items!==null?candidates.filter(x=>filter==="All"||owned(kind,x.sku)===(filter==="Owned")):[],pageCount=Math.max(1,Math.ceil(visible.length/perPage)),safePage=Math.min(page,pageCount-1);
 const select=(k:Kind,sku:string)=>{
  setSelected({kind:k,sku});
  if(k==="hero"){const h=CHARACTERS.find(x=>x.id===sku);if(h)setLook({characterId:h.id,color:h.defaultColor,item:"none"});}
  else setLook(previous=>({...previous,rewards:sku}));
 };
 const selectedHero=CHARACTERS.find(x=>x.id===selected.sku),selectedCosmetic=SHOP_ITEMS.find(x=>x.id===selected.sku);
 const selectedReceipt=receipt(selected.kind,selected.sku);
 const heroCount=CHARACTERS.filter(x=>owned("hero",x.id)).length,cosmeticCount=SHOP_ITEMS.filter(x=>owned("cosmetic",x.id)).length;
 const sourceLabel=(s:Source)=>s==="class"?"Verified class rewards":"Public rewards";
 return <>
 <Link className="hc-back" href="/profile">← My profile</Link>
 <div className="hc-title"><div><span className="pf-tag">Your account</span><h1>Hero Collection</h1><p>Heroes and cosmetics verified from your existing rewards.</p></div><button className="pf-outline" disabled={loading} onClick={()=>void refresh()}>{loading?"Checking…":"Refresh collection"}</button></div>
 <div className="hc-notice"><strong>Collection preview only</strong><span>Nothing is purchased, equipped or changed in your games. Class and public balances stay separate.</span></div>
 {error&&<p role="alert" className="hc-alert">{error}</p>}
 {loading&&items===null&&<p role="status">Checking verified ownership…</p>}
 {items!==null&&<>
 <div className="hc-stats"><div><strong>{heroCount}/52</strong><span>Heroes available</span></div><div><strong>{cosmeticCount}/17</strong><span>Cosmetics owned</span></div><div><strong>Private</strong><span>Visible only to you</span></div></div>
 <div className="hc-layout"><section className="hc-preview"><span className="pf-tag">Preview · no equip</span><h2>{selected.kind==="hero"?selectedHero?.name:selectedCosmetic?.title}</h2><div className="hc-stage"><HeroModel value={look} /></div><strong>{owned(selected.kind,selected.sku)?(selected.kind==="hero"&&free.has(selected.sku)?"Available to everyone":"Verified ownership"):"Not owned · Preview only"}</strong>
 {selectedReceipt&&<div className="hc-provenance">{selectedReceipt.sources.map(s=><span key={s}>{sourceLabel(s)}</span>)}</div>}
 <p>Only verified item ownership is recorded. Class names, grades and coin balances are not copied here. No game loadout changes yet.</p></section>
 <section className="hc-list"><div className="hc-tabs" aria-label="Collection type">{(["hero","cosmetic"] as const).map(k=><button key={k} aria-pressed={kind===k} onClick={()=>{setKind(k);setPage(0);setFilter("All");}}>{k==="hero"?"Heroes":"Cosmetics"}</button>)}</div>
 <div className="hc-filter" aria-label="Ownership filter">{(["All","Owned","Locked"] as const).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);setPage(0)}}>{f}</button>)}</div>
 <div className="hc-catalog">{visible.slice(safePage*perPage,(safePage+1)*perPage).map(x=>{const h=CHARACTERS.find(a=>a.id===x.sku),c=SHOP_ITEMS.find(a=>a.id===x.sku);return <button key={kind+x.sku} className="hc-tile" aria-pressed={selected.kind===kind&&selected.sku===x.sku} onClick={()=>select(kind,x.sku)}><div className="hc-thumb">{kind==="hero"&&h?<CharacterPicture characterId={h.id} color={h.defaultColor} item="none"/>:c?<ShopItemThumbnail item={c}/>:null}</div><strong>{x.title}</strong><small>{owned(kind,x.sku)?kind==="hero"&&free.has(x.sku)?"Available":"Owned":"Locked"}</small></button>})}</div>
 {!visible.length&&<p>No items in this view.</p>}
 <div className="hc-pages"><button aria-label="Previous collection page" disabled={safePage===0} onClick={()=>setPage(safePage-1)}>←</button><span>Page {safePage+1}/{pageCount} · {visible.length} items</span><button aria-label="Next collection page" disabled={safePage+1>=pageCount} onClick={()=>setPage(safePage+1)}>→</button></div>
 </section></div>
 <p className="hc-foot">Existing class shop, class equipment and public rewards haven’t changed. Personal and class-specific equipment will be reviewed separately.</p></>}
 </>;
}
