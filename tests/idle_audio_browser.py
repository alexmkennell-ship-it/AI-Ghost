"""Prove the idle sound works with no local browser speech engine."""
import subprocess,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
base='http://127.0.0.1:4206/'
server=subprocess.Popen(['python','-m','http.server','4206','--bind','127.0.0.1'],cwd=repo,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(.6)
 with sync_playwright() as p:
  opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage']}
  if os.environ.get('BOB_CHROMIUM'):opts['executable_path']=os.environ['BOB_CHROMIUM']
  b=p.chromium.launch(**opts)
  page=b.new_page(user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1')
  page.add_init_script("Object.defineProperty(window,'speechSynthesis',{value:undefined});delete window.SpeechSynthesisUtterance;")
  requests=[];page.on('request',lambda r:requests.append(r.url))
  page.route(base+'fixture',lambda r:r.fulfill(status=200,content_type='text/html',body='<button id="go">Enable audio</button><script type="module">import * as voice from "./src/voice.js?v=1.3.1";window.voice=voice;document.querySelector("button").onclick=async()=>{await voice.unlockAudio();window.unlocked=true;};</script>'))
  page.goto(base+'fixture')
  page.wait_for_function("window.voice")
  page.click('button');page.wait_for_function("window.unlocked===true")
  for spirit,phrase in [('bob','Watch these bones boogie!'),('addie','Miss Addie, dear. Come warm yourself by the fire.'),('mercer','All hands on deck! Hang on... where\'s the blasted ocean?')]:
   page.evaluate("([spirit,text])=>{window.started=false;window.ended=false;window.voice.speak(text,()=>window.started=true,{spirit}).then(()=>window.ended=true)}",[spirit,phrase])
   page.wait_for_function("window.started && voice.recordingSpeaking()")
   page.wait_for_function("voice.voiceLevel()>.05")
   page.wait_for_function("window.ended&&!voice.recordingSpeaking()")
   print('RECORDED',spirit,phrase,flush=True)
  assert not [u for u in requests if not u.startswith(base)]
  print('PASS: stored idle and possession voices work without speech synthesis; no external calls',flush=True)
  b.close()
finally:server.terminate()
