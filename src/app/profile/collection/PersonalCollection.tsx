"use client";
import Link from "next/link";
import {ScriptureMasteryPanel} from "@/components/ScriptureMasteryPanel";
import {JourneyProgress} from "../HeroJourneyPanel";
import {useCallback,useEffect,useRef,useState} from "react";
import {HeroModel} from "@/components/CharacterPicker";
import {CharacterPicture} from "@/components/CharacterPicture";
import {ShopItemThumbnail} from "@/components/ShopItemThumbnail";
import {CHARACTERS,freeHeroes,DEFAULT_LOOK,heroCost,type CharacterLook,type CharacterId} from "@/lib/characters";
import {SHOP_ITEMS} from "@/lib/shopCatalog";
import {createBrowserSupabaseClient} from "@/lib/supabase/browser";
type Kind="hero"|"cosmetic";
type Source="class"|"public";
type Receipt={kind:Kind;sku:string;sources:Source[];firstVerifiedAt:string};
type Wallet={linkId:string;label:string;coins:number};
type Outfit={hero:CharacterId;gear:Record<string,string>};
type Filter="Owned"|"All"|"Locked";
const free=new Set<string>(freeHeroes.map(x=>x.id));
const known=new Set(CHARACTERS.map(x=>String(x.id)));
const cosmetics=new Set(SHOP_ITEMS.map(x=>String(x.id)));
const cleanDefault=(value:unknown):Outfit|null=>{
 if(!value||typeof value!=="object"||!("hero" in value)||!("gear" in value)||!known.has(String(value.hero))||!value.gear||typeof value.gear!=="object"||Array.isArray(value.gear))return null;
 const gear:Record<string,string>={};for(const [slot,sku] of Object.entries(value.gear))if(typeof sku==="string"&&SHOP_ITEMS.some(x=>x.slot===slot&&x.id===sku))gear[slot]=sku;
 return {hero:value.hero as CharacterId,gear};
};
const base:Outfit={hero:DEFAULT_LOOK.characterId,gear:{}};
const asLook=(value:Outfit):CharacterLook=>({characterId:value.hero,color:CHARACTERS.find(x=>x.id===value.hero)?.defaultColor??DEFAULT_LOOK.color,item:"none",rewards:Object.values(value.gear).join(",")});
const perPage=6;
export function PersonalCollection({account}:{account:string}){
 const [items,setItems]=useState<Receipt[]|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const [wallets,setWallets]=useState<Wallet[]>([]),[payer,setPayer]=useState(""),[pendingBuy,setPendingBuy]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [saved,setSaved]=useState<Outfit|null>(null),[draft,setDraft]=useState<Outfit>(base);
 const [vaultTab,setVaultTab]=useState<Kind|"progress"|"mastery">("hero");
 useEffect(()=>{if(new URLSearchParams(location.search).get("section")==="mastery")setVaultTab("mastery");},[]);
 const [kind,setKind]=useState<Kind>("hero"),[filter,setFilter]=useState<Filter>("All"),[page,setPage]=useState(0);
 const [tryOn,setTryOn]=useState(false),[previewHero,setPreviewHero]=useState(false),[selected,setSelected]=useState<{kind:Kind;sku:string}>({kind:"hero",sku:DEFAULT_LOOK.characterId});
 const generation=useRef(0),initial=useRef(false),operation=useRef(false);
 const rpc=useCallback(async(op:"read"|"buy"|"save",args:object)=>{
  const client=createBrowserSupabaseClient();const {data:{user}}=await client.auth.getUser();
  if(!user||user.id!==account||user.is_anonymous)throw Error("Sign in again to see your collection.");
  const {data,error}=await client.rpc("quest_hero_collection_manage",{op,args:op==="read"?args:{...args,expectedAccount:account}});
  if(error||data?.error||!data)throw Error(typeof data?.error==="string"?data.error:"Collection temporarily unavailable. Try again.");
  return data;
 },[account]);
 const refresh=useCallback(async()=>{
  const request=++generation.current;setLoading(true);setError("");
  try{
   const data=await rpc("read",{});
   if(data.account!==account||!Array.isArray(data.items)||!Array.isArray(data.classes))throw Error("Collection temporarily unavailable. Try again.");
   const valid:Receipt[]=data.items.filter((x:Receipt)=>x&&((x.kind==="hero"&&known.has(x.sku))||(x.kind==="cosmetic"&&cosmetics.has(x.sku)))&&Array.isArray(x.sources)&&x.sources.every(s=>s==="class"||s==="public")&&typeof x.firstVerifiedAt==="string");
   const verified:Wallet[]=data.classes.filter((x:Wallet)=>x&&typeof x.linkId==="string"&&typeof x.label==="string"&&Number.isSafeInteger(x.coins)&&x.coins>=0);
   if(generation.current===request){
    setItems(valid);setWallets(verified);setPayer(old=>verified.some(w=>w.linkId===old)?old:"");
    const value=cleanDefault(data.default);setSaved(value);
    if(!initial.current){initial.current=true;const outfit=value??base;setDraft(outfit);setTryOn(false);setPreviewHero(false);setSelected({kind:"hero",sku:outfit.hero});}
   }
  }catch(e){if(generation.current===request){setItems(null);setWallets([]);setPayer("");setError(e instanceof Error?e.message:"Collection unavailable.");}}
  finally{if(generation.current===request)setLoading(false);}
 },[account,rpc]);
 useEffect(()=>{
  void refresh();
  const client=createBrowserSupabaseClient();
  const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||(session?.user&&session.user.id!==account)){
    generation.current++;initial.current=false;setItems(null);setWallets([]);setPayer("");setDraft(base);setSaved(null);setTryOn(false);setPreviewHero(false);setLoading(false);setPendingBuy(false);setNotice("");setError("Sign in again to see your collection.");
   }
  });
  return()=>{generation.current++;subscription.unsubscribe();};
 },[account,refresh]);
 const receipt=(k:Kind,sku:string)=>items?.find(r=>r.kind===k&&r.sku===sku);
 const owned=(k:Kind,sku:string)=>k==="hero"&&free.has(sku)||!!receipt(k,sku);
 const candidates=kind==="hero"?[...CHARACTERS].sort((a,b)=>(a.id===(saved?.hero??base.hero)?-100:owned("hero",a.id)&&!free.has(a.id)?-10:0)-(b.id===(saved?.hero??base.hero)?-100:owned("hero",b.id)&&!free.has(b.id)?-10:0)).map(x=>({sku:x.id,title:x.name})):[...SHOP_ITEMS].sort((a,b)=>(Object.values(saved?.gear??{}).includes(a.id)?-10:0)-(Object.values(saved?.gear??{}).includes(b.id)?-10:0)).map(x=>({sku:x.id,title:x.title}));
 const visible=items!==null?candidates.filter(x=>filter==="All"||owned(kind,x.sku)===(filter==="Owned")):[],pageCount=Math.max(1,Math.ceil(visible.length/perPage)),safePage=Math.min(page,pageCount-1);
 const select=(k:Kind,sku:string)=>{
  setSelected({kind:k,sku});setPendingBuy(false);setNotice("");setTryOn(false);setPreviewHero(k==="hero");
 };
 const selectedHero=CHARACTERS.find(x=>x.id===selected.sku),selectedCosmetic=SHOP_ITEMS.find(x=>x.id===selected.sku);
 const selectedReceipt=receipt(selected.kind,selected.sku);
 const heroCount=CHARACTERS.filter(x=>owned("hero",x.id)).length,cosmeticCount=SHOP_ITEMS.filter(x=>owned("cosmetic",x.id)).length;
 const sourceLabel=(s:Source)=>s==="class"?"Verified class rewards":"Public rewards";
 const selectedOwned=owned(selected.kind,selected.sku),price=selected.kind==="hero"?heroCost:selectedCosmetic?.amount??0;
 const cosmeticInDraft=!!selectedCosmetic&&draft.gear[selectedCosmetic.slot]===selectedCosmetic.id;
 const cosmeticSaved=!!selectedCosmetic&&saved?.gear[selectedCosmetic.slot]===selectedCosmetic.id;
 const cosmeticPreview=selected.kind==="cosmetic"&&!!selectedCosmetic&&tryOn&&!cosmeticInDraft;
 const look=asLook(cosmeticPreview&&selectedCosmetic?{...draft,gear:{...draft.gear,[selectedCosmetic.slot]:selectedCosmetic.id}}:selected.kind==="hero"&&previewHero&&selectedHero?{...draft,hero:selectedHero.id}:draft);
 const persisted=saved??base,draftChanged=draft.hero!==persisted.hero||Object.keys(draft.gear).length!==Object.keys(persisted.gear).length||Object.entries(draft.gear).some(([slot,sku])=>persisted.gear[slot]!==sku);
 const wallet=wallets.find(w=>w.linkId===payer);
 const draftName=CHARACTERS.find(x=>x.id===draft.hero)?.name??draft.hero;
 const updateDraft=()=>{
  if(!selectedOwned)return;
  const next=selected.kind==="hero"&&selectedHero?{...draft,hero:selectedHero.id}:selected.kind==="cosmetic"&&selectedCosmetic?{...draft,gear:{...draft.gear,[selectedCosmetic.slot]:selectedCosmetic.id}}:draft;
  setDraft(next);setTryOn(false);setPreviewHero(false);setNotice("Added to your draft. Save equipped items to keep it.");
 };
 const removeSlot=(slot:string)=>{const gear={...draft.gear};delete gear[slot];const next={...draft,gear};setDraft(next);setTryOn(false);setPreviewHero(false);setNotice("Removed from draft; you still own the item. Save equipped items to keep the change.");};
 const buy=async()=>{
  if(!wallet||!pendingBuy||selectedOwned||operation.current)return;
  operation.current=true;setBusy(true);setError("");setNotice("");const request=generation.current;
  try{const result=await rpc("buy",{linkId:wallet.linkId,kind:selected.kind,sku:selected.sku});if(!result.ok)throw Error("Purchase unavailable.");
   if(request!==generation.current)return;
   setPendingBuy(false);setNotice(result.alreadyOwned?"Already owned. No coins charged.":`Purchased for ${result.charged} class coins. Your existing games and class equipment are unchanged.`);await refresh();
  }catch(e){if(request===generation.current){setError(e instanceof Error?e.message:"Purchase unavailable. Refresh before retrying.");setPendingBuy(false);}}
  finally{operation.current=false;setBusy(false);}
 };
 const setMain=async()=>{
  if(operation.current||!selectedHero||!selectedOwned)return;operation.current=true;setBusy(true);setError("");setNotice("");const request=generation.current;
  try{const result=await rpc("save",{hero:selectedHero.id,gear:saved?.gear??{}});const value=cleanDefault(result.default);if(!result.ok||!value)throw Error("Could not save Main Hero.");
   if(request===generation.current){setSaved(value);setDraft(old=>({...old,hero:value.hero}));setTryOn(false);setPreviewHero(false);setNotice("Main Hero saved. Future eligible games use it unless you choose another hero.");}
  }catch(e){if(request===generation.current)setError(e instanceof Error?e.message:"Could not save Main Hero.");}
  finally{operation.current=false;setBusy(false);}
 };
 const save=async()=>{
  if(operation.current)return;operation.current=true;setBusy(true);setError("");setNotice("");const request=generation.current;
  try{const result=await rpc("save",{hero:draft.hero,gear:draft.gear});const value=cleanDefault(result.default);if(!result.ok||!value)throw Error("Could not save personal default.");
   if(request===generation.current){setSaved(value);setDraft(value);setTryOn(false);setPreviewHero(false);setNotice("Main Hero look saved. Applies to future eligible class games; public games use public-safe heroes only.");}
  }catch(e){if(request===generation.current)setError(e instanceof Error?e.message:"Could not save. Try again.");}
  finally{operation.current=false;setBusy(false);}
 };
 return <>
 <Link className="hc-back" href="/profile">← My profile</Link>
 <div className="hc-title"><div><span className="pf-tag">Your account</span><h1>Hero Vault</h1><p>One collection. All your verified rewards.</p></div><button className="pf-outline" disabled={loading||busy} onClick={()=>void refresh()}>{loading?"Checking…":"Refresh collection"}</button></div>
 <div className="hv-vault-tabs" role="tablist" aria-label="Hero Vault sections">{(["hero","cosmetic","progress","mastery"] as const).map(t=><button role="tab" key={t} disabled={busy} aria-selected={vaultTab===t} onClick={()=>{setVaultTab(t);setTryOn(false);setPreviewHero(false);if(t==="hero"||t==="cosmetic"){setKind(t);setPage(0);setFilter("All");setPendingBuy(false);select(t,t==="hero"?(saved?.hero??base.hero):(SHOP_ITEMS.find(i=>owned("cosmetic",i.id))?.id??SHOP_ITEMS[0].id))}}}>{t==="hero"?"Heroes":t==="cosmetic"?"Gear & Pets":t==="mastery"?"Scripture Mastery":"Progress"}</button>)}</div>
 {vaultTab==="mastery"?<ScriptureMasteryPanel account={account}/>:vaultTab==="progress"?<JourneyProgress account={account}/>:<>
 <div className="hc-notice"><strong>Personal ownership · Separate class wallets</strong><span>Choose one class wallet only when purchasing. Main Hero is the default for eligible games; current seats and class/public balances stay separate.</span></div>
 {error&&<p role="alert" className="hc-alert">{error}</p>}{notice&&<p role="status" className="hc-feedback">{notice}</p>}
 {loading&&items===null&&<p role="status">Checking verified ownership…</p>}
 {items!==null&&<>
 <div className="hc-stats"><div><strong>{heroCount}/52</strong><span>Heroes available</span></div><div><strong>{cosmeticCount}/17</strong><span>Cosmetics owned</span></div><div><strong>Private</strong><span>Visible only to you</span></div></div>
 <div className="hc-layout"><section className="hc-preview"><span className="pf-tag">{selected.kind==="hero"?"Hero preview":"Item details"}</span><h2>{selected.kind==="hero"?selectedHero?.name:selectedCosmetic?.title}</h2>
 {selected.kind==="cosmetic"&&selectedCosmetic&&<p className="hc-item-description">{selectedCosmetic.description}</p>}
 <div className="hc-stage"><HeroModel value={look} />{cosmeticPreview&&<span className="hc-preview-banner" role="status">{selectedOwned?"TRY-ON · NOT SAVED":"TRY-ON · NOT OWNED"}</span>}</div>
 {selected.kind==="cosmetic"&&<div className="hc-tryon"><span>{cosmeticPreview?selectedOwned?"Preview only. Add to your look to equip.":"Preview only. Buying and saving are separate.":cosmeticInDraft?cosmeticSaved?"In your saved look.":"In your unsaved look.":"Showing your personal look without this item."}</span>
 {!cosmeticInDraft&&<button type="button" className="pf-outline" disabled={busy||loading} aria-pressed={cosmeticPreview} onClick={()=>setTryOn(v=>!v)}>{cosmeticPreview?"Remove preview":"Try on item"}</button>}</div>}
 <strong>{selectedOwned?(selected.kind==="hero"&&free.has(selected.sku)?"Available to everyone":"Verified ownership"):`Locked · ${price} coins`}</strong>
 {selectedReceipt&&<div className="hc-provenance">{selectedReceipt.sources.map(s=><span key={s}>{sourceLabel(s)}</span>)}</div>}
 {selectedOwned&&selected.kind==="cosmetic"&&cosmeticInDraft&&selectedCosmetic?<button className="pf-outline hc-action" type="button" disabled={busy||loading} onClick={()=>removeSlot(selectedCosmetic.slot)}>Unequip item</button>:selectedOwned?<button className="pf-action hc-action" disabled={busy||loading||(selected.kind==="hero"&&selected.sku===saved?.hero||selected.kind==="cosmetic"&&cosmeticInDraft)} onClick={selected.kind==="hero"?()=>void setMain():updateDraft}>{selected.kind==="hero"?selected.sku===saved?.hero?"Current Main Hero":"Set as Main Hero":cosmeticInDraft?"In your look":"Add to personal look"}</button>:
 <div className="hc-buy">
  <label htmlFor="hc-wallet">Pay from one class wallet</label>
  {wallets.length?<select id="hc-wallet" value={payer} disabled={busy||loading} onChange={e=>{setPayer(e.target.value);setPendingBuy(false)}}><option value="">Choose a verified class</option>{wallets.map(w=><option key={w.linkId} value={w.linkId}>{w.label} · {w.coins} coins</option>)}</select>:<p>No verified class wallet. <Link href="/my-classes">Connect your class</Link> to purchase.</p>}
  {!pendingBuy?<button className="pf-action hc-action" disabled={!wallet||wallet.coins<price||busy||loading} onClick={()=>setPendingBuy(true)}>Review purchase · {price} coins</button>:<div className="hc-confirm"><strong>Confirm purchase</strong><p>{wallet?.label}: {wallet?.coins} → {(wallet?.coins??0)-price} coins. Other class and public wallets stay separate.</p><div><button className="pf-outline" disabled={busy} onClick={()=>setPendingBuy(false)}>Cancel</button><button className="pf-action" disabled={busy||loading} onClick={()=>void buy()}>{busy?"Purchasing…":`Buy · ${price} coins`}</button></div></div>}
 </div>}
 </section>
 <section className="hc-list"><h2>{kind==="hero"?"My heroes":"Gear, pets & outfits"}</h2>
 <div className="hc-filter" aria-label="Ownership filter">{(["All","Owned","Locked"] as const).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{setFilter(f);setPage(0)}}>{f}</button>)}</div>
 <div className="hc-catalog">{visible.slice(safePage*perPage,(safePage+1)*perPage).map(x=>{const h=CHARACTERS.find(a=>a.id===x.sku),c=SHOP_ITEMS.find(a=>a.id===x.sku);return <button disabled={busy} key={kind+x.sku} className="hc-tile" aria-pressed={selected.kind===kind&&selected.sku===x.sku} onClick={()=>select(kind,x.sku)}><div className="hc-thumb">{kind==="hero"&&h?<CharacterPicture characterId={h.id} color={h.defaultColor} item="none"/>:c?<ShopItemThumbnail item={c}/>:null}</div><strong>{x.title}</strong><small>{owned(kind,x.sku)?kind==="cosmetic"&&c?draft.gear[c.slot]===c.id?(saved?.gear[c.slot]===c.id?"Owned · Equipped":"Owned · Draft selection"):saved?.gear[c.slot]===c.id?"Owned · Unsaved removal":"Owned":kind==="hero"&&x.sku===(saved?.hero??base.hero)?"✦ Main Hero":kind==="hero"&&free.has(x.sku)?"Free hero":receipt(kind,x.sku)?.sources.map(sourceLabel).join(" · ")||"Owned":`Locked · ${kind==="hero"?heroCost:c?.amount} coins`}</small></button>})}</div>
 {!visible.length&&<p>No items in this view.</p>}
 <div className="hc-pages"><button aria-label="Previous collection page" disabled={safePage===0} onClick={()=>setPage(safePage-1)}>←</button><span>Page {safePage+1}/{pageCount} · {visible.length} items</span><button aria-label="Next collection page" disabled={safePage+1>=pageCount} onClick={()=>setPage(safePage+1)}>→</button></div>
 </section></div>
 <section className="hc-default"><div><span className="pf-tag">Equipped Items</span><h2>{draftName}</h2><small>Choose which owned items your hero wears.</small><small>{draftChanged?"Unsaved changes":saved?"Saved on your account":"Not saved yet"} · Existing active game seats are not changed.</small></div><div className="hc-gear" aria-label="Selected equipment slots">{(["pet","hair","outfit","gear"] as const).map(slot=>{const cosmetic=SHOP_ITEMS.find(x=>x.id===draft.gear[slot]);const label={pet:"Pet",hair:"Headwear",outfit:"Outfit",gear:"Effect"}[slot];return <div className="hc-equipment-slot" key={slot}><small>{label}</small>{cosmetic?<button disabled={busy} aria-label={"Unequip "+cosmetic.title} onClick={()=>removeSlot(slot)}>{cosmetic.title} ×</button>:<span>None</span>}</div>})}</div><div className="hc-default-actions"><button className="pf-outline" disabled={busy} onClick={()=>{setTryOn(false);setPreviewHero(false)}}>Show equipped items</button><button className="pf-action" disabled={busy||loading} onClick={()=>void save()}>{busy?"Saving…":"Save equipped items"}</button></div></section>
 <p className="hc-foot">Choose a temporary hero or optional class override before joining; public matches accept free or public-owned heroes only.</p></>}
 </>}
 </>;
}
