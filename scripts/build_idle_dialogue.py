"""Bake the existing idle, return, greeting and possession lines to local MP3.
Requires FFmpeg/libflite; no external voice service is called.
"""
import json,subprocess,tempfile,hashlib,wave
from pathlib import Path
from array import array
repo=Path(__file__).resolve().parents[1]
# Legacy development voice builder; never use for approved release voices.
# Pull from the same canonical request plan as the future AI recording job.
plan=json.loads(subprocess.check_output(['node','scripts/voice-recording-plan.mjs'],cwd=repo))
lines={}
for request in plan:
 if request['bank']=='idle': lines.setdefault(request['spirit'],[]).append(request['text'])
profiles={"bob":("awb",.89,.94),"mercer":("rms",.83,.88),"ashcroft":("awb",1.12,1.05),"addie":("slt",1.02,.96),"silas":("rms",1.10,1.05)}
rate=24000;bank=bytearray();index={}
with tempfile.TemporaryDirectory() as tmp:
 tmp=Path(tmp)
 for spirit,texts in lines.items():
  voice,pitch,speed=profiles[spirit];index[spirit]={}
  for text in texts:
   f=tmp/'line.txt';f.write_text(text)
   pcm=subprocess.check_output(['ffmpeg','-v','error','-f','lavfi','-i',f'flite=textfile={f}:voice={voice}','-af',f'aresample={rate},asetrate={round(rate*pitch)},aresample={rate},atempo={speed/pitch:.4f},highpass=f=85,lowpass=f=6200','-f','s16le','-ar',str(rate),'-ac','1','-'])
   samples=array('h');samples.frombytes(pcm);assert samples
   gain=min(2.2,20500/max(1,max(abs(v) for v in samples)))
   samples=array('h',(int(max(-32767,min(32767,v*gain))) for v in samples))
   bank.extend(bytes(int(rate*.10)*2));offset=len(bank)/2/rate;bank.extend(samples.tobytes());duration=len(samples)/rate;bank.extend(bytes(int(rate*.12)*2))
   index[spirit][text]={'offset':round(offset,5),'duration':round(duration,5)}
 wav=tmp/'bank.wav';mp3=tmp/'bank.mp3'
 with wave.open(str(wav),'wb') as w:w.setparams((1,2,rate,0,'NONE','not compressed'));w.writeframes(bank)
 subprocess.run(['ffmpeg','-y','-v','error','-i',str(wav),'-c:a','libmp3lame','-b:a','48k',str(mp3)],check=True)
 data=mp3.read_bytes();parts=[]
 for i,offset in enumerate(range(0,len(data),480000),1):
  name=f'idle-dialogue.mp3.part{i:02d}';chunk=data[offset:offset+480000];(repo/'stories'/name).write_bytes(chunk);parts.append({'name':name,'bytes':len(chunk)})
 manifest={'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'duration':len(bank)/2/rate,'parts':parts,'lines':index}
 (repo/'src/idle-dialogue-data.js').write_text('export default '+json.dumps(manifest,indent=2,ensure_ascii=False)+';\n')
 print('Recorded',sum(len(a) for a in index.values()),'idle lines',len(data),'bytes')
