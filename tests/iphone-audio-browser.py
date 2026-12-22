"""Simulate Apple's audio session and recognition callbacks in Chromium.
This verifies our routing requests and real WebAudio jaw, not iPhone hardware.
All requests to cloud APIs are blocked.
"""
import os,time,subprocess,json
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];base='http://127.0.0.1:4201/'
server=subprocess.Popen(['python','-m','http.server','4201','--bind','127.0.0.1'],cwd=repo,stdout=open('/tmp/bob-iphone-audio-http.log','w'),stderr=subprocess.STDOUT)
time.sleep(1)
try:
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  browser=p.chromium.launch(**opts)
  page=browser.new_page(viewport={'width':390,'height':700},device_scale_factor=1,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1')
  errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  def route(r):
   url=r.request.url;prefix='https://cdn.jsdelivr.net/npm/three@0.169.0/'
   if url.startswith(prefix):
    path=repo/'node_modules'/'three'/url[len(prefix):]
    if path.is_file():r.fulfill(status=200,body=path.read_bytes(),content_type='text/javascript');return
   if url.startswith(base) or url.startswith(('data:','blob:')):r.continue_()
   else:r.abort()
  page.route('**/*',route)
  page.add_init_script("""window.audioRouteLog=[];let currentRoute="auto";
    Object.defineProperty(navigator,"audioSession",{value:{
      get type(){return currentRoute},set type(v){currentRoute=v;window.audioRouteLog.push("route:"+v)}
    }});
    class MockRecognition{
      constructor(){window.mockMic=this}
      start(){window.audioRouteLog.push("start")}
      abort(){window.audioRouteLog.push("abort");setTimeout(()=>{window.audioRouteLog.push("end");this.onend?.()},100)}
      result(text){this.onresult({results:[Object.assign([{transcript:text}],{isFinal:true})]})}
    }
    window.SpeechRecognition=MockRecognition;window.webkitSpeechRecognition=MockRecognition;
  """)
  page.goto(base+'?low&manual=1',wait_until='domcontentloaded',timeout=30000)
  page.wait_for_function("window.bobBooted",timeout=120000)
  assert 'Tap the microphone' in page.locator('#wake-hint').inner_text()
  version='v'+json.loads((repo/'package.json').read_text())['version']
  assert page.locator('#gate-version').inner_text()==version
  assert page.locator('#app-version').inner_text()==version
  lights=page.evaluate("window.bobProjection.snapshot().ghostLighting")
  assert lights=={'spirit':.5,'ring':.35,'pool':.16,'rim':.18},lights
  page.locator('#wake').click()
  page.wait_for_function("window.bobProjection.snapshot().state==='talking'&&window.bobProjection.snapshot().jaw>.12",timeout=30000)
  assert page.evaluate("navigator.audioSession.type")=='playback'
  # Real Cedar audio opens the jaw but cannot brighten the scene or model.
  for _ in range(12):
   assert page.evaluate("window.bobProjection.snapshot().ghostLighting")==lights
   page.wait_for_timeout(80)
  assert 'start' not in page.evaluate('window.audioRouteLog')
  page.wait_for_function("window.bobProjection.snapshot().state==='idle'",timeout=30000)
  page.locator('#mic').click()
  assert page.evaluate('navigator.audioSession.type')=='play-and-record'
  assert page.evaluate('window.mockMic.continuous') is False
  page.evaluate('window.mockMic.result("What is your name?")')
  page.wait_for_function("window.bobProjection.snapshot().state==='talking'&&window.bobProjection.snapshot().jaw>.12",timeout=30000)
  assert page.evaluate("window.bobProjection.snapshot().ghostLighting")==lights
  log=page.evaluate('window.audioRouteLog')
  assert log.index('start')<log.index('abort')<log.index('end')
  assert log.index('route:playback',log.index('end'))>log.index('end')
  assert page.evaluate('navigator.audioSession.type')=='playback'
  page.wait_for_function("window.bobProjection.snapshot().state==='idle'",timeout=30000)
  assert page.evaluate("window.audioRouteLog.filter(x=>x==='start').length")==1
  assert not page.locator('#mic').evaluate('(el)=>el.classList.contains("on")')
  assert not [u for u in requests if 'workers.dev' in u or 'openai.com' in u]
  assert not errors,errors
  print('PASS: iPhone wake and tap-to-talk, release before reply, jaw and steady lighting, no reopened mic or cloud calls',log,flush=True)
  browser.close()
finally:server.terminate()
