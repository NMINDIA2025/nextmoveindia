/* node run.cjs --skit skit01 [--when 2026-12-24T13:30:00+05:30 --upload]  (voices need Kokoro; see workflow) */
const { spawnSync } = require('child_process'); const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const id = arg('skit'), when = arg('when'), upload = process.argv.includes('--upload');
const SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY, BUCKET = 'social-media';
const skit = JSON.parse(fs.readFileSync(path.join(__dirname, 'skits.json'), 'utf8')).find(s => s.id === id);
if (!skit) throw new Error('unknown skit ' + id);
const dir = path.join(process.env.OUT_DIR || 'out-skits', id); fs.mkdirSync(dir, { recursive: true });
const run = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit' }); if (r.status !== 0) throw new Error(c + ' failed'); };
const sb = async (p, o = {}) => { const r = await fetch(SB + p, { ...o, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, ...(o.headers || {}) } }); if (!r.ok) throw new Error(p + ' ' + r.status + ' ' + await r.text()); return r; };
(async () => {
  fs.writeFileSync(path.join(dir, 'skit.json'), JSON.stringify(skit));
  run(process.env.PYSYN || 'python3', [path.join(__dirname, 'synth.py'), path.join(dir, 'skit.json'), dir]);
  if (process.argv.includes('--3d')) {
    run(process.env.PY3D || 'python3', [path.join(__dirname, '..', 'anim3d', 'skit3d.py'), path.join(__dirname, 'skits.json'), id, dir]);
    process.env.OVERLAY = '1'; process.env.FPS3D = process.env.FPSR || '15';
  }
  run('node', [path.join(__dirname, 'render_skit.cjs'), '--skit', id, '--dir', dir]);
  if (!upload) return;
  if (!when) throw new Error('--when is required');
  const utm = 'skit_' + id, mp4 = path.join(dir, 'reel.mp4');
  const lines = skit.lines.map(l => `${l.who === 'riya' ? 'Coach Riya' : 'Aarav'}: ${l.text}`).join('\n');
  const row = { campaign_id: '4446d32d-7407-4947-93ad-7dd9186071a7', category: skit.category, content_type: skit.contentType, format: 'ig_reel', topic: skit.title, hook: skit.hook,
    script: `Animated skit. ${lines}`, caption_instagram: `${skit.keywordLine}\n\n${skit.hook}\n\n${skit.parentLine||''}\n\nSave this for your child's next practice, and send it to another parent.\n\nCoach Riya and Aarav are cartoon characters. Book a free demo class at nextmoveindia.org (link in bio).\n\nFollow @_nextmoveindia_ for one speaking tip a day.`,
    caption_facebook: `${skit.keywordLine}\n\n${skit.hook}\n\nBook a free demo class: https://nextmoveindia.org/?utm_source=facebook&utm_medium=social&utm_campaign=launch_30d&utm_content=${utm}`,
    cta: 'Book a free demo class at nextmoveindia.org', hashtags: skit.hashtags, visual_direction: (process.argv.includes('--3d') ? 'Original 3D cartoon characters (Coach Riya and Aarav) with voices. Animated, not real people.' : 'Original cartoon characters (Coach Riya and Aarav) with voices. Animated, not real people.'), target_audience: 'Parents of children aged 3-17',
    objective: 'Reach, shares and demo enquiries', language: 'english', platforms: ['instagram', 'facebook'], status: 'pending_approval', scheduled_at: when, utm_content: utm, source: 'template' };
  const ex = await (await sb(`/rest/v1/social_content?utm_content=eq.${utm}&select=id,status`)).json(); let cid = ex[0] && ex[0].id;
  if (ex[0] && ex[0].status === 'published') { console.log('already published, skipped', id); return; }
  if (ex[0]) { delete row.status; delete row.scheduled_at; }
  if (cid) await sb(`/rest/v1/social_content?id=eq.${cid}`, { method: 'PATCH', body: JSON.stringify(row), headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' } });
  else cid = (await (await sb('/rest/v1/social_content', { method: 'POST', body: JSON.stringify(row), headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' } })).json())[0].id;
  const key = `${cid}/reel.mp4`;
  await sb(`/storage/v1/object/${BUCKET}/${key}`, { method: 'POST', body: fs.readFileSync(mp4), headers: { 'Content-Type': 'video/mp4', 'x-upsert': 'true' } });
  await sb(`/rest/v1/social_content_media?content_id=eq.${cid}`, { method: 'DELETE' });
  await sb('/rest/v1/social_content_media', { method: 'POST', body: JSON.stringify([{ content_id: cid, position: 0, media_type: 'video', width: 1080, height: 1920, storage_path: key, public_url: `${SB}/storage/v1/object/public/${BUCKET}/${key}`, rendered: true }]), headers: { 'Content-Type': 'application/json' } });
  console.log('added post', cid, 'for', when, '(pending approval)');
})().catch(e => { console.error(e); process.exit(1); });
