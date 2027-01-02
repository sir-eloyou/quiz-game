// Use the same visible host control entry point, whether it is inline or in More.
export async function clickHostSecondary(page,name){
 const trigger=page.getByRole("button",{name:"More host controls",exact:true});
 await page.locator(".host-room-toolbar").waitFor();
 const compact=await trigger.isVisible();
 if(compact&&await trigger.getAttribute("aria-expanded")!=="true")await trigger.click();
 await page.getByRole("button",{name,exact:true}).click();
 if(compact&&await trigger.getAttribute("aria-expanded")==="true")await trigger.press("Escape");
}
