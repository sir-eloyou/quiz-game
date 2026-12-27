import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:3000';
const ids=['nephi','lehi','sariah','king-benjamin','ammon','helaman','captain-moroni','moroni'];
const names=['Nephi','Lehi','Sariah','King Benjamin','Ammon','Helaman','Captain Moroni','Moroni'];
const browser=await chromium.launch({headless:true});
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/heroes');
  await page.getByRole('heading',{name:'Book of Mormon heroes',exact:true}).waitFor();
  for(let i=0;i<ids.length;i++){
    const tile=page.locator('.studio-grid button').filter({has:page.getByRole('img',{name:names[i],exact:true})});
    await tile.click();
    await page.getByRole('heading',{name:names[i],exact:true}).waitFor();
    const response=await page.request.get(origin+'/characters/scripture-'+ids[i]+'.glb?v=7');
    assert.equal(response.status(),200);
    assert.equal((await response.body()).subarray(0,4).toString(),'glTF');
    assert.ok(await page.getByRole('button',{name:'Random move with '+names[i],exact:true}).isVisible());
    console.log('PASS Hero Studio: '+names[i]);
  }
  await page.locator('.studio-grid button').filter({has:page.getByRole('img',{name:'Nephi',exact:true})}).click();
  await page.getByRole('button',{name:'Save to home on this device',exact:true}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('quiz.studio.look.v1')).characterId),'scripture-nephi');
  await page.reload();
  await page.getByRole('heading',{name:'Nephi',exact:true}).waitFor();
  await page.goto(origin+'/demo/local-play');
  await page.getByRole('button',{name:/^Racing Mode/}).click();
  await page.getByRole('button',{name:'Start Racing Mode',exact:true}).click();
  await page.getByRole('button',{name:'Random move with scripture-nephi',exact:true}).waitFor();
  await page.getByRole('button',{name:'Mercury',exact:true}).click();
  await page.getByRole('button',{name:'Next question →'}).click();
  await page.getByRole('button',{name:'5',exact:true}).click();
  await page.getByRole('button',{name:'Finish →'}).click();
  await page.getByRole('heading',{name:'Quiz complete!',exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS saved Scripture hero in no-room Racing');
  await page.close();
} finally {await browser.close()}
