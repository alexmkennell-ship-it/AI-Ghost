"""Run the new motion sequence against the built web rig, no live API requests."""
import os,time,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4211','--strictPort'],cwd=repo,stdout=open('/tmp/bob-motion-vite.log','w'),stderr=subprocess.STDOUT)
base='http://127.0.0.1:4211/'
time.sleep(1)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  browser=p.chromium.launch(**opts)
  page=browser.new_page(viewport={'width':800,'height':500},device_scale_factor=1)
  requests=[];errors=[]
  page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base,'data:','blob:')) else r.abort())
  page.goto(base+'AI-Ghost/?projection=1&demo=1&manual=1&low',wait_until='domcontentloaded')
  page.wait_for_function('window.bobBooted && window.bobProjection.snapshot().clip==="Camp Idle"',timeout=120000)
  page.wait_for_function('window.bobProjection.snapshot().props.extras.chickenResident',timeout=60000)
  assert page.evaluate('window.bobProjection.snapshot().props.extras.horseAnimated')
  page.evaluate('''window.motionSamples=[];function sample(){const s=window.bobProjection.snapshot();if(s.activity==='nap')motionSamples.push({phase:s.phase,hip:s.hipsY,head:s.headY,clip:s.clip});requestAnimationFrame(sample)}requestAnimationFrame(sample);window.bobProjection.trigger("nap")''')
  page.wait_for_function('window.bobProjection.snapshot().phase==="lie-down"',timeout=90000)
  page.wait_for_function('window.bobProjection.snapshot().phase==="nap"',timeout=90000)
  page.wait_for_function('window.bobProjection.snapshot().phase==="waking"',timeout=90000)
  page.wait_for_function('window.bobProjection.snapshot().activity===null',timeout=90000)
  samples=page.evaluate('motionSamples')
  lower=[s for s in samples if s['phase']=='lie-down'];rise=[s for s in samples if s['phase']=='waking']
  assert len(lower)>10 and len(rise)>10
  assert lower[0]['hip']>.8 and lower[-1]['hip']<.25
  assert rise[0]['hip']<.25 and rise[-1]['hip']>.85
  assert all(a['clip']=='Nap Lower' for a in lower)
  assert all(a['clip']=='Nap Rise' for a in rise)
  for seq in (lower,rise):assert max(abs(a['hip']-b['hip']) for a,b in zip(seq,seq[1:]))<.15
  assert page.evaluate('window.bobProjection.snapshot().props.extras.chickenResident')
  assert not errors and not [u for u in requests if 'workers.dev' in u or 'openai.com' in u],errors
  print('MOTION PASS',len(samples),'samples',flush=True);browser.close()
finally:server.terminate()
