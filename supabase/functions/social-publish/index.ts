// social-publish: publishes scheduled posts to Instagram and a Facebook Page through the official Meta Graph API.
// Safety: honours the pause / automation switches, only posts content an admin approved and scheduled,
// claims each queue row atomically (no double posting), retries temporary errors with back-off,
// and never retries something that might already be live. Tokens are read server-side only and never returned.
// Auth (verify_jwt is off on purpose): shared database secret (x-cron-secret) or a signed-in admin's JWT.
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = `https://graph.facebook.com/${Deno.env.get("META_GRAPH_VERSION") ?? "v23.0"}`;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_ATTEMPTS = 3;
const BACKOFF_MIN = [5, 15, 45];

class MetaError extends Error { code?: number; status: number; constructor(e: any, status: number) { super(e?.message ?? "Meta error"); this.code = e?.code; this.status = status; } }
class Fatal extends Error {}      // never retried
class Pending extends Error {}    // not ready yet, resume later (no new post is created)
const isAuth = (e: unknown) => e instanceof MetaError && (e.code === 190 || e.status === 401);
const isTransient = (e: unknown) => !(e instanceof Fatal) && (!(e instanceof MetaError) || e.status >= 500 || [1, 2, 4, 17, 32, 341, 613].includes(e.code ?? -1));

async function allowed(req: Request): Promise<boolean> {
  const s = req.headers.get("x-cron-secret");
  if (s) { const { data } = await db.rpc("social_check_cron_secret", { p_secret: s }); return data === true; }
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return false;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return false;
  const { data: p } = await db.from("profiles").select("role,active").eq("id", u.user.id).maybeSingle();
  return p?.role === "admin" && p?.active !== false;
}

async function meta(method: "GET" | "POST" | "DELETE", path: string, p: Record<string, string>, token: string) {
  const url = new URL(`${GRAPH}/${path}`);
  const params = new URLSearchParams({ ...p, access_token: token });
  const init: RequestInit = { method };
  if (method === "POST") { init.body = params; init.headers = { "Content-Type": "application/x-www-form-urlencoded" }; } else url.search = params.toString();
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new MetaError(j.error ?? { message: `HTTP ${r.status}` }, r.status);
  return j;
}
async function log(queueId: string | null, level: "info" | "warn" | "error", message: string, details?: unknown) {
  await db.from("social_publish_logs").insert({ queue_id: queueId, level, message, details: details ?? null });
}
async function tokenFor(accountId: string): Promise<string> {
  const { data } = await db.rpc("social_get_token", { p_account: accountId });
  if (!data) throw new Fatal("No access token stored for this account. Reconnect Meta.");
  return data as string;
}
function captionFor(c: any, platform: "instagram" | "facebook") {
  const base = (platform === "instagram" ? c.caption_instagram : c.caption_facebook) ?? c.caption_instagram ?? c.caption_facebook ?? "";
  const tags = (c.hashtags ?? []).join(" ");
  return (tags ? `${base}\n\n${tags}` : base).slice(0, 2200);
}

/* ---------------- Instagram ---------------- */
async function publishInstagram(c: any, media: any[], acct: any, token: string, row: any) {
  const ig = acct.external_id, caption = captionFor(c, "instagram");
  let container: string = row.container_id;
  if (!container) {
    const isReel = c.format === "ig_reel" || c.format === "fb_reel";
    if (isReel) {
      const v = media.find((m) => m.media_type === "video");
      if (!v) throw new Fatal("No rendered video for this Reel yet.");
      container = (await meta("POST", `${ig}/media`, { media_type: "REELS", video_url: v.public_url, caption, share_to_feed: "true" }, token)).id;
    } else {
      const imgs = media.filter((m) => m.media_type === "image");
      if (!imgs.length) throw new Fatal("No rendered image for this post yet.");
      if (imgs.length === 1) {
        const p: Record<string, string> = { image_url: imgs[0].public_url, caption };
        if (c.alt_text) p.alt_text = c.alt_text;
        container = (await meta("POST", `${ig}/media`, p, token)).id;
      } else {
        const kids: string[] = [];
        for (const im of imgs.slice(0, 10)) kids.push((await meta("POST", `${ig}/media`, { image_url: im.public_url, is_carousel_item: "true" }, token)).id);
        container = (await meta("POST", `${ig}/media`, { media_type: "CAROUSEL", children: kids.join(","), caption }, token)).id;
      }
    }
    // Saved BEFORE publishing so a crash can never create a second container-and-post silently.
    await db.from("social_publish_queue").update({ container_id: container }).eq("id", row.id);
    await log(row.id, "info", "Instagram container created", { container });
  }
  let finished = false;
  for (let i = 0; i < 18 && !finished; i++) {
    const s = await meta("GET", container, { fields: "status_code,status" }, token);
    if (s.status_code === "FINISHED") finished = true;
    else if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Fatal(`Instagram could not process the media (${s.status_code}): ${s.status ?? ""}`);
    else await sleep(5000);
  }
  if (!finished) throw new Pending("Instagram is still processing the media.");
  const pub = await meta("POST", `${ig}/media_publish`, { creation_id: container }, token);
  return String(pub.id);
}

/* ---------------- Facebook Page ---------------- */
async function publishFacebook(c: any, media: any[], acct: any, token: string) {
  const page = acct.external_id, caption = captionFor(c, "facebook");
  if (c.format === "ig_reel" || c.format === "fb_reel") {
    const v = media.find((m) => m.media_type === "video");
    if (!v) throw new Fatal("No rendered video for this Reel yet.");
    const start = await meta("POST", `${page}/video_reels`, { upload_phase: "start" }, token);
    const up = await fetch(start.upload_url, { method: "POST", headers: { Authorization: `OAuth ${token}`, file_url: v.public_url } });
    const uj = await up.json().catch(() => ({}));
    if (!up.ok || uj.success === false) throw new MetaError(uj.error ?? { message: "Reel upload failed" }, up.status);
    await meta("POST", `${page}/video_reels`, { upload_phase: "finish", video_id: start.video_id, video_state: "PUBLISHED", description: caption }, token);
    return String(start.video_id);
  }
  const imgs = media.filter((m) => m.media_type === "image");
  if (!imgs.length) throw new Fatal("No rendered image for this post yet.");
  if (imgs.length === 1) {
    const r = await meta("POST", `${page}/photos`, { url: imgs[0].public_url, caption, published: "true" }, token);
    return String(r.post_id ?? r.id);
  }
  const ids: string[] = [];
  for (const im of imgs.slice(0, 10)) ids.push((await meta("POST", `${page}/photos`, { url: im.public_url, published: "false" }, token)).id);
  const p: Record<string, string> = { message: caption };
  ids.forEach((id, i) => { p[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  return String((await meta("POST", `${page}/feed`, p, token)).id);
}

/* ---------------- Queue processing ---------------- */
async function finalize(contentId: string) {
  const { data: rows } = await db.from("social_publish_queue").select("status").eq("content_id", contentId);
  const st = (rows ?? []).map((r: any) => r.status);
  if (st.some((s: string) => s === "queued" || s === "processing")) return;
  if (st.includes("failed")) await db.from("social_content").update({ status: "failed" }).eq("id", contentId);
  else if (st.includes("published")) await db.from("social_content").update({ status: "published" }).eq("id", contentId);
}

async function processRow(q: any, settings: any) {
  // Atomic claim: only one worker can move queued -> processing.
  const { data: claimed } = await db.from("social_publish_queue").update({ status: "processing", attempts: q.attempts + 1 }).eq("id", q.id).eq("status", "queued").select().maybeSingle();
  if (!claimed) return { id: q.id, result: "already taken" };
  const attempt = claimed.attempts;
  try {
    if (settings.platforms?.[q.platform] === false) { await db.from("social_publish_queue").update({ status: "cancelled", last_error: "Platform disabled" }).eq("id", q.id); return { id: q.id, result: "platform disabled" }; }
    const { data: c } = await db.from("social_content").select("*").eq("id", q.content_id).maybeSingle();
    if (!c) throw new Fatal("Content not found.");
    if (c.status !== "scheduled") throw new Fatal(`Content is '${c.status}', not approved and scheduled. Nothing was posted.`);
    const { data: media } = await db.from("social_content_media").select("*").eq("content_id", c.id).eq("rendered", true).order("position");
    const { data: acct } = await db.from("social_accounts").select("*").eq("platform", q.platform).maybeSingle();
    if (!acct || acct.connection_status !== "connected" || !acct.enabled) throw new Fatal(`${q.platform} is not connected or is switched off.`);
    const token = await tokenFor(acct.id);
    const postId = q.platform === "instagram" ? await publishInstagram(c, media ?? [], acct, token, claimed) : await publishFacebook(c, media ?? [], acct, token);
    await db.from("social_publish_queue").update({ status: "published", platform_post_id: postId, published_at: new Date().toISOString(), last_error: null }).eq("id", q.id);
    await log(q.id, "info", `Published to ${q.platform}`, { post_id: postId, attempt });
    await finalize(q.content_id);
    return { id: q.id, platform: q.platform, result: "published", post_id: postId };
  } catch (e) {
    const msg = String((e as Error).message ?? e).slice(0, 500);
    if (e instanceof Pending) {
      await db.from("social_publish_queue").update({ status: "queued", attempts: Math.max(0, attempt - 1), next_attempt_at: new Date(Date.now() + 2 * 60000).toISOString(), last_error: msg }).eq("id", q.id);
      await log(q.id, "info", "Waiting for Instagram to finish processing", { msg });
      return { id: q.id, result: "pending" };
    }
    if (isAuth(e)) await db.from("social_accounts").update({ connection_status: "token_expired", last_error: msg }).eq("platform", q.platform);
    const retry = !isAuth(e) && isTransient(e) && attempt < MAX_ATTEMPTS;
    await db.from("social_publish_queue").update(retry
      ? { status: "queued", next_attempt_at: new Date(Date.now() + BACKOFF_MIN[attempt - 1] * 60000).toISOString(), last_error: msg }
      : { status: "failed", last_error: msg }).eq("id", q.id);
    await log(q.id, retry ? "warn" : "error", retry ? `Temporary error, will retry (attempt ${attempt} of ${MAX_ATTEMPTS})` : "Publishing failed", { msg, code: (e as MetaError).code });
    if (!retry) await finalize(q.content_id);
    return { id: q.id, result: retry ? "will retry" : "failed", error: msg };
  }
}

async function run(only?: string) {
  const { data: settings } = await db.from("social_automation_settings").select("*").eq("id", 1).maybeSingle();
  if (!settings?.automation_enabled) return { skipped: "Automation is switched off." };
  if (settings.publishing_paused) return { skipped: "Publishing is paused." };
  // Watchdog: rows stuck in 'processing'. If a container already exists we cannot know whether it went live, so never auto-retry.
  const stale = new Date(Date.now() - 20 * 60000).toISOString();
  const { data: stuck } = await db.from("social_publish_queue").select("id,container_id,content_id").eq("status", "processing").lt("updated_at", stale);
  for (const s of stuck ?? []) {
    if (s.container_id) { await db.from("social_publish_queue").update({ status: "failed", last_error: "Interrupted while publishing. Check the account before retrying so the post is not duplicated." }).eq("id", s.id); await finalize(s.content_id); }
    else await db.from("social_publish_queue").update({ status: "queued" }).eq("id", s.id);
  }
  const nowIso = new Date().toISOString();
  let qb = db.from("social_publish_queue").select("*").eq("status", "queued").lte("scheduled_at", nowIso).or(`next_attempt_at.is.null,next_attempt_at.lte.${nowIso}`).order("scheduled_at").limit(4);
  if (only) qb = qb.eq("id", only);
  const { data: due } = await qb;
  const results = [];
  for (const q of due ?? []) results.push(await processRow(q, settings));
  return { processed: results.length, results };
}

// Safe connection test: nothing becomes visible on the public profile.
// Facebook: uploads an UNPUBLISHED photo, then deletes it. Instagram: builds a media container but does NOT publish it.
async function test() {
  const { data: m } = await db.from("social_content_media").select("public_url").eq("media_type", "image").eq("rendered", true).limit(1).maybeSingle();
  if (!m) return { error: "No rendered image available to test with." };
  const res: Record<string, unknown> = { image_fetchable_by_meta: null };
  const { data: accts } = await db.from("social_accounts").select("*");
  for (const a of accts ?? []) {
    try {
      const token = await tokenFor(a.id);
      if (a.platform === "facebook") {
        const r = await meta("POST", `${a.external_id}/photos`, { url: m.public_url, published: "false", caption: "connection test (not published)" }, token);
        await meta("DELETE", String(r.id), {}, token);
        res.facebook = { ok: true, note: "Unpublished test photo created and deleted. Nothing was visible to the public." };
      } else {
        const c = await meta("POST", `${a.external_id}/media`, { image_url: m.public_url, caption: "connection test (not published)" }, token);
        let status = "";
        for (let i = 0; i < 6; i++) { status = (await meta("GET", c.id, { fields: "status_code" }, token)).status_code; if (status === "FINISHED") break; await sleep(3000); }
        let quota: unknown = null;
        try { quota = (await meta("GET", `${a.external_id}/content_publishing_limit`, { fields: "quota_usage,config" }, token)).data?.[0]; } catch { /* optional */ }
        res.instagram = { ok: status === "FINISHED", container_status: status, publishing_limit: quota, note: "Container created, NOT published. It expires on its own." };
      }
      res.image_fetchable_by_meta = true;
    } catch (e) { res[a.platform] = { ok: false, error: String((e as Error).message ?? e) }; }
  }
  return res;
}

Deno.serve(async (req) => {
  if (!(await allowed(req))) return out({ error: "not allowed" }, 401);
  let body: any = {}; try { body = await req.json(); } catch { /* no body */ }
  try {
    if (body.action === "run") return out(await run(body.queue_id));
    if (body.action === "test") return out(await test());
    return out({ error: "unknown action" }, 400);
  } catch (e) { return out({ error: String((e as Error).message ?? e) }, 500); }
});

