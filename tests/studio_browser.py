"""Exercise real editor, persistence, safe routing and projection playback."""
import os, time, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
raw=os.environ.get('BOB_RAW')=='1'
server=subprocess.Popen(['python','-m','http.server','4186','--bind','127.0.0.1'] if raw else ['node','node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4186','--strictPort'],cwd=repo,stdout=open('/tmp/bob-studio-vite.log','w'),stderr=subprocess.STDOUT)
base='http://127.0.0.1:4186/'+('' if raw else 'AI-Ghost/')
time.sleep(1.3)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  b=p.chromium.launch(**opts)
  page=b.new_page(viewport={'width':1150,'height':760},device_scale_factor=1,accept_downloads=True)
  errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  def route(r):
   url=r.request.url
   prefix='https://cdn.jsdelivr.net/npm/three@0.169.0/'
   if raw and url.startswith(prefix):
    path=repo/'node_modules'/'three'/url[len(prefix):]
    if path.is_file():r.fulfill(status=200,body=path.read_bytes(),content_type='text/javascript');return
   if url.startswith('http://127.0.0.1:4186/') or url.startswith(('data:','blob:')):r.continue_()
   else:r.abort()
  page.route('**/*',route)
  page.goto(base+'?studio=1&manual=1&low',wait_until='domcontentloaded')
  page.wait_for_function('window.bobBooted && window.bobStudio.snapshot().active',timeout=120000)
  snap=lambda:page.evaluate('window.bobStudio.snapshot()')
  print('STUDIO BOOT',snap(),flush=True);assert snap()['validation'] is None
  # Move the coffee head at 3.5s; ensure key is added and persisted.
  page.locator('#studio-timeline').evaluate("(e)=>{e.value=3.5;e.dispatchEvent(new Event('input'))}")
  page.locator('#studio-axis-0').evaluate("(e)=>{e.value=-32;e.dispatchEvent(new Event('input'))}")
  page.locator('#studio-key').click()
  assert snap()['data']['poses']['coffee']['Head'][0]['r'][0]==-32
  page.locator('#studio-save').click()
  assert 'Saved on this device' in page.locator('#studio-status').inner_text()
  page.screenshot(path='/tmp/bob-animation-studio.png',timeout=60000)
  page.set_viewport_size({'width':390,'height':844})
  page.wait_for_timeout(300)
  page.screenshot(path='/tmp/bob-studio-phone.png',timeout=60000)
  page.set_viewport_size({'width':1150,'height':760})
  print('POSE SAVED / MOBILE PREVIEW',flush=True)
  # An invalid home marker inside the chair is refused.
  page.locator('#studio-map-tab').click()
  page.locator('#studio-map-item').select_option('mark:home')
  page.locator('#studio-pos-x').fill('.88');page.locator('#studio-pos-x').dispatch_event('change')
  page.locator('#studio-pos-z').fill('.18');page.locator('#studio-pos-z').dispatch_event('change')
  assert snap()['validation'] is not None
  page.locator('#studio-save').click();assert 'inside a prop' in page.locator('#studio-status').inner_text()
  page.locator('#studio-reset-item').click();assert snap()['validation'] is None
  # Move lantern slightly, not into another obstacle. Its target follows the prop.
  page.locator('#studio-map-item').select_option('layout:lantern')
  page.locator('#studio-pos-x').fill('.99');page.locator('#studio-pos-x').dispatch_event('change')
  assert snap()['data']['layout']['lantern']['x']==.99
  assert snap()['validation'] is None
  page.locator('#studio-save').click()
  with page.expect_download() as d:page.locator('#studio-export').click()
  assert d.value.suggested_filename=='bob-studio.json'
  page.screenshot(path='/tmp/bob-campsite-map.png',timeout=60000)
  print('MAP SAVED',flush=True)
  page.locator('#studio-pose-tab').click()
  page.locator('#studio-routine').select_option('custom')
  page.locator('#studio-timeline').evaluate("(e)=>{e.value=2;e.dispatchEvent(new Event('input'))}")
  page.locator('#studio-axis-1').evaluate("(e)=>{e.value=22;e.dispatchEvent(new Event('input'))}")
  page.locator('#studio-save').click()
  assert snap()['data']['poses']['custom']['Head'][0]['r'][1]==22
  print('CUSTOM IDLE SAVED',flush=True)
  page.reload(wait_until='domcontentloaded')
  page.wait_for_function('window.bobBooted && window.bobStudio.snapshot().active',timeout=120000)
  assert snap()['data']['poses']['coffee']['Head'][0]['r'][0]==-32
  assert snap()['data']['layout']['lantern']['x']==.99
  page.locator('#studio-close').click()
  assert not snap()['active']
  # Open projection without user-initiated audio.
  page.set_viewport_size({'width':640,'height':390})
  page.goto(base+'?projection=1&demo=1&manual=1&low',wait_until='domcontentloaded')
  page.wait_for_function('window.bobBooted && window.bobProjection.snapshot().active',timeout=120000)
  page.evaluate("window.bobProjection.trigger('lantern')")
  page.wait_for_function("window.bobProjection.snapshot().activity==='lantern'",timeout=30000)
  print('ROUTE START',snap(),flush=True)
  # Check every sampled walking location against inflated obstacles.
  deadline=time.monotonic()+90
  while time.monotonic()<deadline:
   a=page.evaluate("window.bobProjection.snapshot()");s=snap()
   if a['phase'] in ('approach','return'):
    x,z=s['position']
    assert not any(o['minX']+1e-6<x<o['maxX']-1e-6 and o['minZ']+1e-6<z<o['maxZ']-1e-6 for o in s['obstacles']),(a,s)
   if a['activity'] is None:break
   page.wait_for_timeout(130)
  else:raise AssertionError('Routine did not finish')
  page.evaluate("window.bobProjection.trigger('custom')")
  page.wait_for_function("window.bobProjection.snapshot().activity==='custom'",timeout=30000)
  page.wait_for_function("window.bobProjection.snapshot().activity===null",timeout=30000)
  print('PASS studio persistence, route validation, walking avoidance, export; errors',errors,flush=True)
  assert not errors and not [r for r in requests if 'workers.dev' in r or 'openai.com' in r]
  b.close()
finally:server.terminate()
