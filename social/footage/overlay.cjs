/* Teacher-footage editor: raw vertical clip + word timings -> branded reel.
   Usage: node overlay.cjs --video in.mp4 --words words.json --meta meta.json --out out.mp4
   words.json: [{"w":"Hello","s":0.2,"e":0.5}, ...]   (seconds)
   meta.json:  {"hookEnd":3.5,"cards":[{"num":1,"text":"Pause","at":"one pause"}],"keywords":["pause"],
                "end":{"kind":"follow"|"programs"}} */
const { chromium } = require('playwright');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const VIDEO = arg('video'), WORDS = arg('words'), META = arg('meta'), OUT = arg('out', 'out.mp4');
const FPS = 30, W = 1080, H = 1920, END_SECS = 3.6;
const words = JSON.parse(fs.readFileSync(WORDS, 'utf8'));
const meta = JSON.parse(fs.readFileSync(META, 'utf8'));
const dur = parseFloat(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', VIDEO]).stdout.toString());
const total = dur + END_SECS;
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const hasAudio = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', VIDEO]).stdout.toString().includes('audio');

// caption groups: up to 3 words, break on pauses > 0.45 s or sentence end
const groups = []; let cur = [];
words.forEach((w, i) => {
  cur.push(w);
  const next = words[i + 1];
  const brk = !next || cur.length >= 3 || next.s - w.e > 0.45 || /[.?!]$/.test(w.w);
  if (brk) { groups.push({ s: cur[0].s, e: cur[cur.length - 1].e + 0.25, w: cur }); cur = []; }
});
// cards: find trigger phrase in transcript; fall back to even spacing
const cards = (meta.cards || []).map((c, i, a) => {
  let t = null;
  if (c.at) {
    const q = c.at.split(/\s+/).map(norm).filter(Boolean);
    for (let k = 0; k + q.length <= words.length && t === null; k++) {
      if (q.every((x, j) => norm(words[k + j].w) === x) && (i === 0 || k >= 0)) t = words[k].s;
    }
  }
  if (t === null) t = dur * 0.2 + (dur * 0.6) * (i / Math.max(1, a.length));
  return { ...c, t };
}).sort((a, b) => a.t - b.t);
cards.forEach((c, i) => { c.end = Math.min(i + 1 < cards.length ? cards[i + 1].t : c.t + 4.5, dur); });
const kw = new Set((meta.keywords || []).map(norm));
const logoFile = path.join(__dirname, '..', 'brand', 'logo.png');
const logoImg = fs.existsSync(logoFile) ? 'data:image/png;base64,' + fs.readFileSync(logoFile).toString('base64') : null;
const programs = [['3-5', 'Tiny Talkers Phonics Club'], ['6-8', 'Smart Speakers Story World'], ['9-12', 'Young Leaders Academy'], ['13-17', 'Elite Anchors & Influencers']];

const html = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}html,body{width:${W}px;height:${H}px;background:transparent;overflow:hidden;font-family:Inter,'Arial Black',Arial,sans-serif}
#rib{position:absolute;top:0;right:70px;width:150px;height:210px;background:#101D35;clip-path:polygon(0 0,100% 0,100% 100%,50% 86%,0 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:26px;border-bottom:0}
#rib b{color:#FFF8EC;font-size:27px;line-height:1.05;letter-spacing:1px;text-align:center;font-weight:900}#rib i{color:#F5BC42;font-style:normal;font-size:27px;font-weight:900;letter-spacing:1px}
#rib .dot{width:34px;height:34px;border-radius:50%;background:#E87524;margin-bottom:10px;display:flex;align-items:center;justify-content:center;color:#FFF8EC;font-size:22px;font-weight:900}
#rib img{width:110px}
#cap{position:absolute;left:0;right:0;top:1230px;display:flex;justify-content:center}
#cap div{background:#E87524;border-radius:34px;padding:14px 34px 18px;font-size:70px;font-weight:900;color:#FFF8EC;white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.35);max-width:1000px}
#cap span{display:inline-block;margin:0 9px}#cap .on{color:#F5BC42;transform:scale(1.12)}#cap .kw{color:#101D35;background:#F5BC42;border-radius:14px;padding:0 12px}
#card{position:absolute;left:0;top:985px;display:flex;align-items:center}
#card .n{font-size:190px;font-weight:900;color:#F5BC42;line-height:1;text-shadow:0 8px 24px rgba(0,0,0,.45);margin:0 18px 0 46px}
#card .t{background:#101D35;border-left:12px solid #E87524;color:#FFF8EC;font-size:58px;font-weight:900;padding:22px 34px;border-radius:0 24px 24px 0;max-width:700px;line-height:1.1;box-shadow:0 12px 34px rgba(0,0,0,.4)}
#end{position:absolute;inset:0;background:#101D35;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px;color:#FFF8EC;text-align:center;padding:0 70px}
#end .brand{font-size:92px;font-weight:900;line-height:1}#end .brand i{color:#F5BC42;font-style:normal}
#end .tag{font-size:48px;color:#F5BC42;font-weight:800}
#end .pill{white-space:nowrap;background:#E87524;color:#FFF8EC;font-size:56px;font-weight:900;padding:26px 56px;border-radius:60px}
#end .site{font-size:54px;font-weight:800}
#end .row{display:flex;gap:22px;align-items:center;font-size:46px;font-weight:800;background:rgba(255,248,236,.08);padding:14px 30px;border-radius:20px;width:100%}#end .row b{color:#F5BC42;min-width:150px;text-align:left}
</style><body><div id="rib"></div><div id="card"></div><div id="cap"></div><div id="end"></div>
<script>
const G=${JSON.stringify(groups)},C=${JSON.stringify(cards)},KW=${JSON.stringify([...kw])},DUR=${dur},END=${JSON.stringify(meta.end || { kind: 'follow' })},LOGO=${JSON.stringify(logoImg)},PROG=${JSON.stringify(programs)};
const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
document.getElementById('rib').innerHTML=LOGO?'<img src="'+LOGO+'">':'<div class="dot">N</div><b>NEXT MOVE</b><i>INDIA</i>';
const rib=document.getElementById('rib'),cap=document.getElementById('cap'),card=document.getElementById('card'),end=document.getElementById('end');
const ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3);
window.draw=function(t){
  // ribbon drops in over first 0.6s
  rib.style.transform='translateY('+(-210*(1-ease(t/0.6)))+'px)';
  // caption
  let g=G.find(x=>t>=x.s&&t<x.e);
  if(g&&t<DUR){cap.innerHTML='<div>'+g.w.map(w=>{const on=t>=w.s&&t<w.e+0.05;const k=KW.includes(norm(w.w));return '<span class="'+(on?'on ':'')+(k?'kw':'')+'">'+w.w+'</span>';}).join(' ')+'</div>';cap.style.display='flex';}else cap.style.display='none';
  // card
  let c=C.find(x=>t>=x.t&&t<x.end);
  if(c){const p=ease((t-c.t)/0.3);card.style.display='flex';card.style.transform='translateX('+(-700*(1-p))+'px)';card.style.opacity=p;
    card.innerHTML=(c.num?'<div class="n">'+c.num+'</div>':'')+'<div class="t" style="'+(c.num?'':'margin-left:46px')+'">'+c.text+'</div>';}else card.style.display='none';
  // end card
  if(t>=DUR){const p=ease((t-DUR)/0.4);end.style.display='flex';end.style.opacity=p;
    const pulse=1+0.04*Math.sin((t-DUR)*9);
    end.innerHTML='<div class="brand">Next Move <i>India</i></div><div class="tag">Learn. Express. Communicate.</div>'+
      (END.kind==='programs'?PROG.map(r=>'<div class="row"><b>Ages '+r[0]+'</b><span>'+r[1]+'</span></div>').join('')
        :'<div class="pill" style="transform:scale('+pulse+')">Follow @_nextmoveindia_</div>')+
      '<div class="site">Free demo class: nextmoveindia.org</div>';}
  else end.style.display='none';
};
</script>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(html); await page.waitForTimeout(300);
  const hookEnd = Number(meta.hookEnd || 0);
  const base = OUT.replace(/\.mp4$/, '') + '.base.mp4';
  const vf = [
    `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`,
    hookEnd ? `hue=s='if(lt(t,${hookEnd}),0.05,1)'` : null,
    'eq=contrast=1.06:saturation=1.08',
    `tpad=stop_mode=clone:stop_duration=${END_SECS}`, 'fps=' + FPS, 'format=yuv420p',
  ].filter(Boolean).join(',');
  const pre = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', VIDEO, '-vf', vf,
    ...(hasAudio ? ['-af', `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,apad=pad_dur=${END_SECS + 1}`] : []),
    '-t', String(total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', ...(hasAudio ? ['-c:a', 'aac', '-b:a', '160k'] : []), base], { stdio: 'inherit' });
  if (pre.status !== 0) throw new Error('base pass failed');
  const args = ['-y', '-loglevel', process.env.FFLOG || 'error', '-i', base, '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-filter_complex', '[0:v][1:v]overlay=0:0:format=auto,format=yuv420p[v]',
    '-map', '[v]', ...(hasAudio ? ['-map', '0:a'] : []), '-t', String(total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-r', String(FPS), ...(hasAudio ? ['-c:a', 'copy'] : []), '-movflags', '+faststart', OUT];
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.ceil(total * FPS); let last = null, lastSig = '';
  for (let i = 0; i < n; i++) {
    const t = i / FPS;
    const sig = await page.evaluate(tt => { window.draw(tt); return document.body.innerHTML + '|' + document.getElementById('rib').style.transform; }, t);
    if (sig !== lastSig) { last = await page.screenshot({ omitBackground: true, type: 'png' }); lastSig = sig; }
    if (!ff.stdin.write(last)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  try { fs.unlinkSync(base); } catch (e) {}
  console.log('done', OUT, total.toFixed(1) + 's', groups.length + ' caption groups,', cards.length + ' cards');
})();
