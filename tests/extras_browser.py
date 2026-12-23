"""Local-only test of licensed asset loading and animated chicken."""
import os,time,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];base='http://127.0.0.1:4203/'
server=subprocess.Popen(['python','-m','http.server','4203','--bind','127.0.0.1'],cwd=repo,stdout=open('/tmp/bob-extras-http.log','w'),stderr=subprocess.STDOUT)
time.sleep(1)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  browser=p.chromium.launch(**opts)
  page=browser.new_page(viewport={'width':800,'height':500},device_scale_factor=1)
  errors=[];requests=[];warnings=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url));page.on('console',lambda m:warnings.append(m.text) if m.type in ('warning','error') else None)
  def route(r):
   url=r.request.url;prefix='https://cdn.jsdelivr.net/npm/three@0.169.0/'
   if url.startswith(prefix):
    path=repo/'node_modules'/'three'/url[len(prefix):]
    if path.is_file():r.fulfill(status=200,body=path.read_bytes(),content_type='text/javascript');return
   if url.startswith(base) or url.startswith(('data:','blob:')):r.continue_()
   else:r.abort()
  page.route('**/*',route)
  page.goto(base+'?projection=1&manual=1&low&activity=wildlife',wait_until='domcontentloaded',timeout=30000)
  page.wait_for_function("window.bobBooted",timeout=120000)
  s=lambda:page.evaluate("window.bobProjection.snapshot()")
  print('INITIAL',s(),flush=True)
  assert all(s()['props']['extras'][n] for n in ('cabin','horse','chicken')),warnings
  page.wait_for_function("window.bobProjection.snapshot().props.extras.chickenPhase==='peck'",timeout=100000)
  page.screenshot(path='/tmp/bob-new-assets.png',timeout=60000)
  print('PECK',s(),flush=True)
  page.wait_for_function("window.bobProjection.snapshot().props.extras.chickenPhase==='walk-out'",timeout=120000)
  page.wait_for_function("!window.bobProjection.snapshot().props.extras.chickenActive",timeout=120000)
  assert s()['props']['extras']['chickenResident'], 'resident chicken should remain after wildlife event'
  assert s()['props']['extras']['horseAnimated'], 'horse has animated joints'
  assert not errors,errors
  assert not [u for u in requests if 'workers.dev' in u or 'openai.com' in u]
  print('PASS', warnings,flush=True)
  browser.close()
finally:server.terminate()
