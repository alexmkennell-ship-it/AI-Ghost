"""Build bundled, original campfire recordings entirely offline with FFmpeg/libflite."""
import json,subprocess,tempfile,wave,random,math,struct,sys
from pathlib import Path
if "--legacy-synthetic" not in sys.argv:
 raise SystemExit("The released stories are permanent Cedar recordings. Use --legacy-synthetic only to deliberately regenerate the old fallback set.")
out=Path(__file__).resolve().parents[1]/'stories';out.mkdir(parents=True,exist_ok=True)
stories=[
 ("horse","I once had a horse named Whiskey. Finest horse in the whole territory. Only problem was, every time I said giddy up, he sat down. Turns out he was trained by a fella who owned a very stubborn mule. We got along just fine."),
 ("creek","There was a night at Dusty Creek when the wind was so quiet, I could hear the stars thinkin'. I sat beside my fire and watched the moon climb over the hills. Never did find that treasure I was lookin' for. But I reckon I found somethin' better. A little peace and quiet."),
 ("bones","A stranger asked me once if I ever got cold. I told him, partner, it goes right through me. He handed me a blanket. Mighty nice of him, but I don't think he understood the problem. Anyway, that's how I ended up with a blanket and no feeling in my toes."),
 ("lantern","My old lantern has been with me through dusty trails, wicked storms, and more lonely nights than I can count. She ain't much to look at, but she keeps the dark honest. That's all a cowboy needs sometimes. A little light, and a place to rest his bones."),
 ("coyote","Heard a coyote singin' out past the ridge last night. I tried to sing along. Poor critter went quiet and never came back. Guess my singing voice could use some work. Then again, I ain't got a single vocal cord to my name."),
 ("coffee","I used to make coffee so strong you could stand a horseshoe in it. One morning a fella asked for a second cup. I told him he had to finish the first one before it crawled away. Best coffee this side of nowhere, if you ask me."),
]
manifest=[]
for ident,line in stories:
 with tempfile.NamedTemporaryFile(mode='w',suffix='.txt') as f:
  f.write(line);f.flush()
  target=out/f'{ident}.mp3'
  subprocess.run(['ffmpeg','-y','-v','error','-f','lavfi','-i',f'flite=textfile={f.name}:voice=awb','-af','asetrate=14000,aresample=24000,atempo=0.97,highpass=f=80,lowpass=f=5000,volume=1.1','-c:a','libmp3lame','-b:a','64k',str(target)],check=True)
  duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(target)]))
  manifest.append({'id':ident,'text':line,'file':f'{ident}.mp3','duration':duration})
# A quiet synthesized low thunder roll. Independent of the jaw voice analyser.
rng=random.Random(8)
with tempfile.NamedTemporaryFile(suffix='.wav') as f:
 with wave.open(f.name,'wb') as w:
  w.setparams((1,2,24000,0,'NONE','not compressed'))
  smooth=0;data=[]
  for i in range(24000*5):
   t=i/24000;smooth=.985*smooth+.015*rng.uniform(-1,1)
   envelope=min(1,t*10)*math.exp(-.62*t)
   data.append(int(max(-1,min(1,(smooth*3+.12*math.sin(2*math.pi*41*t))*envelope))*22000))
  w.writeframes(struct.pack('<'+'h'*len(data),*data))
 subprocess.run(['ffmpeg','-y','-v','error','-i',f.name,'-b:a','48k',str(out/'thunder.mp3')],check=True)
(out.parent/'src'/'stories.js').write_text('export default '+json.dumps(manifest,indent=2)+';\n')
print('Recorded',len(manifest),'original stories;',round(sum(s['duration'] for s in manifest)),'seconds')
