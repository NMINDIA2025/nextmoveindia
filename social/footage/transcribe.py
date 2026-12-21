"""Word-level transcript of a clip with faster-whisper (free, runs on the CPU). Usage: transcribe.py in.mp4 words.json"""
import sys, json
from faster_whisper import WhisperModel
src, out = sys.argv[1], sys.argv[2]
model = WhisperModel("small.en", device="cpu", compute_type="int8")
segs, info = model.transcribe(src, word_timestamps=True, vad_filter=True, language="en", beam_size=5)
words = [{"w": w.word.strip(), "s": round(w.start, 2), "e": round(w.end, 2)} for s in segs for w in s.words if w.word.strip()]
json.dump(words, open(out, "w"))
print("WORDS", len(words), "first:", " ".join(x["w"] for x in words[:12]))
