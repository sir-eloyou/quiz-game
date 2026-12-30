import json, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
base="http://127.0.0.1:3000";mock="http://127.0.0.1:54321"
account="00000000-0000-4000-8000-000000000099"
link="11111111-1111-4111-8111-111111111111";seat="22222222-2222-4222-8222-222222222222";code="1234567";quiz="33333333-3333-4333-8333-333333333333"
cookie=subprocess.check_output(["node","--input-type=module","-e",'import {cookieValue} from "./scripts/responsive-review-fixture.mjs";console.log(cookieValue)'],text=True).strip()
evidence=Path("../unified-hero-vault-proof");evidence.mkdir(exist_ok=True)
free=["fox","panda","dino","robot","cat","penguin","frog","astronaut","ot-deborah","ot-ruth","scripture-nephi"]
def fixture(browser,w,saver=True,signed=True,locked_wreath=False):
 ctx=browser.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
 if signed:ctx.add_cookies([{"name":"sb-127-auth-token","value":cookie,"url":base}])
 state={"default":{"hero":"dragon","gear":{"pet":"peace-dove","hair":"olive-wreath","outfit":"jordan-blue","gear":"bethlehem-star"}},"classHero":None}
 classes=[{"linkId":link,"label":"Synthetic Science","xp":540,"coins":95,"recentCompleted":18,"graded":25,"correct":21},{"linkId":"44444444-4444-4444-8444-444444444444","label":"Synthetic Scripture","xp":280,"coins":60,"recentCompleted":6,"graded":0,"correct":0}]
 items=[{"kind":"hero","sku":sku,"sources":src,"firstVerifiedAt":"2026-12-30T12:00:00Z"} for sku,src in [("bear",["class"]),("dragon",["class"]),("owl",["public"])]]
 items.extend({"kind":"cosmetic","sku":sku,"sources":["class"],"firstVerifiedAt":"2026-12-30T12:00:00Z"} for sku in ["peace-dove","olive-wreath","jordan-blue","bethlehem-star","puff"])
 if locked_wreath:
  items=[i for i in items if i["sku"]!="olive-wreath"];state["default"]["gear"].pop("hair")
 calls=[]
 def route(r):
  url=r.request.url
  if url.startswith(mock+"/rest/v1/rpc/"):
   headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"}
   if r.request.method=="OPTIONS":return r.fulfill(status=204,headers=headers)
   api=url.split("/")[-1];body=r.request.post_data_json or {};op=body.get("op");args=body.get("args",body if api=="join_game" else {});calls.append((api,op,args))
   if api=="quest_hero_journey":
    assert signed
    res={"account":account,"default":state["default"],"classes":classes,"public":{"xp":420,"coins":45,"rewardedMatches":21},"journey":{"xp":1240,"level":7,"nextXp":1400,"recentClassCompleted":24,"recentClassGraded":25,"recentClassCorrect":21,"verifiedQuests":45,"achievements":["First class quest","First public reward","Hero collector","Wardrobe unlocked"]}}
   elif api=="quest_hero_collection_manage" and op=="read":res={"account":account,"default":state["default"],"items":items,"classes":[{"linkId":x["linkId"],"label":x["label"],"coins":x["coins"]} for x in classes]}
   elif api=="quest_hero_collection_manage" and op=="save":
    assert args["expectedAccount"]==account;assert all(any(i["kind"]=="cosmetic" and i["sku"]==sku for i in items) for sku in args["gear"].values());state["default"]={"hero":args["hero"],"gear":args["gear"]};res={"ok":True,"default":state["default"]}
   elif api=="quest_hero_play":
    assert signed
    public=args["context"]=="public";eligible=free+(["owl"] if public else ["owl","dragon","bear"])
    if public:assert set(args)<=({"context","hero","expectedAccount"})
    if op!="read":assert args["expectedAccount"]==account
    if op=="set_main":assert args["hero"] in eligible;state["default"]["hero"]=args["hero"]
    if op=="set_class":state["classHero"]=args["hero"]
    if op=="clear_class":state["classHero"]=None
    main=state["default"]["hero"]
    res={"eligible":eligible,"mainHero":main if main in eligible else None,"selected":main if main in eligible else "fox"}
    if public:res["mainEligible"]=main in eligible
    else:res.update({"classHero":state["classHero"],"selected":state["classHero"] or main,"gear":state["default"]["gear"]})
   elif api=="join_game":
    assert body["p_character_id"] in free and "rewards" not in body
    res={"game_id":quiz,"join_code":"123456","player_id":seat,"quiz_title":"Synthetic classic game","character_id":body["p_character_id"],"character_color":body["p_character_color"],"character_item":body["p_character_item"]}
   elif api=="classroom" and op=="room_kind":res="class"
   elif api=="quest_linked_room" and op=="preview":res={"eligible":True,"linkId":link,"roomCode":code,"className":"Synthetic Science","studentName":"Sample player"}
   elif api=="quest_linked_room" and op=="join":
    assert args["personalHero"]=="owl" and args["look"]["characterId"]=="owl" and "rewards" not in args["look"] and "pin" not in args and "token" not in args
    res={"ok":True,"linkId":link,"seatId":seat}
   elif api=="quest_linked_room" and op=="state":res={"title":"Synthetic classroom quiz","total":1,"phase":"lobby","idx":-1,"left":0,"q":None,"board":[{"id":seat,"name":"Sample player","score":0,"previous":0,"streak":0,"answered":False,"look":{"characterId":"owl","color":"blue","item":"none","rewards":"peace-dove","personalSnapshot":True}}],"mine":seat,"host":False,"teamCount":0,"racing":False,"guest":False,"profile":{"xp":120,"coins":45,"unlocked":[]}}
   elif api in ("quest_group","quest_match") and op in ("find","state"):
    if op=="find":
     assert args["hero"] in free+["owl"] and not any(x in args for x in ["gear","rewards","classId","linkId"])
     state["matchHero"]=args["hero"]
    res={"phase":"ready","left":46000,"code":quiz,"mode":"classic","seat":0,"title":"Synthetic public quiz","round":0,"total":1,"players":[{"hero":state.get("matchHero","fox"),"score":0,"name":"Blue Comet","ready":False}]}
   elif api=="quest_public_rewards" and op=="read":res={"xp":420,"coins":45,"unlocked":["owl"],"equipped":"owl","dailyEarned":1,"dailyCap":6,"day":"2026-12-30"}
   elif api=="quest_access" and op=="library":res=[{"code":quiz,"title":"Synthetic public quiz","access":"public","count":15}]
   elif api=="quest_access" and op=="open":res={"code":quiz,"title":"Synthetic public quiz","access":"public","count":1,"guests":True,"questions":[{"id":"q1","kind":"Multiple choice","text":"Synthetic practice question","seconds":30,"points":1000,"options":[{"id":"a","text":"A","match":""},{"id":"b","text":"B","match":""}],"key":["a"]}]}
   elif api=="quest_live_activity":res={"items":[]}
   elif api=="quest_student_identity" and op=="mine":res={"classes":[]}
   else:res={"error":"Synthetic fixture unavailable"}
   return r.fulfill(status=200,headers=headers,body=json.dumps(res))
  if url.startswith((base,mock,"data:","blob:")):return r.continue_()
  r.abort()
 ctx.route("**/*",route);ctx.add_init_script("localStorage.setItem('cq-data-saver-v1','"+("on" if saver else "off")+"')")
 page=ctx.new_page();return ctx,page,calls,state
def responsive(browser,w,saver):
 ctx,page,calls,state=fixture(browser,w,saver)
 page.goto(base+"/profile",timeout=120000);page.get_by_text("My Main Hero",exact=True).wait_for(timeout=60000)
 assert page.locator(".hv-mainhero h2").inner_text()=="Dragon"
 assert page.get_by_role("link",name="Open Hero Vault").count()==1
 assert not page.get_by_text("Verified student links",exact=True).count() and not page.get_by_text("Joined classes",exact=True).count()
 assert page.get_by_text("Level 7 · Explorer").is_visible() and page.get_by_text("84%",exact=True).is_visible()
 if saver:
  page.locator(".hv-stage [data-renderer=illustration]").wait_for(timeout=60000);assert page.locator(".hv-stage canvas").count()==0
 else:
  page.locator('.hv-stage [data-renderer="3d"]').wait_for(timeout=90000);assert page.locator(".hv-stage canvas").count()==1
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 page.locator(".cq-profile").screenshot(path=evidence/f"profile-{w}-{'saver' if saver else '3d'}.png",timeout=30000)
 page.get_by_role("link",name="Open Hero Vault").click()
 page.get_by_text("43/52",exact=True).wait_for(timeout=60000)
 assert page.get_by_role("tab",name="Heroes").is_visible() and page.locator(".hc-tile").count()==6
 assert "Dragon" in page.locator(".hc-tile").first.inner_text() and "Main Hero" in page.locator(".hc-tile").first.inner_text()
 page.locator(".cq-profile").screenshot(path=evidence/f"vault-{w}.png",timeout=30000)
 page.get_by_role("tab",name="Gear & Pets").click()
 assert page.get_by_role("heading",name="Gear, pets & outfits").is_visible()
 assert page.get_by_text("5/17",exact=True).is_visible()
 page.locator(".cq-profile").screenshot(path=evidence/f"gear-{w}.png",timeout=30000)
 page.get_by_role("tab",name="Progress").click()
 page.get_by_text("Synthetic Science",exact=True).wait_for(timeout=60000)
 assert page.get_by_text("95 coins",exact=True).is_visible() and page.get_by_text("60 coins",exact=True).is_visible() and page.get_by_text("45 coins",exact=True).is_visible()
 assert page.get_by_text("21 rewarded matches",exact=True).is_visible()
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 page.locator(".cq-profile").screenshot(path=evidence/f"progress-{w}.png",timeout=30000)
 page.get_by_role("tab",name="Heroes").click();page.locator(".hc-tile").filter(has_text="Owl").click();page.get_by_role("button",name="Set as Main Hero").click()
 page.get_by_text("Main Hero saved. Future eligible games use it unless you choose another hero.",exact=True).wait_for()
 assert state["default"]["hero"]=="owl"
 page.reload(timeout=120000);page.get_by_text("43/52",exact=True).wait_for(timeout=60000);assert "Owl" in page.locator(".hc-tile").first.inner_text()
 ctx.close();print("PASS Profile/Vault",w,"Data Saver" if saver else "3D",flush=True)
def class_join(browser,w):
 ctx,page,calls,state=fixture(browser,w)
 page.goto(base+"/join?code="+code+"&link="+link,timeout=120000)
 page.get_by_role("region",name="Main Hero selection").wait_for(timeout=60000)
 page.get_by_text("Main Hero · Dragon",exact=True).wait_for(timeout=60000)
 page.get_by_text("This class follows your Main Hero.",exact=False).wait_for(timeout=60000)
 assert not page.get_by_role("button",name="Character Owl").count()
 page.get_by_role("button",name="Customize hero").click()
 page.get_by_role("button",name="Character Owl").click();assert state["default"]["hero"]=="dragon"
 assert page.get_by_role("button",name="Set as Main Hero").is_enabled()
 page.get_by_role("button",name="Use for this class").click()
 page.get_by_text("Class hero preference saved.",exact=True).wait_for();assert state["classHero"]=="owl" and state["default"]["hero"]=="dragon"
 page.get_by_role("button",name="Follow Main Hero").click();page.get_by_text("This class now follows your Main Hero.",exact=True).wait_for()
 page.get_by_role("button",name="Character Owl").click()
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 page.screenshot(path=evidence/f"join-{w}.png",full_page=True,animations="disabled",timeout=90000)
 page.get_by_role("button",name="Join game",exact=True).click()
 page.wait_for_url("**/room/"+code+"?student=1",timeout=60000)
 page.get_by_text("Synthetic classroom quiz",exact=True).first.wait_for(timeout=60000)
 page.get_by_text("Hero selected for this quiz.",exact=False).wait_for(timeout=60000)
 assert not page.get_by_role("button",name="Customize hero",exact=True).count()
 assert state["default"]["hero"]=="dragon"
 ctx.close();print("PASS linked class temporary choice",w,flush=True)
def practice(browser,w):
 ctx,page,calls,state=fixture(browser,w)
 page.goto(base+"/library#quiz="+quiz,timeout=120000);page.get_by_role("region",name="Practice hero selection").wait_for(timeout=60000)
 page.get_by_text("Main Hero · Dragon",exact=True).wait_for(timeout=60000)
 page.get_by_role("button",name="Change hero",exact=True).click()
 page.get_by_role("button",name="Character Owl").click()
 assert state["default"]["hero"]=="dragon"
 page.locator(".quest-library").screenshot(path=evidence/f"practice-{w}.png",timeout=30000)
 page.get_by_role("button",name="Start practice").click()
 page.get_by_text("Owl · Question",exact=False).wait_for(timeout=60000)
 assert state["default"]["hero"]=="dragon"
 ctx.close()
 ctx,page,calls,state=fixture(browser,w,signed=False)
 page.goto(base+"/demo/local-play",timeout=120000);page.get_by_role("region",name="Practice hero selection").wait_for(timeout=60000)
 page.get_by_role("button",name="Change hero",exact=True).click()
 assert not page.get_by_role("button",name="Set as Main Hero").count()
 assert all(x[0]!="quest_hero_play" for x in calls);ctx.close()
 print("PASS library practice and offline demo temporary picker",w,flush=True)
def public_match(browser,w,signed):
 ctx,page,calls,state=fixture(browser,w,signed=signed)
 page.goto(base+"/match",timeout=120000)
 page.get_by_role("button",name="Choose Hero · Random" if not signed else "Fox · Change hero").wait_for(timeout=60000)
 page.get_by_role("button",name="Choose Hero · Random" if not signed else "Fox · Change hero").click()
 if signed:
  assert page.get_by_text("Your saved Main Hero is not public-eligible.",exact=False).is_visible()
  assert not page.get_by_role("button",name="Character Dragon").count()
  page.get_by_role("button",name="Character Owl").click()
  page.get_by_role("button",name="Set as Main Hero").click();page.get_by_text("Main Hero saved.",exact=False).wait_for(timeout=60000)
  assert state["default"]["hero"]=="owl"
 else:
  assert not page.get_by_role("button",name="Set as Main Hero").count()
  assert all(x[0]!="quest_hero_play" for x in calls)
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 page.screenshot(path=evidence/f"public-{w}-{'signed' if signed else 'guest'}.png",full_page=True)
 ctx.close();print("PASS public safe picker",w,"signed" if signed else "guest",flush=True)
if __name__=="__main__":
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path="/tmp/chromium",args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"])
  for w in [390,768,1366]:responsive(b,w,True)
  responsive(b,1366,False)
  class_join(b,390);class_join(b,768)
  public_match(b,390,True);public_match(b,390,False)
  practice(b,390)
  b.close()
