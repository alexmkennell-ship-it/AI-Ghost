import os,time,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
base='http://127.0.0.1:4211/'
server=subprocess.Popen(['python','-m','http.server','4211','--bind','127.0.0.1'],cwd=repo,stdout=open('/tmp/bob-garment-http.log','w'),stderr=subprocess.STDOUT)
html="""<!doctype html><meta charset=utf-8><script type=importmap>{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><style>body{margin:0;background:#272a2e}canvas{display:block}</style><script type=module>
import * as THREE from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadPackedRig} from '/src/rig-loader.js';import {loadExtra} from '/src/extra-assets.js';import {createWardrobe,clearHangingSleeves} from '/src/wardrobe.js';
const [buf,clothes]=await Promise.all([loadPackedRig(new URL('/models/',location.href)),loadExtra('wardrobe')]);
const g=await new GLTFLoader().parseAsync(buf,'/models/');const root=g.scene,c=new THREE.Group();c.add(root);root.updateMatrixWorld(true);
const box=new THREE.Box3().setFromObject(root),h=box.max.y-box.min.y;root.scale.multiplyScalar(1.8/h);root.position.set(-(box.max.x+box.min.x)*.5*1.8/h,-box.min.y*1.8/h,-(box.max.z+box.min.z)*.5*1.8/h);root.updateMatrixWorld(true);
const s=new THREE.Scene();s.background=new THREE.Color(0x333b43);s.add(c);
const w=createWardrobe(c,c.getObjectByName('mixamorigHead'),clothes);const mixer=new THREE.AnimationMixer(c);
const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(innerWidth,innerHeight);r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.25;document.body.append(r.domElement);
s.add(new THREE.HemisphereLight(0xffedcf,0x94a7bf,1.65));let key=new THREE.DirectionalLight(0xffe4c1,2.6);key.position.set(3,4,5);s.add(key);let fill=new THREE.DirectionalLight(0xcbdcff,1.9);fill.position.set(-4,3,2);s.add(fill);let rim=new THREE.DirectionalLight(0xa7c4ff,2);rim.position.set(-3,4,-5);s.add(rim);
const camera=new THREE.OrthographicCamera(-1.02,1.02,1.05,-1.05,.01,20);camera.position.set(.24,1.03,5);camera.lookAt(0,.91,0);
window.view=(id,pose,t=0,close=false)=>{w.set(id);mixer.stopAllAction();let a=mixer.clipAction(g.animations.find(a=>a.name===pose));a.play();mixer.setTime(t);if(pose!=="Sitting")clearHangingSleeves(c,id);camera.zoom=close?2.6:1;camera.position.set(close?.9:.24,close?1.57:1.03,close?3.5:5);camera.lookAt(0,close?1.48:.91,0);camera.updateProjectionMatrix();s.updateMatrixWorld(true);r.render(s,camera);const head=c.getObjectByName("mixamorigHead"),hat=head.getObjectByName("FittedHat_"+id);return {hat:hat?.visible,hatMeshes:hat?.children.length,hatParent:hat?.parent.name,fitted:w.fitted,id,pose,visible:c.getObjectByName('Fitted_'+id)?.visible,children:c.getObjectByName('Fitted_'+id)?.children.length}};window.ready=w.fitted;
</script>"""
try:
 time.sleep(.7)
 with sync_playwright() as p:
  br=p.chromium.launch(executable_path=os.environ.get('BOB_CHROMIUM'),headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  pg=br.new_page(viewport={'width':410,'height':460},device_scale_factor=1)
  pg.route(base+'fixture',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
  pg.on('pageerror',lambda e:print('ERROR',e,flush=True));pg.on('console',lambda m:print(m.type,m.text,flush=True) if m.type in ['error','warning'] else None)
  pg.goto(base+'fixture');pg.wait_for_function('window.ready===true',timeout=120000)
  for id in ['bob','mercer','ashcroft','addie','silas']:
   for pose,t in [('Idle',.5),('Walking',.6),('Sitting',1.6)]:
    result=pg.evaluate('([id,p,t])=>view(id,p,t)',[id,pose,t]);assert result['fitted'];assert id=='bob' or result['visible'] and result['children']>0;assert id=='bob' or result['hat'] and result['hatMeshes']>=4 and result['hatParent']=='mixamorigHead';print(result,flush=True)
    pg.screenshot(path='/tmp/wardrobe-'+id+'-'+pose+'.png',timeout=60000)
   if id!='bob':
    pg.evaluate('([id])=>view(id,"Idle",.5,true)',[id]);pg.screenshot(path='/tmp/wardrobe-'+id+'-head.png',timeout=60000)
  br.close()
finally:server.terminate()
