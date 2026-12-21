/* Edit one teacher clip and (optionally) add it to the dashboard as a post awaiting approval.
   node run.cjs --clip clip02 --video raw.mp4 [--when 2026-12-24T21:00:00+05:30] [--upload] */
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const id = arg('clip'), video = arg('video'), when = arg('when'), upload = process.argv.includes('--upload');
const SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY, BUCKET = 'social-media';
const clip = JSON.parse(fs.readFileSync(path.join(__dirname, 'clips.json'), 'utf8')).find(c => c.id === id);
if (!clip) throw new Error('unknown clip ' + id);
const work = path.join(process.env.OUT_DIR || 'out-teacher', id); fs.mkdirSync(work, { recursive: true });
const run = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'inherit' }); if (r.status !== 0) throw new Error(cmd + ' failed'); };
const sb = async (p, o = {}) => { const r = await fetch(SB + p, { ...o, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, ...(o.headers || {}) } }); if (!r.ok) throw new Error(p + ' ' + r.status + ' ' + await r.text()); return r; };
(async () => {
  let src = video;
  if (!src) { // download the raw clip the team put in the storage bucket under raw/
    src = path.join(work, 'raw.mp4');
    const r = await sb(`/storage/v1/object/${BUCKET}/raw/${id}.mp4`); fs.writeFileSync(src, Buffer.from(await r.arrayBuffer()));
  }
  const words = path.join(work, 'words.json'), meta = path.join(work, 'meta.json'), out = path.join(work, 'reel.mp4');
  run('python3', [path.join(__dirname, 'transcribe.py'), src, words]);
  fs.writeFileSync(meta, JSON.stringify({ hookEnd: clip.hookEnd, cards: clip.cards, keywords: clip.keywords, end: { kind: clip.end } }));
  run('node', [path.join(__dirname, 'overlay.cjs'), '--video', src, '--words', words, '--meta', meta, '--out', out]);
  if (!upload) return console.log('edited ->', out);
  if (!when) throw new Error('--when is required with --upload');
  const utm = 'teacher_' + id;
  const ex = await (await sb(`/rest/v1/social_content?utm_content=eq.${utm}&select=id`)).json();
  let cid = ex[0] && ex[0].id;
  const tags = clip.hashtags, body = clip.script.replace(/\s*Follow Next Move India.*$/, '');
  const row = { campaign_id: '4446d32d-7407-4947-93ad-7dd9186071a7', category: clip.category, content_type: clip.contentType, format: 'ig_reel', topic: clip.title, hook: clip.title,
    script: `Teacher video. ${clip.script}`, caption_instagram: `${clip.keywordLine}\n\n${body}\n\nFollow @_nextmoveindia_ for one speaking tip a day.`,
    caption_facebook: `${clip.keywordLine}\n\n${body}\n\nLearn more: https://nextmoveindia.org/?utm_source=facebook&utm_medium=social&utm_campaign=launch_30d&utm_content=${utm}`,
    cta: 'Follow for one speaking tip a day.', hashtags: tags, visual_direction: 'Teacher on camera with captions, cards and logo. Real footage; no AI-generated people.', target_audience: 'Parents of children aged 3-17',
    objective: 'Trust and demo enquiries', language: 'english', platforms: ['instagram', 'facebook'], status: 'pending_approval', scheduled_at: when, utm_content: utm, source: 'template' };
  if (cid) await sb(`/rest/v1/social_content?id=eq.${cid}`, { method: 'PATCH', body: JSON.stringify(row), headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' } });
  else cid = (await (await sb('/rest/v1/social_content', { method: 'POST', body: JSON.stringify(row), headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' } })).json())[0].id;
  const key = `${cid}/reel.mp4`;
  await sb(`/storage/v1/object/${BUCKET}/${key}`, { method: 'POST', body: fs.readFileSync(out), headers: { 'Content-Type': 'video/mp4', 'x-upsert': 'true' } });
  await sb(`/rest/v1/social_content_media?content_id=eq.${cid}`, { method: 'DELETE' });
  await sb('/rest/v1/social_content_media', { method: 'POST', body: JSON.stringify([{ content_id: cid, position: 0, media_type: 'video', width: 1080, height: 1920, storage_path: key, public_url: `${SB}/storage/v1/object/public/${BUCKET}/${key}`, rendered: true }]), headers: { 'Content-Type': 'application/json' } });
  console.log('added post', cid, 'for', when, '(pending approval)');
})().catch(e => { console.error(e); process.exit(1); });
