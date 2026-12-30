import json, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
base="http://127.0.0.1:3000"
mock="http://127.0.0.1:54321"
account="00000000-0000-4000-8000-000000000099"
cookie=subprocess.check_output(["node","--input-type=module","-e",'import {cookieValue} from "./scripts/responsive-review-fixture.mjs";console.log(cookieValue)'],text=True).strip()
evidence=Path("../hero-collection-phase2-proof");evidence.mkdir(exist_ok=True)
def run(browser,w,saver):
 items=[{"kind":"hero","sku":sku,"sources":src,"firstVerifiedAt":"2026-12-30T12:00:00Z"} for sku,src in [("bear",["class"]),("dragon",["class","public"]),("owl",["public"])]]
 items.extend({"kind":"cosmetic","sku":sku,"sources":["class"],"firstVerifiedAt":"2026-12-30T12:00:00Z"} for sku in ["peace-dove","olive-wreath"])
 wallets=[{"linkId":"11111111-1111-4111-8111-111111111111","label":"Synthetic Science","coins":100},{"linkId":"22222222-2222-4222-8222-222222222222","label":"Synthetic History","coins":200}]
 default=None;calls=[]
 ctx=browser.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
 ctx.add_cookies([{"name":"sb-127-auth-token","value":cookie,"url":base}])
 def route(r):
  nonlocal default
  url=r.request.url
  if url.startswith(mock+"/rest/v1/rpc/quest_hero_collection_manage"):
   headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"}
   if r.request.method=="OPTIONS":return r.fulfill(status=204,headers=headers)
   body=r.request.post_data_json;calls.append(body);op=body["op"];args=body["args"]
   if op=="read":assert args=={};payload={"account":account,"classes":wallets,"items":items,"default":default}
   elif op=="buy":
    assert args=={"linkId":wallets[0]["linkId"],"kind":"cosmetic","sku":"puff","expectedAccount":account}
    assert wallets[0]["coins"]==100
    wallets[0]["coins"]-=35
    items.append({"kind":"cosmetic","sku":"puff","sources":["class"],"firstVerifiedAt":"2026-12-30T12:00:00Z"})
    payload={"ok":True,"charged":35,"coins":65}
   elif op=="save":
    assert args=={"hero":"dragon","gear":{"pet":"puff"},"expectedAccount":account}
    default={"hero":args["hero"],"gear":args["gear"]};payload={"ok":True,"default":default}
   else:raise AssertionError("Forbidden operation")
   return r.fulfill(status=200,headers=headers,body=json.dumps(payload))
  if url.startswith((base,mock,"data:","blob:")):return r.continue_()
  r.abort()
 ctx.route("**/*",route);ctx.add_init_script("localStorage.setItem('cq-data-saver-v1','"+("on" if saver else "off")+"')")
 page=ctx.new_page();page.goto(base+"/profile",timeout=120000);page.get_by_role("link",name="My Hero Collection →").click(timeout=60000)
 page.get_by_text("43/52",exact=True).wait_for(timeout=60000);assert page.get_by_text("2/17",exact=True).is_visible()
 page.get_by_role("button",name="Owned",exact=True).click();page.get_by_role("button",name="Next collection page").click()
 page.get_by_role("button",name="Dragon Owned").click()
 page.get_by_role("button",name="Use as personal hero").click()
 page.get_by_role("button",name="Cosmetics",exact=True).click();page.get_by_role("button",name="Puff Locked · 35 coins").click()
 assert not page.get_by_role("button",name="Review purchase · 35 coins").is_enabled()
 page.locator("#hc-wallet").select_option(wallets[0]["linkId"])
 page.get_by_role("button",name="Review purchase · 35 coins").click()
 assert page.get_by_text("Synthetic Science: 100 → 65 coins. Other class and public wallets stay separate.").is_visible()
 assert wallets[0]["coins"]==100 and wallets[1]["coins"]==200
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 if saver:page.locator(".collection-main").screenshot(path=evidence/f"confirm-{w}.png",timeout=30000)
 page.get_by_role("button",name="Cancel",exact=True).click()
 assert not page.get_by_text("Confirm purchase",exact=True).is_visible() and wallets[0]["coins"]==100
 page.get_by_role("button",name="Review purchase · 35 coins").click()
 page.get_by_role("button",name="Buy · 35 coins").click()
 page.get_by_text("3/17",exact=True).wait_for(timeout=60000)
 assert wallets[0]["coins"]==65 and wallets[1]["coins"]==200
 assert not page.get_by_role("button",name="Buy · 35 coins").is_visible()
 page.get_by_role("button",name="Add to personal look").click()
 page.get_by_role("button",name="Save personal default").click()
 page.get_by_text("Personal default saved. Class and public game equipment have not changed.",exact=True).wait_for()
 assert default=={"hero":"dragon","gear":{"pet":"puff"}}
 if saver:
  page.locator(".hc-stage [data-renderer=illustration] g[fill='#65f5e0']").wait_for(timeout=60000)
  assert page.locator(".hc-stage canvas").count()==0
 else:
  page.locator('.hc-stage [data-renderer="3d"]').wait_for(timeout=90000);assert page.locator(".hc-stage canvas").count()==1
 page.locator(".collection-main").screenshot(path=evidence/f"saved-{w}-{'saver' if saver else '3d'}.png",timeout=30000)
 page.reload(timeout=120000);page.get_by_text("43/52",exact=True).wait_for(timeout=60000)
 assert page.get_by_text("3/17",exact=True).is_visible() and page.get_by_role("button",name="Remove Puff").is_visible()
 assert page.locator(".hc-default h2").inner_text()=="Dragon"
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 assert len([c for c in calls if c["op"]=="buy"])==1 and len([c for c in calls if c["op"]=="save"])==1
 ctx.close();print("PASS",w,"Data Saver" if saver else "actual WebGL",flush=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path="/tmp/chromium",args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"])
 for w in [390,768,1366]:run(browser,w,True)
 run(browser,1366,False);browser.close()
