import { serverEnv } from "./env.ts";

export const SUPPORTED_TRANSLATION_LANGS = ["it", "es", "en", "pt", "fr", "de"] as const;
export type SupportedTranslationLang = (typeof SUPPORTED_TRANSLATION_LANGS)[number];

const WRITE_WEBHOOK_TIMEOUT_MS = 3500;
const READ_WEBHOOK_TIMEOUT_MS = 2500;
const MAX_WEBHOOK_TRANSLATIONS_PER_READ = 6;
const MAX_MEMORY_CACHE_ENTRIES = 500;

export type QueryFn = (
  text: string,
  params?: any[]
) => Promise<{ rows: any[]; rowCount?: number }>;

type CachedTranslationEntry = {
  sourceHash: string;
  titolo: string;
  descrizione: string;
};

const memoryTranslationCache = new Map<string, CachedTranslationEntry>();
let cacheTableReady = false;
const DIAG_THROTTLE_MS = 60_000;
const lastDiagAt = new Map<string, number>();

function logTranslateWarn(key: string, message: string, meta?: Record<string, unknown>): void {
  const now = Date.now();
  const prev = lastDiagAt.get(key) ?? 0;
  if (now - prev < DIAG_THROTTLE_MS) return;
  lastDiagAt.set(key, now);
  if (meta && Object.keys(meta).length > 0) {
    console.warn(`[translate] ${message}`, meta);
  } else {
    console.warn(`[translate] ${message}`);
  }
}

export const ANNUNCI_TRADUZIONI_DDL = `CREATE TABLE IF NOT EXISTS annunci_traduzioni (
  annuncio_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  titolo TEXT NOT NULL,
  descrizione TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (annuncio_id, lang)
)`;

export function normalizeTranslationLang(raw: unknown): SupportedTranslationLang {
  const clean = String(raw || "")
    .trim()
    .toLowerCase()
    .slice(0, 5)
    .split("-")[0];
  if ((SUPPORTED_TRANSLATION_LANGS as readonly string[]).includes(clean)) {
    return clean as SupportedTranslationLang;
  }
  return "it";
}

function readLangFromCookieHeader(cookieHeader: string | undefined | null): string {
  if (!cookieHeader) return "";
  const match = String(cookieHeader).match(/(?:^|;\s*)clpro_lang=(it|es|en|pt|fr|de)(?:;|$)/i);
  return match?.[1] ? match[1].toLowerCase() : "";
}

export function resolveRequestTranslationLang(opts: {
  queryLang?: unknown;
  headerLang?: unknown;
  cookieHeader?: string | undefined | null;
}): SupportedTranslationLang {
  const qRaw = String(opts.queryLang || "").trim();
  if (qRaw) {
    const qLang = normalizeTranslationLang(qRaw);
    if (qLang !== "it" || qRaw.toLowerCase().startsWith("it")) {
      return qLang;
    }
  }
  const hRaw = String(opts.headerLang || "").trim();
  if (hRaw) {
    const hLang = normalizeTranslationLang(hRaw);
    if (hLang !== "it" || hRaw.toLowerCase().startsWith("it")) {
      return hLang;
    }
  }
  const cLang = readLangFromCookieHeader(opts.cookieHeader);
  if (cLang) {
    return normalizeTranslationLang(cLang);
  }
  return "it";
}

/**
 * Pure-JS 64-bit FNV-1a hex hash so it works identically on Node and Cloudflare Workers.
 */
export function computeTranslationSourceHash(titolo: string, descrizione: string): string {
  const input = `${String(titolo || "").trim()}\u0000${String(descrizione || "").trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

function setMemoryCache(key: string, entry: CachedTranslationEntry): void {
  if (memoryTranslationCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const firstKey = memoryTranslationCache.keys().next().value;
    if (firstKey !== undefined) {
      memoryTranslationCache.delete(firstKey);
    }
  }
  memoryTranslationCache.set(key, entry);
}

const FOREIGN_SCRIPT_OR_DIACRITIC_RE =
  /[ąčęėįšųūžłżźńśśćřěůőűßøåæşğñ¿¡ãõçê\u0400-\u04FF\u0370-\u03FF\u0590-\u05FF\u0600-\u06FF\u4E00-\u9FFF]/i;
const GERMAN_UMLAUT_RE = /[äöü]/i;

const FOREIGN_PHRASE_RE =
  /\b(for sale|brand new|good condition|very good condition|heavy duty|in stock|free shipping|pick ?up only|available now|en venta|buen estado|a vendre|bon etat|zu verkaufen|guter zustand|para venda|bom estado|parduodu|parduodamas|parduodama|puiki bukle|geros bukles|naudotas|naudota)\b/i;

const FOREIGN_KEYWORDS = new Set([
  // Lithuanian
  "parduodu",
  "parduodamas",
  "parduodama",
  "naujas",
  "nauja",
  "naudotas",
  "naudota",
  "nuoma",
  "nuomoju",
  "nuomojamas",
  "kaina",
  "bukle",
  "geras",
  "gera",
  "puikus",
  "puiki",
  "irankiai",
  "irankis",
  "graztas",
  "pristatymas",
  "atsiemimas",
  "galima",
  "veikia",
  "labai",
  "su",
  "be",
  // English
  "used",
  "new",
  "sale",
  "selling",
  "rental",
  "rent",
  "price",
  "condition",
  "drill",
  "grinder",
  "saw",
  "ladder",
  "excavator",
  "scaffolding",
  "hammer",
  "available",
  "delivery",
  "pickup",
  "shipping",
  "working",
  "perfect",
  "with",
  "without",
  "included",
  // Spanish
  "venta",
  "vendo",
  "nuevo",
  "nueva",
  "usado",
  "usada",
  "alquiler",
  "precio",
  "estado",
  "herramienta",
  "taladro",
  "envio",
  // French
  "vendre",
  "vends",
  "neuf",
  "neuve",
  "occasion",
  "location",
  "prix",
  "etat",
  "perceuse",
  "livraison",
  // German
  "verkaufe",
  "verkaufen",
  "gebraucht",
  "neu",
  "miete",
  "preis",
  "zustand",
  "bohrer",
  "lieferung",
  "werkzeug",
  // Portuguese
  "vendo",
  "aluguel",
  "preco",
  "ferramenta",
]);

const ITALIAN_ANCHOR_WORDS = new Set([
  "nuovo",
  "nuova",
  "nuovi",
  "nuove",
  "usato",
  "usata",
  "usati",
  "usate",
  "noleggio",
  "vendita",
  "vendo",
  "ottimo",
  "ottima",
  "ottime",
  "ottimi",
  "buono",
  "buona",
  "buone",
  "condizioni",
  "perfetto",
  "perfetta",
  "funzionante",
  "come",
  "con",
  "senza",
  "per",
  "della",
  "dello",
  "delle",
  "degli",
  "nel",
  "nella",
  "prezzo",
  "trattabile",
  "ritiro",
  "spedizione",
  "consegna",
  "disponibile",
  "cantiere",
  "attrezzi",
  "attrezzatura",
  "escavatore",
  "miniescavatore",
  "trapano",
  "avvitatore",
  "betoniera",
  "ponteggio",
  "scala",
  "smerigliatrice",
  "motosega",
  "martello",
  "demolitore",
  "compressore",
  "generatore",
  "inclusa",
  "esclusa",
  "iva",
  "giorno",
  "ora",
  "marca",
  "anno",
  "ore",
  "lavoro",
]);

export function needsTranslationToItalian(titolo: string, descrizione: string): boolean {
  const combined = `${String(titolo || "").trim()} ${String(descrizione || "").trim()}`.trim();
  if (combined.length < 3) return false;

  if (FOREIGN_SCRIPT_OR_DIACRITIC_RE.test(combined)) {
    return true;
  }
  if (GERMAN_UMLAUT_RE.test(combined)) {
    return true;
  }
  if (FOREIGN_PHRASE_RE.test(combined)) {
    const tokens = combined
      .toLowerCase()
      .split(/[^a-zàèéìíîòóùú]+/)
      .filter(Boolean);
    let itHits = 0;
    for (const tok of tokens) {
      if (ITALIAN_ANCHOR_WORDS.has(tok)) itHits++;
    }
    if (itHits <= 1) return true;
  }

  const tokens = combined
    .toLowerCase()
    .split(/[^a-zàèéìíîòóùú]+/)
    .filter((w) => w.length >= 2);
  let foreignHits = 0;
  let itHits = 0;
  for (const tok of tokens) {
    if (ITALIAN_ANCHOR_WORDS.has(tok)) itHits++;
    else if (FOREIGN_KEYWORDS.has(tok)) foreignHits++;
  }
  return foreignHits >= 2 && foreignHits > itHits;
}

function isBlockedPrivateOrLoopbackHost(hostname: string): boolean {
  const h = String(hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "::1" ||
    h === "0.0.0.0" ||
    h === "169.254.169.254" ||
    h === "metadata.google.internal" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function getValidatedWebhookUrl(reasonContext = "translate"): string | null {
  const raw = serverEnv.translateWebhookUrl;
  if (!raw) {
    logTranslateWarn(
      "webhook_unset",
      "TRANSLATE_WEBHOOK_URL non configurata: fallback silenzioso al testo originale.",
      { context: reasonContext }
    );
    return null;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      logTranslateWarn(
        "webhook_protocol",
        "TRANSLATE_WEBHOOK_URL usa un protocollo non supportato (ammessi solo http/https).",
        { protocol: parsed.protocol }
      );
      return null;
    }
    if (isBlockedPrivateOrLoopbackHost(parsed.hostname)) {
      logTranslateWarn(
        "webhook_blocked_host",
        "TRANSLATE_WEBHOOK_URL punta a un host locale o privato bloccato.",
        { hostname: parsed.hostname }
      );
      return null;
    }
    return parsed.toString();
  } catch {
    logTranslateWarn("webhook_invalid_url", "TRANSLATE_WEBHOOK_URL non è un URL valido.");
    return null;
  }
}

function extractTranslatedPair(
  payload: any,
  fallbackTitle: string,
  fallbackDesc: string
): { titolo: string; descrizione: string } | null {
  let obj = payload;
  if (Array.isArray(obj)) {
    obj = obj[0];
  }
  if (obj && typeof obj === "object" && obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
    obj = obj.data;
  }
  if (!obj || typeof obj !== "object") return null;

  const rawTitle = obj.titolo ?? obj.translated_title ?? obj.title ?? obj.translatedTitle;
  const rawDesc =
    obj.descrizione ?? obj.translated_description ?? obj.description ?? obj.translatedDescription;

  const nextTitle =
    typeof rawTitle === "string" && rawTitle.trim().length >= 2
      ? rawTitle.trim().slice(0, 250)
      : fallbackTitle;
  const nextDesc =
    typeof rawDesc === "string"
      ? rawDesc.trim().slice(0, 10000)
      : fallbackDesc;

  if (!rawTitle && !rawDesc) return null;
  return { titolo: nextTitle, descrizione: nextDesc };
}

async function callTranslateWebhook(args: {
  titolo: string;
  descrizione: string;
  targetLang: SupportedTranslationLang;
  timeoutMs: number;
}): Promise<{ titolo: string; descrizione: string } | null> {
  const webhookUrl = getValidatedWebhookUrl(`target:${args.targetLang}`);
  if (!webhookUrl) return null;

  const titleClean = String(args.titolo || "").trim();
  const descClean = String(args.descrizione || "").trim();
  if (!titleClean && !descClean) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), args.timeoutMs);
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        titolo: titleClean,
        descrizione: descClean,
        source_lang: "auto",
        target_lang: args.targetLang,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      logTranslateWarn(
        `webhook_http_${res.status}`,
        "Risposta non OK da TRANSLATE_WEBHOOK_URL.",
        { status: res.status, targetLang: args.targetLang }
      );
      return null;
    }
    const json = await res.json().catch(() => null);
    const extracted = extractTranslatedPair(json, titleClean, descClean);
    if (!extracted) {
      const sampleKeys =
        json && typeof json === "object" && !Array.isArray(json)
          ? Object.keys(json).slice(0, 8)
          : Array.isArray(json)
            ? ["array"]
            : [typeof json];
      logTranslateWarn(
        "webhook_bad_payload",
        "Risposta JSON da TRANSLATE_WEBHOOK_URL priva di campi titolo/descrizione riconosciuti.",
        { targetLang: args.targetLang, keys: sampleKeys }
      );
    }
    return extracted;
  } catch (err: any) {
    const isAbort = err?.name === "AbortError";
    logTranslateWarn(
      isAbort ? "webhook_timeout" : "webhook_network_error",
      isAbort
        ? "Timeout chiamata a TRANSLATE_WEBHOOK_URL."
        : "Errore di rete nella chiamata a TRANSLATE_WEBHOOK_URL.",
      {
        targetLang: args.targetLang,
        timeoutMs: args.timeoutMs,
        errorName: String(err?.name || "Error"),
      }
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Invisible write-time helper: detects if title/description are not in Italian
 * and calls TRANSLATE_WEBHOOK_URL with a short timeout. Always falls back silently
 * to the original strings on any error, timeout, or missing webhook configuration.
 */
export async function translateListingToItalianSilently(
  titolo: string,
  descrizione: string
): Promise<{ titolo: string; descrizione: string; translated: boolean }> {
  const origTitle = String(titolo || "").trim();
  const origDesc = String(descrizione || "").trim();
  try {
    if (!needsTranslationToItalian(origTitle, origDesc)) {
      return { titolo: origTitle, descrizione: origDesc, translated: false };
    }
    const result = await callTranslateWebhook({
      titolo: origTitle,
      descrizione: origDesc,
      targetLang: "it",
      timeoutMs: WRITE_WEBHOOK_TIMEOUT_MS,
    });
    if (!result) {
      return { titolo: origTitle, descrizione: origDesc, translated: false };
    }
    const changed = result.titolo !== origTitle || result.descrizione !== origDesc;
    return {
      titolo: result.titolo || origTitle,
      descrizione: result.descrizione ?? origDesc,
      translated: changed,
    };
  } catch {
    return { titolo: origTitle, descrizione: origDesc, translated: false };
  }
}

async function ensureTranslationCacheTable(queryFn: QueryFn): Promise<void> {
  if (cacheTableReady) return;
  try {
    await queryFn(ANNUNCI_TRADUZIONI_DDL);
    cacheTableReady = true;
  } catch (err: any) {
    logTranslateWarn("cache_ddl_error", "Impossibile inizializzare tabella annunci_traduzioni.", {
      code: err?.code || null,
      detail: String(err?.message || "").slice(0, 120),
    });
  }
}

export async function invalidateListingTranslationsCache(
  queryFn: QueryFn | null,
  annuncioId: string
): Promise<void> {
  const idClean = String(annuncioId || "").trim();
  if (!idClean) return;
  for (const lang of SUPPORTED_TRANSLATION_LANGS) {
    if (lang !== "it") {
      memoryTranslationCache.delete(`${idClean}:${lang}`);
    }
  }
  if (!queryFn) return;
  try {
    await queryFn(`DELETE FROM annunci_traduzioni WHERE annuncio_id = $1`, [idClean]);
  } catch {
    // Ignore if table doesn't exist yet or DB is unavailable
  }
}

/**
 * Invisible read-time helper: for any target language other than "it", reads
 * cached translations from L1 memory / Neon annunci_traduzioni, translates
 * missing items (bounded per request) via TRANSLATE_WEBHOOK_URL, stores them
 * in cache, and falls back silently to the original Italian text on any failure.
 */
export async function localizeListingItemsForRead<
  T extends { id?: string | null; titolo?: string | null; descrizione?: string | null }
>(
  items: T[],
  targetLangRaw: unknown,
  queryFn: QueryFn | null
): Promise<T[]> {
  if (!Array.isArray(items) || items.length === 0) return items;
  const targetLang = normalizeTranslationLang(targetLangRaw);
  if (targetLang === "it") return items;

  const validItems = items
    .map((item, idx) => {
      const id = String(item?.id || "").trim();
      const titolo = String(item?.titolo || "");
      const descrizione = String(item?.descrizione || "");
      const hash = computeTranslationSourceHash(titolo, descrizione);
      return { idx, id, titolo, descrizione, hash, item };
    })
    .filter((x) => Boolean(x.id) && Boolean(x.titolo.trim()));

  if (validItems.length === 0) return items;

  const resolved = new Map<string, CachedTranslationEntry>();
  const missingFromMem: string[] = [];

  for (const v of validItems) {
    const memKey = `${v.id}:${targetLang}`;
    const memHit = memoryTranslationCache.get(memKey);
    if (memHit && memHit.sourceHash === v.hash) {
      resolved.set(v.id, memHit);
    } else {
      missingFromMem.push(v.id);
    }
  }

  if (queryFn && missingFromMem.length > 0) {
    await ensureTranslationCacheTable(queryFn);
    try {
      const uniqueIds = Array.from(new Set(missingFromMem));
      const { rows } = await queryFn(
        `SELECT annuncio_id, source_hash, titolo, descrizione
         FROM annunci_traduzioni
         WHERE lang = $1 AND annuncio_id = ANY($2::text[])`,
        [targetLang, uniqueIds]
      );
      const expectedHash = new Map(validItems.map((v) => [v.id, v.hash]));
      for (const row of rows || []) {
        const aid = String(row?.annuncio_id || "").trim();
        const rowHash = String(row?.source_hash || "");
        if (!aid || rowHash !== expectedHash.get(aid)) continue;
        const entry: CachedTranslationEntry = {
          sourceHash: rowHash,
          titolo: String(row?.titolo || ""),
          descrizione: String(row?.descrizione || ""),
        };
        if (entry.titolo.trim()) {
          resolved.set(aid, entry);
          setMemoryCache(`${aid}:${targetLang}`, entry);
        }
      }
    } catch (err: any) {
      logTranslateWarn("cache_read_error", "Errore lettura cache annunci_traduzioni.", {
        code: err?.code || null,
        detail: String(err?.message || "").slice(0, 120),
      });
    }
  }

  const missingTranslations = validItems.filter((v) => !resolved.has(v.id));
  if (missingTranslations.length > 0 && getValidatedWebhookUrl(`read:${targetLang}`)) {
    const toTranslate = missingTranslations.slice(0, MAX_WEBHOOK_TRANSLATIONS_PER_READ);

    if (toTranslate.length > 0) {
      await Promise.allSettled(
        toTranslate.map(async (v) => {
          const translated = await callTranslateWebhook({
            titolo: v.titolo,
            descrizione: v.descrizione,
            targetLang,
            timeoutMs: READ_WEBHOOK_TIMEOUT_MS,
          });
          if (!translated) return;
          const entry: CachedTranslationEntry = {
            sourceHash: v.hash,
            titolo: translated.titolo || v.titolo,
            descrizione: translated.descrizione ?? v.descrizione,
          };
          resolved.set(v.id, entry);
          setMemoryCache(`${v.id}:${targetLang}`, entry);
          if (queryFn) {
            try {
              await queryFn(
                `INSERT INTO annunci_traduzioni (annuncio_id, lang, source_hash, titolo, descrizione, updated_at)
                 VALUES ($1, $2, $3, $4, $5, NOW())
                 ON CONFLICT (annuncio_id, lang) DO UPDATE SET
                   source_hash = EXCLUDED.source_hash,
                   titolo = EXCLUDED.titolo,
                   descrizione = EXCLUDED.descrizione,
                   updated_at = NOW()`,
                [v.id, targetLang, entry.sourceHash, entry.titolo, entry.descrizione]
              );
            } catch (err: any) {
              logTranslateWarn("cache_write_error", "Errore salvataggio cache annunci_traduzioni.", {
                code: err?.code || null,
                detail: String(err?.message || "").slice(0, 120),
              });
            }
          }
        })
      );
    }
  }

  return items.map((item) => {
    const id = String(item?.id || "").trim();
    const hit = id ? resolved.get(id) : undefined;
    if (!hit) return item;
    return {
      ...item,
      titolo: hit.titolo || item.titolo,
      descrizione: hit.descrizione ?? item.descrizione,
    };
  });
}
