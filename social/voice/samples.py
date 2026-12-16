"""Generates voice samples with free, commercially usable open models so a person can listen and choose.
Each engine runs separately: if one fails, the others still produce output. Output goes to ./samples-out."""
import os, sys, time, json, traceback
import numpy as np, soundfile as sf

OUT = os.path.join(os.path.dirname(__file__), 'samples-out'); os.makedirs(OUT, exist_ok=True)
EN = "Does your child go quiet when it is time to speak? Try the one sentence rule today. Ask for one full sentence, every single day. Small steps build big confidence."
HI = "क्या आपका बच्चा बोलने के समय चुप हो जाता है? आज से एक आसान नियम अपनाइए। हर दिन बच्चे से एक पूरा वाक्य बुलवाइए। छोटे कदम, बड़ा आत्मविश्वास।"
HINGLISH = "अगर आपका बच्चा stage पर बोलने से घबराता है, तो घबराइए मत। रोज़ सिर्फ़ पाँच मिनट practice कराइए, और उसकी confidence ख़ुद बढ़ने लगेगी।"
report = []

def log(engine, name, secs, dur, ok=True, err=''):
    report.append(dict(engine=engine, name=name, gen_seconds=round(secs, 1), audio_seconds=round(dur, 1), ok=ok, error=err))
    print(report[-1], flush=True)

def kokoro():
    from kokoro import KPipeline
    for lang, voices, text in (('a', ['af_heart', 'af_bella', 'am_michael'], EN), ('h', ['hf_alpha', 'hf_beta', 'hm_omega', 'hm_psi'], HI)):
        pipe = KPipeline(lang_code=lang)
        for v in voices:
            t = time.time()
            try:
                audio = np.concatenate([a for _, _, a in pipe(text, voice=v, speed=1.0)])
                sf.write(f'{OUT}/kokoro_{v}.wav', audio, 24000); log('kokoro', v, time.time() - t, len(audio) / 24000)
            except Exception as e:
                log('kokoro', v, time.time() - t, 0, False, str(e)[:200])
        if lang == 'h':
            for v in ('hf_alpha', 'hm_omega'):
                t = time.time()
                try:
                    audio = np.concatenate([a for _, _, a in pipe(HINGLISH, voice=v)])
                    sf.write(f'{OUT}/kokoro_hinglish_{v}.wav', audio, 24000); log('kokoro', 'hinglish_' + v, time.time() - t, len(audio) / 24000)
                except Exception as e:
                    log('kokoro', 'hinglish_' + v, time.time() - t, 0, False, str(e)[:200])

def parler():
    import torch
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer
    name = 'ai4bharat/indic-parler-tts'; tok_kw = {'token': os.environ.get('HF_TOKEN') or None}
    model = ParlerTTSForConditionalGeneration.from_pretrained(name, **tok_kw).to('cpu')
    tok = AutoTokenizer.from_pretrained(name, **tok_kw)
    dtok = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
    tail = "speaks in a friendly, warm, expressive tone at a natural pace, with very clear audio and no background noise."
    jobs = [('hi_divya', HI, f"Divya's voice {tail}"), ('hi_rohit', HI, f"Rohit's voice {tail}"),
            ('hinglish_divya', HINGLISH, f"Divya's voice {tail}"), ('hinglish_rohit', HINGLISH, f"Rohit's voice {tail}"),
            ('en_mary', EN, f"Mary's voice {tail}"), ('en_thoma', EN, f"Thoma's voice {tail}")]
    for label, text, desc in jobs:
        t = time.time()
        try:
            d = dtok(desc, return_tensors='pt'); p = tok(text, return_tensors='pt')
            with torch.no_grad():
                g = model.generate(input_ids=d.input_ids, attention_mask=d.attention_mask, prompt_input_ids=p.input_ids, prompt_attention_mask=p.attention_mask)
            audio = g.cpu().numpy().squeeze(); sr = model.config.sampling_rate
            sf.write(f'{OUT}/parler_{label}.wav', audio, sr); log('indic-parler-tts', label, time.time() - t, len(audio) / sr)
        except Exception as e:
            log('indic-parler-tts', label, time.time() - t, 0, False, str(e)[:200])

for fn in (kokoro, parler):
    try: fn()
    except Exception as e:
        traceback.print_exc(); log(fn.__name__, 'engine', 0, 0, False, str(e)[:300])
json.dump(report, open(f'{OUT}/report.json', 'w'), indent=2, ensure_ascii=False)
