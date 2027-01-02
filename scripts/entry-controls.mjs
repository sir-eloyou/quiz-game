import assert from "node:assert/strict";
export async function enterJoinPicker(page){
 const hero=new URL(page.url()).searchParams.get("hero");
 await page.getByPlaceholder("Enter code or paste link").fill("1000001");
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 await page.waitForURL(u=>u.pathname==="/join"&&u.searchParams.get("play")==="1"&&u.searchParams.get("hero")===hero);
}
export async function showDemoTV(page){
 const trigger=page.locator(".host-room-toolbar").getByRole("button",{name:"TV",exact:true});
 await trigger.waitFor();
 assert.equal(await trigger.getAttribute("aria-expanded"),"false");
 await trigger.click();
 const panel=page.getByRole("region",{name:"TV settings"});
 await panel.getByRole("checkbox",{name:/Show current question text/}).waitFor();
 const box=await panel.boundingBox();
 assert(box&&box.x>=0&&box.x+box.width<=page.viewportSize().width+1);
}
