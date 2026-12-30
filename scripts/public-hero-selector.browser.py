from pathlib import Path
import os
import importlib.util
from playwright.sync_api import sync_playwright
spec=importlib.util.spec_from_file_location("vault_fixture",Path(__file__).with_name("unified-hero-vault.browser.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
evidence=Path(os.environ.get("QUIZ_TEST_PROOF","../public-hero-selector-proof"));evidence.mkdir(exist_ok=True)
def signed(browser,w,saver=True):
 ctx,p,calls,state=m.fixture(browser,w,saver=saver)
 state["default"]["hero"]="owl"
 p.goto(m.base+"/match?quiz="+m.quiz,timeout=120000)
 summary=p.locator(".match-current-choice");wallet=p.locator(".match-public-wallet-row")
 summary.get_by_role("button",name="Owl · Change hero",exact=True).wait_for(timeout=60000)
 summary.get_by_text("Main Hero",exact=False).wait_for()
 assert wallet.bounding_box()["y"]<p.locator(".duel-profile").bounding_box()["y"]
 assert not p.locator(".match-gallery").count()
 p.screenshot(path=evidence/f"closed-{w}-{'saver' if saver else '3d'}.png",full_page=True,animations="disabled",timeout=90000)
 summary.get_by_role("button",name="Owl · Change hero",exact=True).click()
 panel=p.locator(".match-gallery")
 panel.locator("[data-renderer=illustration]" if saver else '[data-renderer="3d"]').wait_for(timeout=90000)
 assert panel.locator("canvas").count()==(0 if saver else 1)
 assert panel.get_by_text("Current Main Hero",exact=False).is_visible()
 assert panel.get_by_role("button",name="Character Owl",exact=True).get_attribute("aria-description")=="Current Main Hero"
 assert panel.get_by_role("button",name="Set as Main Hero",exact=True).count()==0
 assert panel.get_by_role("button",name="Character Dragon",exact=True).count()==0
 p.screenshot(path=evidence/f"current-{w}-{'saver' if saver else '3d'}.png",full_page=True,animations="disabled",timeout=90000)
 panel.get_by_role("button",name="Character Fox",exact=True).click()
 assert panel.get_by_role("button",name="Use Fox for this match",exact=True).is_visible()
 assert panel.get_by_role("button",name="Set as Main Hero",exact=True).is_visible()
 assert panel.get_by_role("button",name="Use Fox for this match",exact=True).evaluate("e=>getComputedStyle(e).backgroundColor")=="rgb(130, 238, 216)"
 assert panel.get_by_role("button",name="Set as Main Hero",exact=True).evaluate("e=>getComputedStyle(e).borderTopColor")=="rgb(217, 181, 111)"
 assert summary.locator(".match-main-badge").count()==1 and state["default"]["hero"]=="owl"
 assert not any(x[0]=="quest_hero_play" and x[1]!="read" for x in calls)
 p.screenshot(path=evidence/f"other-{w}-{'saver' if saver else '3d'}.png",full_page=True,animations="disabled",timeout=90000)
 panel.get_by_role("button",name="Set as Main Hero",exact=True).click()
 p.get_by_text("Main Hero saved. Use for this match",exact=False).wait_for(timeout=60000)
 assert state["default"]["hero"]=="fox" and summary.locator(".match-main-badge").count()==0
 # Saving the preference must not change selected hero: the explicit Use action does.
 panel.get_by_role("button",name="Use Fox for this match",exact=True).click()
 summary.get_by_role("button",name="Fox · Change hero",exact=True).wait_for()
 assert summary.locator(".match-main-badge").count()==1
 summary.get_by_role("button",name="Fox · Change hero",exact=True).click();panel.get_by_role("button",name="Character Owl",exact=True).click()
 panel.get_by_role("button",name="Use Owl for this match",exact=True).click()
 assert state["default"]["hero"]=="fox"
 summary.get_by_role("button",name="Owl · Change hero",exact=True).wait_for()
 assert summary.locator(".match-main-badge").count()==0
 assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 p.get_by_role("button",name="Find group",exact=True).click()
 p.get_by_text("Synthetic public quiz",exact=True).first.wait_for(timeout=60000)
 find=next(x[2] for x in calls if x[0]=="quest_group" and x[1]=="find");assert find["hero"]=="owl" and not any(x in find for x in ["gear","rewards","classId","linkId"])
 assert state["default"]["hero"]=="fox" and len([x for x in calls if x[0]=="quest_hero_play" and x[1]=="set_main"])==1
 ctx.close();print("PASS public hero preview/temp/persistent and authorized matchmaking",w,"Data Saver" if saver else "3D",flush=True)
def guest(browser):
 ctx,p,calls,state=m.fixture(browser,390,signed=False)
 p.goto(m.base+"/match?quiz="+m.quiz,timeout=120000);summary=p.locator(".match-current-choice")
 summary.get_by_role("button",name="Choose Hero · Random",exact=True).click();panel=p.locator(".match-gallery")
 assert not panel.get_by_role("button",name="Set as Main Hero").count() and not panel.get_by_role("button",name="Character Dragon").count()
 panel.get_by_role("button",name="Character Fox",exact=True).click()
 summary.get_by_role("button",name="Hide heroes",exact=True).click()
 summary.get_by_role("button",name="Choose Hero · Random",exact=True).wait_for()
 assert all(x[0]!="quest_hero_play" for x in calls)
 ctx.close();print("PASS guest preview cancellation, free-only and no persistence",flush=True)
def fallback(browser):
 ctx,p,calls,state=m.fixture(browser,390)
 p.goto(m.base+"/match?quiz="+m.quiz,timeout=120000);summary=p.locator(".match-current-choice")
 summary.get_by_role("button",name="Fox · Change hero",exact=True).wait_for(timeout=60000)
 p.get_by_text("Your saved Main Hero is not public-eligible.",exact=False).wait_for()
 assert not summary.locator(".match-main-badge").count()
 summary.get_by_role("button",name="Fox · Change hero",exact=True).click();assert not p.get_by_role("button",name="Character Dragon").count()
 assert not any(x[0]=="quest_hero_play" and x[1]!="read" for x in calls)
 p.screenshot(path=evidence/"public-fallback-390.png",full_page=True,animations="disabled",timeout=90000)
 ctx.close();print("PASS class-only Main Hero public-safe fallback",flush=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path="/tmp/chromium",args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"])
 for w in [390,768,1366]:signed(b,w)
 signed(b,1366,False);guest(b);fallback(b);b.close()
