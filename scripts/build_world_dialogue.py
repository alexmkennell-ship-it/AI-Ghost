"""Create original short, free offline voice clips and one compact MP3 sound bank.
No OpenAI/other network requests. Requires FFmpeg with libflite.
"""
from pathlib import Path
import subprocess,tempfile,struct,json,hashlib,wave
repo=Path(__file__).resolve().parents[1]
lines=json.loads(subprocess.check_output(['node','--input-type=module','-e','import {WORLD_LINES} from "./src/dialogue-lines.js"; console.log(JSON.stringify(WORLD_LINES));'],cwd=repo))
# Original offline synthetic voice choices. Existing Cedar recordings remain
# unchanged; these are temporary cost-free interpretations of each persona.
profiles={"bob":("awb",.89,.94),"mercer":("rms",.83,.88),
          "ashcroft":("awb",1.12,1.05),"addie":("slt",1.02,.96),"silas":("rms",1.10,1.05)}
rate=24000;bank=bytearray();index={}
with tempfile.TemporaryDirectory() as temp:
 temp=Path(temp)
 for spirit,contexts in lines.items():
  index[spirit]={};voice,pitch,speed=profiles[spirit]
  for kind,variants in contexts.items():
   index[spirit][kind]=[]
   for text in variants:
    f=temp/'line.txt';f.write_text(text)
    pcm=subprocess.check_output(['ffmpeg','-v','error','-f','lavfi','-i',f'flite=textfile={f}:voice={voice}','-af',f'aresample={rate},asetrate={round(rate*pitch)},aresample={rate},atempo={speed/pitch:.4f},highpass=f=85,lowpass=f=6200','-f','s16le','-ar',str(rate),'-ac','1','-'])
    assert pcm
    # Keep loudness uniform, gently normalize peaks, and leave guard time.
    from array import array
    samples=array('h');samples.frombytes(pcm)
    peak=max(1,max(abs(v) for v in samples))
    gain=min(2.2,20500/peak)
    samples=array('h',(int(max(-32767,min(32767,v*gain))) for v in samples))
    bank.extend(bytes(int(rate*.10)*2))
    offset=len(bank)/2/rate
    bank.extend(samples.tobytes())
    duration=len(samples)/rate
    bank.extend(bytes(int(rate*.12)*2))
    index[spirit][kind].append({'text':text,'offset':round(offset,5),'duration':round(duration,5)})
 wav=temp/'voice-bank.wav';mp3=temp/'voice-bank.mp3'
 with wave.open(str(wav),'wb') as w:w.setparams((1,2,rate,0,'NONE','not compressed'));w.writeframes(bank)
 subprocess.run(['ffmpeg','-y','-v','error','-i',str(wav),'-c:a','libmp3lame','-b:a','48k',str(mp3)],check=True)
 data=mp3.read_bytes()
 parts=[]
 for i,offset in enumerate(range(0,len(data),480000),1):
  name=f'world-dialogue.mp3.part{i:02d}';chunk=data[offset:offset+480000]
  (repo/'stories'/name).write_bytes(chunk);parts.append({'name':name,'bytes':len(chunk)})
 manifest={'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'duration':len(bank)/2/rate,'parts':parts,'lines':index}
 (repo/'src'/'world-dialogue-data.js').write_text('export default '+json.dumps(manifest,indent=2,ensure_ascii=False)+';\n')
 print('Recorded',sum(len(a) for c in index.values() for a in c.values()),'original local lines;',round(manifest['duration'],1),'seconds;',len(data),'bytes')
