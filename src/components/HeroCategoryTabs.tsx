"use client";
import { HERO_CATEGORIES, type HeroCategory } from "@/lib/scriptureHeroes";
export function HeroCategoryTabs({category,onChange}:{category:HeroCategory;onChange:(category:HeroCategory)=>void}) {
 return <div role="group" aria-label="Hero categories" className="flex flex-wrap gap-2">
  {HERO_CATEGORIES.map(c=><button key={c} type="button" aria-pressed={c===category} onClick={()=>onChange(c)} className={"rounded-xl border px-3 py-2 text-sm font-bold "+(c===category?"border-sun-400 bg-sun-400/15 text-sun-400":"border-white/15 text-white/75 hover:bg-white/10")}>{c}</button>)}
 </div>;
}
