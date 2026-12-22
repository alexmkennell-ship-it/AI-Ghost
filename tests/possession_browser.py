"""Real browser wardrobe regression. All network services blocked."""
import os,time,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];base='http://127.0.0.1:4202/'
server=subprocess.Popen(['python','-m','http.server','4202','--bind','127.0.0.1'],cwd=repo,stdout=open('/tmp/bob-possession-http.log','w'),stderr=subprocess.STDOUT)
time.sleep(1)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  browser=p.chromium.launch(**opts)
  page=browser.new_page(viewport={'width':640,'height':440},device_scale_factor=1)
  errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  def route(r):
   url=r.request.url;prefix='https://cdn.jsdelivr.net/npm/three@0.169.0/'
   if url.startswith(prefix):
    path=repo/'node_modules'/'three'/url[len(prefix):]
    if path.is_file():r.fulfill(status=200,body=path.read_bytes(),content_type='text/javascript');return
   if url.startswith(base) or url.startswith(('data:','blob:')):r.continue_()
   else:r.abort()
  page.route('**/*',route)
  page.goto(base+'?projection=1&manual=1&low',wait_until='domcontentloaded',timeout=30000)
  page.wait_for_function("window.bobBooted",timeout=120000)
  s=lambda: page.evaluate("window.bobProjection.snapshot()")
  assert s()['rig']=='blender' and s()['props']['western'] and s()['fittedWardrobe'],s()
  page.evaluate("""window.trace=[];let prev;
    function record(){const s=window.bobProjection.snapshot(),k=s.possession+'/'+s.costume;
     if(k!==prev){prev=k;window.trace.push({phase:s.possession,costume:s.costume,offstage:s.offstage,x:s.x,z:s.z});}
     requestAnimationFrame(record);
    }record();""")
  # Test actual UI panel rather than only a programmatic debug hook.
  page.mouse.move(580,300)
  page.locator('#spirits summary').click()
  page.locator('#spirit-select').select_option('mercer')
  page.locator('#spirit-summon').click()
  page.wait_for_function("window.bobProjection.snapshot().props.trunkOpen>.7",timeout=100000)
  page.screenshot(path='/tmp/bob-trunk-open.png',timeout=60000)
  print("TRUNK",s(),flush=True)
  page.wait_for_function("window.bobProjection.snapshot().spirit==='mercer'&&window.bobProjection.snapshot().possession===null",timeout=180000)
  page.screenshot(path='/tmp/bob-mercer.png',timeout=60000)
  print("MERCER",s(),flush=True)
  # Test phone portrait too, including re-calculating the offscreen route.
  page.set_viewport_size({'width':390,'height':690})
  assert page.evaluate("window.bobProjection.summon('bob')")
  page.wait_for_function("window.bobProjection.snapshot().spirit==='bob'&&window.bobProjection.snapshot().possession===null",timeout=180000)
  trace=page.evaluate('window.trace')
  print("TRACE",trace,flush=True)
  for index,frame in enumerate(trace[1:],1):
   if frame['costume']!=trace[index-1]['costume']:assert frame['offstage'],frame
  for phase in ['shudder','to-trunk','rummage','exit','changing','return','entrance','arrival']:
   assert phase in [f['phase'] for f in trace],phase
  assert s()['costume']=='bob',s()
  assert not [u for u in requests if 'workers.dev' in u or 'openai.com' in u]
  assert not errors,errors
  print('PASS: trunk, routed costume exits and entries, original costume restored, no cloud requests',flush=True)
  browser.close()
finally:server.terminate()
