"""Create original short, free offline voice clips and one compact MP3 sound bank.
No OpenAI/other network requests. Requires FFmpeg with libflite.
"""
from pathlib import Path
import subprocess,tempfile,struct,json,hashlib,wave
repo=Path(__file__).resolve().parents[1]
lines={
 "bob":{
  "fire":["Reckon these old bones could use a little sunshine.","Now that's a good fire. Nothing like a spell of quiet."],
  "coffee":["Strong enough to wake the dead. Trust me on that.","Mighty fine coffee. Nobody ever said I needed a stomach."],
  "lantern":["Come on, little light. Don't quit on me now.","There we go. Bright as a firefly."],
  "wildlife":["Well, hello there, little critter.","Somebody else is out enjoyin' the evening."],
  "tumbleweed":["There goes a tumbleweed. That fella never sits still.","Even the tumbleweeds got somewhere to be."],
  "thunder":["Easy now. Just the clouds bumpin' elbows.","That was a mighty big drum in the sky."],
  "nap":["Well, I reckon I needed that little snooze.","Morning already? My bones feel brand new."],
 },
 "mercer":{
  "fire":["A fine hearth. Could warm a whole crew by that.","The ocean never smelled quite like a campfire."],
  "coffee":["Ah! A proper cup before setting sail.","Steady as she goes. That's a hot one."],
  "lantern":["A light on the horizon! Keep it burning.","There. Every captain needs a reliable lantern."],
  "wildlife":["Ahoy, small fellow! You have the watch.","A landlubber with feathers. Well, I'll be."],
  "tumbleweed":["Look at that little thing roll with the wind.","Fair winds, little tumbleweed!"],
  "thunder":["Bit of thunder, crew. All is well.","Storm on the horizon. Batten down the biscuits!"],
  "nap":["Back on watch! Hope the crew behaved.","A captain deserves a little rest now and then."],
 },
 "ashcroft":{
  "fire":["Remarkable. Thermodynamics, right before our very eyes.","An excellent source of radiant energy!"],
  "coffee":["A splendid experiment in liquid alertness.","Quite an aromatic specimen, if I do say so."],
  "lantern":["Combustion restored. A most satisfactory result.","Aha! The scientific method triumphs again."],
  "wildlife":["Observe the delicate little creature. Wonderful!","I wonder what that little fellow is searching for."],
  "tumbleweed":["An excellent demonstration of rolling motion.","Fascinating. A plant with excellent travelling habits."],
  "thunder":["Nothing to fear. Sound travels through the air!","An impressive atmospheric phenomenon, indeed."],
  "nap":["The experiment in resting was a success.","My, how refreshing. Back to scientific inquiry!"],
 },
 "addie":{
  "fire":["Come warm yourself, dear. There's room for everyone.","Isn't that a lovely little fire?"],
  "coffee":["A nice warm cup does wonders for the spirit.","Now we just need a little biscuit to go with it."],
  "lantern":["There you are, little lantern. All better.","A little light makes the world feel much friendlier."],
  "wildlife":["Oh, look at the darling little visitor!","Hello, sweetheart. Are you looking for your supper?"],
  "tumbleweed":["Off it goes, dancing all the way.","Well, that little fellow is in a terrible hurry."],
  "thunder":["It's only the clouds, love. We're quite all right.","The sky is making music tonight!"],
  "nap":["A little rest is good for everybody, dear.","There now. Ready for another lovely day."],
 },
 "silas":{
  "fire":["Behold! Warmth without a single woolly mitten.","The flames are doing a splendid little dance."],
  "coffee":["For my next trick, the coffee shall disappear.","A potion of wakefulness! Also known as breakfast."],
  "lantern":["And by magic, let there be light!","Ta da! Even a lantern deserves an encore."],
  "wildlife":["An unexpected member of our audience! Welcome!","Look! Our newest performer has arrived."],
  "tumbleweed":["Our grand rolling performer takes the stage!","A travelling act! Give that tumbleweed a round of applause."],
  "thunder":["Marvelous sound effects! Who's doing the lighting?","That was quite an entrance, dear thunder!"],
  "nap":["And now, the amazing waking skeleton!","Thank you, thank you. I rehearsed that nap all day."],
 },
}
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
