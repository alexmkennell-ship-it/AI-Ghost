"""Render the polished coffee and fire poses, migrate a legacy save, and exercise the real routine."""
import json, os, time, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['python','-m','http.server','4190','--bind','127.0.0.1'],cwd=repo,stdout=open('/tmp/bob-polish-http.log','w'),stderr=subprocess.STDOUT)
base='http://127.0.0.1:4190/'
time.sleep(1)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  browser=p.chromium.launch(**opts)
  page=browser.new_page(viewport={'width':1050,'height':680},device_scale_factor=1)
  errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  def route(r):
   url=r.request.url;prefix='https://cdn.jsdelivr.net/npm/three@0.169.0/'
   if url.startswith(prefix):
    path=repo/'node_modules'/'three'/url[len(prefix):]
    if path.is_file():r.fulfill(status=200,body=path.read_bytes(),content_type='text/javascript');return
   if url.startswith(base) or url.startswith(('data:','blob:')):r.continue_()
   else:r.abort()
  page.route('**/*',route)
  page.goto(base+'?studio=1&manual=1&low',wait_until='domcontentloaded')
  page.wait_for_function('window.bobBooted && window.bobStudio.snapshot().active',timeout=120000)
  snap=lambda:page.evaluate('window.bobStudio.snapshot()')
  projection=lambda:page.evaluate('window.bobProjection.snapshot()')
  assert snap()['data']['presetRevision']==1
  def seek(t):
   page.locator('#studio-timeline').evaluate("(e,t)=>{e.value=t;e.dispatchEvent(new Event('input'))}",t)
   page.wait_for_timeout(350)
  for t in [1.5,3.62,4.55,5.13,6.45,7.2]:
   seek(t);s=snap();print('COFFEE',t,s['angles'].get('RightForeArm'),projection()['props']['mug'],flush=True)
   if t in [3.62,4.55,5.13,6.45]:page.screenshot(path=f'/tmp/bob-polish-coffee-{t}.png',timeout=60000)
  assert not projection()['props']['cupHeld']
  page.locator('#studio-routine').select_option('fire')
  for t in [1.44,10,18.75,19.7]:
   seek(t);s=snap();print('FIRE',t,s['angles']['LeftHand'],flush=True)
   if t in [1.44,10]:page.screenshot(path=f'/tmp/bob-polish-fire-{t}.png',timeout=60000)
  assert snap()['angles']['LeftHand'][0]>-83
  # A pre-polish stored file is upgraded automatically; retain other edits.
  page.evaluate("""async()=>{ const {ORIGINAL_POSES}=await import('./src/studio-presets.js');
    const legacy={version:1,poses:structuredClone(ORIGINAL_POSES),marks:{},layout:{}};
    legacy.poses.coffee.Head=[{t:2,r:[1,2,3]}];
    localStorage.setItem('bob-animation-studio-v1',JSON.stringify(legacy));}""")
  page.reload(wait_until='domcontentloaded')
  page.wait_for_function('window.bobBooted && window.bobStudio.snapshot().active',timeout=120000)
  s=snap();assert s['data']['presetRevision']==1 and len(s['data']['poses']['coffee']['RightForeArm'])==8
  assert s['data']['poses']['coffee']['Head']==[{'t':2,'r':[1,2,3]}]
  print('MIGRATION PASS',flush=True)
  page.set_viewport_size({'width':640,'height':390})
  page.goto(base+'?projection=1&demo=1&manual=1&low',wait_until='domcontentloaded')
  page.wait_for_function('window.bobBooted && window.bobProjection.snapshot().active',timeout=120000)
  page.evaluate("window.bobProjection.trigger('coffee')")
  page.wait_for_function("window.bobProjection.snapshot().props.cupHeld",timeout=90000)
  page.wait_for_function("window.bobProjection.snapshot().props.coffeeSpill===1",timeout=40000)
  page.wait_for_function("window.bobProjection.snapshot().activity===null",timeout=90000)
  assert not projection()['props']['cupHeld']
  print('COFFEE COMPLETED',flush=True)
  page.evaluate("window.bobProjection.trigger('fire')")
  page.wait_for_function("window.bobProjection.snapshot().activity==='fire' && window.bobProjection.snapshot().phase==='inspect'",timeout=90000)
  page.wait_for_function("window.bobProjection.snapshot().activity===null",timeout=90000)
  print('FIRE COMPLETED; errors',errors,flush=True)
  assert not errors and not [r for r in requests if 'workers.dev' in r or 'openai.com' in r]
  browser.close()
finally:server.terminate()
