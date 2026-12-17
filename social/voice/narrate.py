"""Turns lines of text into spoken audio with Kokoro (free, Apache 2.0, runs on our own job).
Usage: python narrate.py jobs.json
jobs.json = {"voice": "af_heart", "speed": 0.95, "lines": [{"file": "/path/line-1.wav", "text": "..."}]}
Writes one WAV per line and prints {"file": seconds} as JSON on the last line of output."""
import sys, json
import numpy as np, soundfile as sf
from kokoro import KPipeline

job = json.load(open(sys.argv[1]))
pipe = KPipeline(lang_code='a')
out = {}
for ln in job['lines']:
    audio = np.concatenate([a for _, _, a in pipe(ln['text'], voice=job.get('voice', 'af_heart'), speed=job.get('speed', 0.95))])
    sf.write(ln['file'], audio, 24000)
    out[ln['file']] = len(audio) / 24000
print('DURATIONS ' + json.dumps(out))
