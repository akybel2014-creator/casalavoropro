import { getNeonGestionaleConnectionString } from "./env.ts";
import { nowIsoCore } from "./neon-core.ts";

export interface GestionaleCliente {
  id: string;
  nome: string;
  telefono: string;
  email: string;
  indirizzo: string;
  piva_cf: string;
  note: string;
  updated_at: string;
}

export interface GestionaleCantiere {
  id: string;
  titolo: string;
  cliente_id: string;
  cliente_nome: string;
  indirizzo: string;
  categoria: string;
  data_inizio: string;
  data_fine: string;
  stato: "pianificato" | "in_corso" | "completato" | "fatturato";
  importo_preventivo: number;
  costi_materiali: number;
  note: string;
  updated_at: string;
}

export interface GestionaleMovimento {
  id: string;
  tipo: "preventivo" | "fattura" | "spesa";
  numero: string;
  titolo: string;
  cliente_nome: string;
  cantiere_id: string;
  data: string;
  importo: number;
  stato: "bozza" | "inviato" | "accettato" | "pagato";
  note: string;
  updated_at: string;
}

export interface GestionaleScadenza {
  id: string;
  titolo: string;
  data: string;
  ora: string;
  tipo: "sopralluogo" | "cantiere" | "fiscale" | "materiali";
  completato: boolean;
  note: string;
  updated_at: string;
}

export interface GestionaleSnapshot {
  version: number;
  updated_at: string;
  last_synced_at: string | null;
  clienti: GestionaleCliente[];
  cantieri: GestionaleCantiere[];
  movimenti: GestionaleMovimento[];
  scadenze: GestionaleScadenza[];
  deleted_ids: Record<string, string>;
}

export const GESTIONALE_SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS gestionale_workspaces (
    user_id TEXT PRIMARY KEY,
    user_email TEXT NOT NULL DEFAULT '',
    azienda_nome TEXT NOT NULL DEFAULT '',
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    client_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_gestionale_synced_at ON gestionale_workspaces (synced_at DESC)`,
];

export function isNeonGestionaleConfiguredCore(): boolean {
  const conn = getNeonGestionaleConnectionString();
  return /^postgres(?:ql)?:\/\//i.test(conn);
}

function safeStr(val: unknown, maxLen = 500): string {
  if (val === null || val === undefined) return "";
  return String(val).trim().slice(0, maxLen);
}

function safeNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function safeIso(val: unknown, fallback: string): string {
  const s = safeStr(val, 64);
  if (!s) return fallback;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : fallback;
}

export function sanitizeGestionaleSnapshot(raw: unknown): GestionaleSnapshot {
  const now = nowIsoCore();
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, any>) : {};

  const rawClienti = Array.isArray(obj.clienti) ? obj.clienti.slice(0, 1000) : [];
  const rawCantieri = Array.isArray(obj.cantieri) ? obj.cantieri.slice(0, 1000) : [];
  const rawMovimenti = Array.isArray(obj.movimenti) ? obj.movimenti.slice(0, 2000) : [];
  const rawScadenze = Array.isArray(obj.scadenze) ? obj.scadenze.slice(0, 1000) : [];

  const clienti: GestionaleCliente[] = rawClienti
    .filter((c) => c && typeof c === "object")
    .map((c) => ({
      id: safeStr(c.id, 80),
      nome: safeStr(c.nome, 180),
      telefono: safeStr(c.telefono, 60),
      email: safeStr(c.email, 180),
      indirizzo: safeStr(c.indirizzo, 240),
      piva_cf: safeStr(c.piva_cf, 60),
      note: safeStr(c.note, 2000),
      updated_at: safeIso(c.updated_at, now),
    }))
    .filter((c) => c.id && c.nome);

  const validStatiCantiere = new Set(["pianificato", "in_corso", "completato", "fatturato"]);
  const cantieri: GestionaleCantiere[] = rawCantieri
    .filter((c) => c && typeof c === "object")
    .map((c) => {
      const statoRaw = safeStr(c.stato, 30);
      return {
        id: safeStr(c.id, 80),
        titolo: safeStr(c.titolo, 200),
        cliente_id: safeStr(c.cliente_id, 80),
        cliente_nome: safeStr(c.cliente_nome, 180),
        indirizzo: safeStr(c.indirizzo, 240),
        categoria: safeStr(c.categoria, 100),
        data_inizio: safeStr(c.data_inizio, 30),
        data_fine: safeStr(c.data_fine, 30),
        stato: (validStatiCantiere.has(statoRaw) ? statoRaw : "pianificato") as GestionaleCantiere["stato"],
        importo_preventivo: Math.max(0, safeNum(c.importo_preventivo)),
        costi_materiali: Math.max(0, safeNum(c.costi_materiali)),
        note: safeStr(c.note, 2000),
        updated_at: safeIso(c.updated_at, now),
      };
    })
    .filter((c) => c.id && c.titolo);

  const validTipiMov = new Set(["preventivo", "fattura", "spesa"]);
  const validStatiMov = new Set(["bozza", "inviato", "accettato", "pagato"]);
  const movimenti: GestionaleMovimento[] = rawMovimenti
    .filter((m) => m && typeof m === "object")
    .map((m) => {
      const tipoRaw = safeStr(m.tipo, 30);
      const statoRaw = safeStr(m.stato, 30);
      return {
        id: safeStr(m.id, 80),
        tipo: (validTipiMov.has(tipoRaw) ? tipoRaw : "preventivo") as GestionaleMovimento["tipo"],
        numero: safeStr(m.numero, 60),
        titolo: safeStr(m.titolo, 200),
        cliente_nome: safeStr(m.cliente_nome, 180),
        cantiere_id: safeStr(m.cantiere_id, 80),
        data: safeStr(m.data, 30),
        importo: Math.max(0, safeNum(m.importo)),
        stato: (validStatiMov.has(statoRaw) ? statoRaw : "bozza") as GestionaleMovimento["stato"],
        note: safeStr(m.note, 2000),
        updated_at: safeIso(m.updated_at, now),
      };
    })
    .filter((m) => m.id && m.titolo);

  const validTipiScad = new Set(["sopralluogo", "cantiere", "fiscale", "materiali"]);
  const scadenze: GestionaleScadenza[] = rawScadenze
    .filter((s) => s && typeof s === "object")
    .map((s) => {
      const tipoRaw = safeStr(s.tipo, 30);
      return {
        id: safeStr(s.id, 80),
        titolo: safeStr(s.titolo, 200),
        data: safeStr(s.data, 30),
        ora: safeStr(s.ora, 20),
        tipo: (validTipiScad.has(tipoRaw) ? tipoRaw : "cantiere") as GestionaleScadenza["tipo"],
        completato: Boolean(s.completato),
        note: safeStr(s.note, 2000),
        updated_at: safeIso(s.updated_at, now),
      };
    })
    .filter((s) => s.id && s.titolo);

  const deleted_ids: Record<string, string> = {};
  if (obj.deleted_ids && typeof obj.deleted_ids === "object" && !Array.isArray(obj.deleted_ids)) {
    const entries = Object.entries(obj.deleted_ids).slice(0, 2000);
    for (const [k, v] of entries) {
      const cleanKey = safeStr(k, 80);
      if (cleanKey) deleted_ids[cleanKey] = safeIso(v, now);
    }
  }

  return {
    version: 1,
    updated_at: safeIso(obj.updated_at, now),
    last_synced_at: obj.last_synced_at ? safeIso(obj.last_synced_at, now) : null,
    clienti,
    cantieri,
    movimenti,
    scadenze,
    deleted_ids,
  };
}
