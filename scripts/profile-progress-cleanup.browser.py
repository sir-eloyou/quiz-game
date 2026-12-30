"""Isolated synthetic Home/Profile/Vault UI verification; no production access."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
import importlib.util
source=Path(__file__).resolve().parent/"unified-hero-vault.browser.py"
spec=importlib.util.spec_from_file_location("hero_fixture",source)
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
evidence=Path(os.environ.get("QUIZ_TEST_PROOF","../profile-progress-cleanup-proof"));evidence.mkdir(exist_ok=True)

def check(browser,w,saver=True):
 ctx,p,calls,state=m.fixture(browser,w,saver=saver)
 p.goto(m.base+"/profile",timeout=120000)
 profile=p.locator("main.hv-page")
 profile.get_by_role("heading",name="My Progress",exact=True).wait_for(timeout=60000)
 hero=profile.locator(".hv-mainhero")
 assert hero.get_by_role("heading",name="Dragon",exact=True).is_visible()
 assert hero.locator(".hv-stage .hero-model").is_visible()
 assert hero.get_by_role("link",name="Open Hero Vault",exact=False).is_visible()
 assert not hero.locator(".hv-gear").count()
 wallet=profile.get_by_role("region",name="Public Rewards")
 assert wallet.get_by_text("45 coins",exact=True).is_visible() and wallet.get_by_text("420 public XP",exact=True).is_visible()
 assert wallet.get_by_role("link",name="Wallet",exact=False).get_attribute("href")=="/public-rewards"
 assert profile.get_by_role("heading",name="Achievements",exact=True).is_visible()
 assert not profile.get_by_text("Synthetic Science",exact=True).count()
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 p.screenshot(path=evidence/f"profile-{w}-{'saver' if saver else '3d'}.png",full_page=True,animations="disabled",timeout=90000)
 profile.get_by_role("link",name="View details",exact=False).click()
 p.get_by_role("tab",name="Progress",exact=True).wait_for(timeout=60000)
 assert p.get_by_role("tab",name="Progress",exact=True).get_attribute("aria-selected")=="true"
 vault=p.locator("main .hv-progress");wallet=vault.get_by_role("region",name="Public Rewards")
 wallet.get_by_text("45 coins",exact=True).wait_for(timeout=60000)
 assert vault.get_by_text("Synthetic Science",exact=True).is_visible()
 assert vault.get_by_text("95 coins",exact=True).is_visible()
 assert vault.get_by_text("60 coins",exact=True).is_visible()
 assert wallet.get_by_text("420 public XP",exact=True).is_visible()
 assert wallet.get_by_text("Public coins remain separate from class wallets",exact=False).is_visible()
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 p.screenshot(path=evidence/f"vault-progress-{w}-{'saver' if saver else '3d'}.png",full_page=True,animations="disabled",timeout=90000)
 p.get_by_role("tab",name="Heroes",exact=True).click()
 assert p.get_by_role("tab",name="Heroes",exact=True).get_attribute("aria-selected")=="true"
 p.get_by_role("tab",name="Gear & Pets",exact=True).click()
 assert p.get_by_role("tab",name="Gear & Pets",exact=True).get_attribute("aria-selected")=="true"
 assert p.locator(".hc-equipment-slot").count()==4
 assert state["default"]["hero"]=="dragon"
 assert not any(c[0] in ["quest_hero_collection_manage","quest_hero_journey"] and c[1] not in ["read",None] for c in calls)
 ctx.close()
 print("PASS Profile hero retained, progress deep link, separate verified wallets, Vault equipment, no writes",w,"Data Saver" if saver else "3D",flush=True)

def home(browser,w,signed):
 ctx,p,calls,state=m.fixture(browser,w,signed=signed)
 p.goto(m.base,timeout=120000)
 main=p.locator("main")
 main.get_by_text("How to play",exact=True).wait_for(timeout=60000)
 assert not main.locator(".quest-home-links").count()
 for label in ["Explore Heroes","My progress","Public Rewards"]:
  assert not main.get_by_role("link",name=label,exact=False).count(),label
 assert p.get_by_role("link",name="Hero Studio",exact=True).count()==1 # legacy footer preserved
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 p.screenshot(path=evidence/f"home-{w}-{'signed' if signed else 'guest'}.png",full_page=True,animations="disabled",timeout=90000)
 ctx.close()
 print("PASS Home redundant shortcuts gone, legacy hero route retained",w,signed,flush=True)

with sync_playwright() as p:
 b=p.chromium.launch(executable_path="/tmp/chromium",args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"])
 for w in [320,390,768,1366]:check(b,w)
 for w in [390,1366]:home(b,w,True);home(b,w,False)
 check(b,1366,False)
 b.close()
