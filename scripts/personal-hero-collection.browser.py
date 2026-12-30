import json, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
base="http://127.0.0.1:3000"
mock="http://127.0.0.1:54321"
cookie=subprocess.check_output(["node","--input-type=module","-e",'import {cookieValue} from "./scripts/responsive-review-fixture.mjs";console.log(cookieValue)'],text=True).strip()
evidence=Path("../hero-collection-phase1-proof");evidence.mkdir(exist_ok=True)
items=[{"kind":"hero","sku":sku,"sources":src,"firstVerifiedAt":"2026-12-30T12:00:00Z"} for sku,src in [("bear",["class"]),("dragon",["class","public"]),("owl",["public"])]]
items.extend({"kind":"cosmetic","sku":sku,"sources":["class"],"firstVerifiedAt":"2026-12-30T12:00:00Z"} for sku in ["peace-dove","olive-wreath","puff"])
def run(browser,w,saver):
 ctx=browser.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
 ctx.add_cookies([{"name":"sb-127-auth-token","value":cookie,"url":base}])
 calls=[]
 def route(r):
  url=r.request.url
  if url.startswith(mock+"/rest/v1/rpc/quest_hero_collection"):
   headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"}
   if r.request.method=="OPTIONS":return r.fulfill(status=204,headers=headers)
   body=r.request.post_data_json;assert body in ({},None);calls.append(body)
   return r.fulfill(status=200,headers=headers,body=json.dumps({"items":items}))
  if url.startswith((base,mock,"data:","blob:")):return r.continue_()
  r.abort()
 ctx.route("**/*",route);ctx.add_init_script("localStorage.setItem('cq-data-saver-v1','"+("on" if saver else "off")+"')")
 page=ctx.new_page()
 page.goto(base+"/profile",timeout=120000)
 page.get_by_role("link",name="My Hero Collection →").click(timeout=60000)
 page.get_by_text("43/52",exact=True).wait_for(timeout=60000)
 assert page.get_by_text("3/17",exact=True).is_visible()
 assert page.locator(".hc-tile").count()==6
 assert page.get_by_text("Page 1/9 · 52 items",exact=True).is_visible()
 if saver:page.locator(".collection-main").screenshot(path=evidence/f"heroes-{w}.png",timeout=30000)
 page.get_by_role("button",name="Next collection page").click()
 assert page.get_by_text("Page 2/9 · 52 items",exact=True).is_visible()
 page.get_by_role("button",name="Locked",exact=True).click()
 assert page.get_by_text("Page 1/2 · 9 items",exact=True).is_visible()
 page.get_by_role("button",name="Owned",exact=True).click()
 assert page.get_by_text("Page 1/8 · 43 items",exact=True).is_visible()
 page.get_by_role("button",name="Next collection page").click()
 page.get_by_role("button",name="Dragon Owned").click()
 assert page.get_by_text("Verified class rewards",exact=True).is_visible() and page.get_by_text("Public rewards",exact=True).is_visible()
 page.get_by_role("button",name="Cosmetics",exact=True).click()
 assert page.get_by_text("Page 1/3 · 17 items",exact=True).is_visible()
 page.get_by_role("button",name="Owned",exact=True).click()
 assert page.locator(".hc-tile").count()==3
 page.get_by_role("button",name="Peace Dove Owned").click()
 assert page.get_by_text("Verified ownership",exact=True).is_visible()
 assert page.get_by_text("Verified class rewards",exact=True).is_visible()
 if saver:
  page.locator(".hc-stage [data-renderer=illustration] [data-reward=peace-dove]").wait_for(timeout=60000)
  assert page.locator(".hc-stage canvas").count()==0
 else:
  page.locator(".hc-stage [data-renderer='3d']").wait_for(timeout=90000)
  assert page.locator(".hc-stage canvas").count()==1
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 assert not page.get_by_role("button",name="Equip",exact=True).count()
 assert not page.get_by_role("button",name="Buy",exact=True).count()
 if saver:page.locator(".collection-main").screenshot(path=evidence/f"collection-{w}.png",timeout=30000)
 else:page.locator(".collection-main").screenshot(path=evidence/f"collection-{w}-3d.png",timeout=30000)
 page.get_by_role("button",name="Refresh collection").click()
 page.get_by_text("43/52",exact=True).wait_for()
 page.wait_for_function("!document.querySelector('.hc-title button').disabled")
 assert len(calls)>=2
 page.reload(timeout=120000);page.get_by_text("43/52",exact=True).wait_for(timeout=60000)
 assert page.get_by_text("3/17",exact=True).is_visible()
 ctx.close();print("PASS",w,"Data Saver" if saver else "WebGL",flush=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path="/tmp/chromium",args=["--no-sandbox","--disable-setuid-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
 for w in (390,768,1366):run(browser,w,True)
 run(browser,1366,False)
 browser.close()
