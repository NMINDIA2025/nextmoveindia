// social-analytics: pulls follower counts and post statistics from Instagram and Facebook through the official Meta Graph API
// and stores them for the dashboard. Read-only: it never posts, likes, follows or comments.
// Auth (verify_jwt is off on purpose): shared database secret (x-cron-secret) or a signed-in admin's JWT. Never returns tokens.
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = `https://graph.facebook.com/${Deno.env.get("META_GRAPH_VERSION") ?? "v23.0"}`;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { "Content-Type": "application/json" } });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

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
async function get(path: string, params: Record<string, string>, token: string) {
  const url = new URL(`${GRAPH}/${path}`);
  url.search = new URLSearchParams({ ...params, access_token: token }).toString();
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message ?? `HTTP ${r.status}`);
  return j;
}
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? Math.round(v) : null);

// Instagram media insights: ask for everything; if Meta rejects the set for this media type, fall back to one metric at a time.
async function igInsights(mediaId: string, token: string) {
  const metrics = ["reach", "views", "likes", "comments", "shares", "saved"];
  const res: Record<string, number> = {};
  const read = (j: any) => { for (const m of j.data ?? []) { const v = m.values?.[0]?.value ?? m.total_value?.value; if (typeof v === "number") res[m.name] = v; } };
  try { read(await get(`${mediaId}/insights`, { metric: metrics.join(",") }, token)); }
  catch {
    for (const m of metrics) { try { read(await get(`${mediaId}/insights`, { metric: m }, token)); } catch { /* metric not offered for this media type */ } }
  }
  return res;
}

Deno.serve(async (req) => {
  if (!(await allowed(req))) return out({ ok: false, error: "Not allowed" }, 401);
  const notes: string[] = [], day = today();
  const { data: accts } = await db.from("social_accounts").select("id,platform,external_id,enabled,connection_status").eq("enabled", true);
  const byPlat: Record<string, any> = {}; for (const a of accts ?? []) byPlat[a.platform] = a;
  const tok: Record<string, string> = {};
  for (const p of Object.keys(byPlat)) {
    const { data } = await db.rpc("social_get_token", { p_account: byPlat[p].id });
    if (data) tok[p] = data as string; else notes.push(`${p}: no token stored`);
  }
  // 1) account-level follower snapshot
  const followers: Record<string, number | null> = {};
  if (tok.instagram) {
    try {
      const j = await get(byPlat.instagram.external_id, { fields: "followers_count,media_count" }, tok.instagram);
      followers.instagram = num(j.followers_count);
      await db.from("social_account_daily").upsert({ platform: "instagram", captured_on: day, followers: num(j.followers_count), media_count: num(j.media_count) }, { onConflict: "platform,captured_on" });
    } catch (e) { notes.push("instagram account: " + (e as Error).message); }
  }
  if (tok.facebook) {
    try {
      const j = await get(byPlat.facebook.external_id, { fields: "followers_count,fan_count" }, tok.facebook);
      followers.facebook = num(j.followers_count ?? j.fan_count);
      await db.from("social_account_daily").upsert({ platform: "facebook", captured_on: day, followers: followers.facebook }, { onConflict: "platform,captured_on" });
    } catch (e) { notes.push("facebook account: " + (e as Error).message); }
  }
  // 2) post-level statistics for everything published in the last 45 days
  const since = new Date(Date.now() - 45 * 864e5).toISOString();
  const { data: rows } = await db.from("social_publish_queue").select("id,platform,platform_post_id").eq("status", "published").not("platform_post_id", "is", null).gte("published_at", since);
  let saved = 0;
  for (const r of rows ?? []) {
    const t = tok[r.platform]; if (!t) continue;
    try {
      let rec: Record<string, number | null> = {};
      if (r.platform === "instagram") {
        const ins = await igInsights(r.platform_post_id, t);
        const base = await get(r.platform_post_id, { fields: "like_count,comments_count" }, t).catch(() => ({} as any));
        rec = { reach: ins.reach ?? null, views: ins.views ?? null, likes: ins.likes ?? num(base.like_count), comments: ins.comments ?? num(base.comments_count), shares: ins.shares ?? null, saves: ins.saved ?? null };
      } else {
        try { // normal Page post
          const j = await get(r.platform_post_id, { fields: "reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares" }, t);
          rec = { likes: num(j.reactions?.summary?.total_count), comments: num(j.comments?.summary?.total_count), shares: num(j.shares?.count) };
        } catch { // Facebook Reel / video
          const j = await get(r.platform_post_id, { fields: "likes.summary(total_count).limit(0),comments.summary(total_count).limit(0)" }, t);
          rec = { likes: num(j.likes?.summary?.total_count), comments: num(j.comments?.summary?.total_count) };
        }
      }
      const { error } = await db.from("social_analytics").upsert({ queue_id: r.id, platform: r.platform, captured_on: day, ...rec, followers: followers[r.platform] ?? null }, { onConflict: "queue_id,captured_on" });
      if (error) notes.push(`${r.platform} ${r.platform_post_id}: ${error.message}`); else saved++;
    } catch (e) { notes.push(`${r.platform} ${r.platform_post_id}: ${(e as Error).message}`); }
  }
  await db.from("social_publish_logs").insert({ queue_id: null, level: notes.length ? "warn" : "info", message: `Analytics synced (${saved} posts)`, details: { followers, notes } });
  return out({ ok: true, followers, posts_saved: saved, notes });
});
