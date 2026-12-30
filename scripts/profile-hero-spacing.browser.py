"""Run from repository root with synthetic responsive-review-fixture and local Next."""
import importlib.util
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

spec = importlib.util.spec_from_file_location("vault", Path(__file__).with_name("unified-hero-vault.browser.py"))
vault = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vault)
vault.base = "http://127.0.0.1:" + os.getenv("PROFILE_PORT","3000")
vault.mock = "http://127.0.0.1:" + os.getenv("PROFILE_MOCK_PORT","54321")
out = Path("scripts/evidence/profile-hero-spacing")
out.mkdir(parents=True, exist_ok=True)


def check(browser, width, saver=False):
    ctx, page, calls, state = vault.fixture(browser, width, saver=saver)
    page.set_default_timeout(60000)
    page.goto(vault.base + "/profile")
    card = page.locator(".hv-mainhero")
    card.get_by_role("heading", name="Dragon", exact=True).wait_for()
    card.get_by_text("Equipped personal look").wait_for()
    model = card.get_by_role("button", name="Random move with Dragon")
    link = card.get_by_role("link", name="Open Hero Vault")
    assert link.get_attribute("href") == "/profile/collection"
    renderer = "illustration" if saver else "3d"
    card.locator(f'[data-renderer="{renderer}"]').wait_for()
    assert card.locator("canvas").count() == (0 if saver else 1)
    if not saver:
        assert card.locator("canvas").evaluate("c=>!!c.width && !c.getContext('webgl2').isContextLost()")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(650)
    # The complete baseline difference is the absence of align-self on this card.
    # Restore the UA initial value temporarily, keeping the same live WebGL scene.
    baseline = page.add_style_tag(content=".hv-profile > .hv-mainhero {align-self:auto}")
    def measure(phase):
        page.locator(".hv-profile").evaluate("e=>e.scrollIntoView({block:'start',behavior:'instant'})")
        metrics = card.evaluate("""el=>{
          const box=e=>{const r=e.getBoundingClientRect();return [r.x,r.y+scrollY,r.width,r.height]};
          const css=getComputedStyle(el), b=el.querySelector('.pf-action');
          const gap=el.getBoundingClientRect().bottom-b.getBoundingClientRect().bottom;
          return {gap, expected:parseFloat(css.paddingBottom)+parseFloat(css.borderBottomWidth),
            button:box(b),stage:box(el.querySelector('.hv-stage')),model:box(el.querySelector('canvas')||el.querySelector('.hero-model')),
            adjacent:box(document.querySelector('.hv-overview')),overflow:document.documentElement.scrollWidth-innerWidth}
        }""")
        assert metrics["overflow"] <= 1
        if not saver:
            page.screenshot(path=out/f"{phase}-{width}.png",animations="disabled")
        return metrics
    before = measure("before")
    baseline.evaluate("style=>style.remove()")
    after = measure("after")
    print(width, renderer, "bottom px", before["gap"], "->", after["gap"], "stage", after["stage"][2:], flush=True)
    assert abs(after["gap"]-after["expected"]) <= 1, after
    assert after["gap"] <= before["gap"] + 1
    for key in ["stage","model","button","adjacent"]:
        assert before[key] == after[key], (key,before,after)
    assert after["stage"][3] == (205 if width <= 650 else 310)
    assert after["button"][3] >= 44
    model.focus()
    page.keyboard.press("Tab")
    assert link.evaluate("e=>e===document.activeElement && e.matches(':focus-visible') && (getComputedStyle(e).outlineStyle!=='none'||getComputedStyle(e).boxShadow!=='none')")
    page.keyboard.press("Enter")
    page.wait_for_url("**/profile/collection")
    page.get_by_role("tab",name="Heroes",exact=True).wait_for()
    assert "Dragon" in page.locator(".hc-tile").first.inner_text()
    print("PASS unchanged model, button and adjacent bounds, keyboard Vault entry and equipped Dragon",flush=True)
    ctx.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("QUIZ_TEST_BROWSER","/usr/bin/chromium"),
        args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"])
    for w in [1440,768,390,320]:
        check(browser,w)
    check(browser,390,True)
    browser.close()
