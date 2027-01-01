import crypto from "node:crypto";
import { serverEnv } from "./env.ts";
import {
  mapPlatformReviewRow,
  newUuidOrHex,
  nowIsoCore,
  parsePlatformReviewInputCore,
  sanitizePgError,
} from "./neon-core.ts";
import { resolveCanonicalPublicOrigin } from "./review-invites.ts";

export type PlatformReviewInviteQueryFn = (
  text: string,
  params?: any[]
) => Promise<{ rows: any[]; rowCount?: number | null }>;

export interface PlatformReviewInviteHttpResult {
  status: number;
  body: Record<string, any>;
}

const TOKEN_TYPE = "platform_review_invite";
const TOKEN_KEY_CONTEXT = "casalavoropro-platform-review-invite-v1";
const DEFAULT_EXPIRES_IN_DAYS = 30;
const MIN_EXPIRES_IN_DAYS = 1;
const MAX_EXPIRES_IN_DAYS = 90;

// In-memory burst rate limiter per token/IP to complement the replay check in DB.
const burstHits = new Map<string, number[]>();
const BURST_WINDOW_MS = 60_000;
const BURST_MAX_PER_KEY = 12;

function checkBurstLimit(key: string): boolean {
  const now = Date.now();
  const prev = (burstHits.get(key) || []).filter((ts) => now - ts < BURST_WINDOW_MS);
  if (prev.length >= BURST_MAX_PER_KEY) {
    burstHits.set(key, prev);
    return false;
  }
  prev.push(now);
  burstHits.set(key, prev);
  if (burstHits.size > 1000) {
    for (const [k, list] of burstHits.entries()) {
      const alive = list.filter((ts) => now - ts < BURST_WINDOW_MS);
      if (alive.length === 0) burstHits.delete(k);
      else burstHits.set(k, alive);
    }
  }
  return true;
}

function getInviteSigningKey(): Buffer {
  // Domain-separated key derived from serverEnv.jwtSecret so invite tokens
  // cannot ever be accepted as auth/session/admin JWTs (and vice versa).
  return crypto
    .createHmac("sha256", TOKEN_KEY_CONTEXT)
    .update(serverEnv.jwtSecret)
    .digest();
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

export interface PlatformReviewInvitePayload {
  sub: string;
  role: "privato";
  type: typeof TOKEN_TYPE;
  iat: number;
  exp: number;
  jti: string;
}

export function normalizeInviteExpiryDays(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_EXPIRES_IN_DAYS;
  return Math.min(MAX_EXPIRES_IN_DAYS, Math.max(MIN_EXPIRES_IN_DAYS, Math.round(num)));
}

export function signPlatformReviewInviteToken(
  userId: string,
  expiresInDays = DEFAULT_EXPIRES_IN_DAYS
): { token: string; iat: number; exp: number; expires_at: string; expires_in_days: number } {
  const safeDays = normalizeInviteExpiryDays(expiresInDays);
  const now = Math.floor(Date.now() / 1000);
  const exp = now + safeDays * 24 * 60 * 60;
  const header = b64UrlEncode(JSON.stringify({ alg: "HS256", typ: "CLP-PRI" }));
  const payload: PlatformReviewInvitePayload = {
    sub: String(userId).trim(),
    role: "privato",
    type: TOKEN_TYPE,
    iat: now,
    exp,
    jti: crypto.randomBytes(8).toString("hex"),
  };
  const body = b64UrlEncode(JSON.stringify(payload));
  const signingInput = `${header}.${body}`;
  const sig = crypto.createHmac("sha256", getInviteSigningKey()).update(signingInput).digest();
  return {
    token: `${signingInput}.${b64UrlEncode(sig)}`,
    iat: now,
    exp,
    expires_at: new Date(exp * 1000).toISOString(),
    expires_in_days: safeDays,
  };
}

export interface VerifyPlatformReviewInviteResult {
  valid: boolean;
  payload?: PlatformReviewInvitePayload;
  reason?: "invalid" | "expired";
}

export function verifyPlatformReviewInviteToken(rawToken: string): VerifyPlatformReviewInviteResult {
  const token = String(rawToken || "").trim();
  if (!token || token.length < 20 || token.length > 1024) {
    return { valid: false, reason: "invalid" };
  }
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return { valid: false, reason: "invalid" };
    const [header, body, sig] = parts;
    if (!header || !body || !sig) return { valid: false, reason: "invalid" };

    const signingInput = `${header}.${body}`;
    const expected = crypto.createHmac("sha256", getInviteSigningKey()).update(signingInput).digest();
    const actual = b64UrlDecode(sig);
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return { valid: false, reason: "invalid" };
    }

    const parsedHeader = JSON.parse(b64UrlDecode(header).toString("utf8"));
    if (parsedHeader?.alg !== "HS256" || parsedHeader?.typ !== "CLP-PRI") {
      return { valid: false, reason: "invalid" };
    }

    const parsed = JSON.parse(b64UrlDecode(body).toString("utf8"));
    if (
      !parsed ||
      parsed.type !== TOKEN_TYPE ||
      parsed.role !== "privato" ||
      typeof parsed.sub !== "string" ||
      !parsed.sub.trim() ||
      typeof parsed.iat !== "number" ||
      typeof parsed.exp !== "number"
    ) {
      return { valid: false, reason: "invalid" };
    }

    const now = Math.floor(Date.now() / 1000);
    if (now >= parsed.exp) {
      return { valid: false, reason: "expired" };
    }

    return {
      valid: true,
      payload: {
        sub: parsed.sub.trim(),
        role: "privato",
        type: TOKEN_TYPE,
        iat: parsed.iat,
        exp: parsed.exp,
        jti: typeof parsed.jti === "string" ? parsed.jti : "",
      },
    };
  } catch {
    return { valid: false, reason: "invalid" };
  }
}

export function derivePrivatoDisplayName(prof: any): string {
  const fullName = String(prof?.full_name || "").trim();
  if (fullName) return fullName;
  const composed = [prof?.nome, prof?.cognome]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(" ");
  if (composed) return composed;
  const name = String(prof?.name || "").trim();
  if (name) return name;
  const emailPrefix = String(prof?.email || "").trim().split("@")[0];
  return emailPrefix || "Utente privato";
}

function deriveShortPublicName(fullName: string): string {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Cliente privato";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

function deriveGreetingFirstName(prof: any): string {
  const nome = String(prof?.nome || "").trim();
  if (nome) return nome.split(/\s+/)[0];
  const full = derivePrivatoDisplayName(prof);
  const first = full.split(/\s+/)[0];
  return first && first !== "Utente" ? first : "";
}

function normalizeWhatsappDigits(rawPhone: unknown): string {
  const digits = String(rawPhone || "").replace(/\D+/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.length >= 11) return digits;
  if (digits.length >= 9 && digits.length <= 10 && digits.startsWith("3")) {
    return `39${digits}`;
  }
  return digits.length >= 9 ? digits : "";
}

export function buildPlatformReviewInviteSharePayload(params: {
  prof: any;
  token: string;
  expiresAt: string;
  expiresInDays: number;
  origin?: string | null;
}) {
  const canonicalOrigin = resolveCanonicalPublicOrigin(params.origin);
  const reviewUrl = `${canonicalOrigin}/recensione-piattaforma?token=${encodeURIComponent(params.token)}`;
  const firstName = deriveGreetingFirstName(params.prof);
  const greeting = firstName ? `Ciao ${firstName},` : "Ciao,";
  const whatsappMessage = `${greeting} se vuoi puoi lasciare una breve recensione sulla tua esperienza con CasaLavoroPRO a questo link diretto (senza login): ${reviewUrl}`;
  const encodedMsg = encodeURIComponent(whatsappMessage);
  const waDigits = normalizeWhatsappDigits(params.prof?.telefono);
  const whatsappUrl = waDigits
    ? `https://wa.me/${waDigits}?text=${encodedMsg}`
    : `https://wa.me/?text=${encodedMsg}`;
  const whatsappShareAnyUrl = `https://wa.me/?text=${encodedMsg}`;
  const email = String(params.prof?.email || "").trim();
  const emailSubject = "Lascia una recensione su CasaLavoroPRO";
  const emailBody = `${greeting}\n\ngrazie per aver scelto CasaLavoroPRO. Se ti fa piacere, puoi raccontare in pochi secondi come ti sei trovato usando questo link diretto (non serve effettuare il login):\n\n${reviewUrl}\n\nGrazie per il tuo tempo,\nTeam CasaLavoroPRO`;
  const mailtoUrl = email
    ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`
    : "";

  return {
    ok: true,
    user_id: String(params.prof?.id || "").trim(),
    author_name: derivePrivatoDisplayName(params.prof),
    recipient_email: email || null,
    recipient_phone: String(params.prof?.telefono || "").trim() || null,
    token: params.token,
    review_url: reviewUrl,
    whatsapp_message: whatsappMessage,
    whatsapp_url: whatsappUrl,
    whatsapp_share_any_url: whatsappShareAnyUrl,
    email_subject: emailSubject,
    email_body: emailBody,
    mailto_url: mailtoUrl,
    expires_at: params.expiresAt,
    expires_in_days: params.expiresInDays,
  };
}

function isPrivatoActiveRow(prof: any): boolean {
  if (!prof) return false;
  if (String(prof.role || "privato").trim().toLowerCase() !== "privato") return false;
  if (Boolean(prof.suspended)) return false;
  if (prof.attivo === false || prof.active === false) return false;
  return true;
}

export async function handleAdminCreatePlatformReviewInvite(
  query: PlatformReviewInviteQueryFn,
  privatoId: string,
  options?: { expiresInDays?: unknown; origin?: string | null }
): Promise<PlatformReviewInviteHttpResult> {
  const cleanId = String(privatoId || "").trim();
  if (!cleanId) {
    return { status: 400, body: { detail: "ID utente privato mancante." } };
  }
  try {
    const res = await query(
      `SELECT id, email, name, nome, cognome, full_name, telefono, role, suspended, attivo, active
       FROM profili
       WHERE id::text = $1
       LIMIT 1`,
      [cleanId]
    );
    const prof = res.rows?.[0];
    if (!prof || String(prof.role || "privato").trim().toLowerCase() !== "privato") {
      return { status: 404, body: { detail: "Utente privato non trovato." } };
    }
    if (!isPrivatoActiveRow(prof)) {
      return {
        status: 400,
        body: { detail: "L'utente privato risulta sospeso o non attivo." },
      };
    }
    const signed = signPlatformReviewInviteToken(String(prof.id), normalizeInviteExpiryDays(options?.expiresInDays));
    return {
      status: 201,
      body: buildPlatformReviewInviteSharePayload({
        prof,
        token: signed.token,
        expiresAt: signed.expires_at,
        expiresInDays: signed.expires_in_days,
        origin: options?.origin,
      }),
    };
  } catch (err) {
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante la generazione del link recensione.") },
    };
  }
}

async function hasSubmissionSinceTokenIssued(
  query: PlatformReviewInviteQueryFn,
  userId: string,
  issuedAtUnixSec: number
): Promise<boolean> {
  const res = await query(
    `SELECT 1
     FROM platform_reviews
     WHERE user_id::text = $1
       AND created_at >= to_timestamp($2::double precision)
     LIMIT 1`,
    [String(userId), Math.max(0, issuedAtUnixSec - 2)]
  );
  return Boolean(res.rows && res.rows.length > 0);
}

export async function handlePublicGetPlatformReviewInvite(
  query: PlatformReviewInviteQueryFn,
  rawToken: string
): Promise<PlatformReviewInviteHttpResult> {
  const verified = verifyPlatformReviewInviteToken(rawToken);
  if (!verified.valid || !verified.payload) {
    const reason = verified.reason || "invalid";
    return {
      status: reason === "expired" ? 410 : 404,
      body: {
        valid: false,
        reason,
        detail:
          reason === "expired"
            ? "Questo link di recensione è scaduto. Richiedine uno nuovo a CasaLavoroPRO."
            : "Link di recensione non valido.",
      },
    };
  }

  try {
    const profRes = await query(
      `SELECT id, email, name, nome, cognome, full_name, role, suspended, attivo, active
       FROM profili
       WHERE id::text = $1
       LIMIT 1`,
      [verified.payload.sub]
    );
    const prof = profRes.rows?.[0];
    if (!isPrivatoActiveRow(prof)) {
      return {
        status: 403,
        body: {
          valid: false,
          reason: "unavailable",
          detail: "Questo account non risulta più attivo per lasciare una recensione.",
        },
      };
    }

    const alreadyUsed = await hasSubmissionSinceTokenIssued(query, String(prof.id), verified.payload.iat);
    if (alreadyUsed) {
      return {
        status: 409,
        body: {
          valid: false,
          reason: "used",
          detail: "Hai già inviato la tua recensione tramite questo link. Grazie per aver partecipato.",
        },
      };
    }

    const fullName = derivePrivatoDisplayName(prof);
    return {
      status: 200,
      body: {
        valid: true,
        display_name: deriveShortPublicName(fullName),
        author_label: "Privato iscritto",
        expires_at: new Date(verified.payload.exp * 1000).toISOString(),
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: {
        valid: false,
        reason: "error",
        detail: sanitizePgError(err, "Impossibile verificare il link in questo momento."),
      },
    };
  }
}

export async function handlePublicSubmitPlatformReviewInvite(
  query: PlatformReviewInviteQueryFn,
  rawToken: string,
  body: any,
  clientIp?: string | null
): Promise<PlatformReviewInviteHttpResult> {
  const ipKey = String(clientIp || "anon").trim().slice(0, 64);
  if (!checkBurstLimit(`ip:${ipKey}`)) {
    return {
      status: 429,
      body: { detail: "Troppi tentativi ravvicinati. Riprova tra un minuto." },
    };
  }

  const verified = verifyPlatformReviewInviteToken(rawToken);
  if (!verified.valid || !verified.payload) {
    const reason = verified.reason || "invalid";
    return {
      status: reason === "expired" ? 410 : 404,
      body: {
        detail:
          reason === "expired"
            ? "Questo link di recensione è scaduto."
            : "Link di recensione non valido.",
      },
    };
  }

  const parsed = parsePlatformReviewInputCore(body || {});
  if ("error" in parsed && parsed.error) {
    return { status: 400, body: { detail: parsed.error } };
  }
  const { rating, comment } = parsed.data!;

  try {
    const profRes = await query(
      `SELECT id, email, name, nome, cognome, full_name, role, suspended, attivo, active
       FROM profili
       WHERE id::text = $1
       LIMIT 1`,
      [verified.payload.sub]
    );
    const prof = profRes.rows?.[0];
    if (!isPrivatoActiveRow(prof)) {
      return {
        status: 403,
        body: { detail: "Questo account non risulta attivo per inviare una recensione." },
      };
    }

    const alreadyUsed = await hasSubmissionSinceTokenIssued(query, String(prof.id), verified.payload.iat);
    if (alreadyUsed) {
      return {
        status: 409,
        body: { detail: "Hai già inviato la tua recensione tramite questo link." },
      };
    }

    const id = newUuidOrHex();
    const authorName = derivePrivatoDisplayName(prof);
    const createdAt = nowIsoCore();
    const insRes = await query(
      `INSERT INTO platform_reviews (id, user_id, user_role, azienda_id, author_name, author_label, rating, comment, is_active, created_at)
       VALUES ($1, $2, 'privato', NULL, $3, 'Privato iscritto', $4, $5, FALSE, $6::timestamptz)
       RETURNING id, user_id, user_role, azienda_id, author_name, author_label, rating, comment, is_active, created_at`,
      [id, String(prof.id), authorName, rating, comment, createdAt]
    );

    return {
      status: 201,
      body: {
        ok: true,
        item: mapPlatformReviewRow(insRes.rows?.[0]),
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: { detail: sanitizePgError(err, "Errore durante il salvataggio della recensione.") },
    };
  }
}
