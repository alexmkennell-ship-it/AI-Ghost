"""Real browser regression for original Cedar playback and zero-cost saved responses."""
import os, time, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
base='http://127.0.0.1:4199/'
server=subprocess.Popen(['python','-m','http.server','4199','--bind','127.0.0.1'],cwd=repo,stdout=open('/tmp/bob-voice-http.log','w'),stderr=subprocess.STDOUT)
time.sleep(1)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  browser=p.chromium.launch(**opts)
  page=browser.new_page(viewport={'width':760,'height':460},device_scale_factor=1)
  requests=[];errors=[]
  page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   url=r.request.url;prefix='https://cdn.jsdelivr.net/npm/three@0.169.0/'
   if url.startswith(prefix):
    path=repo/'node_modules'/'three'/url[len(prefix):]
    if path.is_file():r.fulfill(status=200,body=path.read_bytes(),content_type='text/javascript');return
   if url.startswith(base) or url.startswith(('data:','blob:')):r.continue_()
   else:r.abort()
  page.route('**/*',route)
  # This test does not record microphone audio or invoke a speech service.
  page.add_init_script("window.SpeechRecognition=window.webkitSpeechRecognition=undefined;")
  page.goto(base+'?low&manual=1',wait_until='domcontentloaded')
  page.wait_for_function("window.bobBooted",timeout=120000)
  page.locator('#wake').click()
  page.wait_for_function("window.bobProjection.snapshot().state==='talking' && window.bobProjection.snapshot().jaw>.12",timeout=30000)
  print('Original introduction and jaw verified',flush=True)
  page.wait_for_function("window.bobProjection.snapshot().state==='idle'",timeout=30000)
  page.locator('#text').fill('How did you die?')
  page.locator('#send').click()
  page.wait_for_function("window.bobProjection.snapshot().state==='talking' && window.bobProjection.snapshot().jaw>.12",timeout=30000)
  print('Original death story and jaw verified',flush=True)
  page.wait_for_function("window.bobProjection.snapshot().state==='idle'",timeout=30000)
  assert any('/stories/cedar-name-' in u for u in requests)
  assert any('/stories/cedar-death-' in u for u in requests)
  assert not [u for u in requests if 'workers.dev' in u or 'openai.com' in u]
  assert not errors,errors
  print('Zero cloud calls; browser passed',flush=True)
  browser.close()
finally:server.terminate()
