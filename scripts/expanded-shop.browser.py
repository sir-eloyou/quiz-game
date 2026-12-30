from playwright.sync_api import sync_playwright
from pathlib import Path
import json, os, subprocess
base='http://127.0.0.1:3000'
mock='http://127.0.0.1:54321'
ident='11111111-1111-4111-8111-111111111111'
cookie=subprocess.check_output(['node','--input-type=module','-e','import {cookieValue} from "./scripts/responsive-review-fixture.mjs"; console.log(cookieValue)'],text=True).strip()
evidence=Path('../hero-shop-pagination-proof');evidence.mkdir(exist_ok=True)
catalog={'peace-dove':('pet',35),'olive-wreath':('hair',25),'jordan-blue':('outfit',40),'dawn-rays':('gear',30)}
def run(browser,w,saver=False):
  state={'className':'Synthetic Scripture class','studentName':'Sample Student','xp':100,'coins':120,'unlocked':[],'look':{'characterId':'ot-deborah','color':'blue','item':'none'},'day':'2026-12-30','daily':{'finish':0,'correct':0,'streak':0},'claims':{},'gear':{},'inventory':[],'seasons':[],'history':[]}
  calls=[]
  ctx=browser.new_context(viewport={'width':w,'height':850},reduced_motion='reduce')
  ctx.add_cookies([{'name':'sb-127-auth-token','value':cookie,'url':base}])
  def route(r):
    url=r.request.url
    if url.startswith(mock+'/rest/v1/rpc/quest_linked_rewards'):
      headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS','Content-Type':'application/json'}
      if r.request.method=='OPTIONS':return r.fulfill(status=204,headers=headers)
      arg=r.request.post_data_json;calls.append(arg)
      assert arg['args']['linkId']==ident
      if arg['op'] in ('buy','wear','remove'):
        item=arg['args']['item'];slot,price=catalog[item];assert set(arg['args'])=={'linkId','item'}
        if arg['op']=='buy' and item not in state['inventory']:
          assert state['coins']>=price
          state['coins']-=price;state['inventory'].append(item)
        if arg['op']=='remove':state['gear'].pop(slot,None)
        else:state['gear'][slot]=item
      return r.fulfill(status=200,headers=headers,body=json.dumps(state))
    if url.startswith((base,mock,'data:','blob:')):return r.continue_()
    r.abort()
  ctx.route('**/*',route)
  ctx.add_init_script("localStorage.setItem('cq-data-saver-v1','"+('on' if saver else 'off')+"')")
  page=ctx.new_page()
  page.goto(base+'/student?link='+ident+'&section=shop',timeout=120000)
  shop=page.locator('.reward-shop-expanded');shop.wait_for(timeout=60000)
  assert shop.locator('.shop-catalog button').count()==6
  nextbtn=shop.get_by_role('button',name='Next shop page')
  prevbtn=shop.get_by_role('button',name='Previous shop page')
  assert not prevbtn.is_enabled()
  found={}
  for pi,count in [(1,6),(2,6),(3,5)]:
    assert shop.locator('.shop-catalog button').count()==count
    assert shop.get_by_text(f'Page {pi}/3',exact=True).is_visible()
    tiles=shop.locator('[data-item-thumbnail]').evaluate_all('els=>els.map(e=>[e.getAttribute("data-item-thumbnail"),e.innerHTML])')
    assert len(tiles)==count
    for item,art in tiles:
      assert item not in found and art
      found[item]=art
    if w==390 and not saver:shop.locator(".shop-catalog").screenshot(path=evidence/f"catalog-page-{pi}-390.png")
    if pi<3:nextbtn.click()
  assert not nextbtn.is_enabled() and len(found)==17 and len(set(found.values()))==17
  shop.get_by_role('button',name='Headwear',exact=True).click()
  assert shop.locator('.shop-catalog button').count()==4 and nextbtn.count()==0
  shop.get_by_role('button',name='All',exact=True).click()
  assert shop.locator('.shop-catalog button').count()==6 and not prevbtn.is_enabled()
  pet=shop.get_by_role('button',name='Peace Dove Pets 35 coins')
  pet.click()
  assert state['inventory']==[]
  if saver:
    shop.locator('[data-renderer=illustration] [data-reward=peace-dove]').wait_for(timeout=60000)
    assert shop.locator('canvas').count()==0
  else:
    shop.locator('[data-renderer="3d"]').wait_for(timeout=60000)
    assert shop.locator('canvas').count()==1
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
  assert shop.locator('.shop-catalog button').evaluate_all('tiles=>tiles.every(t=>{const r=t.getBoundingClientRect(),v=t.querySelector("svg[data-item-thumbnail]").getBoundingClientRect();return v.left>=r.left&&v.right<=r.right+1&&v.top>=r.top&&v.bottom<=r.bottom+1&&v.width>=45&&v.height>=45;})')
  assert shop.locator('.shop-catalog button').evaluate_all('tiles=>tiles.every(t=>{const a=t.querySelector("strong"),b=t.querySelector("small"),c=t.querySelector(".gold");const r=t.getBoundingClientRect(),x=a.getBoundingClientRect(),y=b.getBoundingClientRect(),z=c.getBoundingClientRect();return x.bottom<=y.top+1&&y.bottom<=z.top+1&&[x,y,z].every(v=>v.left>=r.left&&v.right<=r.right+1&&v.bottom<=r.bottom+1);})')
  page.screenshot(path=evidence/f"shop-{w}{'-data-saver' if saver else '-3d'}.png",full_page=True)
  shop.get_by_role('button',name='Buy & equip · 35 coins').click()
  page.get_by_text('120 coins → 85 coins after purchase').wait_for()
  assert state['coins']==120
  page.get_by_role('button',name='Confirm purchase').click()
  page.get_by_role('status').filter(has_text='Peace Dove equipped').wait_for()
  assert state['coins']==85 and state['inventory']==['peace-dove']
  page.reload(timeout=120000)
  shop.wait_for(timeout=60000)
  shop.get_by_role('button',name='Peace Dove Pets Equipped').click()
  assert shop.get_by_role('button',name='Remove').is_enabled()
  shop.get_by_role('button',name='Headwear',exact=True).click()
  assert shop.locator('.shop-catalog button').count()==4
  shop.get_by_role('button',name='Olive Wreath Headwear 25 coins').click()
  if saver:shop.locator('[data-reward=olive-wreath]').wait_for()
  else:shop.locator('[data-renderer="3d"]').wait_for(timeout=60000)
  page.screenshot(path=evidence/f"shop-{w}-headwear{'-data-saver' if saver else '-3d'}.png",full_page=True)
  assert all(set(c['args'])==({'linkId'} if c['op']=='read' else {'linkId','item'}) for c in calls)
  print(f"PASS {w}px {'Data Saver' if saver else 'actual WebGL3D'}: 17 unique item-specific illustrations across 6/6/5 pages, filtered reset and boundaries, preview stays unpurchased, confirmation, synthetic wallet charge, persisted refresh, headwear filter, no overflow, no forbidden data",flush=True)
  ctx.close()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('HERO_BROWSER_BINARY','/tmp/chromium'),headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
 for w in [390,768,1366]:run(browser,w)
 for w in [320,390]:run(browser,w,True)
 browser.close()
