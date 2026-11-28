import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import crypto from "crypto";
import { getNeonConnectionString } from "./env.ts";
import { hashPassword, nowIso } from "./store.ts";

export { getNeonConnectionString };

let pool: Pool | null = null;
let schemaReady = false;
let schemaInitPromise: Promise<void> | null = null;

export function isNeonConfigured(): boolean {
  const conn = getNeonConnectionString();
  return /^postgres(?:ql)?:\/\//i.test(conn);
}

export function getPool(): Pool | null {
  const conn = getNeonConnectionString();
  if (!/^postgres(?:ql)?:\/\//i.test(conn)) return null;

  if (!pool) {
    const isLocal = /localhost|127\.0\.0\.1/i.test(conn);
    pool = new Pool({
      connectionString: conn,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });

    pool.on("error", (err) => {
      console.error("[Neon PostgreSQL] Errore inatteso del pool:", err.message);
    });
  }
  return pool;
}

export async function neonQuery<T extends QueryResultRow = any>(
  text: string,
  params: any[] = []
): Promise<QueryResult<T>> {
  const p = getPool();
  if (!p) {
    throw new Error("Database Neon non configurato (variabile DATABASE_URL mancante).");
  }
  await ensureNeonSchema();
  return p.query<T>(text, params);
}

export async function withNeonTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const p = getPool();
  if (!p) {
    throw new Error("Database Neon non configurato (variabile DATABASE_URL mancante).");
  }
  await ensureNeonSchema();
  const client = await p.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureNeonSchema(): Promise<void> {
  if (schemaReady) return;
  if (schemaInitPromise) return schemaInitPromise;

  const p = getPool();
  if (!p) return;

  schemaInitPromise = (async () => {
    await p.query(`
      CREATE TABLE IF NOT EXISTS profili (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'privato',
        telefono TEXT DEFAULT '',
        avatar_url TEXT,
        suspended BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS aziende (
        id TEXT PRIMARY KEY,
        owner_id TEXT,
        nome TEXT NOT NULL,
        categorie TEXT[] NOT NULL DEFAULT '{}',
        zone TEXT[] NOT NULL DEFAULT '{}',
        piva TEXT DEFAULT '',
        descrizione TEXT DEFAULT '',
        telefono TEXT DEFAULT '',
        tipo_telefono TEXT DEFAULT '',
        email TEXT DEFAULT '',
        indirizzo TEXT DEFAULT '',
        sito TEXT DEFAULT '',
        whatsapp TEXT DEFAULT '',
        logo_url TEXT,
        foto JSONB NOT NULL DEFAULT '[]'::jsonb,
        docs JSONB NOT NULL DEFAULT '[]'::jsonb,
        docs_uploaded_at TIMESTAMPTZ,
        verified BOOLEAN NOT NULL DEFAULT TRUE,
        verificata BOOLEAN NOT NULL DEFAULT TRUE,
        is_claimed BOOLEAN NOT NULL DEFAULT FALSE,
        is_verified BOOLEAN NOT NULL DEFAULT TRUE,
        is_premium BOOLEAN NOT NULL DEFAULT FALSE,
        verification_status TEXT NOT NULL DEFAULT 'verificata',
        verified_at TIMESTAMPTZ,
        plan TEXT NOT NULL DEFAULT 'free',
        piano TEXT NOT NULL DEFAULT 'free',
        subscription_status TEXT NOT NULL DEFAULT 'none',
        founder50 BOOLEAN NOT NULL DEFAULT FALSE,
        trial_used BOOLEAN NOT NULL DEFAULT FALSE,
        trial_ends_at TIMESTAMPTZ,
        emergenze BOOLEAN NOT NULL DEFAULT FALSE,
        emergenze_weekend BOOLEAN NOT NULL DEFAULT FALSE,
        emergenze_notturno BOOLEAN NOT NULL DEFAULT FALSE,
        emergenze_telefono TEXT DEFAULT '',
        location JSONB,
        rating NUMERIC(3,2) NOT NULL DEFAULT 0,
        recensioni_count INTEGER NOT NULL DEFAULT 0,
        created_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_aziende_created_at ON aziende (created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_aziende_categorie ON aziende USING GIN (categorie);
      CREATE INDEX IF NOT EXISTS idx_aziende_zone ON aziende USING GIN (zone);
      CREATE INDEX IF NOT EXISTS idx_aziende_owner_id ON aziende (owner_id);

      CREATE TABLE IF NOT EXISTS mercatino (
        id TEXT PRIMARY KEY,
        tipo TEXT NOT NULL DEFAULT 'noleggio',
        titolo TEXT NOT NULL,
        descrizione TEXT DEFAULT '',
        categoria TEXT NOT NULL DEFAULT 'Altro',
        sottocategoria TEXT,
        comune TEXT DEFAULT '',
        zona TEXT DEFAULT '',
        prezzo NUMERIC(12,2) NOT NULL DEFAULT 0,
        unita TEXT NOT NULL DEFAULT 'giorno',
        unita_misura TEXT NOT NULL DEFAULT 'giorno',
        stato TEXT,
        cauzione NUMERIC(12,2),
        disponibile BOOLEAN NOT NULL DEFAULT TRUE,
        attivo BOOLEAN NOT NULL DEFAULT TRUE,
        venduto BOOLEAN NOT NULL DEFAULT FALSE,
        azienda_id TEXT DEFAULT '',
        azienda_nome TEXT DEFAULT '',
        azienda_verified BOOLEAN NOT NULL DEFAULT FALSE,
        azienda_telefono TEXT DEFAULT '',
        contatto_telefono TEXT DEFAULT '',
        venditore_privato BOOLEAN NOT NULL DEFAULT FALSE,
        owner_id TEXT DEFAULT '',
        immagine_url TEXT,
        foto JSONB NOT NULL DEFAULT '[]'::jsonb,
        rating NUMERIC(3,2) NOT NULL DEFAULT 0,
        recensioni INTEGER NOT NULL DEFAULT 0,
        created_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_mercatino_tipo_created ON mercatino (tipo, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_mercatino_disponibile ON mercatino (disponibile, attivo, venduto);

      CREATE TABLE IF NOT EXISTS statistiche_sito (
        id TEXT PRIMARY KEY,
        count BIGINT NOT NULL DEFAULT 0,
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS recensioni (
        id TEXT PRIMARY KEY,
        richiesta_id TEXT,
        azienda_id TEXT NOT NULL,
        client_id TEXT,
        client_name TEXT NOT NULL,
        voto INTEGER NOT NULL DEFAULT 5,
        commento TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_recensioni_azienda ON recensioni (azienda_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS offerte_lavoro (
        id TEXT PRIMARY KEY,
        titolo TEXT NOT NULL,
        descrizione TEXT DEFAULT '',
        zona TEXT DEFAULT '',
        tipo_contratto TEXT NOT NULL DEFAULT 'Full-time',
        retribuzione TEXT,
        contatto_email TEXT,
        contatto_telefono TEXT,
        in_evidenza BOOLEAN NOT NULL DEFAULT FALSE,
        attivo BOOLEAN NOT NULL DEFAULT TRUE,
        azienda_id TEXT NOT NULL,
        azienda_nome TEXT DEFAULT '',
        azienda_verified BOOLEAN NOT NULL DEFAULT FALSE,
        owner_id TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS idx_offerte_azienda ON offerte_lavoro (azienda_id, attivo, created_at DESC);

      CREATE TABLE IF NOT EXISTS preferiti (
        user_id TEXT NOT NULL,
        azienda_id TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, azienda_id)
      );

      CREATE TABLE IF NOT EXISTS preferiti_annunci (
        user_id TEXT NOT NULL,
        annuncio_id TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, annuncio_id)
      );

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        used BOOLEAN NOT NULL DEFAULT FALSE,
        expires_at BIGINT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await p.query(
      `INSERT INTO statistiche_sito (id, count) VALUES ('homepage_visits', 0) ON CONFLICT (id) DO NOTHING`
    );

    schemaReady = true;
  })().catch((err) => {
    schemaInitPromise = null;
    throw err;
  });

  return schemaInitPromise;
}

export function resetSchemaCacheForTests() {
  schemaReady = false;
  schemaInitPromise = null;
}

export function sanitizePgError(err: any, fallback = "Errore di connessione al database PostgreSQL."): string {
  const code = String(err?.code || "");
  if (code === "23505") return "Esiste già un record con questo identificativo o valore univoco.";
  if (code === "23502") return "Mancano alcuni campi obbligatori richiesti dalla tabella.";
  if (code === "22P02") return "Formato non valido per uno dei valori numerici, array o JSON.";
  if (code === "42P01") return "Tabella non trovata su Neon. Inizializza prima lo schema.";
  if (code === "28P01" || code === "28000") return "Autenticazione al database Neon fallita. Verifica DATABASE_URL.";
  if (code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "ETIMEDOUT") {
    return "Impossibile raggiungere il server PostgreSQL di Neon. Verifica la connessione e SSL.";
  }
  return fallback;
}

// ---------- ROW MAPPERS ----------

export function mapProfiloRow(r: any) {
  if (!r) return null;
  return {
    id: String(r.id),
    email: String(r.email),
    name: String(r.name || ""),
    role: r.role || "privato",
    telefono: r.telefono || "",
    avatar_url: r.avatar_url || null,
    suspended: Boolean(r.suspended),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIso()),
  };
}

export function mapAziendaRow(r: any, dropOwner = false) {
  if (!r) return null;
  const hasOwner = Boolean(r.owner_id);
  const isClaimed =
    r.is_claimed !== undefined && r.is_claimed !== null ? Boolean(r.is_claimed) : hasOwner;
  const isVerified = Boolean(r.is_verified ?? r.verificata ?? r.verified);
  const isPremium = Boolean(r.is_premium || r.piano === "pro" || r.plan === "pro");
  const plan = isPremium ? "pro" : r.plan || r.piano || "free";

  const out: any = {
    id: String(r.id),
    nome: String(r.nome || ""),
    categorie: Array.isArray(r.categorie) ? r.categorie : [],
    zone: Array.isArray(r.zone) ? r.zone : [],
    piva: r.piva || "",
    descrizione: r.descrizione || "",
    telefono: r.telefono || "",
    tipo_telefono: r.tipo_telefono || "",
    email: r.email || "",
    indirizzo: r.indirizzo || "",
    sito: r.sito || "",
    whatsapp: r.whatsapp || "",
    logo: r.logo_url || r.logo || null,
    logo_url: r.logo_url || r.logo || null,
    foto: Array.isArray(r.foto) ? r.foto : [],
    docs: Array.isArray(r.docs) ? r.docs : [],
    verified: hasOwner ? Boolean(r.verified || r.verificata || r.is_verified) : isVerified,
    verificata: isVerified,
    is_claimed: isClaimed,
    is_verified: isVerified,
    is_premium: isPremium,
    unclaimed: hasOwner ? false : !isClaimed,
    verification_status: r.verification_status || (isVerified ? "verificata" : "none"),
    plan,
    piano: plan,
    subscription_status: r.subscription_status || (plan === "pro" ? "active" : "none"),
    founder50: Boolean(r.founder50),
    trial_used: Boolean(r.trial_used),
    trial_ends_at:
      r.trial_ends_at instanceof Date ? r.trial_ends_at.toISOString() : r.trial_ends_at || null,
    emergenze: Boolean(r.emergenze),
    emergenze_weekend: Boolean(r.emergenze_weekend),
    emergenze_notturno: Boolean(r.emergenze_notturno),
    emergenze_telefono: r.emergenze_telefono || "",
    location: r.location || null,
    rating: Number(r.rating) || 0,
    recensioni: Number(r.recensioni_count ?? r.recensioni ?? 0),
    recensioni_count: Number(r.recensioni_count ?? r.recensioni ?? 0),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIso()),
  };
  if (!dropOwner) {
    out.owner_id = r.owner_id || "";
  }
  return out;
}

export function mapMercatinoRow(r: any, dropOwner = true) {
  if (!r) return null;
  const out: any = {
    id: String(r.id),
    tipo: String(r.tipo || "noleggio"),
    titolo: String(r.titolo || ""),
    descrizione: r.descrizione || "",
    categoria: String(r.categoria || "Altro"),
    sottocategoria: r.sottocategoria || null,
    comune: r.comune || r.zona || "",
    zona: r.zona || r.comune || "",
    prezzo: Number(r.prezzo) || 0,
    unita: r.unita || r.unita_misura || "giorno",
    unita_misura: r.unita_misura || r.unita || "giorno",
    stato: r.stato || null,
    cauzione: r.cauzione !== null && r.cauzione !== undefined ? Number(r.cauzione) : null,
    disponibile: r.disponibile !== false,
    attivo: r.attivo !== false,
    venduto: Boolean(r.venduto),
    azienda_id: r.azienda_id || "",
    azienda_nome: r.azienda_nome || "",
    azienda_verified: Boolean(r.azienda_verified),
    azienda_telefono: r.azienda_telefono || r.contatto_telefono || "",
    contatto_telefono: r.contatto_telefono || r.azienda_telefono || "",
    venditore_privato: Boolean(r.venditore_privato),
    immagine_url: r.immagine_url || null,
    foto: Array.isArray(r.foto) ? r.foto : [],
    rating: Number(r.rating) || 0,
    recensioni: Number(r.recensioni) || 0,
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIso()),
  };
  if (!dropOwner) {
    out.owner_id = r.owner_id || "";
  }
  return out;
}

// ---------- ADMIN IMPORT: NORMALIZATION & PARSING ----------

export function newUuidOrHex(): string {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(12).toString("hex");
}

export function normalizeBoolean(val: unknown, fallback = false): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  if (val === null || val === undefined) return fallback;
  const s = String(val).trim().toLowerCase();
  if (s === "") return fallback;
  if (["true", "1", "yes", "si", "sì", "vero", "y", "t"].includes(s)) return true;
  if (["false", "0", "no", "falso", "n", "f"].includes(s)) return false;
  return fallback;
}

export function normalizeNumber(val: unknown, fallback: number | null = 0): number | null {
  if (val === null || val === undefined || val === "") return fallback;
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val)
    .trim()
    .replace(/[€\s]/g, "")
    .replace(/,(?=\d{1,2}$)/, ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Converte qualsiasi rappresentazione (array JS, stringa JSON, literal Postgres {a,b},
 * oppure CSV/pipe/punto-e-virgola) in un array PostgreSQL TEXT[] sicuro.
 */
export function normalizeTextArray(val: unknown): string[] {
  if (val === null || val === undefined) return [];
  if (Array.isArray(val)) {
    return val
      .map((item) => String(item ?? "").trim())
      .filter((s) => s.length > 0);
  }
  const raw = String(val).trim();
  if (!raw || raw === "[]" || raw === "{}" || raw.toLowerCase() === "null") return [];

  // 1. JSON array string: '["Idraulica","Edilizia"]'
  if (raw.startsWith("[") && raw.endsWith("]")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x ?? "").trim()).filter(Boolean);
      }
    } catch {
      /* fallback ai separatori testuali */
    }
  }

  // 2. Postgres literal array: '{Idraulica,"Termoidraulica e Clima"}'
  if (raw.startsWith("{") && raw.endsWith("}")) {
    const inner = raw.slice(1, -1).trim();
    if (!inner) return [];
    const items: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === "\\" && i + 1 < inner.length) {
        current += inner[++i];
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        if (current.trim()) items.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    if (current.trim()) items.push(current.trim());
    return items;
  }

  // 3. Stringa separata da pipe, punto e virgola o virgola
  const sep = raw.includes("|") ? "|" : raw.includes(";") ? ";" : ",";
  return raw
    .split(sep)
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

/**
 * Converte stringhe JSON, stringhe doppiamente codificate, array o URL separati
 * in un valore JSONB valido per colonne come `foto`, `docs`, `location`, `metadata`.
 */
export function normalizeJsonb(val: unknown, fallback: any = [], mode: "foto" | "object" | "array" = "array"): any {
  if (val === null || val === undefined || val === "") {
    return fallback;
  }

  let current: any = val;
  if (typeof current === "string") {
    let trimmed = current.trim();
    if (!trimmed || trimmed.toLowerCase() === "null") return fallback;

    // Decodifica fino a 2 livelli (per CSV con JSON doppiamente quotato)
    for (let attempt = 0; attempt < 2; attempt++) {
      if (typeof trimmed === "string" && (trimmed.startsWith("[") || trimmed.startsWith("{") || trimmed.startsWith('"'))) {
        try {
          const parsed = JSON.parse(trimmed);
          if (typeof parsed === "string") {
            trimmed = parsed.trim();
            continue;
          }
          current = parsed;
          break;
        } catch {
          break;
        }
      } else {
        break;
      }
    }

    if (typeof current === "string") {
      if (mode === "foto") {
        const parts = current
          .split(/[|\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        return parts.map((p, idx) => ({
          id: `imp-${idx + 1}-${crypto.randomBytes(4).toString("hex")}`,
          path: p,
          filename: p.split("/").pop() || `foto-${idx + 1}.jpg`,
          created_at: nowIso(),
        }));
      }
      if (mode === "object") {
        return fallback;
      }
      return [current];
    }
  }

  if (mode === "foto") {
    const arr = Array.isArray(current) ? current : [current];
    return arr
      .filter((x) => x !== null && x !== undefined && x !== "")
      .map((item, idx) => {
        if (typeof item === "string") {
          return {
            id: `imp-${idx + 1}-${crypto.randomBytes(4).toString("hex")}`,
            path: item.trim(),
            filename: item.trim().split("/").pop() || `foto-${idx + 1}.jpg`,
            created_at: nowIso(),
          };
        }
        return {
          id: String(item.id || `imp-${idx + 1}-${crypto.randomBytes(4).toString("hex")}`),
          path: String(item.path || item.url || item.src || ""),
          filename: String(item.filename || item.name || `foto-${idx + 1}.jpg`),
          created_at: String(item.created_at || nowIso()),
        };
      })
      .filter((x) => x.path);
  }

  if (mode === "array" && !Array.isArray(current)) {
    return [current];
  }
  return current ?? fallback;
}

export function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const cleaned = csvText.replace(/^\uFEFF/, "").trim();
  if (!cleaned) return [];

  // Rileva automaticamente il separatore dall'intestazione (, oppure ; oppure \t)
  const firstNewline = cleaned.search(/\r?\n/);
  const headerLine = firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const delimiter = tabCount > semiCount && tabCount > commaCount ? "\t" : semiCount > commaCount ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field.trim());
        if (row.some((cell) => cell !== "")) rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(field.trim());
        if (row.some((cell) => cell !== "")) rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== "")) rows.push(row);

  if (rows.length < 2) {
    throw new Error("Il CSV deve contenere almeno una riga di intestazione e una riga di dati.");
  }

  const headers = rows[0].map((h) => h.trim());
  const out: Array<Record<string, string>> = [];
  for (let r = 1; r < rows.length; r++) {
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      obj[key] = rows[r][c] ?? "";
    }
    out.push(obj);
  }
  return out;
}

export function parseImportPayload(rawData: string, format: "auto" | "json" | "csv" = "auto"): Array<Record<string, any>> {
  const trimmed = String(rawData || "").replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    throw new Error("Incolla i dati JSON o CSV prima di procedere.");
  }

  const looksLikeJson =
    format === "json" ||
    (format === "auto" && (trimmed.startsWith("[") || trimmed.startsWith("{")));

  if (looksLikeJson) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((x) => x && typeof x === "object" && !Array.isArray(x));
      }
      if (parsed && typeof parsed === "object") {
        return [parsed];
      }
    } catch {
      // Supporta anche NDJSON (una riga JSON per oggetto)
      const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length > 0 && lines.every((l) => l.startsWith("{") && l.endsWith("}"))) {
        return lines.map((l) => JSON.parse(l));
      }
      if (format === "json") {
        throw new Error("JSON non valido: controlla parentesi, virgolette e virgole.");
      }
    }
  }

  return parseCsvRows(trimmed);
}

export type AllowedImportTable =
  | "aziende"
  | "mercatino"
  | "profili"
  | "statistiche_sito"
  | "recensioni"
  | "offerte_lavoro";

export const ALLOWED_IMPORT_TABLES: readonly AllowedImportTable[] = [
  "aziende",
  "mercatino",
  "profili",
  "statistiche_sito",
  "recensioni",
  "offerte_lavoro",
] as const;

export function isAllowedImportTable(table: string): table is AllowedImportTable {
  return (ALLOWED_IMPORT_TABLES as readonly string[]).includes(table);
}

export function normalizeImportRow(table: AllowedImportTable, raw: Record<string, any>): Record<string, any> {
  const now = nowIso();
  if (table === "aziende") {
    const id = String(raw.id || "").trim() || newUuidOrHex();
    const isVerified = normalizeBoolean(raw.is_verified ?? raw.verificata ?? raw.verified, true);
    const isClaimed = normalizeBoolean(raw.is_claimed, Boolean(raw.owner_id));
    const planRaw = String(raw.plan || raw.piano || (normalizeBoolean(raw.is_premium, false) ? "pro" : "free"))
      .trim()
      .toLowerCase();
    const plan = planRaw === "pro" ? "pro" : "free";
    const isPremium = normalizeBoolean(raw.is_premium, plan === "pro");

    let location = normalizeJsonb(raw.location, null, "object");
    if (!location && raw.lat != null && raw.lng != null && raw.lat !== "" && raw.lng !== "") {
      const lat = Number(raw.lat);
      const lng = Number(raw.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        location = { type: "Point", coordinates: [lng, lat] };
      }
    }

    const nome = String(raw.nome || raw.name || "").trim();
    if (!nome) throw new Error("Ogni riga della tabella 'aziende' deve avere il campo 'nome'.");

    return {
      id,
      owner_id: raw.owner_id ? String(raw.owner_id).trim() : null,
      nome,
      categorie: normalizeTextArray(raw.categorie ?? raw.categoria),
      zone: normalizeTextArray(raw.zone ?? raw.zona),
      piva: String(raw.piva || "").trim(),
      descrizione: String(raw.descrizione || "").trim(),
      telefono: String(raw.telefono || "").trim(),
      tipo_telefono: String(raw.tipo_telefono || "").trim(),
      email: String(raw.email || "").trim().toLowerCase(),
      indirizzo: String(raw.indirizzo || "").trim(),
      sito: String(raw.sito || "").trim(),
      whatsapp: String(raw.whatsapp || "").trim(),
      logo_url: raw.logo_url || raw.logo ? String(raw.logo_url || raw.logo).trim() : null,
      foto: normalizeJsonb(raw.foto, [], "foto"),
      docs: normalizeJsonb(raw.docs, [], "array"),
      verified: isVerified,
      verificata: isVerified,
      is_claimed: isClaimed,
      is_verified: isVerified,
      is_premium: isPremium,
      verification_status: String(raw.verification_status || (isVerified ? "verificata" : "none")).trim(),
      plan,
      piano: plan,
      subscription_status: String(raw.subscription_status || (plan === "pro" ? "active" : "none")).trim(),
      founder50: normalizeBoolean(raw.founder50, false),
      trial_used: normalizeBoolean(raw.trial_used, false),
      emergenze: normalizeBoolean(raw.emergenze, false),
      emergenze_weekend: normalizeBoolean(raw.emergenze_weekend, false),
      emergenze_notturno: normalizeBoolean(raw.emergenze_notturno, false),
      emergenze_telefono: String(raw.emergenze_telefono || "").trim(),
      location,
      rating: normalizeNumber(raw.rating, 0) ?? 0,
      recensioni_count: Math.max(0, Math.round(normalizeNumber(raw.recensioni_count ?? raw.recensioni, 0) ?? 0)),
      created_by_admin: true,
      created_at: raw.created_at ? String(raw.created_at).trim() : now,
    };
  }

  if (table === "mercatino") {
    const id = String(raw.id || "").trim() || newUuidOrHex();
    const titolo = String(raw.titolo || raw.title || "").trim();
    if (!titolo) throw new Error("Ogni riga della tabella 'mercatino' deve avere il campo 'titolo'.");
    const tipoRaw = String(raw.tipo || "noleggio").trim().toLowerCase();
    const tipo = ["vendita", "usato", "marketplace"].includes(tipoRaw) ? (tipoRaw === "marketplace" ? "usato" : tipoRaw) : "noleggio";
    const unita = String(raw.unita || raw.unita_misura || (tipo === "noleggio" ? "giorno" : "fisso")).trim();
    const comune = String(raw.comune || raw.zona || "").trim();
    const zona = String(raw.zona || raw.comune || "").trim();
    const disponibile = normalizeBoolean(raw.disponibile ?? raw.attivo, true);
    const venduto = normalizeBoolean(raw.venduto, false);

    return {
      id,
      tipo,
      titolo,
      descrizione: String(raw.descrizione || "").trim(),
      categoria: String(raw.categoria || "Altro").trim(),
      sottocategoria: raw.sottocategoria ? String(raw.sottocategoria).trim() : null,
      comune,
      zona,
      prezzo: normalizeNumber(raw.prezzo, 0) ?? 0,
      unita,
      unita_misura: unita,
      stato: raw.stato ? String(raw.stato).trim() : null,
      cauzione: normalizeNumber(raw.cauzione, null),
      disponibile,
      attivo: normalizeBoolean(raw.attivo ?? raw.disponibile, disponibile),
      venduto,
      azienda_id: String(raw.azienda_id || "").trim(),
      azienda_nome: String(raw.azienda_nome || "").trim(),
      azienda_verified: normalizeBoolean(raw.azienda_verified, false),
      azienda_telefono: String(raw.azienda_telefono || raw.contatto_telefono || raw.telefono || "").trim(),
      contatto_telefono: String(raw.contatto_telefono || raw.azienda_telefono || raw.telefono || "").trim(),
      venditore_privato: normalizeBoolean(raw.venditore_privato, false),
      owner_id: String(raw.owner_id || "").trim(),
      immagine_url: raw.immagine_url ? String(raw.immagine_url).trim() : null,
      foto: normalizeJsonb(raw.foto, [], "foto"),
      rating: normalizeNumber(raw.rating, 0) ?? 0,
      recensioni: Math.max(0, Math.round(normalizeNumber(raw.recensioni, 0) ?? 0)),
      created_by_admin: true,
      created_at: raw.created_at ? String(raw.created_at).trim() : now,
    };
  }

  if (table === "profili") {
    const id = String(raw.id || "").trim() || newUuidOrHex();
    const email = String(raw.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      throw new Error("Ogni riga della tabella 'profili' deve avere un'email valida.");
    }
    const name = String(raw.name || raw.nome || email.split("@")[0]).trim();
    const roleRaw = String(raw.role || raw.ruolo || "privato").trim().toLowerCase();
    const role = ["privato", "azienda", "admin"].includes(roleRaw) ? roleRaw : "privato";
    const passwordHash = raw.password_hash
      ? String(raw.password_hash).trim()
      : hashPassword(String(raw.password || crypto.randomBytes(16).toString("hex")));

    return {
      id,
      email,
      password_hash: passwordHash,
      name,
      role,
      telefono: String(raw.telefono || "").trim(),
      avatar_url: raw.avatar_url ? String(raw.avatar_url).trim() : null,
      suspended: normalizeBoolean(raw.suspended, false),
      created_at: raw.created_at ? String(raw.created_at).trim() : now,
    };
  }

  if (table === "statistiche_sito") {
    const id = String(raw.id || "homepage_visits").trim();
    return {
      id,
      count: Math.max(0, Math.round(normalizeNumber(raw.count ?? raw.valore, 0) ?? 0)),
      metadata: normalizeJsonb(raw.metadata, {}, "object"),
      updated_at: raw.updated_at ? String(raw.updated_at).trim() : now,
    };
  }

  if (table === "recensioni") {
    const id = String(raw.id || "").trim() || newUuidOrHex();
    const aziendaId = String(raw.azienda_id || "").trim();
    if (!aziendaId) throw new Error("Ogni recensione deve indicare 'azienda_id'.");
    return {
      id,
      richiesta_id: raw.richiesta_id ? String(raw.richiesta_id).trim() : null,
      azienda_id: aziendaId,
      client_id: raw.client_id ? String(raw.client_id).trim() : null,
      client_name: String(raw.client_name || raw.autore || "Cliente").trim(),
      voto: Math.min(5, Math.max(1, Math.round(normalizeNumber(raw.voto, 5) ?? 5))),
      commento: String(raw.commento || "").trim(),
      created_at: raw.created_at ? String(raw.created_at).trim() : now,
    };
  }

  // offerte_lavoro
  const id = String(raw.id || "").trim() || newUuidOrHex();
  const titolo = String(raw.titolo || "").trim();
  const aziendaId = String(raw.azienda_id || "").trim();
  if (!titolo || !aziendaId) {
    throw new Error("Ogni offerta di lavoro deve avere almeno 'titolo' e 'azienda_id'.");
  }
  return {
    id,
    titolo,
    descrizione: String(raw.descrizione || "").trim(),
    zona: String(raw.zona || "").trim(),
    tipo_contratto: String(raw.tipo_contratto || "Full-time").trim(),
    retribuzione: raw.retribuzione ? String(raw.retribuzione).trim() : null,
    contatto_email: raw.contatto_email ? String(raw.contatto_email).trim() : null,
    contatto_telefono: raw.contatto_telefono ? String(raw.contatto_telefono).trim() : null,
    in_evidenza: normalizeBoolean(raw.in_evidenza, false),
    attivo: normalizeBoolean(raw.attivo, true),
    azienda_id: aziendaId,
    azienda_nome: String(raw.azienda_nome || "").trim(),
    azienda_verified: normalizeBoolean(raw.azienda_verified, false),
    owner_id: String(raw.owner_id || "").trim(),
    created_at: raw.created_at ? String(raw.created_at).trim() : now,
  };
}

export async function importRowsIntoNeon(
  table: AllowedImportTable,
  rawRows: Array<Record<string, any>>,
  mode: "upsert" | "skip" = "upsert"
) {
  if (!isNeonConfigured()) {
    throw new Error("Database Neon non configurato. Imposta DATABASE_URL sul server.");
  }
  if (rawRows.length === 0) {
    throw new Error("Nessuna riga valida da importare.");
  }
  if (rawRows.length > 500) {
    throw new Error("Massimo 500 righe per singola importazione.");
  }

  const normalized = rawRows.map((r, idx) => {
    try {
      return normalizeImportRow(table, r);
    } catch (e: any) {
      throw new Error(`Riga ${idx + 1}: ${e?.message || "dati non validi"}`);
    }
  });

  return withNeonTransaction(async (client) => {
    let imported = 0;
    let skipped = 0;

    for (const row of normalized) {
      if (table === "aziende") {
        const conflictSql =
          mode === "upsert"
            ? `ON CONFLICT (id) DO UPDATE SET
                 owner_id = COALESCE(EXCLUDED.owner_id, aziende.owner_id),
                 nome = EXCLUDED.nome,
                 categorie = EXCLUDED.categorie,
                 zone = EXCLUDED.zone,
                 piva = EXCLUDED.piva,
                 descrizione = EXCLUDED.descrizione,
                 telefono = EXCLUDED.telefono,
                 tipo_telefono = EXCLUDED.tipo_telefono,
                 email = EXCLUDED.email,
                 indirizzo = EXCLUDED.indirizzo,
                 sito = EXCLUDED.sito,
                 whatsapp = EXCLUDED.whatsapp,
                 logo_url = COALESCE(EXCLUDED.logo_url, aziende.logo_url),
                 foto = EXCLUDED.foto,
                 docs = EXCLUDED.docs,
                 verified = EXCLUDED.verified,
                 verificata = EXCLUDED.verificata,
                 is_claimed = EXCLUDED.is_claimed,
                 is_verified = EXCLUDED.is_verified,
                 is_premium = EXCLUDED.is_premium,
                 verification_status = EXCLUDED.verification_status,
                 plan = EXCLUDED.plan,
                 piano = EXCLUDED.piano,
                 subscription_status = EXCLUDED.subscription_status,
                 emergenze = EXCLUDED.emergenze,
                 emergenze_weekend = EXCLUDED.emergenze_weekend,
                 emergenze_notturno = EXCLUDED.emergenze_notturno,
                 emergenze_telefono = EXCLUDED.emergenze_telefono,
                 location = COALESCE(EXCLUDED.location, aziende.location),
                 rating = EXCLUDED.rating,
                 recensioni_count = EXCLUDED.recensioni_count`
            : `ON CONFLICT (id) DO NOTHING`;

        const res = await client.query(
          `INSERT INTO aziende (
             id, owner_id, nome, categorie, zone, piva, descrizione, telefono, tipo_telefono,
             email, indirizzo, sito, whatsapp, logo_url, foto, docs,
             verified, verificata, is_claimed, is_verified, is_premium, verification_status,
             plan, piano, subscription_status, founder50, trial_used,
             emergenze, emergenze_weekend, emergenze_notturno, emergenze_telefono,
             location, rating, recensioni_count, created_by_admin, created_at
           ) VALUES (
             $1, $2, $3, $4::text[], $5::text[], $6, $7, $8, $9,
             $10, $11, $12, $13, $14, $15::jsonb, $16::jsonb,
             $17, $18, $19, $20, $21, $22,
             $23, $24, $25, $26, $27,
             $28, $29, $30, $31,
             $32::jsonb, $33, $34, $35, $36::timestamptz
           ) ${conflictSql}`,
          [
            row.id,
            row.owner_id,
            row.nome,
            row.categorie,
            row.zone,
            row.piva,
            row.descrizione,
            row.telefono,
            row.tipo_telefono,
            row.email,
            row.indirizzo,
            row.sito,
            row.whatsapp,
            row.logo_url,
            JSON.stringify(row.foto),
            JSON.stringify(row.docs),
            row.verified,
            row.verificata,
            row.is_claimed,
            row.is_verified,
            row.is_premium,
            row.verification_status,
            row.plan,
            row.piano,
            row.subscription_status,
            row.founder50,
            row.trial_used,
            row.emergenze,
            row.emergenze_weekend,
            row.emergenze_notturno,
            row.emergenze_telefono,
            row.location ? JSON.stringify(row.location) : null,
            row.rating,
            row.recensioni_count,
            row.created_by_admin,
            row.created_at,
          ]
        );
        if ((res.rowCount || 0) > 0) imported++;
        else skipped++;
      } else if (table === "mercatino") {
        const conflictSql =
          mode === "upsert"
            ? `ON CONFLICT (id) DO UPDATE SET
                 tipo = EXCLUDED.tipo,
                 titolo = EXCLUDED.titolo,
                 descrizione = EXCLUDED.descrizione,
                 categoria = EXCLUDED.categoria,
                 sottocategoria = EXCLUDED.sottocategoria,
                 comune = EXCLUDED.comune,
                 zona = EXCLUDED.zona,
                 prezzo = EXCLUDED.prezzo,
                 unita = EXCLUDED.unita,
                 unita_misura = EXCLUDED.unita_misura,
                 stato = EXCLUDED.stato,
                 cauzione = EXCLUDED.cauzione,
                 disponibile = EXCLUDED.disponibile,
                 attivo = EXCLUDED.attivo,
                 venduto = EXCLUDED.venduto,
                 azienda_id = EXCLUDED.azienda_id,
                 azienda_nome = EXCLUDED.azienda_nome,
                 azienda_verified = EXCLUDED.azienda_verified,
                 azienda_telefono = EXCLUDED.azienda_telefono,
                 contatto_telefono = EXCLUDED.contatto_telefono,
                 venditore_privato = EXCLUDED.venditore_privato,
                 owner_id = EXCLUDED.owner_id,
                 immagine_url = COALESCE(EXCLUDED.immagine_url, mercatino.immagine_url),
                 foto = EXCLUDED.foto,
                 rating = EXCLUDED.rating,
                 recensioni = EXCLUDED.recensioni`
            : `ON CONFLICT (id) DO NOTHING`;

        const res = await client.query(
          `INSERT INTO mercatino (
             id, tipo, titolo, descrizione, categoria, sottocategoria, comune, zona,
             prezzo, unita, unita_misura, stato, cauzione, disponibile, attivo, venduto,
             azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono,
             venditore_privato, owner_id, immagine_url, foto, rating, recensioni,
             created_by_admin, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8,
             $9, $10, $11, $12, $13, $14, $15, $16,
             $17, $18, $19, $20, $21,
             $22, $23, $24, $25::jsonb, $26, $27,
             $28, $29::timestamptz
           ) ${conflictSql}`,
          [
            row.id,
            row.tipo,
            row.titolo,
            row.descrizione,
            row.categoria,
            row.sottocategoria,
            row.comune,
            row.zona,
            row.prezzo,
            row.unita,
            row.unita_misura,
            row.stato,
            row.cauzione,
            row.disponibile,
            row.attivo,
            row.venduto,
            row.azienda_id,
            row.azienda_nome,
            row.azienda_verified,
            row.azienda_telefono,
            row.contatto_telefono,
            row.venditore_privato,
            row.owner_id,
            row.immagine_url,
            JSON.stringify(row.foto),
            row.rating,
            row.recensioni,
            row.created_by_admin,
            row.created_at,
          ]
        );
        if ((res.rowCount || 0) > 0) imported++;
        else skipped++;
      } else if (table === "profili") {
        const conflictSql =
          mode === "upsert"
            ? `ON CONFLICT (id) DO UPDATE SET
                 email = EXCLUDED.email,
                 name = EXCLUDED.name,
                 role = EXCLUDED.role,
                 telefono = EXCLUDED.telefono,
                 avatar_url = COALESCE(EXCLUDED.avatar_url, profili.avatar_url),
                 suspended = EXCLUDED.suspended`
            : `ON CONFLICT DO NOTHING`;

        const res = await client.query(
          `INSERT INTO profili (id, email, password_hash, name, role, telefono, avatar_url, suspended, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz)
           ${conflictSql}`,
          [
            row.id,
            row.email,
            row.password_hash,
            row.name,
            row.role,
            row.telefono,
            row.avatar_url,
            row.suspended,
            row.created_at,
          ]
        );
        if ((res.rowCount || 0) > 0) imported++;
        else skipped++;
      } else if (table === "statistiche_sito") {
        const conflictSql =
          mode === "upsert"
            ? `ON CONFLICT (id) DO UPDATE SET
                 count = EXCLUDED.count,
                 metadata = EXCLUDED.metadata,
                 updated_at = EXCLUDED.updated_at`
            : `ON CONFLICT (id) DO NOTHING`;

        const res = await client.query(
          `INSERT INTO statistiche_sito (id, count, metadata, updated_at)
           VALUES ($1, $2, $3::jsonb, $4::timestamptz)
           ${conflictSql}`,
          [row.id, row.count, JSON.stringify(row.metadata), row.updated_at]
        );
        if ((res.rowCount || 0) > 0) imported++;
        else skipped++;
      } else if (table === "recensioni") {
        const conflictSql =
          mode === "upsert"
            ? `ON CONFLICT (id) DO UPDATE SET
                 voto = EXCLUDED.voto,
                 commento = EXCLUDED.commento,
                 client_name = EXCLUDED.client_name`
            : `ON CONFLICT (id) DO NOTHING`;

        const res = await client.query(
          `INSERT INTO recensioni (id, richiesta_id, azienda_id, client_id, client_name, voto, commento, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)
           ${conflictSql}`,
          [
            row.id,
            row.richiesta_id,
            row.azienda_id,
            row.client_id,
            row.client_name,
            row.voto,
            row.commento,
            row.created_at,
          ]
        );
        if ((res.rowCount || 0) > 0) imported++;
        else skipped++;
      } else if (table === "offerte_lavoro") {
        const conflictSql =
          mode === "upsert"
            ? `ON CONFLICT (id) DO UPDATE SET
                 titolo = EXCLUDED.titolo,
                 descrizione = EXCLUDED.descrizione,
                 zona = EXCLUDED.zona,
                 tipo_contratto = EXCLUDED.tipo_contratto,
                 retribuzione = EXCLUDED.retribuzione,
                 contatto_email = EXCLUDED.contatto_email,
                 contatto_telefono = EXCLUDED.contatto_telefono,
                 in_evidenza = EXCLUDED.in_evidenza,
                 attivo = EXCLUDED.attivo`
            : `ON CONFLICT (id) DO NOTHING`;

        const res = await client.query(
          `INSERT INTO offerte_lavoro (
             id, titolo, descrizione, zona, tipo_contratto, retribuzione,
             contatto_email, contatto_telefono, in_evidenza, attivo,
             azienda_id, azienda_nome, azienda_verified, owner_id, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11, $12, $13, $14, $15::timestamptz
           ) ${conflictSql}`,
          [
            row.id,
            row.titolo,
            row.descrizione,
            row.zona,
            row.tipo_contratto,
            row.retribuzione,
            row.contatto_email,
            row.contatto_telefono,
            row.in_evidenza,
            row.attivo,
            row.azienda_id,
            row.azienda_nome,
            row.azienda_verified,
            row.owner_id,
            row.created_at,
          ]
        );
        if ((res.rowCount || 0) > 0) imported++;
        else skipped++;
      }
    }

    return {
      total: normalized.length,
      imported,
      skipped,
    };
  });
}
