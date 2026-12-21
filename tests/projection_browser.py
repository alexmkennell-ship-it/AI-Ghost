"""Optional real WebGL smoke test. Requires Playwright and a Chromium binary.
Set BOB_CHROMIUM to a local Chromium executable, or use Playwright's browser.
No external services or AI API calls are permitted by the test.
"""
import json,time,subprocess,os
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4182','--strictPort'],cwd=repo,stdout=open('/tmp/bob-vite-test.log','w'),stderr=subprocess.STDOUT)
time.sleep(1.5)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  browser=p.chromium.launch(**opts)
  page=browser.new_page(viewport={'width':640,'height':390},device_scale_factor=1)
  requests=[];errors=[]
  page.on('request',lambda r:requests.append(r.url))
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:4182/') or r.request.url.startswith('data:') or r.request.url.startswith('blob:') else r.abort())
  page.goto('http://127.0.0.1:4182/AI-Ghost/?projection=1&demo=1&manual=1&low',wait_until='domcontentloaded',timeout=30000)
  page.wait_for_function('window.bobBooted === true && window.bobProjection?.snapshot().active === true',timeout=120000)
  snapshot=lambda:page.evaluate('window.bobProjection.snapshot()')
  print('BOOT',snapshot(),flush=True);assert snapshot()['rig']=='blender'
  page.screenshot(path=str(repo.parent/'Bob_Campfire_Idle.png'),timeout=60000)
  def trigger(kind):
   page.evaluate('(kind)=>window.bobProjection.trigger(kind)',kind)
   page.wait_for_function('(kind)=>window.bobProjection.snapshot().activity===kind',arg=kind,timeout=45000)
   print('START',kind,snapshot(),flush=True)
  def phase(name,sec=60):
   page.wait_for_function('(name)=>window.bobProjection.snapshot().phase===name',arg=name,timeout=sec*1000)
   print('PHASE',name,snapshot(),flush=True)
  def done():
   page.wait_for_function('window.bobProjection.snapshot().activity===null',timeout=80000)
  trigger('fire');phase('inspect')
  page.screenshot(path=str(repo.parent/'Bob_Campfire_Seated.png'),timeout=60000);done()
  trigger('lantern');assert not snapshot()['props']['lanternLit'];phase('inspect')
  page.wait_for_function('window.bobProjection.snapshot().props.lanternLit',timeout=40000)
  print('LANTERN RELIT',snapshot(),flush=True);done()
  trigger('nap');phase('nap');phase('waking');done()
  # Unlock sound through a real click, with microphone remaining off.
  page.mouse.move(500,330)
  page.locator('#projection-audio').click(timeout=15000)
  page.wait_for_function('window.bobProjection.snapshot().sound',timeout=15000)
  trigger('story')
  page.wait_for_function('window.bobProjection.snapshot().jaw>.12',timeout=30000)
  print('SPEAKING',snapshot(),flush=True);page.screenshot(path=str(repo.parent/'Bob_Story.png'))
  page.keyboard.press('Escape');page.wait_for_function('!window.bobProjection.snapshot().active',timeout=10000)
  external=[u for u in requests if 'workers.dev' in u or 'openai.com' in u]
  print('API REQUESTS',external,'PAGE ERRORS',errors,flush=True);assert not external and not errors
  browser.close()
finally:
 server.terminate()
