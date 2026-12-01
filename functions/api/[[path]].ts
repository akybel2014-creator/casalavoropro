import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";
import {
  bindRuntimeEnv,
  getAdminImportKey,
  getNeonConnectionString,
  serverEnv,
} from "../../server/env.ts";
import {
  ALLOWED_IMPORT_TABLES,
  CATEGORIE_ANNUNCI_CORE,
  CATEGORY_SYNONYMS_SERVER,
  NEON_SCHEMA_STATEMENTS,
  PUBLIC_AZIENDA_SQL,
  STATI_USATO_CORE,
  TIPI_CONTRATTO_CORE,
  UNITA_ANNUNCI_CORE,
  buildImportStatement,
  hashPasswordCore,
  haversineKmCore,
  isAllowedImportTable,
  isImportedOrUnclaimedRow,
  isNeonConfiguredCore,
  mapAziendaRow,
  mapMercatinoRow,
  mapProfiloRow,
  newUuidOrHex,
  normalizeImportRow,
  normalizeNeonConnectionString,
  nowIsoCore,
  parseImportPayload,
  sanitizePgError,
  verifyPasswordCore,
} from "../../server/neon-core.ts";

interface CloudflarePagesContext {
  request: Request;
  env: Record<string, unknown>;
}

const FOUNDER_LIMIT = 50;
let schemaInitializedForConn: string | null = null;

function getSqlClient() {
  const rawConn = getNeonConnectionString();
  if (!/^postgres(?:ql)?:\/\//i.test(rawConn)) return null;
  const conn = normalizeNeonConnectionString(rawConn, true);
  return { sql: neon(conn, { fullResults: true }), conn };
}

async function ensureNeonSchemaEdge(forceVerify = false) {
  const client = getSqlClient();
  if (!client) {
    throw new Error("Database Neon non configurato (variabile NEON_DATABASE_URL / DATABASE_URL mancante).");
  }
  const { sql, conn } = client;
  if (!forceVerify && schemaInitializedForConn === conn) return sql;

  if (!forceVerify) {
    const check = await sql.query(
      `SELECT
         to_regclass('public.profili') IS NOT NULL AS p,
         to_regclass('public.aziende') IS NOT NULL AS a,
         to_regclass('public.mercatino') IS NOT NULL AS m,
         to_regclass('public.statistiche_sito') IS NOT NULL AS s,
         to_regclass('public.recensioni') IS NOT NULL AS r,
         to_regclass('public.offerte_lavoro') IS NOT NULL AS o,
         to_regclass('public.preferiti') IS NOT NULL AS pa,
         to_regclass('public.preferiti_annunci') IS NOT NULL AS pm,
         to_regclass('public.password_reset_tokens') IS NOT NULL AS pr`,
      []
    );
    const row = check.rows[0];
    if (row && row.p && row.a && row.m && row.s && row.r && row.o && row.pa && row.pm && row.pr) {
      schemaInitializedForConn = conn;
      return sql;
    }
  }

  await sql.transaction((txn) => NEON_SCHEMA_STATEMENTS.map((stmt) => txn.query(stmt, [])));
  schemaInitializedForConn = conn;
  return sql;
}

async function edgeQuery(text: string, params: any[] = []) {
  const sql = await ensureNeonSchemaEdge();
  return sql.query(text, params);
}

// ---------- HTTP / COOKIES / JWT HELPERS ----------

function jsonRes(data: unknown, status = 200, extraHeaders?: Headers): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.get("cookie") || "";
  const out: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.url.startsWith("https://");
}

function buildCookieHeader(
  name: string,
  value: string,
  maxAgeSeconds: number,
  secure: boolean,
  req?: Request
): string {
  const fetchSite = req?.headers.get("sec-fetch-site")?.toLowerCase() || "";
  const sameSite = secure && fetchSite === "cross-site" ? "None" : "Lax";
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAgeSeconds}`,
    `SameSite=${sameSite}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function b64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function b64UrlDecode(input: string): Buffer {
  const padLen = (4 - (input.length % 4)) % 4;
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  return Buffer.from(b64, "base64");
}

function signJwt(payload: Record<string, unknown>, expiresInSeconds: number): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }));
  const signingInput = `${header}.${body}`;
  const sig = crypto.createHmac("sha256", serverEnv.jwtSecret).update(signingInput).digest();
  return `${signingInput}.${b64UrlEncode(sig)}`;
}

function verifyJwt(token: string): Record<string, any> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const signingInput = `${header}.${body}`;
    const expected = crypto.createHmac("sha256", serverEnv.jwtSecret).update(signingInput).digest();
    const actual = b64UrlDecode(sig);
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return null;
    }
    const parsed = JSON.parse(b64UrlDecode(body).toString("utf8"));
    if (typeof parsed.exp === "number" && Math.floor(Date.now() / 1000) >= parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function appendAuthCookies(headers: Headers, req: Request, userId: string, email: string) {
  const access_token = signJwt({ sub: userId, email, type: "access" }, 2 * 60 * 60);
  const refresh_token = signJwt({ sub: userId, email, type: "refresh" }, 14 * 24 * 60 * 60);
  const secure = isHttpsRequest(req);
  headers.append("Set-Cookie", buildCookieHeader("access_token", access_token, 2 * 60 * 60, secure, req));
  headers.append("Set-Cookie", buildCookieHeader("refresh_token", refresh_token, 14 * 24 * 60 * 60, secure, req));
  return { access_token, refresh_token };
}

function extractAuthToken(req: Request, url: URL): string {
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) return authHeader.slice(7).trim();
  const cookies = parseCookies(req);
  if (cookies.access_token) return cookies.access_token;
  const qToken = url.searchParams.get("token");
  if (qToken) return qToken.trim();
  return "";
}

async function getAuthedUser(req: Request, url: URL) {
  if (!isNeonConfiguredCore()) return null;
  const token = extractAuthToken(req, url);
  if (!token) return null;
  const payload = verifyJwt(token);
  if (!payload || (payload.type && payload.type !== "access") || !payload.sub) return null;
  const { rows } = await edgeQuery(
    `SELECT id, email, name, role, telefono, avatar_url, suspended, created_at FROM profili WHERE id = $1 LIMIT 1`,
    [String(payload.sub)]
  );
  if (!rows[0] || rows[0].suspended) return null;
  return mapProfiloRow(rows[0]);
}

function isAdminAuthorizedEdge(req: Request, user: ReturnType<typeof mapProfiloRow>): boolean {
  if (user && user.role === "admin") return true;
  const cookies = parseCookies(req);
  const headerToken = (req.headers.get("x-admin-session") || "").trim();
  for (const candidate of [cookies.admin_session, headerToken]) {
    if (!candidate) continue;
    const payload = verifyJwt(candidate);
    if (payload && payload.type === "admin_import" && payload.role === "admin") {
      return true;
    }
  }
  return false;
}

function buildProPayload(userRole: string, az: any) {
  if (userRole !== "azienda" || !az) {
    return {
      plan: null,
      pro_active: false,
      subscription_status: null,
      trial: false,
      trial_days_left: 0,
      trial_ends_at: null,
    };
  }
  const activeStates = ["active", "trialing", "active_trial"];
  const isPro = az.plan === "pro" && activeStates.includes(az.subscription_status || "");
  return {
    plan: az.plan || "free",
    pro_active: isPro,
    subscription_status: az.subscription_status || "none",
    trial: false,
    trial_days_left: 0,
    trial_ends_at: az.trial_ends_at || null,
  };
}

async function readJsonBody(req: Request): Promise<Record<string, any>> {
  try {
    const text = await req.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function checkSameOriginMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return true;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host).toLowerCase();
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

// ---------- MAIN CLOUDFLARE PAGES FUNCTION HANDLER ----------

export async function onRequest(context: CloudflarePagesContext): Promise<Response> {
  bindRuntimeEnv(context.env);

  const req = context.request;
  const url = new URL(req.url);
  const method = req.method.toUpperCase();
  const path = url.pathname.replace(/^\/api(?=\/|$)/, "") || "/";

  if (!checkSameOriginMutation(req)) {
    return jsonRes({ detail: "Origine della richiesta non consentita." }, 403);
  }

  try {
    // 1. Health & Config
    if (method === "GET" && path === "/") {
      return jsonRes({
        message: "CasaLavoroPRO API",
        database: isNeonConfiguredCore() ? "neon" : "not_configured",
        runtime: "cloudflare-pages",
      });
    }

    // 2. Admin Neon Import & Diagnostics
    if (method === "POST" && path === "/admin/auth") {
      const expected = getAdminImportKey();
      if (!expected) {
        return jsonRes(
          {
            detail:
              "Chiave amministratore non configurata sul server (imposta ADMIN_IMPORT_KEY nelle variabili d'ambiente).",
          },
          503
        );
      }
      const body = await readJsonBody(req);
      const provided = String(body.key || "").trim();
      const a = Buffer.from(provided);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return jsonRes({ detail: "Chiave amministratore non valida." }, 401);
      }

      const adminToken = signJwt({ role: "admin", type: "admin_import" }, 4 * 60 * 60);
      const headers = new Headers();
      headers.append("Set-Cookie", buildCookieHeader("admin_session", adminToken, 4 * 60 * 60, isHttpsRequest(req), req));
      return jsonRes({ ok: true, admin_token: adminToken }, 200, headers);
    }

    if (method === "POST" && path === "/admin/logout") {
      const headers = new Headers();
      headers.append("Set-Cookie", buildCookieHeader("admin_session", "", 0, isHttpsRequest(req), req));
      return jsonRes({ ok: true }, 200, headers);
    }

    if (method === "GET" && path === "/admin/status") {
      const user = await getAuthedUser(req, url).catch(() => null);
      const authorized = isAdminAuthorizedEdge(req, user);
      const forbidden = Boolean(user && !authorized);
      const neonConfigured = isNeonConfiguredCore();
      const adminKeyConfigured = Boolean(getAdminImportKey());
      const counts: Record<string, number> = {};
      let neonConnected = false;
      let neonError = "";

      if (neonConfigured && authorized) {
        try {
          const sql = await ensureNeonSchemaEdge();
          neonConnected = true;
          const countResults = await sql.transaction((txn) =>
            ALLOWED_IMPORT_TABLES.map((tbl) => txn.query(`SELECT COUNT(*)::int AS c FROM ${tbl}`, []))
          );
          ALLOWED_IMPORT_TABLES.forEach((tbl, idx) => {
            counts[tbl] = Number(countResults[idx]?.rows[0]?.c ?? 0);
          });
        } catch (err: any) {
          neonError = sanitizePgError(err, "Errore di connessione a Neon PostgreSQL.");
        }
      }

      return jsonRes({
        authorized,
        forbidden,
        user_role: user?.role || null,
        neon_configured: neonConfigured,
        neon_connected: neonConnected,
        neon_error: neonError,
        admin_key_configured: adminKeyConfigured,
        tables: [...ALLOWED_IMPORT_TABLES],
        counts,
      });
    }

    if (path.startsWith("/admin/")) {
      const user = await getAuthedUser(req, url).catch(() => null);
      if (!isAdminAuthorizedEdge(req, user)) {
        if (user) {
          return jsonRes({ detail: "Accesso negato: area riservata esclusivamente all'amministratore." }, 403);
        }
        return jsonRes({ detail: "Accesso amministratore richiesto." }, 401);
      }

      if (method === "GET" && path === "/admin/aziende") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ items: [], total: 0, imported_total: 0 });
        }
        const q = String(url.searchParams.get("q") || "").trim();
        const categoria = String(url.searchParams.get("categoria") || "").trim();
        const zona = String(url.searchParams.get("zona") || "").trim();
        const scope = String(url.searchParams.get("scope") || "imported").trim().toLowerCase() === "all" ? "all" : "imported";
        const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 50)));
        const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));

        const conditions: string[] = [];
        const params: any[] = [];
        let pIdx = 1;

        if (scope === "imported") {
          conditions.push(`NOT ${PUBLIC_AZIENDA_SQL}`);
        }
        if (categoria) {
          const cats = CATEGORY_SYNONYMS_SERVER[categoria] || [categoria];
          conditions.push(`categorie && $${pIdx++}::text[]`);
          params.push(cats);
        }
        if (zona) {
          conditions.push(
            `(EXISTS (SELECT 1 FROM unnest(zone) AS z WHERE z ILIKE $${pIdx}) OR indirizzo ILIKE $${pIdx})`
          );
          params.push(`%${zona}%`);
          pIdx++;
        }
        if (q) {
          conditions.push(
            `(id ILIKE $${pIdx} OR nome ILIKE $${pIdx} OR email ILIKE $${pIdx} OR piva ILIKE $${pIdx} OR indirizzo ILIKE $${pIdx})`
          );
          params.push(`%${q}%`);
          pIdx++;
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
        const [listRes, totalRes, importedCountRes] = await Promise.all([
          edgeQuery(
            `SELECT * FROM aziende ${whereSql} ORDER BY created_at DESC, nome ASC LIMIT $${pIdx++} OFFSET $${pIdx++}`,
            [...params, limit, offset]
          ),
          edgeQuery(`SELECT COUNT(*)::int AS total FROM aziende ${whereSql}`, params),
          edgeQuery(`SELECT COUNT(*)::int AS total FROM aziende WHERE NOT ${PUBLIC_AZIENDA_SQL}`),
        ]);

        return jsonRes({
          items: listRes.rows.map((r: any) => mapAziendaRow(r, false)),
          total: Number(totalRes.rows[0]?.total ?? 0),
          imported_total: Number(importedCountRes.rows[0]?.total ?? 0),
        });
      }

      const adminAzMatch = path.match(/^\/admin\/aziende\/([^/]+)$/);
      if (adminAzMatch && method === "PUT") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const aziendaId = decodeURIComponent(adminAzMatch[1]).trim();
        const b = await readJsonBody(req);
        const parseArrayField = (val: unknown, fallback: string[]) => {
          if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
          if (typeof val === "string") return val.split(/[,|]/).map((x) => x.trim()).filter(Boolean);
          return fallback;
        };

        const existing = await edgeQuery(`SELECT * FROM aziende WHERE id = $1 LIMIT 1`, [aziendaId]);
        if (!existing.rows[0]) {
          return jsonRes({ detail: "Profilo azienda non trovato." }, 404);
        }
        const cur = existing.rows[0];
        const nextNome = b.nome !== undefined ? String(b.nome).trim() : cur.nome;
        if (!nextNome) {
          return jsonRes({ detail: "Il nome dell'azienda è obbligatorio." }, 400);
        }
        const nextVerified =
          b.verified !== undefined
            ? Boolean(b.verified)
            : b.verificata !== undefined
              ? Boolean(b.verificata)
              : Boolean(cur.is_verified ?? cur.verificata ?? cur.verified);
        const nextPlan =
          b.plan !== undefined || b.piano !== undefined
            ? String(b.plan ?? b.piano).trim().toLowerCase() === "pro"
              ? "pro"
              : "free"
            : String(cur.plan || cur.piano || "free");
        const nextPremium = nextPlan === "pro";

        const updated = await edgeQuery(
          `UPDATE aziende SET
             nome = $1,
             categorie = $2::text[],
             zone = $3::text[],
             piva = $4,
             descrizione = $5,
             telefono = $6,
             tipo_telefono = $7,
             email = $8,
             indirizzo = $9,
             sito = $10,
             whatsapp = $11,
             emergenze = $12,
             emergenze_weekend = $13,
             emergenze_notturno = $14,
             emergenze_telefono = $15,
             verified = $16,
             verificata = $16,
             is_verified = $16,
             verification_status = $17,
             plan = $18,
             piano = $18,
             is_premium = $19,
             subscription_status = $20
           WHERE id = $21
           RETURNING *`,
          [
            nextNome,
            parseArrayField(b.categorie, cur.categorie || []),
            parseArrayField(b.zone, cur.zone || []),
            b.piva !== undefined ? String(b.piva).trim() : cur.piva || "",
            b.descrizione !== undefined ? String(b.descrizione) : cur.descrizione || "",
            b.telefono !== undefined ? String(b.telefono).trim() : cur.telefono || "",
            b.tipo_telefono !== undefined ? String(b.tipo_telefono).trim() : cur.tipo_telefono || "",
            b.email !== undefined ? String(b.email).trim().toLowerCase() : cur.email || "",
            b.indirizzo !== undefined ? String(b.indirizzo).trim() : cur.indirizzo || "",
            b.sito !== undefined ? String(b.sito).trim() : cur.sito || "",
            b.whatsapp !== undefined ? String(b.whatsapp).trim() : cur.whatsapp || "",
            b.emergenze !== undefined ? Boolean(b.emergenze) : Boolean(cur.emergenze),
            b.emergenze_weekend !== undefined ? Boolean(b.emergenze_weekend) : Boolean(cur.emergenze_weekend),
            b.emergenze_notturno !== undefined ? Boolean(b.emergenze_notturno) : Boolean(cur.emergenze_notturno),
            b.emergenze_telefono !== undefined ? String(b.emergenze_telefono).trim() : cur.emergenze_telefono || "",
            nextVerified,
            nextVerified ? "verificata" : "none",
            nextPlan,
            nextPremium,
            nextPremium ? "active" : "none",
            aziendaId,
          ]
        );
        return jsonRes({ ok: true, item: mapAziendaRow(updated.rows[0], false) });
      }

      if (adminAzMatch && method === "DELETE") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const aziendaId = decodeURIComponent(adminAzMatch[1]).trim();
        const delRes = await edgeQuery(`DELETE FROM aziende WHERE id = $1 RETURNING id`, [aziendaId]);
        if (!delRes.rows[0]) {
          return jsonRes({ detail: "Profilo azienda non trovato." }, 404);
        }
        return jsonRes({ ok: true, id: aziendaId });
      }

      if (method === "POST" && path === "/admin/init-schema") {
        if (!isNeonConfiguredCore()) {
          return jsonRes(
            { detail: "Variabile NEON_DATABASE_URL (o DATABASE_URL) non impostata sul server." },
            400
          );
        }
        try {
          schemaInitializedForConn = null;
          await ensureNeonSchemaEdge(true);
          return jsonRes({ ok: true, message: "Schema Neon verificato e tabelle pronte." });
        } catch (err: any) {
          return jsonRes({ detail: sanitizePgError(err, "Impossibile inizializzare le tabelle su Neon.") }, 500);
        }
      }

      if (method === "POST" && path === "/admin/preview") {
        const body = await readJsonBody(req);
        const table = String(body.table || "").trim();
        const format = (body.format || "auto") as "auto" | "json" | "csv";
        const rawData = String(body.data || "");

        if (!isAllowedImportTable(table)) {
          return jsonRes({ detail: "Tabella di destinazione non consentita." }, 400);
        }

        try {
          const parsedRows = parseImportPayload(rawData, format);
          if (parsedRows.length === 0) {
            return jsonRes({ detail: "Nessuna riga trovata nei dati incollati." }, 400);
          }
          const previewRows = parsedRows.slice(0, 10).map((r, idx) => {
            try {
              return normalizeImportRow(table, r);
            } catch (e: any) {
              throw new Error(`Riga ${idx + 1}: ${e?.message || "dati non validi"}`);
            }
          });
          return jsonRes({
            total_detected: parsedRows.length,
            preview: previewRows,
          });
        } catch (err: any) {
          return jsonRes({ detail: err?.message || "Impossibile analizzare i dati incollati." }, 400);
        }
      }

      if (method === "POST" && path === "/admin/import") {
        const body = await readJsonBody(req);
        const table = String(body.table || "").trim();
        const format = (body.format || "auto") as "auto" | "json" | "csv";
        const mode = body.mode === "skip" ? "skip" : "upsert";
        const rawData = String(body.data || "");

        if (!isAllowedImportTable(table)) {
          return jsonRes({ detail: "Tabella di destinazione non consentita." }, 400);
        }
        if (!isNeonConfiguredCore()) {
          return jsonRes(
            { detail: "Database Neon non configurato. Imposta NEON_DATABASE_URL o DATABASE_URL sul server." },
            400
          );
        }

        try {
          const parsedRows = parseImportPayload(rawData, format);
          if (parsedRows.length === 0) {
            return jsonRes({ detail: "Nessuna riga valida da importare." }, 400);
          }
          if (parsedRows.length > 500) {
            return jsonRes({ detail: "Massimo 500 righe per singola importazione." }, 400);
          }

          const normalized = parsedRows.map((r, idx) => {
            try {
              return normalizeImportRow(table, r);
            } catch (e: any) {
              throw new Error(`Riga ${idx + 1}: ${e?.message || "dati non validi"}`);
            }
          });

          const sql = await ensureNeonSchemaEdge();
          const statements = normalized.map((row) => buildImportStatement(table, row, mode));
          const txResults = await sql.transaction((txn) =>
            statements.map((stmt) => txn.query(stmt.text, stmt.params))
          );

          let imported = 0;
          let skipped = 0;
          for (const res of txResults) {
            if ((res.rowCount || 0) > 0) imported++;
            else skipped++;
          }

          return jsonRes({
            ok: true,
            table,
            total: normalized.length,
            imported,
            skipped,
          });
        } catch (err: any) {
          const status = err?.code ? 500 : 400;
          return jsonRes(
            {
              detail: err?.code
                ? sanitizePgError(err, "Errore durante l'importazione su Neon.")
                : err?.message || "Errore nei dati da importare.",
            },
            status
          );
        }
      }
    }

    // 3. Stats & Founder Offer
    if (method === "GET" && path === "/stats/hero") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ avatars: [], verified_count: 0, total_count: 0, avg_rating: 4.8, total_recensioni: 0 });
      }
      const [avatarsRes, aggRes] = await Promise.all([
        edgeQuery(
          `SELECT id, nome, logo_url, foto
           FROM aziende
           WHERE ${PUBLIC_AZIENDA_SQL} AND COALESCE(is_verified, verificata, verified, false) = true
           ORDER BY created_at DESC
           LIMIT 5`
        ),
        edgeQuery(
          `SELECT
             COUNT(*)::int AS total_count,
             COUNT(*) FILTER (WHERE COALESCE(is_verified, verificata, verified, false) = true)::int AS verified_count,
             COALESCE(ROUND(AVG(NULLIF(rating, 0))::numeric, 1), 4.8) AS avg_rating,
             COALESCE(SUM(recensioni_count), 0)::int AS total_recensioni
           FROM aziende
           WHERE ${PUBLIC_AZIENDA_SQL}`
        ),
      ]);
      const agg = aggRes.rows[0] || {};
      return jsonRes({
        avatars: avatarsRes.rows.map((r: any) => ({
          id: r.id,
          nome: r.nome,
          logo: r.logo_url || null,
          foto: Array.isArray(r.foto) ? r.foto : [],
        })),
        verified_count: Number(agg.verified_count ?? 0),
        total_count: Number(agg.total_count ?? 0),
        avg_rating: Number(agg.avg_rating ?? 4.8),
        total_recensioni: Number(agg.total_recensioni ?? 0),
      });
    }

    if (path === "/stats/visits" && (method === "GET" || method === "POST")) {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ count: 0 });
      }
      if (method === "GET") {
        const { rows } = await edgeQuery(`SELECT count FROM statistiche_sito WHERE id = 'homepage_visits' LIMIT 1`);
        return jsonRes({ count: Number(rows[0]?.count ?? 0) });
      }
      const { rows } = await edgeQuery(
        `INSERT INTO statistiche_sito (id, count, updated_at)
         VALUES ('homepage_visits', 1, NOW())
         ON CONFLICT (id) DO UPDATE
         SET count = statistiche_sito.count + 1, updated_at = NOW()
         RETURNING count`
      );
      return jsonRes({ count: Number(rows[0]?.count ?? 1) });
    }

    if (method === "GET" && path === "/founder-offer") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ limit: FOUNDER_LIMIT, claimed: 0, remaining: FOUNDER_LIMIT });
      }
      const { rows } = await edgeQuery(`SELECT COUNT(*)::int AS c FROM aziende WHERE founder50 = TRUE`);
      const claimed = Number(rows[0]?.c ?? 0);
      return jsonRes({
        limit: FOUNDER_LIMIT,
        claimed,
        remaining: Math.max(0, FOUNDER_LIMIT - claimed),
      });
    }

    // 4. Auth Endpoints
    if (method === "POST" && path === "/auth/register") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      }
      const body = await readJsonBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const name = String(body.name || "").trim();
      const rawRole = String(body.ruolo ?? body.role ?? body.type ?? "privato").trim().toLowerCase();
      const role = rawRole === "company" || rawRole === "azienda" ? "azienda" : rawRole === "privato" ? "privato" : "";
      const telefono = String(body.telefono || "").trim();
      const azIn = body.azienda && typeof body.azienda === "object" ? body.azienda : {};
      const aziendaNome = String(azIn.nome || body.azienda_nome || name).trim();
      const categorie =
        Array.isArray(azIn.categorie) && azIn.categorie.length > 0
          ? azIn.categorie
          : Array.isArray(body.categorie) && body.categorie.length > 0
            ? body.categorie
            : ["Altri Servizi"];
      const zone = Array.isArray(azIn.zone) ? azIn.zone : Array.isArray(body.zone) ? body.zone : [];
      const piva = String(azIn.piva || body.piva || "").trim();
      const descrizione = String(azIn.descrizione || body.descrizione || "").trim();

      if (!email || !email.includes("@")) return jsonRes({ detail: "Email non valida" }, 400);
      if (password.length < 8) return jsonRes({ detail: "La password deve contenere almeno 8 caratteri" }, 400);
      if (name.length < 2) return jsonRes({ detail: "Inserisci il tuo nome" }, 400);
      if (!role) return jsonRes({ detail: "Ruolo non valido" }, 400);
      if (role === "azienda" && !aziendaNome) return jsonRes({ detail: "Inserisci il nome dell'azienda" }, 400);

      const existing = await edgeQuery(`SELECT id FROM profili WHERE email = $1 LIMIT 1`, [email]);
      if (existing.rows.length > 0) {
        return jsonRes({ detail: "Esiste già un account con questa email" }, 400);
      }

      const userId = newUuidOrHex();
      const passwordHash = hashPasswordCore(password);
      const createdAt = nowIsoCore();
      const userInsert = await edgeQuery(
        `INSERT INTO profili (id, email, password_hash, name, role, telefono, suspended, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE, $7::timestamptz)
         RETURNING id, email, name, role, telefono, avatar_url, suspended, created_at`,
        [userId, email, passwordHash, name, role, telefono, createdAt]
      );
      const mappedUser = mapProfiloRow(userInsert.rows[0])!;

      let mappedAz: any = null;
      if (role === "azienda") {
        const founderCountRes = await edgeQuery(`SELECT COUNT(*)::int AS c FROM aziende WHERE founder50 = TRUE`);
        const isFounder = Number(founderCountRes.rows[0]?.c ?? 0) < FOUNDER_LIMIT;
        const azId = newUuidOrHex();
        const plan = isFounder ? "pro" : "free";
        const subStatus = isFounder ? "active" : "none";
        const azRes = await edgeQuery(
          `INSERT INTO aziende (
             id, owner_id, nome, categorie, zone, piva, descrizione, telefono, email,
             verified, verificata, is_claimed, is_verified, is_premium,
             verification_status, verified_at, plan, piano, subscription_status,
             founder50, trial_used, created_at
           ) VALUES (
             $1, $2, $3, $4::text[], $5::text[], $6, $7, $8, $9,
             TRUE, TRUE, TRUE, TRUE, $10,
             'verificata', $11::timestamptz, $12, $12, $13,
             $14, $14, $11::timestamptz
           ) RETURNING *`,
          [
            azId,
            userId,
            aziendaNome,
            categorie,
            zone,
            piva,
            descrizione,
            telefono,
            email,
            isFounder,
            createdAt,
            plan,
            subStatus,
            isFounder,
          ]
        );
        mappedAz = mapAziendaRow(azRes.rows[0], false);
      }

      const headers = new Headers();
      const tokens = appendAuthCookies(headers, req, userId, email);
      return jsonRes(
        {
          user: mappedUser,
          azienda: mappedAz,
          ...tokens,
          pro: buildProPayload(role, mappedAz),
        },
        200,
        headers
      );
    }

    if (method === "POST" && path === "/auth/login") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      }
      const body = await readJsonBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const { rows } = await edgeQuery(
        `SELECT id, email, password_hash, name, role, telefono, avatar_url, suspended, created_at
         FROM profili WHERE email = $1 LIMIT 1`,
        [email]
      );
      const row = rows[0];
      if (!row || !verifyPasswordCore(password, row.password_hash)) {
        return jsonRes({ detail: "Email o password non corrette" }, 401);
      }
      if (row.suspended) {
        return jsonRes({ detail: "Account sospeso. Contatta l'assistenza." }, 403);
      }
      const mappedUser = mapProfiloRow(row)!;
      const azRes = await edgeQuery(
        `SELECT * FROM aziende WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [mappedUser.id]
      );
      const mappedAz = azRes.rows[0] ? mapAziendaRow(azRes.rows[0], false) : null;
      const headers = new Headers();
      const tokens = appendAuthCookies(headers, req, mappedUser.id, mappedUser.email);
      return jsonRes(
        {
          user: mappedUser,
          azienda: mappedAz,
          ...tokens,
          pro: buildProPayload(mappedUser.role, mappedAz),
        },
        200,
        headers
      );
    }

    if (method === "POST" && path === "/auth/logout") {
      const headers = new Headers();
      const secure = isHttpsRequest(req);
      headers.append("Set-Cookie", buildCookieHeader("access_token", "", 0, secure, req));
      headers.append("Set-Cookie", buildCookieHeader("refresh_token", "", 0, secure, req));
      return jsonRes({ ok: true }, 200, headers);
    }

    if (method === "GET" && path === "/auth/me") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      let az = null;
      if (user.role === "azienda") {
        const { rows } = await edgeQuery(
          `SELECT * FROM aziende WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [user.id]
        );
        az = rows[0] ? mapAziendaRow(rows[0], false) : null;
      }
      return jsonRes({
        user,
        azienda: az,
        pro: buildProPayload(user.role, az),
      });
    }

    if (method === "POST" && path === "/auth/refresh") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      }
      const body = await readJsonBody(req);
      const cookies = parseCookies(req);
      const token = cookies.refresh_token || String(body.refresh_token || "");
      const payload = verifyJwt(token);
      if (!payload || payload.type !== "refresh" || !payload.sub) {
        return jsonRes({ detail: "Sessione scaduta, effettua nuovamente il login" }, 401);
      }
      const { rows } = await edgeQuery(
        `SELECT id, email, suspended FROM profili WHERE id = $1 LIMIT 1`,
        [String(payload.sub)]
      );
      const u = rows[0];
      if (!u || u.suspended) return jsonRes({ detail: "Account non attivo" }, 401);
      const headers = new Headers();
      const tokens = appendAuthCookies(headers, req, String(u.id), String(u.email));
      return jsonRes(tokens, 200, headers);
    }

    if (method === "POST" && path === "/auth/forgot-password") {
      const body = await readJsonBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      if (!email) return jsonRes({ detail: "Inserisci un'email" }, 400);
      if (isNeonConfiguredCore()) {
        const { rows } = await edgeQuery(`SELECT id FROM profili WHERE email = $1 LIMIT 1`, [email]);
        if (rows[0]) {
          const resetToken = newUuidOrHex() + newUuidOrHex();
          await edgeQuery(
            `INSERT INTO password_reset_tokens (token, email, used, expires_at) VALUES ($1, $2, FALSE, $3)`,
            [resetToken, email, Date.now() + 3600 * 1000]
          );
        }
      }
      return jsonRes({
        ok: true,
        message: "Se l'email esiste nei nostri sistemi, riceverai un link per reimpostare la password.",
      });
    }

    if (method === "POST" && path === "/auth/reset-password") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      }
      const body = await readJsonBody(req);
      const token = String(body.token || "");
      const password = String(body.password || "");
      if (!password || password.length < 8) {
        return jsonRes({ detail: "La password deve contenere almeno 8 caratteri" }, 400);
      }
      const { rows } = await edgeQuery(
        `SELECT token, email, used, expires_at FROM password_reset_tokens WHERE token = $1 LIMIT 1`,
        [token]
      );
      const rec = rows[0];
      if (!rec || rec.used || Date.now() > Number(rec.expires_at)) {
        return jsonRes({ detail: "Token non valido o scaduto" }, 400);
      }
      await edgeQuery(`UPDATE profili SET password_hash = $1 WHERE email = $2`, [
        hashPasswordCore(password),
        rec.email,
      ]);
      await edgeQuery(`UPDATE password_reset_tokens SET used = TRUE WHERE token = $1`, [rec.token]);
      return jsonRes({ ok: true });
    }

    // 5. Aziende
    if (method === "GET" && path === "/aziende/categorie-count") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ counts: {}, totale: 0 });
      }
      const [catRes, totRes] = await Promise.all([
        edgeQuery(
          `SELECT cat AS categoria, COUNT(*)::int AS totale
           FROM aziende, LATERAL unnest(categorie) AS cat
           WHERE ${PUBLIC_AZIENDA_SQL} AND cat IS NOT NULL AND cat <> ''
           GROUP BY cat`
        ),
        edgeQuery(`SELECT COUNT(*)::int AS totale FROM aziende WHERE ${PUBLIC_AZIENDA_SQL}`),
      ]);
      const counts: Record<string, number> = {};
      for (const r of catRes.rows) {
        counts[r.categoria] = Number(r.totale || 0);
      }
      return jsonRes({ counts, totale: Number(totRes.rows[0]?.totale ?? 0) });
    }

    if (path === "/aziende/mine") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);

      if (method === "GET") {
        const { rows } = await edgeQuery(
          `SELECT * FROM aziende WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [user.id]
        );
        if (!rows[0]) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
        return jsonRes(mapAziendaRow(rows[0], false));
      }

      if (method === "PUT") {
        const body = await readJsonBody(req);
        const existing = await edgeQuery(
          `SELECT * FROM aziende WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [user.id]
        );
        if (!existing.rows[0]) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
        const cur = existing.rows[0];
        const nextLocation =
          typeof body.lat === "number" && typeof body.lng === "number"
            ? { type: "Point", coordinates: [body.lng, body.lat] }
            : cur.location;

        const updated = await edgeQuery(
          `UPDATE aziende SET
             nome = $1,
             categorie = $2::text[],
             zone = $3::text[],
             piva = $4,
             descrizione = $5,
             telefono = $6,
             sito = $7,
             emergenze = $8,
             emergenze_weekend = $9,
             emergenze_notturno = $10,
             emergenze_telefono = $11,
             location = $12::jsonb
           WHERE id = $13
           RETURNING *`,
          [
            body.nome !== undefined && body.nome !== null ? String(body.nome).trim() : cur.nome,
            Array.isArray(body.categorie) ? body.categorie : cur.categorie || [],
            Array.isArray(body.zone) ? body.zone : cur.zone || [],
            body.piva !== undefined && body.piva !== null ? String(body.piva).trim() : cur.piva || "",
            body.descrizione !== undefined && body.descrizione !== null ? String(body.descrizione) : cur.descrizione || "",
            body.telefono !== undefined && body.telefono !== null ? String(body.telefono).trim() : cur.telefono || "",
            body.sito !== undefined && body.sito !== null ? String(body.sito).trim() : cur.sito || "",
            body.emergenze !== undefined && body.emergenze !== null ? Boolean(body.emergenze) : Boolean(cur.emergenze),
            body.emergenze_weekend !== undefined && body.emergenze_weekend !== null
              ? Boolean(body.emergenze_weekend)
              : Boolean(cur.emergenze_weekend),
            body.emergenze_notturno !== undefined && body.emergenze_notturno !== null
              ? Boolean(body.emergenze_notturno)
              : Boolean(cur.emergenze_notturno),
            body.emergenze_telefono !== undefined && body.emergenze_telefono !== null
              ? String(body.emergenze_telefono).trim()
              : cur.emergenze_telefono || "",
            nextLocation ? JSON.stringify(nextLocation) : null,
            cur.id,
          ]
        );
        return jsonRes(mapAziendaRow(updated.rows[0], false));
      }
    }

    if (method === "GET" && path === "/aziende") {
      const categoria = String(url.searchParams.get("categoria") || "").trim();
      const zona = String(url.searchParams.get("zona") || "").trim();
      const q = String(url.searchParams.get("q") || "").trim();
      const verificate = url.searchParams.get("verificate") === "true";
      const emergenze = url.searchParams.get("emergenze") === "true";
      const weekend = url.searchParams.get("weekend") === "true";
      const notturno = url.searchParams.get("notturno") === "true";
      const latParam = url.searchParams.get("lat");
      const lngParam = url.searchParams.get("lng");
      const lat = latParam !== null && latParam !== "" ? Number(latParam) : null;
      const lng = lngParam !== null && lngParam !== "" ? Number(lngParam) : null;
      const radiusKm = url.searchParams.get("radius_km") ? Number(url.searchParams.get("radius_km")) : 25;
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 24)));
      const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
      const paginated = url.searchParams.get("paginated") === "1" || url.searchParams.get("paginated") === "true";

      if (!isNeonConfiguredCore()) {
        return jsonRes(paginated ? { items: [], has_more: false } : []);
      }

      const conditions: string[] = [PUBLIC_AZIENDA_SQL];
      const params: any[] = [];
      let pIdx = 1;

      if (categoria) {
        const cats = CATEGORY_SYNONYMS_SERVER[categoria] || [categoria];
        conditions.push(`categorie && $${pIdx++}::text[]`);
        params.push(cats);
      }
      if (zona) {
        conditions.push(`(EXISTS (SELECT 1 FROM unnest(zone) AS z WHERE z ILIKE $${pIdx}) OR indirizzo ILIKE $${pIdx})`);
        params.push(`%${zona}%`);
        pIdx++;
      }
      if (q) {
        conditions.push(`(nome ILIKE $${pIdx} OR descrizione ILIKE $${pIdx} OR indirizzo ILIKE $${pIdx})`);
        params.push(`%${q}%`);
        pIdx++;
      }
      if (verificate) conditions.push(`COALESCE(is_verified, verificata, verified, false) = true`);
      if (emergenze) conditions.push(`emergenze = true`);
      if (weekend) conditions.push(`emergenze_weekend = true`);
      if (notturno) conditions.push(`emergenze_notturno = true`);

      const whereSql = `WHERE ${conditions.join(" AND ")}`;
      const sql = `
        SELECT
          id, owner_id, nome, categorie, zone, descrizione, telefono, tipo_telefono,
          email, indirizzo, sito, whatsapp, logo_url, foto, location, emergenze,
          emergenze_weekend, emergenze_notturno, verified, verificata, is_claimed,
          is_verified, is_premium, plan, piano, rating, recensioni_count, created_at
        FROM aziende
        ${whereSql}
        ORDER BY
          COALESCE(is_verified, verificata, verified, false) DESC,
          COALESCE(is_premium, piano = 'pro', plan = 'pro', false) DESC,
          created_at DESC,
          nome ASC
        LIMIT $${pIdx++} OFFSET $${pIdx++}
      `;
      params.push(limit + 1, offset);

      const { rows } = await edgeQuery(sql, params);
      const hasMore = rows.length > limit;
      const sliced = rows.slice(0, limit).map((r: any) => mapAziendaRow(r, true));

      const geoSearch = lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng);
      let finalItems = sliced;
      if (geoSearch) {
        finalItems = sliced
          .map((item: any) => {
            const coords = item.location?.coordinates;
            if (!Array.isArray(coords) || coords.length !== 2) return null;
            const dist = haversineKmCore(lat!, lng!, coords[1], coords[0]);
            if (dist > radiusKm) return null;
            return { ...item, distance_km: Math.round(dist * 10) / 10 };
          })
          .filter(Boolean)
          .sort((a: any, b: any) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9));
      }

      return jsonRes(paginated ? { items: finalItems, has_more: hasMore } : finalItems);
    }

    const aziendaSubMatch = path.match(/^\/aziende\/([^/]+)\/(recensioni|offerte-lavoro)$/);
    if (method === "GET" && aziendaSubMatch) {
      const aziendaId = decodeURIComponent(aziendaSubMatch[1]);
      const sub = aziendaSubMatch[2];
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const user = await getAuthedUser(req, url).catch(() => null);
      const adminAccess = isAdminAuthorizedEdge(req, user);
      const azRes = await edgeQuery(
        `SELECT id, owner_id, is_claimed, created_by_admin FROM aziende WHERE id = $1 LIMIT 1`,
        [aziendaId]
      );
      if (azRes.rows[0] && isImportedOrUnclaimedRow(azRes.rows[0]) && !adminAccess) {
        return jsonRes({ detail: "Azienda non trovata" }, 404);
      }
      if (sub === "recensioni") {
        const { rows } = await edgeQuery(
          `SELECT id, richiesta_id, azienda_id, client_id, client_name, voto, commento, created_at
           FROM recensioni WHERE azienda_id = $1 ORDER BY created_at DESC LIMIT 50`,
          [aziendaId]
        );
        return jsonRes(rows);
      }
      const { rows } = await edgeQuery(
        `SELECT id, titolo, descrizione, zona, tipo_contratto, retribuzione, contatto_email, contatto_telefono,
                in_evidenza, attivo, azienda_id, azienda_nome, azienda_verified, created_at
         FROM offerte_lavoro WHERE azienda_id = $1 AND attivo = true ORDER BY created_at DESC LIMIT 50`,
        [aziendaId]
      );
      return jsonRes(rows);
    }

    const aziendaDetailMatch = path.match(/^\/aziende\/([^/]+)$/);
    if (method === "GET" && aziendaDetailMatch) {
      const aziendaId = decodeURIComponent(aziendaDetailMatch[1]);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Azienda non trovata" }, 404);
      const user = await getAuthedUser(req, url).catch(() => null);
      const adminAccess = isAdminAuthorizedEdge(req, user);
      const { rows } = await edgeQuery(`SELECT * FROM aziende WHERE id = $1 LIMIT 1`, [aziendaId]);
      if (!rows[0] || (isImportedOrUnclaimedRow(rows[0]) && !adminAccess)) {
        return jsonRes({ detail: "Azienda non trovata" }, 404);
      }
      return jsonRes(mapAziendaRow(rows[0], !adminAccess));
    }

    // 6. Annunci / Mercatino
    if (method === "GET" && path === "/annunci/meta") {
      return jsonRes({
        categorie: Object.keys(CATEGORIE_ANNUNCI_CORE),
        sottocategorie: CATEGORIE_ANNUNCI_CORE,
        unita: [...UNITA_ANNUNCI_CORE],
        stati_usato: [...STATI_USATO_CORE],
      });
    }

    if (method === "GET" && path === "/annunci/mine") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!["azienda", "privato"].includes(user.role)) return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const { rows } = await edgeQuery(
        `SELECT * FROM mercatino WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [user.id]
      );
      return jsonRes(rows.map((r: any) => mapMercatinoRow(r, false)));
    }

    if (method === "GET" && path === "/annunci") {
      const tipo = String(url.searchParams.get("tipo") || "").trim();
      const categoria = String(url.searchParams.get("categoria") || "").trim();
      const sottocategoria = String(url.searchParams.get("sottocategoria") || "").trim();
      const zona = String(url.searchParams.get("zona") || url.searchParams.get("comune") || "").trim();
      const q = String(url.searchParams.get("q") || "").trim();
      const pMinStr = url.searchParams.get("prezzo_min");
      const pMaxStr = url.searchParams.get("prezzo_max");
      const prezzoMin = pMinStr !== null && pMinStr !== "" ? Number(pMinStr) : null;
      const prezzoMax = pMaxStr !== null && pMaxStr !== "" ? Number(pMaxStr) : null;
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 24)));
      const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
      const paginated = url.searchParams.get("paginated") === "1" || url.searchParams.get("paginated") === "true";

      if (!isNeonConfiguredCore()) {
        return jsonRes(paginated ? { items: [], has_more: false } : []);
      }

      const conditions: string[] = [
        `COALESCE(disponibile, true) = true`,
        `COALESCE(attivo, true) = true`,
        `COALESCE(venduto, false) = false`,
      ];
      const params: any[] = [];
      let pIdx = 1;

      if (tipo === "usato" || tipo === "vendita" || tipo === "marketplace") {
        conditions.push(`tipo IN ('vendita', 'usato', 'marketplace')`);
      } else if (tipo === "noleggio") {
        conditions.push(`(tipo = 'noleggio' OR tipo IS NULL OR tipo = '')`);
      }
      if (categoria && categoria !== "Tutti") {
        conditions.push(`categoria ILIKE $${pIdx++}`);
        params.push(`%${categoria}%`);
      }
      if (sottocategoria) {
        conditions.push(`sottocategoria = $${pIdx++}`);
        params.push(sottocategoria);
      }
      if (zona) {
        conditions.push(`(comune ILIKE $${pIdx} OR zona ILIKE $${pIdx})`);
        params.push(`%${zona}%`);
        pIdx++;
      }
      if (q) {
        conditions.push(
          `(titolo ILIKE $${pIdx} OR descrizione ILIKE $${pIdx} OR categoria ILIKE $${pIdx} OR comune ILIKE $${pIdx} OR zona ILIKE $${pIdx} OR azienda_nome ILIKE $${pIdx})`
        );
        params.push(`%${q}%`);
        pIdx++;
      }
      if (prezzoMin !== null && !Number.isNaN(prezzoMin)) {
        conditions.push(`prezzo >= $${pIdx++}`);
        params.push(prezzoMin);
      }
      if (prezzoMax !== null && !Number.isNaN(prezzoMax)) {
        conditions.push(`prezzo <= $${pIdx++}`);
        params.push(prezzoMax);
      }

      const sql = `
        SELECT
          id, tipo, titolo, descrizione, categoria, sottocategoria, comune, zona,
          prezzo, unita, unita_misura, stato, cauzione, immagine_url, foto,
          disponibile, attivo, venduto, contatto_telefono, azienda_telefono,
          azienda_id, azienda_nome, azienda_verified, venditore_privato,
          rating, recensioni, created_at
        FROM mercatino
        WHERE ${conditions.join(" AND ")}
        ORDER BY created_at DESC
        LIMIT $${pIdx++} OFFSET $${pIdx++}
      `;
      params.push(limit + 1, offset);

      const { rows } = await edgeQuery(sql, params);
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map((r: any) => mapMercatinoRow(r, true));

      return jsonRes(paginated ? { items, has_more: hasMore } : items);
    }

    if (method === "POST" && (path === "/annunci" || path === "/annunci/privato")) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const b = await readJsonBody(req);

      if (path === "/annunci/privato") {
        if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
        if (!CATEGORIE_ANNUNCI_CORE[b.categoria]) return jsonRes({ detail: "Categoria non valida" }, 400);
        const docId = newUuidOrHex();
        const createdAt = nowIsoCore();
        const zona = String(b.zona || "").trim();
        const tel = String(b.telefono || "").trim();
        const inserted = await edgeQuery(
          `INSERT INTO mercatino (
             id, tipo, titolo, descrizione, categoria, sottocategoria, comune, zona,
             prezzo, unita, unita_misura, stato, disponibile, attivo, venduto,
             azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono,
             venditore_privato, owner_id, immagine_url, foto, created_at
           ) VALUES (
             $1, 'usato', $2, $3, $4, $5, $6, $7,
             $8, 'fisso', 'fisso', $9, TRUE, TRUE, FALSE,
             '', $10, FALSE, $11, $12,
             TRUE, $13, $14, '[]'::jsonb, $15::timestamptz
           ) RETURNING *`,
          [
            docId,
            String(b.titolo || "").trim(),
            String(b.descrizione || "").trim(),
            String(b.categoria),
            b.sottocategoria || null,
            zona,
            zona,
            Number(b.prezzo),
            b.stato || "Buono",
            user.name || "Venditore privato",
            tel,
            tel,
            user.id,
            String(b.immagine_url || "").trim() || null,
            createdAt,
          ]
        );
        return jsonRes(mapMercatinoRow(inserted.rows[0], true));
      }

      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      const azRes = await edgeQuery(`SELECT * FROM aziende WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 1`, [user.id]);
      const az = azRes.rows[0] ? mapAziendaRow(azRes.rows[0], false) : null;
      if (!az) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
      const tipo = String(b.tipo || "");
      if (!["noleggio", "usato"].includes(tipo)) return jsonRes({ detail: "Tipo annuncio non valido" }, 400);
      if (!CATEGORIE_ANNUNCI_CORE[b.categoria]) return jsonRes({ detail: "Categoria non valida" }, 400);

      const unita = tipo === "usato" ? "fisso" : b.unita || "giorno";
      const stato = tipo === "usato" ? b.stato || "Buono" : null;
      const zona = String(b.zona || "").trim();
      const docId = newUuidOrHex();
      const createdAt = nowIsoCore();
      const attivo = b.attivo !== false;

      const inserted = await edgeQuery(
        `INSERT INTO mercatino (
           id, tipo, titolo, descrizione, categoria, sottocategoria, comune, zona,
           prezzo, unita, unita_misura, stato, disponibile, attivo, venduto,
           azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono,
           owner_id, foto, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8,
           $9, $10, $11, $12, $13, $14, FALSE,
           $15, $16, $17, $18, $19,
           $20, '[]'::jsonb, $21::timestamptz
         ) RETURNING *`,
        [
          docId,
          tipo,
          String(b.titolo || "").trim(),
          String(b.descrizione || "").trim(),
          String(b.categoria),
          b.sottocategoria || null,
          zona,
          zona,
          Number(b.prezzo),
          unita,
          unita,
          stato,
          attivo,
          attivo,
          az.id,
          az.nome,
          az.verified,
          az.telefono || "",
          az.telefono || "",
          user.id,
          createdAt,
        ]
      );
      return jsonRes(mapMercatinoRow(inserted.rows[0], true));
    }

    const annuncioRecMatch = path.match(/^\/annunci\/([^/]+)\/recensioni$/);
    if (method === "GET" && annuncioRecMatch) {
      return jsonRes([]);
    }

    const annuncioDetailMatch = path.match(/^\/annunci\/([^/]+)$/);
    if (annuncioDetailMatch) {
      const annuncioId = decodeURIComponent(annuncioDetailMatch[1]);
      if (method === "GET") {
        if (!isNeonConfiguredCore()) return jsonRes({ detail: "Annuncio non trovato" }, 404);
        const { rows } = await edgeQuery(`SELECT * FROM mercatino WHERE id = $1 LIMIT 1`, [annuncioId]);
        if (!rows[0]) return jsonRes({ detail: "Annuncio non trovato" }, 404);
        return jsonRes(mapMercatinoRow(rows[0], true));
      }

      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!["azienda", "privato"].includes(user.role)) return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);

      const { rows } = await edgeQuery(`SELECT * FROM mercatino WHERE id = $1 LIMIT 1`, [annuncioId]);
      const cur = rows[0];
      if (!cur) return jsonRes({ detail: "Annuncio non trovato" }, 404);
      if (cur.owner_id !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);

      if (method === "PUT") {
        const b = await readJsonBody(req);
        const nextAttivo = b.attivo !== undefined ? Boolean(b.attivo) : Boolean(cur.attivo);
        const nextZona = b.zona !== undefined ? String(b.zona).trim() : cur.zona;
        const nextTel = b.telefono !== undefined ? String(b.telefono).trim() : cur.contatto_telefono;
        const nextUnita = b.unita !== undefined && cur.tipo === "noleggio" ? String(b.unita) : cur.unita;

        const updated = await edgeQuery(
          `UPDATE mercatino SET
             titolo = $1, descrizione = $2, categoria = $3, sottocategoria = $4,
             zona = $5, comune = $6, prezzo = $7, unita = $8, unita_misura = $9,
             stato = $10, azienda_telefono = $11, contatto_telefono = $12,
             attivo = $13, disponibile = $14, venduto = $15
           WHERE id = $16 RETURNING *`,
          [
            b.titolo !== undefined ? String(b.titolo).trim() : cur.titolo,
            b.descrizione !== undefined ? String(b.descrizione).trim() : cur.descrizione,
            b.categoria !== undefined ? String(b.categoria) : cur.categoria,
            b.sottocategoria !== undefined ? b.sottocategoria || null : cur.sottocategoria,
            nextZona,
            nextZona,
            b.prezzo !== undefined ? Number(b.prezzo) : Number(cur.prezzo),
            nextUnita,
            nextUnita,
            b.stato !== undefined && cur.tipo === "usato" ? b.stato : cur.stato,
            nextTel,
            nextTel,
            nextAttivo,
            nextAttivo,
            b.venduto !== undefined ? Boolean(b.venduto) : Boolean(cur.venduto),
            cur.id,
          ]
        );
        return jsonRes(mapMercatinoRow(updated.rows[0], false));
      }

      if (method === "DELETE") {
        await edgeQuery(`DELETE FROM mercatino WHERE id = $1`, [annuncioId]);
        return jsonRes({ ok: true });
      }
    }

    // 7. Preferiti
    if (path === "/preferiti/ids" && method === "GET") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const { rows } = await edgeQuery(`SELECT azienda_id FROM preferiti WHERE user_id = $1`, [user.id]);
      return jsonRes(rows.map((r: any) => r.azienda_id));
    }

    if (path === "/preferiti" && method === "GET") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const { rows } = await edgeQuery(
        `SELECT a.* FROM preferiti p
         JOIN aziende a ON a.id = p.azienda_id
         WHERE p.user_id = $1 AND ${PUBLIC_AZIENDA_SQL.replace(/\b(created_by_admin|owner_id|is_claimed)\b/g, "a.$1")}
         ORDER BY p.created_at DESC`,
        [user.id]
      );
      return jsonRes(rows.map((r: any) => mapAziendaRow(r, true)));
    }

    const prefAzMatch = path.match(/^\/preferiti\/([^/]+)$/);
    if (prefAzMatch && (method === "PUT" || method === "DELETE")) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      const azId = decodeURIComponent(prefAzMatch[1]);
      if (!isNeonConfiguredCore()) return jsonRes({ ok: true, saved: method === "PUT" });
      if (method === "PUT") {
        const check = await edgeQuery(`SELECT id FROM aziende WHERE id = $1 AND ${PUBLIC_AZIENDA_SQL} LIMIT 1`, [azId]);
        if (!check.rows[0]) {
          return jsonRes({ detail: "Azienda non trovata" }, 404);
        }
        await edgeQuery(
          `INSERT INTO preferiti (user_id, azienda_id, created_at) VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`,
          [user.id, azId]
        );
        return jsonRes({ ok: true, saved: true });
      }
      await edgeQuery(`DELETE FROM preferiti WHERE user_id = $1 AND azienda_id = $2`, [user.id, azId]);
      return jsonRes({ ok: true, saved: false });
    }

    if (path === "/preferiti-annunci/ids" && method === "GET") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const { rows } = await edgeQuery(`SELECT annuncio_id FROM preferiti_annunci WHERE user_id = $1`, [user.id]);
      return jsonRes(rows.map((r: any) => r.annuncio_id));
    }

    if (path === "/preferiti-annunci" && method === "GET") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const { rows } = await edgeQuery(
        `SELECT m.* FROM preferiti_annunci p
         JOIN mercatino m ON m.id = p.annuncio_id
         WHERE p.user_id = $1
         ORDER BY p.created_at DESC`,
        [user.id]
      );
      return jsonRes(rows.map((r: any) => mapMercatinoRow(r, true)));
    }

    const prefAnnMatch = path.match(/^\/preferiti-annunci\/([^/]+)$/);
    if (prefAnnMatch && (method === "PUT" || method === "DELETE")) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      const annId = decodeURIComponent(prefAnnMatch[1]);
      if (!isNeonConfiguredCore()) return jsonRes({ ok: true, saved: method === "PUT" });
      if (method === "PUT") {
        await edgeQuery(
          `INSERT INTO preferiti_annunci (user_id, annuncio_id, created_at) VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`,
          [user.id, annId]
        );
        return jsonRes({ ok: true, saved: true });
      }
      await edgeQuery(`DELETE FROM preferiti_annunci WHERE user_id = $1 AND annuncio_id = $2`, [user.id, annId]);
      return jsonRes({ ok: true, saved: false });
    }

    // 8. Metadata & Lightweight Dashboard Fallbacks
    if (method === "GET" && path === "/offerte-lavoro/meta") {
      return jsonRes({ tipi_contratto: [...TIPI_CONTRATTO_CORE] });
    }

    if (method === "GET" && path === "/offerte-lavoro/mine") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const { rows } = await edgeQuery(
        `SELECT * FROM offerte_lavoro WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 50`,
        [user.id]
      );
      return jsonRes(rows);
    }

    if (method === "GET" && path === "/notifiche") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      return jsonRes([]);
    }

    if (method === "GET" && path === "/chat/unread-count") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      return jsonRes({ total: 0, per_risposta: {} });
    }

    // 9. Optional Proxy Fallback verso backend Node esterno (se BACKEND_ORIGIN è configurato)
    const backendOrigin = serverEnv.backendOrigin;
    if (backendOrigin) {
      let targetUrl: URL | null = null;
      try {
        const parsedOrigin = new URL(backendOrigin);
        if (parsedOrigin.protocol === "https:" || parsedOrigin.protocol === "http:") {
          targetUrl = new URL(url.pathname + url.search, parsedOrigin);
        }
      } catch {
        targetUrl = null;
      }
      if (targetUrl) {
        const proxyHeaders = new Headers(req.headers);
        proxyHeaders.delete("host");
        const init: RequestInit = {
          method,
          headers: proxyHeaders,
          body: ["GET", "HEAD"].includes(method) ? undefined : req.body,
        };
        return fetch(targetUrl.toString(), init);
      }
    }

    return jsonRes({ detail: "Endpoint API non trovato" }, 404);
  } catch (err: any) {
    const status = err?.code ? 500 : 500;
    return jsonRes(
      { detail: sanitizePgError(err, err?.message || "Errore interno del server su Cloudflare Pages.") },
      status
    );
  }
}
