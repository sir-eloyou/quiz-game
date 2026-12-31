"""Local-only responsive confirmation regression. Uses synthetic accounts; never writes to a service."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import urllib.request
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:3000"
MOCK = "http://127.0.0.1:54321"
CLASS = "00000000-0000-4000-8000-000000000003"
OUT = Path(os.environ.get("PIN_DIALOG_SCREENSHOTS", "/tmp/cq-pin-dialog-preview"))


def wait_for(url, proc, timeout=120):
    for _ in range(timeout):
        if proc.poll() is not None:
            raise RuntimeError("Local server exited before becoming ready")
        try:
            urllib.request.urlopen(url, timeout=3).close()
            return
        except Exception:
            time.sleep(1)
    raise RuntimeError("Local server did not start")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        cookie_path = str(Path(tmp) / "cookie")
        fixture = (
            'import s,{setTeacherFixture,cookieValue} from "./scripts/responsive-review-fixture.mjs";'
            'import {writeFileSync} from "node:fs";'
            f'setTeacherFixture({{id:"{CLASS}",name:"Fixture class",studentCount:2}});'
            f'writeFileSync({json.dumps(cookie_path)},cookieValue);s.listen(54321,"127.0.0.1");'
        )
        env = {**os.environ, "NEXT_PUBLIC_SUPABASE_URL": MOCK,
               "NEXT_PUBLIC_SUPABASE_ANON_KEY": "synthetic", "NEXT_TELEMETRY_DISABLED": "1"}
        with open(Path(tmp) / "servers.log", "w") as log:
            mock = subprocess.Popen(["node", "--input-type=module", "-e", fixture], cwd=ROOT, stdout=log, stderr=log)
            app = subprocess.Popen(["./node_modules/.bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3000"],
                                   cwd=ROOT, env=env, stdout=log, stderr=log)
            try:
                wait_for(MOCK + "/auth/v1/user", mock)
                wait_for(BASE, app)
                cookie = Path(cookie_path).read_text()
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(executable_path=os.environ.get("QUIZ_TEST_BROWSER", "/usr/bin/chromium"),
                                                 args=["--no-sandbox"])
                    for width, height in [(320, 480), (390, 844), (768, 1024), (1440, 900)]:
                        ctx = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
                        ctx.add_cookies([{"name": "sb-127-auth-token", "value": cookie, "url": BASE}])
                        writes = []
                        def route(r):
                            url = r.request.url
                            if url.startswith(MOCK + "/rest/v1/rpc/quest_student_identity") or url.startswith(MOCK + "/rest/v1/rpc/quiz_roster_cards"):
                                headers = {"Access-Control-Allow-Origin": BASE, "Access-Control-Allow-Headers": "*",
                                           "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Content-Type": "application/json"}
                                if r.request.method == "OPTIONS":
                                    return r.fulfill(status=204, headers=headers)
                                body = r.request.post_data_json
                                if body.get("op") == "teacher_roster":
                                    data = {"students": [{"id": "0001", "name": "Sample Student",
                                                          "status": "verified", "hasPIN": True}]}
                                elif url.endswith("quiz_roster_cards"):
                                    writes.append("synthetic-reset")
                                    data = {"ok": True}
                                else:
                                    data = {"classes": []}
                                return r.fulfill(status=200, headers=headers, body=json.dumps(data))
                            if url.startswith(BASE) or url.startswith(MOCK) or url.startswith(("data:", "blob:")):
                                return r.continue_()
                            return r.abort()
                        ctx.route("**/*", route)
                        page = ctx.new_page()
                        page.goto(BASE + "/classroom/classes/" + CLASS + "?tab=links", timeout=120000)
                        page.get_by_role("button", name="Reset PIN", exact=True).click(timeout=60000)
                        modal = page.get_by_role("dialog", name="Reset student PIN?")
                        modal.wait_for()
                        box = modal.bounding_box()
                        assert box and abs(box["x"] + box["width"]/2 - width/2) < 3, box
                        assert abs(box["y"] + box["height"]/2 - height/2) < 3, box
                        assert box["width"] <= width - 24 and box["height"] <= height - 24, box
                        style = modal.evaluate("e => ({padding:parseFloat(getComputedStyle(e).paddingLeft),radius:parseFloat(getComputedStyle(e).borderRadius)})")
                        assert style["padding"] >= 18 and style["radius"] >= 16, style
                        cancel = modal.get_by_role("button", name="Cancel")
                        confirm = modal.get_by_role("button", name="Confirm PIN reset")
                        assert cancel.is_visible() and confirm.is_visible() and not writes
                        page.screenshot(path=str(OUT / f"reset-pin-{width}.png"))
                        page.keyboard.press("Escape")
                        modal.wait_for(state="hidden")
                        assert not writes
                        page.get_by_role("button", name="Reset PIN", exact=True).click()
                        cancel.click()
                        modal.wait_for(state="hidden")
                        assert not writes
                        page.get_by_role("button", name="Reset PIN", exact=True).click()
                        confirm.click()
                        modal.wait_for(state="hidden")
                        assert writes == ["synthetic-reset"], writes
                        ctx.close()
                        print(f"PASS {width}x{height}: centered, padded, cancel/Escape safe, mock confirm once")
                    browser.close()
            finally:
                for p in (app, mock):
                    p.terminate()
                for p in (app, mock):
                    try:
                        p.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        p.kill()


if __name__ == "__main__":
    main()
