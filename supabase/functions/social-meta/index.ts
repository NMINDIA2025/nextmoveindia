// social-meta: checks and connects the Meta (Instagram + Facebook Page) account. Server-side only.
// Auth (verify_jwt is off on purpose): either the shared database secret (x-cron-secret) or a signed-in admin's JWT.
// Never returns tokens or secrets (only public ids and true/false shape checks).
import { createClient } from "jsr:@supabase/supabase-js@2";

const GRAPH = `https://graph.facebook.com/${Deno.env.get("META_GRAPH_VERSION") ?? "v23.0"}`;
const REQUIRED = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"];
const OPTIONAL = ["instagram_manage_insights", "read_insights"];
const ENV_NAMES = ["META_APP_ID", "META_APP_SECRET", "META_PAGE_ID", "META_IG_USER_ID", "META_USER_TOKEN"];
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { "Content-Type": "application/json" } });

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
async function g(path: string, params: Record<string, string>) {
  const url = new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}
const fail = (j: any) => j?.error ? `${j.error.type ?? "Error"} ${j.error.code ?? ""}: ${j.error.message}` : "Unknown error";
const env = (n: string) => Deno.env.get(n) ?? "";

// Shape checks only (true/false and lengths), never the values themselves.
function hints() {
  const id = env("META_APP_ID"), sec = env("META_APP_SECRET"), tok = env("META_USER_TOKEN"), pg = env("META_PAGE_ID"), ig = env("META_IG_USER_ID");
  const sp = (v: string) => v !== v.trim() || /\s/.test(v);
  return {
    app_id: { digits_only: /^\d+$/.test(id), length: id.length, has_whitespace: sp(id) },
    app_secret: { hex_32_chars: /^[a-f0-9]{32}$/i.test(sec), length: sec.length, has_whitespace: sp(sec) },
    user_token: { starts_with_EAA: tok.startsWith("EAA"), length: tok.length, has_whitespace: sp(tok) },
    page_id: { digits_only: /^\d+$/.test(pg), length: pg.length, has_whitespace: sp(pg) },
    instagram_id: { digits_only: /^\d+$/.test(ig), length: ig.length, has_whitespace: sp(ig) },
  };
}

const PAGE_FIELDS = "id,name,access_token,instagram_business_account{id,username}";

async function inspect(userToken: string) {
  const problems: string[] = [];
  const cc = await g("oauth/access_token", { client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), grant_type: "client_credentials" });
  const appCredsOk = cc.ok && !!cc.j?.access_token;
  if (!appCredsOk) problems.push("Meta does not accept META_APP_ID + META_APP_SECRET together: " + fail(cc.j));
  const dbg = await g("debug_token", { input_token: userToken, access_token: appCredsOk ? `${env("META_APP_ID")}|${env("META_APP_SECRET")}` : userToken });
  const d = dbg.j?.data;
  const token: Record<string, unknown> = { app_credentials_ok: appCredsOk };
  let pageTargets: string[] = [], igTargets: string[] = [];
  if (!dbg.ok || !d) problems.push("Could not inspect the token: " + fail(dbg.j));
  else {
    const scopes: string[] = d.scopes ?? [];
    const gs: any[] = d.granular_scopes ?? [];
    pageTargets = gs.find((x) => x.scope === "pages_show_list")?.target_ids ?? [];
    igTargets = gs.find((x) => x.scope === "instagram_basic")?.target_ids ?? [];
    token.valid = d.is_valid; token.type = d.type;
    token.token_app_id = String(d.app_id); token.env_app_id = env("META_APP_ID");
    token.token_app_id_matches_env = String(d.app_id) === env("META_APP_ID");
    token.expires_at = d.expires_at ? new Date(d.expires_at * 1000).toISOString() : "never";
    token.missing_required = REQUIRED.filter((s) => !scopes.includes(s));
    token.missing_optional = OPTIONAL.filter((s) => !scopes.includes(s));
    token.page_ids_granted = pageTargets; token.instagram_ids_granted = igTargets;
    token.env_page_id_is_granted = pageTargets.includes(env("META_PAGE_ID"));
    token.env_instagram_id_is_granted = igTargets.includes(env("META_IG_USER_ID"));
    if (!d.is_valid) problems.push("The token is not valid (expired or revoked).");
    if ((token.missing_required as string[]).length) problems.push("Missing permissions: " + (token.missing_required as string[]).join(", "));
    if (!token.token_app_id_matches_env) problems.push("This token was created by a different Meta app (" + d.app_id + ") than META_APP_ID.");
  }
  // Find the Page: first through /me/accounts, then directly by the ids the token was granted.
  const acc = await g("me/accounts", { fields: PAGE_FIELDS, limit: "100", access_token: userToken });
  let pages: any[] = acc.ok ? (acc.j.data ?? []) : [];
  if (!acc.ok) problems.push("Could not list your Pages: " + fail(acc.j));
  let page: any = pages.find((p) => p.id === env("META_PAGE_ID")) ?? null;
  const pageInfo: Record<string, unknown> = { listed_by_me_accounts: pages.map((p) => ({ id: p.id, name: p.name })) };
  if (!page) {
    for (const id of pageTargets) {
      const r = await g(id, { fields: PAGE_FIELDS, access_token: userToken });
      if (r.ok && r.j.id) { pages.push(r.j); if (r.j.id === env("META_PAGE_ID")) page = r.j; }
      else pageInfo.direct_lookup_error = fail(r.j);
    }
    pageInfo.granted_pages = pages.map((p) => ({ id: p.id, name: p.name, has_page_token: !!p.access_token, instagram_linked: !!p.instagram_business_account }));
  }
  pageInfo.page_found = !!page;
  if (!page) problems.push("META_PAGE_ID is not one of the Pages this token can manage.");
  else {
    pageInfo.page_name = page.name;
    const ig = page.instagram_business_account;
    pageInfo.instagram_linked = !!ig;
    pageInfo.instagram_username = ig?.username ?? null;
    pageInfo.instagram_id_matches_env = ig?.id === env("META_IG_USER_ID");
    if (!page.access_token) problems.push("Meta did not return a Page access token for this Page.");
    if (!ig) problems.push("This Page has no Instagram professional account linked.");
    else if (ig.id !== env("META_IG_USER_ID")) problems.push("META_IG_USER_ID does not match the Instagram account linked to this Page.");
  }
  return { problems, token, pageInfo, page };
}

async function check() {
  const present: Record<string, boolean> = {};
  for (const n of ENV_NAMES) present[n] = !!env(n);
  const missing = ENV_NAMES.filter((n) => !present[n]);
  const report: any = { graph_version: GRAPH.split("/").pop(), secrets_present: present, secret_shapes: hints() };
  if (missing.length) { report.problems = ["Missing secrets: " + missing.join(", ")]; report.ok = false; return report; }
  const r = await inspect(env("META_USER_TOKEN"));
  report.token = r.token; report.page = r.pageInfo; report.problems = r.problems;
  if (r.page?.instagram_business_account?.id && r.page.access_token) {
    const ig = await g(r.page.instagram_business_account.id, { fields: "username,followers_count,media_count", access_token: r.page.access_token });
    report.instagram = ig.ok ? { username: ig.j.username, followers: ig.j.followers_count, media_count: ig.j.media_count } : { error: fail(ig.j) };
    if (!ig.ok) report.problems.push("Instagram account could not be read: " + fail(ig.j));
  }
  report.ok = report.problems.length === 0;
  return report;
}

async function connect() {
  const c = await check();
  if (!c.ok) return { ...c, connected: false };
  // Swap the user token for a long-lived one; Page tokens derived from it do not expire.
  const ex = await g("oauth/access_token", { grant_type: "fb_exchange_token", client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), fb_exchange_token: env("META_USER_TOKEN") });
  const longTok = ex.ok ? ex.j.access_token : env("META_USER_TOKEN");
  const r = await inspect(longTok);
  if (r.problems.length || !r.page) return { ...c, connected: false, problems: r.problems };
  const pageTok: string = r.page.access_token;
  const pd = await g("debug_token", { input_token: pageTok, access_token: `${env("META_APP_ID")}|${env("META_APP_SECRET")}` });
  const exp = pd.j?.data?.expires_at ? new Date(pd.j.data.expires_at * 1000).toISOString() : null;
  const { data: rows } = await db.from("social_accounts").select("id,platform");
  const now = new Date().toISOString();
  for (const row of rows ?? []) {
    const isIg = row.platform === "instagram";
    await db.rpc("social_store_token", { p_account: row.id, p_token: pageTok });
    await db.from("social_accounts").update({
      external_id: isIg ? env("META_IG_USER_ID") : env("META_PAGE_ID"),
      display_name: isIg ? "@" + r.pageInfo.instagram_username : String(r.pageInfo.page_name),
      connection_status: "connected", enabled: true, token_expires_at: exp, last_checked_at: now, last_error: null,
    }).eq("id", row.id);
  }
  return { connected: true, long_lived_exchange_ok: ex.ok, page_token_expires: exp ?? "never", page: r.pageInfo.page_name, instagram: r.pageInfo.instagram_username };
}

Deno.serve(async (req) => {
  if (!(await allowed(req))) return out({ error: "not allowed" }, 401);
  let body: any = {}; try { body = await req.json(); } catch { /* no body */ }
  try {
    if (body.action === "check") return out(await check());
    if (body.action === "connect") return out(await connect());
    return out({ error: "unknown action" }, 400);
  } catch (e) { return out({ error: String((e as Error).message ?? e) }, 500); }
});

