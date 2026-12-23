#!/usr/bin/env python3
"""Offline-only bank builder for the approved voice-lab mix.
Requires FFmpeg + librubberband. Never invokes the paid speech endpoint.
Verify the exact source plan and per-clip receipts before writing staged assets.
Usage: python scripts/render-tuned-dialogue.py JOB_DIR STAGING_DIR
       python scripts/render-tuned-dialogue.py JOB_DIR STAGING_DIR --archives-only
"""
from __future__ import annotations
import argparse, array, concurrent.futures, hashlib, json, math, pathlib, subprocess, tempfile, wave
REPO=pathlib.Path(__file__).resolve().parents[1]
RATE=24000
PART_SIZE=480000

def require(condition,message):
    if not condition:raise RuntimeError(message)
def sha(data):return hashlib.sha256(data).hexdigest()
def js_json(name):
    s=(REPO/"src"/name).read_text()
    return json.loads(s[s.index("export default ")+15:].strip().removesuffix(";"))
def node_json(code):
    return json.loads(subprocess.check_output(["node","--input-type=module","-e",code],cwd=REPO))
def manifest(path,x):
    path.write_text("export default "+json.dumps(x,indent=2,ensure_ascii=False)+";\n")
def duration(path):
    return float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",str(path)],timeout=30))
def filters(p,bands,archive=False):
    # Raw TTS already uses the approved base SPEED. Apply only the exported
    # additional tempo. Archive files are already in Bob's original register.
    pitch=2**((p["pitch"]+(0 if archive else p["basePitch"]))/12)
    speed=p["speed"]
    chain=["aformat=sample_fmts=fltp:sample_rates=24000:channel_layouts=mono"]
    if abs(pitch-1)>1e-9 or abs(speed-1)>1e-9:
        chain.append(f"rubberband=pitch={pitch:.9f}:tempo={speed:.9f}:formant=preserved")
    for b in bands:
        gain=p[b["key"]]
        if not gain:continue
        if b["type"]=="peaking":chain.append(f"equalizer=f={b['hz']}:t=q:w={b['Q']}:g={gain}:r=f64")
        else:
            kind="bass" if b["type"]=="lowshelf" else "treble"
            chain.append(f"{kind}=f={b['hz']}:t=s:w=1:g={gain}:r=f64")
    chain += [f"volume={p['gain']}dB:precision=double",
              "acompressor=threshold=0.794328:ratio=16:attack=3:release=120:knee=1:detection=peak",
              "alimiter=limit=0.794328:attack=3:release=120:level=false:latency=true"]
    return ",".join(chain)

def pcm_metrics(pcm):
    samples=array.array('h');samples.frombytes(pcm)
    require(len(samples)>0,"Empty PCM")
    peak=max(map(abs,samples));rms=math.sqrt(sum(s*s for s in samples)/len(samples))
    return dict(duration=len(samples)/RATE,peak=round(20*math.log10(max(1,peak)/32768),3),rms=round(20*math.log10(max(1,rms)/32768),3))
def decode(path):
    return subprocess.check_output(["ffmpeg","-nostdin","-v","error","-i",str(path),"-ar",str(RATE),"-ac","1","-f","s16le","-"],timeout=120)
def encode(pcm,bitrate,path):
    subprocess.run(["ffmpeg","-nostdin","-y","-v","error","-f","s16le","-ar",str(RATE),"-ac","1","-i","pipe:0","-c:a","libmp3lame","-b:a",bitrate,str(path)],input=pcm,check=True,timeout=180)
def process(path,p,bands,archive=False):
    src=duration(path)
    pcm=subprocess.check_output(["ffmpeg","-nostdin","-v","error","-i",str(path),"-af",filters(p,bands,archive),"-ar",str(RATE),"-ac","1","-f","s16le","-"],timeout=90)
    m=pcm_metrics(pcm)
    require(.25<m["duration"]<75 and -60<m["rms"]<0 and m["peak"]<=-1.7,"Invalid filtered sound: "+path.name)
    require(abs(m["duration"]-src/p["speed"])<max(.35,.12*src),"Unintended time stretch: "+path.name)
    return pcm,m

def validate(job,plan):
    expected=json.loads(subprocess.check_output(["node","scripts/voice-recording-plan.mjs"],cwd=REPO))
    require(plan==expected and len(plan)==165 and len({r['id'] for r in plan})==165,"Recording plan changed")
    events=[json.loads(l) for l in (job/"progress.jsonl").read_text().splitlines()]
    # A paid request may return technically valid but silent MP3 data. A
    # replacement requires a recorded rejection event and original raw bytes;
    # never silently overwrite a valid receipt or count the retry twice.
    by_id={}
    for event in events:
        state=event["state"];id=event["id"]
        if state=="rejected-silent":
            prior=by_id.pop(id,None)
            require(prior is not None and prior["sha256"]==event["sha256"],"Invalid rejection "+id)
            rejected=job/"rejected"/event["file"]
            require(rejected.is_file() and sha(rejected.read_bytes())==event["sha256"],"Missing rejected master "+id)
        elif state in ("saved","reused"):
            require(id not in by_id,"Duplicate effective receipt "+id)
            by_id[id]=event
    require(len(by_id)==len(plan),"Missing recording receipts")
    require({x.stem for x in (job/"raw").glob("*.mp3")}=={r['id'] for r in plan},"Incomplete recording files")
    require(not list((job/"raw").glob("*.pending")) and not list((job/"raw").glob("*.response")),"Unreviewed recording responses")
    for r in plan:
        f=job/"raw"/(r["id"]+".mp3");event=by_id[r["id"]]
        req={k:r[k] for k in ('text','voice','speed','pitch','instructions')}
        require(sha(json.dumps(req,ensure_ascii=False).encode())==event["request_sha256"],"Wrong request "+r["id"])
        if event["state"]=="reused":
            require(isinstance(event.get("sourceBankSha256"),str) and len(event["sourceBankSha256"])==64,"Missing reused-audio provenance")
        require(sha(f.read_bytes())==event["sha256"],"Damaged raw clip "+r["id"])
    return by_id

def stage_banks(job,out,config):
    plan=json.loads((job/"plan.json").read_text());receipts=validate(job,plan)
    def render(r):
        p=config["presets"][r["spirit"]]
        require((r["voice"],r["pitch"],r["speed"])==(p["voice"],p["basePitch"],p["baseSpeed"]),"Base voice mismatch "+r["id"])
        return process(job/"raw"/(r["id"]+".mp3"),p,config["bands"])
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:results=list(pool.map(render,plan))
    metrics={}
    for bank in ["world","idle"]:
        buf=bytearray();index={};segments=[]
        for r,(pcm,m) in zip(plan,results):
            if r["bank"]!=bank:continue
            buf.extend(bytes(round(RATE*.10)*2));offset=len(buf)/2/RATE
            item=dict(offset=round(offset,5),duration=round(m["duration"],5))
            buf.extend(pcm);buf.extend(bytes(round(RATE*.12)*2))
            persona=index.setdefault(r["spirit"],{})
            if bank=="world":persona.setdefault(r["action"],[]).append(dict(text=r["text"],**item))
            else:persona[r["text"]]=item
            segments.append((r["id"],item))
            metrics[r["id"]]={**m,"rawSha256":receipts[r["id"]]["sha256"],"requestSha256":receipts[r["id"]]["request_sha256"],"source":receipts[r["id"]]["state"]}
        with tempfile.TemporaryDirectory() as tmp:
            mp3=pathlib.Path(tmp)/"bank.mp3";encode(bytes(buf),"64k",mp3);data=mp3.read_bytes();decoded=decode(mp3)
        require(abs(len(decoded)-len(buf))<RATE*.08*2,"Encoded bank duration mismatch")
        for id,item in segments:
            start=round(item["offset"]*RATE)*2;length=round(item["duration"]*RATE)*2
            m=pcm_metrics(decoded[start:start+length])
            require(m["rms"]>-60 and m["peak"]<-.05,"Encoded silence/clipping "+id)
            metrics[id]["encodedPeak"]=m["peak"]
            metrics[id]["encodedRms"]=m["rms"]
        parts=[]
        for i,off in enumerate(range(0,len(data),PART_SIZE),1):
            name=f"{bank}-dialogue.mp3.part{i:02d}";chunk=data[off:off+PART_SIZE]
            (out/"stories"/name).write_bytes(chunk);parts.append({"name":name,"bytes":len(chunk)})
        m={"mixVersion":config["version"],"recordings":len(segments),"reused":[id for id,_ in segments if receipts[id]["state"]=="reused"],"planSha256":sha((job/"plan.json").read_bytes()),"bytes":len(data),"sha256":sha(data),"duration":len(buf)/2/RATE,"parts":parts,"lines":index}
        manifest(out/"src"/f"{bank}-dialogue-data.js",m)
        print(f"{bank}: {len(segments)} verified, mixed and encoded, {len(data):,} bytes",flush=True)
    (out/"metrics.json").write_text(json.dumps(metrics,indent=2))
def stage_archives(out,config):
    # Keep the Pi's archival takes and bedtime story source recordings intact.
    # Store separate tuned copies, with checksum and duration, rather than
    # overwriting the originals. The unused wave excuses are not duplicated.
    stories=js_json("stories.js");recordings=js_json("voice-recordings.js")
    files=[s["file"] for s in stories]+[v["file"] for r in recordings if r["id"]!="wave-archive" for v in r["variants"]]
    def render(file):
        src=REPO/"stories"/file
        pcm,m=process(src,config["presets"]["bob"],config["bands"],True)
        name="tuned-"+file;path=out/"stories"/name;encode(pcm,"96k",path)
        encoded=pcm_metrics(decode(path));require(encoded["peak"]<-.05,"Archive clipping "+file)
        return file,{"file":name,"sourceSha256":sha(src.read_bytes()),"sha256":sha(path.read_bytes()),"bytes":path.stat().st_size,"duration":round(encoded["duration"],5)}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:entries=dict(pool.map(render,files))
    manifest(out/"src"/"archive-tuning-data.js",{"mixVersion":config["version"],"clips":entries})
    print(f"Archives: {len(entries)} separately tuned Cedar clips; originals preserved",flush=True)

def main():
    parser=argparse.ArgumentParser();parser.add_argument("job",type=pathlib.Path);parser.add_argument("out",type=pathlib.Path);parser.add_argument("--archives-only",action="store_true")
    a=parser.parse_args()
    config=node_json('import {VOICE_TUNING,EQ_BANDS,MIX_VERSION} from "./src/voice-tuning.js"; console.log(JSON.stringify({version:MIX_VERSION,presets:VOICE_TUNING,bands:EQ_BANDS}));')
    for folder in ["src","stories"]:(a.out/folder).mkdir(parents=True,exist_ok=True)
    if not a.archives_only:stage_banks(a.job,a.out,config)
    stage_archives(a.out,config)
if __name__=="__main__":main()
