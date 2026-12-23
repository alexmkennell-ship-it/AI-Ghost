"""Live smoke test for the final prop pack + autonomous coffee routine.
Use Python Playwright and BOB_CHROMIUM=/path/to/chromium if needed.
External network requests are blocked, including all AI endpoints.
"""
import time,subprocess,os
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4184','--strictPort'],cwd=repo,stdout=open('/tmp/bob-camp-vite.log','w'),stderr=subprocess.STDOUT)
time.sleep(1.4)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  b=p.chromium.launch(**opts)
  page=b.new_page(viewport={'width':640,'height':390},device_scale_factor=1)
  requests=[];errors=[]
  page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:4184/') or r.request.url.startswith('data:') or r.request.url.startswith('blob:') else r.abort())
  page.goto('http://127.0.0.1:4184/AI-Ghost/?projection=1&demo=1&manual=1&low',wait_until='domcontentloaded',timeout=30000)
  page.wait_for_function('window.bobBooted===true && window.bobProjection.snapshot().props.campsite && window.bobProjection.snapshot().props.western',timeout=100000)
  snap=lambda:page.evaluate('window.bobProjection.snapshot()')
  print('CAMP BOOT',snap(),flush=True);assert snap()['rig']=='blender'
  home=snap()['props']['mug']
  page.wait_for_timeout(1200);page.screenshot(path=str(repo.parent/'Bob_New_Campsite.png'),timeout=60000)
  page.evaluate('window.bobProjection.trigger("coffee")')
  page.wait_for_function('window.bobProjection.snapshot().activity==="coffee"',timeout=30000)
  print('COFFEE ROUTINE',snap(),flush=True)
  page.wait_for_function('window.bobProjection.snapshot().props.cupHeld',timeout=80000)
  s=snap();print('CUP GRABBED',s,flush=True);assert s['clip']=='Chair Sitting'
  page.wait_for_function('window.bobProjection.snapshot().props.coffeeSpill===1',timeout=30000)
  print('SIP AND SPILL',snap(),flush=True)
  page.screenshot(path=str(repo.parent/'Bob_Coffee_Break.png'),timeout=60000)
  page.wait_for_function('window.bobProjection.snapshot().activity===null',timeout=100000)
  s=snap();assert not s['props']['cupHeld'] and s['props']['mug']==home
  print('CUP RETURNED',s,flush=True)
  page.evaluate('window.bobProjection.trigger("lantern")')
  page.wait_for_function('window.bobProjection.snapshot().activity==="lantern" && !window.bobProjection.snapshot().props.lanternLit',timeout=30000)
  page.wait_for_function('window.bobProjection.snapshot().props.lanternLit',timeout=80000)
  print('NEW LANTERN RELIT',snap(),flush=True)
  page.keyboard.press('Escape');page.wait_for_function('!window.bobProjection.snapshot().active',timeout=20000)
  api=[u for u in requests if 'workers.dev' in u or 'openai.com' in u]
  print('API REQUESTS',api,'PAGE ERRORS',errors,flush=True);assert not api and not errors
  b.close()
finally:
 server.terminate()
