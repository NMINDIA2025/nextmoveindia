/* Next Move India - social media renderer
 * Turns content rows into brand-styled PNG images / carousel slides and text-led slideshow MP4 reels.
 * These are original text graphics: no photos, no people, no voice-over, no fabricated classroom scenes.
 *
 * Modes
 *   Local test:  INPUT_JSON=sample.json OUT_DIR=out node render.cjs
 *   Live:        SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... UPLOAD=1 node render.cjs
 * Optional: ONLY_IDS=id1,id2   FORCE=1 (re-render items that already have media)   RENDER_LIMIT=20
 * The service role key is used server-side only (GitHub Actions secret). It is never sent to a browser.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { chromium } = require('playwright');

const OUT = process.env.OUT_DIR || path.join(__dirname, 'out');
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = 'social-media';
const SITE = 'nextmoveindia.org';
const NARRATE = process.env.NARRATE === '1';                 // add an English voice-over to English reels
const NARRATE_REQUIRED = process.env.NARRATE_REQUIRED === '1'; // if the voice fails, fail the item instead of posting a silent reel
const VOICE = process.env.NARRATION_VOICE || 'af_heart';
const VOICE_SCRIPT = process.env.VOICE_SCRIPT || path.join(__dirname, 'voice', 'narrate.py');
const SIZES = { reel: [1080, 1920], portrait: [1080, 1350], square: [1080, 1080] };

const PALETTES = [
  { bg: 'linear-gradient(135deg,#f25c05,#e6246f)', fg: '#ffffff', accent: '#ffe08a', tile: 'rgba(255,255,255,.18)' },
  { bg: '#fff6df', fg: '#2a0f3a', accent: '#e6246f', tile: '#ffffff' },
  { bg: '#2a0f3a', fg: '#ffffff', accent: '#ffc72c', tile: 'rgba(255,255,255,.12)' },
  { bg: 'linear-gradient(135deg,#ffc72c,#ff7a1a)', fg: '#2a0f3a', accent: '#ffffff', tile: 'rgba(255,255,255,.45)' },
];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const strip = s => String(s || '').replace(/^\s*(text on screen:)\s*/i, '').replace(/^[\s'"‘“]+|[\s'"’”]+$/g, '').trim();

/* ---------- turn a content row into frames ---------- */
function splitTitleBody(t) {
  const m = t.match(/^(.{2,40}?)\s(?:-|->|→)\s(.+)$/);
  return m ? { title: m[1], body: m[2] } : { title: t, body: '' };
}
function captionLines(c) {
  const hook = (c.hook || '').trim();
  return String(c.caption_instagram || '').split('\n').map(s => s.trim())
    .filter(s => s && s !== hook && !/^save\b/i.test(s)).slice(0, 5).map(s => s.length > 260 ? s.slice(0, 260).replace(/\s+\S*$/, '') + '...' : s);
}
function buildFrames(c) {
  const f = c.format;
  const script = String(c.script || '');
  if (f === 'ig_carousel') {
    const parts = [...script.matchAll(/Slide\s*\d+\s*:\s*([\s\S]*?)(?=Slide\s*\d+\s*:|$)/g)].map(m => m[1].trim());
    const size = SIZES.portrait;
    if (!parts.length) throw new Error('carousel script has no "Slide N:" parts');
    return parts.map((p, i) => {
      const last = i === parts.length - 1;
      if (i === 0) return { kind: 'cover', title: c.hook || strip(p), body: '', size, swipe: true, n: i + 1, of: parts.length };
      if (last) return { kind: 'cta', title: strip(p), body: 'Follow @_nextmoveindia_ for more', size, n: i + 1, of: parts.length };
      const tb = splitTitleBody(strip(p));
      return { kind: 'point', ...tb, size, swipe: true, n: i + 1, of: parts.length };
    });
  }
  if (f === 'ig_reel' || f === 'fb_reel') {
    const segs = [...script.matchAll(/(\d+)\s*-\s*(\d+)\s*s\s*:\s*([\s\S]*?)(?=\d+\s*-\s*\d+\s*s\s*:|$)/g)];
    if (!segs.length) throw new Error('reel script has no "0-3s:" timing parts');
    return segs.map((m, i) => ({
      kind: i === 0 ? 'cover' : (i === segs.length - 1 ? 'cta' : 'point'),
      title: strip(m[3]), body: '', size: SIZES.reel, dur: Math.max(3, Number(m[2]) - Number(m[1])), n: i + 1, of: segs.length,
    }));
  }
  // single image or Facebook post
  const lines = captionLines(c);
  const opts = lines.filter(l => /^[A-D]\)/.test(l));
  const rest = lines.filter(l => !/^[A-D]\)/.test(l));
  return [{ kind: 'image', title: c.hook || c.topic, body: opts.length ? '' : rest.slice(0, 3).join('\n'), tiles: opts, pill: c.cta || '',
    size: f === 'fb_post' ? SIZES.square : SIZES.portrait, n: 1, of: 1 }];
}

/* ---------- voice-over ---------- */
// Make on-screen wording read naturally when spoken.
function spoken(t) {
  return String(t || '').replace(/^\s*(\d+)\.\s+/, 'Number $1. ').replace(/(\d+)\s*-\s*(\d+)/g, '$1 to $2').replace(/&/g, ' and ')
    .replace(/nextmoveindia\.org/gi, 'next move india dot org').replace(/\bLink in bio\b:?/i, 'Link in bio.').replace(/\s+/g, ' ').trim();
}
function narrate(frames, dir) {
  const lines = frames.map((f, i) => ({ file: path.join(dir, `voice-${i}.wav`), text: spoken(f.title) }));
  const jobFile = path.join(dir, 'voice-job.json');
  fs.writeFileSync(jobFile, JSON.stringify({ voice: VOICE, speed: 0.95, lines }));
  const r = spawnSync(process.env.PYTHON || 'python3', [VOICE_SCRIPT, jobFile], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = (r.stdout || '').match(/DURATIONS (\{.*\})/);
  if (r.status !== 0 || !m) throw new Error('voice-over failed: ' + String(r.stderr || r.stdout).slice(-400));
  const d = JSON.parse(m[1]);
  lines.forEach((l, i) => {
    frames[i].audio = l.file;
    frames[i].dur = Math.max(2.5, Math.ceil((d[l.file] + 0.9) * 10) / 10); // each line stays on screen as long as it is spoken, plus a short pause (no dead air)
  });
  return frames;
}

/* ---------- HTML for one frame ---------- */
function frameHtml(fr, idx) {
  const [w, h] = fr.size, reel = h === 1920;
  const pal = fr.kind === 'cover' || fr.kind === 'image' ? PALETTES[0] : fr.kind === 'cta' ? PALETTES[3] : PALETTES[idx % 2 === 0 ? 1 : 2];
  const tiles = (fr.tiles || []).map(t => `<div class="tile">${esc(t)}</div>`).join('');
  const body = fr.body ? `<div class="body fit" data-max="${reel ? 58 : 46}">${esc(fr.body).replace(/\n/g, '<br>')}</div>` : '';
  const pill = fr.pill ? `<div class="pill">${esc(fr.pill)}</div>` : '';
  const counter = fr.of > 1 && !reel ? `<span>${fr.n} / ${fr.of}</span>` : '<span></span>';
  const swipe = fr.swipe ? '<span class="sw">Swipe &rarr;</span>' : '';
  return `<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0}
  body{width:${w}px;height:${h}px;background:${pal.bg};color:${pal.fg};font-family:Inter,'Segoe UI',Arial,'DejaVu Sans',sans-serif;display:flex;flex-direction:column;padding:${reel ? '170px 90px 190px' : '80px 80px 70px'};overflow:hidden}
  .top{display:flex;justify-content:space-between;align-items:center;font-weight:800;letter-spacing:.14em;font-size:${reel ? 30 : 26}px;color:${pal.accent}}
  .mid{flex:1;display:flex;flex-direction:column;justify-content:center;gap:${reel ? 56 : 40}px;min-height:0}
  .title{font-weight:900;line-height:1.1;letter-spacing:-.01em}
  .body{font-weight:600;line-height:1.35;opacity:.95}
  .tile{background:${pal.tile};border-radius:26px;padding:26px 32px;font-size:44px;font-weight:700;margin-top:16px}
  .pill{align-self:flex-start;background:${pal.fg};color:${pal.bg.startsWith('#') ? pal.bg : '#e6246f'};padding:16px 34px;border-radius:999px;font-weight:800;font-size:34px}
  .bar{width:120px;height:10px;border-radius:8px;background:${pal.accent}}
  .foot{display:flex;justify-content:space-between;font-weight:700;font-size:${reel ? 34 : 28}px;opacity:.9}
  </style>
  <div class="top"><span>NEXT MOVE INDIA</span>${swipe}</div>
  <div class="mid"><div class="bar"></div>
   <div class="title fit" data-max="${fr.kind === 'cover' || fr.kind === 'image' ? (reel ? 130 : 96) : (reel ? 112 : 84)}">${esc(fr.title)}</div>
   ${body}${tiles}${pill}</div>
  <div class="foot"><span>${SITE}</span>${counter}</div>
  <script>
   const els=[...document.querySelectorAll('.fit')];els.forEach(el=>el.style.fontSize=el.dataset.max+'px');
   const mid=document.querySelector('.mid');let guard=0;
   const used=()=>mid.lastElementChild.getBoundingClientRect().bottom-mid.firstElementChild.getBoundingClientRect().top;
   while(used()>mid.clientHeight-24&&guard++<80){els.forEach(el=>{const v=parseFloat(el.style.fontSize);if(v>28)el.style.fontSize=(v-2)+'px'})}
  </script>`;
}

/* ---------- Supabase helpers (server-side only) ---------- */
async function sb(pathname, opts = {}) {
  const res = await fetch(SB_URL + pathname, { ...opts, headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, ...(opts.headers || {}) } });
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${pathname} -> ${res.status} ${await res.text()}`);
  return res;
}
async function loadContent() {
  if (process.env.INPUT_JSON) return JSON.parse(fs.readFileSync(process.env.INPUT_JSON, 'utf8'));
  const only = process.env.ONLY_IDS ? `&id=in.(${process.env.ONLY_IDS})` : '';
  const lim = process.env.RENDER_LIMIT || 30;
  const rows = await (await sb(`/rest/v1/social_content?select=*,social_content_media(id,rendered)&status=in.(pending_approval,approved,scheduled)${only}&order=scheduled_at.asc&limit=${lim}`)).json();
  const fm = process.env.ONLY_FORMATS ? process.env.ONLY_FORMATS.split(',') : null;
  const pick = fm ? rows.filter(r => fm.includes(r.format)) : rows;
  return process.env.FORCE ? pick : pick.filter(r => !(r.social_content_media || []).some(m => m.rendered));
}
async function upload(contentId, file, type) {
  const key = `${contentId}/${path.basename(file)}`;
  await sb(`/storage/v1/object/${BUCKET}/${key}`, { method: 'POST', body: fs.readFileSync(file), headers: { 'Content-Type': type, 'x-upsert': 'true' } });
  return { key, url: `${SB_URL}/storage/v1/object/public/${BUCKET}/${key}` };
}

/* ---------- main ---------- */
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const items = await loadContent();
  console.log(`Rendering ${items.length} item(s)`);
  const browser = await chromium.launch();
  const manifest = [], failures = [];
  for (const c of items) {
    const dir = path.join(OUT, (c.utm_content || c.id));
    try {
      fs.mkdirSync(dir, { recursive: true });
      const frames = buildFrames(c);
      const isReel = c.format === 'ig_reel' || c.format === 'fb_reel';
      const voiced = NARRATE && isReel && c.language === 'english';
      if (voiced) {
        try { narrate(frames, dir); }
        catch (e) { if (NARRATE_REQUIRED) throw e; console.warn('WARN voice-over skipped for', c.topic, '-', e.message); }
      }
      const files = [];
      for (let i = 0; i < frames.length; i++) {
        const [w, h] = frames[i].size;
        const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
        await page.setContent(frameHtml(frames[i], i), { waitUntil: 'load' });
        const file = path.join(dir, `frame-${String(i + 1).padStart(2, '0')}.png`);
        await page.screenshot({ path: file });
        await page.close();
        files.push(file);
      }
      const media = [];
      if (c.format === 'ig_reel' || c.format === 'fb_reel') {
        const segs = files.map((f, i) => {
          const out = path.join(dir, `seg-${i}.mp4`), d = frames[i].dur;
          const audioIn = frames[i].audio
            ? ['-i', frames[i].audio] : ['-f', 'lavfi', '-t', String(d), '-i', 'anullsrc=r=44100:cl=stereo'];
          const af = frames[i].audio ? ['-af', `adelay=300|300,apad=whole_dur=${d},aresample=44100`] : [];
          execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-t', String(d), '-i', f, ...audioIn, ...af,
            '-vf', `fps=30,format=yuv420p,fade=t=in:st=0:d=0.3,fade=t=out:st=${d - 0.3}:d=0.3`, '-t', String(d), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-ar', '44100', '-ac', '2', '-shortest', out]);
          return out;
        });
        fs.writeFileSync(path.join(dir, 'list.txt'), segs.map(s => `file '${path.basename(s)}'`).join('\n'));
        const mp4 = path.join(dir, 'reel.mp4');
        if (frames.some(x => x.audio)) { // even out the loudness of the voice-over, keep the picture untouched
          execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-ar', '44100', '-b:a', '160k', '-movflags', '+faststart', mp4]);
        } else {
          execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-c', 'copy', '-movflags', '+faststart', mp4]);
        }
        media.push({ file: mp4, type: 'video/mp4', media_type: 'video', w: 1080, h: 1920 });
        segs.forEach(s => fs.unlinkSync(s));
        frames.forEach(x => { if (x.audio && fs.existsSync(x.audio)) fs.unlinkSync(x.audio); });
      } else {
        files.forEach(f => media.push({ file: f, type: 'image/png', media_type: 'image', w: frames[0].size[0], h: frames[0].size[1] }));
      }
      if (process.env.UPLOAD === '1') {
        // replace any older media rows for this item, then add the new ones
        await sb(`/rest/v1/social_content_media?content_id=eq.${c.id}`, { method: 'DELETE' });
        const rows = [];
        for (let i = 0; i < media.length; i++) {
          const up = await upload(c.id, media[i].file, media[i].type);
          rows.push({ content_id: c.id, position: i, media_type: media[i].media_type, width: media[i].w, height: media[i].h, storage_path: up.key, public_url: up.url, rendered: true });
        }
        await sb('/rest/v1/social_content_media', { method: 'POST', body: JSON.stringify(rows), headers: { 'Content-Type': 'application/json' } });
      }
      manifest.push({ id: c.id, topic: c.topic, format: c.format, files: media.map(m => path.relative(OUT, m.file)) });
      console.log('OK  ', c.topic, '->', media.length, media[0].media_type);
    } catch (e) {
      failures.push({ id: c.id, topic: c.topic, error: String(e.message || e) });
      console.error('FAIL', c.topic, e.message || e);
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ rendered: manifest, failed: failures }, null, 2));
  if (failures.length) process.exitCode = 1;
})();
