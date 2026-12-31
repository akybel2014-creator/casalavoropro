import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { serverEnv } from "./env.ts";
import { CATEGORIE_ANNUNCI_CORE, TIPI_ANNUNCI_CORE } from "./neon-core.ts";

export const JWT_SECRET = serverEnv.jwtSecret;
export const PRO_UPSELL =
  "Funzione riservata alle aziende con profilo attivo.";
export const PRO_ACTIVE_STATES = ["active"] as const;

export const CATEGORIE_ANNUNCI: Record<string, string[]> = CATEGORIE_ANNUNCI_CORE;

export const TIPI_ANNUNCI = TIPI_ANNUNCI_CORE;
export const UNITA_ANNUNCI = ["giorno", "ora", "settimana", "mese", "fisso"] as const;
export const STATI_USATO = ["Nuovo", "Ottimo", "Buono", "Revisionato", "Da sistemare"] as const;
export const TIPI_CONTRATTO = ["Full-time", "Part-time", "Stagionale", "Apprendistato", "A chiamata", "Tirocinio"] as const;

export function newId(): string {
  return crypto.randomBytes(12).toString("hex");
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function hashPassword(pw: string): string {
  return bcrypt.hashSync(pw, 10);
}

export function verifyPassword(pw: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(pw, hash);
  } catch {
    return false;
  }
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface UserDoc {
  id: string;
  email: string;
  password_hash: string;
  extra_passwords?: string[];
  name: string;
  nome?: string;
  cognome?: string;
  full_name?: string;
  role: "privato" | "azienda" | "admin";
  telefono?: string;
  citta?: string;
  provincia?: string;
  cap?: string;
  indirizzo?: string;
  verificato?: boolean;
  verified?: boolean;
  attivo?: boolean;
  active?: boolean;
  suspended?: boolean;
  note_admin?: string;
  deve_cambiare_password?: boolean;
  avatar_url?: string | null;
  created_at: string;
}

export interface FotoEntry {
  id: string;
  path: string;
  filename: string;
  created_at: string;
}

export interface StoredFile {
  path: string;
  data: Buffer;
  content_type: string;
  owner_id: string;
  is_deleted: boolean;
  is_public: boolean;
  created_at: string;
}

export interface AziendaDoc {
  id: string;
  owner_id: string;
  nome: string;
  categorie: string[];
  sottocategorie?: string[];
  zone: string[];
  piva: string;
  descrizione: string;
  telefono: string;
  email?: string;
  pec?: string;
  whatsapp?: string;
  indirizzo?: string;
  indirizzo_2?: string;
  indirizzo_3?: string;
  sito: string;
  logo?: string | null;
  foto?: FotoEntry[];
  docs: Array<{ tipo: string; valore: string }>;
  docs_uploaded_at?: string;
  verified: boolean;
  verificato?: boolean;
  verificata?: boolean;
  is_verified?: boolean;
  is_premium?: boolean;
  verification_status: "none" | "pending" | "in_attesa" | "verificata" | "rifiutata";
  verified_at?: string | null;
  plan: "free" | "pro";
  piano?: "free" | "pro";
  subscription_status: string;
  founder50?: boolean;
  trial_used?: boolean;
  trial_ends_at?: string | null;
  emergenze?: boolean;
  emergenze_weekend?: boolean;
  emergenze_notturno?: boolean;
  emergenze_telefono?: string;
  location?: { type: "Point"; coordinates: [number, number] };
  rating: number;
  recensioni: number;
  attivo?: boolean;
  suspended?: boolean;
  created_by_admin?: boolean;
  created_at: string;
}

export interface RichiestaDoc {
  id: string;
  client_id: string;
  client_name: string;
  titolo: string;
  categoria: string;
  sottocategoria?: string;
  zona: string;
  budget: string;
  descrizione: string;
  urgente?: boolean;
  stato: "aperta" | "in_lavorazione" | "chiusa";
  risposte_count: number;
  risposta_accettata?: string;
  foto?: FotoEntry[];
  created_at: string;
}

export interface RispostaDoc {
  id: string;
  richiesta_id: string;
  azienda_id: string;
  azienda_nome: string;
  azienda_verified: boolean;
  prezzo: number;
  durata_giorni: number;
  messaggio: string;
  stato: "inviata" | "accettata" | "rifiutata";
  created_at: string;
}

export interface RecensioneDoc {
  id: string;
  richiesta_id: string;
  azienda_id: string;
  client_id: string;
  client_name: string;
  voto: number;
  commento: string;
  created_at: string;
}

export interface CompanyReviewDoc {
  id: string;
  azienda_id: string | null;
  azienda_nome: string | null;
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
}

export interface MessaggioDoc {
  id: string;
  risposta_id: string;
  sender_id: string;
  sender_role: "privato" | "azienda";
  sender_name: string;
  testo: string;
  letto: boolean;
  created_at: string;
}

export interface NotificaDoc {
  id: string;
  user_id: string;
  titolo: string;
  testo: string;
  messaggio?: string;
  link?: string;
  letto: boolean;
  created_at: string;
}

export interface AnnuncioDoc {
  id: string;
  tipo: "noleggio" | "usato" | "nuovo" | "marketplace";
  titolo: string;
  descrizione: string;
  categoria: string;
  sottocategoria?: string | null;
  categoria_id?: number | null;
  categoria_slug?: string | null;
  categoria_path?: string | null;
  zona: string;
  prezzo: number | null;
  unita: string;
  unita_misura?: string;
  modalita_prezzo?: "giorno" | "ora" | "chiedi_info" | "fisso";
  chiedi_info?: boolean;
  iva_inclusa?: boolean;
  stato?: string | null;
  condizione?: "nuovo" | "usato" | null;
  attivo: boolean;
  venduto?: boolean;
  azienda_id: string;
  azienda_nome: string;
  azienda_verified: boolean;
  azienda_telefono: string;
  contatto_telefono?: string;
  telefono_whatsapp?: string;
  email_contatto?: string;
  azienda_email?: string;
  venditore_privato?: boolean;
  quantita?: number;
  consegna?: "ritiro" | "spedizione" | "entrambi";
  negozio_slug?: string | null;
  negozio_nome?: string | null;
  negozio_logo_url?: string | null;
  negozio_tipo_venditore?: "privato" | "artigiano";
  negozio_citta?: string | null;
  negozio_provincia?: string | null;
  owner_id: string;
  foto: FotoEntry[];
  immagine_url?: string;
  rating?: number;
  recensioni?: number;
  created_by_admin?: boolean;
  created_at: string;
}

export interface NegozioDoc {
  id: string;
  owner_id: string;
  slug: string;
  nome: string;
  bio: string;
  logo_url: string | null;
  citta: string;
  provincia: string;
  tipo_venditore: "privato" | "artigiano";
  telefono: string;
  email_contatto: string;
  attivo: boolean;
  ritiro_mano?: boolean;
  spedizione?: boolean;
  ragione_sociale?: string;
  azienda_id?: string;
  created_at: string;
  updated_at: string;
}

export interface PrenotazioneDoc {
  id: string;
  annuncio_id: string;
  annuncio_titolo: string;
  azienda_id: string;
  azienda_nome: string;
  owner_id: string;
  client_id: string;
  client_name: string;
  dal: string;
  al: string;
  giorni: number;
  prezzo: number;
  unita: string;
  totale: number;
  nota: string;
  stato: "richiesta" | "confermata" | "rifiutata" | "annullata";
  annullata_da?: string;
  motivo_annullamento?: string;
  caparra_importo?: number;
  caparra_stato?: "da_pagare" | "pagata" | "rimborsata";
  caparra_paid_at?: string;
  caparra_refunded_at?: string;
  recensione?: { voto_mezzo: number; voto_azienda: number; commento: string };
  created_at: string;
  updated_at?: string;
}

export interface RecensioneNoleggioDoc {
  id: string;
  prenotazione_id: string;
  annuncio_id: string;
  annuncio_titolo: string;
  azienda_id: string;
  client_id: string;
  client_name: string;
  voto_mezzo: number;
  voto_azienda: number;
  commento: string;
  created_at: string;
}

export interface PlatformReviewDoc {
  id: string;
  user_id: string;
  user_role: "privato" | "azienda";
  azienda_id: string | null;
  author_name: string;
  author_label: string;
  rating: number;
  comment: string;
  is_active: boolean;
  created_at: string;
}

export interface OffertaLavoroDoc {
  id: string;
  titolo: string;
  descrizione: string;
  zona: string;
  tipo_contratto: string;
  retribuzione?: string | null;
  contatto_email?: string | null;
  contatto_telefono?: string | null;
  in_evidenza: boolean;
  attivo: boolean;
  azienda_id: string;
  azienda_nome: string;
  azienda_verified: boolean;
  owner_id: string;
  created_at: string;
  updated_at?: string;
}

export interface InterventoDoc {
  id: string;
  user_id: string;
  titolo: string;
  cliente: string | null;
  indirizzo: string | null;
  data: string | null;
  importo: number | null;
  note: string | null;
  stato: "pianificato" | "in_corso" | "completato";
  created_at: string;
}

export interface LeadDoc {
  id: string;
  user_id: string;
  tipo: string;
  stato: string;
  filename?: string;
  pagine?: number;
  dati: any;
  errore?: string;
  share_token?: string;
  origine_share_token?: string;
  contatto?: { nome: string; telefono: string; email: string | null };
  inviato_broker: boolean;
  broker_simulato?: boolean;
  created_at: string;
  analizzato_at?: string;
  inviato_at?: string;
}

export interface PaymentTxDoc {
  session_id: string;
  user_id: string;
  kind: "abbonamento" | "caparra";
  lookup_key?: string;
  prenotazione_id?: string;
  trial_days?: number;
  amount: number;
  currency: string;
  status: string;
  payment_status: string;
  created_at: string;
  updated_at: string;
}

export const db = {
  users: [] as UserDoc[],
  aziende: [] as AziendaDoc[],
  richieste: [] as RichiestaDoc[],
  risposte: [] as RispostaDoc[],
  recensioni: [] as RecensioneDoc[],
  company_reviews: [] as CompanyReviewDoc[],
  platform_reviews: [] as PlatformReviewDoc[],
  messaggi: [] as MessaggioDoc[],
  notifiche: [] as NotificaDoc[],
  preferiti: [] as Array<{ user_id: string; azienda_id: string; created_at: string }>,
  preferiti_annunci: [] as Array<{ user_id: string; annuncio_id: string; created_at: string }>,
  annunci: [] as AnnuncioDoc[],
  negozi: [] as NegozioDoc[],
  prenotazioni: [] as PrenotazioneDoc[],
  recensioni_noleggio: [] as RecensioneNoleggioDoc[],
  offerte_lavoro: [] as OffertaLavoroDoc[],
  interventi: [] as InterventoDoc[],
  leads: [] as LeadDoc[],
  files: new Map<string, StoredFile>(),
  password_reset_tokens: [] as Array<{ token: string; email: string; used: boolean; expires_at: number }>,
  payment_transactions: [] as PaymentTxDoc[],
  site_visits: 0,
};

export function cleanUser(u: UserDoc) {
  const { password_hash, extra_passwords, ...rest } = u;
  const isVerified = Boolean(u.verified ?? u.verificato ?? false);
  const isSuspended = Boolean(u.suspended) || u.attivo === false || u.active === false;
  const nome = String(u.nome || "").trim();
  const cognome = String(u.cognome || "").trim();
  const fullName = String(u.full_name || `${nome} ${cognome}`.trim() || u.name || "").trim();
  return {
    ...rest,
    name: String(u.name || fullName || "").trim(),
    nome: nome || (fullName ? fullName.split(/\s+/)[0] : ""),
    cognome: cognome || (fullName && fullName.includes(" ") ? fullName.split(/\s+/).slice(1).join(" ") : ""),
    full_name: fullName,
    citta: String(u.citta || "").trim(),
    provincia: String(u.provincia || "").trim(),
    cap: String(u.cap || "").trim(),
    indirizzo: String(u.indirizzo || "").trim(),
    note_admin: String(u.note_admin || "").trim(),
    verified: isVerified,
    verificato: isVerified,
    suspended: isSuspended,
    attivo: !isSuspended,
    active: !isSuspended,
    deve_cambiare_password: Boolean(u.deve_cambiare_password),
  };
}

export function isRegisteredAziendaDoc(a: any): boolean {
  if (!a) return false;
  if (Boolean(a.created_by_admin)) return false;
  return Boolean(a.owner_id && String(a.owner_id).trim() !== "") || Boolean(a.is_claimed);
}

export function isPublicAziendaDoc(a: any): boolean {
  if (!isRegisteredAziendaDoc(a)) return false;
  return !Boolean(a.suspended) && a.attivo !== false;
}

export function cleanAzienda(a: AziendaDoc | Record<string, any>, dropOwner = false) {
  const copy: any = { ...a };
  copy.nome = String(copy.nome || copy.nome_ditta || copy.company_name || copy.name || "");
  copy.categorie = Array.isArray(copy.categorie) ? copy.categorie : [];
  copy.sottocategorie = Array.isArray(copy.sottocategorie) ? copy.sottocategorie : [];
  copy.zone = Array.isArray(copy.zone) ? copy.zone : [];
  copy.email = String(copy.email || "").trim().toLowerCase();
  copy.pec = String(copy.pec || "").trim().toLowerCase();
  copy.indirizzo = copy.indirizzo || "";
  copy.indirizzo_2 = copy.indirizzo_2 || "";
  copy.indirizzo_3 = copy.indirizzo_3 || "";
  copy.addresses = [copy.indirizzo, copy.indirizzo_2, copy.indirizzo_3]
    .map((s) => String(s || "").trim())
    .filter(Boolean);
  copy.foto = Array.isArray(copy.foto) ? copy.foto : [];
  const rawVerified = copy.is_verified ?? copy.verificato ?? copy.verificata ?? copy.verified;
  const isVerified = rawVerified !== undefined && rawVerified !== null ? Boolean(rawVerified) : false;
  copy.verified = isVerified;
  copy.is_verified = isVerified;
  copy.verificato = isVerified;
  copy.verificata = isVerified;
  const isPremium = Boolean(copy.is_premium || copy.plan === "pro" || copy.piano === "pro");
  copy.is_premium = isPremium;
  copy.plan = isPremium ? "pro" : copy.plan || copy.piano || "free";
  copy.piano = copy.plan;
  copy.verification_status = copy.verification_status || (isVerified ? "verificata" : "pending");
  copy.subscription_status = copy.subscription_status || (isPremium ? "active" : "none");
  const isSuspended = Boolean(copy.suspended) || copy.attivo === false;
  copy.suspended = isSuspended;
  copy.attivo = !isSuspended;
  copy.rating = Number(copy.rating) || 0;
  copy.recensioni = Number(copy.recensioni_count ?? copy.recensioni ?? 0) || 0;
  copy.recensioni_count = copy.recensioni;
  if (dropOwner) {
    delete copy.owner_id;
    delete copy.created_by_admin;
  }
  return copy;
}

export function getPublicAziendeStore(dropOwner = true) {
  const activeAziende = db.aziende.filter((a) => !a.suspended && a.attivo !== false);
  const linkedOwners = new Set(activeAziende.map((a) => String(a.owner_id || "").trim()).filter(Boolean));
  const linkedEmails = new Set(activeAziende.map((a) => String(a.email || "").trim().toLowerCase()).filter(Boolean));

  const out = activeAziende.map((a) => cleanAzienda(a, dropOwner));
  for (const u of db.users) {
    if (u.suspended) continue;
    const role = String(u.role || "").trim().toLowerCase();
    if (role !== "azienda" && role !== "company") continue;
    if (linkedOwners.has(u.id)) continue;
    if (u.email && linkedEmails.has(u.email.trim().toLowerCase())) continue;
    out.push(
      cleanAzienda(
        {
          id: `profilo-${u.id}`,
          owner_id: u.id,
          nome: u.name || u.email.split("@")[0],
          categorie: [],
          sottocategorie: [],
          zone: [],
          piva: "",
          descrizione: "",
          telefono: u.telefono || "",
          email: u.email,
          pec: "",
          sito: "",
          logo: u.avatar_url || null,
          logo_url: u.avatar_url || null,
          foto: [],
          docs: [],
          verified: false,
          verificato: false,
          verificata: false,
          is_verified: false,
          is_premium: false,
          verification_status: "pending",
          plan: "free",
          piano: "free",
          subscription_status: "none",
          attivo: true,
          suspended: false,
          rating: 0,
          recensioni: 0,
          created_at: u.created_at,
        },
        dropOwner
      )
    );
  }
  return out;
}

export function aziendaForUser(userId: string): AziendaDoc | undefined {
  return db.aziende.find((a) => a.owner_id === userId);
}

export function aziendaProActive(az?: AziendaDoc | null): boolean {
  return Boolean(az && !az.suspended && az.attivo !== false);
}

export function proStatus(user: { id: string; role: string }) {
  if (user.role !== "azienda") {
    return {
      plan: null,
      pro_active: false,
      subscription_status: null,
      trial: false,
      trial_days_left: 0,
      trial_ends_at: null,
    };
  }
  const az = aziendaForUser(user.id);
  const active = aziendaProActive(az);
  return {
    plan: az?.plan || "free",
    pro_active: active,
    subscription_status: az?.subscription_status || "none",
    trial: false,
    trial_days_left: 0,
    trial_ends_at: null,
  };
}

export function notify(userId: string, titolo: string, messaggio: string, link = "") {
  if (!userId) return;
  db.notifiche.unshift({
    id: newId(),
    user_id: userId,
    titolo,
    testo: messaggio,
    messaggio,
    link,
    letto: false,
    created_at: nowIso(),
  });
}

export function notifyAdmins(_titolo: string, _messaggio: string, _link = "") {
  // no-op: pannello amministrazione gestito tramite import Neon
}

export function createAuthTokens(userId: string, email: string) {
  const access_token = jwt.sign({ sub: userId, email, type: "access" }, JWT_SECRET, { expiresIn: "2h" });
  const refresh_token = jwt.sign({ sub: userId, email, type: "refresh" }, JWT_SECRET, { expiresIn: "14d" });
  return { access_token, refresh_token };
}

export function setAuthCookies(req: Request, res: Response, userId: string, email: string) {
  const { access_token, refresh_token } = createAuthTokens(userId, email);
  const isSecure = req.secure || req.headers["x-forwarded-proto"] === "https";
  const cookieOpts = {
    httpOnly: true,
    path: "/",
    sameSite: (isSecure ? "none" : "lax") as "none" | "lax",
    secure: isSecure,
  };
  res.cookie("access_token", access_token, { ...cookieOpts, maxAge: 2 * 60 * 60 * 1000 });
  res.cookie("refresh_token", refresh_token, { ...cookieOpts, maxAge: 14 * 24 * 60 * 60 * 1000 });
  return { access_token, refresh_token };
}

export interface AuthedRequest extends Request {
  user?: ReturnType<typeof cleanUser>;
}

export function getUserFromRequest(req: Request): UserDoc | null {
  let token = "";
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies?.access_token) {
    token = req.cookies.access_token;
  } else if (typeof (req.query as any)?.token === "string") {
    token = String((req.query as any).token).trim();
  }
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string; type?: string };
    if (payload.type && payload.type !== "access") return null;
    const u = db.users.find((x) => x.id === payload.sub);
    if (!u || u.suspended || u.attivo === false || u.active === false) return null;
    return u;
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const u = getUserFromRequest(req);
  if (!u) {
    res.status(401).json({ detail: "Non autenticato" });
    return;
  }
  req.user = cleanUser(u);
  next();
}

export function requireRoles(...roles: Array<"privato" | "azienda" | "admin">) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const u = getUserFromRequest(req);
    if (!u) {
      res.status(401).json({ detail: "Non autenticato" });
      return;
    }
    if (!roles.includes(u.role)) {
      res.status(403).json({ detail: "Permesso negato" });
      return;
    }
    req.user = cleanUser(u);
    next();
  };
}

// Runtime uses real Neon PostgreSQL or fresh in-memory storage without demo seed data.
