import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
const browser=await chromium.launch({headless:true});
try{
 for(const mode of ['Classic','Racing Mode','Boss Battle','Tug of War']){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(mode==='Racing Mode')await page.addInitScript(()=>localStorage.setItem('quiz.studio.look.v1',JSON.stringify({characterId:'panda',color:'pink',item:'none'})));
  await page.goto('http://127.0.0.1:3000/demo/local-play');
  await page.getByRole('button',{name:new RegExp('^'+mode+'\\b')}).first().click();
  await page.getByRole('button',{name:'Start '+mode,exact:true}).click();
  if(mode==='Racing Mode'){await page.getByRole('button',{name:'Random move with panda',exact:true}).waitFor();await page.getByRole('button',{name:'Double points',exact:true}).click()}
  await page.getByRole('button',{name:'Mercury',exact:true}).click();
  if(mode==='Tug of War'){
   await page.getByText('Answer recorded. No answer or score is revealed until Tide has answered.').waitFor();
   await page.getByRole('button',{name:'Pass to Tide →'}).click();await page.getByRole('button',{name:'Ready',exact:true}).click();await page.getByRole('button',{name:'Venus',exact:true}).click();await page.getByRole('button',{name:'Next question →'}).click();await page.getByRole('button',{name:'Ready',exact:true}).click();await page.getByRole('button',{name:'4',exact:true}).click();await page.getByRole('button',{name:'Pass to Tide →'}).click();await page.getByRole('button',{name:'Ready',exact:true}).click();await page.getByRole('button',{name:'5',exact:true}).click();await page.getByRole('button',{name:'Finish →'}).click();await page.getByText('It’s a draw!').waitFor();
  }else{
   await page.getByRole('button',{name:'Next question →'}).click();await page.getByRole('button',{name:'5',exact:true}).click();await page.getByRole('button',{name:'Finish →'}).click();
   if(mode==='Boss Battle')await page.getByRole('heading',{name:'Titan defeated!'}).waitFor();
   else await page.getByRole('heading',{name:'Quiz complete!'}).waitFor();
   if(mode==='Racing Mode')await page.getByText(/300 points/).last().waitFor();
  }
  await page.getByText('Local practice only; no grades submitted.').waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await page.screenshot({path:'local-play-'+mode.replaceAll(' ','-')+'.png'});await page.close();console.log('PASS '+mode);
 }
}finally{await browser.close()}
