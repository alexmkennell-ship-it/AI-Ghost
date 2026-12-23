"""Direct-static regression: coffee walks around the chair, backs up, sits, sips, then exits."""
import os, time, subprocess, math
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['python','-m','http.server','4192','--bind','127.0.0.1'],cwd=repo,stdout=open('/tmp/bob-chair-http.log','w'),stderr=subprocess.STDOUT)
base='http://127.0.0.1:4192/'
time.sleep(1)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  browser=p.chromium.launch(**opts)
  page=browser.new_page(viewport={'width':760,'height':460},device_scale_factor=1)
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
  page.add_init_script("""window.chairSamples=[];function sample(){const s=window.bobProjection?.snapshot();if(s?.activity==='coffee')window.chairSamples.push({phase:s.phase,x:s.x,z:s.z,yaw:s.yaw,gait:s.gait,clip:s.clip,cup:s.props.cupHeld,spill:s.props.coffeeSpill});requestAnimationFrame(sample)}requestAnimationFrame(sample);""")
  page.goto(base+'?projection=1&demo=1&manual=1&activity=coffee&low',wait_until='domcontentloaded')
  page.wait_for_function("window.bobBooted && window.bobProjection.snapshot().activity==='coffee'",timeout=120000)
  nav=page.evaluate("window.bobProjection.snapshot().nav")
  print('ROUTE',nav,flush=True);assert nav['entry'][0]>1.57 and len(nav['path'])>=2
  # Capture the whole sequence in the page's frame loop; screenshot latency
  # must not cause a short phase to be missed by the test.
  page.wait_for_function("window.bobProjection.snapshot().phase==='inspect'",timeout=90000)
  page.screenshot(path='/tmp/bob-chair-inspect.png',timeout=60000)
  page.wait_for_function("window.bobProjection.snapshot().activity===null",timeout=90000)
  samples=page.evaluate('window.chairSamples');by=lambda phase:[s for s in samples if s['phase']==phase]
  for phase in ['approach','back-to-seat','sit-down','inspect','stand-up','step-away','return']:
   frames=by(phase);assert frames,phase
   print('PHASE',phase,round(frames[0]['x'],3),round(frames[0]['z'],3),frames[0]['clip'],frames[0]['gait'],flush=True)
  assert by('approach') and max(s['z'] for s in by('approach'))>.64
  assert all(s['clip']=='Walking' and s['gait']<0 for s in by('back-to-seat'))
  assert abs(by('back-to-seat')[0]['x']-nav['entry'][0])<.12
  assert abs(by('back-to-seat')[-1]['x']-nav['near'][0])<.12
  assert all(s['clip']=='Chair Sit Down' for s in by('sit-down'))
  assert abs(by('sit-down')[0]['x']-nav['near'][0])<.12
  assert abs(by('inspect')[0]['x']-nav['end'][0])<.01
  assert any(s['cup'] for s in by('inspect')) and any(s['spill'] for s in by('inspect'))
  assert all(s['clip']=='Walking' and s['gait']>0 for s in by('step-away'))
  assert not page.evaluate("window.bobProjection.snapshot().props.cupHeld")
  assert not errors and not [u for u in requests if 'workers.dev' in u or 'openai.com' in u]
  print('CHAIR ROUTINE PASSED',len(samples),'samples',flush=True)
  browser.close()
finally:server.terminate()
