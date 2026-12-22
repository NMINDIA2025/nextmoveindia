"""Voices for a cartoon skit. Usage: synth.py skit.json outdir [--fake]
Writes outdir/track.wav and outdir/timeline.json (line start/duration + mouth envelope at 30 fps)."""
import sys, json, os, subprocess, numpy as np, soundfile as sf
skit = json.load(open(sys.argv[1])); out = sys.argv[2]; fake = '--fake' in sys.argv
os.makedirs(out, exist_ok=True)
SR, FPS = 24000, 30
HOOK, TAKE, END, GAP = 2.6, 3.4, 3.8, 0.28
VOICE = {'riya': ('af_heart', 0.98, 1.0), 'aarav': ('am_michael', 1.05, 1.16)}   # voice, speed, pitch factor
if not fake:
    from kokoro import KPipeline
    pipe = KPipeline(lang_code='a')
def speak(who, text, i):
    v, sp, pitch = VOICE[who]
    if fake:
        n = max(8, len(text.split())); a = []
        for k in range(n):
            t = np.arange(int(0.22 * SR)) / SR
            a.append(np.sin(2 * np.pi * (180 if who == 'riya' else 260) * t) * (0.5 + 0.4 * np.sin(k * 1.7)) * np.hanning(len(t)))
        return np.concatenate(a).astype('float32')
    au = np.concatenate([x for _, _, x in pipe(text, voice=v, speed=sp)]).astype('float32')
    if pitch != 1.0:   # lift the voice a little so the student sounds younger; tempo is kept
        tmp = os.path.join(out, f'p{i}.wav'); sf.write(tmp, au, SR)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-af', f'asetrate={int(SR*pitch)},aresample={SR},atempo={1/pitch:.4f}', tmp + '.o.wav'], check=True)
        au, _ = sf.read(tmp + '.o.wav', dtype='float32'); os.remove(tmp); os.remove(tmp + '.o.wav')
    return au
parts = [np.zeros(int(HOOK * SR), 'float32')]; t = HOOK; lines = []
for i, l in enumerate(skit['lines']):
    a = speak(l['who'], l['text'], i)
    d = len(a) / SR
    hop = SR // FPS; n = int(np.ceil(len(a) / hop))
    rms = np.array([np.sqrt(np.mean(a[k*hop:(k+1)*hop] ** 2) + 1e-12) for k in range(n)])
    env = np.clip(rms / (np.percentile(rms, 95) + 1e-9), 0, 1)
    env = np.convolve(env, [0.25, 0.5, 0.25], 'same')
    lines.append({**l, 'start': round(t, 3), 'dur': round(d, 3), 'env': [round(float(x), 2) for x in env]})
    parts += [a, np.zeros(int(GAP * SR), 'float32')]; t += d + GAP
take_start = t; total = t + TAKE + END
parts.append(np.zeros(int((TAKE + END) * SR), 'float32'))
track = np.concatenate(parts); sf.write(os.path.join(out, 'track.wav'), track, SR)
json.dump({'hook': HOOK, 'lines': lines, 'takeStart': round(take_start, 3), 'takeDur': TAKE, 'endDur': END, 'total': round(total, 3)}, open(os.path.join(out, 'timeline.json'), 'w'))
print('TIMELINE total', round(total, 1), 's,', len(lines), 'lines')
