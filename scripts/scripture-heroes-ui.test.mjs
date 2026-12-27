import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { SCRIPTURE_HEROES as roster, HERO_CATEGORIES } from '../src/lib/scriptureHeroes.ts';
const origin='http://127.0.0.1:3000';
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/heroes');
 await page.getByRole('heading',{name:'Heroes',exact:true,level:1}).waitFor();
 for(const category of HERO_CATEGORIES){
  await page.getByRole('button',{name:category,exact:true}).click();
  const collection=roster.filter(h=>h.category===category);
  assert.equal(await page.locator('.studio-grid button').count(),collection.length);
  for(const hero of collection){
   const tile=page.locator('.studio-grid button').filter({has:page.getByRole('img',{name:hero.name,exact:true})});
   await tile.click();
   await page.getByRole('heading',{name:hero.name,exact:true}).waitFor();
   const response=await page.request.get(origin+'/characters/'+hero.id+'.glb?v=8');
   assert.equal(response.status(),200);
   assert.equal((await response.body()).subarray(0,4).toString(),'glTF');
   assert.ok(await page.getByRole('button',{name:'Random move with '+hero.name,exact:true}).isVisible());
  }
  assert.equal(await page.locator('.studio-grid').getByRole('img',{name:'Fox',exact:true}).count(),0);
  console.log('PASS all '+category+' heroes ('+collection.length+')');
  await page.screenshot({path:'hero-'+category.replaceAll(' ','-')+'.png',fullPage:true});
 }
 // Preserve an existing saved BoM identity; select a new NT hero and confirm save/reload.
 await page.locator('.studio-grid button').filter({has:page.getByRole('img',{name:'Nephi',exact:true})}).click();
 await page.getByRole('button',{name:'Save to home on this device',exact:true}).click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('quiz.studio.look.v1')).characterId),'scripture-nephi');
 await page.reload();await page.getByRole('heading',{name:'Nephi',exact:true}).waitFor();
 await page.getByRole('button',{name:'New Testament',exact:true}).click();
 await page.locator('.studio-grid button').filter({has:page.getByRole('img',{name:'Mary Magdalene',exact:true})}).click();
 await page.getByRole('button',{name:'Save to home on this device',exact:true}).click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('quiz.studio.look.v1')).characterId),'nt-mary-magdalene');
 await page.reload();await page.getByRole('heading',{name:'Mary Magdalene',exact:true}).waitFor();
 await page.goto(origin);
 await page.getByRole('button',{name:'Random move with Mary Magdalene',exact:true}).waitFor();
 await page.getByRole('button',{name:'Old Testament',exact:true}).click();
 await page.getByRole('button',{name:'Random move with Deborah',exact:true}).waitFor();
 await page.goto(origin+'/join?hero=nt-peter');
 await page.getByRole('button',{name:'Character Peter',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Character Fox',exact:true}).count(),0);
 await page.getByRole('button',{name:'Book of Mormon',exact:true}).click();
 await page.getByRole('button',{name:'Character Nephi',exact:true}).click();
 await page.getByRole('button',{name:'Random move with Nephi',exact:true}).waitFor();
 await page.goto(origin+'/demo/local-play');
 await page.getByRole('button',{name:/^Racing Mode/}).click();
 await page.getByRole('button',{name:'Start Racing Mode',exact:true}).click();
 await page.getByRole('button',{name:'Random move with Mary Magdalene',exact:true}).waitFor();
 await page.getByRole('button',{name:'Mercury',exact:true}).click();
 await page.getByRole('button',{name:'Next question →'}).click();
 await page.getByRole('button',{name:'5',exact:true}).click();
 await page.getByRole('button',{name:'Finish →'}).click();
 await page.getByRole('heading',{name:'Quiz complete!',exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
 console.log('PASS saved NT hero, categories, home carousel, join picker and Racing');
 // Old saved ID still renders locally, while classic choices remain hidden.
 const legacy=await browser.newPage({viewport:{width:390,height:844}});
 await legacy.addInitScript(()=>localStorage.setItem('quiz.studio.look.v1',JSON.stringify({characterId:'fox',color:'orange',item:'none'})));
 await legacy.goto(origin+'/heroes');
 await legacy.getByRole('heading',{name:'Fox',exact:true}).waitFor();
 await legacy.getByText(/previously saved hero remains compatible/).waitFor();
 assert.equal(await legacy.locator('.studio-grid').getByRole('img',{name:'Fox',exact:true}).count(),0);
 console.log('PASS legacy saved Fox resolves, but is not selectable');
 await page.close();await legacy.close();
} finally {await browser.close()}
