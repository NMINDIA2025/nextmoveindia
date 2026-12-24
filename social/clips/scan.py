"""Scan one class recording: transcript with timestamps + contact sheets. Usage: scan.py video out_dir"""
import sys, os, json, subprocess
v, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
subprocess.run(['ffmpeg','-y','-loglevel','error','-i',v,'-vn','-ac','1','-ar','16000',out+'/a.wav'],check=True)
from faster_whisper import WhisperModel
m = WhisperModel('small', device='cpu', compute_type='int8')
segs, info = m.transcribe(out+'/a.wav', vad_filter=True, beam_size=1)
rows = [{'s': round(s.start,1), 'e': round(s.end,1), 't': s.text.strip()} for s in segs]
json.dump({'lang': info.language, 'segments': rows}, open(out+'/transcript.json','w'), ensure_ascii=False)
dur = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',v]).decode())
# one frame every 30 s, tiled 4 across, 320 px wide, with the time stamped
subprocess.run(['ffmpeg','-y','-loglevel','error','-i',v,'-vf',"fps=1/30,scale=320:-1,drawtext=text='%{pts\\:hms}':x=6:y=6:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.6,tile=4x6",'-q:v','5',out+'/sheet_%02d.jpg'],check=True)
os.remove(out+'/a.wav'); print('duration', dur, 'segments', len(rows))
