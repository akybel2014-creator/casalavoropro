import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";
import {
  bindRuntimeEnv,
  getAdminImportKey,
  getNeonConnectionString,
  serverEnv,
} from "../../server/env.ts";
import { getMediaHealthStatus } from "../../server/media.ts";
import { INDEXNOW_ENDPOINT, isValidIndexNowKey, submitIndexNowUrls } from "../../server/indexnow.ts";
import {
  invalidateListingTranslationsCache,
  localizeListingItemsForRead,
  resolveRequestTranslationLang,
  translateListingToItalianSilently,
} from "../../server/translate.ts";
import {
  generateTemporaryPassword,
  isValidEmail,
  resolveBaseAppOrigin,
  resolveImpostaPasswordUrl,
  resolveLoginUrl,
  sendActivationLinkEmail,
  sendPlatformReviewInviteEmail,
  sendTestEmail,
  sendWelcomeCredentialsEmail,
  sha256Hex,
} from "../../server/email.ts";
import {
  ALLOWED_IMPORT_TABLES,
  AZIENDA_HERO_SUMMARY_COLUMNS,
  CATEGORIE_ANNUNCI_CORE,
  CATEGORY_SYNONYMS_SERVER,
  type GeoJsonPoint,
  NEON_DDL_TIMEOUT_MS,
  NEON_EDGE_DDL_BLOCKS,
  NEON_QUERY_TIMEOUT_MS,
  NEON_SCHEMA_STATEMENTS,
  type NeonSchemaMeta,
  type NormalizedMarketplaceProduct,
  PROFILO_PUBLIC_SAFE_COLUMNS,
  type ParsedCompanySaleProduct,
  REGISTERED_AZIENDA_SQL,
  REGISTRATION_TERMS_VERSION,
  REQUIRED_SCHEMA_COLUMNS,
  SERVICE_CATEGORIES_CORE,
  SERVICE_CATEGORY_CATALOG_CORE,
  SERVICE_SUBCATEGORIES_CORE,
  STATI_USATO_CORE,
  TIPI_ANNUNCI_CORE,
  TIPI_CONTRATTO_CORE,
  UNITA_ANNUNCI_CORE,
  adaptArrayForColumn,
  adaptIdForColumn,
  aggregateCategoryCounts,
  buildImportStatement,
  buildOrderedAnnunciMetaCore,
  buildSchemaMetaFromInfoRows,
  executeWithTimeout,
  expandCategorySynonymsServer,
  extractRequestAuditContextCore,
  extractStarRatingFromText,
  filterAndSortAziendeCore,
  geocodeAddressNominatimCore,
  getAnnuncioCategoryFilterTermsCore,
  hasAllRequiredSchemaColumns,
  hasOptionalShopColumns,
  hashPasswordCore,
  haversineKmCore,
  isAllowedImportTable,
  isCompanyProfiloRow,
  isIntegerColumn,
  isJsonColumn,
  QUOTES_DASHBOARD_LINK,
  buildPreventivoFromRichiestaCore,
  getNotificationDedupeModeCore,
  isNeonConfiguredCore,
  isNeonQuotaErrorCore,
  isValidAnnuncioCategory,
  isValidOptionalEmailCore,
  isValidUuid,
  validateAndNormalizeRegistrationPhoneCore,
  mapAziendaRow,
  mapCompanyReviewRow,
  mapInterventoRow,
  mapMercatinoRow,
  mapNegozioRow,
  mapMessaggioRow,
  mapPlatformReviewRow,
  mapPrenotazioneRow,
  mapProdottoMarketplaceRow,
  mapProfiloRow,
  mapProfiloToAziendaFallback,
  mapRichiestaRow,
  mapRispostaRow,
  matchesAziendaZoneCore,
  mergeAziendeWithProfiliFallback,
  newUuidOrHex,
  normalizeCompanyEmailAndPec,
  normalizeConsegnaCore,
  notifyAdminNewCompanyWhatsApp,
  normalizeDuplicateTitleKeyCore,
  normalizeGeoLocationPoint,
  normalizeImportRow,
  normalizeIvaInclusaCore,
  normalizeJsonb,
  normalizeMarketplaceProductInput,
  normalizeNoleggioPricingCore,
  normalizeNeonConnectionString,
  normalizeNullableId,
  normalizeOptionalAziendaIdCore,
  normalizeProductCondizione,
  normalizeQuantitaCore,
  normalizeReviewCreatedAt,
  normalizeTextArray,
  normalizeTipoVenditoreCore,
  nowIsoCore,
  parseCompanySaleProductInputCore,
  parseImageDataUrlCore,
  parseImportPayload,
  parsePlatformReviewInputCore,
  parseReviewRatingValue,
  parseZonaComuneProvinciaCore,
  resolveAnnuncioCategoryCore,
  resolveAziendaLocaleAndCountryCore,
  resolveOrderCreatedAtExpr,
  resolveProductCategoryNodeCore,
  resolveSelectCreatedAtExpr,
  sanitizePgError,
  sanitizeShopLogoUrlCore,
  searchLocationsNominatimCore,
  slugifyNegozioName,
  validateItalianPartitaIvaCore,
  validateRegistrationTaxIdCore,
  verifyPasswordCore,
} from "../../server/neon-core.ts";
import {
  fetchPublicProductMetaFromDb,
  fetchPublicServiceMetaFromDb,
  handleAdminCreateCategory,
  handleAdminDeleteCategory,
  handleAdminGetCategories,
  handleAdminSyncServiceCategories,
  handleAdminUpdateCategory,
} from "../../server/admin-categories.ts";
import {
  handleAdminCreateReviewInvite,
  handleAdminListReviewInvites,
  handleAdminRevokeReviewInvite,
  handlePublicGetReviewInvite,
  handlePublicSubmitReviewInvite,
  handlePublicVerifyCompanyForReview,
  resolveCanonicalPublicOrigin,
} from "../../server/review-invites.ts";
import {
  handleAdminCreatePlatformReviewInvite,
  handlePublicGetPlatformReviewInvite,
  handlePublicSubmitPlatformReviewInvite,
  verifyPlatformReviewInviteToken,
} from "../../server/platform-review-invites.ts";
import {
  fetchActiveServiceCategoryNames,
  handleGetCategorie,
  handlePostCategorie,
  invalidateCategorieCache,
} from "../../server/categorie-api.ts";

interface CloudflarePagesContext {
  request: Request;
  env: Record<string, unknown>;
}

let schemaInitializedForConn: string | null = null;
let cachedSchemaMetaEdge: { conn: string; meta: NeonSchemaMeta } | null = null;
let schemaInitPromiseEdge: { conn: string; promise: Promise<any> } | null = null;
let lastForceVerifyAtEdge = 0;
const NEON_QUOTA_COOLDOWN_MS = 60_000;
let quotaBlockedUntilEdgeMs = 0;

function createQuotaCooldownErrorEdge() {
  const err: any = new Error("Quota temporanea database Neon raggiunta. Riprova tra poco.");
  err.status = 402;
  err.code = "NEON_QUOTA_EXCEEDED";
  return err;
}

function recordQuotaErrorEdgeIfNeeded(err: any): boolean {
  if (isNeonQuotaErrorCore(err)) {
    quotaBlockedUntilEdgeMs = Date.now() + NEON_QUOTA_COOLDOWN_MS;
    if (err && typeof err === "object") {
      err.status = 402;
    }
    return true;
  }
  return false;
}

function getSqlClient() {
  const rawConn = getNeonConnectionString();
  if (!/^postgres(?:ql)?:\/\//i.test(rawConn)) return null;
  const conn = normalizeNeonConnectionString(rawConn, true);
  return { sql: neon(conn, { fullResults: true }), conn };
}

async function fetchEdgeSchemaMeta(sql: any, conn: string): Promise<NeonSchemaMeta> {
  const tables = Array.from(new Set([...Object.keys(REQUIRED_SCHEMA_COLUMNS), "negozi"]));
  const res = await executeWithTimeout<{ rows: any[] }>(
    (signal) =>
      sql.query(
        `SELECT table_name, column_name, data_type, udt_name, is_nullable
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
        [tables],
        signal ? { fetchOptions: { signal } } : undefined
      ),
    NEON_DDL_TIMEOUT_MS,
    "Neon edge schema meta"
  );
  const meta = buildSchemaMetaFromInfoRows(res.rows);
  cachedSchemaMetaEdge = { conn, meta };
  return meta;
}

async function ensureNeonSchemaEdge(forceVerify = false) {
  if (Date.now() < quotaBlockedUntilEdgeMs) {
    throw createQuotaCooldownErrorEdge();
  }
  const client = getSqlClient();
  if (!client) {
    throw new Error("Database Neon non configurato (variabile NEON_DATABASE_URL / DATABASE_URL mancante).");
  }
  const { sql, conn } = client;
  if (!forceVerify && schemaInitializedForConn === conn) {
    return sql;
  }
  if (
    forceVerify &&
    schemaInitializedForConn === conn &&
    Date.now() - lastForceVerifyAtEdge < 10_000
  ) {
    return sql;
  }
  if (schemaInitPromiseEdge && schemaInitPromiseEdge.conn === conn) {
    return await schemaInitPromiseEdge.promise;
  }

  const runPromise = (async () => {
    try {
      if (!forceVerify) {
        const meta = await fetchEdgeSchemaMeta(sql, conn);
        if (hasAllRequiredSchemaColumns(meta)) {
          schemaInitializedForConn = conn;
          return sql;
        }
      }

      // Esegue al massimo 2 subrequests verso Neon grazie ai blocchi PL/pgSQL idempotenti,
      // evitando loop per singolo statement che superano il limite di Cloudflare Workers.
      for (const block of NEON_EDGE_DDL_BLOCKS) {
        await executeWithTimeout(
          (signal) => sql.query(block, [], signal ? { fetchOptions: { signal } } : undefined),
          NEON_DDL_TIMEOUT_MS,
          "Neon edge DDL"
        );
      }
      schemaInitializedForConn = conn;
      cachedSchemaMetaEdge = null;
      lastForceVerifyAtEdge = Date.now();
      return sql;
    } catch (err) {
      recordQuotaErrorEdgeIfNeeded(err);
      throw err;
    } finally {
      if (schemaInitPromiseEdge?.promise === runPromise) {
        schemaInitPromiseEdge = null;
      }
    }
  })();

  schemaInitPromiseEdge = { conn, promise: runPromise };
  return await runPromise;
}

async function getEdgeSchemaMeta(): Promise<NeonSchemaMeta | null> {
  const client = getSqlClient();
  if (!client) return null;
  if (cachedSchemaMetaEdge?.conn === client.conn) {
    return cachedSchemaMetaEdge.meta;
  }
  await ensureNeonSchemaEdge();
  if (cachedSchemaMetaEdge?.conn === client.conn) {
    return cachedSchemaMetaEdge.meta;
  }
  return fetchEdgeSchemaMeta(client.sql, client.conn);
}

async function edgeQuery(text: string, params: any[] = []): Promise<{ rows: any[]; rowCount?: number; [key: string]: any }> {
  if (Date.now() < quotaBlockedUntilEdgeMs) {
    throw createQuotaCooldownErrorEdge();
  }
  const client = getSqlClient();
  if (!client) {
    throw new Error("Database Neon non configurato (variabile NEON_DATABASE_URL / DATABASE_URL mancante).");
  }
  const { sql } = client;
  try {
    return await executeWithTimeout(
      (signal) => sql.query(text, params, signal ? { fetchOptions: { signal } } : undefined),
      NEON_QUERY_TIMEOUT_MS,
      "Neon edge query"
    );
  } catch (err: any) {
    if (recordQuotaErrorEdgeIfNeeded(err)) {
      throw err;
    }
    const code = String(err?.code || err?.pgCode || err?.sourceError?.code || "").toUpperCase();
    const msg = String(err?.message || "").toLowerCase();
    const isMissingSchema =
      code === "42P01" ||
      code === "42703" ||
      ((msg.includes("column") || msg.includes("relation")) && msg.includes("does not exist"));
    if (isMissingSchema) {
      schemaInitializedForConn = null;
      cachedSchemaMetaEdge = null;
      const migratedSql = await ensureNeonSchemaEdge(true);
      return await executeWithTimeout(
        (signal) => migratedSql.query(text, params, signal ? { fetchOptions: { signal } } : undefined),
        NEON_QUERY_TIMEOUT_MS,
        "Neon edge query retry"
      );
    }
    throw err;
  }
}

async function edgeQueryRaw(text: string, params: any[] = []): Promise<{ rows: any[]; rowCount?: number; [key: string]: any }> {
  if (Date.now() < quotaBlockedUntilEdgeMs) {
    throw createQuotaCooldownErrorEdge();
  }
  const client = getSqlClient();
  if (!client) {
    throw new Error("Database Neon non configurato (variabile NEON_DATABASE_URL / DATABASE_URL mancante).");
  }
  const { sql } = client;
  try {
    return await executeWithTimeout(
      (signal) => sql.query(text, params, signal ? { fetchOptions: { signal } } : undefined),
      NEON_QUERY_TIMEOUT_MS,
      "Neon edge raw query"
    );
  } catch (err: any) {
    recordQuotaErrorEdgeIfNeeded(err);
    throw err;
  }
}

async function resolveProductCategoryIdEdge(slug: string | null): Promise<number | null> {
  if (!slug || !isNeonConfiguredCore()) return null;
  try {
    const { rows } = await edgeQuery(`SELECT id FROM categorie_prodotti WHERE slug = $1 LIMIT 1`, [slug]);
    return rows[0]?.id !== undefined && rows[0]?.id !== null ? Number(rows[0].id) : null;
  } catch {
    return null;
  }
}

async function resolveProductCategoryIdMapEdge(slugs: Array<string | null | undefined>): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const unique = Array.from(new Set(slugs.map((s) => String(s || "").trim()).filter(Boolean)));
  if (unique.length === 0 || !isNeonConfiguredCore()) return map;
  try {
    const { rows } = await edgeQuery(
      `SELECT id, slug FROM categorie_prodotti WHERE slug = ANY($1::text[])`,
      [unique]
    );
    for (const r of rows) {
      if (r?.slug && r?.id !== undefined && r?.id !== null) {
        map.set(String(r.slug), Number(r.id));
      }
    }
  } catch {
    // tabella categorie_prodotti opzionale
  }
  return map;
}

function buildResolvedAnnuncioCategoryFieldsEdge(
  rawCategoria: unknown,
  rawSottocategoria?: unknown,
  rawSlug?: unknown
) {
  const node = resolveProductCategoryNodeCore(rawCategoria, rawSottocategoria, rawSlug);
  const cleanCat = String(rawCategoria || "").trim();
  const cleanSub = String(rawSottocategoria || "").trim();
  const resolvedCat = node ? node.root_nome : resolveAnnuncioCategoryCore(cleanCat) || cleanCat;
  const resolvedSub = node ? (node.sub_path || cleanSub || null) : (cleanSub || null);
  const categoriaSlug = node ? node.slug : (String(rawSlug || "").trim().toLowerCase() || null);
  const categoriaPath = node
    ? node.path
    : resolvedCat
      ? resolvedSub
        ? `${resolvedCat} > ${resolvedSub}`
        : resolvedCat
      : null;
  return {
    categoria: resolvedCat,
    sottocategoria: resolvedSub,
    categoria_slug: categoriaSlug,
    categoria_path: categoriaPath,
  };
}

function parseIncomingReviewInputEdge(raw: any, index?: number) {
  const prefix = index !== undefined ? `Recensione #${index + 1}: ` : "";
  const authorName = String(raw?.author_name ?? raw?.client_name ?? raw?.autore ?? "").trim();
  const comment = String(raw?.comment ?? raw?.commento ?? raw?.testo ?? "").trim();
  const rating = parseReviewRatingValue(
    raw?.rating ?? raw?.voto ?? raw?.stelle ?? raw?.punteggio ?? raw?.stars
  );
  if (authorName.length < 2) {
    return { error: `${prefix}Inserisci il nome dell'autore o cliente (minimo 2 caratteri).` };
  }
  if (rating === null || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: `${prefix}La valutazione deve essere compresa tra 1 e 5 stelle.` };
  }
  if (comment.length < 3) {
    return { error: `${prefix}Inserisci il testo della recensione.` };
  }
  const rawSource = String(raw?.source ?? "").trim().toLowerCase();
  const source = rawSource || "google";
  return {
    data: {
      author_name: authorName,
      author_meta: raw?.author_meta ? String(raw.author_meta).trim() : null,
      avatar_url: source === "google" ? null : raw?.avatar_url ? String(raw.avatar_url).trim() : null,
      rating,
      comment,
      positiva: raw?.positiva ? String(raw.positiva).trim() : null,
      location: raw?.location ? String(raw.location).trim() : null,
      service_category: raw?.service_category ? String(raw.service_category).trim() : null,
      period_label: raw?.period_label ? String(raw.period_label).trim() : null,
      source,
      is_active: raw?.is_active !== undefined ? Boolean(raw.is_active) : true,
      created_at: normalizeReviewCreatedAt(raw?.created_at),
    },
  };
}

async function recomputeAziendaRatingEdge(aziendaId: string | null | undefined) {
  const cleanId = String(aziendaId || "").trim();
  if (!cleanId) return;
  const aggRes = await edgeQuery(
    `SELECT
       (
         (SELECT COUNT(*)::int FROM recensioni WHERE azienda_id::text = $1) +
         (SELECT COUNT(*)::int FROM company_reviews WHERE azienda_id::text = $1 AND COALESCE(is_active, TRUE) = TRUE)
       ) AS total_count,
       (
         COALESCE((SELECT SUM(voto)::float FROM recensioni WHERE azienda_id::text = $1), 0) +
         COALESCE((SELECT SUM(rating)::float FROM company_reviews WHERE azienda_id::text = $1 AND COALESCE(is_active, TRUE) = TRUE), 0)
       ) AS total_sum`,
    [cleanId]
  );
  const totalCount = Number(aggRes.rows[0]?.total_count ?? 0);
  const totalSum = Number(aggRes.rows[0]?.total_sum ?? 0);
  const avg = totalCount > 0 ? Math.round((totalSum / totalCount) * 10) / 10 : 0;
  await edgeQuery(
    `UPDATE aziende SET rating = $1, recensioni_count = $2 WHERE id::text = $3`,
    [avg, totalCount, cleanId]
  );
}

async function provisionArtisanProfileEdge(params: {
  schemaMeta: any;
  email: string;
  nome: string;
  telefono: string;
}): Promise<{ profileId: string; temporaryPassword: string } | { error: string; status: number }> {
  const cleanEmail = String(params.email || "").trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { error: "Inserisci un indirizzo email valido per generare le credenziali dell'artigiano.", status: 400 };
  }
  const temporaryPassword = generateTemporaryPassword(12);
  const passwordHash = hashPasswordCore(temporaryPassword);

  const existingProfileRes = await edgeQuery(
    `SELECT id, email, role FROM profili WHERE LOWER(email) = $1 LIMIT 1`,
    [cleanEmail]
  );
  const existingProfile = existingProfileRes.rows[0];
  if (existingProfile && String(existingProfile.role || "").toLowerCase() === "admin") {
    return { error: "Non è possibile associare o sovrascrivere un account amministratore.", status: 400 };
  }

  let profileId = "";
  if (existingProfile) {
    profileId = String(existingProfile.id);
    await edgeQuery(
      `UPDATE profili
       SET password_hash = $1,
           deve_cambiare_password = TRUE,
           name = CASE WHEN COALESCE(BTRIM(name), '') = '' THEN $2 ELSE name END,
           role = CASE WHEN role = 'privato' THEN 'azienda' ELSE role END,
           telefono = CASE WHEN COALESCE(BTRIM(telefono), '') = '' THEN $3 ELSE telefono END,
           suspended = FALSE
       WHERE id::text = $4`,
      [passwordHash, params.nome, params.telefono, profileId]
    );
  } else {
    profileId = adaptIdForColumn(params.schemaMeta, "profili", "id", null, { allowNull: false, generateIfEmpty: true })!;
    const createdAt = nowIsoCore();
    await edgeQuery(
      `INSERT INTO profili (id, email, password_hash, name, role, telefono, suspended, deve_cambiare_password, created_at)
       VALUES ($1, $2, $3, $4, 'azienda', $5, FALSE, TRUE, $6::timestamptz)`,
      [profileId, cleanEmail, passwordHash, params.nome, params.telefono, createdAt]
    );
  }

  return { profileId, temporaryPassword };
}

function getEdgeRequestOrigin(req: Request): string {
  const originHdr = String(req.headers.get("origin") || "").trim();
  if (originHdr) return resolveBaseAppOrigin(originHdr);
  try {
    return resolveBaseAppOrigin(new URL(req.url).origin);
  } catch {
    return resolveBaseAppOrigin("");
  }
}

// ---------- HTTP / COOKIES / JWT HELPERS ----------

function jsonRes(data: unknown, status = 200, extraHeaders?: Headers): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (!headers.has("Cache-Control")) {
    headers.set("Cache-Control", "no-store");
  }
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

const authedUserReqCache = new WeakMap<Request, Promise<ReturnType<typeof mapProfiloRow>>>();
const authedProfiloRowMap = new WeakMap<object, any>();
const authedAziendaCacheMap = new WeakMap<
  object,
  { rawRow: any; mapped: any; isSyntheticProfilo: boolean }
>();

async function getAuthedUser(req: Request, url: URL) {
  if (!isNeonConfiguredCore()) return null;
  const cached = authedUserReqCache.get(req);
  if (cached) return cached;
  const p = (async () => {
    const token = extractAuthToken(req, url);
    if (!token) return null;
    const payload = verifyJwt(token);
    if (!payload || (payload.type && payload.type !== "access") || !payload.sub) return null;
    try {
      const { rows } = await edgeQuery(
        `SELECT * FROM profili WHERE id::text = $1 LIMIT 1`,
        [String(payload.sub)]
      );
      if (!rows[0] || rows[0].suspended || rows[0].attivo === false || rows[0].active === false) return null;
      const mapped = mapProfiloRow(rows[0]);
      if (mapped) {
        const { password_hash: _dropPw, ...safeProfiloRow } = rows[0];
        authedProfiloRowMap.set(mapped, safeProfiloRow);
      }
      return mapped;
    } catch {
      return null;
    }
  })();
  authedUserReqCache.set(req, p);
  return p;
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
  const active = !Boolean(az.suspended) && az.attivo !== false;
  const planStr = String(az.plan || az.piano || "free").trim().toLowerCase() === "pro" || Boolean(az.is_premium) ? "pro" : "free";
  return {
    plan: planStr,
    pro_active: active,
    subscription_status: String(az.subscription_status || (planStr === "pro" ? "active" : "none")),
    trial: false,
    trial_days_left: 0,
    trial_ends_at: null,
  };
}

const ALLOWED_IMG_MIMES_EDGE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/x-png": "png",
  "image/webp": "webp",
};

function resolveImageMimeEdge(mime?: string, filename?: string): string | null {
  const cleanMime = String(mime || "").split(";")[0].trim().toLowerCase();
  if (ALLOWED_IMG_MIMES_EDGE[cleanMime]) {
    if (cleanMime === "image/jpg" || cleanMime === "image/pjpeg") return "image/jpeg";
    if (cleanMime === "image/x-png") return "image/png";
    return cleanMime;
  }
  const cleanName = String(filename || "").trim().toLowerCase();
  if (cleanName.endsWith(".jpg") || cleanName.endsWith(".jpeg")) return "image/jpeg";
  if (cleanName.endsWith(".png")) return "image/png";
  if (cleanName.endsWith(".webp")) return "image/webp";
  return null;
}

function matchesAziendaCategoryEdge(
  azCats: string[],
  reqCategoria: string,
  azSubcats: string[] = [],
  reqSubcategoria = ""
): boolean {
  const combinedAz = [...(azCats || []), ...(azSubcats || [])].map((c) => String(c || "").trim()).filter(Boolean);
  if (combinedAz.length === 0) return true;
  const reqTokens = [
    ...String(reqCategoria || "").split("|"),
    ...String(reqSubcategoria || "").split("|"),
  ]
    .map((s) => s.trim())
    .filter(Boolean);
  if (reqTokens.length === 0) return true;
  const allowed = new Set<string>(
    reqTokens.flatMap((tok) => expandCategorySynonymsServer(tok).map((x) => x.toLowerCase()))
  );
  for (const c of combinedAz) {
    const cl = c.toLowerCase();
    if (allowed.has(cl)) return true;
    const mapped = expandCategorySynonymsServer(c);
    if (mapped.some((m) => allowed.has(m.toLowerCase()))) return true;
  }
  return false;
}

const HERO_STATS_EDGE_TTL_MS = 5_000;
let heroStatsCacheEdge: { payload: any; expiresAt: number } | null = null;
function invalidateHeroStatsCacheEdge() {
  heroStatsCacheEdge = null;
}

async function fetchActiveAziendeAndProfiliEdge(dropOwner = true, heroSummaryOnly = false) {
  const aziendaCols = heroSummaryOnly ? AZIENDA_HERO_SUMMARY_COLUMNS : "*";
  const aziendeRows = await edgeQuery(
    `SELECT ${aziendaCols} FROM aziende WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE`
  )
    .then((r) => r.rows || [])
    .catch((err) => {
      if (isNeonQuotaErrorCore(err)) throw err;
      return edgeQuery(`SELECT ${aziendaCols} FROM aziende`)
        .then((r) => (r.rows || []).filter((x: any) => !Boolean(x.suspended) && x.attivo !== false))
        .catch((innerErr) => {
          if (isNeonQuotaErrorCore(innerErr)) throw innerErr;
          return [] as any[];
        });
    });

  // Fonte canonica pubblica: solo righe attive realmente presenti in public.aziende.
  // Non effettuiamo più il merge con public.profili per evitare di riportare online
  // aziende già eliminate da public.aziende (es. profili orfani con role='azienda').
  return (aziendeRows || [])
    .filter((r: any) => r && !Boolean(r.suspended) && r.attivo !== false)
    .map((r: any) => mapAziendaRow(r, dropOwner))
    .filter(Boolean);
}

async function resolveAziendaForUserEdge(
  user: { id: string; email?: string; name?: string; role?: string; telefono?: string } | null,
  opts?: { skipProfiliFallback?: boolean }
) {
  if (!user || !isNeonConfiguredCore()) {
    return { rawRow: null as any, mapped: null as any, isSyntheticProfilo: false };
  }
  if (!opts?.skipProfiliFallback && typeof user === "object") {
    const memo = authedAziendaCacheMap.get(user);
    if (memo) return memo;
  }

  const cleanEmail = String(user.email || "").trim().toLowerCase();
  const combined = await edgeQuery(
    `SELECT * FROM aziende
     WHERE owner_id::text = $1 OR ($2 <> '' AND LOWER(COALESCE(email, '')) = $2)
     ORDER BY (CASE WHEN owner_id::text = $1 THEN 0 ELSE 1 END), created_at DESC
     LIMIT 1`,
    [user.id, cleanEmail]
  ).catch(() => ({ rows: [] as any[] }));

  if (combined.rows[0]) {
    const row = combined.rows[0];
    if (!row.owner_id || String(row.owner_id).trim() === "") {
      await edgeQuery(
        `UPDATE aziende SET owner_id = $1, is_claimed = TRUE WHERE id::text = $2`,
        [user.id, String(row.id)]
      ).catch(() => {});
      row.owner_id = user.id;
      row.is_claimed = true;
    }
    const result = { rawRow: row, mapped: mapAziendaRow(row, false), isSyntheticProfilo: false };
    if (typeof user === "object") authedAziendaCacheMap.set(user, result);
    return result;
  }

  if (!opts?.skipProfiliFallback && user.role === "azienda") {
    let profiloRow = typeof user === "object" ? authedProfiloRowMap.get(user) : null;
    if (!profiloRow) {
      const pRes = await edgeQuery(`SELECT * FROM profili WHERE id::text = $1 LIMIT 1`, [user.id]).catch(() => ({
        rows: [] as any[],
      }));
      profiloRow = pRes.rows[0] || {
        id: user.id,
        email: cleanEmail,
        name: user.name || "",
        role: "azienda",
        telefono: user.telefono || "",
        suspended: false,
        created_at: nowIsoCore(),
      };
    }
    if (profiloRow) {
      const mapped = mapProfiloToAziendaFallback(profiloRow, false);
      if (mapped) {
        const result = { rawRow: profiloRow, mapped, isSyntheticProfilo: true };
        if (typeof user === "object") authedAziendaCacheMap.set(user, result);
        return result;
      }
    }
  }
  const empty = { rawRow: null as any, mapped: null as any, isSyntheticProfilo: false };
  if (!opts?.skipProfiliFallback && typeof user === "object") {
    authedAziendaCacheMap.set(user, empty);
  }
  return empty;
}

async function ensureRealAziendaRowForUserEdge(
  user: { id: string; email?: string; name?: string; role?: string; telefono?: string },
  schemaMeta?: NeonSchemaMeta | null
) {
  const resolved = await resolveAziendaForUserEdge(user);
  if (resolved.rawRow && !resolved.isSyntheticProfilo) {
    return resolved.rawRow;
  }
  if (!resolved.isSyntheticProfilo || !resolved.mapped) {
    return null;
  }
  const s = resolved.mapped;
  const cleanEmail = String(s.email || user.email || "").trim().toLowerCase();
  try {
    const meta = schemaMeta ?? (await getEdgeSchemaMeta());
    const azId = adaptIdForColumn(meta, "aziende", "id", undefined, { allowNull: false, generateIfEmpty: true }) || newUuidOrHex();
    const ownerVal = adaptIdForColumn(meta, "aziende", "owner_id", user.id, { allowNull: false }) ?? user.id;
    const catParam = adaptArrayForColumn(meta, "aziende", "categorie", Array.isArray(s.categorie) ? s.categorie : []);
    const subParam = adaptArrayForColumn(meta, "aziende", "sottocategorie", Array.isArray(s.sottocategorie) ? s.sottocategorie : []);
    const zoneParam = adaptArrayForColumn(meta, "aziende", "zone", Array.isArray(s.zone) ? s.zone : []);
    const inserted = await edgeQuery(
      `INSERT INTO aziende (
         id, owner_id, nome, email, telefono, descrizione, categorie, sottocategorie, zone,
         created_by_admin, is_claimed, verified, verificato, verificata, is_verified,
         verification_status, verified_at, piano, plan, is_premium, subscription_status,
         founder50, attivo, suspended, created_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7${catParam.cast}, $8${subParam.cast}, $9${zoneParam.cast},
         FALSE, TRUE, FALSE, FALSE, FALSE, FALSE,
         'pending', NULL, 'free', 'free', FALSE, 'none',
         FALSE, TRUE, FALSE, $10::timestamptz
       ) RETURNING *`,
      [
        azId,
        ownerVal,
        s.nome || user.name || "Azienda",
        cleanEmail,
        s.telefono || user.telefono || "",
        s.descrizione || "",
        catParam.value,
        subParam.value,
        zoneParam.value,
        nowIsoCore(),
      ]
    );
    if (inserted.rows[0] && typeof user === "object") {
      authedAziendaCacheMap.set(user, {
        rawRow: inserted.rows[0],
        mapped: mapAziendaRow(inserted.rows[0], false),
        isSyntheticProfilo: false,
      });
    }
    return inserted.rows[0] || null;
  } catch {
    const existing = await edgeQuery(
      `SELECT * FROM aziende
       WHERE owner_id::text = $1 OR ($2 <> '' AND LOWER(COALESCE(email, '')) = $2)
       ORDER BY (CASE WHEN owner_id::text = $1 THEN 0 ELSE 1 END), created_at DESC
       LIMIT 1`,
      [String(user.id || "").trim(), cleanEmail]
    ).catch(() => ({ rows: [] as any[] }));
    const row = existing.rows[0] || null;
    if (row && typeof user === "object") {
      authedAziendaCacheMap.set(user, {
        rawRow: row,
        mapped: mapAziendaRow(row, false),
        isSyntheticProfilo: false,
      });
    }
    return row;
  }
}

async function resolveOwnedMercatinoScopeEdge(
  user: { id: string; email?: string; name?: string; role?: string; telefono?: string },
  schemaMeta?: NeonSchemaMeta | null
): Promise<{ ownerIds: string[]; aziendaIds: string[] }> {
  const ownerSet = new Set<string>();
  const rawUserId = String(user?.id || "").trim();
  if (rawUserId) {
    ownerSet.add(rawUserId);
    const adaptedOwner = adaptIdForColumn(schemaMeta ?? null, "mercatino", "owner_id", rawUserId, { allowNull: true });
    if (adaptedOwner) ownerSet.add(adaptedOwner);
  }

  const aziendaSet = new Set<string>();
  if (user?.role === "azienda" || user?.role === "admin") {
    try {
      const resolved = await resolveAziendaForUserEdge(user);
      if (resolved?.mapped && !resolved.isSyntheticProfilo && resolved.mapped.id) {
        const azId = String(resolved.mapped.id).trim();
        if (azId) {
          aziendaSet.add(azId);
          const adaptedAz = adaptIdForColumn(schemaMeta ?? null, "mercatino", "azienda_id", azId, { allowNull: true });
          if (adaptedAz) aziendaSet.add(adaptedAz);
        }
      }
    } catch {
      // ignora fallback risoluzione azienda
    }
  }

  return {
    ownerIds: Array.from(ownerSet),
    aziendaIds: Array.from(aziendaSet),
  };
}

function isMercatinoRowOwnedEdge(
  row: any,
  user: { id: string; role?: string },
  scope: { ownerIds: string[]; aziendaIds: string[] }
): boolean {
  if (!row || !user) return false;
  if (user.role === "admin") return true;
  const rowOwner = String(row.owner_id || "").trim();
  if (rowOwner && scope.ownerIds.includes(rowOwner)) return true;
  const rowAz = String(row.azienda_id || "").trim();
  if (user.role === "azienda" && rowAz && scope.aziendaIds.includes(rowAz)) return true;
  return false;
}

function calcolaTotaleEdge(prezzo: number | null | undefined, unita: string, giorni: number): number {
  const p = Number(prezzo);
  if (!Number.isFinite(p) || p <= 0) return 0;
  if (unita === "ora") return Math.round(p * giorni * 8 * 100) / 100;
  if (unita === "settimana") return Math.round(p * Math.ceil(giorni / 7) * 100) / 100;
  if (unita === "mese") return Math.round(p * Math.ceil(giorni / 30) * 100) / 100;
  return Math.round(p * giorni * 100) / 100;
}

function calcolaCaparraEdge(totale: number): number {
  return Math.round(Math.max(10, totale * 0.2) * 100) / 100;
}

async function storeFileBlobEdge(
  ownerId: string,
  prefix: string,
  bytes: Uint8Array,
  mimeType: string,
  filename: string,
  isPublic = true
) {
  const normalizedMime = resolveImageMimeEdge(mimeType, filename) || "image/jpeg";
  const ext = ALLOWED_IMG_MIMES_EDGE[normalizedMime] || "jpg";
  const id = crypto.randomBytes(12).toString("hex");
  const path = `casalavoripro/${prefix}/${id}.${ext}`;
  const created_at = nowIsoCore();
  const base64 = Buffer.from(bytes).toString("base64");
  await edgeQuery(
    `INSERT INTO file_blobs (path, owner_id, content_type, filename, data_base64, size_bytes, is_public, is_deleted, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8::timestamptz)
     ON CONFLICT (path) DO UPDATE SET
       content_type = EXCLUDED.content_type,
       filename = EXCLUDED.filename,
       data_base64 = EXCLUDED.data_base64,
       size_bytes = EXCLUDED.size_bytes,
       is_public = EXCLUDED.is_public,
       is_deleted = FALSE`,
    [path, ownerId, normalizedMime, filename || `foto.${ext}`, base64, bytes.byteLength, isPublic, created_at]
  );
  return { id, path, filename: filename || `foto.${ext}`, created_at };
}

async function markFileDeletedEdge(filePath: string) {
  const raw = String(filePath || "").trim();
  if (!raw) return;
  const cleanPath = raw.replace(/^\/?api\/files\//i, "").trim();
  if (!cleanPath) return;
  await edgeQuery(`UPDATE file_blobs SET is_deleted = TRUE WHERE path = $1`, [cleanPath]).catch(() => {});
}

async function storeFileBlobsBatchEdge(
  ownerId: string,
  items: Array<{ prefix: string; bytes: Uint8Array; mimeType: string; filename: string; isPublic?: boolean }>
) {
  if (items.length === 0) return [];
  const created_at = nowIsoCore();
  const entries: Array<{ id: string; path: string; filename: string; created_at: string }> = [];
  const placeholders: string[] = [];
  const params: any[] = [];
  let idx = 1;
  for (const item of items) {
    const normalizedMime = resolveImageMimeEdge(item.mimeType, item.filename) || "image/jpeg";
    const ext = ALLOWED_IMG_MIMES_EDGE[normalizedMime] || "jpg";
    const id = crypto.randomBytes(12).toString("hex");
    const path = `casalavoripro/${item.prefix}/${id}.${ext}`;
    const fname = item.filename || `foto.${ext}`;
    const base64 = Buffer.from(item.bytes).toString("base64");
    entries.push({ id, path, filename: fname, created_at });
    placeholders.push(
      `($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, FALSE, $${idx++}::timestamptz)`
    );
    params.push(path, ownerId, normalizedMime, fname, base64, item.bytes.byteLength, item.isPublic !== false, created_at);
  }
  await edgeQuery(
    `INSERT INTO file_blobs (path, owner_id, content_type, filename, data_base64, size_bytes, is_public, is_deleted, created_at)
     VALUES ${placeholders.join(", ")}
     ON CONFLICT (path) DO UPDATE SET
       content_type = EXCLUDED.content_type,
       filename = EXCLUDED.filename,
       data_base64 = EXCLUDED.data_base64,
       size_bytes = EXCLUDED.size_bytes,
       is_public = EXCLUDED.is_public,
       is_deleted = FALSE`,
    params
  );
  return entries;
}

async function externalizeImageDataUrlEdge(
  rawUrl: string | null | undefined,
  prefix: string,
  ownerId = "admin",
  fallbackFilename = "immagine.webp"
): Promise<string | null> {
  const clean = String(rawUrl || "").trim();
  if (!clean) return null;
  const parsed = parseImageDataUrlCore(clean);
  if (!parsed) return clean;
  try {
    const ext = ALLOWED_IMG_MIMES_EDGE[parsed.mime] || parsed.ext || "webp";
    const bytes = Uint8Array.from(Buffer.from(parsed.base64, "base64"));
    const entries = await storeFileBlobsBatchEdge(ownerId, [
      {
        prefix,
        bytes,
        mimeType: parsed.mime,
        filename: fallbackFilename.endsWith(`.${ext}`) ? fallbackFilename : `${fallbackFilename}.${ext}`,
        isPublic: true,
      },
    ]);
    return entries[0]?.path ? `/api/files/${entries[0].path}` : clean;
  } catch {
    return clean;
  }
}

async function externalizeFotoArrayEdge(
  rawFoto: unknown,
  prefix: string,
  ownerId = "admin"
): Promise<Array<{ id: string; path: string; filename: string }>> {
  const arr = normalizeJsonb(rawFoto, [], "foto") as Array<any>;
  const out: Array<{ id: string; path: string; filename: string }> = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    const rawPath = typeof item === "string" ? item : String(item?.path || item?.url || "").trim();
    if (!rawPath) continue;
    const fname = typeof item === "object" && item?.filename ? String(item.filename) : `foto-${i + 1}.webp`;
    const resolved = await externalizeImageDataUrlEdge(rawPath, prefix, ownerId, fname);
    if (!resolved) continue;
    out.push({
      id: typeof item === "object" && item?.id ? String(item.id) : `foto-${i + 1}`,
      path: resolved,
      filename: fname,
    });
  }
  return out;
}

async function findDuplicateMercatinoEdge(params: {
  titolo: string;
  aziendaId?: string | null;
  ownerId?: string | null;
  venditorePrivato?: boolean;
  excludeId?: string | null;
}) {
  const key = normalizeDuplicateTitleKeyCore(params.titolo);
  if (!key) return null;
  const excludeId = params.excludeId ? String(params.excludeId).trim() : "";

  if (params.venditorePrivato) {
    if (!params.ownerId) return null;
    const { rows } = await edgeQuery(
      `SELECT id, titolo FROM mercatino WHERE venditore_privato = TRUE AND owner_id::text = $1`,
      [String(params.ownerId)]
    );
    return (
      rows.find(
        (r: any) =>
          (!excludeId || String(r.id) !== excludeId) &&
          normalizeDuplicateTitleKeyCore(String(r.titolo || "")) === key
      ) || null
    );
  }

  const azId = params.aziendaId ? String(params.aziendaId).trim() : "";
  const ownerId = params.ownerId ? String(params.ownerId).trim() : "";
  if (!azId && !ownerId) return null;

  const { rows } = await edgeQuery(
    `SELECT id, titolo FROM mercatino
     WHERE ($1 <> '' AND azienda_id::text = $1)
        OR ($2 <> '' AND COALESCE(venditore_privato, FALSE) = FALSE AND owner_id::text = $2)`,
    [azId, ownerId]
  );
  const foundMerc = rows.find(
    (r: any) =>
      (!excludeId || String(r.id) !== excludeId) &&
      normalizeDuplicateTitleKeyCore(String(r.titolo || "")) === key
  );
  if (foundMerc) return foundMerc;

  if (azId) {
    const pmRows = await edgeQuery(
      `SELECT id, titolo FROM prodotti_marketplace WHERE azienda_id::text = $1`,
      [azId]
    ).catch(() => ({ rows: [] as any[] }));
    const foundPm = pmRows.rows.find(
      (r: any) =>
        (!excludeId || `pm-${r.id}` !== excludeId) &&
        normalizeDuplicateTitleKeyCore(String(r.titolo || "")) === key
    );
    if (foundPm) return { id: `pm-${foundPm.id}`, titolo: foundPm.titolo };
  }
  return null;
}

async function getNotificheRecipientMetaEdge(): Promise<{ hasUtenteId: boolean; recipientExpr: string }> {
  const meta = await getEdgeSchemaMeta().catch(() => null);
  const hasUtenteId = Boolean(meta?.notifiche?.utente_id);
  return {
    hasUtenteId,
    recipientExpr: hasUtenteId ? "COALESCE(NULLIF(BTRIM(user_id::text), ''), utente_id::text)" : "user_id::text",
  };
}

async function notifyEdge(userId: string, titolo: string, testo: string, link = "") {
  const cleanUserId = String(userId || "").trim();
  const cleanTitolo = String(titolo || "").trim();
  const cleanTesto = String(testo || "").trim();
  if (!cleanUserId) return;
  try {
    const { hasUtenteId, recipientExpr } = await getNotificheRecipientMetaEdge();
    const dedupeMode = getNotificationDedupeModeCore(cleanTitolo);
    if (dedupeMode === "permanent") {
      const dupRes = await edgeQuery(
        `SELECT 1 FROM notifiche
         WHERE ${recipientExpr} = $1 AND LOWER(BTRIM(COALESCE(titolo, ''))) = LOWER(BTRIM($2))
         LIMIT 1`,
        [cleanUserId, cleanTitolo]
      );
      if (dupRes.rows.length > 0) return;
    } else if (dedupeMode === "by_text") {
      const dupRes = await edgeQuery(
        `SELECT 1 FROM notifiche
         WHERE ${recipientExpr} = $1
           AND LOWER(BTRIM(COALESCE(titolo, ''))) = LOWER(BTRIM($2))
           AND LOWER(BTRIM(COALESCE(testo, ''))) = LOWER(BTRIM($3))
         LIMIT 1`,
        [cleanUserId, cleanTitolo, cleanTesto]
      );
      if (dupRes.rows.length > 0) return;
    }
    if (hasUtenteId) {
      await edgeQuery(
        `INSERT INTO notifiche (id, user_id, utente_id, titolo, testo, link, letto, created_at)
         VALUES ($1, $2, $2, $3, $4, $5, FALSE, NOW())`,
        [newUuidOrHex(), cleanUserId, cleanTitolo, cleanTesto, link]
      );
    } else {
      await edgeQuery(
        `INSERT INTO notifiche (id, user_id, titolo, testo, link, letto, created_at)
         VALUES ($1, $2, $3, $4, $5, FALSE, NOW())`,
        [newUuidOrHex(), cleanUserId, cleanTitolo, cleanTesto, link]
      );
    }
  } catch {
    // Non bloccare il flusso chiamante se la notifica fallisce
  }
}

async function notifyManyEdge(userIds: string[], titolo: string, testo: string, link = "") {
  const cleanTitolo = String(titolo || "").trim();
  const cleanTesto = String(testo || "").trim();
  let uniqueIds = Array.from(new Set(userIds.map((u) => String(u || "").trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const { hasUtenteId, recipientExpr } = await getNotificheRecipientMetaEdge();
  const dedupeMode = getNotificationDedupeModeCore(cleanTitolo);
  if (dedupeMode) {
    try {
      const dupQuery =
        dedupeMode === "permanent"
          ? edgeQuery(
              `SELECT DISTINCT ${recipientExpr} AS uid FROM notifiche
               WHERE ${recipientExpr} = ANY($1::text[])
                 AND LOWER(BTRIM(COALESCE(titolo, ''))) = LOWER(BTRIM($2))`,
              [uniqueIds, cleanTitolo]
            )
          : edgeQuery(
              `SELECT DISTINCT ${recipientExpr} AS uid FROM notifiche
               WHERE ${recipientExpr} = ANY($1::text[])
                 AND LOWER(BTRIM(COALESCE(titolo, ''))) = LOWER(BTRIM($2))
                 AND LOWER(BTRIM(COALESCE(testo, ''))) = LOWER(BTRIM($3))`,
              [uniqueIds, cleanTitolo, cleanTesto]
            );
      const dupRes = await dupQuery;
      const alreadyNotified = new Set(dupRes.rows.map((r: any) => String(r?.uid || "").trim()).filter(Boolean));
      uniqueIds = uniqueIds.filter((uid) => !alreadyNotified.has(uid));
      if (uniqueIds.length === 0) return;
    } catch {
      // Procedi comunque se la verifica deduplica non riesce
    }
  }

  const CHUNK_SIZE = 100;
  for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
    const placeholders: string[] = [];
    const params: any[] = [];
    let idx = 1;
    for (const uid of chunk) {
      if (hasUtenteId) {
        placeholders.push(`($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, FALSE, NOW())`);
        params.push(newUuidOrHex(), uid, uid, cleanTitolo, cleanTesto, link);
      } else {
        placeholders.push(`($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, FALSE, NOW())`);
        params.push(newUuidOrHex(), uid, cleanTitolo, cleanTesto, link);
      }
    }
    await edgeQuery(
      hasUtenteId
        ? `INSERT INTO notifiche (id, user_id, utente_id, titolo, testo, link, letto, created_at)
           VALUES ${placeholders.join(", ")}`
        : `INSERT INTO notifiche (id, user_id, titolo, testo, link, letto, created_at)
           VALUES ${placeholders.join(", ")}`,
      params
    ).catch(() => {});
  }
}

async function insertPreventivoFromRichiestaEdge(input: {
  richiesta_id?: string | null;
  utente_id?: string | null;
  azienda_id?: string | null;
  titolo?: string | null;
  client_name?: string | null;
  categoria?: string | null;
  sottocategoria?: string | null;
  zona?: string | null;
  comune?: string | null;
  provincia?: string | null;
  budget?: unknown;
  descrizione?: string | null;
  foto?: unknown;
}) {
  if (!isNeonConfiguredCore()) return;
  try {
    const colRes = await edgeQuery(
      `SELECT column_name, data_type, udt_name, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'preventivi'`
    );
    const cols = new Map<string, { dataType: string; udtName: string; hasDefault: boolean }>();
    for (const r of colRes.rows) {
      const name = String(r?.column_name || "").trim().toLowerCase();
      if (!name) continue;
      cols.set(name, {
        dataType: String(r?.data_type || "").toLowerCase(),
        udtName: String(r?.udt_name || "").toLowerCase(),
        hasDefault: r?.column_default !== null && r?.column_default !== undefined,
      });
    }
    if (cols.size === 0) {
      console.warn("[preventivi] tabella public.preventivi non trovata; sincronizzazione saltata.");
      return;
    }

    const mapped = buildPreventivoFromRichiestaCore(input);

    const execInsert = async (clienteVal: string | null, aziendaVal: string | null) => {
      const entries: Array<[string, string, unknown]> = [];
      const idMeta = cols.get("id");
      if (idMeta && !idMeta.hasDefault) {
        const nextId = isValidUuid(input.richiesta_id) ? String(input.richiesta_id).trim() : newUuidOrHex();
        entries.push(["id", idMeta.udtName === "uuid" ? "::uuid" : "", nextId]);
      }
      if (cols.has("oggetto")) {
        entries.push(["oggetto", "", mapped.oggetto]);
      }
      const clienteMeta = cols.get("cliente_id");
      if (clienteMeta) {
        const safeCliente = clienteVal && isValidUuid(clienteVal) ? clienteVal : null;
        entries.push(["cliente_id", clienteMeta.udtName === "uuid" ? "::uuid" : "", safeCliente]);
      }
      const azMeta = cols.get("azienda_id");
      if (azMeta) {
        const safeAz =
          aziendaVal && (azMeta.udtName !== "uuid" || isValidUuid(aziendaVal)) ? aziendaVal : null;
        entries.push(["azienda_id", azMeta.udtName === "uuid" ? "::uuid" : "", safeAz]);
      }
      const dettagliMeta = cols.get("dettagli");
      if (dettagliMeta) {
        const isJson =
          dettagliMeta.udtName === "jsonb" ||
          dettagliMeta.udtName === "json" ||
          dettagliMeta.dataType.includes("json");
        entries.push(["dettagli", isJson ? "::jsonb" : "", JSON.stringify(mapped.dettagli)]);
      }
      const totaleMeta = cols.get("totale");
      if (totaleMeta) {
        const isNum =
          totaleMeta.dataType.includes("numeric") ||
          totaleMeta.dataType.includes("double") ||
          totaleMeta.dataType.includes("real") ||
          totaleMeta.dataType.includes("integer");
        entries.push(["totale", isNum ? "::numeric" : "", mapped.totale]);
      }
      if (cols.has("stato")) {
        entries.push(["stato", "", mapped.stato]);
      }
      const createdMeta = cols.get("created_at");
      if (createdMeta && !createdMeta.hasDefault) {
        entries.push(["created_at", "::timestamptz", nowIsoCore()]);
      }
      if (entries.length === 0) return;

      const colSql = entries.map(([col]) => col).join(", ");
      const valSql = entries.map(([, cast], idx) => `$${idx + 1}${cast}`).join(", ");
      await edgeQuery(
        `INSERT INTO public.preventivi (${colSql}) VALUES (${valSql})`,
        entries.map(([, , val]) => val)
      );
    };

    try {
      await execInsert(mapped.cliente_id, mapped.azienda_id);
    } catch (firstErr: any) {
      const code = String(firstErr?.code || firstErr?.pgCode || firstErr?.sourceError?.code || "").toUpperCase();
      const msg = String(firstErr?.message || "").toLowerCase();
      if (code === "23503" || code === "22P02") {
        const dropCliente = msg.includes("cliente");
        await execInsert(dropCliente ? null : mapped.cliente_id, null);
      } else {
        throw firstErr;
      }
    }
  } catch (err: any) {
    console.warn("[preventivi] sincronizzazione da richieste non riuscita:", sanitizePgError(err, "errore DB"));
  }
}

async function upsertPreventivoFromRispostaEdge(input: {
  richiesta_id: string;
  risposta_id: string;
  azienda_id: string;
  azienda_nome: string;
  cliente_id: string;
  titolo: string;
  categoria?: string;
  sottocategoria?: string;
  zona?: string;
  client_name?: string;
  descrizione?: string;
  foto?: unknown;
  budget?: unknown;
  prezzo: number;
  durata_giorni: number;
  messaggio: string;
}) {
  if (!isNeonConfiguredCore()) return;
  try {
    const colRes = await edgeQuery(
      `SELECT column_name, data_type, udt_name, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'preventivi'`
    );
    const cols = new Map<string, { dataType: string; udtName: string; hasDefault: boolean }>();
    for (const r of colRes.rows) {
      const name = String(r?.column_name || "").trim().toLowerCase();
      if (!name) continue;
      cols.set(name, {
        dataType: String(r?.data_type || "").toLowerCase(),
        udtName: String(r?.udt_name || "").toLowerCase(),
        hasDefault: r?.column_default !== null && r?.column_default !== undefined,
      });
    }
    if (cols.size === 0) return;

    const loc = parseZonaComuneProvinciaCore(input.zona);
    const dettagliObj = {
      richiesta_id: input.richiesta_id,
      risposta_id: input.risposta_id,
      azienda_nome: input.azienda_nome,
      categoria: String(input.categoria || "").trim(),
      sottocategoria: String(input.sottocategoria || "").trim(),
      comune: loc.comune,
      provincia: loc.provincia,
      zona: loc.zona,
      budget: input.budget === null || input.budget === undefined ? "" : String(input.budget).trim(),
      client_name: String(input.client_name || "").trim(),
      descrizione: String(input.descrizione || "").trim(),
      foto: Array.isArray(input.foto) ? input.foto : [],
      durata_giorni: input.durata_giorni,
      messaggio: input.messaggio,
    };
    const safeCliente = isValidUuid(input.cliente_id) ? input.cliente_id.trim() : null;
    const oggetto = String(input.titolo || "Preventivo").trim().slice(0, 240);
    const azMeta = cols.get("azienda_id");
    const isJsonDettagli = (() => {
      const dm = cols.get("dettagli");
      return Boolean(dm && (dm.udtName === "jsonb" || dm.udtName === "json" || dm.dataType.includes("json")));
    })();
    const isNumTotale = (() => {
      const tm = cols.get("totale");
      return Boolean(
        tm &&
          (tm.dataType.includes("numeric") ||
            tm.dataType.includes("double") ||
            tm.dataType.includes("real") ||
            tm.dataType.includes("integer"))
      );
    })();

    let existingId: string | null = null;
    let existingDettagli: Record<string, any> = {};
    if (cols.has("id") && isJsonDettagli) {
      const lookupRes = await edgeQuery(
        `SELECT id::text AS id, dettagli, ${cols.has("azienda_id") ? "azienda_id::text AS azienda_id" : "NULL::text AS azienda_id"}
         FROM public.preventivi
         WHERE dettagli->>'richiesta_id' = $1
         ${cols.has("azienda_id") ? "AND (azienda_id::text = $2 OR azienda_id IS NULL)" : ""}
         ORDER BY ${cols.has("azienda_id") ? "(azienda_id::text = $2) DESC," : ""} id DESC
         LIMIT 1`,
        cols.has("azienda_id") ? [input.richiesta_id, input.azienda_id] : [input.richiesta_id]
      ).catch(() => ({ rows: [] as any[] }));
      if (lookupRes.rows[0]?.id) {
        existingId = String(lookupRes.rows[0].id);
        const parsedPrev = normalizeJsonb(lookupRes.rows[0].dettagli, {}, "object");
        if (parsedPrev && typeof parsedPrev === "object" && !Array.isArray(parsedPrev)) {
          existingDettagli = parsedPrev as Record<string, any>;
        }
      }
    }
    const mergedDettagli = { ...existingDettagli, ...dettagliObj };

    const execSave = async (clienteVal: string | null, aziendaVal: string | null) => {
      if (existingId && cols.has("id")) {
        const sets: string[] = [];
        const params: unknown[] = [];
        let idx = 1;
        if (cols.has("oggetto")) {
          sets.push(`oggetto = $${idx++}`);
          params.push(oggetto);
        }
        const cm = cols.get("cliente_id");
        if (cm) {
          sets.push(`cliente_id = $${idx++}${cm.udtName === "uuid" ? "::uuid" : ""}`);
          params.push(clienteVal && isValidUuid(clienteVal) ? clienteVal : null);
        }
        if (azMeta) {
          sets.push(`azienda_id = $${idx++}${azMeta.udtName === "uuid" ? "::uuid" : ""}`);
          params.push(aziendaVal && (azMeta.udtName !== "uuid" || isValidUuid(aziendaVal)) ? aziendaVal : null);
        }
        if (cols.has("dettagli")) {
          sets.push(`dettagli = $${idx++}${isJsonDettagli ? "::jsonb" : ""}`);
          params.push(JSON.stringify(mergedDettagli));
        }
        if (cols.has("totale")) {
          sets.push(`totale = $${idx++}${isNumTotale ? "::numeric" : ""}`);
          params.push(input.prezzo);
        }
        if (cols.has("stato")) {
          sets.push(`stato = $${idx++}`);
          params.push("inviato");
        }
        if (cols.has("updated_at")) {
          sets.push(`updated_at = NOW()`);
        }
        if (sets.length === 0) return;
        params.push(existingId);
        await edgeQuery(`UPDATE public.preventivi SET ${sets.join(", ")} WHERE id::text = $${idx}`, params);
        return;
      }

      const entries: Array<[string, string, unknown]> = [];
      const idMeta = cols.get("id");
      if (idMeta && !idMeta.hasDefault) {
        entries.push(["id", idMeta.udtName === "uuid" ? "::uuid" : "", newUuidOrHex()]);
      }
      if (cols.has("oggetto")) entries.push(["oggetto", "", oggetto]);
      const cm = cols.get("cliente_id");
      if (cm) {
        entries.push(["cliente_id", cm.udtName === "uuid" ? "::uuid" : "", clienteVal && isValidUuid(clienteVal) ? clienteVal : null]);
      }
      if (azMeta) {
        entries.push([
          "azienda_id",
          azMeta.udtName === "uuid" ? "::uuid" : "",
          aziendaVal && (azMeta.udtName !== "uuid" || isValidUuid(aziendaVal)) ? aziendaVal : null,
        ]);
      }
      if (cols.has("dettagli")) {
        entries.push(["dettagli", isJsonDettagli ? "::jsonb" : "", JSON.stringify(mergedDettagli)]);
      }
      if (cols.has("totale")) {
        entries.push(["totale", isNumTotale ? "::numeric" : "", input.prezzo]);
      }
      if (cols.has("stato")) entries.push(["stato", "", "inviato"]);
      const createdMeta = cols.get("created_at");
      if (createdMeta && !createdMeta.hasDefault) {
        entries.push(["created_at", "::timestamptz", nowIsoCore()]);
      }
      if (entries.length === 0) return;
      const colSql = entries.map(([col]) => col).join(", ");
      const valSql = entries.map(([, cast], i) => `$${i + 1}${cast}`).join(", ");
      await edgeQuery(`INSERT INTO public.preventivi (${colSql}) VALUES (${valSql})`, entries.map(([, , v]) => v));
    };

    try {
      await execSave(safeCliente, input.azienda_id);
    } catch (firstErr: any) {
      const code = String(firstErr?.code || firstErr?.pgCode || firstErr?.sourceError?.code || "").toUpperCase();
      const msg = String(firstErr?.message || "").toLowerCase();
      if (code === "23503" || code === "22P02") {
        await execSave(msg.includes("cliente") ? null : safeCliente, null);
      } else {
        throw firstErr;
      }
    }
  } catch (err: any) {
    console.warn("[preventivi] aggiornamento da risposta non riuscito:", sanitizePgError(err, "errore DB"));
  }
}

async function insertCompanyReviewsBatchEdge(
  schemaMeta: any,
  aziendaId: string,
  aziendaNome: string,
  reviews: Array<{
    author_name: string;
    author_meta: string | null;
    avatar_url: string | null;
    rating: number;
    comment: string;
    positiva: string | null;
    location: string | null;
    service_category: string | null;
    period_label: string | null;
    source?: string;
    is_active: boolean;
    created_at: string;
  }>
) {
  if (reviews.length === 0) return [];
  const useAutoReviewId = isIntegerColumn(schemaMeta, "company_reviews", "id");
  const hasSourceCol = Boolean(schemaMeta?.company_reviews?.source);
  const insertedRows: any[] = [];
  const CHUNK_SIZE = 50;
  const colsArr = [
    ...(useAutoReviewId ? [] : ["id"]),
    "azienda_id",
    "azienda_nome",
    "author_name",
    "author_meta",
    "avatar_url",
    "rating",
    "comment",
    "positiva",
    "location",
    "service_category",
    "period_label",
    ...(hasSourceCol ? ["source"] : []),
    "is_active",
    "created_at",
  ];
  const cols = colsArr.join(", ");
  for (let i = 0; i < reviews.length; i += CHUNK_SIZE) {
    const chunk = reviews.slice(i, i + CHUNK_SIZE);
    const placeholders: string[] = [];
    const params: any[] = [];
    let idx = 1;
    for (const rev of chunk) {
      const revSource = String(rev.source || "google").trim().toLowerCase() || "google";
      const safeAvatar = revSource === "google" ? null : rev.avatar_url;
      const rowVals: any[] = [
        ...(useAutoReviewId ? [] : [newUuidOrHex()]),
        aziendaId,
        aziendaNome,
        rev.author_name,
        rev.author_meta,
        safeAvatar,
        rev.rating,
        rev.comment,
        rev.positiva,
        rev.location,
        rev.service_category,
        rev.period_label,
        ...(hasSourceCol ? [revSource] : []),
        rev.is_active,
        rev.created_at,
      ];
      const ph = rowVals.map((_, pos) => {
        const cur = idx++;
        return pos === rowVals.length - 1 ? `$${cur}::timestamptz` : `$${cur}`;
      });
      placeholders.push(`(${ph.join(", ")})`);
      params.push(...rowVals);
    }
    const res = await edgeQuery(
      `INSERT INTO company_reviews (${cols}) VALUES ${placeholders.join(", ")} RETURNING *`,
      params
    );
    insertedRows.push(...res.rows);
  }
  return insertedRows;
}

async function extractUploadedFilesEdge(formData: FormData, fieldNames: string[] = ["files", "file"]) {
  const out: Array<{ bytes: Uint8Array; mime: string; name: string; size: number }> = [];
  for (const field of fieldNames) {
    for (const val of formData.getAll(field)) {
      if (val && typeof val === "object" && "arrayBuffer" in val && typeof (val as any).arrayBuffer === "function") {
        const f = val as File;
        const buf = new Uint8Array(await f.arrayBuffer());
        out.push({
          bytes: buf,
          mime: f.type || "",
          name: f.name || "foto.jpg",
          size: buf.byteLength,
        });
      }
    }
  }
  return out;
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

function normalizeHostValue(h: string): string {
  return String(h || "")
    .trim()
    .toLowerCase()
    .replace(/:(80|443)$/, "");
}

function checkSameOriginMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return true;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = normalizeHostValue(new URL(origin).host);
    const candidates = new Set<string>();
    const urlHost = normalizeHostValue(new URL(req.url).host);
    if (urlHost) candidates.add(urlHost);
    const hdrHost = normalizeHostValue(req.headers.get("host") || "");
    if (hdrHost) candidates.add(hdrHost);
    const xfh = req.headers.get("x-forwarded-host") || "";
    for (const part of xfh.split(",")) {
      const cleaned = normalizeHostValue(part);
      if (cleaned) candidates.add(cleaned);
    }
    return candidates.has(originHost);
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
  const rawSubPath = (url.pathname.replace(/^\/api(?=\/|$)/, "") || "/").replace(/\/{2,}/g, "/");
  const path = rawSubPath.length > 1 ? rawSubPath.replace(/\/+$/, "") : rawSubPath;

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

    if (method === "GET" && path === "/media/health") {
      const status = await getMediaHealthStatus({
        runtime: "cloudflare-pages",
        envOverride: context.env,
        queryFn: edgeQuery,
      });
      return jsonRes(status, status.ok ? 200 : 503);
    }

    if (method === "GET" && path === "/__diag") {
      const hasNeon = isNeonConfiguredCore();
      let host: string | null = null;
      if (hasNeon) {
        try {
          host = new URL(getNeonConnectionString()).hostname || null;
        } catch {
          host = null;
        }
      }
      const pooled = Boolean(host && /-pooler\./i.test(host));
      return jsonRes({
        driver: hasNeon ? "neon" : "memory",
        hasNeon,
        host,
        pooled,
      });
    }

    if (method === "GET" && path === "/locations/search") {
      const result = await searchLocationsNominatimCore({
        q: url.searchParams.get("q"),
        countrycodes: url.searchParams.get("countrycodes"),
        country_code: url.searchParams.get("country_code"),
        country: url.searchParams.get("country"),
        lang: url.searchParams.get("lang"),
        locale: url.searchParams.get("locale"),
        limit: url.searchParams.get("limit"),
      });
      return jsonRes(
        result,
        200,
        new Headers({ "Cache-Control": "public, max-age=300, stale-while-revalidate=600" })
      );
    }

    // 1a-bis. Tabella canonica public.categorie_servizi: GET pubblico (attiva=true, ordine/nome) con cache leggera e POST admin con gestione conflitti slug/nome e invalidazione
    if (path === "/categorie") {
      if (method === "GET") {
        const bypassCache =
          Boolean(url.searchParams.get("_t") || url.searchParams.get("refresh")) ||
          String(req.headers.get("cache-control") || "").toLowerCase().includes("no-cache");
        const resCat = await handleGetCategorie(edgeQuery, {
          neonConfigured: isNeonConfiguredCore(),
          bypassCache,
        });
        return jsonRes(resCat.body, resCat.status, new Headers({ "Cache-Control": resCat.cacheControl }));
      }
      if (method === "POST") {
        const user = await getAuthedUser(req, url).catch(() => null);
        if (!isAdminAuthorizedEdge(req, user)) {
          return jsonRes(
            {
              detail: user
                ? "Accesso negato: area riservata esclusivamente all'amministratore."
                : "Accesso amministratore richiesto.",
            },
            user ? 403 : 401
          );
        }
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." }, 503);
        }
        const body = await readJsonBody(req);
        const resCat = await handlePostCategorie(edgeQuery, body);
        return jsonRes(resCat.body, resCat.status, new Headers({ "Cache-Control": resCat.cacheControl }));
      }
    }

    // 1b. Gestione completa categorie e sottocategorie (protetta per admin, prima dei fallback)
    if (path === "/admin/categories" || path.startsWith("/admin/categories/")) {
      const user = await getAuthedUser(req, url).catch(() => null);
      if (!isAdminAuthorizedEdge(req, user)) {
        return jsonRes(
          {
            detail: user
              ? "Accesso negato: area riservata esclusivamente all'amministratore."
              : "Accesso amministratore richiesto.",
          },
          user ? 403 : 401
        );
      }
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." }, 503);
      }

      if (method === "GET" && path === "/admin/categories") {
        const resCat = await handleAdminGetCategories(edgeQuery, url.searchParams.get("scope") || "all");
        return jsonRes(resCat.body, resCat.status, new Headers({ "Cache-Control": "no-store" }));
      }
      if (method === "POST" && path === "/admin/categories/sync") {
        const resCat = await handleAdminSyncServiceCategories(edgeQuery);
        if (resCat.status >= 200 && resCat.status < 300) {
          invalidateCategorieCache();
        }
        return jsonRes(resCat.body, resCat.status, new Headers({ "Cache-Control": "no-store" }));
      }
      if (method === "POST" && path === "/admin/categories") {
        const body = await readJsonBody(req);
        const resCat = await handleAdminCreateCategory(edgeQuery, body);
        if (resCat.status >= 200 && resCat.status < 300) {
          invalidateCategorieCache();
        }
        return jsonRes(resCat.body, resCat.status, new Headers({ "Cache-Control": "no-store" }));
      }
      const catItemMatch = path.match(/^\/admin\/categories\/([^/]+)\/([^/]+)\/(.+)$/);
      if (catItemMatch) {
        const [, domainParam, kindParam, idParam] = catItemMatch;
        if (method === "PATCH" || method === "PUT") {
          const body = await readJsonBody(req);
          const resCat = await handleAdminUpdateCategory(edgeQuery, domainParam, kindParam, idParam, body);
          if (resCat.status >= 200 && resCat.status < 300) {
            invalidateCategorieCache();
          }
          return jsonRes(resCat.body, resCat.status, new Headers({ "Cache-Control": "no-store" }));
        }
        if (method === "DELETE") {
          let body: any = {};
          try {
            body = await readJsonBody(req);
          } catch {
            body = {};
          }
          const resCat = await handleAdminDeleteCategory(edgeQuery, domainParam, kindParam, idParam, {
            action: url.searchParams.get("action") || body?.action || "block",
            reassign_to: url.searchParams.get("reassign_to") || body?.reassign_to || "",
          });
          if (resCat.status >= 200 && resCat.status < 300) {
            invalidateCategorieCache();
          }
          return jsonRes(resCat.body, resCat.status, new Headers({ "Cache-Control": "no-store" }));
        }
      }
      return jsonRes({ detail: "Endpoint categorie admin non trovato." }, 404);
    }

    // 1b-ter. Recensioni sulla piattaforma (GET pubblico, POST solo utenti registrati)
    if (path === "/platform-reviews" && method === "GET") {
      const noStore = new Headers({ "Cache-Control": "no-store" });
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") || 12)));
      const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
      if (!isNeonConfiguredCore()) {
        return jsonRes({ items: [], total: 0, average_rating: 0 }, 200, noStore);
      }
      try {
        const [listRes, statsRes] = await Promise.all([
          edgeQuery(
            `SELECT id, user_id, user_role, azienda_id, author_name, author_label, rating, comment, is_active, created_at
             FROM platform_reviews
             WHERE COALESCE(is_active, TRUE) = TRUE
             ORDER BY created_at DESC
             LIMIT $1 OFFSET $2`,
            [limit, offset]
          ),
          edgeQuery(
            `SELECT COUNT(*)::int AS total,
                    COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float AS average_rating
             FROM platform_reviews
             WHERE COALESCE(is_active, TRUE) = TRUE`
          ),
        ]);
        const stats = statsRes.rows?.[0] || {};
        return jsonRes(
          {
            items: (listRes.rows || []).map((r: any) => mapPlatformReviewRow(r)).filter(Boolean),
            total: Number(stats.total ?? 0),
            average_rating: Number(stats.average_rating ?? 0),
          },
          200,
          noStore
        );
      } catch (err) {
        console.warn("[platform-reviews] fallback vuoto dopo errore query Neon:", sanitizePgError(err, "errore DB"));
        return jsonRes({ items: [], total: 0, average_rating: 0 }, 200, noStore);
      }
    }

    if (path === "/platform-reviews" && method === "POST") {
      const noStore = new Headers({ "Cache-Control": "no-store" });
      const user = await getAuthedUser(req, url).catch(() => null);
      if (!user) {
        return jsonRes(
          { detail: "Accedi o registrati per lasciare una recensione su CasaLavoroPRO." },
          401,
          noStore
        );
      }
      const body = await readJsonBody(req);
      const parsed = parsePlatformReviewInputCore(body || {});
      if ("error" in parsed && parsed.error) {
        return jsonRes({ detail: parsed.error }, 400, noStore);
      }
      const { rating, comment } = parsed.data!;
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." }, 503, noStore);
      }
      try {
        const profRes = await edgeQuery(
          `SELECT id, email, name, role, suspended
           FROM profili
           WHERE id::text = $1
           LIMIT 1`,
          [user.id]
        );
        const prof = profRes.rows?.[0];
        if (!prof || Boolean(prof.suspended)) {
          return jsonRes(
            {
              detail:
                "Solo i clienti privati e gli artigiani registrati attivi possono lasciare una recensione sulla piattaforma.",
            },
            403,
            noStore
          );
        }
        const rawRole = String(prof.role || user.role || "privato").trim().toLowerCase();
        const userRole: "privato" | "azienda" =
          rawRole === "azienda" || rawRole === "company" ? "azienda" : "privato";
        let aziendaId: string | null = null;
        let authorName = String(prof.name || user.name || "").trim();
        let authorLabel = userRole === "azienda" ? "Artigiano / Azienda iscritta" : "Privato iscritto";

        if (userRole === "azienda") {
          const azRes = await edgeQuery(
            `SELECT id, nome, suspended, attivo
             FROM aziende
             WHERE owner_id::text = $1 OR (LOWER(COALESCE(email, '')) = $2 AND $2 <> '')
             ORDER BY (owner_id::text = $1) DESC, created_at DESC
             LIMIT 1`,
            [String(prof.id), String(prof.email || "").trim().toLowerCase()]
          );
          const az = azRes.rows?.[0];
          if (az && (Boolean(az.suspended) || az.attivo === false)) {
            return jsonRes(
              { detail: "Il tuo profilo aziendale non risulta attivo per inviare recensioni." },
              403,
              noStore
            );
          }
          if (az) {
            aziendaId = String(az.id).trim();
            if (String(az.nome || "").trim()) {
              authorName = String(az.nome).trim();
            }
          }
        }
        if (!authorName) {
          authorName = String(prof.email || "Utente").split("@")[0];
        }
        if (rawRole === "admin") {
          authorLabel = "Utente iscritto";
        }

        const id = newUuidOrHex();
        const createdAt = nowIsoCore();
        const insRes = await edgeQuery(
          `INSERT INTO platform_reviews (id, user_id, user_role, azienda_id, author_name, author_label, rating, comment, is_active, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9::timestamptz)
           RETURNING id, user_id, user_role, azienda_id, author_name, author_label, rating, comment, is_active, created_at`,
          [id, String(prof.id), userRole, aziendaId, authorName, authorLabel, rating, comment, createdAt]
        );
        return jsonRes({ ok: true, item: mapPlatformReviewRow(insRes.rows?.[0]) }, 201, noStore);
      } catch (err) {
        return jsonRes(
          { detail: sanitizePgError(err, "Errore durante il salvataggio della recensione.") },
          500,
          noStore
        );
      }
    }

    // 1b-quater. Inviti recensione piattaforma per utenti privati (token firmato HMAC, no login)
    const platformReviewInviteMatch = path.match(/^\/platform-review-invites\/([^/]+)$/);
    if (platformReviewInviteMatch && (method === "GET" || method === "POST")) {
      const noStore = new Headers({ "Cache-Control": "no-store" });
      if (!isNeonConfiguredCore()) {
        return jsonRes(
          { valid: false, reason: "unavailable", detail: "Servizio momentaneamente non disponibile." },
          503,
          noStore
        );
      }
      const rawToken = decodeURIComponent(platformReviewInviteMatch[1] || "");
      if (method === "GET") {
        const result = await handlePublicGetPlatformReviewInvite(edgeQuery, rawToken);
        return jsonRes(result.body, result.status, noStore);
      }
      const body = await readJsonBody(req);
      const clientIp =
        String(req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "")
          .split(",")[0]
          ?.trim() || "";
      const result = await handlePublicSubmitPlatformReviewInvite(edgeQuery, rawToken, body, clientIp);
      return jsonRes(result.body, result.status, noStore);
    }

    // 1c. Inviti recensione diretta tramite link WhatsApp (pubblici protetti da token, no login)
    const reviewInviteMatch = path.match(/^\/review-invites\/([^/]+)$/);
    if (reviewInviteMatch && (method === "GET" || method === "POST")) {
      if (!isNeonConfiguredCore()) {
        return jsonRes(
          { valid: false, reason: "unavailable", detail: "Servizio momentaneamente non disponibile." },
          503,
          new Headers({ "Cache-Control": "no-store" })
        );
      }
      const rawToken = decodeURIComponent(reviewInviteMatch[1] || "");
      if (method === "GET") {
        const result = await handlePublicGetReviewInvite(edgeQuery, rawToken);
        return jsonRes(result.body, result.status, new Headers({ "Cache-Control": "no-store" }));
      }
      const body = await readJsonBody(req);
      const clientIp = String(
        req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || ""
      )
        .split(",")[0]
        ?.trim() || "";
      const result = await handlePublicSubmitReviewInvite(edgeQuery, rawToken, body, clientIp);
      return jsonRes(result.body, result.status, new Headers({ "Cache-Control": "no-store" }));
    }

    // Compatibilità verifica azienda per link recensione legacy (/recensione?azienda=...)
    if (method === "GET" && path === "/recensioni/verifica-azienda") {
      if (!isNeonConfiguredCore()) {
        return jsonRes(
          { registered: false, reason: "unavailable", detail: "Servizio momentaneamente non disponibile." },
          503,
          new Headers({ "Cache-Control": "no-store" })
        );
      }
      const azId = String(
        url.searchParams.get("azienda_id") ||
          url.searchParams.get("azienda") ||
          url.searchParams.get("aziendaId") ||
          ""
      ).trim();
      const result = await handlePublicVerifyCompanyForReview(edgeQuery, azId);
      return jsonRes(result.body, result.status, new Headers({ "Cache-Control": "no-store" }));
    }

    // Gestione admin inviti recensione diretta per azienda
    const adminAzReviewInvitesMatch = path.match(/^\/admin\/aziende\/([^/]+)\/review-invites$/);
    if (adminAzReviewInvitesMatch && (method === "GET" || method === "POST")) {
      const user = await getAuthedUser(req, url).catch(() => null);
      if (!isAdminAuthorizedEdge(req, user)) {
        return jsonRes(
          {
            detail: user
              ? "Accesso negato: area riservata esclusivamente all'amministratore."
              : "Accesso amministratore richiesto.",
          },
          user ? 403 : 401
        );
      }
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." }, 503);
      }
      const azId = decodeURIComponent(adminAzReviewInvitesMatch[1] || "");
      if (method === "GET") {
        const result = await handleAdminListReviewInvites(edgeQuery, azId);
        return jsonRes(result.body, result.status, new Headers({ "Cache-Control": "no-store" }));
      }
      const body = await readJsonBody(req);
      const origin = resolveCanonicalPublicOrigin(String(serverEnv.publicAppUrl || ""));
      const result = await handleAdminCreateReviewInvite(edgeQuery, azId, body, {
        origin,
        createdBy: user?.email || "admin",
      });
      return jsonRes(result.body, result.status, new Headers({ "Cache-Control": "no-store" }));
    }

    const adminRevokeReviewInviteMatch = path.match(/^\/admin\/review-invites\/([^/]+)$/);
    if (adminRevokeReviewInviteMatch && method === "DELETE") {
      const user = await getAuthedUser(req, url).catch(() => null);
      if (!isAdminAuthorizedEdge(req, user)) {
        return jsonRes(
          {
            detail: user
              ? "Accesso negato: area riservata esclusivamente all'amministratore."
              : "Accesso amministratore richiesto.",
          },
          user ? 403 : 401
        );
      }
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." }, 503);
      }
      const invId = decodeURIComponent(adminRevokeReviewInviteMatch[1] || "");
      const result = await handleAdminRevokeReviewInvite(edgeQuery, invId);
      return jsonRes(result.body, result.status, new Headers({ "Cache-Control": "no-store" }));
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
          const countResults = await sql.transaction((txn) => [
            ...ALLOWED_IMPORT_TABLES.map((tbl) => txn.query(`SELECT COUNT(*)::int AS c FROM ${tbl}`, [])),
            txn.query(`SELECT COUNT(*)::int AS c FROM profili WHERE LOWER(COALESCE(role, 'privato')) = 'privato'`, []),
          ]);
          ALLOWED_IMPORT_TABLES.forEach((tbl, idx) => {
            counts[tbl] = Number(countResults[idx]?.rows[0]?.c ?? 0);
          });
          counts.privati = Number(countResults[ALLOWED_IMPORT_TABLES.length]?.rows[0]?.c ?? 0);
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
          return jsonRes({
            items: [],
            total: 0,
            all_total: 0,
            imported_total: 0,
            registered_total: 0,
            approved_total: 0,
            pending_total: 0,
            suspended_total: 0,
          });
        }
        const q = String(url.searchParams.get("q") || "").trim();
        const categoria = String(url.searchParams.get("categoria") || "").trim();
        const zona = String(url.searchParams.get("zona") || "").trim();
        const rawScope = String(url.searchParams.get("scope") || "all").trim().toLowerCase();
        const scope = rawScope === "imported" || rawScope === "registered" ? rawScope : "all";
        const rawStatus = String(url.searchParams.get("status") || "all").trim().toLowerCase();
        const statusFilter = ["approved", "pending", "suspended"].includes(rawStatus) ? rawStatus : "all";
        const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));
        const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));

        const schemaMeta = await getEdgeSchemaMeta();
        const conditions: string[] = [];
        const params: any[] = [];
        let pIdx = 1;

        if (scope === "imported") {
          conditions.push(`NOT ${REGISTERED_AZIENDA_SQL}`);
        } else if (scope === "registered") {
          conditions.push(REGISTERED_AZIENDA_SQL);
        }

        if (statusFilter === "approved") {
          conditions.push(`COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(is_verified, verificato, verificata, verified, FALSE) = TRUE`);
        } else if (statusFilter === "pending") {
          conditions.push(`COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(is_verified, verificato, verificata, verified, FALSE) = FALSE`);
        } else if (statusFilter === "suspended") {
          conditions.push(`(COALESCE(suspended, FALSE) = TRUE OR COALESCE(attivo, TRUE) = FALSE)`);
        }

        if (categoria) {
          const cats = expandCategorySynonymsServer(categoria);
          if (isJsonColumn(schemaMeta, "aziende", "categorie")) {
            conditions.push(`categorie::jsonb ?| $${pIdx++}::text[]`);
          } else {
            conditions.push(`categorie && $${pIdx++}::text[]`);
          }
          params.push(cats);
        }
        if (zona) {
          conditions.push(
            `(COALESCE(zone::text, '') ILIKE $${pIdx} OR COALESCE(indirizzo, '') ILIKE $${pIdx} OR COALESCE(indirizzo_2, '') ILIKE $${pIdx} OR COALESCE(indirizzo_3, '') ILIKE $${pIdx})`
          );
          params.push(`%${zona}%`);
          pIdx++;
        }
        if (q) {
          conditions.push(
            `(id::text ILIKE $${pIdx} OR COALESCE(nome, '') ILIKE $${pIdx} OR COALESCE(email, '') ILIKE $${pIdx} OR COALESCE(pec, '') ILIKE $${pIdx} OR COALESCE(piva, '') ILIKE $${pIdx} OR COALESCE(indirizzo, '') ILIKE $${pIdx} OR COALESCE(indirizzo_2, '') ILIKE $${pIdx} OR COALESCE(indirizzo_3, '') ILIKE $${pIdx} OR COALESCE(zone::text, '') ILIKE $${pIdx})`
          );
          params.push(`%${q}%`);
          pIdx++;
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
        const [listRes, totalRes, countsRes] = await Promise.all([
          edgeQuery(
            `SELECT * FROM aziende ${whereSql} ORDER BY created_at DESC, nome ASC LIMIT $${pIdx++} OFFSET $${pIdx++}`,
            [...params, limit, offset]
          ),
          edgeQuery(`SELECT COUNT(*)::int AS total FROM aziende ${whereSql}`, params),
          edgeQuery(
            `SELECT
               COUNT(*)::int AS all_total,
               COUNT(*) FILTER (WHERE NOT ${REGISTERED_AZIENDA_SQL})::int AS imported_total,
               COUNT(*) FILTER (WHERE ${REGISTERED_AZIENDA_SQL})::int AS registered_total,
               COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(is_verified, verificato, verificata, verified, FALSE) = TRUE)::int AS approved_total,
               COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(is_verified, verificato, verificata, verified, FALSE) = FALSE)::int AS pending_total,
               COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = TRUE OR COALESCE(attivo, TRUE) = FALSE)::int AS suspended_total
             FROM aziende`
          ),
        ]);

        const c = countsRes.rows[0] || {};
        return jsonRes({
          items: listRes.rows.map((r: any) => mapAziendaRow(r, false)),
          total: Number(totalRes.rows[0]?.total ?? 0),
          all_total: Number(c.all_total ?? 0),
          imported_total: Number(c.imported_total ?? 0),
          registered_total: Number(c.registered_total ?? 0),
          approved_total: Number(c.approved_total ?? 0),
          pending_total: Number(c.pending_total ?? 0),
          suspended_total: Number(c.suspended_total ?? 0),
        });
      }

      if (method === "POST" && path === "/admin/test-email") {
        const body = await readJsonBody(req);
        const to = String(body.to || body.email || "").trim().toLowerCase();
        const companyName = String(body.company_name || "").trim();
        if (!isValidEmail(to)) {
          return jsonRes({ ok: false, detail: "Inserisci un indirizzo email valido per il test." }, 400);
        }
        const result = await sendTestEmail({ to, companyName });
        if (!result.ok) {
          return jsonRes(
            {
              ok: false,
              detail: result.error || "Invio email di prova non riuscito.",
              from: result.from,
              to: result.to,
            },
            result.status || 502
          );
        }
        return jsonRes({
          ok: true,
          id: result.id || null,
          from: result.from,
          to: result.to,
          message: `Email di prova inviata da info@mail.casalavoropro.com a ${result.to}.`,
        });
      }

      if (method === "GET" && path === "/admin/indexnow/status") {
        const origin = serverEnv.publicAppUrl;
        let host = "casalavoropro.com";
        try {
          host = new URL(origin).host;
        } catch {
          host = "casalavoropro.com";
        }
        return jsonRes({
          configured: isValidIndexNowKey(serverEnv.indexNowKey),
          host,
          endpoint: INDEXNOW_ENDPOINT,
        });
      }

      if (method === "POST" && path === "/admin/indexnow/ping") {
        const body = await readJsonBody(req);
        const result = await submitIndexNowUrls({
          key: serverEnv.indexNowKey,
          origin: serverEnv.publicAppUrl,
          urls: body?.urls,
        });
        return jsonRes(result, result.configured ? (result.ok ? 200 : 502) : 200);
      }

      if (method === "POST" && path === "/admin/aziende/geocode-missing") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const b = await readJsonBody(req);
        const rawLimit = Number(b.limit ?? url.searchParams.get("limit") ?? 10);
        const limit = Math.min(12, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 10));
        const includeSuspended = Boolean(b.include_suspended);
        const missingWhere = `
          (${includeSuspended ? "TRUE" : "(COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE)"})
          AND (
            location IS NULL
            OR BTRIM(location::text) IN ('', 'null', '{}', '[]')
            OR NOT (location::jsonb ? 'coordinates')
          )
        `;
        const { rows } = await edgeQuery(
          `SELECT id, nome, indirizzo, indirizzo_2, indirizzo_3, zone
           FROM aziende
           WHERE ${missingWhere}
           ORDER BY created_at DESC
           LIMIT $1`,
          [limit]
        );
        const cache = new Map<string, GeoJsonPoint | null>();
        let updated = 0;
        let failed = 0;
        const details: Array<{ id: string; nome: string; status: "updated" | "not_found"; coordinates?: [number, number] }> = [];
        for (const r of rows) {
          const pt = await geocodeAddressNominatimCore(
            {
              indirizzo: r.indirizzo,
              indirizzo_2: r.indirizzo_2,
              indirizzo_3: r.indirizzo_3,
              zone: normalizeTextArray(r.zone),
            },
            cache,
            3000
          );
          if (pt) {
            await edgeQuery(`UPDATE aziende SET location = $1::jsonb WHERE id::text = $2`, [
              JSON.stringify(pt),
              String(r.id),
            ]);
            updated++;
            details.push({ id: String(r.id), nome: String(r.nome || ""), status: "updated", coordinates: pt.coordinates });
          } else {
            failed++;
            details.push({ id: String(r.id), nome: String(r.nome || ""), status: "not_found" });
          }
        }
        const remRes = await edgeQuery(`SELECT COUNT(*)::int AS cnt FROM aziende WHERE ${missingWhere}`);
        return jsonRes({
          ok: true,
          processed: rows.length,
          updated,
          failed,
          remaining: Number(remRes.rows[0]?.cnt ?? 0),
          items: details,
        });
      }

      const adminGeocodeMatch = path.match(/^\/admin\/aziende\/([^/]+)\/geocode$/);
      if (adminGeocodeMatch && method === "POST") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const aziendaId = decodeURIComponent(adminGeocodeMatch[1]).trim();
        const b = await readJsonBody(req);
        const existing = await edgeQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
        const cur = existing.rows[0];
        if (!cur) {
          return jsonRes({ detail: "Profilo azienda non trovato." }, 404);
        }
        const explicitLoc = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
        const nextLoc =
          explicitLoc ||
          (await geocodeAddressNominatimCore(
            {
              indirizzo: b.indirizzo !== undefined ? String(b.indirizzo) : cur.indirizzo,
              indirizzo_2: b.indirizzo_2 !== undefined ? String(b.indirizzo_2) : cur.indirizzo_2,
              indirizzo_3: b.indirizzo_3 !== undefined ? String(b.indirizzo_3) : cur.indirizzo_3,
              zone: b.zone !== undefined ? normalizeTextArray(b.zone) : normalizeTextArray(cur.zone),
            },
            undefined,
            4500
          ).catch(() => null));
        if (!nextLoc) {
          return jsonRes(
            { detail: "Impossibile trovare le coordinate da indirizzo/zona. Verifica o imposta manualmente la posizione in Modifica." },
            422
          );
        }
        const updated = await edgeQuery(
          `UPDATE aziende SET location = $1::jsonb WHERE id::text = $2 RETURNING *`,
          [JSON.stringify(nextLoc), aziendaId]
        );
        return jsonRes({ ok: true, item: mapAziendaRow(updated.rows[0], false), location: nextLoc });
      }

      if (method === "POST" && path === "/admin/aziende") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const schemaMeta = await getEdgeSchemaMeta();
        const b = await readJsonBody(req);
        const nome = String(b.nome || "").trim();
        if (!nome) {
          return jsonRes({ detail: "Il nome dell'azienda è obbligatorio." }, 400);
        }

        const rawReviews = Array.isArray(b.reviews) ? b.reviews : [];
        const parsedReviews: Array<{
          author_name: string;
          author_meta: string | null;
          avatar_url: string | null;
          rating: number;
          comment: string;
          positiva: string | null;
          location: string | null;
          service_category: string | null;
          period_label: string | null;
          is_active: boolean;
          created_at: string;
        }> = [];
        for (let i = 0; i < rawReviews.length; i++) {
          const check = parseIncomingReviewInputEdge(rawReviews[i], i);
          if ("error" in check && check.error) {
            return jsonRes({ detail: check.error }, 400);
          }
          if (check.data) parsedReviews.push(check.data);
        }

        const parseArrayField = (val: unknown): string[] => {
          if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
          if (typeof val === "string") return val.split(/[,|]/).map((x) => x.trim()).filter(Boolean);
          return [];
        };

        const rawZoneList = parseArrayField(b.zone);
        const rawProdotti = Array.isArray(b.prodotti) ? b.prodotti : [];
        const parsedProdotti: ParsedCompanySaleProduct[] = [];
        const seenProdTitles = new Set<string>();
        for (let i = 0; i < rawProdotti.length; i++) {
          const check = parseCompanySaleProductInputCore(rawProdotti[i], i, {
            defaultZone: rawZoneList[0] || "",
            defaultWhatsapp: String(b.whatsapp || b.telefono || "").trim(),
            defaultEmail: String(b.email ?? b.email_ordinaria ?? b.pec ?? b.email_pec ?? "").trim(),
          });
          if ("error" in check && check.error) {
            return jsonRes({ detail: check.error }, 400);
          }
          if (check.data) {
            const dupKey = normalizeDuplicateTitleKeyCore(check.data.titolo);
            if (!dupKey || seenProdTitles.has(dupKey)) continue;
            seenProdTitles.add(dupKey);
            parsedProdotti.push(check.data);
          }
        }

        const id = adaptIdForColumn(schemaMeta, "aziende", "id", b.id, { allowNull: false, generateIfEmpty: true })!;
        const categorie = parseArrayField(b.categorie);
        const sottocategorie = parseArrayField(b.sottocategorie);
        const zone = parseArrayField(b.zone);
        const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", categorie);
        const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", sottocategorie);
        const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", zone);
        const piva = String(b.piva || "").trim();
        const descrizione = String(b.descrizione || "").trim();
        const telefono = String(b.telefono || "").trim();
        const tipoTelefono = String(b.tipo_telefono || "").trim();
        const { email, pec } = normalizeCompanyEmailAndPec(
          b.email ?? b.email_ordinaria ?? "",
          b.pec ?? b.email_pec ?? "",
          { autoClassifyFromEmail: false }
        );
        if (!isValidOptionalEmailCore(email)) {
          return jsonRes({ detail: "Indirizzo Email ordinaria non valido." }, 400);
        }
        if (!isValidOptionalEmailCore(pec)) {
          return jsonRes({ detail: "Indirizzo Email PEC non valido." }, 400);
        }
        const indirizzo = String(b.indirizzo || "").trim();
        if (!indirizzo) {
          return jsonRes({ detail: "L'indirizzo principale / sede legale è obbligatorio." }, 400);
        }
        const indirizzo2 = String(b.indirizzo_2 || "").trim();
        const indirizzo3 = String(b.indirizzo_3 || "").trim();
        const sito = String(b.sito || "").trim();
        const whatsapp = String(b.whatsapp || "").trim();
        const logoRaw = b.logo_url ?? b.logo;
        const logoUrl = await externalizeImageDataUrlEdge(
          logoRaw ? String(logoRaw).trim() : null,
          `aziende/${id}/logo`,
          "admin",
          "logo.webp"
        );
        const foto = await externalizeFotoArrayEdge(
          b.foto ?? b.work_photos ?? b.portfolio,
          `aziende/${id}/foto`,
          "admin"
        );
        const rawVerified = b.verified ?? b.verificato ?? b.verificata ?? b.is_verified;
        const verified = rawVerified !== undefined ? Boolean(rawVerified) : false;
        const suspended =
          b.suspended !== undefined ? Boolean(b.suspended) : b.attivo !== undefined ? !Boolean(b.attivo) : false;
        const attivo = !suspended;
        const rawPlan = String(b.plan ?? b.piano ?? "").trim().toLowerCase();
        const isPremium = b.is_premium !== undefined ? Boolean(b.is_premium) : rawPlan === "pro";
        const plan = isPremium || rawPlan === "pro" ? "pro" : "free";
        const subscriptionStatus = String(b.subscription_status || (isPremium ? "active" : "none")).trim() || (isPremium ? "active" : "none");
        const verificationStatus = String(b.verification_status || (verified ? "verificata" : "pending")).trim() || (verified ? "verificata" : "pending");
        const verifiedAt = verified ? nowIsoCore() : null;
        const emergenze = Boolean(b.emergenze);
        const emergenzeWeekend = Boolean(b.emergenze_weekend);
        const emergenzeNotturno = Boolean(b.emergenze_notturno);
        const emergenzeTelefono = String(b.emergenze_telefono || "").trim();
        const isPublic = Boolean(b.is_public);
        const createdByAdmin = !isPublic;
        const accountEmail = email || pec;
        const shouldCreateAccount =
          b.create_account !== undefined ? Boolean(b.create_account) : Boolean(accountEmail);
        const sendWelcomeEmail = Boolean(b.send_welcome_email);
        const createdAt = nowIsoCore();

        if (sendWelcomeEmail && !shouldCreateAccount) {
          return jsonRes(
            { detail: "Attiva la generazione della password temporanea per inviare l'email di benvenuto." },
            400
          );
        }
        if (shouldCreateAccount && !isValidEmail(accountEmail)) {
          return jsonRes(
            { detail: "Inserisci un indirizzo Email ordinaria o PEC valido per generare l'account." },
            400
          );
        }

        let ownerId: string | null = null;
        let generatedTempPassword = "";
        if (shouldCreateAccount) {
          const prov = await provisionArtisanProfileEdge({
            schemaMeta,
            email: accountEmail,
            nome,
            telefono,
          });
          if ("error" in prov) {
            return jsonRes({ detail: prov.error }, prov.status);
          }
          ownerId = prov.profileId;
          generatedTempPassword = prov.temporaryPassword;
        }
        const isClaimed = isPublic || Boolean(ownerId);
        let resolvedLocation = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
        if (!resolvedLocation) {
          resolvedLocation = await geocodeAddressNominatimCore({
            indirizzo,
            indirizzo_2: indirizzo2,
            indirizzo_3: indirizzo3,
            zone,
          }).catch(() => null);
        }

        const inserted = await edgeQuery(
          `INSERT INTO aziende (
             id, owner_id, nome, categorie, sottocategorie, zone, piva, descrizione, telefono, tipo_telefono,
             email, pec, indirizzo, indirizzo_2, indirizzo_3, sito, whatsapp, logo_url, foto, docs,
             verified, verificato, verificata, is_claimed, is_verified, is_premium, verification_status, verified_at,
             plan, piano, subscription_status, founder50, emergenze, emergenze_weekend, emergenze_notturno,
             emergenze_telefono, location, attivo, suspended, created_by_admin, created_at
           ) VALUES (
             $1, $2, $3, $4${catParam.cast}, $5${subcatParam.cast}, $6${zoneParam.cast}, $7, $8, $9, $10,
             $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb, '[]'::jsonb,
             $20, $20, $20, $21, $20, $22, $23, $24::timestamptz,
             $25, $25, $26, FALSE, $27, $28, $29,
             $30, $31::jsonb, $32, $33, $34, $35::timestamptz
           )
           RETURNING *`,
          [
            id,
            ownerId,
            nome,
            catParam.value,
            subcatParam.value,
            zoneParam.value,
            piva,
            descrizione,
            telefono,
            tipoTelefono,
            email,
            pec,
            indirizzo,
            indirizzo2,
            indirizzo3,
            sito,
            whatsapp,
            logoUrl,
            JSON.stringify(foto),
            verified,
            isClaimed,
            isPremium,
            verificationStatus,
            verifiedAt,
            plan,
            subscriptionStatus,
            emergenze,
            emergenzeWeekend,
            emergenzeNotturno,
            emergenzeTelefono,
            resolvedLocation ? JSON.stringify(resolvedLocation) : null,
            attivo,
            suspended,
            createdByAdmin,
            createdAt,
          ]
        );

        for (const rev of parsedReviews) {
          if (rev.avatar_url) {
            rev.avatar_url = await externalizeImageDataUrlEdge(
              rev.avatar_url,
              `reviews/${id}`,
              "admin",
              "avatar.webp"
            );
          }
        }
        const insertedReviewRows = await insertCompanyReviewsBatchEdge(schemaMeta, id, nome, parsedReviews);
        const insertedReviews: any[] = insertedReviewRows.map((row) => mapCompanyReviewRow(row));
        if (parsedReviews.length > 0) {
          await recomputeAziendaRatingEdge(id);
        }
        const refreshed = parsedReviews.length > 0
          ? await edgeQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [id])
          : inserted;

        const insertedProdotti: any[] = [];
        for (const prod of parsedProdotti) {
          const prodId = adaptIdForColumn(schemaMeta, "mercatino", "id", null, { allowNull: false, generateIfEmpty: true })!;
          const prodCatId = await resolveProductCategoryIdEdge(prod.categoria_slug);
          const prodAzId = adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", id, { allowNull: true });
          const prodOwnerId = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", ownerId, { allowNull: true });
          const extFoto = await externalizeFotoArrayEdge(prod.foto, `noleggio/${id}`, ownerId || "admin");
          const extImg =
            (await externalizeImageDataUrlEdge(prod.immagine_url, `noleggio/${id}`, ownerId || "admin", "prodotto.webp")) ||
            extFoto[0]?.path ||
            null;
          const prodRes = await edgeQuery(
            `INSERT INTO mercatino (
               id, tipo, titolo, descrizione, categoria, sottocategoria,
               categoria_id, categoria_slug, categoria_path, comune, zona,
               prezzo, iva_inclusa, unita, unita_misura, modalita_prezzo, chiedi_info, stato, condizione, cauzione, disponibile, attivo, venduto,
               azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
               venditore_privato, owner_id, immagine_url, foto, created_by_admin, created_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6,
               $7, $8, $9, $10, $11,
               $12, $13, $14, $15, $16, $17, $18, $19, NULL, $20, $21, FALSE,
               $22, $23, $24, $25, $26, $27, $28,
               FALSE, $29, $30, $31::jsonb, TRUE, $32::timestamptz
             )
             RETURNING *`,
            [
              prodId,
              prod.tipo,
              prod.titolo,
              prod.descrizione,
              prod.categoria,
              prod.sottocategoria,
              prodCatId,
              prod.categoria_slug,
              prod.categoria_path,
              prod.comune,
              prod.zona,
              prod.prezzo,
              Boolean(prod.iva_inclusa),
              prod.unita,
              prod.unita,
              prod.modalita_prezzo,
              prod.chiedi_info,
              prod.stato,
              prod.condizione,
              prod.disponibile,
              prod.attivo,
              prodAzId,
              nome,
              verified,
              telefono,
              prod.contatto_telefono || telefono,
              prod.telefono_whatsapp || whatsapp || telefono,
              prod.email_contatto || email || pec,
              prodOwnerId,
              extImg,
              JSON.stringify(extFoto),
              createdAt,
            ]
          );
          insertedProdotti.push(mapMercatinoRow(prodRes.rows[0], false));
        }

        const loginUrl = resolveLoginUrl(getEdgeRequestOrigin(req));
        let welcomeEmailStatus: any = null;
        if (shouldCreateAccount && sendWelcomeEmail) {
          const emailRes = await sendWelcomeCredentialsEmail({
            to: accountEmail,
            companyName: nome,
            loginUrl,
            temporaryPassword: generatedTempPassword,
          });
          welcomeEmailStatus = {
            requested: true,
            sent: emailRes.ok,
            id: emailRes.id || null,
            from: emailRes.from,
            to: emailRes.to,
            error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
          };
        }

        invalidateHeroStatsCacheEdge();
        const savedAz = mapAziendaRow(refreshed.rows[0] || inserted.rows[0], false);
        await notifyAdminNewCompanyWhatsApp({
          id: String(savedAz?.id || ""),
          nome: String(savedAz?.nome || ""),
          piva: String(savedAz?.piva || ""),
          zone: savedAz?.zone,
          indirizzo: String(savedAz?.indirizzo || ""),
          categorie: savedAz?.categorie,
          source: "admin_create",
        }).catch(() => {});
        return jsonRes(
          {
            ok: true,
            item: savedAz,
            reviews: insertedReviews,
            prodotti: insertedProdotti,
            credentials: shouldCreateAccount
              ? {
                  profile_id: ownerId,
                  email: accountEmail,
                  temporary_password: generatedTempPassword,
                  login_url: loginUrl,
                  deve_cambiare_password: true,
                }
              : null,
            welcome_email: welcomeEmailStatus,
          },
          201
        );
      }

      const adminWelcomeMatch = path.match(/^\/admin\/aziende\/([^/]+)\/send-welcome-email$/);
      if (adminWelcomeMatch && method === "POST") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const schemaMeta = await getEdgeSchemaMeta();
        const aziendaId = decodeURIComponent(adminWelcomeMatch[1]).trim();
        const b = await readJsonBody(req);
        const loginUrl = resolveLoginUrl(getEdgeRequestOrigin(req));

        const azRes = await edgeQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
        const az = azRes.rows[0];
        if (!az) {
          return jsonRes({ detail: "Profilo azienda non trovato." }, 404);
        }
        const targetEmail = String(b.email || az.email || az.pec || "").trim().toLowerCase();
        if (!isValidEmail(targetEmail)) {
          return jsonRes({ detail: "Inserisci un indirizzo email valido per l'artigiano." }, 400);
        }

        const providedTempPw = String(b.temporary_password || "").trim();
        const regenerate = Boolean(b.regenerate_password);
        let tempPassword = "";
        let profileId = String(az.owner_id || "");

        if (!regenerate && providedTempPw && profileId) {
          const profRes = await edgeQuery(
            `SELECT id, email, password_hash FROM profili WHERE id::text = $1 LIMIT 1`,
            [profileId]
          );
          const prof = profRes.rows[0];
          if (prof && String(prof.email || "").toLowerCase() === targetEmail && verifyPasswordCore(providedTempPw, prof.password_hash)) {
            tempPassword = providedTempPw;
          }
        }

        if (!tempPassword) {
          const prov = await provisionArtisanProfileEdge({
            schemaMeta,
            email: targetEmail,
            nome: String(az.nome || "Azienda"),
            telefono: String(az.telefono || ""),
          });
          if ("error" in prov) {
            return jsonRes({ detail: prov.error }, prov.status);
          }
          profileId = prov.profileId;
          tempPassword = prov.temporaryPassword;
          const isTargetPecOnly = Boolean(az.pec && String(az.pec).trim().toLowerCase() === targetEmail && !String(az.email || "").trim());
          await edgeQuery(
            isTargetPecOnly
              ? `UPDATE aziende SET owner_id = $1, is_claimed = TRUE WHERE id::text = $2`
              : `UPDATE aziende SET owner_id = $1, email = $2, is_claimed = TRUE WHERE id::text = $3`,
            isTargetPecOnly ? [profileId, aziendaId] : [profileId, targetEmail, aziendaId]
          );
        }

        const emailRes = await sendWelcomeCredentialsEmail({
          to: targetEmail,
          companyName: String(az.nome || "Azienda"),
          loginUrl,
          temporaryPassword: tempPassword,
        });

        const credentials = {
          profile_id: profileId,
          email: targetEmail,
          temporary_password: tempPassword,
          login_url: loginUrl,
          deve_cambiare_password: true,
        };
        const welcomeEmail = {
          requested: true,
          sent: emailRes.ok,
          id: emailRes.id || null,
          from: emailRes.from,
          to: emailRes.to,
          error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
        };

        if (!emailRes.ok) {
          return jsonRes(
            {
              ok: false,
              detail: emailRes.error || "Invio email di benvenuto non riuscito.",
              credentials,
              welcome_email: welcomeEmail,
            },
            emailRes.status || 502
          );
        }

        return jsonRes({ ok: true, credentials, welcome_email: welcomeEmail });
      }

      const adminAzMatch = path.match(/^\/admin\/aziende\/([^/]+)$/);
      if (adminAzMatch && (method === "PUT" || method === "PATCH")) {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const schemaMeta = await getEdgeSchemaMeta();
        const aziendaId = decodeURIComponent(adminAzMatch[1]).trim();
        const b = await readJsonBody(req);
        const parseArrayField = (val: unknown, fallback: string[]) => {
          if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
          if (typeof val === "string") return val.split(/[,|]/).map((x) => x.trim()).filter(Boolean);
          return fallback;
        };

        const existing = await edgeQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
        if (!existing.rows[0]) {
          return jsonRes({ detail: "Profilo azienda non trovato." }, 404);
        }
        const cur = existing.rows[0];
        const nextNome = b.nome !== undefined ? String(b.nome).trim() : cur.nome;
        if (!nextNome) {
          return jsonRes({ detail: "Il nome dell'azienda è obbligatorio." }, 400);
        }
        const nextIndirizzo = b.indirizzo !== undefined ? String(b.indirizzo).trim() : cur.indirizzo || "";
        if (b.indirizzo !== undefined && !nextIndirizzo) {
          return jsonRes({ detail: "L'indirizzo principale / sede legale è obbligatorio." }, 400);
        }
        const nextIndirizzo2 = b.indirizzo_2 !== undefined ? String(b.indirizzo_2).trim() : cur.indirizzo_2 || "";
        const nextIndirizzo3 = b.indirizzo_3 !== undefined ? String(b.indirizzo_3).trim() : cur.indirizzo_3 || "";
        const nextCats = parseArrayField(b.categorie, normalizeTextArray(cur.categorie));
        const nextSubcats = parseArrayField(b.sottocategorie, normalizeTextArray(cur.sottocategorie));
        const nextZones = parseArrayField(b.zone, normalizeTextArray(cur.zone));
        const rawProdotti = Array.isArray(b.prodotti) ? b.prodotti : [];
        const parsedProdotti: ParsedCompanySaleProduct[] = [];
        for (let i = 0; i < rawProdotti.length; i++) {
          const check = parseCompanySaleProductInputCore(rawProdotti[i], i, {
            defaultZone: nextZones[0] || "",
            defaultWhatsapp:
              (b.whatsapp !== undefined ? String(b.whatsapp).trim() : cur.whatsapp || "") ||
              (b.telefono !== undefined ? String(b.telefono).trim() : cur.telefono || ""),
            defaultEmail: b.email !== undefined ? String(b.email).trim() : cur.email || cur.pec || "",
          });
          if ("error" in check && check.error) {
            return jsonRes({ detail: check.error }, 400);
          }
          if (check.data) {
            parsedProdotti.push(check.data);
          }
        }
        const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", nextCats);
        const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", nextSubcats);
        const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", nextZones);
        const rawNextVer = b.verified ?? b.verificato ?? b.verificata ?? b.is_verified;
        const nextVerified =
          rawNextVer !== undefined
            ? Boolean(rawNextVer)
            : Boolean(cur.is_verified ?? cur.verificato ?? cur.verificata ?? cur.verified);
        const nextSuspended =
          b.suspended !== undefined
            ? Boolean(b.suspended)
            : b.attivo !== undefined
              ? !Boolean(b.attivo)
              : Boolean(cur.suspended);
        const nextAttivo = !nextSuspended;
        const nextVerificationStatus =
          b.verification_status !== undefined
            ? String(b.verification_status || (nextVerified ? "verificata" : "pending")).trim()
            : nextVerified
              ? "verificata"
              : "pending";
        const nextVerifiedAt = nextVerified ? cur.verified_at || nowIsoCore() : null;
        const rawLogoUrl =
          b.logo_url !== undefined
            ? b.logo_url
              ? String(b.logo_url).trim()
              : null
            : b.logo !== undefined
              ? b.logo
                ? String(b.logo).trim()
                : null
              : cur.logo_url || null;
        const nextLogoUrl = await externalizeImageDataUrlEdge(
          rawLogoUrl,
          `aziende/${aziendaId}/logo`,
          "admin",
          "logo.webp"
        );
        const rawNextFoto =
          b.foto !== undefined || b.work_photos !== undefined || b.portfolio !== undefined
            ? b.foto ?? b.work_photos ?? b.portfolio
            : cur.foto;
        const nextFoto = await externalizeFotoArrayEdge(rawNextFoto, `aziende/${aziendaId}/foto`, "admin");
        const rawNextPlan = b.plan ?? b.piano;
        const nextPremium =
          b.is_premium !== undefined
            ? Boolean(b.is_premium)
            : rawNextPlan !== undefined
              ? String(rawNextPlan).trim().toLowerCase() === "pro"
              : Boolean(cur.is_premium) || String(cur.plan || cur.piano || "").trim().toLowerCase() === "pro";
        const nextPlan = nextPremium || String(rawNextPlan ?? "").trim().toLowerCase() === "pro" ? "pro" : "free";
        const nextSubscriptionStatus =
          b.subscription_status !== undefined
            ? String(b.subscription_status || (nextPremium ? "active" : "none")).trim()
            : nextPremium
              ? "active"
              : "none";
        const hasEmailIn = b.email !== undefined || b.email_ordinaria !== undefined;
        const hasPecIn = b.pec !== undefined || b.email_pec !== undefined;
        const nextEmail = hasEmailIn
          ? String(b.email ?? b.email_ordinaria ?? "").trim().toLowerCase()
          : String(cur.email || "").trim().toLowerCase();
        const nextPec = hasPecIn
          ? String(b.pec ?? b.email_pec ?? "").trim().toLowerCase()
          : String(cur.pec || "").trim().toLowerCase();
        if (!isValidOptionalEmailCore(nextEmail)) {
          return jsonRes({ detail: "Indirizzo Email ordinaria non valido." }, 400);
        }
        if (!isValidOptionalEmailCore(nextPec)) {
          return jsonRes({ detail: "Indirizzo Email PEC non valido." }, 400);
        }
        const nextTelefono = b.telefono !== undefined ? String(b.telefono).trim() : cur.telefono || "";

        const generateCredentials = Boolean(b.generate_credentials || b.create_account);
        const sendWelcomeEmail = Boolean(b.send_welcome_email);
        if (sendWelcomeEmail && !generateCredentials) {
          return jsonRes(
            { detail: "Attiva la generazione di una nuova password temporanea per inviare l'email di benvenuto." },
            400
          );
        }
        const accountEmail = nextEmail || nextPec;
        if (generateCredentials && !isValidEmail(accountEmail)) {
          return jsonRes(
            { detail: "Inserisci un indirizzo Email ordinaria o PEC valido per generare l'account." },
            400
          );
        }

        let nextOwnerId = cur.owner_id || null;
        let nextIsClaimed = Boolean(cur.is_claimed);
        let generatedTempPassword = "";
        if (generateCredentials) {
          const prov = await provisionArtisanProfileEdge({
            schemaMeta,
            email: accountEmail,
            nome: nextNome,
            telefono: nextTelefono,
          });
          if ("error" in prov) {
            return jsonRes({ detail: prov.error }, prov.status);
          }
          nextOwnerId = prov.profileId;
          nextIsClaimed = true;
          generatedTempPassword = prov.temporaryPassword;
        }

        const explicitLocation = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
        const existingLocation = normalizeGeoLocationPoint(cur.location);
        const addressChanged =
          nextIndirizzo !== String(cur.indirizzo || "").trim() ||
          nextIndirizzo2 !== String(cur.indirizzo_2 || "").trim() ||
          nextIndirizzo3 !== String(cur.indirizzo_3 || "").trim() ||
          nextZones.join("|") !== normalizeTextArray(cur.zone).join("|");
        let nextLocation = explicitLocation || existingLocation;
        if (!explicitLocation && (!existingLocation || addressChanged)) {
          const geocoded = await geocodeAddressNominatimCore({
            indirizzo: nextIndirizzo,
            indirizzo_2: nextIndirizzo2,
            indirizzo_3: nextIndirizzo3,
            zone: nextZones,
          }).catch(() => null);
          if (geocoded) nextLocation = geocoded;
        }

        const updated = await edgeQuery(
          `UPDATE aziende SET
             nome = $1,
             categorie = $2${catParam.cast},
             sottocategorie = $3${subcatParam.cast},
             zone = $4${zoneParam.cast},
             piva = $5,
             descrizione = $6,
             telefono = $7,
             tipo_telefono = $8,
             email = $9,
             pec = $10,
             indirizzo = $11,
             indirizzo_2 = $12,
             indirizzo_3 = $13,
             sito = $14,
             whatsapp = $15,
             logo_url = $16,
             foto = $17::jsonb,
             emergenze = $18,
             emergenze_weekend = $19,
             emergenze_notturno = $20,
             emergenze_telefono = $21,
             verified = $22,
             verificato = $22,
             verificata = $22,
             is_verified = $22,
             verification_status = $23,
             verified_at = $24::timestamptz,
             plan = $25,
             piano = $25,
             is_premium = $26,
             subscription_status = $27,
             attivo = $28,
             suspended = $29,
             owner_id = $30,
             is_claimed = $31,
             location = $32::jsonb
           WHERE id::text = $33
           RETURNING *`,
          [
            nextNome,
            catParam.value,
            subcatParam.value,
            zoneParam.value,
            b.piva !== undefined ? String(b.piva).trim() : cur.piva || "",
            b.descrizione !== undefined ? String(b.descrizione) : cur.descrizione || "",
            nextTelefono,
            b.tipo_telefono !== undefined ? String(b.tipo_telefono).trim() : cur.tipo_telefono || "",
            nextEmail,
            nextPec,
            nextIndirizzo,
            nextIndirizzo2,
            nextIndirizzo3,
            b.sito !== undefined ? String(b.sito).trim() : cur.sito || "",
            b.whatsapp !== undefined ? String(b.whatsapp).trim() : cur.whatsapp || "",
            nextLogoUrl,
            JSON.stringify(nextFoto),
            b.emergenze !== undefined ? Boolean(b.emergenze) : Boolean(cur.emergenze),
            b.emergenze_weekend !== undefined ? Boolean(b.emergenze_weekend) : Boolean(cur.emergenze_weekend),
            b.emergenze_notturno !== undefined ? Boolean(b.emergenze_notturno) : Boolean(cur.emergenze_notturno),
            b.emergenze_telefono !== undefined ? String(b.emergenze_telefono).trim() : cur.emergenze_telefono || "",
            nextVerified,
            nextVerificationStatus,
            nextVerifiedAt,
            nextPlan,
            nextPremium,
            nextSubscriptionStatus,
            nextAttivo,
            nextSuspended,
            nextOwnerId,
            nextIsClaimed,
            nextLocation ? JSON.stringify(nextLocation) : null,
            aziendaId,
          ]
        );
        if (b.nome !== undefined) {
          await edgeQuery(`UPDATE company_reviews SET azienda_nome = $1 WHERE azienda_id::text = $2`, [nextNome, aziendaId]).catch(() => {});
        }

        const insertedProdotti: any[] = [];
        const seenPatchProdTitles = new Set<string>();
        for (const prod of parsedProdotti) {
          const batchKey = normalizeDuplicateTitleKeyCore(prod.titolo);
          if (!batchKey || seenPatchProdTitles.has(batchKey)) continue;
          seenPatchProdTitles.add(batchKey);
          const dup = await findDuplicateMercatinoEdge({
            titolo: prod.titolo,
            aziendaId,
            ownerId: nextOwnerId,
          });
          if (dup) continue;
          const prodId = adaptIdForColumn(schemaMeta, "mercatino", "id", null, { allowNull: false, generateIfEmpty: true })!;
          const prodCatId = await resolveProductCategoryIdEdge(prod.categoria_slug);
          const prodAzId = adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", aziendaId, { allowNull: true });
          const prodOwnerId = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", nextOwnerId, { allowNull: true });
          const extFoto = await externalizeFotoArrayEdge(prod.foto, `noleggio/${aziendaId}`, nextOwnerId || "admin");
          const extImg =
            (await externalizeImageDataUrlEdge(
              prod.immagine_url,
              `noleggio/${aziendaId}`,
              nextOwnerId || "admin",
              "prodotto.webp"
            )) ||
            extFoto[0]?.path ||
            null;
          const prodRes = await edgeQuery(
            `INSERT INTO mercatino (
               id, tipo, titolo, descrizione, categoria, sottocategoria,
               categoria_id, categoria_slug, categoria_path, comune, zona,
               prezzo, iva_inclusa, unita, unita_misura, modalita_prezzo, chiedi_info, stato, condizione, cauzione, disponibile, attivo, venduto,
               azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
               venditore_privato, owner_id, immagine_url, foto, created_by_admin, created_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6,
               $7, $8, $9, $10, $11,
               $12, $13, $14, $15, $16, $17, $18, $19, NULL, $20, $21, FALSE,
               $22, $23, $24, $25, $26, $27, $28,
               FALSE, $29, $30, $31::jsonb, TRUE, $32::timestamptz
             )
             RETURNING *`,
            [
              prodId,
              prod.tipo,
              prod.titolo,
              prod.descrizione,
              prod.categoria,
              prod.sottocategoria,
              prodCatId,
              prod.categoria_slug,
              prod.categoria_path,
              prod.comune,
              prod.zona,
              prod.prezzo,
              Boolean(prod.iva_inclusa),
              prod.unita,
              prod.unita,
              prod.modalita_prezzo,
              prod.chiedi_info,
              prod.stato,
              prod.condizione,
              prod.disponibile,
              prod.attivo,
              prodAzId,
              nextNome,
              nextVerified,
              nextTelefono,
              prod.contatto_telefono || nextTelefono,
              prod.telefono_whatsapp || String(b.whatsapp !== undefined ? b.whatsapp : cur.whatsapp || "") || nextTelefono,
              prod.email_contatto || nextEmail || nextPec,
              prodOwnerId,
              extImg,
              JSON.stringify(extFoto),
              nowIsoCore(),
            ]
          );
          insertedProdotti.push(mapMercatinoRow(prodRes.rows[0], false));
        }

        const loginUrl = resolveLoginUrl(getEdgeRequestOrigin(req));
        let welcomeEmailStatus: any = null;
        if (generateCredentials && sendWelcomeEmail) {
          const emailRes = await sendWelcomeCredentialsEmail({
            to: accountEmail,
            companyName: nextNome,
            loginUrl,
            temporaryPassword: generatedTempPassword,
          });
          welcomeEmailStatus = {
            requested: true,
            sent: emailRes.ok,
            id: emailRes.id || null,
            from: emailRes.from,
            to: emailRes.to,
            error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
          };
        }

        invalidateHeroStatsCacheEdge();
        return jsonRes({
          ok: true,
          item: mapAziendaRow(updated.rows[0], false),
          prodotti: insertedProdotti,
          credentials: generateCredentials
            ? {
                profile_id: nextOwnerId,
                email: accountEmail,
                temporary_password: generatedTempPassword,
                login_url: loginUrl,
                deve_cambiare_password: true,
              }
            : null,
          welcome_email: welcomeEmailStatus,
        });
      }

      if (adminAzMatch && method === "DELETE") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const aziendaId = decodeURIComponent(adminAzMatch[1]).trim();
        const delRes = await edgeQuery(`DELETE FROM aziende WHERE id::text = $1 RETURNING id`, [aziendaId]);
        if (!delRes.rows[0]) {
          return jsonRes({ detail: "Profilo azienda non trovato." }, 404);
        }
        await edgeQuery(`DELETE FROM company_reviews WHERE azienda_id::text = $1`, [aziendaId]).catch(() => {});
        invalidateHeroStatsCacheEdge();
        return jsonRes({ ok: true, id: aziendaId });
      }

      // ---------- ADMIN PRIVATI ----------
      const buildPrivatoNamePartsEdge = (input: {
        nome?: unknown;
        cognome?: unknown;
        full_name?: unknown;
        name?: unknown;
        email?: string;
      }) => {
        const rawNome = String(input.nome ?? "").trim();
        const rawCognome = String(input.cognome ?? "").trim();
        const rawFull = String(input.full_name ?? input.name ?? "").trim();
        const parts = rawFull ? rawFull.split(/\s+/).filter(Boolean) : [];
        const nome = rawNome || parts[0] || "";
        const cognome = rawCognome || (parts.length > 1 ? parts.slice(1).join(" ") : "");
        const fullName = `${nome} ${cognome}`.trim() || rawFull || (input.email ? input.email.split("@")[0] : "");
        const name = rawFull || fullName;
        return { nome, cognome, full_name: fullName, name };
      };

      if (method === "GET" && path === "/admin/privati") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ items: [], total: 0, all_total: 0, verified_total: 0, pending_total: 0, suspended_total: 0 });
        }
        const q = String(url.searchParams.get("q") || "").trim();
        const rawStatus = String(url.searchParams.get("status") || "all").trim().toLowerCase();
        const statusFilter = ["verified", "pending", "suspended"].includes(rawStatus) ? rawStatus : "all";
        const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));
        const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));

        const conditions: string[] = [`LOWER(COALESCE(role, 'privato')) = 'privato'`];
        const params: any[] = [];
        let pIdx = 1;

        if (statusFilter === "verified") {
          conditions.push(
            `COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(active, TRUE) = TRUE AND COALESCE(verified, verificato, FALSE) = TRUE`
          );
        } else if (statusFilter === "pending") {
          conditions.push(
            `COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(active, TRUE) = TRUE AND COALESCE(verified, verificato, FALSE) = FALSE`
          );
        } else if (statusFilter === "suspended") {
          conditions.push(
            `(COALESCE(suspended, FALSE) = TRUE OR COALESCE(attivo, TRUE) = FALSE OR COALESCE(active, TRUE) = FALSE)`
          );
        }

        if (q) {
          conditions.push(
            `(id::text ILIKE $${pIdx} OR COALESCE(name, '') ILIKE $${pIdx} OR COALESCE(nome, '') ILIKE $${pIdx} OR COALESCE(cognome, '') ILIKE $${pIdx} OR COALESCE(full_name, '') ILIKE $${pIdx} OR COALESCE(email, '') ILIKE $${pIdx} OR COALESCE(telefono, '') ILIKE $${pIdx} OR COALESCE(citta, '') ILIKE $${pIdx} OR COALESCE(provincia, '') ILIKE $${pIdx} OR COALESCE(cap, '') ILIKE $${pIdx} OR COALESCE(indirizzo, '') ILIKE $${pIdx})`
          );
          params.push(`%${q}%`);
          pIdx++;
        }

        const whereSql = `WHERE ${conditions.join(" AND ")}`;
        const [listRes, totalRes, countsRes] = await Promise.all([
          edgeQuery(
            `SELECT * FROM profili ${whereSql} ORDER BY created_at DESC, name ASC LIMIT $${pIdx++} OFFSET $${pIdx++}`,
            [...params, limit, offset]
          ),
          edgeQuery(`SELECT COUNT(*)::int AS total FROM profili ${whereSql}`, params),
          edgeQuery(
            `SELECT
               COUNT(*)::int AS all_total,
               COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(active, TRUE) = TRUE AND COALESCE(verified, verificato, FALSE) = TRUE)::int AS verified_total,
               COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(active, TRUE) = TRUE AND COALESCE(verified, verificato, FALSE) = FALSE)::int AS pending_total,
               COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = TRUE OR COALESCE(attivo, TRUE) = FALSE OR COALESCE(active, TRUE) = FALSE)::int AS suspended_total
             FROM profili
             WHERE LOWER(COALESCE(role, 'privato')) = 'privato'`
          ),
        ]);

        const c = countsRes.rows[0] || {};
        return jsonRes({
          items: listRes.rows.map((r: any) => mapProfiloRow(r)).filter(Boolean),
          total: Number(totalRes.rows[0]?.total ?? 0),
          all_total: Number(c.all_total ?? 0),
          verified_total: Number(c.verified_total ?? 0),
          pending_total: Number(c.pending_total ?? 0),
          suspended_total: Number(c.suspended_total ?? 0),
        });
      }

      if (method === "POST" && path === "/admin/privati") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const b = await readJsonBody(req);
        const email = String(b.email || "").trim().toLowerCase();
        if (!isValidEmail(email)) {
          return jsonRes({ detail: "Inserisci un indirizzo email valido." }, 400);
        }
        const names = buildPrivatoNamePartsEdge({
          nome: b.nome,
          cognome: b.cognome,
          full_name: b.full_name,
          name: b.name,
          email,
        });
        if (!names.nome || names.full_name.length < 2) {
          return jsonRes({ detail: "Inserisci il nome dell'utente privato (almeno 2 caratteri)." }, 400);
        }
        const dup = await edgeQuery(`SELECT id FROM profili WHERE LOWER(email) = $1 LIMIT 1`, [email]);
        if (dup.rows.length > 0) {
          return jsonRes({ detail: "Esiste già un account con questa email." }, 400);
        }
        const schemaMeta = await getEdgeSchemaMeta();
        const id = adaptIdForColumn(schemaMeta, "profili", "id", null, { allowNull: false, generateIfEmpty: true })!;
        const rawPassword = String(b.password || "").trim();
        const pwHash = rawPassword.length >= 6 ? hashPasswordCore(rawPassword) : `!admin-${newUuidOrHex()}`;
        const createdAt = nowIsoCore();
        try {
          const inserted = await edgeQuery(
            `INSERT INTO profili (
               id, email, password_hash, name, nome, cognome, full_name, role, telefono,
               citta, provincia, cap, indirizzo, verificato, verified, attivo, active, suspended, note_admin, created_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, 'privato', $8,
               $9, $10, $11, $12, FALSE, FALSE, TRUE, TRUE, FALSE, $13, $14::timestamptz
             ) RETURNING *`,
            [
              id,
              email,
              pwHash,
              names.name,
              names.nome,
              names.cognome,
              names.full_name,
              String(b.telefono || "").trim(),
              String(b.citta || "").trim(),
              String(b.provincia || "").trim().toUpperCase().slice(0, 10),
              String(b.cap || "").trim(),
              String(b.indirizzo || "").trim(),
              String(b.note_admin || "").trim(),
              createdAt,
            ]
          );
          return jsonRes({ ok: true, item: mapProfiloRow(inserted.rows[0]) }, 201);
        } catch (err: any) {
          if (String(err?.code || "") === "23505") {
            return jsonRes({ detail: "Esiste già un account con questa email." }, 400);
          }
          throw err;
        }
      }

      if (method === "POST" && path === "/admin/privati/import") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const b = await readJsonBody(req);
        const mode = String(b.mode || "upsert").toLowerCase() === "skip" ? "skip" : "upsert";
        const formatRaw = String(b.format || "auto").toLowerCase();
        const format = (["auto", "json", "csv"].includes(formatRaw) ? formatRaw : "auto") as "auto" | "json" | "csv";

        let rawRows: Array<Record<string, any>> = [];
        try {
          if (Array.isArray(b.rows)) {
            rawRows = b.rows;
          } else if (Array.isArray(b.data)) {
            rawRows = b.data;
          } else if (typeof b.data === "string" && b.data.trim()) {
            rawRows = parseImportPayload(b.data, format);
          } else {
            return jsonRes({ detail: "Fornisci un payload JSON o CSV valido con almeno un utente privato." }, 400);
          }
        } catch (err: any) {
          return jsonRes({ detail: err?.message || "Formato JSON/CSV non valido." }, 400);
        }
        if (rawRows.length === 0) {
          return jsonRes({ detail: "Nessuna riga trovata da importare." }, 400);
        }
        if (rawRows.length > 500) {
          return jsonRes({ detail: "Massimo 500 utenti privati per singola importazione." }, 400);
        }

        const errors: Array<{ row: number; email?: string; error: string }> = [];
        const preparedRows: any[] = [];
        const seenEmails = new Set<string>();
        for (let i = 0; i < rawRows.length; i++) {
          const raw = rawRows[i] || {};
          const email = String(raw.email || "").trim().toLowerCase();
          if (!isValidEmail(email)) {
            errors.push({ row: i + 1, email: email || undefined, error: "Indirizzo email mancante o non valido." });
            continue;
          }
          if (seenEmails.has(email)) {
            errors.push({ row: i + 1, email, error: "Email duplicata all'interno dello stesso file." });
            continue;
          }
          seenEmails.add(email);
          const names = buildPrivatoNamePartsEdge({
            nome: raw.nome ?? raw.first_name,
            cognome: raw.cognome ?? raw.last_name,
            full_name: raw.full_name,
            name: raw.name,
            email,
          });
          if (!names.nome && !names.full_name) {
            errors.push({ row: i + 1, email, error: "Nome mancante." });
            continue;
          }
          const rawPw = String(raw.password || "").trim();
          const pwHash = raw.password_hash
            ? String(raw.password_hash).trim()
            : rawPw
              ? hashPasswordCore(rawPw)
              : `!imported-${newUuidOrHex()}`;
          preparedRows.push({
            rowNumber: i + 1,
            email,
            nome: names.nome,
            cognome: names.cognome,
            full_name: names.full_name,
            name: names.name,
            telefono: String(raw.telefono || raw.phone || "").trim(),
            citta: String(raw.citta || raw.city || raw.comune || "").trim(),
            provincia: String(raw.provincia || raw.prov || "").trim().toUpperCase().slice(0, 10),
            cap: String(raw.cap || raw.postal_code || "").trim(),
            indirizzo: String(raw.indirizzo || raw.address || "").trim(),
            note_admin: String(raw.note_admin || raw.note || "").trim(),
            password_hash: pwHash,
          });
        }
        if (preparedRows.length === 0) {
          return jsonRes({ detail: errors[0]?.error || "Nessun utente privato valido trovato nelle righe fornite.", errors }, 400);
        }

        const schemaMeta = await getEdgeSchemaMeta();
        let imported = 0;
        let updated = 0;
        let skipped = 0;
        const savedItems: any[] = [];
        for (const r of preparedRows) {
          const existingRes = await edgeQuery(`SELECT id, role FROM profili WHERE LOWER(email) = $1 LIMIT 1`, [r.email]);
          const existing = existingRes.rows[0];
          if (existing) {
            if (String(existing.role || "privato").toLowerCase() !== "privato") {
              errors.push({
                row: r.rowNumber,
                email: r.email,
                error: "Email già associata ad un account aziendale o amministratore.",
              });
              skipped++;
              continue;
            }
            if (mode === "skip") {
              skipped++;
              continue;
            }
            const upRes = await edgeQuery(
              `UPDATE profili
               SET name = $1, nome = $2, cognome = $3, full_name = $4, telefono = $5,
                   citta = $6, provincia = $7, cap = $8, indirizzo = $9,
                   note_admin = CASE WHEN $10 <> '' THEN $10 ELSE note_admin END
               WHERE id::text = $11
               RETURNING *`,
              [r.name, r.nome, r.cognome, r.full_name, r.telefono, r.citta, r.provincia, r.cap, r.indirizzo, r.note_admin, String(existing.id)]
            );
            if (upRes.rows[0]) savedItems.push(mapProfiloRow(upRes.rows[0]));
            updated++;
            continue;
          }
          const id = adaptIdForColumn(schemaMeta, "profili", "id", null, { allowNull: false, generateIfEmpty: true })!;
          const insRes = await edgeQuery(
            `INSERT INTO profili (
               id, email, password_hash, name, nome, cognome, full_name, role, telefono,
               citta, provincia, cap, indirizzo, verificato, verified, attivo, active, suspended, note_admin, created_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, 'privato', $8,
               $9, $10, $11, $12, FALSE, FALSE, TRUE, TRUE, FALSE, $13, $14::timestamptz
             ) RETURNING *`,
            [id, r.email, r.password_hash, r.name, r.nome, r.cognome, r.full_name, r.telefono, r.citta, r.provincia, r.cap, r.indirizzo, r.note_admin, nowIsoCore()]
          );
          if (insRes.rows[0]) savedItems.push(mapProfiloRow(insRes.rows[0]));
          imported++;
        }
        return jsonRes({ ok: true, imported, updated, skipped, total_rows: rawRows.length, errors, items: savedItems });
      }

      const adminPrivatoMatch = path.match(/^\/admin\/privati\/([^/]+)$/);
      if (adminPrivatoMatch && (method === "PUT" || method === "PATCH")) {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const privatoId = decodeURIComponent(adminPrivatoMatch[1]).trim();
        const b = await readJsonBody(req);
        const existingRes = await edgeQuery(`SELECT * FROM profili WHERE id::text = $1 LIMIT 1`, [privatoId]);
        const cur = existingRes.rows[0];
        if (!cur || String(cur.role || "privato").toLowerCase() !== "privato") {
          return jsonRes({ detail: "Utente privato non trovato." }, 404);
        }
        const nextEmail = b.email !== undefined ? String(b.email || "").trim().toLowerCase() : String(cur.email);
        if (!isValidEmail(nextEmail)) {
          return jsonRes({ detail: "Indirizzo email non valido." }, 400);
        }
        if (nextEmail !== String(cur.email).toLowerCase()) {
          const dup = await edgeQuery(
            `SELECT id FROM profili WHERE LOWER(email) = $1 AND id::text <> $2 LIMIT 1`,
            [nextEmail, privatoId]
          );
          if (dup.rows.length > 0) {
            return jsonRes({ detail: "Esiste già un altro account con questa email." }, 400);
          }
        }
        const curMapped = mapProfiloRow(cur)!;
        const names = buildPrivatoNamePartsEdge({
          nome: b.nome !== undefined ? b.nome : curMapped.nome,
          cognome: b.cognome !== undefined ? b.cognome : curMapped.cognome,
          full_name: b.full_name,
          name: b.name,
          email: nextEmail,
        });
        const nextVerified =
          b.verified !== undefined || b.verificato !== undefined
            ? Boolean(b.verified ?? b.verificato)
            : curMapped.verified;
        const nextSuspended =
          b.suspended !== undefined
            ? Boolean(b.suspended)
            : b.attivo !== undefined || b.active !== undefined
              ? !Boolean(b.attivo ?? b.active)
              : curMapped.suspended;
        const nextAttivo = !nextSuspended;

        const updatedRes = await edgeQuery(
          `UPDATE profili
           SET email = $1, name = $2, nome = $3, cognome = $4, full_name = $5, telefono = $6,
               citta = $7, provincia = $8, cap = $9, indirizzo = $10, note_admin = $11,
               verificato = $12, verified = $13, attivo = $14, active = $15, suspended = $16
           WHERE id::text = $17
           RETURNING *`,
          [
            nextEmail,
            names.full_name || names.name,
            names.nome,
            names.cognome,
            names.full_name,
            b.telefono !== undefined ? String(b.telefono || "").trim() : curMapped.telefono,
            b.citta !== undefined ? String(b.citta || "").trim() : curMapped.citta,
            b.provincia !== undefined ? String(b.provincia || "").trim().toUpperCase().slice(0, 10) : curMapped.provincia,
            b.cap !== undefined ? String(b.cap || "").trim() : curMapped.cap,
            b.indirizzo !== undefined ? String(b.indirizzo || "").trim() : curMapped.indirizzo,
            b.note_admin !== undefined ? String(b.note_admin || "").trim() : curMapped.note_admin,
            nextVerified,
            nextVerified,
            nextAttivo,
            nextAttivo,
            nextSuspended,
            privatoId,
          ]
        );
        return jsonRes({ ok: true, item: mapProfiloRow(updatedRes.rows[0]) });
      }

      if (adminPrivatoMatch && method === "DELETE") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const privatoId = decodeURIComponent(adminPrivatoMatch[1]).trim();
        const existing = await edgeQuery(`SELECT id, role FROM profili WHERE id::text = $1 LIMIT 1`, [privatoId]);
        if (!existing.rows[0] || String(existing.rows[0].role || "privato").toLowerCase() !== "privato") {
          return jsonRes({ detail: "Utente privato non trovato." }, 404);
        }
        await edgeQuery(`DELETE FROM notifiche WHERE user_id::text = $1`, [privatoId]).catch(() => {});
        await edgeQuery(`DELETE FROM preferiti WHERE user_id::text = $1`, [privatoId]).catch(() => {});
        await edgeQuery(`DELETE FROM preferiti_annunci WHERE user_id::text = $1`, [privatoId]).catch(() => {});
        await edgeQuery(`DELETE FROM profili WHERE id::text = $1 AND LOWER(COALESCE(role, 'privato')) = 'privato'`, [privatoId]);
        return jsonRes({ ok: true, id: privatoId });
      }

      const adminPrivatoInviteMatch = path.match(/^\/admin\/privati\/([^/]+)\/platform-review-invite$/);
      if (adminPrivatoInviteMatch && method === "POST") {
        const noStore = new Headers({ "Cache-Control": "no-store" });
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 503, noStore);
        }
        const privatoId = decodeURIComponent(adminPrivatoInviteMatch[1] || "").trim();
        const body: Record<string, any> = await readJsonBody(req).catch(() => ({}));
        const origin = resolveCanonicalPublicOrigin(url.origin);
        const result = await handleAdminCreatePlatformReviewInvite(edgeQuery, privatoId, {
          expiresInDays: body?.expires_in_days,
          origin,
        });
        return jsonRes(result.body, result.status, noStore);
      }

      const adminPrivatoInviteEmailMatch = path.match(/^\/admin\/privati\/([^/]+)\/platform-review-invite\/email$/);
      if (adminPrivatoInviteEmailMatch && method === "POST") {
        const noStore = new Headers({ "Cache-Control": "no-store" });
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 503, noStore);
        }
        const privatoId = decodeURIComponent(adminPrivatoInviteEmailMatch[1] || "").trim();
        const body: Record<string, any> = await readJsonBody(req).catch(() => ({}));
        const origin = resolveCanonicalPublicOrigin(url.origin);

        const profRes = await edgeQuery(
          `SELECT id, email, name, full_name, nome, cognome, role, suspended, attivo, active
           FROM profili
           WHERE id::text = $1
           LIMIT 1`,
          [privatoId]
        );
        const prof = profRes.rows?.[0];
        if (!prof || String(prof.role || "privato").trim().toLowerCase() !== "privato") {
          return jsonRes({ detail: "Utente privato non trovato." }, 404, noStore);
        }
        if (Boolean(prof.suspended) || prof.attivo === false || prof.active === false) {
          return jsonRes({ detail: "L'utente privato risulta sospeso o non attivo." }, 400, noStore);
        }
        const targetEmail = String(prof.email || "").trim().toLowerCase();
        if (!isValidEmail(targetEmail)) {
          return jsonRes({ detail: "Questo utente non ha un indirizzo email valido." }, 400, noStore);
        }

        let reviewUrl = "";
        const providedToken = String(body?.token || "").trim();
        if (providedToken) {
          const verified = verifyPlatformReviewInviteToken(providedToken);
          if (verified.valid && verified.payload?.sub === String(prof.id).trim()) {
            reviewUrl = `${origin}/recensione-piattaforma?token=${encodeURIComponent(providedToken)}`;
          }
        }
        if (!reviewUrl) {
          const created = await handleAdminCreatePlatformReviewInvite(edgeQuery, privatoId, {
            expiresInDays: body?.expires_in_days,
            origin,
          });
          if (created.status >= 400 || !created.body?.review_url) {
            return jsonRes(created.body, created.status, noStore);
          }
          reviewUrl = String(created.body.review_url);
        }

        const rawFirst = String(prof.nome || prof.full_name || prof.name || "").trim();
        const recipientName = rawFirst && !rawFirst.includes("@") ? rawFirst.split(/\s+/)[0] : "";
        const customMessage = typeof body?.message === "string" ? body.message.trim().slice(0, 2000) : "";
        const customSubject = typeof body?.subject === "string" ? body.subject.trim().slice(0, 180) : "";

        const emailRes = await sendPlatformReviewInviteEmail({
          to: targetEmail,
          recipientName,
          reviewUrl,
          subject: customSubject || undefined,
          customMessage: customMessage || undefined,
        });

        if (!emailRes.ok) {
          return jsonRes(
            {
              ok: false,
              detail: emailRes.error || "Invio email non riuscito.",
              to: emailRes.to,
              from: emailRes.from,
            },
            emailRes.status || 502,
            noStore
          );
        }

        return jsonRes(
          {
            ok: true,
            id: emailRes.id || null,
            to: emailRes.to,
            from: emailRes.from,
            review_url: reviewUrl,
          },
          200,
          noStore
        );
      }

      if (method === "GET" && path === "/admin/mercatino") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ items: [], total: 0, all_total: 0, active_total: 0, suspended_total: 0, sold_total: 0 });
        }
        const q = String(url.searchParams.get("q") || "").trim();
        const aziendaId = String(url.searchParams.get("azienda_id") || "").trim();
        const tipoRaw = String(url.searchParams.get("tipo") || "all").trim().toLowerCase();
        const tipo = ["noleggio", "usato", "nuovo", "vendita", "marketplace"].includes(tipoRaw) ? tipoRaw : "all";
        const statusRaw = String(url.searchParams.get("status") || "all").trim().toLowerCase();
        const statusFilter = ["active", "suspended", "sold"].includes(statusRaw) ? statusRaw : "all";
        const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));
        const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));

        const conditions: string[] = [];
        const params: any[] = [];
        let pIdx = 1;

        if (tipo === "nuovo") {
          conditions.push(
            `(tipo = 'nuovo' OR LOWER(COALESCE(condizione, '')) = 'nuovo' OR (tipo IN ('vendita', 'usato', 'marketplace') AND LOWER(COALESCE(stato, '')) = 'nuovo'))`
          );
        } else if (tipo === "usato") {
          conditions.push(
            `(tipo IN ('vendita', 'usato', 'marketplace') AND LOWER(COALESCE(condizione, '')) <> 'nuovo' AND LOWER(COALESCE(stato, '')) <> 'nuovo')`
          );
        } else if (tipo === "vendita" || tipo === "marketplace") {
          conditions.push(`tipo IN ('vendita', 'usato', 'marketplace', 'nuovo')`);
        } else if (tipo === "noleggio") {
          conditions.push(`(tipo = 'noleggio' OR tipo IS NULL OR tipo = '')`);
        }
        if (statusFilter === "active") {
          conditions.push(`COALESCE(attivo, TRUE) = TRUE AND COALESCE(disponibile, TRUE) = TRUE AND COALESCE(venduto, FALSE) = FALSE`);
        } else if (statusFilter === "suspended") {
          conditions.push(`(COALESCE(attivo, TRUE) = FALSE OR COALESCE(disponibile, TRUE) = FALSE) AND COALESCE(venduto, FALSE) = FALSE`);
        } else if (statusFilter === "sold") {
          conditions.push(`COALESCE(venduto, FALSE) = TRUE`);
        }
        if (aziendaId) {
          conditions.push(`azienda_id::text = $${pIdx++}`);
          params.push(aziendaId);
        }
        if (q) {
          conditions.push(
            `(id::text ILIKE $${pIdx} OR COALESCE(titolo, '') ILIKE $${pIdx} OR COALESCE(descrizione, '') ILIKE $${pIdx} OR COALESCE(categoria, '') ILIKE $${pIdx} OR COALESCE(sottocategoria, '') ILIKE $${pIdx} OR COALESCE(categoria_path, '') ILIKE $${pIdx} OR COALESCE(comune, '') ILIKE $${pIdx} OR COALESCE(zona, '') ILIKE $${pIdx} OR COALESCE(azienda_nome, '') ILIKE $${pIdx})`
          );
          params.push(`%${q}%`);
          pIdx++;
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.map((c) => `m.${c}`).join(" AND ")}` : "";
        const schemaMeta = await getEdgeSchemaMeta().catch(() => null);
        const mercOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "mercatino", "m");
        const [listRes, totalRes, countsRes] = await Promise.all([
          edgeQuery(
            `SELECT m.*,
                    COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
                    COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
                    COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email
             FROM mercatino m
             LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
             ${whereSql}
             ORDER BY ${mercOrderCreated} DESC, m.titolo ASC
             LIMIT $${pIdx++} OFFSET $${pIdx++}`,
            [...params, limit, offset]
          ),
          edgeQuery(`SELECT COUNT(*)::int AS total FROM mercatino m ${whereSql}`, params),
          edgeQuery(
            `SELECT
               COUNT(*)::int AS all_total,
               COUNT(*) FILTER (WHERE COALESCE(attivo, TRUE) = TRUE AND COALESCE(disponibile, TRUE) = TRUE AND COALESCE(venduto, FALSE) = FALSE)::int AS active_total,
               COUNT(*) FILTER (WHERE (COALESCE(attivo, TRUE) = FALSE OR COALESCE(disponibile, TRUE) = FALSE) AND COALESCE(venduto, FALSE) = FALSE)::int AS suspended_total,
               COUNT(*) FILTER (WHERE COALESCE(venduto, FALSE) = TRUE)::int AS sold_total
             FROM mercatino`
          ),
        ]);
        const c = countsRes.rows[0] || {};
        return jsonRes({
          items: listRes.rows.map((r: any) => mapMercatinoRow(r, false)),
          total: Number(totalRes.rows[0]?.total ?? 0),
          all_total: Number(c.all_total ?? 0),
          active_total: Number(c.active_total ?? 0),
          suspended_total: Number(c.suspended_total ?? 0),
          sold_total: Number(c.sold_total ?? 0),
        });
      }

      if (method === "POST" && path === "/admin/mercatino/upload-foto") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
        }
        const fd = await req.formData().catch(() => null);
        if (!fd) return jsonRes({ detail: "Richiesta multipart non valida." }, 400);
        const files = (await extractUploadedFilesEdge(fd, ["files", "file", "foto"])).slice(0, 10);
        if (files.length === 0) {
          return jsonRes({ detail: "Seleziona almeno una foto da caricare." }, 400);
        }
        const mimes: string[] = [];
        for (const f of files) {
          const mime = resolveImageMimeEdge(f.mime, f.name);
          if (!mime) {
            return jsonRes({ detail: `Formato non supportato per ${f.name || "il file"}: usa JPG, PNG o WEBP.` }, 400);
          }
          if (f.size > 5 * 1024 * 1024) {
            return jsonRes({ detail: `Il file ${f.name || ""} supera i 5 MB consentiti.` }, 400);
          }
          mimes.push(mime);
        }
        const rawAz = String(url.searchParams.get("azienda_id") || fd.get("azienda_id") || "general").trim();
        const safeAz = rawAz.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general";
        const prefix = `noleggio/${safeAz}`;
        const entries = await storeFileBlobsBatchEdge(
          "admin",
          files.map((f, i) => ({
            prefix,
            bytes: f.bytes,
            mimeType: mimes[i],
            filename: f.name || `noleggio-${i + 1}.jpg`,
            isPublic: true,
          }))
        );
        return jsonRes(
          {
            ok: true,
            files: entries.map((e) => ({
              id: e.id,
              path: `/api/files/${e.path}`,
              storage_path: e.path,
              filename: e.filename,
              created_at: e.created_at,
            })),
          },
          201
        );
      }

      if (method === "POST" && path === "/admin/mercatino") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const schemaMeta = await getEdgeSchemaMeta();
        const b = await readJsonBody(req);
        const titolo = String(b.titolo || "").trim();
        if (!titolo) {
          return jsonRes({ detail: "Il titolo del prodotto è obbligatorio." }, 400);
        }
        const condRaw = String(b.condizione ?? b.stato ?? "").trim().toLowerCase();
        const tipoRaw = String(b.tipo || (condRaw ? (condRaw === "usato" ? "usato" : "nuovo") : "usato")).trim().toLowerCase();
        const tipo =
          tipoRaw === "noleggio"
            ? "noleggio"
            : tipoRaw === "nuovo" || condRaw === "nuovo"
              ? "nuovo"
              : "usato";
        const isNoleggio = tipo === "noleggio";
        const condizione = isNoleggio ? null : tipo === "nuovo" ? "nuovo" : normalizeProductCondizione(b.condizione ?? b.stato, "usato");
        if (b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "") {
          const rawStr = String(b.prezzo).trim().toLowerCase();
          const isTrattativaKeyword = ["chiedi info", "chiedi_info", "trattativa", "trattativa riservata", "su richiesta", "info", "da concordare", "n/d"].includes(rawStr);
          if (!isTrattativaKeyword) {
            const pNum = Number(b.prezzo);
            if (!Number.isFinite(pNum) || pNum < 0) {
              return jsonRes({ detail: "Inserisci un prezzo valido." }, 400);
            }
          }
        }
        const pricing = normalizeNoleggioPricingCore({
          tipo,
          prezzo: b.prezzo,
          unita: b.unita,
          unita_misura: b.unita_misura,
          modalita_prezzo: b.modalita_prezzo,
          chiedi_info: b.chiedi_info,
          iva_inclusa: b.iva_inclusa,
        });
        const prezzo = pricing.prezzo;
        const ivaInclusa = pricing.iva_inclusa;
        const defaultCat = isNoleggio ? "Edilizia" : "Vendita & Usato";

        const catFields = buildResolvedAnnuncioCategoryFieldsEdge(b.categoria || defaultCat, b.sottocategoria, b.categoria_slug);
        const categoria = catFields.categoria || defaultCat;
        const sottocategoria = catFields.sottocategoria;
        const categoriaSlug = catFields.categoria_slug;
        const categoriaPath = catFields.categoria_path;
        let comune = String(b.comune || b.zona || "").trim();
        let zona = String(b.zona || b.comune || "").trim();
        const descrizione = String(b.descrizione || "").trim();
        const unita = pricing.unita;
        const stato = isNoleggio
          ? (b.stato ? String(b.stato).trim() : null)
          : condizione === "nuovo"
            ? "Nuovo"
            : String(b.stato || "Buono").trim();
        const cauzioneRaw = b.cauzione !== undefined && b.cauzione !== null && b.cauzione !== "" ? Number(b.cauzione) : null;
        const cauzione = cauzioneRaw !== null && Number.isFinite(cauzioneRaw) ? cauzioneRaw : null;
        const attivo = b.attivo !== undefined ? Boolean(b.attivo) : true;
        const disponibile = b.disponibile !== undefined ? Boolean(b.disponibile) : attivo;
        const venduto = Boolean(b.venduto);
        const venditorePrivato = Boolean(b.venditore_privato);
        const rawAziendaId = venditorePrivato ? null : normalizeNullableId(b.azienda_id);
        let aziendaNome = String(b.azienda_nome || "").trim();
        let aziendaVerified = Boolean(b.azienda_verified);
        let aziendaTelefono = String(b.azienda_telefono || b.contatto_telefono || "").trim();
        let contattoTelefono = String(b.contatto_telefono || b.azienda_telefono || "").trim();
        let telefonoWhatsapp = String(b.telefono_whatsapp ?? b.whatsapp ?? "").trim();
        let emailContatto = String(b.email_contatto ?? b.azienda_email ?? "").trim().toLowerCase();
        let rawOwnerId = normalizeNullableId(b.owner_id);

        if (rawAziendaId && !venditorePrivato) {
          const azRes = await edgeQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [rawAziendaId]);
          if (azRes.rows[0]) {
            const azRow = azRes.rows[0];
            if (!aziendaNome) aziendaNome = String(azRow.nome || "");
            aziendaVerified = Boolean(azRow.is_verified ?? azRow.verificata ?? azRow.verified);
            if (!aziendaTelefono) aziendaTelefono = String(azRow.telefono || "");
            if (!contattoTelefono) contattoTelefono = String(azRow.telefono || "");
            if (!telefonoWhatsapp) telefonoWhatsapp = String(azRow.whatsapp || azRow.telefono || "").trim();
            if (!emailContatto) emailContatto = String(azRow.email || "").trim().toLowerCase();
            if (!comune && Array.isArray(azRow.zone) && azRow.zone[0]) comune = String(azRow.zone[0] || "").trim();
            if (!zona && Array.isArray(azRow.zone) && azRow.zone[0]) zona = String(azRow.zone[0] || "").trim();
            if (!rawOwnerId) rawOwnerId = normalizeNullableId(azRow.owner_id);
          }
        }
        if (!telefonoWhatsapp) telefonoWhatsapp = contattoTelefono || aziendaTelefono;

        const duplicateItem = await findDuplicateMercatinoEdge({
          titolo,
          aziendaId: venditorePrivato ? null : rawAziendaId,
          ownerId: rawOwnerId,
          venditorePrivato,
        });
        if (duplicateItem) {
          return jsonRes(
            { detail: `Articolo duplicato: esiste già "${duplicateItem.titolo}" per questa azienda.` },
            409
          );
        }

        const azFolder = (rawAziendaId || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general";
        const foto = await externalizeFotoArrayEdge(b.foto, `noleggio/${azFolder}`, rawOwnerId || "admin");
        const immagineUrl =
          (await externalizeImageDataUrlEdge(
            b.immagine_url ? String(b.immagine_url).trim() : null,
            `noleggio/${azFolder}`,
            rawOwnerId || "admin",
            "prodotto.webp"
          )) ||
          foto[0]?.path ||
          null;
        const id = adaptIdForColumn(schemaMeta, "mercatino", "id", b.id, { allowNull: false, generateIfEmpty: true })!;
        const aziendaIdParam = venditorePrivato
          ? null
          : adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", rawAziendaId, { allowNull: true });
        const ownerIdParam = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", rawOwnerId, { allowNull: true });
        const createdAt = nowIsoCore();
        const categoriaId = await resolveProductCategoryIdEdge(categoriaSlug);

        const inserted = await edgeQuery(
          `INSERT INTO mercatino (
             id, tipo, titolo, descrizione, categoria, sottocategoria,
             categoria_id, categoria_slug, categoria_path, comune, zona,
             prezzo, iva_inclusa, unita, unita_misura, modalita_prezzo, chiedi_info, stato, condizione, cauzione, disponibile, attivo, venduto,
             azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
             venditore_privato, owner_id, immagine_url, foto, created_by_admin, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23,
             $24, $25, $26, $27, $28, $29, $30,
             $31, $32, $33, $34::jsonb, TRUE, $35::timestamptz
           )
           RETURNING *`,
          [
            id,
            tipo,
            titolo,
            descrizione,
            categoria,
            sottocategoria,
            categoriaId,
            categoriaSlug,
            categoriaPath,
            comune,
            zona,
            prezzo,
            ivaInclusa,
            unita,
            unita,
            pricing.modalita_prezzo,
            pricing.chiedi_info,
            stato,
            condizione,
            cauzione,
            disponibile,
            attivo,
            venduto,
            aziendaIdParam,
            aziendaNome,
            venditorePrivato ? false : aziendaVerified,
            aziendaTelefono,
            contattoTelefono,
            telefonoWhatsapp,
            emailContatto,
            venditorePrivato,
            ownerIdParam,
            immagineUrl,
            JSON.stringify(foto),
            createdAt,
          ]
        );
        return jsonRes({ ok: true, item: mapMercatinoRow(inserted.rows[0], false) }, 201);
      }

      const adminMercMatch = path.match(/^\/admin\/mercatino\/([^/]+)$/);
      if (adminMercMatch && method === "PUT") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const schemaMeta = await getEdgeSchemaMeta();
        const annuncioId = decodeURIComponent(adminMercMatch[1]).trim();
        const b = await readJsonBody(req);
        const existing = await edgeQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [annuncioId]);
        if (!existing.rows[0]) {
          return jsonRes({ detail: "Prodotto non trovato." }, 404);
        }
        const cur = existing.rows[0];
        const nextTitolo = b.titolo !== undefined ? String(b.titolo).trim() : cur.titolo;
        if (!nextTitolo) {
          return jsonRes({ detail: "Il titolo del prodotto è obbligatorio." }, 400);
        }
        const nextTipoRaw = b.tipo !== undefined ? String(b.tipo).trim().toLowerCase() : String(cur.tipo || "noleggio");
        const nextCondRaw = b.condizione !== undefined ? String(b.condizione || "").trim().toLowerCase() : String(cur.condizione || "").trim().toLowerCase();
        const nextTipo =
          nextTipoRaw === "noleggio"
            ? "noleggio"
            : nextTipoRaw === "nuovo" || (["vendita", "usato", "marketplace"].includes(nextTipoRaw) && nextCondRaw === "nuovo")
              ? "nuovo"
              : "usato";
        const nextCondizione =
          nextTipo === "noleggio"
            ? null
            : nextTipo === "nuovo"
              ? "nuovo"
              : normalizeProductCondizione(b.condizione ?? b.stato ?? cur.condizione ?? cur.stato, "usato");
        if (nextTipo !== "noleggio" && b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "") {
          const rawStr = String(b.prezzo).trim().toLowerCase();
          const isTrattativaKeyword = ["chiedi info", "chiedi_info", "trattativa", "trattativa riservata", "su richiesta", "info", "da concordare", "n/d"].includes(rawStr);
          if (!isTrattativaKeyword) {
            const pNum = Number(b.prezzo);
            if (!Number.isFinite(pNum) || pNum < 0) {
              return jsonRes({ detail: "Prezzo non valido." }, 400);
            }
          }
        }
        const hasExplicitSalePrice =
          b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "";
        const pricing =
          nextTipo === "noleggio"
            ? normalizeNoleggioPricingCore({
                tipo: "noleggio",
                prezzo: b.prezzo !== undefined ? b.prezzo : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info" ? null : cur.prezzo,
                unita: b.unita !== undefined ? b.unita : cur.unita,
                unita_misura: b.unita_misura !== undefined ? b.unita_misura : cur.unita_misura,
                modalita_prezzo: b.modalita_prezzo !== undefined ? b.modalita_prezzo : cur.modalita_prezzo,
                chiedi_info: b.chiedi_info !== undefined ? b.chiedi_info : cur.chiedi_info,
                iva_inclusa: b.iva_inclusa !== undefined ? b.iva_inclusa : cur.iva_inclusa,
              })
            : normalizeNoleggioPricingCore({
                tipo: nextTipo,
                prezzo:
                  b.prezzo !== undefined
                    ? b.prezzo
                    : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info"
                      ? null
                      : cur.prezzo,
                modalita_prezzo:
                  b.modalita_prezzo !== undefined
                    ? b.modalita_prezzo
                    : hasExplicitSalePrice && b.chiedi_info !== true
                      ? "fisso"
                      : cur.modalita_prezzo,
                chiedi_info:
                  b.chiedi_info !== undefined
                    ? b.chiedi_info
                    : hasExplicitSalePrice
                      ? false
                      : cur.chiedi_info,
                iva_inclusa: b.iva_inclusa !== undefined ? b.iva_inclusa : cur.iva_inclusa,
              });
        const nextPrezzo = pricing.prezzo;
        const nextIvaInclusa = pricing.iva_inclusa;
        const nextAttivo = b.attivo !== undefined ? Boolean(b.attivo) : Boolean(cur.attivo ?? true);
        const nextDisponibile =
          b.disponibile !== undefined
            ? Boolean(b.disponibile)
            : b.attivo !== undefined
              ? Boolean(b.attivo)
              : Boolean(cur.disponibile ?? true);
        const nextVenduto = b.venduto !== undefined ? Boolean(b.venduto) : Boolean(cur.venduto);
        const nextVenditorePrivato =
          b.venditore_privato !== undefined ? Boolean(b.venditore_privato) : Boolean(cur.venditore_privato);
        let nextAziendaId =
          b.azienda_id !== undefined ? normalizeNullableId(b.azienda_id) : normalizeNullableId(cur.azienda_id);
        let nextAziendaNome = b.azienda_nome !== undefined ? String(b.azienda_nome || "").trim() : String(cur.azienda_nome || "");
        let nextAziendaVerified =
          b.azienda_verified !== undefined ? Boolean(b.azienda_verified) : Boolean(cur.azienda_verified);
        let nextContattoTel =
          b.contatto_telefono !== undefined ? String(b.contatto_telefono || "").trim() : String(cur.contatto_telefono || "");
        let nextAzTel =
          b.azienda_telefono !== undefined ? String(b.azienda_telefono || "").trim() : String(cur.azienda_telefono || "");
        let nextWhatsapp =
          b.telefono_whatsapp !== undefined
            ? String(b.telefono_whatsapp || "").trim()
            : b.whatsapp !== undefined
              ? String(b.whatsapp || "").trim()
              : String(cur.telefono_whatsapp || "");
        let nextEmailContatto =
          b.email_contatto !== undefined
            ? String(b.email_contatto || "").trim().toLowerCase()
            : b.azienda_email !== undefined
              ? String(b.azienda_email || "").trim().toLowerCase()
              : String(cur.email_contatto || "").trim().toLowerCase();

        if (nextAziendaId && !nextVenditorePrivato && (b.azienda_id !== undefined || !nextWhatsapp || !nextEmailContatto)) {
          const azRes = await edgeQuery(`SELECT nome, is_verified, verificata, verified, telefono, whatsapp, email FROM aziende WHERE id::text = $1 LIMIT 1`, [
            nextAziendaId,
          ]);
          if (azRes.rows[0]) {
            const azRow = azRes.rows[0];
            if (b.azienda_id !== undefined) {
              if (b.azienda_nome === undefined || !nextAziendaNome) nextAziendaNome = String(azRow.nome || "");
              nextAziendaVerified = Boolean(azRow.is_verified ?? azRow.verificata ?? azRow.verified);
              if (!nextAzTel) nextAzTel = String(azRow.telefono || "");
              if (!nextContattoTel) nextContattoTel = String(azRow.telefono || "");
            }
            if (!nextWhatsapp) nextWhatsapp = String(azRow.whatsapp || azRow.telefono || "").trim();
            if (!nextEmailContatto) nextEmailContatto = String(azRow.email || "").trim().toLowerCase();
          }
        }
        if (!nextWhatsapp) nextWhatsapp = nextContattoTel || nextAzTel;
        if (nextVenditorePrivato) {
          nextAziendaId = null;
          nextAziendaVerified = false;
        }
        const nextAziendaIdParam = nextVenditorePrivato
          ? null
          : adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", nextAziendaId, { allowNull: true });

        if (b.titolo !== undefined || b.azienda_id !== undefined) {
          const duplicateItem = await findDuplicateMercatinoEdge({
            titolo: nextTitolo,
            aziendaId: nextVenditorePrivato ? null : nextAziendaId,
            ownerId: cur.owner_id ? String(cur.owner_id) : null,
            venditorePrivato: nextVenditorePrivato,
            excludeId: annuncioId,
          });
          if (duplicateItem) {
            return jsonRes(
              { detail: `Articolo duplicato: esiste già "${duplicateItem.titolo}" per questa azienda.` },
              409
            );
          }
        }

        const nextUnita = pricing.unita;
        const azFolder = (nextAziendaId || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general";
        const nextFoto =
          b.foto !== undefined
            ? await externalizeFotoArrayEdge(b.foto, `noleggio/${azFolder}`, cur.owner_id ? String(cur.owner_id) : "admin")
            : await externalizeFotoArrayEdge(cur.foto, `noleggio/${azFolder}`, cur.owner_id ? String(cur.owner_id) : "admin");
        const rawImgUrl =
          b.immagine_url !== undefined ? (b.immagine_url ? String(b.immagine_url).trim() : null) : cur.immagine_url || null;
        const nextImmagineUrl =
          (await externalizeImageDataUrlEdge(
            rawImgUrl,
            `noleggio/${azFolder}`,
            cur.owner_id ? String(cur.owner_id) : "admin",
            "prodotto.webp"
          )) ||
          nextFoto[0]?.path ||
          null;
        const nextComune = b.comune !== undefined ? String(b.comune).trim() : b.zona !== undefined ? String(b.zona).trim() : cur.comune || "";
        const nextZona = b.zona !== undefined ? String(b.zona).trim() : b.comune !== undefined ? String(b.comune).trim() : cur.zona || nextComune;
        const nextCauzione =
          b.cauzione !== undefined
            ? b.cauzione === null || b.cauzione === ""
              ? null
              : Number(b.cauzione)
            : cur.cauzione;
        const defaultCat = nextTipo === "noleggio" ? "Edilizia" : "Vendita & Usato";
        const catInput = b.categoria !== undefined ? b.categoria : cur.categoria || defaultCat;
        const subInput = b.sottocategoria !== undefined ? b.sottocategoria : cur.sottocategoria;
        const slugInput =
          b.categoria_slug !== undefined
            ? b.categoria_slug
            : b.categoria === undefined && b.sottocategoria === undefined
              ? cur.categoria_slug
              : "";
        const catFields = buildResolvedAnnuncioCategoryFieldsEdge(catInput, subInput, slugInput);
        const nextCatId = catFields.categoria_slug ? await resolveProductCategoryIdEdge(catFields.categoria_slug) : null;
        const nextStato =
          nextTipo === "noleggio"
            ? (b.stato !== undefined ? (b.stato ? String(b.stato).trim() : null) : cur.stato)
            : nextCondizione === "nuovo"
              ? "Nuovo"
              : (b.stato !== undefined ? (b.stato ? String(b.stato).trim() : "Buono") : (cur.stato === "Nuovo" ? "Buono" : cur.stato || "Buono"));

        const updated = await edgeQuery(
          `UPDATE mercatino SET
             tipo = $1,
             titolo = $2,
             descrizione = $3,
             categoria = $4,
             sottocategoria = $5,
             categoria_id = $6,
             categoria_slug = $7,
             categoria_path = $8,
             comune = $9,
             zona = $10,
             prezzo = $11,
             iva_inclusa = $12,
             unita = $13,
             unita_misura = $13,
             modalita_prezzo = $14,
             chiedi_info = $15,
             stato = $16,
             condizione = $17,
             cauzione = $18,
             disponibile = $19,
             attivo = $20,
             venduto = $21,
             azienda_id = $22,
             azienda_nome = $23,
             azienda_verified = $24,
             azienda_telefono = $25,
             contatto_telefono = $26,
             telefono_whatsapp = $27,
             email_contatto = $28,
             venditore_privato = $29,
             immagine_url = $30,
             foto = $31::jsonb
           WHERE id::text = $32
           RETURNING *`,
          [
            nextTipo,
            nextTitolo,
            b.descrizione !== undefined ? String(b.descrizione) : cur.descrizione || "",
            catFields.categoria || defaultCat,
            catFields.sottocategoria,
            nextCatId,
            catFields.categoria_slug,
            catFields.categoria_path,
            nextComune,
            nextZona,
            nextPrezzo,
            nextIvaInclusa,
            nextUnita,
            pricing.modalita_prezzo,
            pricing.chiedi_info,
            nextStato,
            nextCondizione,
            nextCauzione,
            nextDisponibile,
            nextAttivo,
            nextVenduto,
            nextAziendaIdParam,
            nextAziendaNome,
            nextAziendaVerified,
            nextAzTel,
            nextContattoTel,
            nextWhatsapp,
            nextEmailContatto,
            nextVenditorePrivato,
            nextImmagineUrl,
            JSON.stringify(nextFoto),
            annuncioId,
          ]
        );
        return jsonRes({ ok: true, item: mapMercatinoRow(updated.rows[0], false) });
      }

      if (adminMercMatch && method === "DELETE") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const annuncioId = decodeURIComponent(adminMercMatch[1]).trim();
        const delRes = await edgeQuery(`DELETE FROM mercatino WHERE id::text = $1 RETURNING id`, [annuncioId]);
        if (!delRes.rows[0]) {
          return jsonRes({ detail: "Prodotto non trovato." }, 404);
        }
        return jsonRes({ ok: true, id: annuncioId });
      }

      if (method === "GET" && path === "/admin/company-reviews") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ items: [], total: 0, all_total: 0, active_total: 0, inactive_total: 0, average_rating: 0 });
        }
        const q = String(url.searchParams.get("q") || "").trim();
        const aziendaId = String(url.searchParams.get("azienda_id") || "").trim();
        const statusRaw = String(url.searchParams.get("status") || "all").trim().toLowerCase();
        const statusFilter = ["active", "inactive"].includes(statusRaw) ? statusRaw : "all";
        const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));
        const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));

        const conditions: string[] = [];
        const params: any[] = [];
        let pIdx = 1;
        if (aziendaId) {
          conditions.push(`cr.azienda_id::text = $${pIdx++}`);
          params.push(aziendaId);
        }
        if (statusFilter === "active") {
          conditions.push(`COALESCE(cr.is_active, TRUE) = TRUE`);
        } else if (statusFilter === "inactive") {
          conditions.push(`COALESCE(cr.is_active, TRUE) = FALSE`);
        }
        if (q) {
          conditions.push(
            `(COALESCE(cr.author_name, '') ILIKE $${pIdx} OR COALESCE(cr.comment, '') ILIKE $${pIdx} OR COALESCE(cr.location, '') ILIKE $${pIdx} OR COALESCE(cr.service_category, '') ILIKE $${pIdx} OR COALESCE(cr.azienda_nome, '') ILIKE $${pIdx})`
          );
          params.push(`%${q}%`);
          pIdx++;
        }
        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
        const baseScopeCond = aziendaId ? `WHERE azienda_id::text = $1` : "";
        const baseScopeParams = aziendaId ? [aziendaId] : [];
        const [listRes, totalRes, countsRes] = await Promise.all([
          edgeQuery(
            `SELECT cr.id, cr.azienda_id, COALESCE(NULLIF(BTRIM(cr.azienda_nome), ''), a.nome) AS azienda_nome,
                    cr.author_name, cr.author_meta, cr.avatar_url, cr.rating, cr.comment, cr.positiva,
                    cr.location, cr.service_category, cr.period_label, cr.is_active, cr.created_at
             FROM company_reviews cr
             LEFT JOIN aziende a ON a.id::text = cr.azienda_id::text
             ${whereSql}
             ORDER BY cr.created_at DESC
             LIMIT $${pIdx++} OFFSET $${pIdx++}`,
            [...params, limit, offset]
          ),
          edgeQuery(`SELECT COUNT(*)::int AS total FROM company_reviews cr ${whereSql}`, params),
          edgeQuery(
            `SELECT
               COUNT(*)::int AS all_total,
               COUNT(*) FILTER (WHERE COALESCE(is_active, TRUE) = TRUE)::int AS active_total,
               COUNT(*) FILTER (WHERE COALESCE(is_active, TRUE) = FALSE)::int AS inactive_total,
               COALESCE(ROUND(AVG(rating) FILTER (WHERE COALESCE(is_active, TRUE) = TRUE)::numeric, 1), 0)::float AS average_rating
             FROM company_reviews ${baseScopeCond}`,
            baseScopeParams
          ),
        ]);
        const c = countsRes.rows[0] || {};
        return jsonRes({
          items: listRes.rows.map((r: any) => mapCompanyReviewRow(r)),
          total: Number(totalRes.rows[0]?.total ?? 0),
          all_total: Number(c.all_total ?? 0),
          active_total: Number(c.active_total ?? 0),
          inactive_total: Number(c.inactive_total ?? 0),
          average_rating: Number(c.average_rating ?? 0),
        });
      }

      if (method === "POST" && path === "/admin/company-reviews") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const schemaMeta = await getEdgeSchemaMeta();
        const b = await readJsonBody(req);
        const check = parseIncomingReviewInputEdge(b);
        if ("error" in check && check.error) {
          return jsonRes({ detail: check.error }, 400);
        }
        const rev = check.data!;
        const aziendaId = normalizeNullableId(b.azienda_id);
        let aziendaNome = b.azienda_nome ? String(b.azienda_nome).trim() : null;
        if (aziendaId && !aziendaNome) {
          const azRes = await edgeQuery(`SELECT nome FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
          if (azRes.rows[0]?.nome) aziendaNome = String(azRes.rows[0].nome).trim();
        }
        const safeAvatarUrl =
          rev.source === "google" || !rev.avatar_url
            ? null
            : await externalizeImageDataUrlEdge(
                rev.avatar_url,
                `reviews/${aziendaId || "general"}`,
                "admin",
                "avatar.webp"
              );
        const useAutoId = isIntegerColumn(schemaMeta, "company_reviews", "id");
        const hasSourceCol = Boolean(schemaMeta?.company_reviews?.source);
        const cols = [
          ...(useAutoId ? [] : ["id"]),
          "azienda_id",
          "azienda_nome",
          "author_name",
          "author_meta",
          "avatar_url",
          "rating",
          "comment",
          "positiva",
          "location",
          "service_category",
          "period_label",
          ...(hasSourceCol ? ["source"] : []),
          "is_active",
          "created_at",
        ];
        const params: any[] = [
          ...(useAutoId ? [] : [newUuidOrHex()]),
          aziendaId,
          aziendaNome,
          rev.author_name,
          rev.author_meta,
          safeAvatarUrl,
          rev.rating,
          rev.comment,
          rev.positiva,
          rev.location,
          rev.service_category,
          rev.period_label,
          ...(hasSourceCol ? [rev.source || "google"] : []),
          rev.is_active,
          rev.created_at,
        ];
        const vals = params.map((_, i) =>
          i === params.length - 1 ? `$${i + 1}::timestamptz` : `$${i + 1}`
        );

        const inserted = await edgeQuery(
          `INSERT INTO company_reviews (${cols.join(", ")})
           VALUES (${vals.join(", ")})
           RETURNING *`,
          params
        );
        if (aziendaId) {
          await recomputeAziendaRatingEdge(aziendaId);
        }
        return jsonRes({ ok: true, item: mapCompanyReviewRow(inserted.rows[0]) }, 201);
      }

      const adminReviewMatch = path.match(/^\/admin\/company-reviews\/([^/]+)$/);
      if (adminReviewMatch && (method === "PATCH" || method === "PUT")) {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const reviewId = decodeURIComponent(adminReviewMatch[1]).trim();
        const b = await readJsonBody(req);
        const existing = await edgeQuery(`SELECT * FROM company_reviews WHERE id::text = $1 LIMIT 1`, [reviewId]);
        if (!existing.rows[0]) {
          return jsonRes({ detail: "Recensione non trovata." }, 404);
        }
        const cur = existing.rows[0];
        const nextAuthor = b.author_name !== undefined ? String(b.author_name).trim() : String(cur.author_name || "").trim();
        if (nextAuthor.length < 2) {
          return jsonRes({ detail: "Il nome dell'autore è obbligatorio." }, 400);
        }
        const nextComment = b.comment !== undefined ? String(b.comment).trim() : String(cur.comment || "").trim();
        if (nextComment.length < 3) {
          return jsonRes({ detail: "Il testo della recensione è obbligatorio." }, 400);
        }
        const rawRatingInput = b.rating ?? b.voto ?? b.stelle ?? b.punteggio ?? b.stars;
        const nextRating =
          rawRatingInput !== undefined
            ? parseReviewRatingValue(rawRatingInput)
            : parseReviewRatingValue(cur.rating);
        if (nextRating === null || !Number.isInteger(nextRating) || nextRating < 1 || nextRating > 5) {
          return jsonRes({ detail: "La valutazione deve essere compresa tra 1 e 5 stelle." }, 400);
        }
        const nextAziendaId = b.azienda_id !== undefined ? normalizeNullableId(b.azienda_id) : normalizeNullableId(cur.azienda_id);
        let nextAziendaNome =
          b.azienda_nome !== undefined
            ? b.azienda_nome
              ? String(b.azienda_nome).trim()
              : null
            : cur.azienda_nome || null;
        if (nextAziendaId && (!nextAziendaNome || b.azienda_id !== undefined)) {
          const azRes = await edgeQuery(`SELECT nome FROM aziende WHERE id::text = $1 LIMIT 1`, [nextAziendaId]);
          if (azRes.rows[0]?.nome) nextAziendaNome = String(azRes.rows[0].nome).trim();
        }
        const nextAuthorMeta =
          b.author_meta !== undefined ? (b.author_meta ? String(b.author_meta).trim() : null) : cur.author_meta || null;
        const rawNextAvatarUrl =
          b.avatar_url !== undefined ? (b.avatar_url ? String(b.avatar_url).trim() : null) : cur.avatar_url || null;
        const nextAvatarUrl = await externalizeImageDataUrlEdge(
          rawNextAvatarUrl,
          `reviews/${nextAziendaId || "general"}`,
          "admin",
          "avatar.webp"
        );
        const nextPositiva =
          b.positiva !== undefined ? (b.positiva ? String(b.positiva).trim() : null) : cur.positiva || null;
        const nextLocation =
          b.location !== undefined ? (b.location ? String(b.location).trim() : null) : cur.location || null;
        const nextCategory =
          b.service_category !== undefined
            ? b.service_category
              ? String(b.service_category).trim()
              : null
            : cur.service_category || null;
        const nextPeriodLabel =
          b.period_label !== undefined ? (b.period_label ? String(b.period_label).trim() : null) : cur.period_label || null;
        const nextIsActive = b.is_active !== undefined ? Boolean(b.is_active) : cur.is_active !== false;
        const nextCreatedAt =
          b.created_at !== undefined && String(b.created_at).trim()
            ? normalizeReviewCreatedAt(b.created_at)
            : cur.created_at instanceof Date
              ? cur.created_at.toISOString()
              : String(cur.created_at || nowIsoCore());

        const updated = await edgeQuery(
          `UPDATE company_reviews SET
             azienda_id = $1,
             azienda_nome = $2,
             author_name = $3,
             author_meta = $4,
             avatar_url = $5,
             rating = $6,
             comment = $7,
             positiva = $8,
             location = $9,
             service_category = $10,
             period_label = $11,
             is_active = $12,
             created_at = $13::timestamptz
           WHERE id::text = $14
           RETURNING *`,
          [
            nextAziendaId,
            nextAziendaNome,
            nextAuthor,
            nextAuthorMeta,
            nextAvatarUrl,
            nextRating,
            nextComment,
            nextPositiva,
            nextLocation,
            nextCategory,
            nextPeriodLabel,
            nextIsActive,
            nextCreatedAt,
            reviewId,
          ]
        );
        if (cur.azienda_id && cur.azienda_id !== nextAziendaId) {
          await recomputeAziendaRatingEdge(cur.azienda_id);
        }
        if (nextAziendaId) {
          await recomputeAziendaRatingEdge(nextAziendaId);
        }
        return jsonRes({ ok: true, item: mapCompanyReviewRow(updated.rows[0]) });
      }

      if (adminReviewMatch && method === "DELETE") {
        if (!isNeonConfiguredCore()) {
          return jsonRes({ detail: "Database Neon non configurato sul server." }, 400);
        }
        const reviewId = decodeURIComponent(adminReviewMatch[1]).trim();
        const delRes = await edgeQuery(`DELETE FROM company_reviews WHERE id::text = $1 RETURNING id, azienda_id`, [reviewId]);
        if (!delRes.rows[0]) {
          return jsonRes({ detail: "Recensione non trovata." }, 404);
        }
        if (delRes.rows[0].azienda_id) {
          await recomputeAziendaRatingEdge(delRes.rows[0].azienda_id);
        }
        return jsonRes({ ok: true, id: reviewId });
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
          cachedSchemaMetaEdge = null;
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
        const isBulkTableImport = Boolean(body.table && body.data !== undefined);

        if (isBulkTableImport) {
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

            const rowOverrides =
              body.row_overrides && typeof body.row_overrides === "object" && !Array.isArray(body.row_overrides)
                ? body.row_overrides
                : undefined;
            const normalized = parsedRows.map((r, idx) => {
              try {
                const base = normalizeImportRow(table, r);
                const ov = rowOverrides?.[String(idx)];
                if (table === "aziende" && ov && typeof ov === "object") {
                  const nextEmail = ov.email !== undefined ? String(ov.email || "").trim().toLowerCase() : base.email;
                  const nextPec = ov.pec !== undefined ? String(ov.pec || "").trim().toLowerCase() : base.pec;
                  if (!isValidOptionalEmailCore(nextEmail)) {
                    throw new Error(`Email ordinaria non valida: "${nextEmail}".`);
                  }
                  if (!isValidOptionalEmailCore(nextPec)) {
                    throw new Error(`Email PEC non valida: "${nextPec}".`);
                  }
                  base.email = nextEmail;
                  base.pec = nextPec;
                }
                return base;
              } catch (e: any) {
                throw new Error(`Riga ${idx + 1}: ${e?.message || "dati non validi"}`);
              }
            });

            const sql = await ensureNeonSchemaEdge();
            const schemaMeta = await getEdgeSchemaMeta();
            let skippedDuplicates = 0;
            let rowsToImport = normalized;
            if (table === "aziende") {
              const geoCache = new Map<string, GeoJsonPoint | null>();
              let geoAttempts = 0;
              for (const row of normalized) {
                if (row.logo_url) {
                  row.logo_url = await externalizeImageDataUrlEdge(
                    row.logo_url,
                    `aziende/${row.id || "import"}/logo`,
                    "admin",
                    "logo.webp"
                  );
                }
                if (Array.isArray(row.foto) && row.foto.length > 0) {
                  row.foto = await externalizeFotoArrayEdge(row.foto, `aziende/${row.id || "import"}/foto`, "admin");
                }
                if (row.location) continue;
                if (geoAttempts >= 12) break;
                geoAttempts++;
                const pt = await geocodeAddressNominatimCore(
                  {
                    indirizzo: row.indirizzo,
                    indirizzo_2: row.indirizzo_2,
                    indirizzo_3: row.indirizzo_3,
                    zone: row.zone,
                  },
                  geoCache,
                  3000
                );
                if (pt) row.location = pt;
              }
            }
            if (table === "mercatino") {
              const slugs = Array.from(
                new Set(normalized.map((r) => String(r.categoria_slug || "").trim()).filter(Boolean))
              );
              if (slugs.length > 0) {
                try {
                  const catRes = await edgeQuery(
                    `SELECT id, slug FROM categorie_prodotti WHERE slug = ANY($1::text[])`,
                    [slugs]
                  );
                  const bySlug = new Map<string, number>();
                  for (const r of catRes.rows) {
                    if (r?.slug && r?.id !== undefined && r?.id !== null) {
                      bySlug.set(String(r.slug), Number(r.id));
                    }
                  }
                  for (const row of normalized) {
                    if ((row.categoria_id === null || row.categoria_id === undefined) && row.categoria_slug) {
                      const foundId = bySlug.get(String(row.categoria_slug));
                      if (foundId !== undefined) row.categoria_id = foundId;
                    }
                  }
                } catch {
                  // tabella opzionale se non ancora migrata
                }
              }

              const azIds = Array.from(
                new Set(
                  normalized
                    .filter((r) => !r.venditore_privato && r.azienda_id)
                    .map((r) => String(r.azienda_id).trim())
                )
              );
              if (azIds.length > 0) {
                try {
                  const azRes = await edgeQuery(
                    `SELECT id, nome, telefono, whatsapp, email, zone, owner_id, verified, verificata, is_verified
                     FROM aziende
                     WHERE id::text = ANY($1::text[])`,
                    [azIds]
                  );
                  const azById = new Map<string, any>();
                  for (const a of azRes.rows) {
                    if (a?.id !== undefined && a?.id !== null) {
                      azById.set(String(a.id), a);
                    }
                  }
                  for (const row of normalized) {
                    if (row.venditore_privato || !row.azienda_id) continue;
                    const az = azById.get(String(row.azienda_id).trim());
                    if (!az) continue;
                    if (!row.azienda_nome) row.azienda_nome = String(az.nome || "");
                    row.azienda_verified = Boolean(az.is_verified ?? az.verificata ?? az.verified ?? row.azienda_verified);
                    if (!row.azienda_telefono) row.azienda_telefono = String(az.telefono || "");
                    if (!row.contatto_telefono) row.contatto_telefono = String(az.telefono || "");
                    if (!row.telefono_whatsapp) {
                      row.telefono_whatsapp = String(az.whatsapp || az.telefono || row.contatto_telefono || "").trim();
                    }
                    if (!row.email_contatto) row.email_contatto = String(az.email || "").trim().toLowerCase();
                    if (!row.comune && Array.isArray(az.zone) && az.zone[0]) row.comune = String(az.zone[0] || "").trim();
                    if (!row.zona && Array.isArray(az.zone) && az.zone[0]) row.zona = String(az.zone[0] || "").trim();
                    if (!row.owner_id && az.owner_id) row.owner_id = String(az.owner_id);
                  }
                } catch {
                  // ignora se lettura aziende fallisce
                }
              }

              const existingRows = await edgeQuery(
                `SELECT id, azienda_id, owner_id, venditore_privato, titolo FROM mercatino`
              ).catch(() => ({ rows: [] as any[] }));
              const seenMercKeys = new Set<string>();
              for (const er of existingRows.rows) {
                const scope = er.venditore_privato
                  ? `priv:${er.owner_id || ""}`
                  : `az:${er.azienda_id || er.owner_id || ""}`;
                const tKey = normalizeDuplicateTitleKeyCore(String(er.titolo || ""));
                if (tKey) seenMercKeys.add(`${scope}::${tKey}`);
              }
              const dedupedRows: any[] = [];
              for (const row of normalized) {
                const scope = row.venditore_privato
                  ? `priv:${row.owner_id || ""}`
                  : `az:${row.azienda_id || row.owner_id || ""}`;
                const tKey = normalizeDuplicateTitleKeyCore(String(row.titolo || ""));
                const composite = `${scope}::${tKey}`;
                if (tKey && seenMercKeys.has(composite)) {
                  skippedDuplicates++;
                  continue;
                }
                if (tKey) seenMercKeys.add(composite);
                const folder = String(row.azienda_id || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general";
                if (Array.isArray(row.foto) && row.foto.length > 0) {
                  row.foto = await externalizeFotoArrayEdge(row.foto, `noleggio/${folder}`, String(row.owner_id || "admin"));
                }
                if (row.immagine_url) {
                  row.immagine_url =
                    (await externalizeImageDataUrlEdge(
                      row.immagine_url,
                      `noleggio/${folder}`,
                      String(row.owner_id || "admin"),
                      "prodotto.webp"
                    )) ||
                    row.foto?.[0]?.path ||
                    null;
                }
                dedupedRows.push(row);
              }
              rowsToImport = dedupedRows;
            }
            const statements = rowsToImport.map((row) => buildImportStatement(table, row, mode, schemaMeta));
            const txResults =
              statements.length > 0
                ? await sql.transaction((txn) => statements.map((stmt) => txn.query(stmt.text, stmt.params)))
                : [];

            let imported = 0;
            let skipped = skippedDuplicates;
            for (const res of txResults) {
              if ((res.rowCount || 0) > 0) imported++;
              else skipped++;
            }

            if (table === "recensioni") {
              const affectedAziendaIds = Array.from(
                new Set(normalized.map((r: any) => String(r?.azienda_id || "").trim()).filter(Boolean))
              );
              for (const azId of affectedAziendaIds) {
                await recomputeAziendaRatingEdge(azId).catch(() => {});
              }
            }

            if (table === "aziende") {
              invalidateHeroStatsCacheEdge();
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

        // Importazione singola artigiano con reset_token (48h) e invio link via Resend
        const nomeDitta = String(body.nome_ditta ?? body.nome ?? "").trim();
        const email = String(body.email || "").trim().toLowerCase();
        const pec = String(body.pec ?? body.email_pec ?? "").trim().toLowerCase();
        const categoria = String(body.categoria || "").trim();
        const citta = String(body.citta || "").trim();
        const recensioniRaw = normalizeJsonb(body.recensioni, [], "array");
        const catsForReviews = categoria
          ? categoria.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
          : ["Altri Servizi"];
        const parsedArtReviews: Array<{
          author_name: string;
          author_meta: string | null;
          avatar_url: string | null;
          rating: number;
          comment: string;
          positiva: string | null;
          location: string | null;
          service_category: string | null;
          period_label: string | null;
          is_active: boolean;
          created_at: string;
        }> = [];
        for (let i = 0; i < recensioniRaw.length; i++) {
          const rawRev = recensioniRaw[i];
          const normalizedRev = parseIncomingReviewInputEdge(
            typeof rawRev === "string"
              ? {
                  author_name: "Cliente verificato",
                  rating: extractStarRatingFromText(rawRev),
                  comment: rawRev,
                }
              : {
                  author_name: rawRev?.author_name || rawRev?.autore || rawRev?.client_name || "",
                  author_meta: rawRev?.author_meta,
                  avatar_url: rawRev?.avatar_url,
                  rating: rawRev?.rating ?? rawRev?.voto ?? rawRev?.stelle ?? rawRev?.punteggio ?? rawRev?.stars,
                  comment: rawRev?.comment || rawRev?.commento || rawRev?.testo || "",
                  positiva: rawRev?.positiva,
                  location: rawRev?.location || citta || null,
                  service_category: rawRev?.service_category || catsForReviews[0] || null,
                  period_label: rawRev?.period_label,
                  is_active: rawRev?.is_active !== undefined ? rawRev.is_active : true,
                  created_at: rawRev?.created_at,
                },
            i
          );
          if ("error" in normalizedRev && normalizedRev.error) {
            return jsonRes({ detail: normalizedRev.error }, 400);
          }
          if (normalizedRev.data) parsedArtReviews.push(normalizedRev.data);
        }

        let rawProdotti: any[] = [];
        if (Array.isArray(body.prodotti)) {
          rawProdotti = body.prodotti;
        } else if (Array.isArray(body.catalogo)) {
          rawProdotti = body.catalogo;
        } else if (typeof body.prodotti === "string" && body.prodotti.trim()) {
          try {
            rawProdotti = parseImportPayload(body.prodotti, "auto");
          } catch (parseErr: any) {
            return jsonRes({ detail: parseErr?.message || "Formato catalogo prodotti non valido." }, 400);
          }
        }
        const prodottiNormalizzati: NormalizedMarketplaceProduct[] = rawProdotti
          .map((p) => normalizeMarketplaceProductInput(p))
          .filter((p): p is NormalizedMarketplaceProduct => Boolean(p));

        if (prodottiNormalizzati.length > 1000) {
          return jsonRes({ detail: "Massimo 1000 prodotti per singola importazione." }, 400);
        }

        if (!nomeDitta) {
          return jsonRes({ detail: "Il nome della ditta è obbligatorio." }, 400);
        }
        if (!isValidOptionalEmailCore(email)) {
          return jsonRes({ detail: "Indirizzo Email ordinaria non valido." }, 400);
        }
        if (!isValidOptionalEmailCore(pec)) {
          return jsonRes({ detail: "Indirizzo Email PEC non valido." }, 400);
        }
        const accountEmail = email || pec;
        if (!isValidEmail(accountEmail)) {
          return jsonRes({ detail: "Inserisci almeno un indirizzo Email ordinaria o PEC valido per l'artigiano." }, 400);
        }
        if (!isNeonConfiguredCore()) {
          return jsonRes(
            { detail: "Database Neon non configurato. Imposta NEON_DATABASE_URL o DATABASE_URL sul server." },
            400
          );
        }

        try {
          await ensureNeonSchemaEdge();
          const schemaMeta = await getEdgeSchemaMeta();

          const existingProf = await edgeQuery(
            `SELECT id, role FROM profili WHERE LOWER(email) = $1 LIMIT 1`,
            [accountEmail]
          );
          if (existingProf.rows[0] && String(existingProf.rows[0].role || "").toLowerCase() === "admin") {
            return jsonRes({ detail: "Non è possibile associare o sovrascrivere un account amministratore." }, 400);
          }

          const resetToken = crypto.randomUUID();
          const resetTokenScadenza = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

          const artigianoRes = await edgeQuery(
            `INSERT INTO artigiani (
               nome_ditta, email, pec, categoria, citta, recensioni,
               deve_cambiare_password, reset_token, reset_token_scadenza
             ) VALUES (
               $1, $2, $3, $4, $5, $6::jsonb,
               TRUE, $7, $8::timestamptz
             )
             ON CONFLICT (email) DO UPDATE SET
               nome_ditta = EXCLUDED.nome_ditta,
               pec = EXCLUDED.pec,
               categoria = EXCLUDED.categoria,
               citta = EXCLUDED.citta,
               recensioni = EXCLUDED.recensioni,
               deve_cambiare_password = TRUE,
               reset_token = EXCLUDED.reset_token,
               reset_token_scadenza = EXCLUDED.reset_token_scadenza
             RETURNING id, nome_ditta, email, pec, categoria, citta, recensioni, deve_cambiare_password, reset_token_scadenza, creato_il`,
            [nomeDitta, accountEmail, pec, categoria || null, citta || null, JSON.stringify(parsedArtReviews), resetToken, resetTokenScadenza]
          );
          const artigianoId = Number(artigianoRes.rows[0].id);

          const now = nowIsoCore();
          let profileId = existingProf.rows[0] ? String(existingProf.rows[0].id) : "";
          if (profileId) {
            await edgeQuery(
              `UPDATE profili
               SET deve_cambiare_password = TRUE,
                   name = CASE WHEN COALESCE(BTRIM(name), '') = '' THEN $1 ELSE name END,
                   role = CASE WHEN role = 'privato' THEN 'azienda' ELSE role END,
                   suspended = FALSE
               WHERE id::text = $2`,
              [nomeDitta, profileId]
            );
          } else {
            profileId = adaptIdForColumn(schemaMeta, "profili", "id", null, { allowNull: false, generateIfEmpty: true })!;
            const pendingHash = `!pending-activation-${crypto.randomUUID()}`;
            await edgeQuery(
              `INSERT INTO profili (id, email, password_hash, name, role, suspended, deve_cambiare_password, created_at)
               VALUES ($1, $2, $3, $4, 'azienda', FALSE, TRUE, $5::timestamptz)`,
              [profileId, accountEmail, pendingHash, nomeDitta, now]
            );
          }

          const catsArr = categoria
            ? categoria.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
            : ["Altri Servizi"];
          const zonesArr = citta
            ? citta.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
            : [];
          const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", catsArr);
          const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", zonesArr);
          const rawIndirizzoOnboard = String(body.indirizzo || "").trim();
          let onboardLocation = normalizeGeoLocationPoint(body.location, body.lat, body.lng);
          if (!onboardLocation && (rawIndirizzoOnboard || zonesArr.length > 0 || citta)) {
            onboardLocation = await geocodeAddressNominatimCore({
              indirizzo: rawIndirizzoOnboard,
              zone: zonesArr,
              citta,
            }).catch(() => null);
          }

          const existingAzRes = await edgeQuery(
            `SELECT id, location FROM aziende WHERE owner_id::text = $1 OR ($2 <> '' AND LOWER(email) = $2) ORDER BY created_at DESC LIMIT 1`,
            [profileId, accountEmail]
          );
          let aziendaId = existingAzRes.rows[0] ? String(existingAzRes.rows[0].id) : "";
          if (aziendaId) {
            const mergedLoc = normalizeGeoLocationPoint(existingAzRes.rows[0]?.location) || onboardLocation;
            await edgeQuery(
              `UPDATE aziende
               SET owner_id = $1,
                   nome = $2,
                   categorie = $3${catParam.cast},
                   zone = $4${zoneParam.cast},
                   indirizzo = CASE WHEN COALESCE(BTRIM(indirizzo), '') = '' THEN $5 ELSE indirizzo END,
                   email = $6,
                   pec = CASE WHEN $7 <> '' THEN $7 ELSE pec END,
                   location = COALESCE(location, $8::jsonb),
                   is_claimed = TRUE
               WHERE id::text = $9`,
              [
                profileId,
                nomeDitta,
                catParam.value,
                zoneParam.value,
                rawIndirizzoOnboard || citta || "Italia",
                email,
                pec,
                mergedLoc ? JSON.stringify(mergedLoc) : null,
                aziendaId,
              ]
            );
          } else {
            aziendaId = adaptIdForColumn(schemaMeta, "aziende", "id", null, { allowNull: false, generateIfEmpty: true })!;
            await edgeQuery(
              `INSERT INTO aziende (
                 id, owner_id, nome, categorie, zone, email, pec, indirizzo, location,
                 verified, verificato, verificata, is_claimed, is_verified, verification_status, verified_at,
                 plan, piano, is_premium, subscription_status, founder50, attivo, suspended, created_by_admin, created_at
               ) VALUES (
                 $1, $2, $3, $4${catParam.cast}, $5${zoneParam.cast}, $6, $7, $8, $9::jsonb,
                 FALSE, FALSE, FALSE, TRUE, FALSE, 'pending', NULL,
                 'free', 'free', FALSE, 'none', FALSE, TRUE, FALSE, FALSE, $10::timestamptz
               )`,
              [
                aziendaId,
                profileId,
                nomeDitta,
                catParam.value,
                zoneParam.value,
                email,
                pec,
                rawIndirizzoOnboard || citta || "Italia",
                onboardLocation ? JSON.stringify(onboardLocation) : null,
                now,
              ]
            );
          }

          const existingPmRes = await edgeQuery(
            `SELECT titolo FROM prodotti_marketplace WHERE azienda_id::text = $1 OR artigiano_id = $2`,
            [aziendaId, artigianoId]
          ).catch(() => ({ rows: [] as any[] }));
          const seenPmTitles = new Set<string>(
            existingPmRes.rows.map((r: any) => normalizeDuplicateTitleKeyCore(String(r.titolo || ""))).filter(Boolean)
          );
          const uniqueProdotti: NormalizedMarketplaceProduct[] = [];
          for (const prod of prodottiNormalizzati) {
            const key = normalizeDuplicateTitleKeyCore(prod.titolo);
            if (!key || seenPmTitles.has(key)) continue;
            seenPmTitles.add(key);
            if (prod.immagine_url) {
              prod.immagine_url =
                (await externalizeImageDataUrlEdge(
                  prod.immagine_url,
                  `noleggio/${aziendaId}`,
                  profileId || "admin",
                  "prodotto.webp"
                )) || prod.immagine_url;
            }
            uniqueProdotti.push(prod);
          }

          const onboardCatIdMap = await resolveProductCategoryIdMapEdge(uniqueProdotti.map((p) => p.categoria_slug));
          let prodottiImportati = 0;
          const BATCH_SIZE = 200;
          for (let i = 0; i < uniqueProdotti.length; i += BATCH_SIZE) {
            const batch = uniqueProdotti.slice(i, i + BATCH_SIZE);
            const placeholders: string[] = [];
            const batchParams: any[] = [];
            let idx = 1;
            for (const prod of batch) {
              const catId = prod.categoria_slug ? (onboardCatIdMap.get(prod.categoria_slug) ?? null) : null;
              placeholders.push(
                `($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++})`
              );
              batchParams.push(
                artigianoId,
                aziendaId || null,
                prod.titolo,
                prod.categoria,
                prod.sottocategoria,
                catId,
                prod.categoria_slug,
                prod.categoria_path,
                prod.condizione,
                prod.stato_prodotto,
                prod.descrizione,
                prod.prezzo,
                Boolean(prod.iva_inclusa),
                prod.disponibilita,
                prod.immagine_url
              );
            }
            await edgeQuery(
              `INSERT INTO prodotti_marketplace (
                 artigiano_id, azienda_id, titolo, categoria, sottocategoria,
                 categoria_id, categoria_slug, categoria_path, condizione, stato_prodotto,
                 descrizione, prezzo, iva_inclusa, disponibilita, immagine_url
               ) VALUES ${placeholders.join(", ")}`,
              batchParams
            );
            prodottiImportati += batch.length;
          }

          let syncedReviews = 0;
          if (parsedArtReviews.length > 0) {
            for (const rev of parsedArtReviews) {
              if (rev.avatar_url) {
                rev.avatar_url = await externalizeImageDataUrlEdge(
                  rev.avatar_url,
                  `reviews/${aziendaId}`,
                  profileId || "admin",
                  "avatar.webp"
                );
              }
            }
            const insRevs = await insertCompanyReviewsBatchEdge(schemaMeta, aziendaId, nomeDitta, parsedArtReviews).catch(() => []);
            syncedReviews = insRevs.length;
          }
          if (syncedReviews > 0) {
            await recomputeAziendaRatingEdge(aziendaId).catch(() => {});
          }

          const activationUrl = resolveImpostaPasswordUrl(resetToken, getEdgeRequestOrigin(req));
          const emailRes = await sendActivationLinkEmail({
            to: email,
            companyName: nomeDitta,
            activationUrl,
            expiresInHours: 48,
          });

          await notifyAdminNewCompanyWhatsApp({
            id: String(aziendaId || ""),
            nome: nomeDitta,
            citta,
            zone: zonesArr,
            indirizzo: rawIndirizzoOnboard,
            categorie: categoria ? categoria.split(/[,|]/).map((s) => s.trim()).filter(Boolean) : [],
            source: "admin_import",
          }).catch(() => {});

          return jsonRes(
            {
              ok: true,
              artigiano: artigianoRes.rows[0],
              azienda_id: aziendaId,
              profile_id: profileId,
              prodotti_importati: prodottiImportati,
              activation_url: activationUrl,
              reset_token_scadenza: resetTokenScadenza,
              email_sent: emailRes.ok,
              email_error: emailRes.ok ? null : emailRes.error || "Invio email tramite Resend non riuscito.",
              welcome_email: {
                requested: true,
                sent: emailRes.ok,
                id: emailRes.id || null,
                from: emailRes.from,
                to: emailRes.to,
                error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
              },
            },
            201
          );
        } catch (err: any) {
          return jsonRes({ detail: sanitizePgError(err, "Errore durante l'importazione dell'artigiano su Neon.") }, 500);
        }
      }
    }

    // 3. Stats & Founder Offer
    if (method === "GET" && path === "/stats/hero") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ avatars: [], verified_count: 0, total_count: 0, avg_rating: 4.8, total_recensioni: 0 });
      }
      const bypassCache =
        Boolean(url.searchParams.get("_t") || url.searchParams.get("refresh")) ||
        String(req.headers.get("cache-control") || "").toLowerCase().includes("no-cache");
      const now = Date.now();
      const cacheHeaders = new Headers({ "Cache-Control": "no-store" });
      if (!bypassCache && heroStatsCacheEdge && heroStatsCacheEdge.expiresAt > now) {
        return jsonRes(heroStatsCacheEdge.payload, 200, cacheHeaders);
      }
      const [allItems, revRes] = await Promise.all([
        fetchActiveAziendeAndProfiliEdge(true, true),
        edgeQuery(
          `SELECT
             (COUNT(r.*) + COALESCE((SELECT COUNT(*)::int FROM company_reviews cr LEFT JOIN aziende ca ON ca.id::text = cr.azienda_id::text WHERE COALESCE(cr.is_active, TRUE) = TRUE AND (cr.azienda_id IS NULL OR ca.id IS NULL OR COALESCE(ca.suspended, FALSE) = FALSE)), 0))::int AS rev_count,
             COALESCE(ROUND((
               NULLIF((COALESCE(SUM(NULLIF(r.voto, 0)), 0) + COALESCE((SELECT SUM(cr.rating) FROM company_reviews cr LEFT JOIN aziende ca ON ca.id::text = cr.azienda_id::text WHERE COALESCE(cr.is_active, TRUE) = TRUE AND (cr.azienda_id IS NULL OR ca.id IS NULL OR COALESCE(ca.suspended, FALSE) = FALSE)), 0)), 0)::numeric
               / NULLIF((COUNT(NULLIF(r.voto, 0)) + COALESCE((SELECT COUNT(*) FROM company_reviews cr LEFT JOIN aziende ca ON ca.id::text = cr.azienda_id::text WHERE COALESCE(cr.is_active, TRUE) = TRUE AND (cr.azienda_id IS NULL OR ca.id IS NULL OR COALESCE(ca.suspended, FALSE) = FALSE)), 0)), 0)::numeric
             ), 1), 0)::float AS rev_avg
           FROM recensioni r
           JOIN aziende a ON a.id::text = r.azienda_id::text
           WHERE COALESCE(a.suspended, FALSE) = FALSE`
        ).catch((err) => {
          if (isNeonQuotaErrorCore(err)) throw err;
          return { rows: [{ rev_count: 0, rev_avg: 0 }] };
        }),
      ]);
      const revAgg = revRes.rows[0] || {};
      const sortedForAvatars = [...allItems].sort((a, b) => {
        const aImg = Number(Boolean(a.logo_url || a.logo || (Array.isArray(a.foto) && a.foto.length > 0)));
        const bImg = Number(Boolean(b.logo_url || b.logo || (Array.isArray(b.foto) && b.foto.length > 0)));
        if (aImg !== bImg) return bImg - aImg;
        const av = Number(Boolean(a.is_verified ?? a.verificata ?? a.verified));
        const bv = Number(Boolean(b.is_verified ?? b.verificata ?? b.verified));
        if (av !== bv) return bv - av;
        return String(b.created_at || "").localeCompare(String(a.created_at || ""));
      });
      const totalCount = allItems.length;
      const verifiedItems = allItems.filter((a) => Boolean(a.is_verified ?? a.verificata ?? a.verified));
      const verifiedCount = verifiedItems.length > 0 ? verifiedItems.length : totalCount;
      const totalRecensioni = Math.max(
        allItems.reduce((s, a) => s + (Number(a.recensioni_count ?? a.recensioni ?? 0) || 0), 0),
        Number(revAgg.rev_count ?? 0)
      );
      const rated = allItems.filter((a) => (Number(a.rating) || 0) > 0);
      const azAvg = rated.length
        ? Math.round((rated.reduce((s, a) => s + Number(a.rating), 0) / rated.length) * 10) / 10
        : 0;
      const revAvg = Number(revAgg.rev_avg ?? 0);
      const avgRating = revAvg > 0 ? revAvg : azAvg > 0 ? azAvg : 4.8;

      const payload = {
        avatars: sortedForAvatars.slice(0, 5),
        verified_count: verifiedCount,
        total_count: totalCount,
        avg_rating: avgRating,
        total_recensioni: totalRecensioni,
      };
      heroStatsCacheEdge = { payload, expiresAt: now + HERO_STATS_EDGE_TTL_MS };
      return jsonRes(payload, 200, cacheHeaders);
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
      return jsonRes({ limit: 0, claimed: 0, remaining: 0, active: false });
    }

    if (method === "GET" && path === "/categorie/meta") {
      if (isNeonConfiguredCore()) {
        const payload = await fetchPublicServiceMetaFromDb(edgeQuery);
        return jsonRes(payload, 200, new Headers({ "Cache-Control": "no-store" }));
      }
      return jsonRes({
        source: "static",
        categorie: [...SERVICE_CATEGORIES_CORE],
        sottocategorie: SERVICE_SUBCATEGORIES_CORE,
        catalog: SERVICE_CATEGORY_CATALOG_CORE,
      });
    }

    if (method === "GET" && path === "/company-reviews") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ items: [], total: 0, average_rating: 0 });
      }
      try {
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 24)));
        const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
        const category = String(url.searchParams.get("category") || "").trim();
        const aziendaId = String(url.searchParams.get("azienda_id") || "").trim();

        const baseConds = [
          "COALESCE(cr.is_active, TRUE) = TRUE",
          "(cr.azienda_id IS NULL OR a.id IS NULL OR COALESCE(a.suspended, FALSE) = FALSE)",
        ];
        const baseParams: any[] = [];
        let baseIdx = 1;
        if (aziendaId) {
          baseConds.push(`cr.azienda_id::text = $${baseIdx++}`);
          baseParams.push(aziendaId);
        }

        const listConds = [...baseConds];
        const listParams = [...baseParams];
        let listIdx = baseIdx;
        if (category) {
          listConds.push(`COALESCE(cr.service_category, '') ILIKE $${listIdx++}`);
          listParams.push(category);
        }
        const baseWhereSql = `WHERE ${baseConds.join(" AND ")}`;
        const listWhereSql = `WHERE ${listConds.join(" AND ")}`;
        const [listRes, statsRes] = await Promise.all([
          edgeQuery(
            `SELECT cr.id, cr.azienda_id, COALESCE(NULLIF(BTRIM(cr.azienda_nome), ''), a.nome) AS azienda_nome,
                    cr.author_name, cr.author_meta, cr.avatar_url, cr.rating, cr.comment, cr.positiva,
                    cr.location, cr.service_category, cr.period_label, cr.is_active, cr.created_at
             FROM company_reviews cr
             LEFT JOIN aziende a ON a.id::text = cr.azienda_id::text
             ${listWhereSql}
             ORDER BY cr.created_at DESC
             LIMIT $${listIdx++} OFFSET $${listIdx++}`,
            [...listParams, limit, offset]
          ),
          edgeQuery(
            `SELECT
               COUNT(*)::int AS total,
               COALESCE(ROUND(AVG(cr.rating)::numeric, 1), 0)::float AS average_rating
             FROM company_reviews cr
             LEFT JOIN aziende a ON a.id::text = cr.azienda_id::text
             ${baseWhereSql}`,
            baseParams
          ),
        ]);
        const stats = statsRes.rows[0] || {};
        return jsonRes({
          items: listRes.rows.map((r: any) => mapCompanyReviewRow(r)),
          total: Number(stats.total ?? 0),
          average_rating: Number(stats.average_rating ?? 0),
        });
      } catch {
        return jsonRes({ items: [], total: 0, average_rating: 0 });
      }
    }

    // 4. Auth Endpoints
    if (method === "POST" && path === "/auth/register") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      }
      const schemaMeta = await getEdgeSchemaMeta();
      const body = await readJsonBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const name = String(body.name || "").trim();
      const rawRole = String(body.ruolo ?? body.role ?? body.type ?? "privato").trim().toLowerCase();
      const role = rawRole === "company" || rawRole === "azienda" ? "azienda" : rawRole === "privato" ? "privato" : "";
      const azIn = body.azienda && typeof body.azienda === "object" ? body.azienda : {};
      const phoneCheck = validateAndNormalizeRegistrationPhoneCore(azIn.telefono || body.telefono || "");
      const telefono = phoneCheck.normalized;
      const aziendaNome = String(azIn.nome || body.azienda_nome || name).trim() || name;
      const rawCats = Array.isArray(azIn.categorie)
        ? azIn.categorie
        : Array.isArray(body.categorie)
          ? body.categorie
          : [];
      const cleanCats = rawCats.map((c: unknown) => String(c || "").trim()).filter(Boolean);
      const categorie = cleanCats;
      const rawSubcats = Array.isArray(azIn.sottocategorie)
        ? azIn.sottocategorie
        : Array.isArray(body.sottocategorie)
          ? body.sottocategorie
          : [];
      const sottocategorie = rawSubcats.map((s: unknown) => String(s || "").trim()).filter(Boolean);
      const rawZone = Array.isArray(azIn.zone) ? azIn.zone : Array.isArray(body.zone) ? body.zone : [];
      const zone = rawZone.map((z: unknown) => String(z || "").trim()).filter(Boolean);
      const rawPiva = String(azIn.piva || body.piva || "").trim();
      const acceptedTerms = Boolean(
        body.accepted_terms ?? body.acceptedTerms ?? body.dichiarazione_veridicita
      );
      const termsVersion =
        String(body.terms_version || REGISTRATION_TERMS_VERSION).trim().slice(0, 64) ||
        REGISTRATION_TERMS_VERSION;
      const auditCtx = extractRequestAuditContextCore((h) => req.headers.get(h));
      const regLang = String(body.lang || body.locale || azIn.lang || "").trim();
      const regCountry = String(body.country || azIn.country || "").trim();
      const { locale: azLocaleCol, country_code: azCountryCodeCol } =
        resolveAziendaLocaleAndCountryCore(regLang, regCountry);
      const pivaCheck = validateRegistrationTaxIdCore(rawPiva, {
        required: role === "azienda",
        lang: regLang,
        country: regCountry,
      });
      const piva = pivaCheck.normalized;
      const azPec = String(azIn.pec ?? body.pec ?? "").trim().toLowerCase();
      const descrizione = String(azIn.descrizione || body.descrizione || "").trim();
      const azIndirizzo = String(azIn.indirizzo || body.indirizzo || "").trim();

      if (!email || !email.includes("@")) return jsonRes({ detail: "Email non valida" }, 400);
      if (password.length < 8) return jsonRes({ detail: "La password deve contenere almeno 8 caratteri" }, 400);
      if (name.length < 2) return jsonRes({ detail: "Inserisci il tuo nome" }, 400);
      if (!role) return jsonRes({ detail: "Ruolo non valido" }, 400);
      if (!phoneCheck.valid) return jsonRes({ detail: phoneCheck.error }, 400);
      if (role === "azienda" && !aziendaNome) return jsonRes({ detail: "Inserisci il nome dell'azienda" }, 400);
      if (role === "azienda" && categorie.length === 0) {
        return jsonRes({ detail: "Seleziona almeno una categoria di lavoro." }, 400);
      }
      if (role === "azienda" && !pivaCheck.valid) return jsonRes({ detail: pivaCheck.error }, 400);
      if (role === "azienda" && !acceptedTerms) {
        return jsonRes(
          {
            detail:
              "Devi confermare sotto la tua responsabilità di essere il titolare o il legale rappresentante autorizzato dell'azienda inserita.",
          },
          400
        );
      }
      if (role === "azienda" && !isValidOptionalEmailCore(azPec)) {
        return jsonRes({ detail: "Indirizzo Email PEC non valido" }, 400);
      }

      let azLocation = normalizeGeoLocationPoint(
        azIn.location ?? body.location,
        azIn.lat ?? body.lat,
        azIn.lng ?? body.lng
      );
      if (role === "azienda" && !azLocation && (azIndirizzo || zone.length > 0)) {
        azLocation = await geocodeAddressNominatimCore({
          indirizzo: azIndirizzo,
          zone,
          lang: regLang,
          country_code: azCountryCodeCol,
        }).catch(() => null);
      }

      const existing = await edgeQuery(`SELECT id FROM profili WHERE LOWER(email) = $1 LIMIT 1`, [email]);
      if (existing.rows.length > 0) {
        return jsonRes({ detail: "Esiste già un account con questa email" }, 400);
      }

      const userId = newUuidOrHex();
      const passwordHash = hashPasswordCore(password);
      const createdAt = nowIsoCore();
      const acceptedTermsAtIso = createdAt;

      let userInsert: any;
      const rawProfNome = String(body.nome || "").trim();
      const rawProfCognome = String(body.cognome || "").trim();
      const profNameParts = name.split(/\s+/).filter(Boolean);
      const profNome = rawProfNome || profNameParts[0] || "";
      const profCognome = rawProfCognome || (profNameParts.length > 1 ? profNameParts.slice(1).join(" ") : "");
      const profFullName = `${profNome} ${profCognome}`.trim() || name;
      try {
        userInsert = await edgeQuery(
          `INSERT INTO profili (
             id, email, password_hash, name, nome, cognome, full_name, role, telefono,
             citta, provincia, cap, indirizzo, verificato, verified, attivo, active, suspended, note_admin,
             ip_address, user_agent, accepted_terms_at, terms_version, created_at
           )
           VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8, $9,
             $10, $11, $12, $13, FALSE, FALSE, TRUE, TRUE, FALSE, '',
             $14, $15, $16::timestamptz, $17, $18::timestamptz
           )
           RETURNING *`,
          [
            userId,
            email,
            passwordHash,
            name,
            profNome,
            profCognome,
            profFullName,
            role,
            telefono,
            String(body.citta || "").trim(),
            String(body.provincia || "").trim().toUpperCase().slice(0, 10),
            String(body.cap || "").trim(),
            String(body.indirizzo || "").trim(),
            auditCtx.ipAddress,
            auditCtx.userAgent,
            acceptedTermsAtIso,
            termsVersion,
            createdAt,
          ]
        );
      } catch (err: any) {
        if (String(err?.code || "") === "23505") {
          return jsonRes({ detail: "Esiste già un account con questa email" }, 400);
        }
        throw err;
      }
      const mappedUser = mapProfiloRow(userInsert.rows[0])!;

      let mappedAz: any = null;
      if (role === "azienda") {
        const azId = newUuidOrHex();
        const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", categorie);
        const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", sottocategorie);
        const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", zone);
        const hasLocaleCols = Boolean(
          schemaMeta?.aziende?.locale && schemaMeta?.aziende?.country_code
        );
        try {
          const azRes = await edgeQuery(
            hasLocaleCols
              ? `INSERT INTO aziende (
                   id, owner_id, nome, categorie, sottocategorie, zone, piva, descrizione, telefono, email, pec,
                   indirizzo, location, verified, verificato, verificata, is_claimed, is_verified, is_premium,
                   verification_status, verified_at, plan, piano, subscription_status,
                   founder50, trial_used, trial_ends_at, attivo, suspended,
                   ip_address, user_agent, accepted_terms_at, terms_version, locale, country_code, created_at
                 ) VALUES (
                   $1, $2, $3, $4${catParam.cast}, $5${subcatParam.cast}, $6${zoneParam.cast}, $7, $8, $9, $10, $11,
                   $12, $13::jsonb, FALSE, FALSE, FALSE, TRUE, FALSE, FALSE,
                   'pending', NULL, 'free', 'free', 'none',
                   FALSE, FALSE, NULL, TRUE, FALSE,
                   $14, $15, $16::timestamptz, $17, $18, $19, $20::timestamptz
                 ) RETURNING *`
              : `INSERT INTO aziende (
                   id, owner_id, nome, categorie, sottocategorie, zone, piva, descrizione, telefono, email, pec,
                   indirizzo, location, verified, verificato, verificata, is_claimed, is_verified, is_premium,
                   verification_status, verified_at, plan, piano, subscription_status,
                   founder50, trial_used, trial_ends_at, attivo, suspended,
                   ip_address, user_agent, accepted_terms_at, terms_version, created_at
                 ) VALUES (
                   $1, $2, $3, $4${catParam.cast}, $5${subcatParam.cast}, $6${zoneParam.cast}, $7, $8, $9, $10, $11,
                   $12, $13::jsonb, FALSE, FALSE, FALSE, TRUE, FALSE, FALSE,
                   'pending', NULL, 'free', 'free', 'none',
                   FALSE, FALSE, NULL, TRUE, FALSE,
                   $14, $15, $16::timestamptz, $17, $18::timestamptz
                 ) RETURNING *`,
            hasLocaleCols
              ? [
                  azId,
                  userId,
                  aziendaNome,
                  catParam.value,
                  subcatParam.value,
                  zoneParam.value,
                  piva,
                  descrizione,
                  telefono,
                  email,
                  azPec,
                  azIndirizzo,
                  azLocation ? JSON.stringify(azLocation) : null,
                  auditCtx.ipAddress,
                  auditCtx.userAgent,
                  acceptedTermsAtIso,
                  termsVersion,
                  azLocaleCol,
                  azCountryCodeCol,
                  createdAt,
                ]
              : [
                  azId,
                  userId,
                  aziendaNome,
                  catParam.value,
                  subcatParam.value,
                  zoneParam.value,
                  piva,
                  descrizione,
                  telefono,
                  email,
                  azPec,
                  azIndirizzo,
                  azLocation ? JSON.stringify(azLocation) : null,
                  auditCtx.ipAddress,
                  auditCtx.userAgent,
                  acceptedTermsAtIso,
                  termsVersion,
                  createdAt,
                ]
          );
          mappedAz = mapAziendaRow(azRes.rows[0], false);
        } catch (err) {
          await edgeQuery(`DELETE FROM profili WHERE id::text = $1`, [userId]).catch(() => {});
          throw err;
        }
      }

      await edgeQuery(
        `INSERT INTO registration_audit_logs (
           id, user_id, azienda_id, role, email, piva, ip_address, user_agent,
           accepted_terms, accepted_terms_at, terms_version, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8,
           $9, $10::timestamptz, $11, $12::timestamptz
         )`,
        [
          newUuidOrHex(),
          userId,
          mappedAz?.id || null,
          role,
          email,
          piva,
          auditCtx.ipAddress,
          auditCtx.userAgent,
          role === "azienda" ? acceptedTerms : true,
          acceptedTermsAtIso,
          termsVersion,
          createdAt,
        ]
      ).catch(() => {});

      await notifyEdge(userId, "Benvenuto su CasaLavoroPRO", "Il tuo account è attivo. Esplora la piattaforma e inizia subito.");
      if (mappedAz) {
        await notifyAdminNewCompanyWhatsApp({
          id: String(mappedAz.id || ""),
          nome: String(mappedAz.nome || aziendaNome || ""),
          piva: String(mappedAz.piva || piva || ""),
          citta: String(body.citta || "").trim(),
          provincia: String(body.provincia || "").trim(),
          zone: mappedAz.zone || zone,
          indirizzo: String(mappedAz.indirizzo || azIndirizzo || ""),
          categorie: mappedAz.categorie || categorie,
          source: "register",
        }).catch(() => {});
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
        `SELECT * FROM profili WHERE LOWER(email) = $1 LIMIT 1`,
        [email]
      );
      const row = rows[0];
      if (!row || !verifyPasswordCore(password, row.password_hash)) {
        return jsonRes({ detail: "Email o password non corrette" }, 401);
      }
      if (row.suspended || row.attivo === false || row.active === false) {
        return jsonRes({ detail: "Account sospeso o disattivato. Contatta l'assistenza." }, 403);
      }
      const mappedUser = mapProfiloRow(row)!;
      const resolvedAz = mappedUser.role === "azienda" ? await resolveAziendaForUserEdge(mappedUser) : null;
      const mappedAz = resolvedAz?.mapped || null;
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
      if (!user) {
        return jsonRes({
          authenticated: false,
          user: null,
          azienda: null,
          pro: buildProPayload("", null),
        });
      }
      let az = null;
      if (user.role === "azienda") {
        try {
          const resolved = await resolveAziendaForUserEdge(user);
          az = resolved.mapped || mapProfiloToAziendaFallback(user, false);
        } catch {
          az = mapProfiloToAziendaFallback(user, false);
        }
      }
      return jsonRes({
        authenticated: true,
        user,
        azienda: az,
        pro: buildProPayload(user.role, az),
      });
    }

    if (method === "PATCH" && path === "/auth/me/telefono") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      }
      const user = await getAuthedUser(req, url);
      if (!user) {
        return jsonRes({ detail: "Autenticazione richiesta" }, 401);
      }
      const body = await readJsonBody(req);
      const phoneCheck = validateAndNormalizeRegistrationPhoneCore(body?.telefono);
      if (!phoneCheck.valid) {
        return jsonRes({ detail: phoneCheck.error }, 400);
      }
      const updated = await edgeQuery(
        `UPDATE profili SET telefono = $1 WHERE id::text = $2 RETURNING *`,
        [phoneCheck.normalized, String(user.id)]
      );
      if (updated.rows.length === 0) {
        return jsonRes({ detail: "Profilo non trovato" }, 404);
      }
      const mapped = mapProfiloRow(updated.rows[0]) || { ...user, telefono: phoneCheck.normalized };
      return jsonRes({ user: mapped });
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
        `SELECT id, email, suspended, attivo, active FROM profili WHERE id::text = $1 LIMIT 1`,
        [String(payload.sub)]
      );
      const u = rows[0];
      if (!u || u.suspended || u.attivo === false || u.active === false) return jsonRes({ detail: "Account non attivo o sospeso" }, 401);
      const headers = new Headers();
      const tokens = appendAuthCookies(headers, req, String(u.id), String(u.email));
      return jsonRes(tokens, 200, headers);
    }

    if (method === "POST" && path === "/auth/forgot-password") {
      const body = await readJsonBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      if (!email) return jsonRes({ detail: "Inserisci un'email" }, 400);
      if (isNeonConfiguredCore()) {
        const { rows } = await edgeQuery(`SELECT id FROM profili WHERE LOWER(email) = $1 LIMIT 1`, [email]);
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
      await edgeQuery(`UPDATE profili SET password_hash = $1, deve_cambiare_password = FALSE WHERE LOWER(email) = $2`, [
        hashPasswordCore(password),
        String(rec.email || "").toLowerCase(),
      ]);
      await edgeQuery(`UPDATE password_reset_tokens SET used = TRUE WHERE token = $1`, [rec.token]);
      return jsonRes({ ok: true });
    }

    if (method === "POST" && path === "/auth/change-password") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      }
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);

      const body = await readJsonBody(req);
      const newPassword = String(body.new_password || "");
      const currentPassword = String(body.current_password || "");
      if (newPassword.length < 8) {
        return jsonRes({ detail: "La nuova password deve contenere almeno 8 caratteri." }, 400);
      }

      const { rows } = await edgeQuery(
        `SELECT id, password_hash, deve_cambiare_password FROM profili WHERE id::text = $1 LIMIT 1`,
        [user.id]
      );
      const row = rows[0];
      if (!row) {
        return jsonRes({ detail: "Profilo utente non trovato." }, 404);
      }
      if (!row.deve_cambiare_password) {
        if (!currentPassword || !verifyPasswordCore(currentPassword, row.password_hash)) {
          return jsonRes({ detail: "La password attuale non è corretta." }, 400);
        }
      } else if (verifyPasswordCore(newPassword, row.password_hash)) {
        return jsonRes({ detail: "Scegli una nuova password diversa dalla password temporanea." }, 400);
      }

      const newHash = hashPasswordCore(newPassword);
      const updated = await edgeQuery(
        `UPDATE profili
         SET password_hash = $1, deve_cambiare_password = FALSE
         WHERE id::text = $2
         RETURNING id, email, name, role, telefono, avatar_url, suspended, deve_cambiare_password, created_at`,
        [newHash, user.id]
      );
      return jsonRes({ ok: true, user: mapProfiloRow(updated.rows[0]) });
    }

    if (method === "POST" && path === "/imposta-password") {
      if (!isNeonConfiguredCore()) {
        return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      }
      const body = await readJsonBody(req);
      const token = String(body.token || "").trim();
      const nuovaPassword = String(body.nuova_password ?? body.password ?? body.new_password ?? "");

      if (!token) {
        return jsonRes({ detail: "Token di attivazione mancante." }, 400);
      }
      if (nuovaPassword.length < 8) {
        return jsonRes({ detail: "La nuova password deve contenere almeno 8 caratteri." }, 400);
      }

      const { rows } = await edgeQuery(
        `SELECT id, nome_ditta, email
         FROM artigiani
         WHERE reset_token = $1
           AND reset_token_scadenza IS NOT NULL
           AND reset_token_scadenza > NOW()
         LIMIT 1`,
        [token]
      );
      const artigiano = rows[0];
      if (!artigiano) {
        return jsonRes({ detail: "Link non valido o scaduto. Richiedi un nuovo link di attivazione." }, 400);
      }

      const sha256PasswordHash = await sha256Hex(nuovaPassword);
      const updatedArtigianoRes = await edgeQuery(
        `UPDATE artigiani
         SET password_hash = $1,
             deve_cambiare_password = FALSE,
             reset_token = NULL,
             reset_token_scadenza = NULL
         WHERE id = $2 AND reset_token = $3
         RETURNING id, nome_ditta, email, categoria, citta, deve_cambiare_password, creato_il`,
        [sha256PasswordHash, artigiano.id, token]
      );
      if (!updatedArtigianoRes.rows[0]) {
        return jsonRes({ detail: "Link già utilizzato o scaduto." }, 400);
      }

      const cleanEmail = String(artigiano.email || "").trim().toLowerCase();
      const bcryptHash = hashPasswordCore(nuovaPassword);
      const profUpdateRes = await edgeQuery(
        `UPDATE profili
         SET password_hash = $1, deve_cambiare_password = FALSE, suspended = FALSE
         WHERE LOWER(email) = $2
         RETURNING id, email, name, role, telefono, avatar_url, suspended, deve_cambiare_password, created_at`,
        [bcryptHash, cleanEmail]
      );
      const mappedUser = profUpdateRes.rows[0] ? mapProfiloRow(profUpdateRes.rows[0]) : null;
      const azRes = mappedUser
        ? await edgeQuery(
            `SELECT * FROM aziende WHERE owner_id::text = $1 OR LOWER(email) = $2 ORDER BY created_at DESC LIMIT 1`,
            [mappedUser.id, cleanEmail]
          )
        : await edgeQuery(
            `SELECT * FROM aziende WHERE LOWER(email) = $1 ORDER BY created_at DESC LIMIT 1`,
            [cleanEmail]
          );
      const mappedAz = azRes.rows[0] ? mapAziendaRow(azRes.rows[0], false) : null;
      const redirectTo = mappedAz?.id ? `/aziende/${mappedAz.id}` : "/dashboard";

      const headers = new Headers();
      const tokens = mappedUser ? appendAuthCookies(headers, req, mappedUser.id, mappedUser.email) : {};

      return jsonRes(
        {
          ok: true,
          message: "Password impostata con successo.",
          redirect_to: redirectTo,
          artigiano: updatedArtigianoRes.rows[0],
          user: mappedUser,
          azienda: mappedAz,
          ...tokens,
        },
        200,
        headers
      );
    }

    // 5. Aziende
    if (method === "GET" && path === "/aziende/categorie-count") {
      const noStoreHeaders = new Headers({ "Cache-Control": "no-store" });
      if (!isNeonConfiguredCore()) {
        return jsonRes(aggregateCategoryCounts([]), 200, noStoreHeaders);
      }
      const bypassCache =
        Boolean(url.searchParams.get("_t") || url.searchParams.get("refresh")) ||
        String(req.headers.get("cache-control") || "").toLowerCase().includes("no-cache");
      const [allItems, activeCategoryNames] = await Promise.all([
        fetchActiveAziendeAndProfiliEdge(true),
        fetchActiveServiceCategoryNames(edgeQuery, { bypassCache }),
      ]);
      return jsonRes(aggregateCategoryCounts(allItems, activeCategoryNames), 200, noStoreHeaders);
    }

    if (path === "/aziende/mine") {
      const user = await getAuthedUser(req, url);

      if (method === "GET") {
        if (!user || user.role !== "azienda") return jsonRes(null);
        try {
          const resolved = await resolveAziendaForUserEdge(user);
          return jsonRes(resolved.mapped || mapProfiloToAziendaFallback(user, false));
        } catch {
          return jsonRes(mapProfiloToAziendaFallback(user, false));
        }
      }

      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);

      if (method === "PUT") {
        const schemaMeta = await getEdgeSchemaMeta();
        const body = await readJsonBody(req);
        const cur = await ensureRealAziendaRowForUserEdge(user, schemaMeta);
        if (!cur) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
        const nextCats = Array.isArray(body.categorie)
          ? body.categorie.map((c: unknown) => String(c || "").trim()).filter(Boolean)
          : normalizeTextArray(cur.categorie);
        const nextSubcats = Array.isArray(body.sottocategorie)
          ? body.sottocategorie.map((s: unknown) => String(s || "").trim()).filter(Boolean)
          : normalizeTextArray(cur.sottocategorie);
        const nextZones = Array.isArray(body.zone)
          ? body.zone.map((z: unknown) => String(z || "").trim()).filter(Boolean)
          : normalizeTextArray(cur.zone);
        const nextIndirizzo = body.indirizzo !== undefined && body.indirizzo !== null ? String(body.indirizzo).trim() : cur.indirizzo || "";
        const nextIndirizzo2 = body.indirizzo_2 !== undefined && body.indirizzo_2 !== null ? String(body.indirizzo_2).trim() : cur.indirizzo_2 || "";
        const nextIndirizzo3 = body.indirizzo_3 !== undefined && body.indirizzo_3 !== null ? String(body.indirizzo_3).trim() : cur.indirizzo_3 || "";
        const explicitLoc = normalizeGeoLocationPoint(body.location, body.lat, body.lng);
        const existingLoc = normalizeGeoLocationPoint(cur.location);
        const addressChanged =
          nextIndirizzo !== String(cur.indirizzo || "").trim() ||
          nextIndirizzo2 !== String(cur.indirizzo_2 || "").trim() ||
          nextIndirizzo3 !== String(cur.indirizzo_3 || "").trim() ||
          nextZones.join("|") !== normalizeTextArray(cur.zone).join("|");
        let nextLocation = explicitLoc || existingLoc;
        if (!explicitLoc && (!existingLoc || addressChanged)) {
          const geocoded = await geocodeAddressNominatimCore({
            indirizzo: nextIndirizzo,
            indirizzo_2: nextIndirizzo2,
            indirizzo_3: nextIndirizzo3,
            zone: nextZones,
          }).catch(() => null);
          if (geocoded) nextLocation = geocoded;
        }
        const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", nextCats);
        const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", nextSubcats);
        const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", nextZones);

        const hasEmailIn = body.email !== undefined && body.email !== null;
        const hasPecIn = body.pec !== undefined && body.pec !== null;
        const nextEmail = hasEmailIn ? String(body.email).trim().toLowerCase() : String(cur.email || "").trim().toLowerCase();
        const nextPec = hasPecIn ? String(body.pec).trim().toLowerCase() : String(cur.pec || "").trim().toLowerCase();
        if (!isValidOptionalEmailCore(nextEmail)) {
          return jsonRes({ detail: "Indirizzo Email ordinaria non valido." }, 400);
        }
        if (!isValidOptionalEmailCore(nextPec)) {
          return jsonRes({ detail: "Indirizzo Email PEC non valido." }, 400);
        }

        const updated = await edgeQuery(
          `UPDATE aziende SET
             nome = $1,
             categorie = $2${catParam.cast},
             sottocategorie = $3${subcatParam.cast},
             zone = $4${zoneParam.cast},
             piva = $5,
             descrizione = $6,
             telefono = $7,
             sito = $8,
             emergenze = $9,
             emergenze_weekend = $10,
             emergenze_notturno = $11,
             emergenze_telefono = $12,
             location = $13::jsonb,
             indirizzo = $14,
             indirizzo_2 = $15,
             indirizzo_3 = $16,
             email = $17,
             pec = $18
           WHERE id::text = $19
           RETURNING *`,
          [
            body.nome !== undefined && body.nome !== null ? String(body.nome).trim() : cur.nome,
            catParam.value,
            subcatParam.value,
            zoneParam.value,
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
            body.indirizzo !== undefined && body.indirizzo !== null ? String(body.indirizzo).trim() : cur.indirizzo || "",
            body.indirizzo_2 !== undefined && body.indirizzo_2 !== null ? String(body.indirizzo_2).trim() : cur.indirizzo_2 || "",
            body.indirizzo_3 !== undefined && body.indirizzo_3 !== null ? String(body.indirizzo_3).trim() : cur.indirizzo_3 || "",
            nextEmail,
            nextPec,
            cur.id,
          ]
        );
        return jsonRes(mapAziendaRow(updated.rows[0], false));
      }
    }

    if (method === "GET" && path === "/aziende/mine/foto") {
      const user = await getAuthedUser(req, url);
      if (!user || user.role !== "azienda" || !isNeonConfiguredCore()) {
        return jsonRes({ foto: [] });
      }
      try {
        const cleanEmail = String(user.email || "").trim().toLowerCase();
        const { rows } = await edgeQuery(
          `SELECT foto FROM aziende
           WHERE owner_id::text = $1 OR ($2 <> '' AND LOWER(COALESCE(email, '')) = $2)
           ORDER BY (CASE WHEN owner_id::text = $1 THEN 0 ELSE 1 END), created_at DESC
           LIMIT 1`,
          [user.id, cleanEmail]
        );
        const foto = rows[0] ? (normalizeJsonb(rows[0].foto, [], "foto") as any[]) : [];
        return jsonRes({ foto });
      } catch {
        return jsonRes({ foto: [] });
      }
    }

    if (method === "POST" && path === "/aziende/mine/foto") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const formData = await req.formData();
      const files = await extractUploadedFilesEdge(formData, ["files", "file", "foto"]);
      if (files.length === 0) return jsonRes({ detail: "Seleziona almeno una foto da caricare" }, 400);
      const mimes: string[] = [];
      for (const f of files) {
        const mime = resolveImageMimeEdge(f.mime, f.name);
        if (!mime) return jsonRes({ detail: "Formato non supportato: usa JPG, PNG o WEBP" }, 400);
        if (f.size > 5 * 1024 * 1024) return jsonRes({ detail: "Immagine troppo grande (max 5 MB)" }, 400);
        mimes.push(mime);
      }
      const cur = await ensureRealAziendaRowForUserEdge(user);
      if (!cur) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
      const curFoto = normalizeJsonb(cur.foto, [], "foto") as any[];
      if (curFoto.length + files.length > 6) {
        return jsonRes({ detail: `Massimo 6 foto nel portfolio: puoi aggiungerne ancora ${Math.max(0, 6 - curFoto.length)}` }, 400);
      }
      const uploadedFoto = await storeFileBlobsBatchEdge(
        user.id,
        files.map((f, i) => ({
          prefix: `gallery/${cur.id}`,
          bytes: f.bytes,
          mimeType: mimes[i],
          filename: f.name,
          isPublic: true,
        }))
      );
      const nextFoto = [...curFoto, ...uploadedFoto];
      await edgeQuery(`UPDATE aziende SET foto = $1::jsonb WHERE id::text = $2`, [JSON.stringify(nextFoto), cur.id]);
      return jsonRes({ foto: nextFoto });
    }

    const azMineFotoDelMatch = path.match(/^\/aziende\/mine\/foto\/([^/]+)$/);
    if (method === "DELETE" && azMineFotoDelMatch) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const fotoId = decodeURIComponent(azMineFotoDelMatch[1]);
      const cur = await ensureRealAziendaRowForUserEdge(user);
      if (!cur) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
      const curFoto = normalizeJsonb(cur.foto, [], "foto") as any[];
      const target = curFoto.find((f) => f.id === fotoId);
      if (!target) return jsonRes({ detail: "Foto non trovata" }, 404);
      await markFileDeletedEdge(target.path);
      const nextFoto = curFoto.filter((f) => f.id !== fotoId);
      const updRes = await edgeQuery(`UPDATE aziende SET foto = $1::jsonb WHERE id::text = $2 RETURNING *`, [JSON.stringify(nextFoto), cur.id]);
      if (updRes.rows[0] && typeof user === "object") {
        authedAziendaCacheMap.set(user, { rawRow: updRes.rows[0], mapped: mapAziendaRow(updRes.rows[0], false), isSyntheticProfilo: false });
      }
      return jsonRes({ foto: nextFoto });
    }

    if (path === "/aziende/mine/logo" && (method === "POST" || method === "DELETE")) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const cur = await ensureRealAziendaRowForUserEdge(user);
      if (!cur) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
      if (method === "DELETE") {
        if (cur.logo_url) await markFileDeletedEdge(String(cur.logo_url));
        const updDel = await edgeQuery(`UPDATE aziende SET logo_url = NULL WHERE id::text = $1 RETURNING *`, [cur.id]);
        if (updDel.rows[0] && typeof user === "object") {
          authedAziendaCacheMap.set(user, { rawRow: updDel.rows[0], mapped: mapAziendaRow(updDel.rows[0], false), isSyntheticProfilo: false });
        }
        return jsonRes({ logo: null, logo_url: null });
      }
      const formData = await req.formData();
      const files = await extractUploadedFilesEdge(formData, ["file", "files"]);
      const f = files[0];
      const mime = f ? resolveImageMimeEdge(f.mime, f.name) : null;
      if (!f || !mime) return jsonRes({ detail: "Formato non supportato: usa JPG, PNG o WEBP" }, 400);
      if (f.size > 5 * 1024 * 1024) return jsonRes({ detail: "Immagine troppo grande (max 5 MB)" }, 400);
      const entry = await storeFileBlobEdge(user.id, `logo/${cur.id}`, f.bytes, mime, f.name, true);
      const updLogo = await edgeQuery(`UPDATE aziende SET logo_url = $1 WHERE id::text = $2 RETURNING *`, [entry.path, cur.id]);
      if (updLogo.rows[0] && typeof user === "object") {
        authedAziendaCacheMap.set(user, { rawRow: updLogo.rows[0], mapped: mapAziendaRow(updLogo.rows[0], false), isSyntheticProfilo: false });
      }
      return jsonRes({ logo: entry.path, logo_url: entry.path });
    }

    if (method === "GET" && path.startsWith("/files/")) {
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "File non trovato" }, 404);
      const filePath = decodeURIComponent(path.slice("/files/".length)).trim();
      if (!filePath) return jsonRes({ detail: "File non trovato" }, 404);
      const { rows } = await edgeQuery(
        `SELECT path, owner_id, content_type, data_base64, is_public FROM file_blobs WHERE path = $1 AND COALESCE(is_deleted, FALSE) = FALSE LIMIT 1`,
        [filePath]
      );
      const rec = rows[0];
      if (!rec || !rec.data_base64) return jsonRes({ detail: "File non trovato" }, 404);
      const isPublic = rec.is_public !== false;
      if (!isPublic) {
        const user = await getAuthedUser(req, url).catch(() => null);
        if (!user) return jsonRes({ detail: "Autenticazione richiesta per visualizzare questo file" }, 401);
        const isOwner = String(rec.owner_id || "") === user.id || user.role === "admin";
        let isAuthorizedAzienda = false;
        if (!isOwner && user.role === "azienda") {
          const resolvedAz = await resolveAziendaForUserEdge(user);
          if (resolvedAz.mapped) {
            const azId = String(resolvedAz.mapped.id);
            const azCats = Array.isArray(resolvedAz.mapped.categorie) ? resolvedAz.mapped.categorie : [];
            const reqRes = await edgeQuery(`SELECT id, categoria, stato, foto FROM richieste WHERE COALESCE(foto::text, '') ILIKE $1`, [`%${filePath}%`]);
            const matchedReqs = reqRes.rows.filter((r: any) => {
              const fotos = normalizeJsonb(r.foto, [], "foto") as any[];
              return fotos.some((f) => f.path === filePath);
            });
            if (matchedReqs.some((r: any) => String(r.stato || "") !== "chiusa" && matchesAziendaCategoryEdge(azCats, String(r.categoria || "")))) {
              isAuthorizedAzienda = true;
            } else if (matchedReqs.length > 0) {
              const matchedIds = matchedReqs.map((r: any) => String(r.id));
              const respRes = await edgeQuery(
                `SELECT 1 FROM risposte WHERE richiesta_id::text = ANY($1::text[]) AND azienda_id::text = $2 LIMIT 1`,
                [matchedIds, azId]
              );
              isAuthorizedAzienda = respRes.rows.length > 0;
            }
          }
        }
        if (!isOwner && !isAuthorizedAzienda) {
          return jsonRes({ detail: "Accesso non autorizzato a questo file protetto" }, 403);
        }
      }
      const bin = Buffer.from(String(rec.data_base64), "base64");
      return new Response(bin, {
        status: 200,
        headers: {
          "Content-Type": String(rec.content_type || "image/jpeg"),
          "Cache-Control": isPublic ? "public, max-age=31536000, immutable" : "private, no-cache",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (method === "GET" && path === "/aziende") {
      const categoria = String(url.searchParams.get("categoria") || "").trim();
      const sottocategoria = String(url.searchParams.get("sottocategoria") || "").trim();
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
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));
      const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
      const paginated = url.searchParams.get("paginated") === "1" || url.searchParams.get("paginated") === "true";

      if (!isNeonConfiguredCore()) {
        return jsonRes(paginated ? { items: [], has_more: false } : []);
      }

      const allItems = await fetchActiveAziendeAndProfiliEdge(true);
      const filtered = filterAndSortAziendeCore(allItems, {
        categoria,
        sottocategoria,
        zona,
        q,
        verificate,
        emergenze,
        weekend,
        notturno,
        lat,
        lng,
        radiusKm,
      });
      const paged = filtered.slice(offset, offset + limit);
      const hasMore = offset + limit < filtered.length;

      return jsonRes(paginated ? { items: paged, has_more: hasMore } : paged);
    }

    const aziendaSubMatch = path.match(/^\/aziende\/([^/]+)\/(recensioni|offerte-lavoro)$/);
    if (method === "GET" && aziendaSubMatch) {
      const aziendaId = decodeURIComponent(aziendaSubMatch[1]);
      const sub = aziendaSubMatch[2];
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const user = await getAuthedUser(req, url).catch(() => null);
      const adminAccess = isAdminAuthorizedEdge(req, user);
      const azRes = await edgeQuery(
        `SELECT id, nome, suspended, attivo FROM aziende WHERE id::text = $1 LIMIT 1`,
        [aziendaId]
      );
      if (azRes.rows[0] && (Boolean(azRes.rows[0].suspended) || azRes.rows[0].attivo === false) && !adminAccess) {
        return jsonRes({ detail: "Azienda non trovata" }, 404);
      }
      if (sub === "recensioni") {
        const azNome = azRes.rows[0]?.nome ? String(azRes.rows[0].nome) : null;
        const schemaMeta = await getEdgeSchemaMeta().catch(() => null);
        const hasSourceCol = Boolean(schemaMeta?.company_reviews?.source);
        const [jobRes, companyRevRes] = await Promise.all([
          edgeQuery(
            `SELECT r.id, r.richiesta_id, r.azienda_id, r.client_id, r.client_name, r.voto, r.commento, r.created_at,
                    COALESCE(p.verified, p.verificato, FALSE) AS client_verified,
                    p.avatar_url AS client_avatar_url,
                    COALESCE(p.citta, '') AS client_citta
             FROM recensioni r
             LEFT JOIN profili p ON p.id::text = r.client_id::text
             WHERE r.azienda_id::text = $1
             ORDER BY r.created_at DESC
             LIMIT 50`,
            [aziendaId]
          ),
          edgeQuery(
            `SELECT id, azienda_id, azienda_nome, author_name, author_meta, avatar_url, rating, comment, positiva, location, service_category, period_label, ${
              hasSourceCol ? "source" : "NULL::text AS source"
            }, is_active, created_at
             FROM company_reviews
             WHERE azienda_id::text = $1 AND COALESCE(is_active, TRUE) = TRUE
             ORDER BY created_at DESC LIMIT 50`,
            [aziendaId]
          ),
        ]);
        const normalizedJob = jobRes.rows.map((r: any) => {
          const clientVerified = Boolean(r.client_verified);
          const parsedVoto = parseReviewRatingValue(r.voto);
          return {
            id: String(r.id),
            richiesta_id: r.richiesta_id || null,
            azienda_id: String(r.azienda_id || aziendaId),
            azienda_nome: azNome,
            client_id: r.client_id || null,
            client_name: String(r.client_name || "").trim(),
            client_verified: clientVerified,
            author_name: String(r.client_name || "").trim(),
            author_badge: clientVerified ? "Cliente verificato" : "Cliente",
            author_meta: null,
            avatar_url: r.client_avatar_url ? String(r.client_avatar_url) : null,
            voto: parsedVoto,
            rating: parsedVoto,
            commento: String(r.commento || "").trim(),
            comment: String(r.commento || "").trim(),
            positiva: null,
            location: r.client_citta ? String(r.client_citta).trim() : null,
            service_category: null,
            period_label: null,
            created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
          };
        });
        const normalizedCompany = companyRevRes.rows.map((r: any) => {
          const mapped = mapCompanyReviewRow(r)!;
          return {
            ...mapped,
            azienda_nome: mapped.azienda_nome || azNome,
            client_name: mapped.author_name,
            voto: mapped.rating,
            commento: mapped.comment,
          };
        });
        const combined = [...normalizedCompany, ...normalizedJob].sort((a, b) =>
          String(b.created_at).localeCompare(String(a.created_at))
        );
        return jsonRes(combined.slice(0, 50), 200, new Headers({ "Cache-Control": "no-store" }));
      }
      const { rows } = await edgeQuery(
        `SELECT id, titolo, descrizione, zona, tipo_contratto, retribuzione, contatto_email, contatto_telefono,
                in_evidenza, attivo, azienda_id, azienda_nome, azienda_verified, created_at
         FROM offerte_lavoro WHERE azienda_id::text = $1 AND attivo = true ORDER BY created_at DESC LIMIT 50`,
        [aziendaId]
      );
      return jsonRes(rows);
    }

    const aziendaDetailMatch = path.match(/^\/aziende\/([^/]+)$/);
    if (method === "GET" && aziendaDetailMatch) {
      const aziendaId = decodeURIComponent(aziendaDetailMatch[1]);
      const profiloId = aziendaId.startsWith("profilo-") ? aziendaId.slice("profilo-".length) : aziendaId;
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Azienda non trovata" }, 404);
      const user = await getAuthedUser(req, url).catch(() => null);
      const adminAccess = isAdminAuthorizedEdge(req, user);
      const { rows } = await edgeQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
      if (rows[0]) {
        if ((Boolean(rows[0].suspended) || rows[0].attivo === false) && !adminAccess) {
          return jsonRes({ detail: "Azienda non trovata" }, 404);
        }
        return jsonRes(mapAziendaRow(rows[0], !adminAccess));
      }
      if (adminAccess) {
        const pRes = await edgeQuery(
          `SELECT * FROM profili WHERE id::text = $1 LIMIT 1`,
          [profiloId]
        ).catch(() => ({ rows: [] as any[] }));
        if (pRes.rows[0] && String(pRes.rows[0].role || "").toLowerCase() === "azienda") {
          return jsonRes(mapProfiloToAziendaFallback(pRes.rows[0], false));
        }
      }
      return jsonRes({ detail: "Azienda non trovata" }, 404);
    }

    // 6. Annunci / Marketplace
    if (method === "GET" && path === "/annunci/meta") {
      if (isNeonConfiguredCore()) {
        const payload = await fetchPublicProductMetaFromDb(edgeQuery);
        return jsonRes(payload, 200, new Headers({ "Cache-Control": "no-store" }));
      }
      return jsonRes(buildOrderedAnnunciMetaCore([], { fromNeon: false }));
    }

    if (
      method === "POST" &&
      (path === "/annunci/ai-compila-foto" ||
        path === "/analizza-bolletta" ||
        path === "/analizza-macchinario")
    ) {
      return jsonRes(
        {
          detail:
            "Funzionalità AI disattivata sul portale CasaLavoroPRO. Compila i campi manualmente.",
        },
        410
      );
    }

    if (method === "GET" && path === "/annunci/mine") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!["azienda", "privato", "admin"].includes(user.role)) return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      try {
        const schemaMeta = await getEdgeSchemaMeta();
        const mercOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "mercatino", "m");
        const azOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "aziende");
        const scope = await resolveOwnedMercatinoScopeEdge(user, schemaMeta);
        const includeShops = hasOptionalShopColumns(schemaMeta);
        const runMercMineQuery = (withShops: boolean, orderExpr = mercOrderCreated) => {
          const shopSelect = withShops
            ? `neg.slug::text AS negozio_slug,
               neg.nome::text AS negozio_nome,
               neg.logo_url::text AS negozio_logo_url,
               neg.tipo_venditore::text AS negozio_tipo_venditore,
               neg.citta::text AS negozio_citta,
               neg.provincia::text AS negozio_provincia`
            : `NULL::text AS negozio_slug,
               NULL::text AS negozio_nome,
               NULL::text AS negozio_logo_url,
               CASE WHEN COALESCE(m.venditore_privato, FALSE) THEN 'privato' ELSE 'artigiano' END::text AS negozio_tipo_venditore,
               NULL::text AS negozio_citta,
               NULL::text AS negozio_provincia`;
          const shopJoin = withShops
            ? `LEFT JOIN negozi neg ON m.venditore_privato = TRUE AND neg.owner_id::text = m.owner_id::text`
            : "";
          return scope.aziendaIds.length > 0
            ? edgeQuery(
                `SELECT m.*,
                        COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
                        COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
                        COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email,
                        ${shopSelect}
                 FROM mercatino m
                 LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
                 ${shopJoin}
                 WHERE m.owner_id::text = ANY($1::text[])
                    OR m.azienda_id::text = ANY($2::text[])
                 ORDER BY ${orderExpr} DESC
                 LIMIT 250`,
                [scope.ownerIds, scope.aziendaIds]
              )
            : edgeQuery(
                `SELECT m.*,
                        COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
                        COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
                        COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email,
                        ${shopSelect}
                 FROM mercatino m
                 LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
                 ${shopJoin}
                 WHERE m.owner_id::text = ANY($1::text[])
                 ORDER BY ${orderExpr} DESC
                 LIMIT 250`,
                [scope.ownerIds]
              );
        };
        let mercRows: any[] = [];
        try {
          const resMerc = await runMercMineQuery(includeShops);
          mercRows = resMerc.rows;
        } catch (mercErr: any) {
          const code = String(mercErr?.code || mercErr?.pgCode || mercErr?.sourceError?.code || "").toUpperCase();
          const msg = String(mercErr?.message || "").toLowerCase();
          const isMissingSchema =
            code === "42P01" ||
            code === "42703" ||
            ((msg.includes("column") || msg.includes("relation")) && msg.includes("does not exist"));
          if (isMissingSchema) {
            const safeOrder = msg.includes("created_at") ? "m.id" : mercOrderCreated;
            const fallbackMerc = await runMercMineQuery(false, safeOrder);
            mercRows = fallbackMerc.rows;
          } else {
            throw mercErr;
          }
        }
        const mercItems = mercRows.map((r: any) => mapMercatinoRow(r, false));

        let pmItems: any[] = [];
        if (user.role === "azienda" || user.role === "admin") {
          const userEmail = String(user.email || "").trim().toLowerCase();
          const { rows: pmRows } = await edgeQuery(
            `SELECT
               pm.id, pm.titolo, pm.descrizione, pm.categoria, pm.sottocategoria,
               pm.categoria_id, pm.categoria_slug, pm.categoria_path,
               pm.condizione, pm.stato_prodotto, pm.prezzo, COALESCE(pm.iva_inclusa, FALSE) AS iva_inclusa, pm.disponibilita,
               pm.immagine_url, pm.creato_il,
               a.nome_ditta, COALESCE(a.email, az.email, '') AS azienda_email, a.citta,
               COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
               COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '') AS azienda_nome,
               az.telefono AS azienda_telefono,
               az.whatsapp AS azienda_whatsapp,
               az.zone AS azienda_zone,
               COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
               COALESCE(az.rating, 0) AS rating,
               COALESCE(az.recensioni_count, 0) AS recensioni
             FROM prodotti_marketplace pm
             LEFT JOIN artigiani a ON a.id = pm.artigiano_id
             LEFT JOIN LATERAL (
               SELECT id, nome, email, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count, owner_id
               FROM aziende
               WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                  OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
               ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, ${azOrderCreated} DESC
               LIMIT 1
             ) az ON TRUE
             WHERE ($1 <> '' AND a.email IS NOT NULL AND LOWER(a.email) = $1)
                OR az.owner_id::text = ANY($2::text[])
                OR (cardinality($3::text[]) > 0 AND pm.azienda_id::text = ANY($3::text[]))
             ORDER BY pm.creato_il DESC
             LIMIT 300`,
            [userEmail, scope.ownerIds, scope.aziendaIds]
          );
          pmItems = pmRows
            .map((r: any) =>
              mapProdottoMarketplaceRow({
                ...r,
                citta: r.citta || (Array.isArray(r.azienda_zone) ? r.azienda_zone[0] : ""),
              })
            )
            .filter(Boolean);
        }

        const seenIds = new Set<string>();
        const combined = [...mercItems, ...pmItems]
          .filter((item) => {
            const k = String(item?.id || "");
            if (!k || seenIds.has(k)) return false;
            seenIds.add(k);
            return true;
          })
          .sort((a, b) => String(b?.created_at || "").localeCompare(String(a?.created_at || "")));
        return jsonRes(combined);
      } catch (err: any) {
        return jsonRes({ detail: sanitizePgError(err, "Errore nel caricamento dei tuoi annunci da Neon.") }, 500);
      }
    }

    if (method === "GET" && path === "/annunci") {
      const tipo = String(url.searchParams.get("tipo") || "").trim().toLowerCase();
      const condizioneParam = String(url.searchParams.get("condizione") || "").trim().toLowerCase();
      const categoria = String(url.searchParams.get("categoria") || "").trim();
      const sottocategoria = String(url.searchParams.get("sottocategoria") || "").trim();
      const categoriaSlug = String(url.searchParams.get("categoria_slug") || "").trim().toLowerCase();
      const zona = String(url.searchParams.get("zona") || url.searchParams.get("comune") || "").trim();
      const q = String(url.searchParams.get("q") || "").trim();
      const aziendaIdFilter = String(url.searchParams.get("azienda_id") || "").trim();
      const tipoVenditoreFilterRaw = String(url.searchParams.get("tipo_venditore") || "").trim().toLowerCase();
      const tipoVenditoreFilter =
        tipoVenditoreFilterRaw === "privato" || tipoVenditoreFilterRaw === "artigiano"
          ? tipoVenditoreFilterRaw
          : "";
      const pMinStr = url.searchParams.get("prezzo_min");
      const pMaxStr = url.searchParams.get("prezzo_max");
      const prezzoMin = pMinStr !== null && pMinStr !== "" ? Number(pMinStr) : null;
      const prezzoMax = pMaxStr !== null && pMaxStr !== "" ? Number(pMaxStr) : null;
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 24)));
      const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
      const paginated = url.searchParams.get("paginated") === "1" || url.searchParams.get("paginated") === "true";
      const effectiveCondizione =
        condizioneParam === "nuovo" || condizioneParam === "usato"
          ? condizioneParam
          : tipo === "nuovo"
            ? "nuovo"
            : "";

      if (!isNeonConfiguredCore()) {
        return jsonRes(paginated ? { items: [], has_more: false } : []);
      }

      const includeMarketplaceProducts = tipo !== "noleggio";
      const mercConditions: string[] = [
        `COALESCE(m.disponibile, true) = true`,
        `COALESCE(m.attivo, true) = true`,
        `COALESCE(m.venduto, false) = false`,
      ];
      if (tipo === "usato" || tipo === "vendita" || tipo === "marketplace") {
        mercConditions.push(`m.tipo IN ('vendita', 'usato', 'marketplace', 'nuovo')`);
      } else if (tipo === "nuovo") {
        mercConditions.push(
          `(m.tipo = 'nuovo' OR LOWER(COALESCE(m.condizione, '')) = 'nuovo' OR (m.tipo IN ('vendita', 'usato', 'marketplace') AND LOWER(COALESCE(m.stato, '')) = 'nuovo'))`
        );
      } else if (tipo === "noleggio") {
        mercConditions.push(`(m.tipo = 'noleggio' OR m.tipo IS NULL OR m.tipo = '')`);
      }

      const outerConditions: string[] = [];
      const params: any[] = [];
      let pIdx = 1;

      if (categoriaSlug) {
        const slugNode = resolveProductCategoryNodeCore("", "", categoriaSlug);
        if (slugNode && slugNode.sub_path) {
          const catTerms = getAnnuncioCategoryFilterTermsCore(slugNode.root_nome).map((t) => `%${t}%`);
          outerConditions.push(
            `(LOWER(COALESCE(categoria_slug, '')) = $${pIdx} OR LOWER(COALESCE(categoria_slug, '')) LIKE $${pIdx + 1} OR (NULLIF(BTRIM(categoria_slug), '') IS NULL AND categoria ILIKE ANY($${pIdx + 2}::text[]) AND (COALESCE(sottocategoria, '') ILIKE $${pIdx + 3} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 4} OR categoria ILIKE $${pIdx + 5})))`
          );
          params.push(
            categoriaSlug,
            `${categoriaSlug}/%`,
            catTerms,
            slugNode.sub_path,
            `${slugNode.sub_path} > %`,
            `%${slugNode.nome}%`
          );
          pIdx += 6;
        } else if (slugNode) {
          const catTerms = getAnnuncioCategoryFilterTermsCore(slugNode.root_nome).map((t) => `%${t}%`);
          outerConditions.push(
            `(LOWER(COALESCE(categoria_slug, '')) = $${pIdx} OR LOWER(COALESCE(categoria_slug, '')) LIKE $${pIdx + 1} OR categoria ILIKE ANY($${pIdx + 2}::text[]))`
          );
          params.push(categoriaSlug, `${categoriaSlug}/%`, catTerms);
          pIdx += 3;
        } else {
          outerConditions.push(
            `(LOWER(COALESCE(categoria_slug, '')) = $${pIdx} OR LOWER(COALESCE(categoria_slug, '')) LIKE $${pIdx + 1})`
          );
          params.push(categoriaSlug, `${categoriaSlug}/%`);
          pIdx += 2;
        }
      } else if (sottocategoria && sottocategoria !== "Tutti") {
        const scopedSubNode =
          categoria && categoria !== "Tutti"
            ? resolveProductCategoryNodeCore(categoria, sottocategoria, "")
            : sottocategoria.includes(">")
              ? resolveProductCategoryNodeCore("", sottocategoria, "")
              : null;
        if (scopedSubNode && scopedSubNode.depth >= 2) {
          outerConditions.push(
            `(LOWER(COALESCE(categoria_slug, '')) = $${pIdx} OR LOWER(COALESCE(categoria_slug, '')) LIKE $${pIdx + 1} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 2} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 3} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 4})`
          );
          params.push(
            scopedSubNode.slug,
            `${scopedSubNode.slug}/%`,
            scopedSubNode.sub_path,
            `${scopedSubNode.sub_path} > %`,
            sottocategoria
          );
          pIdx += 5;
        } else {
          outerConditions.push(
            `(COALESCE(sottocategoria, '') ILIKE $${pIdx} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 1} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 2})`
          );
          params.push(sottocategoria, `${sottocategoria} > %`, `% > ${sottocategoria}`);
          pIdx += 3;
        }
      }
      if (effectiveCondizione === "nuovo") {
        outerConditions.push(
          `LOWER(COALESCE(NULLIF(BTRIM(condizione), ''), CASE WHEN LOWER(COALESCE(stato, '')) = 'nuovo' THEN 'nuovo' ELSE '' END)) = 'nuovo'`
        );
      } else if (effectiveCondizione === "usato") {
        outerConditions.push(
          `LOWER(COALESCE(NULLIF(BTRIM(condizione), ''), CASE WHEN LOWER(COALESCE(stato, '')) = 'nuovo' THEN 'nuovo' WHEN tipo IN ('vendita', 'usato', 'marketplace') THEN 'usato' ELSE '' END)) = 'usato'`
        );
      }
      if (categoria && categoria !== "Tutti") {
        const catTerms = getAnnuncioCategoryFilterTermsCore(categoria).map((t) => `%${t}%`);
        outerConditions.push(`categoria ILIKE ANY($${pIdx++}::text[])`);
        params.push(catTerms);
      }
      if (zona) {
        outerConditions.push(`(comune ILIKE $${pIdx} OR zona ILIKE $${pIdx})`);
        params.push(`%${zona}%`);
        pIdx++;
      }
      if (q) {
        outerConditions.push(
          `(titolo ILIKE $${pIdx} OR descrizione ILIKE $${pIdx} OR categoria ILIKE $${pIdx} OR COALESCE(sottocategoria, '') ILIKE $${pIdx} OR COALESCE(categoria_path, '') ILIKE $${pIdx} OR comune ILIKE $${pIdx} OR zona ILIKE $${pIdx} OR azienda_nome ILIKE $${pIdx})`
        );
        params.push(`%${q}%`);
        pIdx++;
      }
      if (aziendaIdFilter) {
        outerConditions.push(`COALESCE(azienda_id, '') = $${pIdx++}`);
        params.push(aziendaIdFilter);
      }
      if (tipoVenditoreFilter === "privato") {
        outerConditions.push(
          `(venditore_privato = TRUE AND COALESCE(NULLIF(LOWER(BTRIM(negozio_tipo_venditore)), ''), 'privato') = 'privato')`
        );
      } else if (tipoVenditoreFilter === "artigiano") {
        outerConditions.push(
          `(venditore_privato = FALSE OR LOWER(COALESCE(negozio_tipo_venditore, '')) = 'artigiano')`
        );
      }
      if (prezzoMin !== null && !Number.isNaN(prezzoMin)) {
        outerConditions.push(`(prezzo IS NOT NULL AND prezzo >= $${pIdx++})`);
        params.push(prezzoMin);
      }
      if (prezzoMax !== null && !Number.isNaN(prezzoMax)) {
        outerConditions.push(`(prezzo IS NOT NULL AND prezzo <= $${pIdx++})`);
        params.push(prezzoMax);
      }

      const schemaMeta = await getEdgeSchemaMeta().catch((metaErr: any) => {
        console.warn("[GET /api/annunci Edge] schema meta non disponibile, uso fallback compatibile:", {
          tipo: tipo || "all",
          code: String(metaErr?.code || metaErr?.pgCode || ""),
          message: String(metaErr?.message || "").slice(0, 180),
        });
        return null;
      });
      const includeShops = hasOptionalShopColumns(schemaMeta);
      const mercSelectCreated = resolveSelectCreatedAtExpr(schemaMeta, "mercatino", "m");
      const azOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "aziende");
      const mercOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "mercatino", "m");
      const buildMercSelect = (withShops: boolean) => `
        SELECT
          m.id::text AS id,
          m.tipo::text AS tipo,
          m.titolo::text AS titolo,
          COALESCE(m.descrizione, '')::text AS descrizione,
          COALESCE(m.categoria, 'Edilizia')::text AS categoria,
          m.sottocategoria::text AS sottocategoria,
          m.categoria_id::int AS categoria_id,
          m.categoria_slug::text AS categoria_slug,
          m.categoria_path::text AS categoria_path,
          COALESCE(m.comune, '')::text AS comune,
          COALESCE(m.zona, '')::text AS zona,
          m.prezzo::numeric AS prezzo,
          COALESCE(m.unita, 'giorno')::text AS unita,
          COALESCE(m.unita_misura, 'giorno')::text AS unita_misura,
          COALESCE(
            NULLIF(BTRIM(m.modalita_prezzo), ''),
            CASE
              WHEN m.tipo = 'noleggio' AND COALESCE(m.chiedi_info, FALSE) = TRUE THEN 'chiedi_info'
              WHEN m.tipo = 'noleggio' AND LOWER(COALESCE(m.unita, m.unita_misura, '')) = 'ora' THEN 'ora'
              WHEN m.tipo = 'noleggio' THEN 'giorno'
              WHEN m.prezzo IS NULL OR COALESCE(m.chiedi_info, FALSE) = TRUE THEN 'chiedi_info'
              ELSE 'fisso'
            END
          )::text AS modalita_prezzo,
          COALESCE(m.chiedi_info, FALSE) AS chiedi_info,
          COALESCE(m.iva_inclusa, FALSE) AS iva_inclusa,
          m.stato::text AS stato,
          COALESCE(
            NULLIF(BTRIM(m.condizione), ''),
            CASE
              WHEN m.tipo = 'nuovo' OR LOWER(COALESCE(m.stato, '')) = 'nuovo' THEN 'nuovo'
              WHEN m.tipo IN ('vendita', 'usato', 'marketplace') THEN 'usato'
              ELSE NULL
            END
          )::text AS condizione,
          m.cauzione::numeric AS cauzione,
          m.immagine_url::text AS immagine_url,
          COALESCE(m.foto, '[]'::jsonb) AS foto,
          COALESCE(m.disponibile, TRUE) AS disponibile,
          COALESCE(m.attivo, TRUE) AS attivo,
          COALESCE(m.venduto, FALSE) AS venduto,
          COALESCE(m.contatto_telefono, '')::text AS contatto_telefono,
          COALESCE(m.azienda_telefono, '')::text AS azienda_telefono,
          COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
          COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
          m.azienda_id::text AS azienda_id,
          COALESCE(m.azienda_nome, '')::text AS azienda_nome,
          COALESCE(m.azienda_verified, FALSE) AS azienda_verified,
          COALESCE(m.venditore_privato, FALSE) AS venditore_privato,
          ${withShops ? "COALESCE(m.quantita, 1)::int" : "1::int"} AS quantita,
          ${withShops ? "COALESCE(NULLIF(BTRIM(m.consegna), ''), 'ritiro')::text" : "'ritiro'::text"} AS consegna,
          ${withShops ? "neg.slug::text" : "NULL::text"} AS negozio_slug,
          ${withShops ? "neg.nome::text" : "NULL::text"} AS negozio_nome,
          ${withShops ? "neg.logo_url::text" : "NULL::text"} AS negozio_logo_url,
          ${
            withShops
              ? "COALESCE(NULLIF(BTRIM(neg.tipo_venditore), ''), CASE WHEN COALESCE(m.venditore_privato, FALSE) THEN 'privato' ELSE 'artigiano' END)::text"
              : "CASE WHEN COALESCE(m.venditore_privato, FALSE) THEN 'privato' ELSE 'artigiano' END::text"
          } AS negozio_tipo_venditore,
          ${withShops ? "neg.citta::text" : "NULL::text"} AS negozio_citta,
          ${withShops ? "neg.provincia::text" : "NULL::text"} AS negozio_provincia,
          COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email,
          COALESCE(m.rating, 0)::numeric AS rating,
          COALESCE(m.recensioni, 0)::int AS recensioni,
          ${mercSelectCreated}
        FROM mercatino m
        LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
        ${withShops ? "LEFT JOIN negozi neg ON m.venditore_privato = TRUE AND neg.owner_id::text = m.owner_id::text AND COALESCE(neg.attivo, TRUE) = TRUE" : ""}
        WHERE ${mercConditions.join(" AND ")}
      `;

      const prodottiSelect = `
        UNION ALL
        SELECT
          ('pm-' || pm.id::text) AS id,
          (CASE
            WHEN LOWER(COALESCE(NULLIF(BTRIM(pm.condizione), ''), NULLIF(BTRIM(pm.stato_prodotto), ''), 'nuovo')) = 'usato'
              THEN 'usato'
            ELSE 'nuovo'
          END)::text AS tipo,
          pm.titolo::text AS titolo,
          COALESCE(pm.descrizione, '')::text AS descrizione,
          COALESCE(NULLIF(BTRIM(pm.categoria), ''), 'Vendita & Usato')::text AS categoria,
          NULLIF(BTRIM(pm.sottocategoria), '')::text AS sottocategoria,
          pm.categoria_id::int AS categoria_id,
          pm.categoria_slug::text AS categoria_slug,
          pm.categoria_path::text AS categoria_path,
          COALESCE(NULLIF(BTRIM(a.citta), ''), NULLIF(BTRIM(az.zone[1]), ''), '')::text AS comune,
          COALESCE(NULLIF(BTRIM(a.citta), ''), NULLIF(BTRIM(az.zone[1]), ''), '')::text AS zona,
          pm.prezzo::numeric AS prezzo,
          'fisso'::text AS unita,
          'fisso'::text AS unita_misura,
          (CASE WHEN pm.prezzo IS NULL THEN 'chiedi_info' ELSE 'fisso' END)::text AS modalita_prezzo,
          (pm.prezzo IS NULL) AS chiedi_info,
          COALESCE(pm.iva_inclusa, FALSE) AS iva_inclusa,
          (CASE
            WHEN LOWER(COALESCE(NULLIF(BTRIM(pm.condizione), ''), NULLIF(BTRIM(pm.stato_prodotto), ''), 'nuovo')) = 'usato'
              THEN 'Buono'
            ELSE 'Nuovo'
          END)::text AS stato,
          COALESCE(NULLIF(BTRIM(pm.condizione), ''), NULLIF(BTRIM(pm.stato_prodotto), ''), 'nuovo')::text AS condizione,
          NULL::numeric AS cauzione,
          pm.immagine_url::text AS immagine_url,
          '[]'::jsonb AS foto,
          COALESCE(pm.disponibilita, TRUE) AS disponibile,
          TRUE AS attivo,
          FALSE AS venduto,
          COALESCE(az.telefono, '')::text AS contatto_telefono,
          COALESCE(az.telefono, '')::text AS azienda_telefono,
          COALESCE(NULLIF(BTRIM(az.whatsapp), ''), az.telefono, '')::text AS telefono_whatsapp,
          COALESCE(a.email, az.email, '')::text AS email_contatto,
          COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
          COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '')::text AS azienda_nome,
          COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
          FALSE AS venditore_privato,
          1::int AS quantita,
          'ritiro'::text AS consegna,
          NULL::text AS negozio_slug,
          NULL::text AS negozio_nome,
          NULL::text AS negozio_logo_url,
          'artigiano'::text AS negozio_tipo_venditore,
          NULL::text AS negozio_citta,
          NULL::text AS negozio_provincia,
          COALESCE(a.email, az.email, '')::text AS azienda_email,
          COALESCE(az.rating, 0)::numeric AS rating,
          COALESCE(az.recensioni_count, 0)::int AS recensioni,
          COALESCE(pm.creato_il, NOW()) AS created_at
        FROM prodotti_marketplace pm
        LEFT JOIN artigiani a ON a.id = pm.artigiano_id
        LEFT JOIN LATERAL (
          SELECT id, nome, email, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count, suspended
          FROM aziende
          WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
             OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
          ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, ${azOrderCreated} DESC
          LIMIT 1
        ) az ON TRUE
        WHERE COALESCE(pm.disponibilita, TRUE) = TRUE
          AND COALESCE(az.suspended, FALSE) = FALSE
      `;

      const whereOuter = outerConditions.length > 0 ? `WHERE ${outerConditions.join(" AND ")}` : "";
      const queryParams = [...params, limit + 1, offset];
      const buildCombinedSql = (withShops: boolean, withMarketplace: boolean) => `
        SELECT * FROM (
          ${buildMercSelect(withShops)}
          ${withMarketplace ? prodottiSelect : ""}
        ) combined
        ${whereOuter}
        ORDER BY created_at DESC
        LIMIT $${pIdx} OFFSET $${pIdx + 1}
      `;

      const logAnnunciErr = (branch: string, err: any) => {
        console.error("[GET /api/annunci Edge] Errore query:", {
          route: "GET /api/annunci",
          tipo: tipo || "all",
          branch,
          status: isNeonQuotaErrorCore(err) ? 402 : 500,
          code: String(err?.code || err?.pgCode || err?.sourceError?.code || ""),
          message: String(err?.message || "").slice(0, 220),
        });
      };

      const attempts: Array<{ branch: string; sql: string; args: any[] }> = [
        {
          branch: includeShops ? "primary_with_shops" : "primary_legacy_no_shops",
          sql: buildCombinedSql(includeShops, includeMarketplaceProducts),
          args: queryParams,
        },
      ];
      if (includeShops) {
        attempts.push({
          branch: "fallback_no_shops",
          sql: buildCombinedSql(false, includeMarketplaceProducts),
          args: queryParams,
        });
      }
      if (includeMarketplaceProducts) {
        attempts.push({
          branch: "fallback_mercatino_only",
          sql: buildCombinedSql(false, false),
          args: queryParams,
        });
      }

      const directWhere: string[] = [...mercConditions];
      const directParams: any[] = [];
      let dIdx = 1;
      if (categoria && categoria !== "Tutti") {
        const catTerms = getAnnuncioCategoryFilterTermsCore(categoria).map((t) => `%${t}%`);
        directWhere.push(`COALESCE(m.categoria, '') ILIKE ANY($${dIdx++}::text[])`);
        directParams.push(catTerms);
      }
      if (zona) {
        directWhere.push(`(COALESCE(m.comune, '') ILIKE $${dIdx} OR COALESCE(m.zona, '') ILIKE $${dIdx})`);
        directParams.push(`%${zona}%`);
        dIdx++;
      }
      if (q) {
        directWhere.push(`(COALESCE(m.titolo, '') ILIKE $${dIdx} OR COALESCE(m.descrizione, '') ILIKE $${dIdx})`);
        directParams.push(`%${q}%`);
        dIdx++;
      }
      if (aziendaIdFilter) {
        directWhere.push(`COALESCE(m.azienda_id::text, '') = $${dIdx++}`);
        directParams.push(aziendaIdFilter);
      }
      if (tipoVenditoreFilter === "privato") {
        directWhere.push(`COALESCE(m.venditore_privato, FALSE) = TRUE`);
      } else if (tipoVenditoreFilter === "artigiano") {
        directWhere.push(`COALESCE(m.venditore_privato, FALSE) = FALSE`);
      }
      directParams.push(limit + 1, offset);
      attempts.push({
        branch: "fallback_direct_mercatino",
        sql: `SELECT m.* FROM mercatino m WHERE ${directWhere.join(" AND ")} ORDER BY ${mercOrderCreated} DESC LIMIT $${dIdx} OFFSET $${dIdx + 1}`,
        args: directParams,
      });
      if (mercOrderCreated !== "m.id") {
        attempts.push({
          branch: "fallback_direct_mercatino_by_id",
          sql: `SELECT m.* FROM mercatino m WHERE ${directWhere.join(" AND ")} ORDER BY m.id DESC LIMIT $${dIdx} OFFSET $${dIdx + 1}`,
          args: directParams,
        });
      }

      let rows: any[] | null = null;
      let lastErr: any = null;
      for (const attempt of attempts) {
        try {
          const result = await edgeQueryRaw(attempt.sql, attempt.args);
          rows = result.rows;
          break;
        } catch (err: any) {
          lastErr = err;
          logAnnunciErr(attempt.branch, err);
          if (isNeonQuotaErrorCore(err)) {
            break;
          }
        }
      }

      if (!rows) {
        throw lastErr || new Error("Errore nel caricamento del catalogo da Neon.");
      }

      const hasMore = rows.length > limit;
      const mappedItems = rows
        .slice(0, limit)
        .map((r: any) => (String(r.id || "").startsWith("pm-") ? mapProdottoMarketplaceRow(r) : mapMercatinoRow(r, true)))
        .filter(Boolean);
      const reqLang = resolveRequestTranslationLang({
        queryLang: url.searchParams.get("lang") ?? url.searchParams.get("locale"),
        headerLang: req.headers.get("x-lang"),
        cookieHeader: req.headers.get("cookie"),
      });
      const items = await localizeListingItemsForRead(mappedItems as any[], reqLang, edgeQuery);

      return jsonRes(paginated ? { items, has_more: hasMore } : items);
    }

    if (method === "POST" && path === "/annunci/bulk-csv") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!["azienda", "admin"].includes(user.role)) return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);

      const b = await readJsonBody(req);
      let rawRows: any[] = [];
      if (Array.isArray(b.rows)) {
        rawRows = b.rows;
      } else if (Array.isArray(b.prodotti)) {
        rawRows = b.prodotti;
      } else if (typeof b.csv === "string" && b.csv.trim()) {
        try {
          rawRows = parseImportPayload(b.csv, "csv");
        } catch (err: any) {
          return jsonRes({ detail: err?.message || "Formato CSV non valido." }, 400);
        }
      }

      if (rawRows.length === 0) {
        return jsonRes({ detail: "Il file CSV non contiene righe valide da importare." }, 400);
      }
      if (rawRows.length > 1000) {
        return jsonRes({ detail: "Massimo 1000 prodotti per singola importazione CSV." }, 400);
      }

      const defaultCondizione = normalizeProductCondizione(
        b.default_condizione ?? b.default_modalita ?? b.condizione,
        "nuovo"
      );
      const rawDefaultCat = String(b.default_categoria || "").trim();
      if (rawDefaultCat && !isValidAnnuncioCategory(rawDefaultCat)) {
        return jsonRes({ detail: "Categoria predefinita non valida." }, 400);
      }
      const defaultCategoria = rawDefaultCat ? resolveAnnuncioCategoryCore(rawDefaultCat) : "Vendita & Usato";
      const defaultSottocategoria = String(b.default_sottocategoria || "").trim() || null;
      const defaultCategoriaSlug = String(b.default_categoria_slug || "").trim() || null;

      const normalizedItems: NormalizedMarketplaceProduct[] = [];
      let skipped = 0;
      for (const row of rawRows) {
        const norm = normalizeMarketplaceProductInput(row, {
          categoria: defaultCategoria,
          sottocategoria: defaultSottocategoria,
          categoria_slug: defaultCategoriaSlug,
          condizione: defaultCondizione,
        });
        if (norm) {
          normalizedItems.push(norm);
        } else {
          skipped++;
        }
      }

      if (normalizedItems.length === 0) {
        return jsonRes(
          { detail: "Nessun prodotto valido trovato nel CSV (verifica che ogni riga abbia titolo e prezzo valido)." },
          400
        );
      }

      const requestedAzId = String(b.azienda_id || "").trim();
      let targetAz: any = null;
      if (user.role === "azienda") {
        const resolvedAz = await resolveAziendaForUserEdge(user);
        targetAz = resolvedAz.mapped || null;
        if (!targetAz) return jsonRes({ detail: "Profilo azienda non trovato." }, 404);
        if (targetAz.suspended) return jsonRes({ detail: "Profilo azienda sospeso o non attivo." }, 403);
      } else if (requestedAzId) {
        const azRes = await edgeQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [requestedAzId]);
        targetAz = azRes.rows[0] ? mapAziendaRow(azRes.rows[0], false) : null;
      }

      const dittaEmail = String(b.ditta_email || targetAz?.email || user.email || "").trim().toLowerCase();
      const dittaNome = String(b.ditta_nome || targetAz?.nome || user.name || "Azienda CasaLavoroPRO").trim();
      const dittaCitta = String(
        b.ditta_citta || (Array.isArray(targetAz?.zone) ? targetAz.zone[0] : "") || "Italia"
      ).trim();

      let artigianoId = Number(b.artigiano_id || 0);
      if (!Number.isInteger(artigianoId) || artigianoId <= 0) {
        const artRes = await edgeQuery(
          `INSERT INTO artigiani (nome_ditta, email, categoria, citta, deve_cambiare_password)
           VALUES ($1, $2, $3, $4, FALSE)
           ON CONFLICT (email) DO UPDATE SET
             nome_ditta = COALESCE(NULLIF(BTRIM(EXCLUDED.nome_ditta), ''), artigiani.nome_ditta),
             citta = COALESCE(NULLIF(BTRIM(EXCLUDED.citta), ''), artigiani.citta)
           RETURNING id`,
          [dittaNome, dittaEmail, defaultCategoria, dittaCitta]
        );
        artigianoId = Number(artRes.rows[0].id);
      }

      const targetAziendaId = targetAz?.id || (requestedAzId || null);
      const existingTitlesRes = targetAziendaId
        ? await edgeQuery(
            `SELECT titolo FROM mercatino WHERE azienda_id::text = $1
             UNION ALL
             SELECT titolo FROM prodotti_marketplace WHERE azienda_id::text = $1`,
            [String(targetAziendaId)]
          ).catch(() => ({ rows: [] as any[] }))
        : await edgeQuery(`SELECT titolo FROM prodotti_marketplace WHERE artigiano_id = $1`, [artigianoId]).catch(() => ({
            rows: [] as any[],
          }));
      const seenBulkTitles = new Set<string>(
        existingTitlesRes.rows.map((r: any) => normalizeDuplicateTitleKeyCore(String(r.titolo || ""))).filter(Boolean)
      );
      const uniqueBulkItems: NormalizedMarketplaceProduct[] = [];
      for (const prod of normalizedItems) {
        const key = normalizeDuplicateTitleKeyCore(prod.titolo);
        if (!key || seenBulkTitles.has(key)) {
          skipped++;
          continue;
        }
        seenBulkTitles.add(key);
        if (prod.immagine_url) {
          prod.immagine_url =
            (await externalizeImageDataUrlEdge(
              prod.immagine_url,
              `noleggio/${targetAziendaId || "bulk"}`,
              user.id || "admin",
              "prodotto.webp"
            )) || prod.immagine_url;
        }
        uniqueBulkItems.push(prod);
      }

      const catIdBySlug = await resolveProductCategoryIdMapEdge(uniqueBulkItems.map((it) => it.categoria_slug));
      let imported = 0;
      const BATCH_SIZE = 200;
      for (let i = 0; i < uniqueBulkItems.length; i += BATCH_SIZE) {
        const batch = uniqueBulkItems.slice(i, i + BATCH_SIZE);
        const placeholders: string[] = [];
        const batchParams: any[] = [];
        let idx = 1;
        for (const prod of batch) {
          const catId = prod.categoria_slug ? (catIdBySlug.get(prod.categoria_slug) ?? null) : null;
          placeholders.push(
            `($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++})`
          );
          batchParams.push(
            artigianoId,
            targetAziendaId,
            prod.titolo,
            prod.categoria,
            prod.sottocategoria,
            catId,
            prod.categoria_slug,
            prod.categoria_path,
            prod.condizione,
            prod.stato_prodotto,
            prod.descrizione,
            prod.prezzo,
            Boolean(prod.iva_inclusa),
            prod.disponibilita,
            prod.immagine_url
          );
        }
        await edgeQuery(
          `INSERT INTO prodotti_marketplace (
             artigiano_id, azienda_id, titolo, categoria, sottocategoria,
             categoria_id, categoria_slug, categoria_path, condizione, stato_prodotto,
             descrizione, prezzo, iva_inclusa, disponibilita, immagine_url
           ) VALUES ${placeholders.join(", ")}`,
          batchParams
        );
        imported += batch.length;
      }

      return jsonRes({
        ok: true,
        imported,
        skipped,
        artigiano_id: artigianoId,
        azienda_id: targetAz?.id || null,
        ditta_nome: dittaNome,
      });
    }

    if (method === "POST" && (path === "/annunci" || path === "/annunci/privato")) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const b = await readJsonBody(req);
      let titolo = String(b.titolo || "").trim();
      let descrizione = String(b.descrizione || "").trim();
      if (titolo.length < 2) return jsonRes({ detail: "Inserisci un titolo valido per il prodotto." }, 400);
      const writeTr = await translateListingToItalianSilently(titolo, descrizione);
      titolo = writeTr.titolo;
      descrizione = writeTr.descrizione;

      if (path === "/annunci/privato") {
        if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
        const prezzo = Number(b.prezzo);
        if (!Number.isFinite(prezzo) || prezzo < 0) return jsonRes({ detail: "Inserisci un prezzo valido." }, 400);
        const resolvedCatFields = buildResolvedAnnuncioCategoryFieldsEdge(b.categoria, b.sottocategoria, b.categoria_slug);
        if (!isValidAnnuncioCategory(resolvedCatFields.categoria || b.categoria)) return jsonRes({ detail: "Categoria non valida" }, 400);
        try {
          const schemaMeta = await getEdgeSchemaMeta();
          const dbId = adaptIdForColumn(schemaMeta, "mercatino", "id", null, { allowNull: false, generateIfEmpty: true }) || newUuidOrHex();
          const dbOwnerId = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", user.id, { allowNull: false }) ?? user.id;
          const createdAt = nowIsoCore();
          const zona = String(b.zona || "").trim();
          const tel = String(b.telefono || "").trim();
          const whatsapp = String(b.telefono_whatsapp || b.whatsapp || tel).trim();
          const emailContatto = String(b.email_contatto || user.email || "").trim().toLowerCase();
          const condizione = normalizeProductCondizione(b.condizione ?? b.stato, "usato");
          const quantita = normalizeQuantitaCore(b.quantita, 1);
          const consegna = normalizeConsegnaCore(b.consegna);
          const stato = condizione === "nuovo" ? "Nuovo" : String(b.stato || "Buono").trim() || "Buono";
          const categoriaId = await resolveProductCategoryIdEdge(resolvedCatFields.categoria_slug);
          const dupPriv = await findDuplicateMercatinoEdge({
            titolo,
            ownerId: user.id,
            venditorePrivato: true,
          });
          if (dupPriv) {
            return jsonRes(
              { detail: `Articolo duplicato: esiste già "${dupPriv.titolo}" tra i tuoi annunci.` },
              409
            );
          }
          const incomingFoto = await externalizeFotoArrayEdge(b.foto, `noleggio/priv-${user.id}`, user.id);
          const firstFotoPath = incomingFoto[0]?.path ? String(incomingFoto[0].path).trim() : "";
          const immagineUrl =
            (await externalizeImageDataUrlEdge(
              String(b.immagine_url || "").trim() || null,
              `noleggio/priv-${user.id}`,
              user.id,
              "prodotto.webp"
            )) ||
            firstFotoPath ||
            null;
          const ivaInclusa = normalizeIvaInclusaCore(b.iva_inclusa, false);
          const shopRes = await edgeQuery(
            `SELECT * FROM negozi WHERE owner_id::text = $1 LIMIT 1`,
            [user.id]
          ).catch(() => ({ rows: [] as any[] }));
          const shopRow = shopRes.rows[0] || null;
          const inserted = await edgeQuery(
            `INSERT INTO mercatino (
               id, tipo, titolo, descrizione, categoria, sottocategoria,
               categoria_id, categoria_slug, categoria_path, comune, zona,
               prezzo, iva_inclusa, unita, unita_misura, modalita_prezzo, chiedi_info, stato, condizione, quantita, consegna, disponibile, attivo, venduto,
               azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
               venditore_privato, owner_id, immagine_url, foto, created_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6,
               $7, $8, $9, $10, $11,
               $12, $13, 'fisso', 'fisso', 'fisso', FALSE, $14, $15, $16, $17, TRUE, TRUE, FALSE,
               NULL, $18, FALSE, $19, $20, $21, $22,
               TRUE, $23, $24, $25::jsonb, $26::timestamptz
             ) RETURNING *`,
            [
              dbId,
              condizione === "nuovo" ? "nuovo" : "usato",
              titolo,
              descrizione,
              resolvedCatFields.categoria || resolveAnnuncioCategoryCore(String(b.categoria).trim()),
              resolvedCatFields.sottocategoria,
              categoriaId,
              resolvedCatFields.categoria_slug,
              resolvedCatFields.categoria_path,
              zona,
              zona,
              prezzo,
              ivaInclusa,
              stato,
              condizione,
              quantita,
              consegna,
              String(shopRow?.nome || user.name || "Venditore privato").trim(),
              tel || String(shopRow?.telefono || "").trim(),
              tel || String(shopRow?.telefono || "").trim(),
              whatsapp || String(shopRow?.telefono || "").trim(),
              emailContatto || String(shopRow?.email_contatto || "").trim().toLowerCase(),
              dbOwnerId,
              immagineUrl,
              JSON.stringify(incomingFoto),
              createdAt,
            ]
          );
          return jsonRes(
            mapMercatinoRow(
              {
                ...inserted.rows[0],
                negozio_slug: shopRow?.slug || null,
                negozio_nome: shopRow?.nome || null,
                negozio_logo_url: shopRow?.logo_url || null,
                negozio_tipo_venditore: shopRow?.tipo_venditore || "privato",
                negozio_citta: shopRow?.citta || null,
                negozio_provincia: shopRow?.provincia || null,
              },
              true
            ),
            201
          );
        } catch (err: any) {
          return jsonRes({ detail: sanitizePgError(err, "Impossibile pubblicare l'annuncio su Neon.") }, 500);
        }
      }

      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      const schemaMeta = await getEdgeSchemaMeta();
      const azRaw = await ensureRealAziendaRowForUserEdge(user, schemaMeta);
      const az = azRaw ? mapAziendaRow(azRaw, false) : null;
      if (!az) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
      if (az.suspended) return jsonRes({ detail: "Profilo azienda sospeso o non attivo" }, 403);
      const tipo = String(b.tipo || "").trim().toLowerCase();
      if (!(TIPI_ANNUNCI_CORE as readonly string[]).includes(tipo)) return jsonRes({ detail: "Tipo annuncio non valido" }, 400);
      const isNoleggio = tipo === "noleggio";
      if (!isNoleggio) {
        const numPrezzo = Number(b.prezzo);
        if (!Number.isFinite(numPrezzo) || numPrezzo < 0) return jsonRes({ detail: "Inserisci un prezzo valido." }, 400);
      } else if (b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "") {
        const rawNum = Number(b.prezzo);
        if (Number.isFinite(rawNum) && rawNum < 0) return jsonRes({ detail: "Inserisci un prezzo valido." }, 400);
      }
      const pricing = normalizeNoleggioPricingCore({
        tipo,
        prezzo: b.prezzo,
        unita: b.unita,
        unita_misura: b.unita_misura,
        modalita_prezzo: b.modalita_prezzo,
        chiedi_info: b.chiedi_info,
        iva_inclusa: b.iva_inclusa,
      });
      const resolvedCatFields = buildResolvedAnnuncioCategoryFieldsEdge(b.categoria, b.sottocategoria, b.categoria_slug);
      if (!isValidAnnuncioCategory(resolvedCatFields.categoria || b.categoria)) return jsonRes({ detail: "Categoria non valida" }, 400);

      try {
        const dupAz = await findDuplicateMercatinoEdge({
          titolo,
          aziendaId: String(az.id),
          ownerId: user.id,
          venditorePrivato: false,
        });
        if (dupAz) {
          return jsonRes(
            { detail: `Articolo duplicato: esiste già "${dupAz.titolo}" nel catalogo di questa azienda.` },
            409
          );
        }
        const condizione = isNoleggio
          ? null
          : tipo === "nuovo"
            ? "nuovo"
            : normalizeProductCondizione(b.condizione ?? b.stato, "usato");
        const unita = pricing.unita;
        const stato = isNoleggio ? null : condizione === "nuovo" ? "Nuovo" : String(b.stato || "Buono").trim() || "Buono";
        const zona = String(b.zona || "").trim();
        const dbId = adaptIdForColumn(schemaMeta, "mercatino", "id", null, { allowNull: false, generateIfEmpty: true }) || newUuidOrHex();
        const dbOwnerId = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", user.id, { allowNull: false }) ?? user.id;
        const dbAzId = adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", az.id, { allowNull: true }) ?? az.id;
        const createdAt = nowIsoCore();
        const attivo = b.attivo !== false;
        const categoriaId = await resolveProductCategoryIdEdge(resolvedCatFields.categoria_slug);
        const azFolder = String(az.id || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general";
        const incomingFoto = await externalizeFotoArrayEdge(b.foto, `noleggio/${azFolder}`, user.id);
        const firstFotoPath = incomingFoto[0]?.path ? String(incomingFoto[0].path).trim() : "";
        const immagineUrl =
          (await externalizeImageDataUrlEdge(
            String(b.immagine_url || "").trim() || null,
            `noleggio/${azFolder}`,
            user.id,
            "prodotto.webp"
          )) ||
          firstFotoPath ||
          null;
        const telefonoWhatsapp = String(
          b.telefono_whatsapp ?? b.whatsapp ?? b.contatto_telefono ?? b.telefono ?? az.whatsapp ?? az.telefono ?? ""
        ).trim();
        const emailContatto = String(b.email_contatto ?? b.azienda_email ?? b.email ?? az.email ?? user.email ?? "")
          .trim()
          .toLowerCase();
        const contattoTelefono = String(b.contatto_telefono ?? b.telefono ?? telefonoWhatsapp ?? az.telefono ?? "").trim();

        const inserted = await edgeQuery(
          `INSERT INTO mercatino (
             id, tipo, titolo, descrizione, categoria, sottocategoria,
             categoria_id, categoria_slug, categoria_path, comune, zona,
             prezzo, iva_inclusa, unita, unita_misura, modalita_prezzo, chiedi_info, stato, condizione, disponibile, attivo, venduto,
             azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
             venditore_privato, owner_id, immagine_url, foto, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, FALSE,
             $22, $23, $24, $25, $26, $27, $28,
             FALSE, $29, $30, $31::jsonb, $32::timestamptz
           ) RETURNING *`,
          [
            dbId,
            tipo,
            titolo,
            descrizione,
            resolvedCatFields.categoria || resolveAnnuncioCategoryCore(String(b.categoria).trim()),
            resolvedCatFields.sottocategoria,
            categoriaId,
            resolvedCatFields.categoria_slug,
            resolvedCatFields.categoria_path,
            zona,
            zona,
            pricing.prezzo,
            pricing.iva_inclusa,
            unita,
            unita,
            pricing.modalita_prezzo,
            pricing.chiedi_info,
            stato,
            condizione,
            attivo,
            attivo,
            dbAzId,
            az.nome,
            az.verified,
            contattoTelefono || az.telefono || "",
            contattoTelefono || az.telefono || "",
            telefonoWhatsapp,
            emailContatto,
            dbOwnerId,
            immagineUrl,
            JSON.stringify(incomingFoto),
            createdAt,
          ]
        );
        return jsonRes(mapMercatinoRow(inserted.rows[0], true), 201);
      } catch (err: any) {
        return jsonRes({ detail: sanitizePgError(err, "Impossibile salvare l'annuncio su Neon.") }, 500);
      }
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
        if (annuncioId.startsWith("pm-")) {
          const pmNumId = Number(annuncioId.slice(3));
          if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
            return jsonRes({ detail: "Annuncio non trovato" }, 404);
          }
          const { rows: pmRows } = await edgeQuery(
            `SELECT
               pm.id, pm.titolo, pm.descrizione, pm.categoria, pm.sottocategoria,
               pm.categoria_id, pm.categoria_slug, pm.categoria_path,
               pm.condizione, pm.stato_prodotto, pm.prezzo, COALESCE(pm.iva_inclusa, FALSE) AS iva_inclusa,
               pm.disponibilita, pm.immagine_url, pm.creato_il,
               a.nome_ditta, COALESCE(a.email, az.email, '') AS azienda_email, a.citta,
               COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
               COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '') AS azienda_nome,
               az.telefono AS azienda_telefono,
               az.whatsapp AS azienda_whatsapp,
               az.zone AS azienda_zone,
               COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
               COALESCE(az.rating, 0) AS rating,
               COALESCE(az.recensioni_count, 0) AS recensioni
             FROM prodotti_marketplace pm
             LEFT JOIN artigiani a ON a.id = pm.artigiano_id
             LEFT JOIN LATERAL (
               SELECT id, nome, email, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count, suspended
               FROM aziende
               WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                  OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
               ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
               LIMIT 1
             ) az ON TRUE
             WHERE pm.id = $1 AND COALESCE(az.suspended, FALSE) = FALSE
             LIMIT 1`,
            [pmNumId]
          );
          if (!pmRows[0]) return jsonRes({ detail: "Annuncio non trovato" }, 404);
          const mappedPm = mapProdottoMarketplaceRow({
            ...pmRows[0],
            citta: pmRows[0].citta || (Array.isArray(pmRows[0].azienda_zone) ? pmRows[0].azienda_zone[0] : ""),
          });
          const reqLangPm = resolveRequestTranslationLang({
            queryLang: url.searchParams.get("lang") ?? url.searchParams.get("locale"),
            headerLang: req.headers.get("x-lang"),
            cookieHeader: req.headers.get("cookie"),
          });
          const outPm = mappedPm ? (await localizeListingItemsForRead([mappedPm as any], reqLangPm, edgeQuery))[0] : mappedPm;
          return jsonRes(outPm);
        }

        const schemaMeta = await getEdgeSchemaMeta().catch(() => null);
        const includeShops = hasOptionalShopColumns(schemaMeta);
        const runMercDetailQuery = (withShops: boolean) => {
          const shopSelect = withShops
            ? `neg.slug::text AS negozio_slug,
               neg.nome::text AS negozio_nome,
               neg.logo_url::text AS negozio_logo_url,
               neg.tipo_venditore::text AS negozio_tipo_venditore,
               neg.citta::text AS negozio_citta,
               neg.provincia::text AS negozio_provincia`
            : `NULL::text AS negozio_slug,
               NULL::text AS negozio_nome,
               NULL::text AS negozio_logo_url,
               CASE WHEN COALESCE(m.venditore_privato, FALSE) THEN 'privato' ELSE 'artigiano' END::text AS negozio_tipo_venditore,
               NULL::text AS negozio_citta,
               NULL::text AS negozio_provincia`;
          const shopJoin = withShops
            ? `LEFT JOIN negozi neg ON m.venditore_privato = TRUE AND neg.owner_id::text = m.owner_id::text AND COALESCE(neg.attivo, TRUE) = TRUE`
            : "";
          return edgeQuery(
            `SELECT m.*,
                    COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
                    COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
                    COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email,
                    ${shopSelect}
             FROM mercatino m
             LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
             ${shopJoin}
             WHERE m.id::text = $1
             LIMIT 1`,
            [annuncioId]
          );
        };
        let rows: any[] = [];
        try {
          const detailRes = await runMercDetailQuery(includeShops);
          rows = detailRes.rows;
        } catch (detailErr: any) {
          const code = String(detailErr?.code || detailErr?.pgCode || detailErr?.sourceError?.code || "").toUpperCase();
          const msg = String(detailErr?.message || "").toLowerCase();
          const isMissingSchema =
            code === "42P01" ||
            code === "42703" ||
            ((msg.includes("column") || msg.includes("relation")) && msg.includes("does not exist"));
          if (includeShops && isMissingSchema) {
            const fallbackRes = await runMercDetailQuery(false);
            rows = fallbackRes.rows;
          } else {
            throw detailErr;
          }
        }
        if (!rows[0]) return jsonRes({ detail: "Annuncio non trovato" }, 404);
        const mappedMerc = mapMercatinoRow(rows[0], true);
        const reqLangMerc = resolveRequestTranslationLang({
          queryLang: url.searchParams.get("lang") ?? url.searchParams.get("locale"),
          headerLang: req.headers.get("x-lang"),
          cookieHeader: req.headers.get("cookie"),
        });
        const outMerc = mappedMerc ? (await localizeListingItemsForRead([mappedMerc as any], reqLangMerc, edgeQuery))[0] : mappedMerc;
        return jsonRes(outMerc);
      }

      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!["azienda", "privato", "admin"].includes(user.role)) return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);

      if (annuncioId.startsWith("pm-")) {
        const pmNumId = Number(annuncioId.slice(3));
        if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
          return jsonRes({ detail: "Prodotto non trovato" }, 404);
        }
        const { rows: pmRows } = await edgeQuery(
          `SELECT pm.*, a.nome_ditta, COALESCE(a.email, az.email, '') AS artigiano_email, a.citta,
                  az.id AS az_id, az.nome AS az_nome, az.telefono AS az_telefono, az.whatsapp AS az_whatsapp, az.zone AS az_zone, az.owner_id AS az_owner_id,
                  COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS az_verified,
                  COALESCE(az.rating, 0) AS rating, COALESCE(az.recensioni_count, 0) AS recensioni
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT id, nome, email, telefono, whatsapp, zone, owner_id, verified, verificata, is_verified, rating, recensioni_count
             FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
             LIMIT 1
           ) az ON TRUE
           WHERE pm.id = $1
           LIMIT 1`,
          [pmNumId]
        );
        const curPm = pmRows[0];
        if (!curPm) return jsonRes({ detail: "Prodotto non trovato" }, 404);
        const userEmail = String(user.email || "").trim().toLowerCase();
        const isOwner =
          user.role === "admin" ||
          String(curPm.az_owner_id || "") === user.id ||
          (userEmail && String(curPm.artigiano_email || "").trim().toLowerCase() === userEmail);
        if (!isOwner) return jsonRes({ detail: "Permesso negato" }, 403);

        if (method === "PUT") {
          const b = await readJsonBody(req);
          const nextCond =
            b.condizione !== undefined || b.stato !== undefined || b.tipo !== undefined
              ? normalizeProductCondizione(b.condizione ?? b.stato ?? b.tipo, "nuovo")
              : normalizeProductCondizione(curPm.condizione ?? curPm.stato_prodotto, "nuovo");
          const nextDisp =
            b.attivo !== undefined
              ? Boolean(b.attivo)
              : b.disponibilita !== undefined
                ? Boolean(b.disponibilita)
                : Boolean(curPm.disponibilita !== false);

          const catInput = b.categoria !== undefined ? b.categoria : curPm.categoria;
          const subInput = b.sottocategoria !== undefined ? b.sottocategoria : curPm.sottocategoria;
          const slugInput =
            b.categoria_slug !== undefined
              ? b.categoria_slug
              : b.categoria === undefined && b.sottocategoria === undefined
                ? curPm.categoria_slug
                : "";
          const catFields = buildResolvedAnnuncioCategoryFieldsEdge(catInput, subInput, slugInput);
          const nextCatId = catFields.categoria_slug ? await resolveProductCategoryIdEdge(catFields.categoria_slug) : null;

          const nextIvaInclusa = normalizeIvaInclusaCore(
            b.iva_inclusa,
            Boolean(curPm.iva_inclusa)
          );
          let nextTitlePm = b.titolo !== undefined ? String(b.titolo).trim() : String(curPm.titolo || "").trim();
          let nextDescPm = b.descrizione !== undefined ? String(b.descrizione).trim() : String(curPm.descrizione || "").trim();
          const pmTextChanged = b.titolo !== undefined || b.descrizione !== undefined;
          if (pmTextChanged) {
            const pmTr = await translateListingToItalianSilently(nextTitlePm, nextDescPm);
            nextTitlePm = pmTr.titolo;
            nextDescPm = pmTr.descrizione;
          }
          if (b.titolo !== undefined && normalizeDuplicateTitleKeyCore(nextTitlePm) !== normalizeDuplicateTitleKeyCore(String(curPm.titolo || ""))) {
            const dupPm = await findDuplicateMercatinoEdge({
              titolo: nextTitlePm,
              aziendaId: curPm.azienda_id ? String(curPm.azienda_id) : (curPm.az_id ? String(curPm.az_id) : null),
              excludeId: annuncioId,
            });
            if (dupPm) {
              return jsonRes(
                { detail: `Articolo duplicato: esiste già "${dupPm.titolo}" nel catalogo di questa azienda.` },
                409
              );
            }
          }

          const upd = await edgeQuery(
            `UPDATE prodotti_marketplace SET
               titolo = $1, descrizione = $2, categoria = $3, sottocategoria = $4,
               categoria_id = $5, categoria_slug = $6, categoria_path = $7,
               condizione = $8, stato_prodotto = $9, prezzo = $10, iva_inclusa = $11, disponibilita = $12
             WHERE id = $13 RETURNING *`,
            [
              nextTitlePm,
              nextDescPm,
              catFields.categoria || curPm.categoria,
              catFields.sottocategoria,
              nextCatId,
              catFields.categoria_slug,
              catFields.categoria_path,
              nextCond,
              nextCond,
              b.prezzo !== undefined ? Number(b.prezzo) : Number(curPm.prezzo),
              nextIvaInclusa,
              nextDisp,
              pmNumId,
            ]
          );
          if (pmTextChanged) {
            await invalidateListingTranslationsCache(edgeQuery, `pm-${pmNumId}`);
          }
          return jsonRes(
            mapProdottoMarketplaceRow({
              ...upd.rows[0],
              nome_ditta: curPm.nome_ditta,
              azienda_email: curPm.artigiano_email,
              citta: curPm.citta || (Array.isArray(curPm.az_zone) ? curPm.az_zone[0] : ""),
              azienda_id: curPm.az_id,
              azienda_nome: curPm.az_nome,
              azienda_telefono: curPm.az_telefono,
              azienda_whatsapp: curPm.az_whatsapp,
              azienda_verified: curPm.az_verified,
              rating: curPm.rating,
              recensioni: curPm.recensioni,
            })
          );
        }

        if (method === "DELETE") {
          await edgeQuery(`DELETE FROM prodotti_marketplace WHERE id = $1`, [pmNumId]);
          return jsonRes({ ok: true });
        }
      }

      const schemaMeta = await getEdgeSchemaMeta();
      const scope = await resolveOwnedMercatinoScopeEdge(user, schemaMeta);
      const { rows } = await edgeQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [annuncioId]);
      const cur = rows[0];
      if (!cur) return jsonRes({ detail: "Annuncio non trovato" }, 404);
      if (!isMercatinoRowOwnedEdge(cur, user, scope)) return jsonRes({ detail: "Permesso negato" }, 403);

      if (method === "PUT") {
        const b = await readJsonBody(req);
        const nextAttivo = b.attivo !== undefined ? Boolean(b.attivo) : Boolean(cur.attivo);
        const nextZona = b.zona !== undefined ? String(b.zona).trim() : cur.zona;
        const nextTel = b.telefono !== undefined ? String(b.telefono).trim() : cur.contatto_telefono;
        const nextWhatsapp =
          b.telefono_whatsapp !== undefined
            ? String(b.telefono_whatsapp || "").trim()
            : b.whatsapp !== undefined
              ? String(b.whatsapp || "").trim()
              : String(cur.telefono_whatsapp || nextTel || "").trim();
        const nextEmailContatto =
          b.email_contatto !== undefined
            ? String(b.email_contatto || "").trim().toLowerCase()
            : String(cur.email_contatto || "").trim().toLowerCase();
        const isMarketItem = String(cur.tipo || "noleggio").toLowerCase() !== "noleggio";
        let nextTitoloAnn = b.titolo !== undefined ? String(b.titolo).trim() : String(cur.titolo || "").trim();
        let nextDescAnn = b.descrizione !== undefined ? String(b.descrizione).trim() : String(cur.descrizione || "").trim();
        const mercTextChanged = b.titolo !== undefined || b.descrizione !== undefined;
        if (mercTextChanged) {
          const mercTr = await translateListingToItalianSilently(nextTitoloAnn, nextDescAnn);
          nextTitoloAnn = mercTr.titolo;
          nextDescAnn = mercTr.descrizione;
        }
        if (b.titolo !== undefined && normalizeDuplicateTitleKeyCore(nextTitoloAnn) !== normalizeDuplicateTitleKeyCore(String(cur.titolo || ""))) {
          const dupAnn = await findDuplicateMercatinoEdge({
            titolo: nextTitoloAnn,
            aziendaId: cur.azienda_id ? String(cur.azienda_id) : null,
            ownerId: cur.owner_id ? String(cur.owner_id) : null,
            venditorePrivato: Boolean(cur.venditore_privato),
            excludeId: annuncioId,
          });
          if (dupAnn) {
            return jsonRes(
              { detail: `Articolo duplicato: esiste già "${dupAnn.titolo}" nel catalogo.` },
              409
            );
          }
        }
        const pricing = isMarketItem
          ? normalizeNoleggioPricingCore({
              tipo: String(cur.tipo || "usato"),
              prezzo: b.prezzo !== undefined ? b.prezzo : cur.prezzo,
              modalita_prezzo: b.modalita_prezzo !== undefined ? b.modalita_prezzo : cur.modalita_prezzo,
              chiedi_info: b.chiedi_info !== undefined ? b.chiedi_info : cur.chiedi_info,
              iva_inclusa: b.iva_inclusa !== undefined ? b.iva_inclusa : cur.iva_inclusa,
            })
          : normalizeNoleggioPricingCore({
              tipo: "noleggio",
              prezzo: b.prezzo !== undefined ? b.prezzo : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info" ? null : cur.prezzo,
              unita: b.unita !== undefined ? b.unita : cur.unita,
              unita_misura: b.unita_misura !== undefined ? b.unita_misura : cur.unita_misura,
              modalita_prezzo: b.modalita_prezzo !== undefined ? b.modalita_prezzo : cur.modalita_prezzo,
              chiedi_info: b.chiedi_info !== undefined ? b.chiedi_info : cur.chiedi_info,
              iva_inclusa: b.iva_inclusa !== undefined ? b.iva_inclusa : cur.iva_inclusa,
            });
        if (isMarketItem && !pricing.chiedi_info && (pricing.prezzo === null || !Number.isFinite(pricing.prezzo) || Number(pricing.prezzo) < 0)) {
          return jsonRes({ detail: "Prezzo non valido." }, 400);
        }
        const nextUnita = pricing.unita;
        const nextCond = isMarketItem
          ? b.condizione !== undefined || b.stato !== undefined
            ? normalizeProductCondizione(b.condizione ?? b.stato, cur.condizione === "nuovo" || cur.tipo === "nuovo" ? "nuovo" : "usato")
            : cur.condizione || (cur.tipo === "nuovo" || cur.stato === "Nuovo" ? "nuovo" : "usato")
          : null;
        const nextStato = isMarketItem
          ? nextCond === "nuovo"
            ? "Nuovo"
            : b.stato !== undefined
              ? b.stato
              : cur.stato
          : cur.stato;

        const catInput = b.categoria !== undefined ? b.categoria : cur.categoria;
        const subInput = b.sottocategoria !== undefined ? b.sottocategoria : cur.sottocategoria;
        const slugInput =
          b.categoria_slug !== undefined
            ? b.categoria_slug
            : b.categoria === undefined && b.sottocategoria === undefined
              ? cur.categoria_slug
              : "";
        const catFields = buildResolvedAnnuncioCategoryFieldsEdge(catInput, subInput, slugInput);
        const nextCatId = catFields.categoria_slug ? await resolveProductCategoryIdEdge(catFields.categoria_slug) : null;

        const nextQuantita =
          b.quantita !== undefined ? normalizeQuantitaCore(b.quantita, 1) : normalizeQuantitaCore(cur.quantita, 1);
        const nextConsegna =
          b.consegna !== undefined ? normalizeConsegnaCore(b.consegna) : normalizeConsegnaCore(cur.consegna);

        const updated = await edgeQuery(
          `UPDATE mercatino SET
             titolo = $1, descrizione = $2, categoria = $3, sottocategoria = $4,
             categoria_id = $5, categoria_slug = $6, categoria_path = $7,
             zona = $8, comune = $9, prezzo = $10, iva_inclusa = $11, unita = $12, unita_misura = $13,
             modalita_prezzo = $14, chiedi_info = $15,
             stato = $16, condizione = $17, quantita = $18, consegna = $19,
             azienda_telefono = $20, contatto_telefono = $21,
             telefono_whatsapp = $22, email_contatto = $23,
             attivo = $24, disponibile = $25, venduto = $26
           WHERE id::text = $27 RETURNING *`,
          [
            nextTitoloAnn,
            nextDescAnn,
            catFields.categoria || cur.categoria,
            catFields.sottocategoria,
            nextCatId,
            catFields.categoria_slug,
            catFields.categoria_path,
            nextZona,
            nextZona,
            pricing.prezzo,
            pricing.iva_inclusa,
            nextUnita,
            nextUnita,
            pricing.modalita_prezzo,
            pricing.chiedi_info,
            nextStato,
            nextCond,
            nextQuantita,
            nextConsegna,
            nextTel,
            nextTel,
            nextWhatsapp,
            nextEmailContatto,
            nextAttivo,
            nextAttivo,
            b.venduto !== undefined ? Boolean(b.venduto) : Boolean(cur.venduto),
            cur.id,
          ]
        );
        if (mercTextChanged) {
          await invalidateListingTranslationsCache(edgeQuery, String(cur.id));
        }
        return jsonRes(mapMercatinoRow(updated.rows[0], false));
      }

      if (method === "DELETE") {
        await edgeQuery(`DELETE FROM mercatino WHERE id::text = $1`, [annuncioId]);
        return jsonRes({ ok: true });
      }
    }

    const annFotoMatch = path.match(/^\/annunci\/([^/]+)\/(foto|foto-url)$/);
    if (annFotoMatch && method === "POST") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!["azienda", "privato", "admin"].includes(user.role)) return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const annuncioId = decodeURIComponent(annFotoMatch[1]);
      const action = annFotoMatch[2];
      if (action === "foto" && annuncioId.startsWith("pm-")) {
        const pmNumId = Number(annuncioId.slice(3));
        if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
          return jsonRes({ detail: "Prodotto non trovato" }, 404);
        }
        const { rows: pmRows } = await edgeQuery(
          `SELECT pm.*, a.nome_ditta, a.email AS artigiano_email, a.citta,
                  az.id AS az_id, az.nome AS az_nome, az.telefono AS az_telefono, az.zone AS az_zone, az.owner_id AS az_owner_id,
                  COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS az_verified,
                  COALESCE(az.rating, 0) AS rating, COALESCE(az.recensioni_count, 0) AS recensioni
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT id, nome, telefono, zone, owner_id, verified, verificata, is_verified, rating, recensioni_count
             FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
             LIMIT 1
           ) az ON TRUE
           WHERE pm.id = $1
           LIMIT 1`,
          [pmNumId]
        );
        const curPm = pmRows[0];
        if (!curPm) return jsonRes({ detail: "Prodotto non trovato" }, 404);
        const userEmail = String(user.email || "").trim().toLowerCase();
        const isOwner =
          user.role === "admin" ||
          String(curPm.az_owner_id || "") === user.id ||
          (userEmail && String(curPm.artigiano_email || "").trim().toLowerCase() === userEmail);
        if (!isOwner) return jsonRes({ detail: "Permesso negato" }, 403);
        const formData = await req.formData();
        const files = await extractUploadedFilesEdge(formData, ["files", "file"]);
        if (files.length === 0) return jsonRes({ detail: "Seleziona almeno una foto da caricare" }, 400);
        const f = files[0];
        const mime = resolveImageMimeEdge(f.mime, f.name);
        if (!mime) return jsonRes({ detail: "Formato non supportato: usa JPG, PNG o WEBP" }, 400);
        if (f.size > 5 * 1024 * 1024) return jsonRes({ detail: "Immagine troppo grande (max 5 MB)" }, 400);
        const entry = await storeFileBlobEdge(user.id, `annunci/${annuncioId}`, f.bytes, mime, f.name, true);
        const imageUrl = `/api/files/${entry.path}`;
        const upd = await edgeQuery(
          `UPDATE prodotti_marketplace SET immagine_url = $1 WHERE id = $2 RETURNING *`,
          [imageUrl, pmNumId]
        );
        return jsonRes(
          mapProdottoMarketplaceRow({
            ...upd.rows[0],
            nome_ditta: curPm.nome_ditta,
            azienda_email: curPm.artigiano_email,
            citta: curPm.citta || (Array.isArray(curPm.az_zone) ? curPm.az_zone[0] : ""),
            azienda_id: curPm.az_id,
            azienda_nome: curPm.az_nome,
            azienda_telefono: curPm.az_telefono,
            azienda_verified: curPm.az_verified,
            rating: curPm.rating,
            recensioni: curPm.recensioni,
          })
        );
      }
      const schemaMeta = await getEdgeSchemaMeta();
      const scope = await resolveOwnedMercatinoScopeEdge(user, schemaMeta);
      const { rows } = await edgeQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [annuncioId]);
      const cur = rows[0];
      if (!cur) return jsonRes({ detail: "Annuncio non trovato" }, 404);
      if (!isMercatinoRowOwnedEdge(cur, user, scope)) return jsonRes({ detail: "Permesso negato" }, 403);
      const nextFoto = [...(normalizeJsonb(cur.foto, [], "foto") as any[])];

      if (action === "foto") {
        const formData = await req.formData();
        const files = await extractUploadedFilesEdge(formData, ["files", "file"]);
        if (files.length === 0) return jsonRes({ detail: "Seleziona almeno una foto da caricare" }, 400);
        if (nextFoto.length + files.length > 10) return jsonRes({ detail: "Massimo 10 foto per annuncio" }, 400);
        const mimes: string[] = [];
        for (const f of files) {
          const mime = resolveImageMimeEdge(f.mime, f.name);
          if (!mime) return jsonRes({ detail: "Formato non supportato: usa JPG, PNG o WEBP" }, 400);
          if (f.size > 5 * 1024 * 1024) return jsonRes({ detail: "Immagine troppo grande (max 5 MB)" }, 400);
          mimes.push(mime);
        }
        const storedFiles = await storeFileBlobsBatchEdge(
          user.id,
          files.map((f, i) => ({
            prefix: `annunci/${annuncioId}`,
            bytes: f.bytes,
            mimeType: mimes[i],
            filename: f.name,
            isPublic: true,
          }))
        );
        nextFoto.push(...storedFiles);
        const nextImmagineUrl = String(cur.immagine_url || "").trim() || (nextFoto[0]?.path ? String(nextFoto[0].path) : null);
        const upd = await edgeQuery(
          `UPDATE mercatino SET foto = $1::jsonb, immagine_url = $2 WHERE id::text = $3 RETURNING *`,
          [JSON.stringify(nextFoto), nextImmagineUrl, annuncioId]
        );
        return jsonRes(mapMercatinoRow(upd.rows[0], false));
      }

      const b = await readJsonBody(req);
      const rawUrls = Array.isArray(b.urls) ? b.urls : [];
      const seen = new Set<string>();
      const urls: string[] = [];
      for (const raw of rawUrls) {
        const u = String(raw || "").trim();
        if (/^https?:\/\//i.test(u) && !seen.has(u)) {
          seen.add(u);
          urls.push(u);
        }
      }
      const room = 10 - nextFoto.length;
      const pendingBlobs: Array<{ prefix: string; bytes: Uint8Array; mimeType: string; filename: string; isPublic: boolean }> = [];
      const errori: Array<{ url: string; motivo: string }> = [];
      for (const u of urls) {
        if (pendingBlobs.length >= room) {
          errori.push({ url: u, motivo: "limite 10 foto raggiunto" });
          continue;
        }
        try {
          const resp = await fetch(u);
          if (!resp.ok) {
            errori.push({ url: u, motivo: "download non riuscito" });
            continue;
          }
          const ct = (resp.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
          const mime = resolveImageMimeEdge(ct, u) || "image/jpeg";
          const buf = new Uint8Array(await resp.arrayBuffer());
          if (buf.byteLength > 5 * 1024 * 1024) {
            errori.push({ url: u, motivo: "immagine troppo grande (max 5 MB)" });
            continue;
          }
          pendingBlobs.push({
            prefix: `annunci/${annuncioId}`,
            bytes: buf,
            mimeType: mime,
            filename: "foto.jpg",
            isPublic: true,
          });
        } catch {
          errori.push({ url: u, motivo: "download non riuscito" });
        }
      }
      const uploaded = await storeFileBlobsBatchEdge(user.id, pendingBlobs);
      nextFoto.push(...uploaded);
      const nextImmagineUrl = String(cur.immagine_url || "").trim() || (nextFoto[0]?.path ? String(nextFoto[0].path) : null);
      const upd = await edgeQuery(
        `UPDATE mercatino SET foto = $1::jsonb, immagine_url = $2 WHERE id::text = $3 RETURNING *`,
        [JSON.stringify(nextFoto), nextImmagineUrl, annuncioId]
      );
      return jsonRes({ ...mapMercatinoRow(upd.rows[0], false), aggiunte: uploaded.length, errori });
    }

    const annFotoDelMatch = path.match(/^\/annunci\/([^/]+)\/foto\/([^/]+)$/);
    if (annFotoDelMatch && method === "DELETE") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!["azienda", "privato", "admin"].includes(user.role)) return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const annuncioId = decodeURIComponent(annFotoDelMatch[1]);
      const fotoId = decodeURIComponent(annFotoDelMatch[2]);
      if (annuncioId.startsWith("pm-")) {
        const pmNumId = Number(annuncioId.slice(3));
        if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
          return jsonRes({ detail: "Prodotto non trovato" }, 404);
        }
        const { rows: pmRows } = await edgeQuery(
          `SELECT pm.*, a.nome_ditta, a.email AS artigiano_email, a.citta,
                  az.id AS az_id, az.nome AS az_nome, az.telefono AS az_telefono, az.zone AS az_zone, az.owner_id AS az_owner_id,
                  COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS az_verified,
                  COALESCE(az.rating, 0) AS rating, COALESCE(az.recensioni_count, 0) AS recensioni
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT id, nome, telefono, zone, owner_id, verified, verificata, is_verified, rating, recensioni_count
             FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
             LIMIT 1
           ) az ON TRUE
           WHERE pm.id = $1
           LIMIT 1`,
          [pmNumId]
        );
        const curPm = pmRows[0];
        if (!curPm) return jsonRes({ detail: "Prodotto non trovato" }, 404);
        const userEmail = String(user.email || "").trim().toLowerCase();
        const isOwner =
          user.role === "admin" ||
          String(curPm.az_owner_id || "") === user.id ||
          (userEmail && String(curPm.artigiano_email || "").trim().toLowerCase() === userEmail);
        if (!isOwner) return jsonRes({ detail: "Permesso negato" }, 403);
        const imgUrl = String(curPm.immagine_url || "").trim();
        if (imgUrl.startsWith("/api/files/")) {
          await markFileDeletedEdge(imgUrl.slice("/api/files/".length));
        }
        const upd = await edgeQuery(
          `UPDATE prodotti_marketplace SET immagine_url = NULL WHERE id = $1 RETURNING *`,
          [pmNumId]
        );
        return jsonRes(
          mapProdottoMarketplaceRow({
            ...upd.rows[0],
            nome_ditta: curPm.nome_ditta,
            azienda_email: curPm.artigiano_email,
            citta: curPm.citta || (Array.isArray(curPm.az_zone) ? curPm.az_zone[0] : ""),
            azienda_id: curPm.az_id,
            azienda_nome: curPm.az_nome,
            azienda_telefono: curPm.az_telefono,
            azienda_verified: curPm.az_verified,
            rating: curPm.rating,
            recensioni: curPm.recensioni,
          })
        );
      }
      const schemaMeta = await getEdgeSchemaMeta();
      const scope = await resolveOwnedMercatinoScopeEdge(user, schemaMeta);
      const { rows } = await edgeQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [annuncioId]);
      const cur = rows[0];
      if (!cur) return jsonRes({ detail: "Annuncio non trovato" }, 404);
      if (!isMercatinoRowOwnedEdge(cur, user, scope)) return jsonRes({ detail: "Permesso negato" }, 403);
      const curFoto = normalizeJsonb(cur.foto, [], "foto") as any[];
      const target = curFoto.find((f) => f.id === fotoId);
      if (!target) return jsonRes({ detail: "Foto non trovata" }, 404);
      await markFileDeletedEdge(target.path);
      const nextFoto = curFoto.filter((f) => f.id !== fotoId);
      const curImg = String(cur.immagine_url || "").trim();
      const nextImmagineUrl =
        !curImg || curImg === target.path || curImg === `/api/files/${target.path}`
          ? nextFoto[0]?.path
            ? String(nextFoto[0].path)
            : null
          : curImg;
      const upd = await edgeQuery(
        `UPDATE mercatino SET foto = $1::jsonb, immagine_url = $2 WHERE id::text = $3 RETURNING *`,
        [JSON.stringify(nextFoto), nextImmagineUrl, annuncioId]
      );
      return jsonRes(mapMercatinoRow(upd.rows[0], false));
    }

    // 7. Preferiti
    if (path === "/preferiti/ids" && method === "GET") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const { rows } = await edgeQuery(`SELECT azienda_id FROM preferiti WHERE user_id::text = $1`, [user.id]);
      return jsonRes(rows.map((r: any) => r.azienda_id));
    }

    if (path === "/preferiti" && method === "GET") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const schemaMeta = await getEdgeSchemaMeta().catch(() => null);
      const prefOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "preferiti", "p");
      const { rows } = await edgeQuery(
        `SELECT a.* FROM preferiti p
         JOIN aziende a ON a.id::text = p.azienda_id::text
         WHERE p.user_id::text = $1 AND COALESCE(a.suspended, FALSE) = FALSE
         ORDER BY ${prefOrderCreated} DESC`,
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
        const check = await edgeQuery(`SELECT id FROM aziende WHERE id::text = $1 AND COALESCE(suspended, FALSE) = FALSE LIMIT 1`, [azId]);
        if (!check.rows[0]) {
          return jsonRes({ detail: "Azienda non trovata" }, 404);
        }
        await edgeQuery(
          `INSERT INTO preferiti (user_id, azienda_id, created_at) VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`,
          [user.id, azId]
        );
        return jsonRes({ ok: true, saved: true });
      }
      await edgeQuery(`DELETE FROM preferiti WHERE user_id::text = $1 AND azienda_id::text = $2`, [user.id, azId]);
      return jsonRes({ ok: true, saved: false });
    }

    if (path === "/preferiti-annunci/ids" && method === "GET") {
      const user = await getAuthedUser(req, url);
      if (!user || !isNeonConfiguredCore()) return jsonRes([]);
      try {
        const { rows } = await edgeQuery(`SELECT annuncio_id FROM preferiti_annunci WHERE user_id::text = $1 LIMIT 100`, [user.id]);
        return jsonRes(rows.map((r: any) => String(r.annuncio_id)));
      } catch {
        return jsonRes([]);
      }
    }

    if (path === "/preferiti-annunci" && method === "GET") {
      const user = await getAuthedUser(req, url);
      if (!user || !isNeonConfiguredCore()) return jsonRes([]);
      try {
        const schemaMeta = await getEdgeSchemaMeta().catch(() => null);
        const prefAnnOrder = resolveOrderCreatedAtExpr(schemaMeta, "preferiti_annunci");
        const { rows } = await edgeQuery(
          `SELECT annuncio_id FROM preferiti_annunci WHERE user_id::text = $1 ORDER BY ${prefAnnOrder} DESC`,
          [user.id]
        );
        const favIds = rows.map((r: any) => String(r.annuncio_id));
        if (favIds.length === 0) return jsonRes([]);
        const pmNums = favIds
          .filter((id) => id.startsWith("pm-"))
          .map((id) => Number(id.slice(3)))
          .filter((n) => Number.isInteger(n) && n > 0);
        const mercIds = favIds.filter((id) => !id.startsWith("pm-"));
        const [mercRes, pmRes] = await Promise.all([
          mercIds.length > 0
            ? edgeQuery(`SELECT * FROM mercatino WHERE id::text = ANY($1::text[])`, [mercIds]).catch(() => ({ rows: [] as any[] }))
            : Promise.resolve({ rows: [] as any[] }),
          pmNums.length > 0
            ? edgeQuery(
                `SELECT pm.id, pm.titolo, pm.descrizione, pm.categoria, pm.sottocategoria,
                        pm.categoria_id, pm.categoria_slug, pm.categoria_path,
                        pm.condizione, pm.stato_prodotto, pm.prezzo, pm.disponibilita, pm.immagine_url, pm.creato_il,
                        a.nome_ditta, a.email AS azienda_email, a.citta,
                        COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
                        COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '') AS azienda_nome,
                        az.telefono AS azienda_telefono,
                        az.whatsapp AS azienda_whatsapp,
                        az.zone AS azienda_zone,
                        COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
                        COALESCE(az.rating, 0) AS rating, COALESCE(az.recensioni_count, 0) AS recensioni
                 FROM prodotti_marketplace pm
                 LEFT JOIN artigiani a ON a.id = pm.artigiano_id
                 LEFT JOIN LATERAL (
                   SELECT id, nome, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count
                   FROM aziende
                   WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                      OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
                   ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC LIMIT 1
                 ) az ON TRUE
                 WHERE pm.id = ANY($1::int[])`,
                [pmNums]
              ).catch(() => ({ rows: [] as any[] }))
            : Promise.resolve({ rows: [] as any[] }),
        ]);
        const byId = new Map<string, any>();
        for (const r of mercRes.rows) {
          const m = mapMercatinoRow(r, true);
          if (m) byId.set(String(m.id), m);
        }
        for (const r of pmRes.rows) {
          const p = mapProdottoMarketplaceRow({
            ...r,
            citta: r.citta || (Array.isArray(r.azienda_zone) ? r.azienda_zone[0] : ""),
          });
          if (p) byId.set(String(p.id), p);
        }
        return jsonRes(favIds.map((id) => byId.get(id)).filter(Boolean));
      } catch {
        return jsonRes([]);
      }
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
      await edgeQuery(`DELETE FROM preferiti_annunci WHERE user_id::text = $1 AND annuncio_id::text = $2`, [user.id, annId]);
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
        `SELECT * FROM offerte_lavoro WHERE owner_id::text = $1 ORDER BY created_at DESC LIMIT 50`,
        [user.id]
      );
      return jsonRes(rows);
    }

    // 7b. Richieste, Foto Lavori, Preventivi, Chat & Recensioni
    if (method === "POST" && path === "/richieste") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);

      const ct = (req.headers.get("content-type") || "").toLowerCase();
      let body: Record<string, any> = {};
      let rawFiles: Array<{ bytes: Uint8Array; mime: string; name: string; size: number }> = [];
      if (ct.includes("multipart/form-data")) {
        const fd = await req.formData();
        for (const [k, v] of fd.entries()) {
          if (typeof v === "string") body[k] = v;
        }
        rawFiles = await extractUploadedFilesEdge(fd, ["files", "file"]);
      } else {
        body = await readJsonBody(req);
      }

      let categoria = String(body.categoria || "").trim();
      if (!categoria || categoria.length < 2) categoria = "Edilizia & Muratura";
      const sottocategoria = String(body.sottocategoria || "").trim();
      const zona = String(body.zona || "").trim();
      if (!zona || zona.length < 2) return jsonRes({ detail: "Inserisci la zona o città dell'intervento" }, 400);
      let descrizione = String(body.descrizione || "").trim();
      if (!descrizione || descrizione.length < 5) descrizione = `Richiesta di intervento per ${categoria} in zona ${zona}`;
      let titolo = String(body.titolo || "").trim();
      if (titolo.length < 3) titolo = descrizione.length > 50 ? `${descrizione.slice(0, 47)}...` : descrizione;
      const urgente = body.urgente === true || body.urgente === "true";

      if (rawFiles.length > 6) return jsonRes({ detail: "Massimo 6 foto consentite per richiesta" }, 400);
      const mimes: string[] = [];
      for (const f of rawFiles) {
        const mime = resolveImageMimeEdge(f.mime, f.name);
        if (!mime) return jsonRes({ detail: "Formato foto non valido: usa solo JPG, PNG o WEBP" }, 400);
        if (f.size > 5 * 1024 * 1024) return jsonRes({ detail: `Il file ${f.name} supera i 5 MB consentiti` }, 400);
        mimes.push(mime);
      }

      const docId = newUuidOrHex();
      const pendingBlobs: Array<{ prefix: string; bytes: Uint8Array; mimeType: string; filename: string; isPublic: boolean }> =
        rawFiles.map((f, i) => ({
          prefix: `richieste/${docId}`,
          bytes: f.bytes,
          mimeType: mimes[i],
          filename: f.name,
          isPublic: false,
        }));

      if (body.foto_base64) {
        let parsedList: any[] = [];
        try {
          parsedList = typeof body.foto_base64 === "string" ? JSON.parse(body.foto_base64) : body.foto_base64;
        } catch {
          parsedList = [];
        }
        if (Array.isArray(parsedList)) {
          for (const item of parsedList) {
            if (pendingBlobs.length >= 6) break;
            if (!item || !item.data) continue;
            const dataStr = String(item.data);
            const match = dataStr.match(/^data:([^;]+);base64,(.+)$/);
            const rawMime = match ? match[1] : item.mime || "image/jpeg";
            const b64 = match ? match[2] : dataStr;
            const mime = resolveImageMimeEdge(rawMime, item.name || "foto.jpg");
            if (!mime) continue;
            const bytes = Uint8Array.from(Buffer.from(b64, "base64"));
            if (bytes.byteLength > 5 * 1024 * 1024) continue;
            pendingBlobs.push({
              prefix: `richieste/${docId}`,
              bytes,
              mimeType: mime,
              filename: item.name || "foto.jpg",
              isPublic: false,
            });
          }
        }
      }

      const fotoList: any[] = await storeFileBlobsBatchEdge(user.id, pendingBlobs);

      const createdAt = nowIsoCore();
      const ins = await edgeQuery(
        `INSERT INTO richieste (
           id, client_id, client_name, titolo, categoria, sottocategoria, zona, budget, descrizione, urgente, stato, risposte_count, foto, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'aperta', 0, $11::jsonb, $12::timestamptz)
         RETURNING *`,
        [docId, user.id, user.name, titolo, categoria, sottocategoria, zona, String(body.budget || ""), descrizione, urgente, JSON.stringify(fotoList), createdAt]
      );
      const explicitAzRaw = String(body.azienda_id || "").trim();
      let targetAziendaId: string | null = null;
      if (explicitAzRaw) {
        const azCheck = await edgeQuery(
          `SELECT id::text AS id FROM aziende WHERE id::text = $1 AND COALESCE(suspended, FALSE) = FALSE LIMIT 1`,
          [explicitAzRaw]
        ).catch(() => ({ rows: [] as any[] }));
        targetAziendaId = azCheck.rows[0]?.id ? String(azCheck.rows[0].id) : null;
      }

      const azRes = await edgeQuery(
        `SELECT id::text AS id, owner_id, categorie, sottocategorie FROM aziende WHERE COALESCE(suspended, FALSE) = FALSE AND owner_id IS NOT NULL AND BTRIM(owner_id::text) <> ''`
      );
      const matchedAz = azRes.rows.filter((a: any) =>
        matchesAziendaCategoryEdge(
          normalizeTextArray(a.categorie),
          categoria,
          normalizeTextArray(a.sottocategorie),
          sottocategoria
        )
      );
      if (!targetAziendaId && matchedAz.length === 1 && matchedAz[0]?.id) {
        targetAziendaId = String(matchedAz[0].id);
      }

      await insertPreventivoFromRichiestaEdge({
        richiesta_id: docId,
        utente_id: user.id,
        azienda_id: targetAziendaId,
        titolo,
        client_name: user.name,
        categoria,
        sottocategoria,
        zona,
        comune: body.comune ? String(body.comune).trim() : "",
        provincia: body.provincia ? String(body.provincia).trim() : "",
        budget: body.budget,
        descrizione,
        foto: fotoList,
      });

      const targetOwnerIds = matchedAz.map((a: any) => String(a.owner_id));
      await notifyManyEdge(
        targetOwnerIds,
        urgente ? "Richiesta URGENTE di preventivo" : "Nuova richiesta di preventivo",
        `${user.name} cerca: ${titolo} (${zona})${fotoList.length > 0 ? ` · ${fotoList.length} foto allegate` : ""}`,
        QUOTES_DASHBOARD_LINK
      );
      return jsonRes(mapRichiestaRow(ins.rows[0]));
    }

    const reqFotoAddMatch = path.match(/^\/richieste\/([^/]+)\/foto$/);
    if (reqFotoAddMatch && method === "POST") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const richiestaId = decodeURIComponent(reqFotoAddMatch[1]);
      const fd = await req.formData();
      const files = await extractUploadedFilesEdge(fd, ["files", "file"]);
      if (files.length === 0) return jsonRes({ detail: "Seleziona almeno una foto da caricare" }, 400);
      const mimes: string[] = [];
      for (const f of files) {
        const mime = resolveImageMimeEdge(f.mime, f.name);
        if (!mime) return jsonRes({ detail: "Formato non supportato: usa JPG, PNG o WEBP" }, 400);
        if (f.size > 5 * 1024 * 1024) return jsonRes({ detail: `Il file ${f.name} supera i 5 MB consentiti` }, 400);
        mimes.push(mime);
      }
      const existing = await edgeQuery(`SELECT id, client_id, foto FROM richieste WHERE id::text = $1 LIMIT 1`, [richiestaId]);
      const row = existing.rows[0];
      if (!row) return jsonRes({ detail: "Richiesta non trovata" }, 404);
      if (String(row.client_id || "") !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);
      const curFoto = normalizeJsonb(row.foto, [], "foto") as any[];
      if (curFoto.length + files.length > 6) {
        return jsonRes({ detail: `Massimo 6 foto per richiesta: puoi aggiungerne ancora ${Math.max(0, 6 - curFoto.length)}` }, 400);
      }
      const uploadedFoto = await storeFileBlobsBatchEdge(
        user.id,
        files.map((f, i) => ({
          prefix: `richieste/${richiestaId}`,
          bytes: f.bytes,
          mimeType: mimes[i],
          filename: f.name,
          isPublic: false,
        }))
      );
      const nextFoto = [...curFoto, ...uploadedFoto];
      await edgeQuery(`UPDATE richieste SET foto = $1::jsonb WHERE id::text = $2`, [JSON.stringify(nextFoto), richiestaId]);
      return jsonRes({ foto: nextFoto });
    }

    const reqFotoDelMatch = path.match(/^\/richieste\/([^/]+)\/foto\/([^/]+)$/);
    if (reqFotoDelMatch && method === "DELETE") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const richiestaId = decodeURIComponent(reqFotoDelMatch[1]);
      const fotoId = decodeURIComponent(reqFotoDelMatch[2]);
      const existing = await edgeQuery(`SELECT id, client_id, foto FROM richieste WHERE id::text = $1 LIMIT 1`, [richiestaId]);
      const row = existing.rows[0];
      if (!row) return jsonRes({ detail: "Richiesta non trovata" }, 404);
      if (String(row.client_id || "") !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);
      const curFoto = normalizeJsonb(row.foto, [], "foto") as any[];
      const target = curFoto.find((f) => f.id === fotoId);
      if (!target) return jsonRes({ detail: "Foto non trovata" }, 404);
      await markFileDeletedEdge(target.path);
      const nextFoto = curFoto.filter((f) => f.id !== fotoId);
      await edgeQuery(`UPDATE richieste SET foto = $1::jsonb WHERE id::text = $2`, [JSON.stringify(nextFoto), richiestaId]);
      return jsonRes({ foto: nextFoto });
    }

    if (method === "GET" && path === "/richieste/mine") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const reqRes = await edgeQuery(`SELECT * FROM richieste WHERE client_id::text = $1 ORDER BY created_at DESC`, [user.id]);
      if (reqRes.rows.length === 0) return jsonRes([]);
      const reqIds = reqRes.rows.map((r: any) => String(r.id));
      const [rispRes, recRes] = await Promise.all([
        edgeQuery(`SELECT * FROM risposte WHERE richiesta_id::text = ANY($1::text[]) ORDER BY created_at DESC`, [reqIds]),
        edgeQuery(`SELECT * FROM recensioni WHERE richiesta_id::text = ANY($1::text[])`, [reqIds]),
      ]);
      const rispByReq = new Map<string, any[]>();
      for (const x of rispRes.rows) {
        const mapped = mapRispostaRow(x)!;
        const arr = rispByReq.get(mapped.richiesta_id) || [];
        arr.push(mapped);
        rispByReq.set(mapped.richiesta_id, arr);
      }
      const recByReq = new Map<string, any>();
      for (const rc of recRes.rows) {
        recByReq.set(String(rc.richiesta_id || ""), {
          id: String(rc.id),
          richiesta_id: String(rc.richiesta_id || ""),
          azienda_id: String(rc.azienda_id || ""),
          client_id: String(rc.client_id || ""),
          client_name: String(rc.client_name || ""),
          voto: Number(rc.voto) || 5,
          commento: String(rc.commento || ""),
          created_at: rc.created_at instanceof Date ? rc.created_at.toISOString() : String(rc.created_at || nowIsoCore()),
        });
      }
      const clientVerified = Boolean((user as any).verified ?? (user as any).verificato ?? false);
      return jsonRes(
        reqRes.rows.map((r: any) => {
          const mapped = mapRichiestaRow(r)!;
          return { ...mapped, client_verified: clientVerified, risposte: rispByReq.get(mapped.id) || [], recensione: recByReq.get(mapped.id) || null };
        })
      );
    }

    if (method === "GET" && path === "/richieste/feed") {
      const user = await getAuthedUser(req, url);
      if (!user || user.role !== "azienda" || !isNeonConfiguredCore()) return jsonRes([]);
      try {
        const resolved = await resolveAziendaForUserEdge(user);
        if (!resolved.mapped) return jsonRes([]);
        const azId = String(resolved.mapped.id);
        const azCats = Array.isArray(resolved.mapped.categorie) ? resolved.mapped.categorie : [];
        const azSubcats = Array.isArray(resolved.mapped.sottocategorie) ? resolved.mapped.sottocategorie : [];
        const [reqRes, rispRes] = await Promise.all([
          edgeQuery(
            `SELECT rq.id, rq.client_id, rq.client_name, rq.titolo, rq.categoria, rq.sottocategoria, rq.zona, rq.budget, rq.descrizione, rq.urgente, rq.stato, rq.risposte_count, rq.risposta_accettata, rq.foto, rq.created_at,
                    COALESCE(p.verified, p.verificato, FALSE) AS client_verified,
                    (COALESCE(p.suspended, FALSE) = TRUE OR COALESCE(p.attivo, TRUE) = FALSE OR COALESCE(p.active, TRUE) = FALSE) AS client_suspended
             FROM richieste rq
             LEFT JOIN profili p ON p.id::text = rq.client_id::text
             ORDER BY rq.created_at DESC
             LIMIT 100`
          ).catch(() => ({ rows: [] as any[] })),
          edgeQuery(`SELECT id, richiesta_id FROM risposte WHERE azienda_id::text = $1`, [azId]).catch(() => ({ rows: [] as any[] })),
        ]);
        const respondedMap = new Map<string, string>(rispRes.rows.map((x: any) => [String(x.richiesta_id), String(x.id)]));
        const suspendedByReq = new Map<string, boolean>(reqRes.rows.map((x: any) => [String(x.id), Boolean(x.client_suspended)]));
        const verifiedByReq = new Map<string, boolean>(reqRes.rows.map((x: any) => [String(x.id), Boolean(x.client_verified)]));
        const out = reqRes.rows
          .map((r: any) => mapRichiestaRow(r))
          .filter((r: any): r is NonNullable<ReturnType<typeof mapRichiestaRow>> => Boolean(r))
          .filter((r: any) => respondedMap.has(r.id) || (!suspendedByReq.get(r.id) && r.stato !== "chiusa" && matchesAziendaCategoryEdge(azCats, r.categoria, azSubcats, r.sottocategoria || "")))
          .map((r: any) => ({ ...r, client_verified: Boolean(verifiedByReq.get(r.id)), risposto: respondedMap.has(r.id), risposta_id: respondedMap.get(r.id) || null }));
        return jsonRes(out);
      } catch {
        return jsonRes([]);
      }
    }

    if (method === "GET" && path === "/aziende/me/richieste") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      try {
        const resolved = await resolveAziendaForUserEdge(user);
        const az = resolved.mapped;
        if (!az) return jsonRes([]);
        const azId = String(az.id);
        const azCats = normalizeTextArray(az.categorie);
        const azSubcats = normalizeTextArray(az.sottocategorie);
        const azZoneContext = {
          zone: az.zone,
          indirizzo: az.indirizzo,
          indirizzo_2: az.indirizzo_2,
          indirizzo_3: az.indirizzo_3,
          location: az.location,
        };
        if (!resolved.isSyntheticProfilo) {
          const azGeoRes = await edgeQuery(
            `SELECT zone, indirizzo, indirizzo_2, indirizzo_3, location, categorie, sottocategorie
             FROM public.aziende WHERE id::text = $1 LIMIT 1`,
            [azId]
          ).catch(() => ({ rows: [] as any[] }));
          if (azGeoRes.rows[0]) {
            const g = azGeoRes.rows[0];
            azZoneContext.zone = g.zone ?? azZoneContext.zone;
            azZoneContext.indirizzo = g.indirizzo ?? azZoneContext.indirizzo;
            azZoneContext.indirizzo_2 = g.indirizzo_2 ?? azZoneContext.indirizzo_2;
            azZoneContext.indirizzo_3 = g.indirizzo_3 ?? azZoneContext.indirizzo_3;
            azZoneContext.location = g.location ?? azZoneContext.location;
            if (Array.isArray(g.categorie) && g.categorie.length > 0) {
              azCats.splice(0, azCats.length, ...normalizeTextArray(g.categorie));
            }
            if (Array.isArray(g.sottocategorie) && g.sottocategorie.length > 0) {
              azSubcats.splice(0, azSubcats.length, ...normalizeTextArray(g.sottocategorie));
            }
          }
        }

        const [reqRes, rispRes, prevRes] = await Promise.all([
          edgeQuery(
            `SELECT rq.id, rq.client_id, rq.client_name, rq.titolo, rq.categoria, rq.sottocategoria, rq.zona, rq.budget, rq.descrizione, rq.urgente, rq.stato, rq.risposte_count, rq.risposta_accettata, rq.foto, rq.created_at,
                    COALESCE(p.verified, p.verificato, FALSE) AS client_verified,
                    (COALESCE(p.suspended, FALSE) = TRUE OR COALESCE(p.attivo, TRUE) = FALSE OR COALESCE(p.active, TRUE) = FALSE) AS client_suspended
             FROM public.richieste rq
             LEFT JOIN public.profili p ON p.id::text = rq.client_id::text
             ORDER BY rq.created_at DESC
             LIMIT 150`
          ).catch(() => ({ rows: [] as any[] })),
          edgeQuery(`SELECT id::text AS id, richiesta_id::text AS richiesta_id, prezzo, durata_giorni, stato FROM public.risposte WHERE azienda_id::text = $1`, [azId]).catch(() => ({
            rows: [] as any[],
          })),
          edgeQuery(
            `SELECT dettagli->>'richiesta_id' AS richiesta_id, stato, totale
             FROM public.preventivi
             WHERE azienda_id::text = $1 AND dettagli->>'richiesta_id' IS NOT NULL`,
            [azId]
          ).catch(() => ({ rows: [] as any[] })),
        ]);

        const respondedMap = new Map<string, any>(rispRes.rows.map((x: any) => [String(x.richiesta_id), x]));
        const prevMap = new Map<string, { stato: string; totale: number | null }>();
        for (const pv of prevRes.rows) {
          const rid = String(pv?.richiesta_id || "").trim();
          if (!rid) continue;
          prevMap.set(rid, {
            stato: String(pv?.stato || ""),
            totale: pv?.totale !== null && pv?.totale !== undefined && Number.isFinite(Number(pv.totale)) ? Number(pv.totale) : null,
          });
        }
        const suspendedByReq = new Map<string, boolean>(reqRes.rows.map((x: any) => [String(x.id), Boolean(x.client_suspended)]));
        const verifiedByReq = new Map<string, boolean>(reqRes.rows.map((x: any) => [String(x.id), Boolean(x.client_verified)]));

        const out = reqRes.rows
          .map((r: any) => mapRichiestaRow(r))
          .filter((r: any): r is NonNullable<ReturnType<typeof mapRichiestaRow>> => Boolean(r))
          .filter((r: any) => {
            if (respondedMap.has(r.id)) return true;
            if (suspendedByReq.get(r.id)) return false;
            if (r.stato === "chiusa") return false;
            const catOk = matchesAziendaCategoryEdge(azCats, r.categoria, azSubcats, r.sottocategoria || "");
            if (!catOk) return false;
            return matchesAziendaZoneCore(azZoneContext, r.zona);
          })
          .map((r: any) => {
            const resp = respondedMap.get(r.id);
            const pv = prevMap.get(r.id);
            const loc = parseZonaComuneProvinciaCore(r.zona);
            return {
              ...r,
              comune: loc.comune,
              provincia: loc.provincia,
              client_verified: Boolean(verifiedByReq.get(r.id)),
              risposto: Boolean(resp),
              risposta_id: resp ? String(resp.id) : null,
              preventivo_stato: pv?.stato || (resp ? "inviato" : null),
              preventivo_totale: pv?.totale ?? (resp ? Number(resp.prezzo) || null : null),
            };
          });
        return jsonRes(out);
      } catch (err: any) {
        return jsonRes({ detail: sanitizePgError(err, "Errore nel caricamento delle richieste di preventivo.") }, 500);
      }
    }

    const reqRisposteMatch = path.match(/^\/richieste\/([^/]+)\/risposte$/);
    if (reqRisposteMatch && (method === "GET" || method === "POST")) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const richiestaId = decodeURIComponent(reqRisposteMatch[1]);
      if (method === "GET") {
        if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
        const rRes = await edgeQuery(`SELECT id, client_id FROM richieste WHERE id::text = $1 LIMIT 1`, [richiestaId]);
        const r = rRes.rows[0];
        if (!r) return jsonRes({ detail: "Richiesta non trovata" }, 404);
        if (String(r.client_id || "") !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);
        const { rows } = await edgeQuery(`SELECT * FROM risposte WHERE richiesta_id::text = $1 ORDER BY created_at DESC`, [String(r.id)]);
        return jsonRes(rows.map((x: any) => mapRispostaRow(x)));
      }
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      const body = await readJsonBody(req);
      const prezzo = Number(body.prezzo);
      const durata_giorni = Number(body.durata_giorni);
      const messaggio = String(body.messaggio || "").trim();
      if (!(prezzo > 0)) return jsonRes({ detail: "Prezzo non valido" }, 400);
      if (messaggio.length < 10) return jsonRes({ detail: "Il messaggio deve avere almeno 10 caratteri" }, 400);
      const az = await ensureRealAziendaRowForUserEdge(user);
      if (!az) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
      const rRes = await edgeQuery(
        `SELECT id, client_id, client_name, titolo, categoria, sottocategoria, zona, budget, descrizione, foto, stato
         FROM richieste WHERE id::text = $1 LIMIT 1`,
        [richiestaId]
      );
      const r = rRes.rows[0];
      if (!r) return jsonRes({ detail: "Richiesta non trovata" }, 404);
      if (r.stato === "chiusa") return jsonRes({ detail: "Richiesta gia chiusa" }, 400);
      const dup = await edgeQuery(`SELECT id FROM risposte WHERE richiesta_id::text = $1 AND azienda_id::text = $2 LIMIT 1`, [String(r.id), String(az.id)]);
      if (dup.rows.length > 0) return jsonRes({ detail: "Hai gia inviato un preventivo per questa richiesta" }, 400);
      const doc = {
        id: newUuidOrHex(),
        richiesta_id: String(r.id),
        azienda_id: String(az.id),
        azienda_nome: String(az.nome || ""),
        azienda_verified: Boolean(az.is_verified ?? az.verificata ?? az.verified),
        prezzo,
        durata_giorni: Math.max(1, Math.min(365, durata_giorni || 1)),
        messaggio,
        stato: "inviata" as const,
        created_at: nowIsoCore(),
      };
      await edgeQuery(
        `INSERT INTO risposte (id, richiesta_id, azienda_id, azienda_nome, azienda_verified, prezzo, durata_giorni, messaggio, stato, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'inviata', $9::timestamptz)`,
        [doc.id, doc.richiesta_id, doc.azienda_id, doc.azienda_nome, doc.azienda_verified, doc.prezzo, doc.durata_giorni, doc.messaggio, doc.created_at]
      );
      await edgeQuery(`UPDATE richieste SET risposte_count = COALESCE(risposte_count, 0) + 1, stato = 'in_lavorazione' WHERE id::text = $1`, [doc.richiesta_id]);
      await upsertPreventivoFromRispostaEdge({
        richiesta_id: doc.richiesta_id,
        risposta_id: doc.id,
        azienda_id: doc.azienda_id,
        azienda_nome: doc.azienda_nome,
        cliente_id: String(r.client_id || ""),
        titolo: String(r.titolo || ""),
        categoria: String(r.categoria || ""),
        sottocategoria: String(r.sottocategoria || ""),
        zona: String(r.zona || ""),
        client_name: String(r.client_name || ""),
        descrizione: String(r.descrizione || ""),
        foto: normalizeJsonb(r.foto, [], "foto"),
        budget: r.budget,
        prezzo: doc.prezzo,
        durata_giorni: doc.durata_giorni,
        messaggio: doc.messaggio,
      });
      await notifyEdge(String(r.client_id), "Nuovo preventivo ricevuto", `${doc.azienda_nome} ha inviato un preventivo per: ${r.titolo}`, "/area-privato?tab=richieste");
      return jsonRes(doc);
    }

    const rispAccettaMatch = path.match(/^\/risposte\/([^/]+)\/accetta$/);
    if (rispAccettaMatch && method === "POST") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const rispostaId = decodeURIComponent(rispAccettaMatch[1]);
      const rispRes = await edgeQuery(`SELECT * FROM risposte WHERE id::text = $1 LIMIT 1`, [rispostaId]);
      const risp = rispRes.rows[0];
      if (!risp) return jsonRes({ detail: "Preventivo non trovato" }, 404);
      const rRes = await edgeQuery(`SELECT id, client_id, titolo, stato FROM richieste WHERE id::text = $1 LIMIT 1`, [String(risp.richiesta_id)]);
      const r = rRes.rows[0];
      if (!r || String(r.client_id || "") !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);
      if (r.stato === "chiusa") return jsonRes({ detail: "Richiesta gia chiusa" }, 400);
      await edgeQuery(`UPDATE risposte SET stato = CASE WHEN id::text = $1 THEN 'accettata' ELSE 'rifiutata' END WHERE richiesta_id::text = $2`, [String(risp.id), String(r.id)]);
      await edgeQuery(`UPDATE richieste SET stato = 'chiusa', risposta_accettata = $1 WHERE id::text = $2`, [String(risp.id), String(r.id)]);
      const azRes = await edgeQuery(`SELECT owner_id FROM aziende WHERE id::text = $1 LIMIT 1`, [String(risp.azienda_id)]);
      if (azRes.rows[0]?.owner_id) {
        await notifyEdge(String(azRes.rows[0].owner_id), "Preventivo accettato", `Il cliente ha accettato il tuo preventivo per: ${r.titolo}`, QUOTES_DASHBOARD_LINK);
      }
      return jsonRes({ ok: true });
    }

    const rispRecMatch = path.match(/^\/risposte\/([^/]+)\/recensione$/);
    if (rispRecMatch && method === "POST") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const body = await readJsonBody(req);
      const voto = parseReviewRatingValue(
        body.voto ?? body.rating ?? body.stelle ?? body.punteggio ?? body.stars
      );
      if (voto === null) return jsonRes({ detail: "Seleziona una valutazione valida da 1 a 5 stelle" }, 400);
      const commento = String(body.commento || body.comment || "").trim();
      if (commento.length < 5) return jsonRes({ detail: "Scrivi un commento di almeno 5 caratteri" }, 400);
      const rispostaId = decodeURIComponent(rispRecMatch[1]);
      const rispRes = await edgeQuery(`SELECT * FROM risposte WHERE id::text = $1 LIMIT 1`, [rispostaId]);
      const risp = rispRes.rows[0];
      if (!risp) return jsonRes({ detail: "Preventivo non trovato" }, 404);
      const rRes = await edgeQuery(`SELECT id, client_id, titolo, stato FROM richieste WHERE id::text = $1 LIMIT 1`, [String(risp.richiesta_id)]);
      const r = rRes.rows[0];
      if (!r || String(r.client_id || "") !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);
      if (r.stato !== "chiusa" || risp.stato !== "accettata") return jsonRes({ detail: "Puoi recensire solo dopo aver accettato un preventivo" }, 400);
      const dup = await edgeQuery(`SELECT id FROM recensioni WHERE richiesta_id::text = $1 LIMIT 1`, [String(r.id)]);
      if (dup.rows.length > 0) return jsonRes({ detail: "Hai gia recensito questo lavoro" }, 400);
      const doc = {
        id: newUuidOrHex(),
        richiesta_id: String(r.id),
        azienda_id: String(risp.azienda_id),
        client_id: user.id,
        client_name: user.name,
        voto,
        commento,
        created_at: nowIsoCore(),
      };
      await edgeQuery(
        `INSERT INTO recensioni (id, richiesta_id, azienda_id, client_id, client_name, voto, commento, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)`,
        [doc.id, doc.richiesta_id, doc.azienda_id, doc.client_id, doc.client_name, doc.voto, doc.commento, doc.created_at]
      );
      await recomputeAziendaRatingEdge(doc.azienda_id);
      const azRes = await edgeQuery(`SELECT owner_id FROM aziende WHERE id::text = $1 LIMIT 1`, [doc.azienda_id]);
      if (azRes.rows[0]?.owner_id) {
        await notifyEdge(String(azRes.rows[0].owner_id), "Nuova recensione ricevuta", `${user.name} ha lasciato una recensione (${voto}/5) per: ${r.titolo}`, "/dashboard");
      }
      return jsonRes(doc);
    }

    const rispMsgMatch = path.match(/^\/risposte\/([^/]+)\/messaggi$/);
    if (rispMsgMatch && (method === "GET" || method === "POST")) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const rispostaId = decodeURIComponent(rispMsgMatch[1]);
      const rispRes = await edgeQuery(`SELECT * FROM risposte WHERE id::text = $1 LIMIT 1`, [rispostaId]);
      const risp = rispRes.rows[0];
      if (!risp) return jsonRes({ detail: "Preventivo non trovato" }, 404);
      const rRes = await edgeQuery(`SELECT * FROM richieste WHERE id::text = $1 LIMIT 1`, [String(risp.richiesta_id)]);
      const reqDoc = rRes.rows[0];
      if (!reqDoc) return jsonRes({ detail: "Richiesta non trovata" }, 404);
      let ruolo: "privato" | "azienda" | null = null;
      if (user.role === "privato" && String(reqDoc.client_id || "") === user.id) ruolo = "privato";
      if (user.role === "azienda") {
        const resolvedAz = await resolveAziendaForUserEdge(user, { skipProfiliFallback: true });
        if (resolvedAz.mapped && String(resolvedAz.mapped.id) === String(risp.azienda_id)) ruolo = "azienda";
      }
      if (!ruolo) return jsonRes({ detail: "Permesso negato" }, 403);
      if (method === "GET") {
        const { rows } = await edgeQuery(`SELECT * FROM messaggi WHERE risposta_id::text = $1 ORDER BY created_at ASC`, [rispostaId]);
        await edgeQuery(`UPDATE messaggi SET letto = TRUE WHERE risposta_id::text = $1 AND sender_id::text <> $2 AND COALESCE(letto, FALSE) = FALSE`, [rispostaId, user.id]).catch(() => {});
        return jsonRes(rows.map((m: any) => mapMessaggioRow(m)));
      }
      const body = await readJsonBody(req);
      const testo = String(body.testo || "").trim();
      if (!testo) return jsonRes({ detail: "Messaggio vuoto" }, 400);
      const doc = {
        id: newUuidOrHex(),
        risposta_id: rispostaId,
        sender_id: user.id,
        sender_role: ruolo,
        sender_name: user.name,
        testo,
        letto: false,
        created_at: nowIsoCore(),
      };
      await edgeQuery(
        `INSERT INTO messaggi (id, risposta_id, sender_id, sender_role, sender_name, testo, letto, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE, $7::timestamptz)`,
        [doc.id, doc.risposta_id, doc.sender_id, doc.sender_role, doc.sender_name, doc.testo, doc.created_at]
      );
      const msgPreview = testo.length > 90 ? `${testo.slice(0, 87)}...` : testo;
      const notifTitle = `Nuovo messaggio da ${user.name || (ruolo === "privato" ? "cliente" : "azienda")}`;
      const notifBody = `${String(reqDoc.titolo || "Richiesta di preventivo")}: ${msgPreview}`;
      if (ruolo === "privato") {
        const azRes = await edgeQuery(`SELECT owner_id FROM aziende WHERE id::text = $1 LIMIT 1`, [String(risp.azienda_id)]);
        if (azRes.rows[0]?.owner_id) {
          await notifyEdge(
            String(azRes.rows[0].owner_id),
            notifTitle,
            notifBody,
            `${QUOTES_DASHBOARD_LINK}?risposta=${encodeURIComponent(rispostaId)}`
          );
        }
      } else {
        await notifyEdge(
          String(reqDoc.client_id),
          notifTitle,
          notifBody,
          `/area-privato?tab=richieste&risposta=${encodeURIComponent(rispostaId)}`
        );
      }
      return jsonRes(doc);
    }

    if (method === "GET" && path === "/notifiche") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const { recipientExpr } = await getNotificheRecipientMetaEdge();
      const { rows } = await edgeQuery(
        `SELECT id, ${recipientExpr} AS user_id, titolo, testo, link, letto, created_at
         FROM notifiche
         WHERE ${recipientExpr} = $1
         ORDER BY created_at DESC LIMIT 40`,
        [user.id]
      );
      return jsonRes(
        rows.map((r: any) => ({
          id: String(r.id),
          user_id: String(r.user_id || ""),
          titolo: String(r.titolo || ""),
          testo: String(r.testo || ""),
          messaggio: String(r.testo || ""),
          link: String(r.link || ""),
          letto: Boolean(r.letto),
          created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
        }))
      );
    }

    if (method === "POST" && path === "/notifiche/leggi-tutte") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (isNeonConfiguredCore()) {
        const { recipientExpr } = await getNotificheRecipientMetaEdge();
        await edgeQuery(`UPDATE notifiche SET letto = TRUE WHERE ${recipientExpr} = $1`, [user.id]).catch(() => {});
      }
      return jsonRes({ ok: true });
    }

    const notificaLettaMatch = path.match(/^\/notifiche\/([^/]+)\/letta$/);
    if (method === "POST" && notificaLettaMatch) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (isNeonConfiguredCore()) {
        const { recipientExpr } = await getNotificheRecipientMetaEdge();
        await edgeQuery(`UPDATE notifiche SET letto = TRUE WHERE id::text = $1 AND ${recipientExpr} = $2`, [
          decodeURIComponent(notificaLettaMatch[1]),
          user.id,
        ]).catch(() => {});
      }
      return jsonRes({ ok: true });
    }

    if (method === "GET" && path === "/chat/unread-count") {
      const user = await getAuthedUser(req, url);
      if (!user || !isNeonConfiguredCore()) return jsonRes({ total: 0, per_risposta: {} });
      try {
        const cleanEmail = String(user.email || "").trim().toLowerCase();
        let rows: any[] = [];
        if (user.role === "privato") {
          const resUnread = await edgeQuery(
            `SELECT m.risposta_id, COUNT(*)::int AS cnt
             FROM messaggi m
             JOIN risposte r ON r.id::text = m.risposta_id::text
             JOIN richieste rq ON rq.id::text = r.richiesta_id::text
             WHERE rq.client_id::text = $1
               AND m.sender_id::text <> $1
               AND COALESCE(m.letto, FALSE) = FALSE
             GROUP BY m.risposta_id`,
            [user.id]
          );
          rows = resUnread.rows;
        } else if (user.role === "azienda") {
          const resUnread = await edgeQuery(
            `SELECT m.risposta_id, COUNT(*)::int AS cnt
             FROM messaggi m
             JOIN risposte r ON r.id::text = m.risposta_id::text
             LEFT JOIN aziende a ON a.id::text = r.azienda_id::text
             WHERE m.sender_id::text <> $1
               AND COALESCE(m.letto, FALSE) = FALSE
               AND (
                 r.azienda_id::text = $3
                 OR a.owner_id::text = $1
                 OR ($2 <> '' AND LOWER(COALESCE(a.email, '')) = $2)
               )
             GROUP BY m.risposta_id`,
            [user.id, cleanEmail, `profilo-${user.id}`]
          );
          rows = resUnread.rows;
        }
        const per_risposta: Record<string, number> = {};
        let total = 0;
        for (const row of rows) {
          const cnt = Number(row.cnt || 0);
          per_risposta[String(row.risposta_id)] = cnt;
          total += cnt;
        }
        return jsonRes({ total, per_risposta });
      } catch (err: any) {
        if (isNeonQuotaErrorCore(err)) {
          return jsonRes({ detail: sanitizePgError(err, "Quota temporanea database Neon raggiunta.") }, 402);
        }
        return jsonRes({ total: 0, per_risposta: {} });
      }
    }

    // 8b. Prenotazioni Noleggio & Interventi / Cantieri
    const annDispMatch = path.match(/^\/annunci\/([^/]+)\/disponibilita$/);
    if (method === "GET" && annDispMatch) {
      if (!isNeonConfiguredCore()) return jsonRes([]);
      const annId = decodeURIComponent(annDispMatch[1]);
      const today = new Date().toISOString().slice(0, 10);
      try {
        const { rows } = await edgeQuery(
          `SELECT dal, al, stato FROM prenotazioni WHERE annuncio_id::text = $1 AND stato IN ('richiesta', 'confermata') AND al >= $2 ORDER BY dal ASC`,
          [annId, today]
        );
        return jsonRes(rows.map((p: any) => ({ dal: String(p.dal), al: String(p.al), stato: String(p.stato) })));
      } catch {
        return jsonRes([]);
      }
    }

    const annPrenMatch = path.match(/^\/annunci\/([^/]+)\/prenotazioni$/);
    if (method === "POST" && annPrenMatch) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);

      const annId = decodeURIComponent(annPrenMatch[1]);
      const body = await readJsonBody(req);
      const dal = String(body.dal || "").trim();
      const al = String(body.al || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dal) || !/^\d{4}-\d{2}-\d{2}$/.test(al)) {
        return jsonRes({ detail: "Data non valida (formato AAAA-MM-GG)" }, 400);
      }
      const today = new Date().toISOString().slice(0, 10);
      if (dal < today) return jsonRes({ detail: "La data di inizio non può essere nel passato" }, 400);
      if (al < dal) return jsonRes({ detail: "La data di fine deve essere successiva all'inizio" }, 400);
      const giorni = Math.round((new Date(al).getTime() - new Date(dal).getTime()) / (1000 * 60 * 60 * 24)) + 1;
      if (giorni > 180) return jsonRes({ detail: "Massimo 180 giorni per prenotazione" }, 400);

      const { rows } = await edgeQuery(
        `SELECT * FROM mercatino WHERE id::text = $1 AND COALESCE(attivo, TRUE) = TRUE LIMIT 1`,
        [annId]
      );
      const annRow = rows[0];
      if (!annRow) return jsonRes({ detail: "Annuncio non trovato" }, 404);
      const ann = mapMercatinoRow(annRow, false)!;
      if (ann.tipo !== "noleggio") {
        return jsonRes({ detail: "Le prenotazioni sono disponibili solo per il noleggio" }, 400);
      }
      const overlapRes = await edgeQuery(
        `SELECT 1 FROM prenotazioni WHERE annuncio_id::text = $1 AND stato IN ('richiesta', 'confermata') AND dal <= $2 AND al >= $3 LIMIT 1`,
        [ann.id, al, dal]
      );
      if (overlapRes.rows.length > 0) {
        return jsonRes({ detail: "Il mezzo non è disponibile in queste date: scegli un altro periodo" }, 409);
      }
      const numericAnnPrice = Number(ann.prezzo) || 0;
      const totale = calcolaTotaleEdge(numericAnnPrice, ann.unita || "giorno", giorni);
      const doc = {
        id: newUuidOrHex(),
        annuncio_id: ann.id,
        annuncio_titolo: ann.titolo,
        azienda_id: ann.azienda_id || "",
        azienda_nome: ann.azienda_nome || "",
        owner_id: String(annRow.owner_id || ""),
        client_id: user.id,
        client_name: user.name,
        dal,
        al,
        giorni,
        prezzo: numericAnnPrice,
        unita: ann.unita || "giorno",
        totale,
        nota: String(body.nota || "").trim(),
        stato: "richiesta" as const,
        created_at: nowIsoCore(),
      };
      await edgeQuery(
        `INSERT INTO prenotazioni (
           id, annuncio_id, annuncio_titolo, azienda_id, azienda_nome, owner_id,
           client_id, client_name, dal, al, giorni, prezzo, unita, totale, nota, stato, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11, $12, $13, $14, $15, 'richiesta', $16::timestamptz
         )`,
        [
          doc.id,
          doc.annuncio_id,
          doc.annuncio_titolo,
          doc.azienda_id,
          doc.azienda_nome,
          doc.owner_id,
          doc.client_id,
          doc.client_name,
          doc.dal,
          doc.al,
          doc.giorni,
          doc.prezzo,
          doc.unita,
          doc.totale,
          doc.nota,
          doc.created_at,
        ]
      );
      await notifyEdge(
        doc.owner_id,
        "Nuova richiesta di noleggio",
        `${user.name} chiede «${ann.titolo}» dal ${dal} al ${al} (${giorni} gg).`,
        "/dashboard"
      );
      const { owner_id: _drop, ...out } = doc;
      return jsonRes(out);
    }

    if (method === "GET" && path === "/prenotazioni/mine") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes([]);
      try {
        const { rows } = await edgeQuery(
          `SELECT * FROM prenotazioni WHERE client_id::text = $1 ORDER BY dal ASC LIMIT 200`,
          [user.id]
        );
        return jsonRes(rows.map((r: any) => mapPrenotazioneRow(r, true)));
      } catch {
        return jsonRes([]);
      }
    }

    if (method === "GET" && path === "/prenotazioni/azienda") {
      const user = await getAuthedUser(req, url);
      if (!user || user.role !== "azienda" || !isNeonConfiguredCore()) return jsonRes([]);
      try {
        const resolved = await resolveAziendaForUserEdge(user);
        const azId = String(resolved.mapped?.id || "");
        const { rows } = await edgeQuery(
          `SELECT * FROM prenotazioni WHERE owner_id::text = $1 OR ($2 <> '' AND azienda_id::text = $2) ORDER BY dal ASC LIMIT 200`,
          [user.id, azId]
        );
        return jsonRes(rows.map((r: any) => mapPrenotazioneRow(r, true)));
      } catch {
        return jsonRes([]);
      }
    }

    const prenActionMatch = path.match(/^\/prenotazioni\/([^/]+)\/(stato|annulla|annulla-azienda|caparra\/checkout|recensione)$/);
    if (prenActionMatch && method === "POST") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);

      const prenId = decodeURIComponent(prenActionMatch[1]);
      const action = prenActionMatch[2];
      const body = await readJsonBody(req);
      const { rows } = await edgeQuery(`SELECT * FROM prenotazioni WHERE id::text = $1 LIMIT 1`, [prenId]);
      const p = rows[0];
      if (!p) return jsonRes({ detail: "Prenotazione non trovata" }, 404);

      if (action === "stato") {
        if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
        const stato = body.stato;
        if (stato !== "confermata" && stato !== "rifiutata") {
          return jsonRes({ detail: "Stato non valido" }, 400);
        }
        const resolved = await resolveAziendaForUserEdge(user);
        const azId = String(resolved.mapped?.id || "");
        if (String(p.owner_id || "") !== user.id && (!azId || String(p.azienda_id || "") !== azId)) {
          return jsonRes({ detail: "Permesso negato" }, 403);
        }
        if (p.stato !== "richiesta") {
          return jsonRes({ detail: "La prenotazione è già stata gestita" }, 400);
        }
        const updatedAt = nowIsoCore();
        const caparraImporto = stato === "confermata" ? calcolaCaparraEdge(Number(p.totale || 0)) : p.caparra_importo;
        const caparraStato = stato === "confermata" ? "da_pagare" : p.caparra_stato;
        const upd = await edgeQuery(
          `UPDATE prenotazioni SET stato = $1, updated_at = $2::timestamptz, caparra_importo = $3, caparra_stato = $4 WHERE id::text = $5 RETURNING *`,
          [stato, updatedAt, caparraImporto, caparraStato, p.id]
        );
        const label = stato === "confermata" ? "confermato" : "rifiutato";
        await notifyEdge(
          String(p.client_id),
          `Noleggio ${label}`,
          `${p.azienda_nome} ha ${label} il noleggio di «${p.annuncio_titolo}» dal ${p.dal} al ${p.al}.`,
          "/area-privato"
        );
        return jsonRes(mapPrenotazioneRow(upd.rows[0], true));
      }

      if (action === "annulla") {
        if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
        if (String(p.client_id || "") !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);
        if (p.stato !== "richiesta" && p.stato !== "confermata") {
          return jsonRes({ detail: "La prenotazione non può più essere annullata" }, 400);
        }
        const today = new Date().toISOString().slice(0, 10);
        if (today > String(p.dal)) {
          return jsonRes({ detail: "Non puoi annullare un noleggio già iniziato" }, 400);
        }
        const caparraRefunded = p.caparra_stato === "pagata";
        const upd = await edgeQuery(
          `UPDATE prenotazioni SET stato = 'annullata', annullata_da = 'cliente', updated_at = $1::timestamptz,
             caparra_stato = COALESCE($2, caparra_stato), caparra_refunded_at = COALESCE($3::timestamptz, caparra_refunded_at)
           WHERE id::text = $4 RETURNING *`,
          [nowIsoCore(), caparraRefunded ? "rimborsata" : null, caparraRefunded ? nowIsoCore() : null, p.id]
        );
        await notifyEdge(
          String(p.owner_id),
          "Prenotazione annullata dal cliente",
          `${user.name} ha annullato «${p.annuncio_titolo}» (${p.dal}–${p.al}).`,
          "/dashboard"
        );
        return jsonRes(mapPrenotazioneRow(upd.rows[0], true));
      }

      if (action === "annulla-azienda") {
        if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
        const resolved = await resolveAziendaForUserEdge(user);
        const azId = String(resolved.mapped?.id || "");
        if (String(p.owner_id || "") !== user.id && (!azId || String(p.azienda_id || "") !== azId)) {
          return jsonRes({ detail: "Permesso negato" }, 403);
        }
        if (p.stato !== "richiesta" && p.stato !== "confermata") {
          return jsonRes({ detail: "La prenotazione non può più essere annullata" }, 400);
        }
        const caparraRefunded = p.caparra_stato === "pagata";
        const motivo = String(body.motivo || "").trim();
        const upd = await edgeQuery(
          `UPDATE prenotazioni SET stato = 'annullata', annullata_da = 'azienda', motivo_annullamento = $1,
             updated_at = $2::timestamptz, caparra_stato = COALESCE($3, caparra_stato),
             caparra_refunded_at = COALESCE($4::timestamptz, caparra_refunded_at)
           WHERE id::text = $5 RETURNING *`,
          [motivo, nowIsoCore(), caparraRefunded ? "rimborsata" : null, caparraRefunded ? nowIsoCore() : null, p.id]
        );
        await notifyEdge(
          String(p.client_id),
          "Prenotazione annullata dal noleggiatore",
          `${p.azienda_nome} ha annullato «${p.annuncio_titolo}» (${p.dal}–${p.al}).${motivo ? ` Motivo: ${motivo}` : ""}`,
          "/area-privato"
        );
        return jsonRes(mapPrenotazioneRow(upd.rows[0], true));
      }

      if (action === "caparra/checkout") {
        if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
        if (String(p.client_id || "") !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);
        if (p.stato !== "confermata") {
          return jsonRes({ detail: "La caparra si può versare solo dopo la conferma dell'azienda" }, 400);
        }
        if (p.caparra_stato === "pagata") {
          return jsonRes({ detail: "Caparra già versata" }, 400);
        }
        const originUrl = resolveBaseAppOrigin(String(body.origin_url || "") || url.origin);
        const importo = Number(p.caparra_importo || calcolaCaparraEdge(Number(p.totale || 0)));
        const upd = await edgeQuery(
          `UPDATE prenotazioni SET caparra_importo = $1, caparra_stato = 'pagata', caparra_paid_at = $2::timestamptz, updated_at = $2::timestamptz
           WHERE id::text = $3 RETURNING *`,
          [importo, nowIsoCore(), p.id]
        );
        await notifyEdge(
          String(p.owner_id),
          "Caparra versata dal cliente",
          `${user.name} ha versato € ${importo.toFixed(2)} di caparra per «${p.annuncio_titolo}».`,
          "/dashboard"
        );
        return jsonRes({
          checkout_url: `${originUrl}/pagamento-ok?tipo=caparra&prenotazione_id=${encodeURIComponent(String(p.id))}`,
          importo,
          prenotazione: mapPrenotazioneRow(upd.rows[0], true),
        });
      }

      if (action === "recensione") {
        if (user.role !== "privato") return jsonRes({ detail: "Permesso negato" }, 403);
        if (String(p.client_id || "") !== user.id) return jsonRes({ detail: "Permesso negato" }, 403);
        if (p.stato !== "confermata") {
          return jsonRes({ detail: "Puoi recensire solo un noleggio confermato" }, 400);
        }
        if (p.recensione) {
          return jsonRes({ detail: "Hai già inviato una recensione per questo noleggio" }, 400);
        }
        const voto = Number(body.voto || 0);
        const commento = String(body.commento || "").trim();
        if (voto < 1 || voto > 5) return jsonRes({ detail: "Voto da 1 a 5" }, 400);
        if (commento.length < 3) return jsonRes({ detail: "Commento troppo breve" }, 400);
        const rec = {
          id: newUuidOrHex(),
          annuncio_id: String(p.annuncio_id),
          prenotazione_id: String(p.id),
          client_id: user.id,
          client_name: user.name,
          voto,
          commento,
          created_at: nowIsoCore(),
        };
        await edgeQuery(`UPDATE prenotazioni SET recensione = $1::jsonb, updated_at = $2::timestamptz WHERE id::text = $3`, [
          JSON.stringify(rec),
          nowIsoCore(),
          p.id,
        ]);
        await notifyEdge(String(p.owner_id), `Nuova recensione (${voto}★)`, `${user.name} ha recensito «${p.annuncio_titolo}».`, "/dashboard");
        return jsonRes(rec);
      }
    }

    if (method === "GET" && (path === "/interventi" || path === "/interventi/mine")) {
      const user = await getAuthedUser(req, url);
      if (!user || user.role !== "azienda" || !isNeonConfiguredCore()) return jsonRes([]);
      try {
        const { rows } = await edgeQuery(
          `SELECT * FROM interventi WHERE user_id::text = $1 ORDER BY created_at DESC LIMIT 300`,
          [user.id]
        );
        return jsonRes(rows.map((r: any) => mapInterventoRow(r)).filter(Boolean));
      } catch {
        return jsonRes([]);
      }
    }

    if (method === "POST" && path === "/interventi") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const azRaw = await ensureRealAziendaRowForUserEdge(user);
      const az = azRaw ? mapAziendaRow(azRaw, false) : null;
      if (!az) return jsonRes({ detail: "Profilo azienda non trovato" }, 404);
      if (az.suspended) return jsonRes({ detail: "Profilo azienda sospeso o non attivo" }, 403);
      const body = await readJsonBody(req);
      const titolo = String(body.titolo || "").trim();
      if (!titolo) return jsonRes({ detail: "Il titolo è obbligatorio" }, 400);
      const statoRaw = body.stato;
      const stato = ["pianificato", "in_corso", "completato"].includes(statoRaw) ? statoRaw : "pianificato";
      const importoVal = body.importo != null && body.importo !== "" ? Number(body.importo) : null;
      const doc = {
        id: newUuidOrHex(),
        user_id: user.id,
        titolo,
        cliente: String(body.cliente || "").trim() || null,
        indirizzo: String(body.indirizzo || "").trim() || null,
        data: String(body.data || "").trim() || null,
        importo: importoVal !== null && Number.isFinite(importoVal) ? importoVal : null,
        note: String(body.note || "").trim() || null,
        stato,
        created_at: nowIsoCore(),
      };
      const inserted = await edgeQuery(
        `INSERT INTO interventi (id, user_id, titolo, cliente, indirizzo, data, importo, note, stato, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz) RETURNING *`,
        [doc.id, doc.user_id, doc.titolo, doc.cliente, doc.indirizzo, doc.data, doc.importo, doc.note, doc.stato, doc.created_at]
      );
      return jsonRes(mapInterventoRow(inserted.rows[0]));
    }

    const intervStatoMatch = path.match(/^\/interventi\/([^/]+)\/stato$/);
    if ((method === "PATCH" || method === "PUT") && intervStatoMatch) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const body = await readJsonBody(req);
      const stato = body.stato;
      if (!["pianificato", "in_corso", "completato"].includes(stato)) {
        return jsonRes({ detail: "Stato non valido" }, 400);
      }
      const upd = await edgeQuery(
        `UPDATE interventi SET stato = $1 WHERE id::text = $2 AND user_id::text = $3 RETURNING id, stato`,
        [stato, decodeURIComponent(intervStatoMatch[1]), user.id]
      );
      if (!upd.rows[0]) return jsonRes({ detail: "Intervento non trovato" }, 404);
      return jsonRes({ ok: true, stato });
    }

    const intervIdMatch = path.match(/^\/interventi\/([^/]+)$/);
    if ((method === "PATCH" || method === "PUT") && intervIdMatch) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const id = decodeURIComponent(intervIdMatch[1]);
      const body = await readJsonBody(req);
      const { rows: curRows } = await edgeQuery(
        `SELECT * FROM interventi WHERE id::text = $1 AND user_id::text = $2 LIMIT 1`,
        [id, user.id]
      );
      const cur = curRows[0];
      if (!cur) return jsonRes({ detail: "Intervento non trovato" }, 404);
      const titolo = body.titolo !== undefined ? String(body.titolo || "").trim() : cur.titolo;
      if (!titolo) return jsonRes({ detail: "Il titolo è obbligatorio" }, 400);
      const stato = body.stato !== undefined ? body.stato : cur.stato;
      if (!["pianificato", "in_corso", "completato"].includes(stato)) {
        return jsonRes({ detail: "Stato non valido" }, 400);
      }
      const cliente = body.cliente !== undefined ? String(body.cliente || "").trim() || null : cur.cliente;
      const indirizzo = body.indirizzo !== undefined ? String(body.indirizzo || "").trim() || null : cur.indirizzo;
      const dataField = body.data !== undefined ? String(body.data || "").trim() || null : cur.data;
      const note = body.note !== undefined ? String(body.note || "").trim() || null : cur.note;
      let importo = cur.importo;
      if (body.importo !== undefined) {
        if (body.importo === null || body.importo === "") {
          importo = null;
        } else {
          const parsed = Number(body.importo);
          importo = Number.isFinite(parsed) ? parsed : null;
        }
      }
      const upd = await edgeQuery(
        `UPDATE interventi
         SET titolo = $1, cliente = $2, indirizzo = $3, data = $4, importo = $5, note = $6, stato = $7
         WHERE id::text = $8 AND user_id::text = $9
         RETURNING *`,
        [titolo, cliente, indirizzo, dataField, importo, note, stato, id, user.id]
      );
      return jsonRes(mapInterventoRow(upd.rows[0]));
    }

    if (method === "DELETE" && intervIdMatch) {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (user.role !== "azienda") return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);
      const del = await edgeQuery(
        `DELETE FROM interventi WHERE id::text = $1 AND user_id::text = $2 RETURNING id`,
        [decodeURIComponent(intervIdMatch[1]), user.id]
      );
      if (!del.rows[0]) return jsonRes({ detail: "Intervento non trovato" }, 404);
      return jsonRes({ ok: true });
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

    // Mini-negozi (privati & artigiani)
    if (path === "/negozio/me") {
      const user = await getAuthedUser(req, url);
      if (!user) return jsonRes({ detail: "Non autenticato" }, 401);
      if (!["privato", "azienda", "admin"].includes(user.role)) return jsonRes({ detail: "Permesso negato" }, 403);
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Database Neon non configurato sul server." }, 503);

      if (method === "GET") {
        const { rows } = await edgeQuery(`SELECT * FROM negozi WHERE owner_id::text = $1 LIMIT 1`, [user.id]);
        return jsonRes({ negozio: rows[0] ? mapNegozioRow(rows[0], false) : null });
      }

      if (method === "PUT") {
        const b = await readJsonBody(req);
        const nome = String(b.nome || "").trim().slice(0, 80);
        if (nome.length < 2) {
          return jsonRes({ detail: "Inserisci un nome negozio valido (almeno 2 caratteri)." }, 400);
        }
        const bio = String(b.bio || "").trim().slice(0, 1000);
        const citta = String(b.citta || "").trim().slice(0, 80);
        const provincia = String(b.provincia || "").trim().toUpperCase().slice(0, 10);
        const tipoVenditore = normalizeTipoVenditoreCore(b.tipo_venditore);
        const telefono = String(b.telefono || "").trim().slice(0, 40);
        const emailContatto = String(b.email_contatto || "").trim().toLowerCase().slice(0, 120);
        if (emailContatto && !isValidOptionalEmailCore(emailContatto)) {
          return jsonRes({ detail: "Indirizzo email non valido." }, 400);
        }
        const attivo = b.attivo !== undefined ? Boolean(b.attivo) : true;
        const hasRitiroMano = b.ritiro_mano !== undefined;
        const hasSpedizione = b.spedizione !== undefined;
        const hasRagioneSociale = b.ragione_sociale !== undefined;
        const hasAziendaId = b.azienda_id !== undefined;
        const ritiroManoInput = Boolean(b.ritiro_mano);
        const spedizioneInput = Boolean(b.spedizione);
        const ragioneSocialeInput = String(b.ragione_sociale || "").trim().slice(0, 120);
        const aziendaIdCheck = normalizeOptionalAziendaIdCore(b.azienda_id);
        if (hasAziendaId && !aziendaIdCheck.ok) {
          return jsonRes({ detail: "ID o link scheda aziendale non valido." }, 400);
        }

        let nextLogoUrl: string | null = null;
        if (b.logo_url !== undefined && b.logo_url !== null && String(b.logo_url).trim() !== "") {
          const rawStr = String(b.logo_url).trim();
          if (rawStr.startsWith("data:")) {
            const parsed = parseImageDataUrlCore(rawStr);
            if (!parsed) {
              return jsonRes({ detail: "Formato logo non valido (usa JPG, PNG o WebP)." }, 400);
            }
            nextLogoUrl = await externalizeImageDataUrlEdge(
              rawStr,
              `negozi/${user.id}`,
              user.id,
              "logo.webp"
            );
          } else {
            const safeUrl = sanitizeShopLogoUrlCore(rawStr);
            if (!safeUrl) {
              return jsonRes({ detail: "URL logo non valido." }, 400);
            }
            nextLogoUrl = safeUrl;
          }
        }

        const existingRes = await edgeQuery(`SELECT * FROM negozi WHERE owner_id::text = $1 LIMIT 1`, [user.id]);
        const existing = existingRes.rows[0] || null;
        const requestedSlug = b.slug ? slugifyNegozioName(b.slug) : slugifyNegozioName(nome);
        let finalSlug = existing && !b.slug && existing.slug ? String(existing.slug) : requestedSlug;
        if (!(existing && !b.slug && existing.slug)) {
          for (let attempt = 0; attempt < 15; attempt++) {
            const candidate = attempt === 0 ? requestedSlug : `${requestedSlug}-${attempt + 1}`;
            const clash = await edgeQuery(`SELECT owner_id FROM negozi WHERE LOWER(slug) = LOWER($1) LIMIT 1`, [candidate]);
            if (!clash.rows[0] || String(clash.rows[0].owner_id) === String(user.id)) {
              finalSlug = candidate;
              break;
            }
            if (attempt === 14) {
              finalSlug = `${requestedSlug}-${newUuidOrHex().slice(0, 6)}`;
            }
          }
        }

        const finalLogo = b.logo_url === undefined ? (existing?.logo_url ?? null) : nextLogoUrl;
        const finalRitiroMano = hasRitiroMano ? ritiroManoInput : (existing ? existing.ritiro_mano !== false : true);
        const finalSpedizione = hasSpedizione ? spedizioneInput : Boolean(existing?.spedizione);
        const finalRagioneSociale = hasRagioneSociale ? ragioneSocialeInput : String(existing?.ragione_sociale || "");
        const finalAziendaId = hasAziendaId ? aziendaIdCheck.value : String(existing?.azienda_id || "");
        const isMissingColErr = (err: any) => {
          const code = String(err?.code || err?.pgCode || err?.sourceError?.code || "").toUpperCase();
          const msg = String(err?.message || "").toLowerCase();
          return code === "42703" || (msg.includes("column") && msg.includes("does not exist"));
        };
        const now = nowIsoCore();
        const loadNegozioCols = async (): Promise<Set<string>> => {
          try {
            const colRes = await edgeQuery(
              `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'negozi'`
            );
            return new Set((colRes.rows || []).map((r: any) => String(r?.column_name || "").toLowerCase()).filter(Boolean));
          } catch {
            return new Set<string>();
          }
        };
        const execNegozioSave = async (cols: Set<string>, isUpdate: boolean) => {
          const has = (col: string) => cols.size === 0 || cols.has(col);
          if (isUpdate) {
            const entries: Array<[string, string, unknown]> = [
              ["slug", "", finalSlug],
              ["nome", "", nome],
              ["bio", "", bio],
              ["logo_url", "", finalLogo],
              ["citta", "", citta],
              ["provincia", "", provincia],
              ["tipo_venditore", "", tipoVenditore],
              ["telefono", "", telefono],
              ["email_contatto", "", emailContatto],
              ["attivo", "", attivo],
            ];
            if (has("ritiro_mano")) entries.push(["ritiro_mano", "", finalRitiroMano]);
            if (has("spedizione")) entries.push(["spedizione", "", finalSpedizione]);
            if (has("ragione_sociale")) entries.push(["ragione_sociale", "", finalRagioneSociale]);
            if (has("azienda_id")) entries.push(["azienda_id", "", finalAziendaId]);
            if (has("updated_at")) entries.push(["updated_at", "::timestamptz", now]);
            const setSql = entries.map(([col, cast], i) => `${col} = $${i + 1}${cast}`).join(", ");
            const params = [...entries.map(([, , val]) => val), user.id];
            const { rows } = await edgeQuery(
              `UPDATE negozi SET ${setSql} WHERE owner_id::text = $${entries.length + 1} RETURNING *`,
              params
            );
            return rows[0];
          }
          const entries: Array<[string, string, unknown]> = [
            ["id", "", newUuidOrHex()],
            ["owner_id", "", user.id],
            ["slug", "", finalSlug],
            ["nome", "", nome],
            ["bio", "", bio],
            ["logo_url", "", finalLogo],
            ["citta", "", citta],
            ["provincia", "", provincia],
            ["tipo_venditore", "", tipoVenditore],
            ["telefono", "", telefono],
            ["email_contatto", "", emailContatto],
            ["attivo", "", attivo],
          ];
          if (has("ritiro_mano")) entries.push(["ritiro_mano", "", finalRitiroMano]);
          if (has("spedizione")) entries.push(["spedizione", "", finalSpedizione]);
          if (has("ragione_sociale")) entries.push(["ragione_sociale", "", finalRagioneSociale]);
          if (has("azienda_id")) entries.push(["azienda_id", "", finalAziendaId]);
          if (has("created_at")) entries.push(["created_at", "::timestamptz", now]);
          if (has("updated_at")) entries.push(["updated_at", "::timestamptz", now]);
          const colSql = entries.map(([col]) => col).join(", ");
          const valSql = entries.map(([, cast], i) => `$${i + 1}${cast}`).join(", ");
          const { rows } = await edgeQuery(
            `INSERT INTO negozi (${colSql}) VALUES (${valSql}) RETURNING *`,
            entries.map(([, , val]) => val)
          );
          return rows[0];
        };

        const isUpdate = Boolean(existing);
        let negozioCols = await loadNegozioCols();
        let savedRow: any = null;
        try {
          savedRow = await execNegozioSave(negozioCols, isUpdate);
        } catch (saveErr: any) {
          if (!isMissingColErr(saveErr)) throw saveErr;
          await ensureNeonSchemaEdge(true).catch(() => {});
          negozioCols = await loadNegozioCols();
          if (negozioCols.size === 0) {
            negozioCols = new Set([
              "id", "owner_id", "slug", "nome", "bio", "logo_url", "citta",
              "provincia", "tipo_venditore", "telefono", "email_contatto", "attivo",
            ]);
          }
          savedRow = await execNegozioSave(negozioCols, isUpdate);
        }
        return jsonRes({ negozio: mapNegozioRow(savedRow, false) }, isUpdate ? 200 : 201);
      }
    }

    const negozioPublicMatch = path.match(/^\/negozi\/([^/]+)$/);
    if (negozioPublicMatch && method === "GET") {
      if (!isNeonConfiguredCore()) return jsonRes({ detail: "Negozio non trovato." }, 404);
      const slug = decodeURIComponent(negozioPublicMatch[1] || "").trim().toLowerCase();
      if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
        return jsonRes({ detail: "Negozio non trovato." }, 404);
      }
      const shopRes = await edgeQuery(
        `SELECT * FROM negozi WHERE LOWER(slug) = $1 AND COALESCE(attivo, TRUE) = TRUE LIMIT 1`,
        [slug]
      );
      const shop = shopRes.rows[0];
      if (!shop) return jsonRes({ detail: "Negozio non trovato." }, 404);
      const schemaMeta = await getEdgeSchemaMeta().catch(() => null);
      const mercOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "mercatino", "m");
      const azOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "aziende");
      const shopOwnerId = String(shop.owner_id || "");
      const shopMeta = {
        slug: String(shop.slug || ""),
        nome: String(shop.nome || ""),
        logoUrl: sanitizeShopLogoUrlCore(shop.logo_url),
        tipoVenditore: normalizeTipoVenditoreCore(shop.tipo_venditore),
        citta: String(shop.citta || ""),
        provincia: String(shop.provincia || ""),
      };

      let ownerAziendaIds: string[] = [];
      let ownerAziendaEmails: string[] = [];
      if (shopOwnerId) {
        try {
          const azRes = await edgeQuery(
            `SELECT id::text AS id, LOWER(BTRIM(COALESCE(email, ''))) AS email
             FROM aziende
             WHERE owner_id::text = $1
               AND COALESCE(suspended, FALSE) = FALSE
               AND COALESCE(attivo, TRUE) = TRUE`,
            [shopOwnerId]
          );
          ownerAziendaIds = Array.from(
            new Set(azRes.rows.map((r: any) => String(r?.id || "").trim()).filter(Boolean))
          );
          ownerAziendaEmails = Array.from(
            new Set(azRes.rows.map((r: any) => String(r?.email || "").trim().toLowerCase()).filter(Boolean))
          );
        } catch {
          ownerAziendaIds = [];
          ownerAziendaEmails = [];
        }
      }

      const runShopMercQuery = (orderExpr: string) =>
        edgeQuery(
          `SELECT m.*,
                  COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), $2, '')::text AS telefono_whatsapp,
                  COALESCE(NULLIF(BTRIM(m.email_contatto), ''), $3, '')::text AS email_contatto,
                  COALESCE(NULLIF(BTRIM(m.email_contatto), ''), $3, '')::text AS azienda_email,
                  $4::text AS negozio_slug,
                  $5::text AS negozio_nome,
                  $6::text AS negozio_logo_url,
                  $7::text AS negozio_tipo_venditore,
                  $8::text AS negozio_citta,
                  $9::text AS negozio_provincia
           FROM mercatino m
           WHERE (
             m.owner_id::text = $1
             OR (cardinality($10::text[]) > 0 AND m.azienda_id::text = ANY($10::text[]))
           )
             AND COALESCE(m.attivo, TRUE) = TRUE
             AND COALESCE(m.disponibile, TRUE) = TRUE
             AND COALESCE(m.venduto, FALSE) = FALSE
           ORDER BY ${orderExpr} DESC
           LIMIT 200`,
          [
            shopOwnerId,
            String(shop.telefono || ""),
            String(shop.email_contatto || ""),
            shopMeta.slug,
            shopMeta.nome,
            shopMeta.logoUrl,
            shopMeta.tipoVenditore,
            shopMeta.citta,
            shopMeta.provincia,
            ownerAziendaIds,
          ]
        );
      let prodRows: any[] = [];
      try {
        const shopMercRes = await runShopMercQuery(mercOrderCreated);
        prodRows = shopMercRes.rows;
      } catch (shopMercErr: any) {
        const code = String(shopMercErr?.code || shopMercErr?.pgCode || shopMercErr?.sourceError?.code || "").toUpperCase();
        const msg = String(shopMercErr?.message || "").toLowerCase();
        if (code === "42703" || (msg.includes("column") && msg.includes("does not exist"))) {
          const fallbackRes = await runShopMercQuery("m.id");
          prodRows = fallbackRes.rows;
        } else {
          throw shopMercErr;
        }
      }
      const mercItems = prodRows.map((r: any) => mapMercatinoRow(r, true));

      let pmItems: any[] = [];
      if (ownerAziendaIds.length > 0 || ownerAziendaEmails.length > 0) {
        try {
          const { rows: pmRows } = await edgeQuery(
            `SELECT
               pm.id, pm.titolo, pm.descrizione, pm.categoria, pm.sottocategoria,
               pm.categoria_id, pm.categoria_slug, pm.categoria_path,
               pm.condizione, pm.stato_prodotto, pm.prezzo, COALESCE(pm.iva_inclusa, FALSE) AS iva_inclusa,
               pm.disponibilita, pm.immagine_url, pm.creato_il,
               a.nome_ditta, COALESCE(a.email, az.email, '') AS azienda_email, a.citta,
               COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
               COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '') AS azienda_nome,
               az.telefono AS azienda_telefono,
               az.whatsapp AS azienda_whatsapp,
               az.zone AS azienda_zone,
               COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
               COALESCE(az.rating, 0) AS rating,
               COALESCE(az.recensioni_count, 0) AS recensioni
             FROM prodotti_marketplace pm
             LEFT JOIN artigiani a ON a.id = pm.artigiano_id
             LEFT JOIN LATERAL (
               SELECT id, nome, email, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count, suspended
               FROM aziende
               WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                  OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
               ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, ${azOrderCreated} DESC
               LIMIT 1
             ) az ON TRUE
             WHERE COALESCE(pm.disponibilita, TRUE) = TRUE
               AND COALESCE(az.suspended, FALSE) = FALSE
               AND (
                 (cardinality($1::text[]) > 0 AND pm.azienda_id::text = ANY($1::text[]))
                 OR (cardinality($1::text[]) > 0 AND az.id::text = ANY($1::text[]))
                 OR (cardinality($2::text[]) > 0 AND a.email IS NOT NULL AND LOWER(BTRIM(a.email)) = ANY($2::text[]))
               )
             ORDER BY pm.creato_il DESC
             LIMIT 200`,
            [ownerAziendaIds, ownerAziendaEmails]
          );
          pmItems = pmRows
            .map((r: any) => {
              const mapped = mapProdottoMarketplaceRow({
                ...r,
                citta: r.citta || (Array.isArray(r.azienda_zone) ? r.azienda_zone[0] : ""),
              });
              if (!mapped) return null;
              return {
                ...mapped,
                negozio_slug: shopMeta.slug || null,
                negozio_nome: shopMeta.nome || null,
                negozio_logo_url: shopMeta.logoUrl || null,
                negozio_tipo_venditore: shopMeta.tipoVenditore,
                negozio_citta: shopMeta.citta || null,
                negozio_provincia: shopMeta.provincia || null,
              };
            })
            .filter(Boolean);
        } catch {
          pmItems = [];
        }
      }

      const seenIds = new Set<string>();
      const prodotti = [...mercItems, ...pmItems]
        .filter((item) => {
          const k = String(item?.id || "");
          if (!k || seenIds.has(k)) return false;
          seenIds.add(k);
          return true;
        })
        .sort((a, b) => String(b?.created_at || "").localeCompare(String(a?.created_at || "")));

      const reqLangShop = resolveRequestTranslationLang({
        queryLang: url.searchParams.get("lang") ?? url.searchParams.get("locale"),
        headerLang: req.headers.get("x-lang"),
        cookieHeader: req.headers.get("cookie"),
      });
      const localizedProdotti = await localizeListingItemsForRead(prodotti as any[], reqLangShop, edgeQuery);

      return jsonRes({
        negozio: mapNegozioRow(shop, false),
        prodotti: localizedProdotti,
      });
    }

    return jsonRes({ detail: "Endpoint API non trovato" }, 404);
  } catch (err: any) {
    const status = isNeonQuotaErrorCore(err)
      ? 402
      : Number(err?.status || err?.statusCode || 0) || 500;
    return jsonRes(
      { detail: sanitizePgError(err, err?.message || "Errore interno del server su Cloudflare Pages.") },
      status
    );
  }
}
