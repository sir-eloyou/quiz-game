"use client";
import { HERO_CATEGORIES, type HeroCategory } from "@/lib/scriptureHeroes";
export function HeroCategoryTabs({category,onChange}:{category:HeroCategory;onChange:(category:HeroCategory)=>void}) {
 return <div role="group" aria-label="Hero categories" className="hero-category-tabs">
  {HERO_CATEGORIES.map(c=><button key={c} type="button" aria-pressed={c===category} onClick={()=>onChange(c)} className="hero-category-tab">{c}</button>)}
 </div>;
}
