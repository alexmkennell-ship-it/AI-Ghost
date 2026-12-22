"""Local static-release regression for frontier scenery and prerecorded dialogue."""
import os,time,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];base='http://127.0.0.1:4205/'
server=subprocess.Popen(['python','-m','http.server','4205','--bind','127.0.0.1'],cwd=repo,stdout=open('/tmp/bob-frontier-http.log','w'),stderr=subprocess.STDOUT)
time.sleep(.8)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  b=p.chromium.launch(**opts);page=b.new_page(viewport={'width':900,'height':540},device_scale_factor=1)
  errors=[];requests=[];warnings=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  page.on('console',lambda m:warnings.append(m.text) if m.type in ('error','warning') else None)
  def route(r):
   url=r.request.url;prefix='https://cdn.jsdelivr.net/npm/three@0.169.0/'
   if url.startswith(prefix):
    target=repo/'node_modules'/'three'/url[len(prefix):]
    if target.is_file():r.fulfill(status=200,body=target.read_bytes(),content_type='text/javascript');return
   if url.startswith(base) or url.startswith(('data:','blob:')):r.continue_()
   else:r.abort()
  page.route('**/*',route)
  page.goto(base+'?projection=1&manual=1&demo=1&low',wait_until='domcontentloaded',timeout=30000)
  page.wait_for_function("window.bobBooted && window.bobProjection.snapshot().props.frontierCamp",timeout=120000)
  snap=lambda:page.evaluate("window.bobProjection.snapshot()")
  print('BOOT',snap(),flush=True)
  page.wait_for_timeout(1500)
  page.screenshot(path='/tmp/bob-frontier-scene.png',timeout=60000)
  page.mouse.move(500,470)
  page.get_by_text("Enable sound",exact=True).click()
  page.wait_for_function("window.bobProjection.snapshot().sound && window.bobProjection.snapshot().fireVolume>0",timeout=20000)
  home=snap()['fireVolume'];print('HOME FIRE GAIN',home,flush=True)
  page.evaluate('window.bobProjection.trigger("fire")')
  page.wait_for_function("window.bobProjection.snapshot().activity==='fire' && window.bobProjection.snapshot().phase==='inspect'",timeout=120000)
  page.wait_for_function("window.bobProjection.snapshot().dialogue!==null && window.bobProjection.snapshot().jaw>.025",timeout=25000)
  s=snap();print('FIRE & LINE',s,flush=True);assert s['fireVolume']>home
  page.screenshot(path='/tmp/bob-frontier-fire.png',timeout=60000)
  page.mouse.move(500,470);page.get_by_text('Mute sound',exact=True).click()
  page.wait_for_function("!window.bobProjection.snapshot().sound && window.bobProjection.snapshot().fireVolume===0",timeout=15000)
  assert not errors,errors
  assert not [u for u in requests if 'workers.dev' in u or 'openai.com' in u]
  print('PASS: actual frontier props, local dialogue decoding, jaw, stronger fire nearby, silent mute; no cloud calls',warnings,flush=True)
  b.close()
finally:server.terminate()
