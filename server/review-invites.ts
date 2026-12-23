import crypto from "node:crypto";
import {
  mapAziendaRow,
  mapCompanyReviewRow,
  mapProfiloToAziendaFallback,
  newUuidOrHex,
  sanitizePgError,
} from "./neon-core.ts";

export type ReviewInviteQueryFn = (
  text: string,
  params?: any[]
) => Promise<{ rows: any[]; rowCount?: number | null }>;

export interface ReviewInviteHttpResult {
  status: number;
  body: Record<string, any>;
}

const VALID_LOCALES = new Set(["it", "es", "en", "pt", "fr", "de"]);
const TOKEN_FORMAT_RE = /^[A-Za-z0-9_-]{16,128}$/;

export const PUBLIC_SITE_ORIGIN = "https://casalavoropro.com";

const FORBIDDEN_PUBLIC_HOST_RE = /(?:^|\.)pages\.dev$|(?:^|\.)run\.app$|^localhost$|^127\.0\.0\.1$|^0\.0\.0\.0$/i;

/**
 * Risolve sempre il dominio pubblico canonico (es. https://casalavoropro.com) per i link d'invito
 * e i messaggi WhatsApp. Scarta qualsiasi host preview/temporaneo come *.pages.dev, *.run.app o localhost.
 */
export function resolveCanonicalPublicOrigin(rawOrigin?: string | null): string {
  const envOrigin =
    typeof process !== "undefined" && process?.env
      ? String(process.env.PUBLIC_SITE_URL || process.env.CANONICAL_SITE_URL || "").trim()
      : "";
  const candidates = [envOrigin, String(rawOrigin || "").trim()];
  for (const cand of candidates) {
    if (!cand) continue;
    try {
      const parsed = new URL(cand);
      if (parsed.protocol !== "https:") continue;
      if (FORBIDDEN_PUBLIC_HOST_RE.test(parsed.hostname)) continue;
      return parsed.origin;
    } catch {
      continue;
    }
  }
  return PUBLIC_SITE_ORIGIN;
}

function replacePreviewHostsInText(raw: string): string {
  return String(raw || "").replace(/https?:\/\/[a-z0-9.-]*pages\.dev/gi, PUBLIC_SITE_ORIGIN);
}

// In-memory burst rate limiter (complements DB-backed rate limit in review_invite_submissions)
const burstHits = new Map<string, number[]>();
const BURST_WINDOW_MS = 60_000;
const BURST_MAX_PER_IP = 12;

function checkBurstLimit(ipKey: string): boolean {
  const now = Date.now();
  const prev = (burstHits.get(ipKey) || []).filter((ts) => now - ts < BURST_WINDOW_MS);
  if (prev.length >= BURST_MAX_PER_IP) {
    burstHits.set(ipKey, prev);
    return false;
  }
  prev.push(now);
  burstHits.set(ipKey, prev);
  if (burstHits.size > 2000) {
    for (const [k, list] of burstHits.entries()) {
      const alive = list.filter((ts) => now - ts < BURST_WINDOW_MS);
      if (alive.length === 0) burstHits.delete(k);
      else burstHits.set(k, alive);
    }
  }
  return true;
}

export function normalizeInviteLocale(raw: unknown): "it" | "es" | "en" | "pt" | "fr" | "de" {
  const s = String(raw || "").trim().toLowerCase().slice(0, 2);
  if (VALID_LOCALES.has(s)) return s as "it" | "es" | "en" | "pt" | "fr" | "de";
  return "it";
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(String(rawToken || "").trim()).digest("hex");
}

export function hashClientIp(rawIp: string): string {
  const clean = String(rawIp || "").trim().slice(0, 100);
  if (!clean) return "";
  const dayBucket = new Date().toISOString().slice(0, 10);
  return crypto.createHash("sha256").update(`clpro-rev:${dayBucket}:${clean}`).digest("hex").slice(0, 32);
}

export function generateInviteToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function buildReviewInviteUrl(token: string, locale: string, origin?: string | null): string {
  const safeOrigin = resolveCanonicalPublicOrigin(origin);
  const loc = normalizeInviteLocale(locale);
  const prefix = loc === "it" ? "" : `/${loc}`;
  return `${safeOrigin}${prefix}/recensione/${encodeURIComponent(token)}`;
}

export function buildReviewInviteWhatsAppMessage(params: {
  companyName: string;
  recipientName?: string | null;
  reviewUrl: string;
  locale?: string;
}): string {
  const company = String(params.companyName || "CasaLavoroPRO").trim();
  const recipient = String(params.recipientName || "").trim();
  const url = replacePreviewHostsInText(params.reviewUrl);
  const loc = normalizeInviteLocale(params.locale);

  const greet = (base: string, named: string) => (recipient ? named : base);

  switch (loc) {
    case "es":
      return [
        greet("Hola,", `Hola ${recipient},`),
        `Gracias por elegir ${company} en CasaLavoroPRO.`,
        "¿Podrías dejarnos una breve reseña (sin registro)? Solo tarda 20 segundos:",
        url,
      ].join("\n\n");
    case "en":
      return [
        greet("Hi,", `Hi ${recipient},`),
        `Thank you for choosing ${company} on CasaLavoroPRO.`,
        "Could you leave a quick rating (no sign-up needed)? It takes 20 seconds:",
        url,
      ].join("\n\n");
    case "pt":
      return [
        greet("Olá,", `Olá ${recipient},`),
        `Obrigado por escolher ${company} no CasaLavoroPRO.`,
        "Pode deixar uma breve avaliação (sem registo)? Demora apenas 20 segundos:",
        url,
      ].join("\n\n");
    case "fr":
      return [
        greet("Bonjour,", `Bonjour ${recipient},`),
        `Merci d'avoir choisi ${company} sur CasaLavoroPRO.`,
        "Pourriez-vous laisser un avis rapide (sans inscription) ? Cela prend 20 secondes :",
        url,
      ].join("\n\n");
    case "de":
      return [
        greet("Hallo,", `Hallo ${recipient},`),
        `Vielen Dank, dass Sie ${company} über CasaLavoroPRO gewählt haben.`,
        "Könnten Sie eine kurze Bewertung abgeben (ohne Registrierung)? Dauert nur 20 Sekunden:",
        url,
      ].join("\n\n");
    default:
      return [
        greet("Ciao,", `Ciao ${recipient},`),
        `Grazie per aver scelto ${company} su CasaLavoroPRO.`,
        "Ti va di lasciarci una breve valutazione (senza registrazione)? Bastano 20 secondi:",
        url,
      ].join("\n\n");
  }
}

export function normalizeWhatsAppDigits(rawPhone: unknown): string | null {
  const raw = String(rawPhone ?? "").trim();
  if (!raw) return null;
  let cleaned = raw.replace(/[\s().\-/]+/g, "");
  if (cleaned.startsWith("+")) cleaned = cleaned.slice(1);
  else if (cleaned.startsWith("00")) cleaned = cleaned.slice(2);
  const digits = cleaned.replace(/\D/g, "");
  if (!digits || /^0+$/.test(digits)) return null;
  let normalized = digits;
  if (!normalized.startsWith("39")) {
    if (normalized.startsWith("3") && normalized.length >= 9 && normalized.length <= 10) {
      normalized = `39${normalized}`;
    } else if (normalized.startsWith("0") && normalized.length >= 6 && normalized.length <= 11) {
      normalized = `39${normalized}`;
    }
  }
  if (normalized.length < 8 || normalized.length > 15) return null;
  return normalized;
}

export function buildReviewInviteWhatsAppUrl(message: string, phone?: unknown): string {
  const digits = normalizeWhatsAppDigits(phone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

interface ReviewInvitesSchemaInfo {
  exists: boolean;
  schemaLoaded: boolean;
  columns: Set<string>;
  idIsBigint: boolean;
  idIsUuid: boolean;
  companyIdCol: "company_id" | "azienda_id";
  companyIdIsBigint: boolean;
  companyIdIsUuid: boolean;
  submissionsExists: boolean;
  submissionsColumns: Set<string>;
  submissionsInviteIdIsBigint: boolean;
  submissionsInviteIdIsUuid: boolean;
  submissionsCompanyIdCol: "company_id" | "azienda_id" | null;
  submissionsCompanyIdIsBigint: boolean;
  submissionsCompanyIdIsUuid: boolean;
}

const UUID_FORMAT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseNumericCompanyId(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  if (/^\d+$/.test(s)) return s;
  if (s.startsWith("profilo-") && /^\d+$/.test(s.slice("profilo-".length))) {
    return s.slice("profilo-".length);
  }
  return null;
}

function isPgIntegerType(dtype: string): boolean {
  return dtype === "bigint" || dtype === "integer" || dtype === "smallint";
}

function getPgCastForColumn(isBigint: boolean, isUuid: boolean): string {
  if (isBigint) return "::bigint";
  if (isUuid) return "::uuid";
  return "";
}

function resolveIdParamCast(
  rawVal: string,
  isBigint: boolean,
  isUuid: boolean,
  schemaLoaded: boolean
): string {
  if (schemaLoaded) {
    return getPgCastForColumn(isBigint, isUuid);
  }
  if (/^\d+$/.test(rawVal)) return "::bigint";
  if (UUID_FORMAT_RE.test(rawVal)) return "::uuid";
  return "";
}

function isCompanyIdBigintSyntaxError(err: any): boolean {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return code === "22P02" && msg.includes("bigint");
}

async function inspectReviewInviteTables(
  queryFn: ReviewInviteQueryFn
): Promise<ReviewInvitesSchemaInfo> {
  try {
    const res = await queryFn(
      `SELECT table_name, column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('review_invites', 'review_invite_submissions')`
    );
    const invCols = new Map<string, string>();
    const subCols = new Map<string, string>();
    for (const r of res.rows || []) {
      const tbl = String(r.table_name || "").toLowerCase();
      const col = String(r.column_name || "").toLowerCase();
      const dtype = String(r.data_type || "").toLowerCase();
      if (tbl === "review_invites") invCols.set(col, dtype);
      if (tbl === "review_invite_submissions") subCols.set(col, dtype);
    }

    const exists = invCols.size > 0;
    const invIdType = invCols.get("id") || "";
    const idIsBigint = isPgIntegerType(invIdType);
    const idIsUuid = invIdType === "uuid";

    const hasCompanyId = invCols.has("company_id");
    const hasAziendaId = invCols.has("azienda_id");
    const companyIdCol: "company_id" | "azienda_id" = hasCompanyId || !hasAziendaId ? "company_id" : "azienda_id";
    const companyIdType = invCols.get(companyIdCol) || "uuid";
    const companyIdIsBigint = isPgIntegerType(companyIdType);
    const companyIdIsUuid = companyIdType === "uuid";

    const subExists = subCols.size > 0;
    const subInviteIdType = subCols.get("invite_id") || invIdType;
    const subInviteIdIsBigint = isPgIntegerType(subInviteIdType);
    const subInviteIdIsUuid = subInviteIdType === "uuid";

    const subCompanyIdCol: "company_id" | "azienda_id" | null = subCols.has("company_id")
      ? "company_id"
      : subCols.has("azienda_id")
        ? "azienda_id"
        : null;
    const subCompanyIdType = subCompanyIdCol ? subCols.get(subCompanyIdCol) || "uuid" : "";
    const subCompanyIdIsBigint = isPgIntegerType(subCompanyIdType);
    const subCompanyIdIsUuid = subCompanyIdType === "uuid";

    return {
      exists,
      schemaLoaded: exists,
      columns: new Set(invCols.keys()),
      idIsBigint,
      idIsUuid,
      companyIdCol,
      companyIdIsBigint,
      companyIdIsUuid,
      submissionsExists: subExists,
      submissionsColumns: new Set(subCols.keys()),
      submissionsInviteIdIsBigint: subInviteIdIsBigint,
      submissionsInviteIdIsUuid: subInviteIdIsUuid,
      submissionsCompanyIdCol: subCompanyIdCol,
      submissionsCompanyIdIsBigint: subCompanyIdIsBigint,
      submissionsCompanyIdIsUuid: subCompanyIdIsUuid,
    };
  } catch {
    return {
      exists: true,
      schemaLoaded: false,
      columns: new Set([
        "id",
        "token_hash",
        "token_hint",
        "company_id",
        "recipient_name",
        "label",
        "locale",
        "consent_verified",
        "max_uses",
        "uses_count",
        "status",
        "expires_at",
        "last_used_at",
        "created_by",
        "created_at",
        "updated_at",
      ]),
      idIsBigint: false,
      idIsUuid: false,
      companyIdCol: "company_id",
      companyIdIsBigint: false,
      companyIdIsUuid: true,
      submissionsExists: true,
      submissionsColumns: new Set(["id", "invite_id", "company_id", "review_id", "ip_hash", "created_at"]),
      submissionsInviteIdIsBigint: false,
      submissionsInviteIdIsUuid: false,
      submissionsCompanyIdCol: "company_id",
      submissionsCompanyIdIsBigint: false,
      submissionsCompanyIdIsUuid: true,
    };
  }
}

function buildAdminSelectColumns(schema: ReviewInvitesSchemaInfo): string {
  const cols: string[] = ["id", `${schema.companyIdCol} AS company_id`];
  for (const opt of [
    "token_hint",
    "azienda_nome",
    "recipient_name",
    "label",
    "locale",
    "consent_verified",
    "max_uses",
    "uses_count",
    "status",
    "expires_at",
    "last_used_at",
    "created_at",
  ]) {
    if (schema.columns.has(opt)) cols.push(opt);
  }
  return cols.join(", ");
}

function buildPublicSelectColumns(schema: ReviewInvitesSchemaInfo): string {
  const cols: string[] = ["id", `${schema.companyIdCol} AS company_id`];
  for (const opt of [
    "azienda_nome",
    "recipient_name",
    "locale",
    "consent_verified",
    "max_uses",
    "uses_count",
    "status",
    "expires_at",
  ]) {
    if (schema.columns.has(opt)) cols.push(opt);
  }
  return cols.join(", ");
}

async function ensureReviewInviteSchema(
  queryFn: ReviewInviteQueryFn
): Promise<ReviewInvitesSchemaInfo> {
  const info = await inspectReviewInviteTables(queryFn);
  // Se le tabelle esistono già su Neon non eseguiamo mai CREATE/ALTER/INDEX per non alterare lo schema verificato.
  if (info.exists && info.submissionsExists) {
    return info;
  }

  try {
    if (!info.exists) {
      await queryFn(
        `CREATE TABLE IF NOT EXISTS review_invites (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          token_hash TEXT NOT NULL UNIQUE,
          token_hint TEXT NOT NULL DEFAULT '',
          company_id UUID NOT NULL,
          recipient_name TEXT,
          label TEXT,
          locale TEXT NOT NULL DEFAULT 'it',
          consent_verified BOOLEAN NOT NULL DEFAULT TRUE,
          max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1 AND max_uses <= 100),
          uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'revoked', 'expired')),
          expires_at TIMESTAMPTZ NOT NULL,
          last_used_at TIMESTAMPTZ,
          created_by TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      );
      await queryFn(
        `CREATE INDEX IF NOT EXISTS idx_review_invites_company_status
         ON review_invites (company_id, status, created_at DESC)`
      );
      await queryFn(
        `CREATE INDEX IF NOT EXISTS idx_review_invites_token_hash
         ON review_invites (token_hash)`
      );
    }
    if (!info.submissionsExists) {
      await queryFn(
        `CREATE TABLE IF NOT EXISTS review_invite_submissions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          invite_id UUID NOT NULL REFERENCES review_invites(id) ON DELETE CASCADE,
          company_id UUID,
          review_id TEXT,
          ip_hash TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      );
      await queryFn(
        `CREATE INDEX IF NOT EXISTS idx_review_invite_submissions_invite
         ON review_invite_submissions (invite_id, created_at DESC)`
      );
      await queryFn(
        `CREATE INDEX IF NOT EXISTS idx_review_invite_submissions_ip
         ON review_invite_submissions (ip_hash, created_at DESC)`
      );
    }
    return await inspectReviewInviteTables(queryFn);
  } catch {
    return info;
  }
}

async function getCompanyReviewExtraFlags(queryFn: ReviewInviteQueryFn): Promise<{
  hasSource: boolean;
  hasInviteId: boolean;
  hasConsentVerified: boolean;
  isIntegerId: boolean;
  aziendaIdIsUuid: boolean;
  aziendaIdIsBigint: boolean;
  inviteIdIsUuid: boolean;
  inviteIdIsBigint: boolean;
}> {
  try {
    const res = await queryFn(
      `SELECT column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'company_reviews'
         AND column_name IN ('id', 'azienda_id', 'source', 'invite_id', 'consent_verified')`
    );
    const map = new Map<string, string>();
    for (const r of res.rows || []) {
      map.set(String(r.column_name).toLowerCase(), String(r.data_type).toLowerCase());
    }
    const idType = map.get("id") || "";
    const aziendaIdType = map.get("azienda_id") || "";
    const inviteIdType = map.get("invite_id") || "";
    return {
      hasSource: map.has("source"),
      hasInviteId: map.has("invite_id"),
      hasConsentVerified: map.has("consent_verified"),
      isIntegerId: isPgIntegerType(idType),
      aziendaIdIsUuid: aziendaIdType === "uuid",
      aziendaIdIsBigint: isPgIntegerType(aziendaIdType),
      inviteIdIsUuid: inviteIdType === "uuid",
      inviteIdIsBigint: isPgIntegerType(inviteIdType),
    };
  } catch {
    return {
      hasSource: false,
      hasInviteId: false,
      hasConsentVerified: false,
      isIntegerId: false,
      aziendaIdIsUuid: false,
      aziendaIdIsBigint: false,
      inviteIdIsUuid: false,
      inviteIdIsBigint: false,
    };
  }
}

const SAFE_RASTER_DATA_URL_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_STORAGE_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._\-/]*\.(?:webp|png|jpe?g|gif|avif|svg)$/i;

/**
 * Normalizza in modo sicuro un URL o percorso logo aziendale.
 * Accetta solo https/http validi, percorsi relativi sicuri (/...), chiavi storage (/api/files/...)
 * o data URL raster base64. Scarta schemi pericolosi (javascript:, data:image/svg+xml, vbscript:, ecc.).
 */
export function normalizePublicLogoUrl(raw: unknown): string | null {
  const val = String(raw ?? "").trim();
  if (!val || /[\u0000-\u001F\u007F]/.test(val)) return null;

  if (val.startsWith("data:")) {
    return SAFE_RASTER_DATA_URL_RE.test(val) ? val : null;
  }

  if (val.startsWith("/")) {
    // Blocca URL protocol-relative (es. //evil.com) e path traversal
    if (val.startsWith("//") || val.includes("..")) return null;
    return val;
  }

  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }

  // Rifiuta qualsiasi altro schema (javascript:, vbscript:, file:, ecc.)
  if (/^[a-z][a-z0-9+.-]*:/i.test(val)) return null;

  if (!val.includes("..") && SAFE_STORAGE_KEY_RE.test(val)) {
    return `/api/files/${val}`;
  }

  return null;
}

export function resolveSafeCompanyLogo(row: any, mapped?: any): string | null {
  const candidates: unknown[] = [
    row?.logo_url,
    row?.logo,
    row?.logoUrl,
    row?.image_url,
    row?.avatar_url,
    mapped?.logo_url,
    mapped?.logo,
  ];
  const fotoList = Array.isArray(mapped?.foto)
    ? mapped.foto
    : Array.isArray(row?.foto)
      ? row.foto
      : [];
  const firstFoto = fotoList[0];
  if (firstFoto && typeof firstFoto === "object") {
    candidates.push(firstFoto.path, firstFoto.url);
  } else if (typeof firstFoto === "string") {
    candidates.push(firstFoto);
  }

  for (const cand of candidates) {
    const safe = normalizePublicLogoUrl(cand);
    if (safe) return safe;
  }
  return null;
}

async function resolvePublicCompanyForReview(
  queryFn: ReviewInviteQueryFn,
  aziendaId: string
): Promise<{
  found: boolean;
  active: boolean;
  company: {
    id: string;
    nome: string;
    categorie: string[];
    zone: string[];
    logo: string | null;
    logo_url: string | null;
    is_verified: boolean;
    whatsapp: string | null;
    telefono: string | null;
  } | null;
}> {
  const cleanId = String(aziendaId || "").trim();
  if (!cleanId) return { found: false, active: false, company: null };

  const azRes = await queryFn(
    `SELECT id, nome, categorie, zone, logo_url, foto, is_verified, verificata, verified,
            whatsapp, telefono, suspended, attivo
     FROM aziende
     WHERE id::text = $1
     LIMIT 1`,
    [cleanId]
  );
  const az = azRes.rows?.[0];
  if (az) {
    const isActive = !Boolean(az.suspended) && az.attivo !== false;
    const mapped = mapAziendaRow(az, true);
    const safeLogo = resolveSafeCompanyLogo(az, mapped);
    return {
      found: true,
      active: isActive,
      company: mapped
        ? {
            id: String(mapped.id),
            nome: String(mapped.nome || ""),
            categorie: Array.isArray(mapped.categorie) ? mapped.categorie : [],
            zone: Array.isArray(mapped.zone) ? mapped.zone : [],
            logo: safeLogo,
            logo_url: safeLogo,
            is_verified: Boolean(mapped.is_verified),
            whatsapp: az.whatsapp ? String(az.whatsapp) : null,
            telefono: az.telefono ? String(az.telefono) : null,
          }
        : null,
    };
  }

  if (cleanId.startsWith("profilo-")) {
    const profId = cleanId.slice("profilo-".length).trim();
    if (profId) {
      // Prima prova a risolvere una riga reale in public.aziende collegata tramite owner_id
      const byOwnerRes = await queryFn(
        `SELECT id, nome, categorie, zone, logo_url, foto, is_verified, verificata, verified,
                whatsapp, telefono, suspended, attivo
         FROM aziende
         WHERE owner_id::text = $1
         LIMIT 1`,
        [profId]
      ).catch(() => ({ rows: [] }));
      const ownedAz = byOwnerRes.rows?.[0];
      if (ownedAz) {
        const isActive = !Boolean(ownedAz.suspended) && ownedAz.attivo !== false;
        const mapped = mapAziendaRow(ownedAz, true);
        const safeLogo = resolveSafeCompanyLogo(ownedAz, mapped);
        return {
          found: true,
          active: isActive,
          company: mapped
            ? {
                id: String(mapped.id),
                nome: String(mapped.nome || ""),
                categorie: Array.isArray(mapped.categorie) ? mapped.categorie : [],
                zone: Array.isArray(mapped.zone) ? mapped.zone : [],
                logo: safeLogo,
                logo_url: safeLogo,
                is_verified: Boolean(mapped.is_verified),
                whatsapp: ownedAz.whatsapp ? String(ownedAz.whatsapp) : null,
                telefono: ownedAz.telefono ? String(ownedAz.telefono) : null,
              }
            : null,
        };
      }

      const profRes = await queryFn(
        `SELECT id, email, name, role, telefono, avatar_url, suspended, created_at
         FROM profili
         WHERE id::text = $1 AND LOWER(COALESCE(role, '')) IN ('azienda', 'company')
         LIMIT 1`,
        [profId]
      );
      const prof = profRes.rows?.[0];
      if (prof) {
        const fallback = mapProfiloToAziendaFallback(prof);
        const safeLogo = resolveSafeCompanyLogo(prof, fallback);
        return {
          found: true,
          active: !Boolean(prof.suspended),
          company: fallback
            ? {
                id: String(fallback.id),
                nome: String(fallback.nome || ""),
                categorie: Array.isArray(fallback.categorie) ? fallback.categorie : [],
                zone: Array.isArray(fallback.zone) ? fallback.zone : [],
                logo: safeLogo,
                logo_url: safeLogo,
                is_verified: Boolean(fallback.is_verified),
                whatsapp: prof.telefono ? String(prof.telefono) : null,
                telefono: prof.telefono ? String(prof.telefono) : null,
              }
            : null,
        };
      }
    }
  }

  return { found: false, active: false, company: null };
}

function mapInviteAdminRow(row: any) {
  const expiresAt = row?.expires_at ? new Date(row.expires_at) : null;
  const isExpired = expiresAt ? expiresAt.getTime() <= Date.now() : false;
  let effectiveStatus = String(row?.status || "active");
  if (effectiveStatus === "active" && isExpired) {
    effectiveStatus = "expired";
  } else if (effectiveStatus === "active" && Number(row?.uses_count || 0) >= Number(row?.max_uses || 1)) {
    effectiveStatus = "used";
  }
  const companyId = String(row?.company_id ?? row?.azienda_id ?? "");
  return {
    id: String(row.id),
    token_hint: String(row.token_hint || ""),
    company_id: companyId,
    azienda_id: companyId,
    azienda_nome: row.azienda_nome ? String(row.azienda_nome) : null,
    recipient_name: row.recipient_name ? String(row.recipient_name) : null,
    label: row.label ? String(row.label) : null,
    locale: normalizeInviteLocale(row.locale),
    consent_verified: Boolean(row.consent_verified),
    max_uses: Number(row.max_uses || 1),
    uses_count: Number(row.uses_count || 0),
    status: effectiveStatus,
    expires_at: expiresAt ? expiresAt.toISOString() : null,
    last_used_at: row?.last_used_at ? new Date(row.last_used_at).toISOString() : null,
    created_at: row?.created_at ? new Date(row.created_at).toISOString() : null,
  };
}

export async function recomputeAziendaRatingSafe(
  queryFn: ReviewInviteQueryFn,
  aziendaId: string
): Promise<void> {
  const cleanId = String(aziendaId || "").trim();
  if (!cleanId) return;
  try {
    const aggRes = await queryFn(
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
    const totalCount = Number(aggRes.rows?.[0]?.total_count ?? 0);
    const totalSum = Number(aggRes.rows?.[0]?.total_sum ?? 0);
    const avg = totalCount > 0 ? Math.round((totalSum / totalCount) * 10) / 10 : 0;
    await queryFn(`UPDATE aziende SET rating = $1, recensioni_count = $2 WHERE id::text = $3`, [
      avg,
      totalCount,
      cleanId,
    ]);
  } catch {
    // non bloccare il salvataggio recensione se la tabella legacy recensioni manca
    try {
      const aggOnlyCr = await queryFn(
        `SELECT COUNT(*)::int AS total_count, COALESCE(SUM(rating)::float, 0) AS total_sum
         FROM company_reviews
         WHERE azienda_id::text = $1 AND COALESCE(is_active, TRUE) = TRUE`,
        [cleanId]
      );
      const totalCount = Number(aggOnlyCr.rows?.[0]?.total_count ?? 0);
      const totalSum = Number(aggOnlyCr.rows?.[0]?.total_sum ?? 0);
      const avg = totalCount > 0 ? Math.round((totalSum / totalCount) * 10) / 10 : 0;
      await queryFn(`UPDATE aziende SET rating = $1, recensioni_count = $2 WHERE id::text = $3`, [
        avg,
        totalCount,
        cleanId,
      ]);
    } catch {
      // ignore
    }
  }
}

function parseRatingStrictly(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= 5) return raw;
  if (typeof raw === "string" && /^[1-5]$/.test(raw.trim())) return Number(raw.trim());
  return null;
}

/**
 * Admin: lista inviti di recensione per azienda (non espone mai token raw).
 */
export async function handleAdminListReviewInvites(
  queryFn: ReviewInviteQueryFn,
  aziendaId: string
): Promise<ReviewInviteHttpResult> {
  const cleanId = String(aziendaId || "").trim();
  if (!cleanId) {
    return { status: 400, body: { detail: "ID azienda mancante." } };
  }
  try {
    const schema = await ensureReviewInviteSchema(queryFn);
    let whereParam = cleanId;
    if (schema.companyIdIsBigint) {
      let numericId = parseNumericCompanyId(cleanId);
      if (!numericId && cleanId.startsWith("profilo-")) {
        const resolved = await resolvePublicCompanyForReview(queryFn, cleanId);
        if (resolved.company) {
          numericId = parseNumericCompanyId(resolved.company.id);
        }
      }
      if (!numericId) {
        return { status: 200, body: { items: [] } };
      }
      whereParam = numericId;
    } else if (schema.companyIdIsUuid && !UUID_FORMAT_RE.test(whereParam)) {
      if (cleanId.startsWith("profilo-")) {
        const resolved = await resolvePublicCompanyForReview(queryFn, cleanId);
        if (resolved.company && UUID_FORMAT_RE.test(resolved.company.id)) {
          whereParam = resolved.company.id;
        } else {
          return { status: 200, body: { items: [] } };
        }
      } else {
        return { status: 200, body: { items: [] } };
      }
    }
    const whereCast = getPgCastForColumn(schema.companyIdIsBigint, schema.companyIdIsUuid);
    const selectCols = buildAdminSelectColumns(schema);
    const res = await queryFn(
      `SELECT ${selectCols}
       FROM review_invites
       WHERE ${schema.companyIdCol} = $1${whereCast}
       ORDER BY created_at DESC
       LIMIT 50`,
      [whereParam]
    );
    return {
      status: 200,
      body: { items: (res.rows || []).map(mapInviteAdminRow) },
    };
  } catch (err) {
    if (isCompanyIdBigintSyntaxError(err)) {
      return { status: 200, body: { items: [] } };
    }
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante il caricamento degli inviti di recensione.") },
    };
  }
}

/**
 * Admin: genera un nuovo invito di recensione diretta con token crittograficamente sicuro e testo WhatsApp.
 */
export async function handleAdminCreateReviewInvite(
  queryFn: ReviewInviteQueryFn,
  aziendaId: string,
  rawBody: any,
  opts: { origin?: string; createdBy?: string } = {}
): Promise<ReviewInviteHttpResult> {
  const cleanId = String(aziendaId || "").trim();
  if (!cleanId) {
    return { status: 400, body: { detail: "ID azienda mancante." } };
  }
  const body = rawBody && typeof rawBody === "object" ? rawBody : {};
  const consentVerified = body.consent_verified !== false;
  if (!consentVerified) {
    return {
      status: 400,
      body: { detail: "Conferma il consenso verificato dell'azienda/cliente prima di generare il link." },
    };
  }

  const locale = normalizeInviteLocale(body.locale);
  const recipientName = body.recipient_name
    ? String(body.recipient_name).trim().slice(0, 80)
    : null;
  const label = body.label ? String(body.label).trim().slice(0, 120) : null;
  const rawDays = Number(body.expires_in_days ?? 30);
  const expiresInDays = Number.isFinite(rawDays)
    ? Math.min(365, Math.max(1, Math.round(rawDays)))
    : 30;
  const rawMaxUses = Number(body.max_uses ?? 1);
  const maxUses = Number.isFinite(rawMaxUses)
    ? Math.min(100, Math.max(1, Math.round(rawMaxUses)))
    : 1;

  try {
    const schema = await ensureReviewInviteSchema(queryFn);
    const resolved = await resolvePublicCompanyForReview(queryFn, cleanId);
    if (!resolved.found || !resolved.company) {
      return { status: 404, body: { detail: "Azienda non trovata su Neon DB." } };
    }
    if (!resolved.active) {
      return {
        status: 400,
        body: { detail: "Questa azienda è sospesa o disattivata: riattivala prima di generare un link recensione." },
      };
    }

    let companyIdValue: string = resolved.company.id;
    if (schema.companyIdIsBigint) {
      const numericId = parseNumericCompanyId(resolved.company.id) || parseNumericCompanyId(cleanId);
      if (!numericId) {
        return {
          status: 400,
          body: {
            detail:
              "La colonna review_invites.company_id su questo DB risulta ancora numerica (BIGINT) e non compatibile con ID UUID. Allinearla a uuid.",
          },
        };
      }
      companyIdValue = numericId;
    } else if (schema.companyIdIsUuid && !UUID_FORMAT_RE.test(companyIdValue)) {
      return {
        status: 400,
        body: { detail: "ID azienda non compatibile con il formato UUID di review_invites.company_id." },
      };
    }
    const companyIdCast = getPgCastForColumn(schema.companyIdIsBigint, schema.companyIdIsUuid);

    const token = generateInviteToken();
    const tokenHash = hashInviteToken(token);
    const tokenHint = token.slice(-6);
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();

    const insertCols: string[] = [];
    const insertVals: string[] = [];
    const insertParams: any[] = [];
    const pushCol = (col: string, val: any, cast = "") => {
      insertParams.push(val);
      insertCols.push(col);
      insertVals.push(`$${insertParams.length}${cast}`);
    };

    pushCol("token_hash", tokenHash);
    if (schema.columns.has("token_hint")) pushCol("token_hint", tokenHint);
    pushCol(schema.companyIdCol, companyIdValue, companyIdCast);
    if (schema.columns.has("azienda_nome")) pushCol("azienda_nome", resolved.company.nome || null);
    if (schema.columns.has("recipient_name")) pushCol("recipient_name", recipientName);
    if (schema.columns.has("label")) pushCol("label", label);
    if (schema.columns.has("locale")) pushCol("locale", locale);
    if (schema.columns.has("consent_verified")) pushCol("consent_verified", consentVerified);
    if (schema.columns.has("max_uses")) pushCol("max_uses", maxUses);
    if (schema.columns.has("uses_count")) pushCol("uses_count", 0);
    if (schema.columns.has("status")) pushCol("status", "active");
    pushCol("expires_at", expiresAt, "::timestamptz");
    if (schema.columns.has("created_by")) {
      pushCol("created_by", opts.createdBy ? String(opts.createdBy).slice(0, 120) : "admin");
    }

    const returningCols = buildAdminSelectColumns(schema);
    const inserted = await queryFn(
      `INSERT INTO review_invites (${insertCols.join(", ")})
       VALUES (${insertVals.join(", ")})
       RETURNING ${returningCols}`,
      insertParams
    );

    const canonicalOrigin = resolveCanonicalPublicOrigin(opts.origin);
    const reviewUrl = buildReviewInviteUrl(token, locale, canonicalOrigin);
    const whatsappMessage = replacePreviewHostsInText(
      buildReviewInviteWhatsAppMessage({
        companyName: resolved.company.nome,
        recipientName,
        reviewUrl,
        locale,
      })
    );
    const phoneOverride = body.phone ? String(body.phone).trim() : "";
    const targetPhone = phoneOverride || resolved.company.whatsapp || resolved.company.telefono || "";
    const whatsappUrl = buildReviewInviteWhatsAppUrl(whatsappMessage, targetPhone);
    const whatsappShareAnyUrl = buildReviewInviteWhatsAppUrl(whatsappMessage, null);

    return {
      status: 201,
      body: {
        ok: true,
        invite: mapInviteAdminRow(inserted.rows[0]),
        token,
        review_url: reviewUrl,
        whatsapp_message: whatsappMessage,
        whatsapp_url: whatsappUrl,
        whatsapp_share_any_url: whatsappShareAnyUrl,
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante la creazione dell'invito di recensione.") },
    };
  }
}

/**
 * Admin: revoca un invito di recensione esistente.
 */
export async function handleAdminRevokeReviewInvite(
  queryFn: ReviewInviteQueryFn,
  inviteId: string
): Promise<ReviewInviteHttpResult> {
  const cleanId = String(inviteId || "").trim();
  if (!cleanId) {
    return { status: 400, body: { detail: "ID invito mancante." } };
  }
  try {
    const schema = await ensureReviewInviteSchema(queryFn);
    const returningCols = buildAdminSelectColumns(schema);
    const setClauses = ["status = 'revoked'"];
    if (schema.columns.has("updated_at")) setClauses.push("updated_at = NOW()");
    const updated = await queryFn(
      `UPDATE review_invites
       SET ${setClauses.join(", ")}
       WHERE id::text = $1
       RETURNING ${returningCols}`,
      [cleanId]
    );
    if (!updated.rows?.[0]) {
      return { status: 404, body: { detail: "Invito non trovato." } };
    }
    return {
      status: 200,
      body: { ok: true, invite: mapInviteAdminRow(updated.rows[0]) },
    };
  } catch (err) {
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante la revoca dell'invito.") },
    };
  }
}

/**
 * Pubblico (protetto da token): legge solo i dati minimi dell'azienda e verifica validità invito.
 */
export async function handlePublicGetReviewInvite(
  queryFn: ReviewInviteQueryFn,
  rawToken: string
): Promise<ReviewInviteHttpResult> {
  const token = String(rawToken || "").trim();
  if (!TOKEN_FORMAT_RE.test(token)) {
    return {
      status: 404,
      body: { valid: false, reason: "invalid_token", detail: "Il link di recensione non è valido o è incompleto." },
    };
  }
  try {
    const schema = await ensureReviewInviteSchema(queryFn);
    const tokenHash = hashInviteToken(token);
    const selectCols = buildPublicSelectColumns(schema);
    const invRes = await queryFn(
      `SELECT ${selectCols}
       FROM review_invites
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );
    const inv = invRes.rows?.[0];
    if (!inv) {
      return {
        status: 404,
        body: { valid: false, reason: "invalid_token", detail: "Il link di recensione non è valido o non è più disponibile." },
      };
    }

    const expiresAt = inv.expires_at ? new Date(inv.expires_at) : null;
    if (inv.status === "revoked") {
      return {
        status: 410,
        body: { valid: false, reason: "revoked", detail: "Questo link di recensione è stato disattivato." },
      };
    }
    if (!expiresAt || expiresAt.getTime() <= Date.now() || inv.status === "expired") {
      return {
        status: 410,
        body: { valid: false, reason: "expired", detail: "Questo link di recensione è scaduto." },
      };
    }
    const usesCount = Number(inv.uses_count || 0);
    const maxUses = Number(inv.max_uses || 1);
    if (inv.status === "used" || usesCount >= maxUses) {
      return {
        status: 410,
        body: { valid: false, reason: "already_used", detail: "Questo link di recensione è già stato utilizzato. Grazie per il tuo feedback." },
      };
    }

    const targetCompanyId = String(inv.company_id ?? inv.azienda_id ?? "");
    const resolved = await resolvePublicCompanyForReview(queryFn, targetCompanyId);
    if (!resolved.found || !resolved.active || !resolved.company) {
      return {
        status: 410,
        body: { valid: false, reason: "unavailable", detail: "Questo invito non è al momento disponibile." },
      };
    }

    return {
      status: 200,
      body: {
        valid: true,
        invite: {
          locale: normalizeInviteLocale(inv.locale),
          recipient_name: inv.recipient_name ? String(inv.recipient_name) : null,
          expires_at: expiresAt.toISOString(),
          remaining_uses: Math.max(0, maxUses - usesCount),
          consent_verified: Boolean(inv.consent_verified),
        },
        azienda: {
          id: resolved.company.id,
          nome: resolved.company.nome,
          categorie: resolved.company.categorie.slice(0, 3),
          zone: resolved.company.zone.slice(0, 3),
          logo: resolved.company.logo,
          logo_url: resolved.company.logo_url,
          is_verified: resolved.company.is_verified,
        },
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: { valid: false, reason: "server_error", detail: sanitizePgError(err, "Impossibile verificare il link in questo momento.") },
    };
  }
}

/**
 * Pubblico (protetto da token): salva valutazione (1-5 stelle obbligatorio) + commento e nome opzionali.
 * Applica validazione server-side, rate limiting, protezione anti-duplicati e consumo atomico del token.
 */
export async function handlePublicSubmitReviewInvite(
  queryFn: ReviewInviteQueryFn,
  rawToken: string,
  rawBody: any,
  clientIp: string
): Promise<ReviewInviteHttpResult> {
  const token = String(rawToken || "").trim();
  if (!TOKEN_FORMAT_RE.test(token)) {
    return {
      status: 404,
      body: { valid: false, reason: "invalid_token", detail: "Il link di recensione non è valido." },
    };
  }

  const body = rawBody && typeof rawBody === "object" ? rawBody : {};

  // Honeypot anti-bot
  if (String(body.website || body.company_url || "").trim() !== "") {
    return { status: 400, body: { detail: "Invio non valido." } };
  }

  const ipHash = hashClientIp(clientIp);
  if (ipHash && !checkBurstLimit(ipHash)) {
    return { status: 429, body: { detail: "Troppi tentativi ravvicinati. Riprova tra un minuto." } };
  }

  const rating = parseRatingStrictly(body.rating ?? body.voto ?? body.stelle ?? body.stars);
  if (rating === null) {
    return { status: 400, body: { detail: "Seleziona una valutazione valida da 1 a 5 stelle." } };
  }

  const comment = String(body.comment ?? body.commento ?? body.testo ?? "").trim();
  if (comment.length > 1800) {
    return { status: 400, body: { detail: "Il commento può contenere al massimo 1800 caratteri." } };
  }

  const rawAuthor = String(body.author_name ?? body.nome ?? body.name ?? "").trim();
  if (rawAuthor.length > 80) {
    return { status: 400, body: { detail: "Il nome può contenere al massimo 80 caratteri." } };
  }

  const serviceCategory = body.service_category
    ? String(body.service_category).trim().slice(0, 120)
    : null;
  const location = body.location
    ? String(body.location).trim().slice(0, 120)
    : null;

  try {
    const schema = await ensureReviewInviteSchema(queryFn);
    const tokenHash = hashInviteToken(token);
    const selectCols = buildPublicSelectColumns(schema);

    const lookupRes = await queryFn(
      `SELECT ${selectCols}
       FROM review_invites
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );
    const inviteRow = lookupRes.rows?.[0];
    if (!inviteRow) {
      return {
        status: 404,
        body: { valid: false, reason: "invalid_token", detail: "Il link di recensione non è valido." },
      };
    }
    const inviteCompanyId = String(inviteRow.company_id ?? inviteRow.azienda_id ?? "");

    const expiresAt = inviteRow.expires_at ? new Date(inviteRow.expires_at) : null;
    if (inviteRow.status === "revoked") {
      return {
        status: 410,
        body: { valid: false, reason: "revoked", detail: "Questo link di recensione è stato disattivato." },
      };
    }
    if (!expiresAt || expiresAt.getTime() <= Date.now() || inviteRow.status === "expired") {
      return {
        status: 410,
        body: { valid: false, reason: "expired", detail: "Questo link di recensione è scaduto." },
      };
    }
    if (inviteRow.status === "used" || Number(inviteRow.uses_count || 0) >= Number(inviteRow.max_uses || 1)) {
      return {
        status: 410,
        body: { valid: false, reason: "already_used", detail: "Questo link di recensione è già stato utilizzato." },
      };
    }

    const inviteIdStr = String(inviteRow.id ?? "").trim();
    const invIdCast = resolveIdParamCast(
      inviteIdStr,
      schema.idIsBigint,
      schema.idIsUuid,
      schema.schemaLoaded
    );
    const subInviteCast = resolveIdParamCast(
      inviteIdStr,
      schema.submissionsInviteIdIsBigint,
      schema.submissionsInviteIdIsUuid,
      schema.schemaLoaded
    );

    // DB-backed rate limit per IP (max 10 recensioni/ora, max 1 per invito multi-uso nelle ultime 24h)
    if (ipHash) {
      const ipRecentRes = await queryFn(
        `SELECT
           COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour')::int AS hour_count,
           COUNT(*) FILTER (WHERE invite_id = $2${subInviteCast} AND created_at > NOW() - INTERVAL '24 hours')::int AS same_invite_count
         FROM review_invite_submissions
         WHERE ip_hash = $1`,
        [ipHash, inviteIdStr]
      ).catch(() => ({ rows: [{ hour_count: 0, same_invite_count: 0 }] }));

      const hourCount = Number(ipRecentRes.rows?.[0]?.hour_count || 0);
      const sameInviteCount = Number(ipRecentRes.rows?.[0]?.same_invite_count || 0);
      if (hourCount >= 10) {
        return {
          status: 429,
          body: { detail: "Limite temporaneo raggiunto. Riprova più tardi." },
        };
      }
      if (sameInviteCount >= 1 && Number(inviteRow.max_uses || 1) > 1) {
        return {
          status: 409,
          body: { reason: "duplicate_submission", detail: "Hai già inviato una valutazione con questo invito." },
        };
      }
    }

    // Protezione contro commento duplicato ravvicinato sullo stesso invito
    if (comment.length >= 10) {
      const dupRes = await queryFn(
        `SELECT id FROM company_reviews
         WHERE azienda_id::text = $1 AND LOWER(TRIM(comment)) = LOWER(TRIM($2))
           AND created_at > NOW() - INTERVAL '10 minutes'
         LIMIT 1`,
        [inviteCompanyId, comment]
      ).catch(() => ({ rows: [] }));
      if (dupRes.rows?.[0]) {
        return {
          status: 409,
          body: { reason: "duplicate_submission", detail: "Questa valutazione risulta già inviata." },
        };
      }
    }

    const resolved = await resolvePublicCompanyForReview(queryFn, inviteCompanyId);
    if (!resolved.found || !resolved.active || !resolved.company) {
      return {
        status: 410,
        body: { valid: false, reason: "unavailable", detail: "Questo invito non è al momento disponibile." },
      };
    }

    // Consumo atomico condizionale per evitare invii duplicati concorrenti
    const consumeSetClauses = [
      "uses_count = uses_count + 1",
      "status = CASE WHEN uses_count + 1 >= max_uses THEN 'used' ELSE 'active' END",
    ];
    if (schema.columns.has("last_used_at")) consumeSetClauses.push("last_used_at = NOW()");
    if (schema.columns.has("updated_at")) consumeSetClauses.push("updated_at = NOW()");
    const consumedRes = await queryFn(
      `UPDATE review_invites
       SET ${consumeSetClauses.join(", ")}
       WHERE id = $1${invIdCast}
         AND status = 'active'
         AND expires_at > NOW()
         AND uses_count < max_uses
       RETURNING id, uses_count, max_uses, status`,
      [inviteIdStr]
    );
    if (!consumedRes.rows?.[0]) {
      return {
        status: 410,
        body: { valid: false, reason: "already_used", detail: "Questo link di recensione è già stato utilizzato." },
      };
    }

    const authorName =
      rawAuthor ||
      (inviteRow.recipient_name ? String(inviteRow.recipient_name).trim().slice(0, 80) : "") ||
      "Cliente";
    const flags = await getCompanyReviewExtraFlags(queryFn);
    const createdAt = new Date().toISOString();
    const authorMeta = "Cliente invitato via WhatsApp";
    const periodLabel = "Recensione diretta";

    try {
      const cols: string[] = [];
      const vals: string[] = [];
      const params: any[] = [];
      const push = (col: string, val: any, cast = "") => {
        params.push(val);
        cols.push(col);
        vals.push(`$${params.length}${cast}`);
      };

      if (!flags.isIntegerId) {
        push("id", newUuidOrHex());
      }
      if (flags.aziendaIdIsUuid && UUID_FORMAT_RE.test(resolved.company.id)) {
        push("azienda_id", resolved.company.id, "::uuid");
      } else if (flags.aziendaIdIsBigint && parseNumericCompanyId(resolved.company.id)) {
        push("azienda_id", parseNumericCompanyId(resolved.company.id), "::bigint");
      } else {
        push("azienda_id", resolved.company.id);
      }
      push("azienda_nome", resolved.company.nome || null);
      push("author_name", authorName);
      push("author_meta", authorMeta);
      push("avatar_url", null);
      push("rating", rating);
      push("comment", comment);
      push("positiva", null);
      push("location", location);
      push("service_category", serviceCategory);
      push("period_label", periodLabel);
      push("is_active", true);
      if (flags.hasSource) push("source", "whatsapp_invite");
      if (flags.hasInviteId) {
        if (flags.inviteIdIsUuid) {
          if (UUID_FORMAT_RE.test(inviteIdStr)) {
            push("invite_id", inviteIdStr, "::uuid");
          }
        } else if (flags.inviteIdIsBigint) {
          if (/^\d+$/.test(inviteIdStr)) {
            push("invite_id", inviteIdStr, "::bigint");
          }
        } else {
          push("invite_id", inviteIdStr);
        }
      }
      if (flags.hasConsentVerified) push("consent_verified", Boolean(inviteRow.consent_verified));
      push("created_at", createdAt, "::timestamptz");

      const inserted = await queryFn(
        `INSERT INTO company_reviews (${cols.join(", ")}) VALUES (${vals.join(", ")}) RETURNING *`,
        params
      );
      const insertedRow = inserted.rows?.[0];
      const reviewId = insertedRow?.id ? String(insertedRow.id) : null;

      const subCols: string[] = [];
      const subVals: string[] = [];
      const subParams: any[] = [];
      const pushSub = (col: string, val: any, cast = "") => {
        subParams.push(val);
        subCols.push(col);
        subVals.push(`$${subParams.length}${cast}`);
      };
      pushSub("invite_id", inviteIdStr, subInviteCast);
      if (schema.submissionsCompanyIdCol) {
        if (schema.submissionsCompanyIdIsBigint) {
          const numId = parseNumericCompanyId(inviteCompanyId) || parseNumericCompanyId(resolved.company.id);
          if (numId) pushSub(schema.submissionsCompanyIdCol, numId, "::bigint");
        } else if (schema.submissionsCompanyIdIsUuid) {
          if (UUID_FORMAT_RE.test(resolved.company.id)) {
            pushSub(schema.submissionsCompanyIdCol, resolved.company.id, "::uuid");
          }
        } else {
          pushSub(schema.submissionsCompanyIdCol, resolved.company.id);
        }
      }
      if (schema.submissionsColumns.has("review_id")) pushSub("review_id", reviewId);
      if (schema.submissionsColumns.has("ip_hash")) pushSub("ip_hash", ipHash || null);

      await queryFn(
        `INSERT INTO review_invite_submissions (${subCols.join(", ")})
         VALUES (${subVals.join(", ")})`,
        subParams
      ).catch((subErr) => {
        console.error("[review-invites] insert review_invite_submissions failed:", subErr);
      });

      await recomputeAziendaRatingSafe(queryFn, resolved.company.id);

      const mapped = mapCompanyReviewRow(insertedRow);
      return {
        status: 201,
        body: {
          ok: true,
          item: {
            id: reviewId,
            rating: mapped?.rating ?? rating,
            comment: mapped?.comment ?? comment,
            author_name: mapped?.author_name ?? authorName,
            created_at: mapped?.created_at ?? createdAt,
          },
          azienda: {
            id: resolved.company.id,
            nome: resolved.company.nome,
          },
        },
      };
    } catch (insertErr) {
      // Rollback del consumo atomico in caso di errore inaspettato in INSERT
      const rollbackSet = [
        "uses_count = GREATEST(0, uses_count - 1)",
        "status = 'active'",
      ];
      if (schema.columns.has("updated_at")) rollbackSet.push("updated_at = NOW()");
      await queryFn(
        `UPDATE review_invites
         SET ${rollbackSet.join(", ")}
         WHERE id = $1${invIdCast}`,
        [inviteIdStr]
      ).catch(() => {});
      throw insertErr;
    }
  } catch (err) {
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante il salvataggio della valutazione.") },
    };
  }
}

/**
 * Compatibilità per link legacy /recensione?azienda=<id> su Cloudflare Pages Functions.
 */
export async function handlePublicVerifyCompanyForReview(
  queryFn: ReviewInviteQueryFn,
  aziendaId: string
): Promise<ReviewInviteHttpResult> {
  const cleanId = String(aziendaId || "").trim();
  if (!cleanId) {
    return {
      status: 200,
      body: {
        registered: false,
        reason: "missing_id",
        detail: "Link recensione incompleto: nessuna azienda specificata.",
      },
    };
  }
  try {
    const resolved = await resolvePublicCompanyForReview(queryFn, cleanId);
    if (!resolved.found || !resolved.company) {
      return {
        status: 200,
        body: {
          registered: false,
          reason: "not_found",
          detail: "Questo link di recensione non è valido o non è più disponibile.",
        },
      };
    }
    if (!resolved.active) {
      return {
        status: 200,
        body: {
          registered: false,
          reason: "inactive",
          detail: "Questa scheda non è al momento attiva per ricevere nuove valutazioni.",
        },
      };
    }
    return {
      status: 200,
      body: {
        registered: true,
        azienda: {
          id: resolved.company.id,
          nome: resolved.company.nome,
          categorie: resolved.company.categorie.slice(0, 3),
          zone: resolved.company.zone.slice(0, 3),
          logo: resolved.company.logo,
          logo_url: resolved.company.logo_url,
          is_verified: resolved.company.is_verified,
        },
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: {
        registered: false,
        reason: "error",
        detail: sanitizePgError(err, "Impossibile verificare il link in questo momento."),
      },
    };
  }
}
