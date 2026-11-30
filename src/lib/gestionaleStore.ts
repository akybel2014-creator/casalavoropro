import { api } from "@/lib/api";

export const GESTIONALE_STORAGE_KEY = "casalavoropro_gestionale_v1";

export type CantiereStato = "pianificato" | "in_corso" | "completato" | "fatturato";
export type MovimentoTipo = "preventivo" | "fattura" | "spesa";
export type MovimentoStato = "bozza" | "inviato" | "accettato" | "pagato";
export type ScadenzaTipo = "sopralluogo" | "cantiere" | "fiscale" | "materiali";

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
  stato: CantiereStato;
  importo_preventivo: number;
  costi_materiali: number;
  note: string;
  updated_at: string;
}

export interface GestionaleMovimento {
  id: string;
  tipo: MovimentoTipo;
  numero: string;
  titolo: string;
  cliente_nome: string;
  cantiere_id: string;
  data: string;
  importo: number;
  stato: MovimentoStato;
  note: string;
  updated_at: string;
}

export interface GestionaleScadenza {
  id: string;
  titolo: string;
  data: string;
  ora: string;
  tipo: ScadenzaTipo;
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

export function createGestionaleId(prefix = "gest"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptySnapshot(): GestionaleSnapshot {
  return {
    version: 1,
    updated_at: new Date().toISOString(),
    last_synced_at: null,
    clienti: [],
    cantieri: [],
    movimenti: [],
    scadenze: [],
    deleted_ids: {},
  };
}

export function normalizeSnapshot(raw: unknown): GestionaleSnapshot {
  const base = createEmptySnapshot();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const obj = raw as Record<string, any>;
  const now = new Date().toISOString();

  const clienti: GestionaleCliente[] = (Array.isArray(obj.clienti) ? obj.clienti : [])
    .filter((c) => c && typeof c === "object" && String(c.nome || "").trim())
    .map((c) => ({
      id: String(c.id || createGestionaleId("cli")),
      nome: String(c.nome || "").trim(),
      telefono: String(c.telefono || "").trim(),
      email: String(c.email || "").trim(),
      indirizzo: String(c.indirizzo || "").trim(),
      piva_cf: String(c.piva_cf || "").trim(),
      note: String(c.note || "").trim(),
      updated_at: String(c.updated_at || now),
    }));

  const validStatiCantiere: CantiereStato[] = ["pianificato", "in_corso", "completato", "fatturato"];
  const cantieri: GestionaleCantiere[] = (Array.isArray(obj.cantieri) ? obj.cantieri : [])
    .filter((c) => c && typeof c === "object" && String(c.titolo || "").trim())
    .map((c) => ({
      id: String(c.id || createGestionaleId("cnt")),
      titolo: String(c.titolo || "").trim(),
      cliente_id: String(c.cliente_id || ""),
      cliente_nome: String(c.cliente_nome || "").trim(),
      indirizzo: String(c.indirizzo || "").trim(),
      categoria: String(c.categoria || "").trim(),
      data_inizio: String(c.data_inizio || ""),
      data_fine: String(c.data_fine || ""),
      stato: validStatiCantiere.includes(c.stato) ? c.stato : "pianificato",
      importo_preventivo: Math.max(0, Number(c.importo_preventivo) || 0),
      costi_materiali: Math.max(0, Number(c.costi_materiali) || 0),
      note: String(c.note || "").trim(),
      updated_at: String(c.updated_at || now),
    }));

  const validTipiMov: MovimentoTipo[] = ["preventivo", "fattura", "spesa"];
  const validStatiMov: MovimentoStato[] = ["bozza", "inviato", "accettato", "pagato"];
  const movimenti: GestionaleMovimento[] = (Array.isArray(obj.movimenti) ? obj.movimenti : [])
    .filter((m) => m && typeof m === "object" && String(m.titolo || "").trim())
    .map((m) => ({
      id: String(m.id || createGestionaleId("mov")),
      tipo: validTipiMov.includes(m.tipo) ? m.tipo : "preventivo",
      numero: String(m.numero || "").trim(),
      titolo: String(m.titolo || "").trim(),
      cliente_nome: String(m.cliente_nome || "").trim(),
      cantiere_id: String(m.cantiere_id || ""),
      data: String(m.data || ""),
      importo: Math.max(0, Number(m.importo) || 0),
      stato: validStatiMov.includes(m.stato) ? m.stato : "bozza",
      note: String(m.note || "").trim(),
      updated_at: String(m.updated_at || now),
    }));

  const validTipiScad: ScadenzaTipo[] = ["sopralluogo", "cantiere", "fiscale", "materiali"];
  const scadenze: GestionaleScadenza[] = (Array.isArray(obj.scadenze) ? obj.scadenze : [])
    .filter((s) => s && typeof s === "object" && String(s.titolo || "").trim())
    .map((s) => ({
      id: String(s.id || createGestionaleId("scd")),
      titolo: String(s.titolo || "").trim(),
      data: String(s.data || ""),
      ora: String(s.ora || ""),
      tipo: validTipiScad.includes(s.tipo) ? s.tipo : "cantiere",
      completato: Boolean(s.completato),
      note: String(s.note || "").trim(),
      updated_at: String(s.updated_at || now),
    }));

  const deleted_ids: Record<string, string> = {};
  if (obj.deleted_ids && typeof obj.deleted_ids === "object" && !Array.isArray(obj.deleted_ids)) {
    for (const [k, v] of Object.entries(obj.deleted_ids)) {
      if (k) deleted_ids[k] = String(v || now);
    }
  }

  return {
    version: 1,
    updated_at: String(obj.updated_at || now),
    last_synced_at: obj.last_synced_at ? String(obj.last_synced_at) : null,
    clienti,
    cantieri,
    movimenti,
    scadenze,
    deleted_ids,
  };
}

export function loadLocalGestionale(): GestionaleSnapshot {
  if (typeof window === "undefined") return createEmptySnapshot();
  try {
    const raw = localStorage.getItem(GESTIONALE_STORAGE_KEY);
    if (!raw) return createEmptySnapshot();
    return normalizeSnapshot(JSON.parse(raw));
  } catch {
    return createEmptySnapshot();
  }
}

export function saveLocalGestionale(snapshot: GestionaleSnapshot, bumpUpdatedAt = true): GestionaleSnapshot {
  const next: GestionaleSnapshot = {
    ...snapshot,
    version: 1,
    updated_at: bumpUpdatedAt ? new Date().toISOString() : snapshot.updated_at,
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(GESTIONALE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignora quota/storage ristretto */
    }
  }
  return next;
}

function mergeListById<T extends { id: string; updated_at: string }>(
  localList: T[],
  remoteList: T[],
  deletedIds: Record<string, string>
): T[] {
  const byId = new Map<string, T>();
  for (const item of [...remoteList, ...localList]) {
    const delAt = deletedIds[item.id];
    if (delAt && Date.parse(delAt) >= Date.parse(item.updated_at || "")) {
      continue;
    }
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
    } else {
      const existingTs = Date.parse(existing.updated_at || "") || 0;
      const incomingTs = Date.parse(item.updated_at || "") || 0;
      if (incomingTs >= existingTs) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => (Date.parse(b.updated_at || "") || 0) - (Date.parse(a.updated_at || "") || 0)
  );
}

export function mergeGestionaleSnapshots(
  local: GestionaleSnapshot,
  remote: GestionaleSnapshot
): GestionaleSnapshot {
  const deleted_ids: Record<string, string> = { ...remote.deleted_ids };
  for (const [id, ts] of Object.entries(local.deleted_ids)) {
    if (!deleted_ids[id] || Date.parse(ts) > Date.parse(deleted_ids[id])) {
      deleted_ids[id] = ts;
    }
  }

  return {
    version: 1,
    updated_at: new Date().toISOString(),
    last_synced_at: remote.last_synced_at || local.last_synced_at,
    clienti: mergeListById(local.clienti, remote.clienti, deleted_ids),
    cantieri: mergeListById(local.cantieri, remote.cantieri, deleted_ids),
    movimenti: mergeListById(local.movimenti, remote.movimenti, deleted_ids),
    scadenze: mergeListById(local.scadenze, remote.scadenze, deleted_ids),
    deleted_ids,
  };
}

export function exportGestionaleJson(snapshot: GestionaleSnapshot): void {
  const payload = {
    app: "CasaLavoroPRO Gestionale",
    exported_at: new Date().toISOString(),
    snapshot,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `casalavoropro-gestionale-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function parseGestionaleBackupFile(file: File): Promise<GestionaleSnapshot> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const candidate = parsed?.snapshot ?? parsed;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new Error("Il file JSON non contiene un backup valido del gestionale.");
  }
  const hasAnyKey =
    "clienti" in candidate || "cantieri" in candidate || "movimenti" in candidate || "scadenze" in candidate;
  if (!hasAnyKey) {
    throw new Error("Struttura backup non riconosciuta: seleziona un file esportato da CasaLavoroPRO.");
  }
  return normalizeSnapshot(candidate);
}

export function createDemoGestionaleSnapshot(): GestionaleSnapshot {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const c1Id = createGestionaleId("cli");
  const c2Id = createGestionaleId("cli");
  const cnt1Id = createGestionaleId("cnt");
  const cnt2Id = createGestionaleId("cnt");

  return {
    version: 1,
    updated_at: now,
    last_synced_at: null,
    clienti: [
      {
        id: c1Id,
        nome: "Mario Rossi",
        telefono: "+39 335 482 1900",
        email: "mario.rossi@example.it",
        indirizzo: "Via Roma 42, Vicenza",
        piva_cf: "RSSMRA80A01L840K",
        note: "Appartamento al 2° piano, accesso cortile interno.",
        updated_at: now,
      },
      {
        id: c2Id,
        nome: "Condominio Verdi Srl",
        telefono: "+39 0444 512 890",
        email: "amministrazione@condominioverdi.it",
        indirizzo: "Viale Milano 18, Vicenza",
        piva_cf: "03948120245",
        note: "Referente: Geom. Bianchi.",
        updated_at: now,
      },
    ],
    cantieri: [
      {
        id: cnt1Id,
        titolo: "Rifacimento bagno e impianto idrico",
        cliente_id: c1Id,
        cliente_nome: "Mario Rossi",
        indirizzo: "Via Roma 42, Vicenza",
        categoria: "Idraulica",
        data_inizio: today,
        data_fine: nextWeek,
        stato: "in_corso",
        importo_preventivo: 4800,
        costi_materiali: 1650,
        note: "Inclusa sostituzione sanitari e posa piatto doccia filo pavimento.",
        updated_at: now,
      },
      {
        id: cnt2Id,
        titolo: "Manutenzione caldaia centralizzata",
        cliente_id: c2Id,
        cliente_nome: "Condominio Verdi Srl",
        indirizzo: "Viale Milano 18, Vicenza",
        categoria: "Termoidraulica",
        data_inizio: nextWeek,
        data_fine: "",
        stato: "pianificato",
        importo_preventivo: 1250,
        costi_materiali: 320,
        note: "Verifica fumi e lavaggio scambiatore.",
        updated_at: now,
      },
    ],
    movimenti: [
      {
        id: createGestionaleId("mov"),
        tipo: "preventivo",
        numero: "PRV-2026-01",
        titolo: "Preventivo rifacimento bagno completo",
        cliente_nome: "Mario Rossi",
        cantiere_id: cnt1Id,
        data: today,
        importo: 4800,
        stato: "accettato",
        note: "Acconto 30% già concordato.",
        updated_at: now,
      },
      {
        id: createGestionaleId("mov"),
        tipo: "spesa",
        numero: "FORN-88",
        titolo: "Fornitura tubazioni multistrato e raccordi",
        cliente_nome: "Magazzino IdroTerm",
        cantiere_id: cnt1Id,
        data: today,
        importo: 680,
        stato: "pagato",
        note: "Materiale scaricato in cantiere.",
        updated_at: now,
      },
    ],
    scadenze: [
      {
        id: createGestionaleId("scd"),
        titolo: "Sopralluogo centrale termica Condominio Verdi",
        data: nextWeek,
        ora: "09:30",
        tipo: "sopralluogo",
        completato: false,
        note: "Portare analizzatore di combustione.",
        updated_at: now,
      },
    ],
    deleted_ids: {},
  };
}

export async function fetchGestionaleStatus(): Promise<{
  neon_configured: boolean;
  authenticated: boolean;
  storage: "neon" | "memory";
}> {
  const { data } = await api.get("/gestionale/status");
  return data;
}

export async function syncGestionaleWithCloud(localSnapshot: GestionaleSnapshot): Promise<{
  snapshot: GestionaleSnapshot;
  synced_at: string;
  storage: "neon" | "memory";
}> {
  const remoteRes = await api.get("/gestionale");
  const remoteSnapshot = remoteRes.data?.snapshot ? normalizeSnapshot(remoteRes.data.snapshot) : null;
  const merged = remoteSnapshot ? mergeGestionaleSnapshots(localSnapshot, remoteSnapshot) : localSnapshot;

  const pushRes = await api.put("/gestionale", { snapshot: merged });
  const finalSnapshot = normalizeSnapshot(pushRes.data?.snapshot ?? merged);
  saveLocalGestionale(finalSnapshot, false);

  return {
    snapshot: finalSnapshot,
    synced_at: pushRes.data?.synced_at || finalSnapshot.last_synced_at || new Date().toISOString(),
    storage: pushRes.data?.storage || "neon",
  };
}
