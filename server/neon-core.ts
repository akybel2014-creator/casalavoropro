import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { getNeonConnectionString, serverEnv } from "./env.ts";

export function nowIsoCore(): string {
  return new Date().toISOString();
}

export function hashPasswordCore(pw: string): string {
  return bcrypt.hashSync(pw, 10);
}

export function verifyPasswordCore(pw: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(pw, hash);
  } catch {
    return false;
  }
}

export function isNeonConfiguredCore(): boolean {
  const conn = getNeonConnectionString();
  return /^postgres(?:ql)?:\/\//i.test(conn);
}

export const NEON_QUERY_TIMEOUT_MS = 7000;
export const NEON_DDL_TIMEOUT_MS = 10000;

export async function executeWithTimeout<T>(
  run: (signal?: AbortSignal) => Promise<T>,
  timeoutMs = NEON_QUERY_TIMEOUT_MS,
  label = "Neon query"
): Promise<T> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      try {
        controller?.abort();
      } catch {
        // Ignore abort errors
      }
      const err: any = new Error(`${label}: timeout dopo ${timeoutMs}ms`);
      err.code = "ETIMEDOUT";
      reject(err);
    }, timeoutMs);
  });
  try {
    return await Promise.race([run(controller?.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Normalizza la connection string Neon per il driver HTTP `@neondatabase/serverless`
 * o per `pg`: preserva `sslmode=require` e rimuove `channel_binding`, che su HTTP `/sql`
 * (e su alcuni parser edge) può generare errori pur essendo pensato solo per TCP SCRAM-PLUS.
 */
export function normalizeNeonConnectionString(rawConn: string, stripChannelBinding = true): string {
  const trimmed = String(rawConn || "").trim();
  if (!/^postgres(?:ql)?:\/\//i.test(trimmed)) return trimmed;
  try {
    const protoMatch = trimmed.match(/^(postgres(?:ql)?:)\/\//i);
    const scheme = protoMatch ? protoMatch[1].toLowerCase() : "postgresql:";
    const parsed = new URL("http://" + trimmed.replace(/^postgres(?:ql)?:\/\//i, ""));
    if (stripChannelBinding && parsed.searchParams.has("channel_binding")) {
      parsed.searchParams.delete("channel_binding");
    }
    return `${scheme}//${parsed.href.slice("http://".length)}`;
  } catch {
    return trimmed;
  }
}

export function isNeonQuotaErrorCore(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as Record<string, any>;
  const status = Number(
    anyErr.status ??
      anyErr.statusCode ??
      anyErr.httpStatus ??
      anyErr.sourceError?.status ??
      anyErr.sourceError?.statusCode ??
      0
  );
  if (status === 402) return true;
  const code = String(anyErr.code || anyErr.pgCode || anyErr.sourceError?.code || "").toUpperCase();
  if (code === "402" || code === "NEON_QUOTA_EXCEEDED") return true;
  const msg = String(
    anyErr.message || anyErr.detail || anyErr.sourceError?.message || ""
  ).toLowerCase();
  return (
    /\b402\b/.test(msg) ||
    msg.includes("quota") ||
    msg.includes("compute time") ||
    msg.includes("data transfer") ||
    msg.includes("limit exceeded") ||
    msg.includes("endpoint is disabled") ||
    msg.includes("exceeded the compute")
  );
}

export const PROFILO_PUBLIC_SAFE_COLUMNS =
  "id, email, name, nome, cognome, full_name, role, telefono, citta, provincia, cap, indirizzo, avatar_url, verificato, verified, attivo, active, suspended, created_at";

export const AZIENDA_HERO_SUMMARY_COLUMNS =
  "id, owner_id, nome, logo_url, foto, verified, verificata, is_verified, is_claimed, is_premium, plan, piano, suspended, attivo, rating, recensioni_count, created_by_admin, created_at";

export const REGISTRATION_TERMS_VERSION = "v1.0-2026";

const BLOCKED_FAKE_PIVAS_CORE = new Set([
  "12345678901",
  "01234567890",
  "98765432109",
  "09876543210",
]);

export function normalizeItalianPartitaIvaCore(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/^IT/, "")
    .replace(/[\s.\-/]+/g, "");
}

export function validateItalianPartitaIvaCore(
  raw: unknown,
  opts: { required?: boolean } = {}
): { valid: boolean; normalized: string; error: string } {
  const normalized = normalizeItalianPartitaIvaCore(raw);
  if (!normalized) {
    if (opts.required) {
      return {
        valid: false,
        normalized: "",
        error: "Inserisci la Partita IVA italiana (11 cifre) per registrare un profilo aziendale o artigiano.",
      };
    }
    return { valid: true, normalized: "", error: "" };
  }
  if (!/^\d{11}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "La Partita IVA italiana deve essere composta da esattamente 11 cifre numeriche (prefisso IT opzionale).",
    };
  }
  if (/^(\d)\1{10}$/.test(normalized) || BLOCKED_FAKE_PIVAS_CORE.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: "La Partita IVA inserita non è valida: inserisci un numero reale di 11 cifre.",
    };
  }
  let x = 0;
  let y = 0;
  for (let i = 0; i < 10; i += 1) {
    const digit = normalized.charCodeAt(i) - 48;
    if (i % 2 === 0) {
      x += digit;
    } else {
      const doubled = digit * 2;
      y += doubled > 9 ? doubled - 9 : doubled;
    }
  }
  const expectedCheckDigit = (10 - ((x + y) % 10)) % 10;
  const actualCheckDigit = normalized.charCodeAt(10) - 48;
  if (expectedCheckDigit !== actualCheckDigit) {
    return {
      valid: false,
      normalized,
      error: "Partita IVA italiana non valida: la cifra di controllo non corrisponde. Controlla le 11 cifre inserite.",
    };
  }
  return { valid: true, normalized, error: "" };
}

export function validateRegistrationTaxIdCore(
  raw: unknown,
  opts: { required?: boolean; lang?: unknown; country?: unknown } = {}
): { valid: boolean; normalized: string; error: string } {
  const cleanLang = String(opts.lang ?? "").trim().toLowerCase().slice(0, 2);
  const cleanCountry = String(opts.country ?? "").trim().toLowerCase().slice(0, 2);
  const effectiveLocale = cleanCountry || cleanLang || "it";

  if (effectiveLocale === "it") {
    return validateItalianPartitaIvaCore(raw, { required: Boolean(opts.required) });
  }

  const normalized = String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s.\-/]+/g, "");
  return { valid: true, normalized, error: "" };
}

export function extractRequestAuditContextCore(
  getHeader: (name: string) => string | string[] | undefined | null,
  fallbackIp?: string | null
): { ipAddress: string; userAgent: string } {
  const pick = (name: string): string => {
    const v = getHeader(name);
    if (Array.isArray(v)) return String(v[0] || "").trim();
    return String(v || "").trim();
  };
  const cfIp = pick("cf-connecting-ip");
  const xff = pick("x-forwarded-for")
    .split(",")[0]
    ?.trim();
  const realIp = pick("x-real-ip");
  const rawIp = cfIp || xff || realIp || String(fallbackIp || "").trim();
  const ipAddress = rawIp.slice(0, 120);
  const userAgent = pick("user-agent").slice(0, 500);
  return { ipAddress, userAgent };
}

export const SERVICE_CATEGORY_CATALOG_CORE: ReadonlyArray<{
  slug: string;
  name: string;
  subcategories: readonly string[];
}> = [
  {
    slug: "edilizia-muratura",
    name: "Edilizia & Muratura",
    subcategories: [
      "Opere murarie e tramezzature",
      "Demolizioni e carotaggi",
      "Ponteggi e trabattelli",
      "Impermeabilizzazioni e isolamenti",
      "Tetti e coperture",
      "Intonaci e rasature",
    ],
  },
  {
    slug: "idraulica-termoidraulica",
    name: "Idraulica & Termoidraulica",
    subcategories: [
      "Impianti idrici e sanitari",
      "Riscaldamento e radiatori",
      "Caldaie e scaldabagni",
      "Climatizzazione e condizionatori",
      "Spurgo e disostruzione tubi",
      "Ricerca perdite e videospezioni",
    ],
  },
  {
    slug: "elettricita-fotovoltaico",
    name: "Elettricità & Fotovoltaico",
    subcategories: [
      "Impianti elettrici civili e industriali",
      "Quadri elettrici e salvavita",
      "Impianti fotovoltaici e batterie accumulo",
      "Illuminazione a LED ed esterni",
      "Citofonia e videocitofonia",
      "Domotica e automazioni",
    ],
  },
  {
    slug: "pittura-cartongesso-finiture",
    name: "Pittura, Cartongesso & Finiture",
    subcategories: [
      "Pittura d'interni ed esterni",
      "Pareti e contropareti in cartongesso",
      "Stucchi e decorazioni",
      "Trattamenti muffa e anticondensa",
      "Verniciatura serramenti e ringhiere",
    ],
  },
  {
    slug: "serramenti-infissi-fabbro",
    name: "Serramenti, Infissi & Fabbro",
    subcategories: [
      "Sostituzione e posa infissi PVC/Alluminio/Legno",
      "Tapparelle, persiane e zanzariere",
      "Porte blindate e serrature",
      "Cancelli, inferriate e carpenteria metallica",
      "Tende da sole e pergole",
    ],
  },
  {
    slug: "pavimenti-rivestimenti",
    name: "Pavimenti & Rivestimenti",
    subcategories: [
      "Posa piastrelle e ceramica",
      "Parquet e laminati",
      "Resine e pavimenti industriali",
      "Levigatura e lucidatura marmo/legno",
      "Posa autobloccanti ed esterni",
    ],
  },
  {
    slug: "giardinaggio-esterni",
    name: "Giardinaggio & Esterni",
    subcategories: [
      "Manutenzione giardini e prato",
      "Potatura alberi e alto fusto",
      "Impianti di irrigazione",
      "Abbattimento e pulizia terreni",
      "Piscine e arredo giardino",
    ],
  },
  {
    slug: "pulizie-sanificazioni-sgomberi",
    name: "Pulizie, Sanificazioni & Sgomberi",
    subcategories: [
      "Pulizie post-cantiere e ristrutturazione",
      "Sgombero cantine, soffitte e locali",
      "Pulizia vetrate e facciate",
      "Sanificazioni e disinfestazioni",
    ],
  },
  {
    slug: "traslochi-trasporti",
    name: "Traslochi & Trasporti",
    subcategories: [
      "Traslochi abitazioni e uffici",
      "Noleggio autoscala con operatore",
      "Imballaggio e smontaggio mobili",
      "Trasporto merci ed attrezzature",
    ],
  },
  {
    slug: "tecnici-pratiche-edilizie",
    name: "Tecnici & Pratiche Edilizie",
    subcategories: [
      "Geometri e progettazione",
      "Attestato Prestazione Energetica (APE)",
      "Pratiche edilizie (CILA, SCIA, DOCFA)",
      "Sicurezza cantieri e direzione lavori",
      "Pratiche Bonus e detrazioni fiscali",
    ],
  },
  {
    slug: "corsi-di-formazione",
    name: "Corsi di formazione",
    subcategories: [
      "Sicurezza sul lavoro / D.Lgs. 81/08",
      "Primo soccorso e antincendio",
      "Abilitazione uso mezzi e macchine operatrici",
      "Ponteggi e lavori in quota",
      "Impiantistica e normative tecniche",
      "Edilizia e posa / resine / cappotto",
      "Aggiornamento professionale",
    ],
  },
  {
    slug: "progettazione-e-direzione-lavori",
    name: "Progettazione e direzione lavori",
    subcategories: [
      "Architetti",
      "Ingegneri civili e strutturali",
      "Ingegneri edili",
      "Geometri",
      "Periti edili",
      "Interior designer / Arredatori d'interni",
      "Progettisti del verde / Paesaggisti",
    ],
  },
  {
    slug: "catasto-rilievi-e-pratiche",
    name: "Catasto, rilievi e pratiche",
    subcategories: [
      "Pratiche edilizie e CILA / SCIA / Permessi",
      "Catasto e volture catastali",
      "Rilievi topografici e laser scanner",
      "Droni per ispezioni e rilievi",
      "Frazionamenti e riconfinazioni",
      "Stime immobiliari e perizie di parte",
      "Consulenze tecniche (CTP)",
      "Accatastamenti e planimetrie",
    ],
  },
  {
    slug: "impianti-energia-e-certificazioni",
    name: "Impianti, energia e certificazioni",
    subcategories: [
      "Certificazioni energetiche (APE)",
      "Termotecnici / Ingegneri energetici",
      "Diagnosi energetiche e riqualificazione",
      "Progettazione impianti elettrici",
      "Progettazione impianti idrici e termoidraulici",
      "Collaudi e verifiche impianti",
      "Consulenti fotovoltaico e comunità energetiche",
    ],
  },
  {
    slug: "sicurezza-acustica-e-norme",
    name: "Sicurezza, acustica e norme",
    subcategories: [
      "Coordinatori della sicurezza (CSP / CSE)",
      "Piani di sicurezza e cantieri (PSC / POS)",
      "Tecnici competenti in acustica",
      "Prevenzione incendi e pratiche VV.F.",
      "Geologi e indagini geognostiche",
      "Collaudatori statici e strutturali",
      "Direzione lavori e contabilità di cantiere",
    ],
  },
  {
    slug: "consulenza-operativa-e-bonus",
    name: "Consulenza operativa e bonus",
    subcategories: [
      "Pratiche detrazioni e bonus edilizi",
      "Computi metrici e capitolati",
      "Gestione appalti e verifica fornitori",
      "Due diligence tecnico-immobiliare",
    ],
  },
  {
    slug: "architetti",
    name: "Architetti",
    subcategories: [
      "Progettazione architettonica e ristrutturazioni",
      "Pratiche edilizie e autorizzazioni",
      "Riqualificazione energetica e design",
    ],
  },
  {
    slug: "geometri",
    name: "Geometri",
    subcategories: [
      "Pratiche CILA, SCIA e permessi comunali",
      "Catasto, rilievi e planimetrie",
      "Direzione lavori e contabilità cantiere",
    ],
  },
  {
    slug: "ingegneri-civili-e-strutturali",
    name: "Ingegneri civili e strutturali",
    subcategories: [
      "Calcoli strutturali e antisismica",
      "Consolidamento e adeguamento sismico",
      "Progettazione opere civili",
    ],
  },
  {
    slug: "ingegneri-edili",
    name: "Ingegneri edili",
    subcategories: [
      "Progettazione integrata edificio",
      "Direzione lavori e gestione cantiere",
      "Recupero e manutenzione fabbricati",
    ],
  },
  {
    slug: "interior-designer-arredatori-interni",
    name: "Interior designer / Arredatori d'interni",
    subcategories: [
      "Progettazione spazi interni e layout",
      "Arredo su misura e illuminazione",
      "Rendering 3D e scelta materiali",
    ],
  },
  {
    slug: "periti-edili",
    name: "Periti edili",
    subcategories: [
      "Stime tecniche e rilievi fabbricati",
      "Computi metrici e assistenza cantiere",
      "Verifica conformità edilizia",
    ],
  },
  {
    slug: "progettisti-del-verde-paesaggisti",
    name: "Progettisti del verde / Paesaggisti",
    subcategories: [
      "Progettazione giardini e parchi",
      "Architettura del paesaggio ed esterni",
      "Scelta essenze e impianti irrigazione",
    ],
  },
  {
    slug: "accatastamenti-e-planimetrie",
    name: "Accatastamenti e planimetrie",
    subcategories: [
      "Pratiche DOCFA e nuove costruzioni",
      "Variazioni e planimetrie catastali",
      "Allineamento dati catastali",
    ],
  },
  {
    slug: "catasto-e-volture-catastali",
    name: "Catasto e volture catastali",
    subcategories: [
      "Volture e visure catastali",
      "Rettifiche e istanze catasto",
      "Aggiornamento intestazioni",
    ],
  },
  {
    slug: "consulenze-tecniche-ctp",
    name: "Consulenze tecniche (CTP)",
    subcategories: [
      "Perizie di parte per contenziosi",
      "Accertamenti tecnici preventivi",
      "Assistenza tecnica legale",
    ],
  },
  {
    slug: "droni-per-ispezioni-e-rilievi",
    name: "Droni per ispezioni e rilievi",
    subcategories: [
      "Ispezione tetti, facciate e pannelli",
      "Fotogrammetria e modelli 3D",
      "Termografia aerea",
    ],
  },
  {
    slug: "frazionamenti-e-riconfinazioni",
    name: "Frazionamenti e riconfinazioni",
    subcategories: [
      "Tipi di frazionamento terreni (PREGEO)",
      "Riconfinazioni e tracciamenti",
      "Verifica confini catastali",
    ],
  },
  {
    slug: "pratiche-edilizie-cila-scia-permessi",
    name: "Pratiche edilizie e CILA / SCIA / Permessi",
    subcategories: [
      "CILA e SCIA per ristrutturazioni",
      "Permesso di costruire e sanatorie",
      "Segnalazione certificata di agibilità",
    ],
  },
  {
    slug: "rilievi-topografici-e-laser-scanner",
    name: "Rilievi topografici e laser scanner",
    subcategories: [
      "Rilievi plano-altimetrici e GPS",
      "Rilievi architettonici laser scanner 3D",
      "Restituzione nuvole di punti",
    ],
  },
  {
    slug: "stime-immobiliari-e-perizie-di-parte",
    name: "Stime immobiliari e perizie di parte",
    subcategories: [
      "Valutazioni commerciali immobili",
      "Perizie danni e vizi costruttivi",
      "Stime per divisioni e successioni",
    ],
  },
  {
    slug: "certificazioni-energetiche-ape",
    name: "Certificazioni energetiche (APE)",
    subcategories: [
      "Redazione APE per compravendita e affitto",
      "APE post-intervento e detrazioni",
      "Verifica classe energetica edificio",
    ],
  },
  {
    slug: "collaudi-e-verifiche-impianti",
    name: "Collaudi e verifiche impianti",
    subcategories: [
      "Collaudo impianti elettrici e termici",
      "Dichiarazioni di rispondenza (DiRi)",
      "Verifiche periodiche di sicurezza",
    ],
  },
  {
    slug: "consulenti-fotovoltaico-e-cer",
    name: "Consulenti fotovoltaico e comunità energetiche",
    subcategories: [
      "Studi di fattibilità fotovoltaico",
      "Configurazione comunità energetiche (CER)",
      "Pratiche GSE e connessione rete",
    ],
  },
  {
    slug: "diagnosi-energetiche-e-riqualificazione",
    name: "Diagnosi energetiche e riqualificazione",
    subcategories: [
      "Audit energetici residenziali e aziendali",
      "Piani di efficientamento involucro",
      "Relazioni Legge 10",
    ],
  },
  {
    slug: "progettazione-impianti-elettrici",
    name: "Progettazione impianti elettrici",
    subcategories: [
      "Schemi unifilari e quadri elettrici",
      "Impianti civili, terziario e industriali",
      "Illuminotecnica e protezione scariche",
    ],
  },
  {
    slug: "progettazione-impianti-idrici-e-termoidraulici",
    name: "Progettazione impianti idrici e termoidraulici",
    subcategories: [
      "Impianti riscaldamento e climatizzazione",
      "Calcoli dispersioni termiche",
      "Pompe di calore e ventilazione (VMC)",
    ],
  },
  {
    slug: "termotecnici-ingegneri-energetici",
    name: "Termotecnici / Ingegneri energetici",
    subcategories: [
      "Progettazione termotecnica e Legge 10",
      "Analisi ponti termici e isolamento",
      "Ottimizzazione sistemi energetici",
    ],
  },
  {
    slug: "collaudatori-statici-e-strutturali",
    name: "Collaudatori statici e strutturali",
    subcategories: [
      "Collaudo statico nuove opere",
      "Prove di carico e verifiche strutturali",
      "Certificati di idoneità statica",
    ],
  },
  {
    slug: "coordinatori-sicurezza-csp-cse",
    name: "Coordinatori della sicurezza (CSP / CSE)",
    subcategories: [
      "Coordinamento in fase di progettazione (CSP)",
      "Coordinamento in fase di esecuzione (CSE)",
      "Sopralluoghi e verbali sicurezza cantiere",
    ],
  },
  {
    slug: "direzione-lavori-e-contabilita-cantiere",
    name: "Direzione lavori e contabilità di cantiere",
    subcategories: [
      "Direzione artistica e tecnica lavori",
      "Stati avanzamento lavori (SAL)",
      "Controllo qualità e tempi cantiere",
    ],
  },
  {
    slug: "geologi-e-indagini-geognostiche",
    name: "Geologi e indagini geognostiche",
    subcategories: [
      "Relazioni geologiche e sismiche",
      "Prove penetrometriche e sondaggi",
      "Stabilità versanti e fondazioni",
    ],
  },
  {
    slug: "piani-sicurezza-cantieri-psc-pos",
    name: "Piani di sicurezza e cantieri (PSC / POS)",
    subcategories: [
      "Redazione PSC e fascicolo dell'opera",
      "Redazione POS per imprese esecutrici",
      "PiMUS e piani di emergenza cantiere",
    ],
  },
  {
    slug: "prevenzione-incendi-e-pratiche-vvf",
    name: "Prevenzione incendi e pratiche VV.F.",
    subcategories: [
      "Valutazione progetti e SCIA antincendio",
      "Rinnovi periodici conformità VV.F.",
      "Classificazione resistenza al fuoco",
    ],
  },
  {
    slug: "tecnici-competenti-in-acustica",
    name: "Tecnici competenti in acustica",
    subcategories: [
      "Valutazione impatto e clima acustico",
      "Requisiti acustici passivi edifici",
      "Collaudi e fonometrie certificate",
    ],
  },
  {
    slug: "computi-metrici-e-capitolati",
    name: "Computi metrici e capitolati",
    subcategories: [
      "Computi metrici estimativi dettagliati",
      "Capitolati speciali d'appalto",
      "Confronto preventivi e analisi prezzi",
    ],
  },
  {
    slug: "due-diligence-tecnico-immobiliare",
    name: "Due diligence tecnico-immobiliare",
    subcategories: [
      "Verifica conformità urbanistica e catastale",
      "Analisi documentale pre-acquisto",
      "Stima interventi manutentivi",
    ],
  },
  {
    slug: "gestione-appalti-e-verifica-fornitori",
    name: "Gestione appalti e verifica fornitori",
    subcategories: [
      "Preparazione gare e contratti appalto",
      "Verifica requisiti tecnico-professionali",
      "Monitoraggio fornitori e subappalti",
    ],
  },
  {
    slug: "pratiche-detrazioni-e-bonus-edilizi",
    name: "Pratiche detrazioni e bonus edilizi",
    subcategories: [
      "Pratiche ENEA e asseverazioni",
      "Bonus ristrutturazione ed Ecobonus",
      "Sismabonus e verifica documentale",
    ],
  },
  {
    slug: "avvocato-amministrativista",
    name: "Avvocato amministrativista",
    subcategories: [
      "Ricorsi TAR e atti amministrativi",
      "Permessi edilizi e urbanistica",
      "Appalti pubblici e gare",
    ],
  },
  {
    slug: "avvocato-civilista",
    name: "Avvocato civilista",
    subcategories: [
      "Contenziosi civili e responsabilità",
      "Contratti e obbligazioni",
      "Successioni e tutela patrimonio",
    ],
  },
  {
    slug: "avvocato-del-lavoro",
    name: "Avvocato del lavoro",
    subcategories: [
      "Contratti di lavoro e collaborazioni",
      "Licenziamenti e vertenze sindacali",
      "Sicurezza e compliance aziendale",
    ],
  },
  {
    slug: "avvocato-penalista",
    name: "Avvocato penalista",
    subcategories: [
      "Difesa penale e assistenza indagini",
      "Reati edilizi e sicurezza cantiere",
      "Responsabilità penale d'impresa",
    ],
  },
  {
    slug: "avvocato-tributarista-fiscale",
    name: "Avvocato tributarista / fiscale",
    subcategories: [
      "Contenzioso tributario e cartelle",
      "Consulenza fiscale e bonus edilizi",
      "Accertamenti e verifiche fiscali",
    ],
  },
  {
    slug: "consulenza-legale-imprese-e-appalti",
    name: "Consulenza legale per imprese e appalti",
    subcategories: [
      "Contratti d'appalto e subappalto",
      "Gestione riserve e ritardi cantiere",
      "Assistenza continuativa aziende",
    ],
  },
  {
    slug: "diritto-condominiale",
    name: "Diritto condominiale",
    subcategories: [
      "Impugnazione delibere assembleari",
      "Controversie tra condomini e spese",
      "Lavori straordinari e parti comuni",
    ],
  },
  {
    slug: "diritto-immobiliare-e-locazioni",
    name: "Diritto immobiliare e locazioni",
    subcategories: [
      "Compravendite e preliminari",
      "Contratti di locazione e sfratti",
      "Vizi occulti e tutele acquirente",
    ],
  },
  {
    slug: "recupero-crediti-e-contrattualistica",
    name: "Recupero crediti e contrattualistica",
    subcategories: [
      "Diffide e decreti ingiuntivi",
      "Redazione e revisione contratti",
      "Gestione insoluti B2B e privati",
    ],
  },
  {
    slug: "risarcimento-danni-e-infortunistica",
    name: "Risarcimento danni e infortunistica",
    subcategories: [
      "Danni da cantiere e ristrutturazione",
      "Infortuni sul lavoro e responsabilità",
      "Sinistri e pratiche assicurative",
    ],
  },
] as const;

export const SERVICE_CATEGORIES_CORE: readonly string[] = SERVICE_CATEGORY_CATALOG_CORE.map((c) => c.name);

export const SERVICE_SUBCATEGORIES_CORE: Record<string, readonly string[]> = Object.fromEntries(
  SERVICE_CATEGORY_CATALOG_CORE.map((c) => [c.name, c.subcategories])
);

export const CATEGORY_SYNONYMS_SERVER: Record<string, string[]> = {
  "Edilizia & Muratura": ["Edilizia & Muratura", "Edilizia", "Ristrutturazioni", "Ristrutturazione Casa", "Muratore"],
  "Idraulica & Termoidraulica": [
    "Idraulica & Termoidraulica",
    "Idraulica",
    "Idraulico",
    "Termoidraulica",
    "Installazione Condizionatori",
    "Caldaie e Climatizzazione",
    "Pompe di Calore",
    "Spurghi",
    "Riparazione Elettrodomestici",
  ],
  "Elettricità & Fotovoltaico": [
    "Elettricità & Fotovoltaico",
    "Elettricità",
    "Elettricista",
    "Installazione Fotovoltaico",
    "Domotica",
    "Sicurezza e Allarmi",
  ],
  "Pittura, Cartongesso & Finiture": [
    "Pittura, Cartongesso & Finiture",
    "Imbiancatura",
    "Imbianchino",
    "Cartongesso",
  ],
  "Serramenti, Infissi & Fabbro": [
    "Serramenti, Infissi & Fabbro",
    "Serramenti e Infissi",
    "Fabbro",
    "Zanzariere",
    "Tende da Sole e Pergole",
    "Falegname",
  ],
  "Pavimenti & Rivestimenti": ["Pavimenti & Rivestimenti", "Pavimenti e Rivestimenti"],
  "Giardinaggio & Esterni": ["Giardinaggio & Esterni", "Giardinaggio", "Giardiniere"],
  "Pulizie, Sanificazioni & Sgomberi": [
    "Pulizie, Sanificazioni & Sgomberi",
    "Pulizia",
    "Pulizie a Fondo",
    "Svuota Cantine",
    "Disinfestazione",
  ],
  "Traslochi & Trasporti": ["Traslochi & Trasporti", "Traslochi", "Trasporti", "NCC", "Noleggio con Conducente"],
  "Tecnici & Pratiche Edilizie": [
    "Tecnici & Pratiche Edilizie",
    "Geometra",
    "Geometri",
    "Architetto",
    "Architetti",
    "Architetto / Interior Designer",
    "Ingegnere",
    "Ingegneri edili",
    "Ingegneri civili e strutturali",
    "Perito edile",
    "Periti edili",
    "Pratiche edilizie",
    "Pratiche edilizie e CILA / SCIA / Permessi",
    "CILA",
    "SCIA",
    "DOCFA",
    "Catasto",
    "Catasto e volture catastali",
    "Accatastamenti e planimetrie",
    "Frazionamenti e riconfinazioni",
    "Rilievi topografici e laser scanner",
    "Droni per ispezioni e rilievi",
    "Stime immobiliari e perizie di parte",
    "Consulenze tecniche (CTP)",
    "Certificazioni energetiche (APE)",
    "APE",
    "Pratiche detrazioni e bonus edilizi",
    "Bonus edilizi",
    "Coordinatori della sicurezza (CSP / CSE)",
    "Piani di sicurezza e cantieri (PSC / POS)",
    "Direzione lavori e contabilità di cantiere",
    "Computi metrici e capitolati",
    "Due diligence tecnico-immobiliare",
    "Consulenti Luce e Gas",
    "Broker",
  ],
  "Corsi di formazione": [
    "Corsi di formazione",
    "Corsi",
    "Formazione",
    "Formazione professionale",
    "Corsi di sicurezza",
  ],
  "Progettazione e direzione lavori": [
    "Progettazione e direzione lavori",
    "Architetti",
    "Architetto",
    "Ingegneri civili e strutturali",
    "Ingegnere civile",
    "Ingegnere strutturale",
    "Ingegneri edili",
    "Ingegnere edile",
    "Geometri",
    "Geometra",
    "Periti edili",
    "Perito edile",
    "Interior designer / Arredatori d'interni",
    "Interior designer",
    "Arredatore d'interni",
    "Progettisti del verde / Paesaggisti",
    "Paesaggista",
    "Tecnici & Pratiche Edilizie",
  ],
  "Catasto, rilievi e pratiche": [
    "Catasto, rilievi e pratiche",
    "Pratiche edilizie e CILA / SCIA / Permessi",
    "Pratiche edilizie",
    "CILA",
    "SCIA",
    "Catasto e volture catastali",
    "Catasto",
    "Volture catastali",
    "Rilievi topografici e laser scanner",
    "Topografo",
    "Droni per ispezioni e rilievi",
    "Frazionamenti e riconfinazioni",
    "Stime immobiliari e perizie di parte",
    "Consulenze tecniche (CTP)",
    "CTP",
    "Accatastamenti e planimetrie",
    "DOCFA",
    "Tecnici & Pratiche Edilizie",
  ],
  "Impianti, energia e certificazioni": [
    "Impianti, energia e certificazioni",
    "Impianti: progettazione, energia e certificazioni",
    "Certificazioni energetiche (APE)",
    "APE",
    "Termotecnici / Ingegneri energetici",
    "Termotecnico",
    "Ingegnere energetico",
    "Diagnosi energetiche e riqualificazione",
    "Progettazione impianti elettrici",
    "Progettazione impianti idrici e termoidraulici",
    "Collaudi e verifiche impianti",
    "Consulenti fotovoltaico e comunità energetiche",
    "Comunità energetiche",
    "Tecnici & Pratiche Edilizie",
  ],
  "Sicurezza, acustica e norme": [
    "Sicurezza, acustica e norme",
    "Coordinatori della sicurezza (CSP / CSE)",
    "CSP",
    "CSE",
    "Piani di sicurezza e cantieri (PSC / POS)",
    "PSC",
    "POS",
    "Tecnici competenti in acustica",
    "Prevenzione incendi e pratiche VV.F.",
    "VV.F.",
    "Geologi e indagini geognostiche",
    "Geologo",
    "Collaudatori statici e strutturali",
    "Direzione lavori e contabilità di cantiere",
    "Direzione lavori",
    "Tecnici & Pratiche Edilizie",
  ],
  "Consulenza operativa e bonus": [
    "Consulenza operativa e bonus",
    "Pratiche detrazioni e bonus edilizi",
    "Bonus edilizi",
    "Detrazioni fiscali",
    "ENEA",
    "Computi metrici e capitolati",
    "Computo metrico",
    "Gestione appalti e verifica fornitori",
    "Due diligence tecnico-immobiliare",
    "Due diligence immobiliare",
    "Tecnici & Pratiche Edilizie",
  ],
  "Legale e Avvocati": [
    "Legale e Avvocati",
    "Avvocato",
    "Studio legale",
    "Avvocato civilista",
    "Avvocato penalista",
    "Avvocato del lavoro",
    "Avvocato amministrativista",
    "Avvocato tributarista / fiscale",
    "Diritto immobiliare e locazioni",
    "Diritto condominiale",
    "Recupero crediti e contrattualistica",
    "Risarcimento danni e infortunistica",
    "Consulenza legale per imprese e appalti",
  ],
  Architetti: ["Architetti", "Architetto", "Studio di architettura", "Architetto / Interior Designer"],
  Geometri: ["Geometri", "Geometra", "Studio geometra", "Pratiche edilizie"],
  "Ingegneri civili e strutturali": ["Ingegneri civili e strutturali", "Ingegnere civile", "Ingegnere strutturale"],
  "Ingegneri edili": ["Ingegneri edili", "Ingegnere edile", "Studio ingegneria"],
  "Interior designer / Arredatori d'interni": [
    "Interior designer / Arredatori d'interni",
    "Interior designer",
    "Arredatore d'interni",
    "Arredatori",
  ],
  "Periti edili": ["Periti edili", "Perito edile"],
  "Progettisti del verde / Paesaggisti": ["Progettisti del verde / Paesaggisti", "Paesaggista", "Architetto paesaggista"],
  "Accatastamenti e planimetrie": ["Accatastamenti e planimetrie", "Accatastamento", "Planimetrie", "DOCFA"],
  "Catasto e volture catastali": ["Catasto e volture catastali", "Catasto", "Volture catastali", "Visura catastale"],
  "Consulenze tecniche (CTP)": ["Consulenze tecniche (CTP)", "CTP", "Consulente tecnico di parte"],
  "Droni per ispezioni e rilievi": ["Droni per ispezioni e rilievi", "Drone", "Droni", "Ispezioni con drone"],
  "Frazionamenti e riconfinazioni": ["Frazionamenti e riconfinazioni", "Frazionamento", "Riconfinazione", "PREGEO"],
  "Pratiche edilizie e CILA / SCIA / Permessi": [
    "Pratiche edilizie e CILA / SCIA / Permessi",
    "Pratiche edilizie",
    "CILA",
    "SCIA",
    "Permesso di costruire",
    "Sanatoria",
  ],
  "Rilievi topografici e laser scanner": ["Rilievi topografici e laser scanner", "Topografo", "Rilievi topografici", "Laser scanner"],
  "Stime immobiliari e perizie di parte": ["Stime immobiliari e perizie di parte", "Stima immobiliare", "Perizia immobiliare"],
  "Certificazioni energetiche (APE)": [
    "Certificazioni energetiche (APE)",
    "APE",
    "Certificazione energetica",
    "Attestato di prestazione energetica",
    "Certificatore energetico",
  ],
  "Collaudi e verifiche impianti": ["Collaudi e verifiche impianti", "Collaudo impianti", "Verifica impianti", "DiRi"],
  "Consulenti fotovoltaico e comunità energetiche": [
    "Consulenti fotovoltaico e comunità energetiche",
    "Consulente fotovoltaico",
    "Comunità energetiche",
    "CER",
  ],
  "Diagnosi energetiche e riqualificazione": [
    "Diagnosi energetiche e riqualificazione",
    "Diagnosi energetica",
    "Audit energetico",
    "Riqualificazione energetica",
  ],
  "Progettazione impianti elettrici": ["Progettazione impianti elettrici", "Progetto impianto elettrico"],
  "Progettazione impianti idrici e termoidraulici": [
    "Progettazione impianti idrici e termoidraulici",
    "Progetto impianto idrico",
    "Progetto termoidraulico",
  ],
  "Termotecnici / Ingegneri energetici": ["Termotecnici / Ingegneri energetici", "Termotecnico", "Ingegnere energetico", "Legge 10"],
  "Collaudatori statici e strutturali": ["Collaudatori statici e strutturali", "Collaudatore statico", "Collaudo strutturale"],
  "Coordinatori della sicurezza (CSP / CSE)": [
    "Coordinatori della sicurezza (CSP / CSE)",
    "Coordinatore sicurezza",
    "CSP",
    "CSE",
  ],
  "Direzione lavori e contabilità di cantiere": [
    "Direzione lavori e contabilità di cantiere",
    "Direzione lavori",
    "Direttore lavori",
    "Contabilità cantiere",
  ],
  "Geologi e indagini geognostiche": ["Geologi e indagini geognostiche", "Geologo", "Indagini geognostiche"],
  "Piani di sicurezza e cantieri (PSC / POS)": [
    "Piani di sicurezza e cantieri (PSC / POS)",
    "PSC",
    "POS",
    "Piani di sicurezza",
  ],
  "Prevenzione incendi e pratiche VV.F.": ["Prevenzione incendi e pratiche VV.F.", "Prevenzione incendi", "VV.F.", "SCIA antincendio"],
  "Tecnici competenti in acustica": ["Tecnici competenti in acustica", "Tecnico acustica", "Acustica edilizia"],
  "Computi metrici e capitolati": ["Computi metrici e capitolati", "Computo metrico", "Capitolato"],
  "Due diligence tecnico-immobiliare": ["Due diligence tecnico-immobiliare", "Due diligence immobiliare"],
  "Gestione appalti e verifica fornitori": ["Gestione appalti e verifica fornitori", "Gestione appalti"],
  "Pratiche detrazioni e bonus edilizi": ["Pratiche detrazioni e bonus edilizi", "Bonus edilizi", "Detrazioni fiscali", "ENEA"],
  "Avvocato civilista": ["Avvocato civilista", "Avvocato civile", "Diritto civile", "Avvocato", "Studio legale"],
  "Avvocato penalista": ["Avvocato penalista", "Avvocato penale", "Diritto penale", "Avvocato", "Studio legale"],
  "Avvocato del lavoro": ["Avvocato del lavoro", "Giuslavorista", "Diritto del lavoro", "Avvocato", "Studio legale"],
  "Avvocato amministrativista": ["Avvocato amministrativista", "Diritto amministrativo", "Ricorsi TAR", "Avvocato", "Studio legale"],
  "Avvocato tributarista / fiscale": ["Avvocato tributarista / fiscale", "Avvocato tributarista", "Tributarista", "Diritto tributario", "Avvocato"],
  "Consulenza legale per imprese e appalti": ["Consulenza legale per imprese e appalti", "Legale imprese", "Legale appalti", "Avvocato"],
  "Diritto condominiale": ["Diritto condominiale", "Avvocato condominiale", "Condominio"],
  "Diritto immobiliare e locazioni": ["Diritto immobiliare e locazioni", "Diritto immobiliare", "Locazioni", "Sfratti"],
  "Recupero crediti e contrattualistica": ["Recupero crediti e contrattualistica", "Recupero crediti", "Contrattualistica"],
  "Risarcimento danni e infortunistica": ["Risarcimento danni e infortunistica", "Risarcimento danni", "Infortunistica"],
  Idraulica: ["Idraulica", "Idraulico", "Idraulica & Termoidraulica", "Riparazione Elettrodomestici"],
  Idraulico: ["Idraulico", "Idraulica", "Idraulica & Termoidraulica"],
  Termoidraulica: ["Termoidraulica", "Installazione Condizionatori", "Idraulica & Termoidraulica"],
  "Elettricità": ["Elettricità", "Elettricista", "Elettricità & Fotovoltaico"],
  Edilizia: ["Edilizia", "Edilizia & Muratura", "Ristrutturazioni", "Ristrutturazione Casa"],
  Imbiancatura: ["Imbiancatura", "Imbianchino", "Pittura, Cartongesso & Finiture"],
  Imbianchino: ["Imbianchino", "Imbiancatura", "Pittura, Cartongesso & Finiture"],
  Giardinaggio: ["Giardinaggio", "Giardiniere", "Giardinaggio & Esterni"],
  Giardiniere: ["Giardiniere", "Giardinaggio", "Giardinaggio & Esterni"],
  "Consulenti Luce e Gas": ["Consulenti Luce e Gas", "Broker", "Tecnici & Pratiche Edilizie"],
  "Altri Servizi": [
    "Altri Servizi",
    "Pulizia",
    "Pulizie a Fondo",
    "Trasporti",
    "Svuota Cantine",
    "Zanzariere",
    "NCC",
    "Noleggio con Conducente",
    "Catering",
    "Assicurazione",
    "Investigatore Privato",
  ],
};

function normCategoryLookupKey(val: unknown): string {
  return String(val || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function expandCategorySynonymsServer(rawCategoria: unknown): string[] {
  const raw = String(rawCategoria || "").trim();
  if (!raw) return [];
  const normInput = normCategoryLookupKey(raw);
  const out = new Set<string>([raw, normInput]);

  // 1. Corrispondenze dirette e case-insensitive da CATEGORY_SYNONYMS_SERVER
  for (const [k, list] of Object.entries(CATEGORY_SYNONYMS_SERVER)) {
    const kNorm = normCategoryLookupKey(k);
    const listNorm = list.map((item) => normCategoryLookupKey(item));
    if (kNorm === normInput || listNorm.includes(normInput)) {
      out.add(k);
      out.add(kNorm);
      for (const item of list) {
        out.add(item);
        out.add(normCategoryLookupKey(item));
      }
    }
  }

  // 2. Corrispondenza tramite mappa canonica HOME_CATEGORY_SYNONYM_MAP
  const canonical = HOME_CATEGORY_SYNONYM_MAP[normInput];
  if (canonical) {
    out.add(canonical);
    out.add(normCategoryLookupKey(canonical));
    for (const item of CATEGORY_SYNONYMS_SERVER[canonical] || []) {
      out.add(item);
      out.add(normCategoryLookupKey(item));
    }
  }

  // 3. Corrispondenza tramite sottocategorie del catalogo
  for (const cat of SERVICE_CATEGORY_CATALOG_CORE) {
    if (
      normCategoryLookupKey(cat.name) === normInput ||
      cat.subcategories.some((s) => normCategoryLookupKey(s) === normInput)
    ) {
      out.add(cat.name);
      out.add(normCategoryLookupKey(cat.name));
      for (const item of CATEGORY_SYNONYMS_SERVER[cat.name] || []) {
        out.add(item);
        out.add(normCategoryLookupKey(item));
      }
    }
  }

  return Array.from(out).filter(Boolean);
}

export const TIPI_CONTRATTO_CORE = [
  "Full-time",
  "Part-time",
  "Stagionale",
  "Apprendistato",
  "A chiamata",
  "Tirocinio",
] as const;

export interface ProductCategorySeedNode {
  slug: string;
  nome: string;
  sort_order: number;
  depth: number;
  path: string;
  sub_path: string;
  root_nome: string;
  parent_slug: string | null;
  children?: ProductCategorySeedNode[];
}

interface RawProductTreeDef {
  nome: string;
  slugSegment?: string;
  children?: RawProductTreeDef[];
}

const RAW_PRODUCT_CATEGORY_TREE: readonly RawProductTreeDef[] = [
  {
    nome: "Edilizia",
    children: [
      { nome: "Betoniere e impastatrici" },
      { nome: "Demolizione e martelli demolitori" },
      { nome: "Levigatrici, scanalatrici e carteggiatrici" },
      { nome: "Taglio, carotaggio e troncatrici" },
      { nome: "Compattazione, vibrazione e costipatori" },
      { nome: "Ponteggi, puntelli e casseforme" },
      { nome: "Misurazione, livelle laser e tracciatori" },
      { nome: "Attrezzatura manuale e accessori cantiere" },
    ],
  },
  {
    nome: "Movimentazione",
    children: [
      { nome: "Piattaforme aeree" },
      { nome: "Trabatelli e scale professionali" },
      { nome: "Transpallet" },
      { nome: "Transpallet manuali ed elettrici" },
      { nome: "Carrelli Elevatori Elettrici" },
      { nome: "Carrelli Elevatori Diesel" },
      { nome: "Stoccatori Elettrici" },
      { nome: "Stoccatori Elettrici Autocaricanti" },
      { nome: "Carrelli elevatori e sollevatori telescopici" },
      { nome: "Miniescavatori" },
      { nome: "Mini Dumper" },
      { nome: "Movimento terra (miniescavatori, minipale, dumper)" },
      { nome: "Argani, paranchi e sollevamento carichi" },
      { nome: "Rampe di carico e carrelli trasporto" },
    ],
  },
  {
    nome: "Giardinaggio",
    children: [
      { nome: "Motoseghe e potatori" },
      { nome: "Biotrituratori e cippatrici" },
      { nome: "Rasaerba, trattorini e decespugliatori" },
      { nome: "Tagliasiepi e soffiatori" },
      { nome: "Trivelle, motozappe e motocoltivatori" },
      { nome: "Sementi, terricci e concimi" },
      { nome: "Irrigazione, pompe e accessori giardino" },
    ],
  },
  {
    nome: "Climatizzazione ed eventi",
    children: [
      { nome: "Riscaldatori e generatori di aria calda" },
      { nome: "Condizionatori e raffrescatori portatili" },
      { nome: "Deumidificatori ed essiccatori da cantiere" },
      { nome: "Ventilatori ed estrattori d'aria" },
      { nome: "Gazebo, tendoni e coperture eventi" },
      { nome: "Tavoli, sedie, transenne e allestimenti" },
    ],
  },
  {
    nome: "Illuminazione e generatori",
    children: [
      { nome: "Torri faro e fari da cantiere LED" },
      { nome: "Gruppi elettrogeni silenziati e portatili" },
      { nome: "Caricabatterie, avviatori e power station" },
      { nome: "Quadri elettrici da cantiere e prolunghe industriali" },
      { nome: "Compressori d'aria e utensili pneumatici" },
    ],
  },
  {
    nome: "Pulizia",
    children: [
      { nome: "Idropulitrici ad acqua fredda e calda" },
      { nome: "Lavasciuga pavimenti" },
      { nome: "Monospazzole e lucidatrici" },
      { nome: "Aspiratori industriali" },
      { nome: "Spazzatrici meccaniche e motorizzate" },
      { nome: "Generatori di vapore e sanificazione" },
    ],
  },
  {
    nome: "Autonoleggio",
    children: [
      { nome: "Furgoni chiusi" },
      { nome: "Furgoni cassonati e ribaltabili" },
      { nome: "Furgoni con sponda idraulica" },
      { nome: "Pulmini 9 posti" },
      { nome: "Autovetture e veicoli commerciali" },
      { nome: "Rimorchi e carrelli appendice" },
    ],
  },
  {
    nome: "Vendita & Usato",
    children: [
      { nome: "Mezzi e macchinari ex-noleggio" },
      { nome: "Attrezzature edili usate e nuove" },
      { nome: "Macchine movimento terra e sollevamento in vendita" },
      { nome: "Attrezzature giardinaggio e pulizia in vendita" },
      { nome: "Veicoli commerciali e furgoni usati" },
      { nome: "Ricambi, accessori e stock materiali" },
    ],
  },
];

function slugifyProductSegment(label: string): string {
  return String(label || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildProductTreeSeed(
  defs: readonly RawProductTreeDef[],
  parentSlug: string | null = null,
  parentPath = "",
  rootNome = "",
  depth = 1
): ProductCategorySeedNode[] {
  return defs.map((def, idx) => {
    const seg = def.slugSegment || slugifyProductSegment(def.nome);
    const slug = parentSlug ? `${parentSlug}/${seg}` : seg;
    const path = parentPath ? `${parentPath} > ${def.nome}` : def.nome;
    const currentRoot = rootNome || def.nome;
    const sub_path = depth <= 1 ? "" : path.slice(currentRoot.length + 3);
    const children = Array.isArray(def.children) && def.children.length > 0
      ? buildProductTreeSeed(def.children, slug, path, currentRoot, depth + 1)
      : [];
    return {
      slug,
      nome: def.nome,
      sort_order: idx + 1,
      depth,
      path,
      sub_path,
      root_nome: currentRoot,
      parent_slug: parentSlug,
      children,
    };
  });
}

export const PRODUCT_CATEGORY_TREE_CORE: readonly ProductCategorySeedNode[] =
  buildProductTreeSeed(RAW_PRODUCT_CATEGORY_TREE);

export function flattenProductCategoryTreeCore(
  nodes: readonly ProductCategorySeedNode[] = PRODUCT_CATEGORY_TREE_CORE
): ProductCategorySeedNode[] {
  const out: ProductCategorySeedNode[] = [];
  const visit = (list: readonly ProductCategorySeedNode[]) => {
    for (const node of list) {
      out.push(node);
      if (node.children && node.children.length > 0) {
        visit(node.children);
      }
    }
  };
  visit(nodes);
  return out;
}

export const PRODUCT_CATEGORY_FLAT_CORE: readonly ProductCategorySeedNode[] =
  flattenProductCategoryTreeCore(PRODUCT_CATEGORY_TREE_CORE);

function cloneProductTreeNodeCore(node: ProductCategorySeedNode): ProductCategorySeedNode {
  return {
    ...node,
    children: Array.isArray(node.children) ? node.children.map(cloneProductTreeNodeCore) : [],
  };
}

function mergeProductTreeWithSeedCore(
  dbNodes: ProductCategorySeedNode[],
  seedNodes: readonly ProductCategorySeedNode[] = PRODUCT_CATEGORY_TREE_CORE
): ProductCategorySeedNode[] {
  const result = dbNodes.map(cloneProductTreeNodeCore);
  const bySlug = new Map<string, ProductCategorySeedNode>();
  for (const node of result) {
    if (node.slug) bySlug.set(String(node.slug).toLowerCase(), node);
  }

  for (const seed of seedNodes) {
    const key = String(seed.slug || "").toLowerCase();
    const existing = bySlug.get(key);
    if (existing) {
      existing.children = mergeProductTreeWithSeedCore(existing.children || [], seed.children || []);
    } else {
      const cloned = cloneProductTreeNodeCore(seed);
      result.push(cloned);
      if (key) bySlug.set(key, cloned);
    }
  }
  return result;
}

export const SUPPORTED_CATEGORY_LOCALES = ["it", "es", "en", "pt", "fr", "de"] as const;

export function slugifyCategorySegmentCore(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

export function normalizeTranslationsJsonCore(raw: unknown): Record<string, string> {
  let obj: any = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  const out: Record<string, string> = {};
  for (const loc of SUPPORTED_CATEGORY_LOCALES) {
    const val = String(obj[loc] ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
    if (val) out[loc] = val;
  }
  return out;
}

export function buildServiceCatalogFromRowsCore(
  catRows?: any[] | null,
  subRows?: any[] | null,
  options: { includeInactive?: boolean } = {}
) {
  const cats = Array.isArray(catRows) ? catRows : [];
  const subs = Array.isArray(subRows) ? subRows : [];
  if (cats.length === 0) {
    return {
      source: "static" as const,
      categorie: [...SERVICE_CATEGORIES_CORE],
      sottocategorie: { ...SERVICE_SUBCATEGORIES_CORE } as Record<string, string[]>,
      catalog: SERVICE_CATEGORY_CATALOG_CORE.map((c, idx) => ({
        slug: c.slug,
        name: c.name,
        nome: c.name,
        ordine: idx + 1,
        attiva: true,
        translations: {} as Record<string, string>,
        subcategories: [...c.subcategories],
        sottocategorie: c.subcategories.map((s, sIdx) => ({
          slug: `${c.slug}-${slugifyCategorySegmentCore(s)}`,
          categoria_slug: c.slug,
          nome: s,
          ordine: sIdx + 1,
          attiva: true,
          translations: {} as Record<string, string>,
        })),
      })),
    };
  }

  const includeInactive = Boolean(options.includeInactive);
  const subsByCatSlug = new Map<string, any[]>();
  for (const r of subs) {
    const catSlug = String(r?.categoria_slug || "").trim();
    const nome = String(r?.nome || "").trim();
    if (!catSlug || !nome) continue;
    const isActive = r?.attiva !== false;
    if (!includeInactive && !isActive) continue;
    const list = subsByCatSlug.get(catSlug) || [];
    list.push({
      slug: String(r?.slug || "").trim(),
      categoria_slug: catSlug,
      nome,
      ordine: Number(r?.ordine) || 0,
      attiva: isActive,
      translations: normalizeTranslationsJsonCore(r?.translations),
      updated_at: r?.updated_at instanceof Date ? r.updated_at.toISOString() : r?.updated_at || null,
    });
    subsByCatSlug.set(catSlug, list);
  }
  for (const [, list] of subsByCatSlug) {
    list.sort((a, b) => (a.ordine - b.ordine) || a.nome.localeCompare(b.nome, "it", { sensitivity: "base" }));
  }

  const filteredCats = cats
    .filter((r) => {
      const slug = String(r?.slug || "").trim();
      const nome = String(r?.nome || "").trim();
      if (!slug || !nome) return false;
      return includeInactive || r?.attiva !== false;
    })
    .map((r) => {
      const slug = String(r.slug).trim();
      const nome = String(r.nome).trim();
      const catSubs = subsByCatSlug.get(slug) || [];
      return {
        slug,
        name: nome,
        nome,
        ordine: Number(r?.ordine) || 0,
        attiva: r?.attiva !== false,
        translations: normalizeTranslationsJsonCore(r?.translations),
        updated_at: r?.updated_at instanceof Date ? r.updated_at.toISOString() : r?.updated_at || null,
        subcategories: catSubs.map((s) => s.nome),
        sottocategorie: catSubs,
      };
    })
    .sort((a, b) => (a.ordine - b.ordine) || a.nome.localeCompare(b.nome, "it", { sensitivity: "base" }));

  const categorie = filteredCats.map((c) => c.nome);
  const sottocategorie: Record<string, string[]> = {};
  for (const c of filteredCats) {
    sottocategorie[c.nome] = c.subcategories;
  }

  return {
    source: "neon" as const,
    categorie,
    sottocategorie,
    catalog: filteredCats,
  };
}

export function buildProductTreeFromRowsCore(
  rows: any[],
  options: { includeInactive?: boolean } = {}
): ProductCategorySeedNode[] {
  const inputRows = Array.isArray(rows) ? rows : [];
  if (inputRows.length === 0) {
    return PRODUCT_CATEGORY_TREE_CORE.map(cloneProductTreeNodeCore);
  }

  const includeInactive = Boolean(options.includeInactive);
  const nodeById = new Map<number, any>();
  const rowById = new Map<number, any>();
  const filteredRows = inputRows.filter((r) => {
    const id = Number(r?.id);
    const nome = String(r?.nome || "").trim();
    const slug = String(r?.slug || "").trim();
    if (!Number.isFinite(id) || id <= 0 || !nome || !slug) return false;
    return includeInactive || r?.attiva !== false;
  });

  if (filteredRows.length === 0) {
    return [];
  }

  for (const r of filteredRows) {
    const id = Number(r.id);
    rowById.set(id, r);
    nodeById.set(id, {
      id,
      parent_id: r?.parent_id !== null && r?.parent_id !== undefined ? Number(r.parent_id) : null,
      slug: String(r.slug).trim(),
      nome: String(r.nome).trim(),
      sort_order: Number(r?.sort_order) || 0,
      depth: Number(r?.depth) || (r?.parent_id ? 2 : 1),
      path: String(r?.path || r.nome).trim(),
      sub_path: "",
      root_nome: String(r.nome).trim(),
      parent_slug: null,
      attiva: r?.attiva !== false,
      translations: normalizeTranslationsJsonCore(r?.translations),
      updated_at: r?.updated_at instanceof Date ? r.updated_at.toISOString() : r?.updated_at || null,
      children: [],
    });
  }

  const roots: any[] = [];
  for (const [, node] of nodeById) {
    const pid = node.parent_id;
    if (pid !== null && pid > 0 && nodeById.has(pid) && pid !== node.id) {
      const parent = nodeById.get(pid);
      node.parent_slug = parent.slug;
      parent.children.push(node);
    } else if (pid === null || !rowById.has(pid)) {
      node.parent_id = pid && rowById.has(pid) ? pid : null;
      roots.push(node);
    }
  }

  const sortRec = (list: any[]) => {
    list.sort((a, b) => (a.sort_order - b.sort_order) || (a.id - b.id));
    for (const n of list) {
      if (Array.isArray(n.children) && n.children.length > 0) {
        sortRec(n.children);
      }
    }
  };
  sortRec(roots);

  const finalizePaths = (node: any, rootName: string, ancestorSegments: string[], depth: number) => {
    const segments = [...ancestorSegments, node.nome];
    node.root_nome = rootName;
    node.depth = depth;
    node.path = segments.join(" > ");
    node.sub_path = depth > 1 ? segments.slice(1).join(" > ") : "";
    for (const child of node.children || []) {
      child.parent_slug = node.slug;
      finalizePaths(child, rootName, segments, depth + 1);
    }
  };

  for (const root of roots) {
    finalizePaths(root, root.nome, [], 1);
  }

  return roots;
}

const PRODUCT_FLAT_SUBS_BY_ROOT: Record<string, string[]> = Object.fromEntries(
  PRODUCT_CATEGORY_TREE_CORE.map((root) => {
    const subs = flattenProductCategoryTreeCore(root.children || [])
      .map((n) => n.sub_path)
      .filter(Boolean);
    return [root.nome, subs];
  })
);

export const CATEGORIE_ANNUNCI_CORE: Record<string, string[]> = {
  ...PRODUCT_FLAT_SUBS_BY_ROOT,
};

export const LEGACY_CATEGORIE_ANNUNCI_KEYS: readonly string[] = [
  "Bagno",
  "Contract",
  "Decor",
  "Edilizia, Materiali e Finiture",
  "Macchine, Utensili e Giardinaggio",
  "Sport e Tempo Libero",
  "Giochi, LEGO e Collezionismo",
  "Casa, Arredo e Elettrodomestici",
  "Informatica, Telefonia e Foto",
  "Abbigliamento, Accessori e Infanzia",
  "Veicoli, Ricambi e Altro",
  "Edilizia e Cantiere",
  "Colori e Vernici",
  "Idraulica e Termoidraulica",
  "Elettricità e Illuminazione",
  "Serramenti e Infissi",
  "Ferramenta e Fissaggi",
  "Giardinaggio e Esterni",
  "Mezzi e Attrezzature",
  "Pavimenti e Rivestimenti",
  "Altro",
  "Movimento terra",
  "Edilizia e betoniere",
  "Ponteggi e facciate",
  "Lavori in quota",
  "Elettroutensili",
  "Idraulica e riscaldamento",
  "Trasporto e sollevamento",
  "Pulizia industriale",
] as const;

const LEGACY_ANNUNCIO_TO_MACRO_CORE: Record<string, string> = {
  "movimento terra": "Movimentazione",
  "trasporto e sollevamento": "Movimentazione",
  "mezzi e attrezzature": "Movimentazione",
  "macchine, utensili e giardinaggio": "Movimentazione",
  "carrelli elevatori elettrici": "Movimentazione",
  "carrelli elevatori diesel": "Movimentazione",
  miniescavatori: "Movimentazione",
  "mini dumper": "Movimentazione",
  "stoccatori elettrici autocaricanti": "Movimentazione",
  transpallet: "Movimentazione",
  "stoccatori elettrici": "Movimentazione",
  "edilizia e betoniere": "Edilizia",
  "ponteggi e facciate": "Edilizia",
  "lavori in quota": "Movimentazione",
  elettroutensili: "Edilizia",
  "edilizia e cantiere": "Edilizia",
  "edilizia, materiali e finiture": "Edilizia",
  "colori e vernici": "Edilizia",
  "idraulica e riscaldamento": "Edilizia",
  "idraulica e termoidraulica": "Edilizia",
  "elettricita e illuminazione": "Illuminazione e generatori",
  "serramenti e infissi": "Edilizia",
  "pavimenti e rivestimenti": "Edilizia",
  "ferramenta e fissaggi": "Edilizia",
  "giardinaggio e esterni": "Giardinaggio",
  "pulizia industriale": "Pulizia",
  bagno: "Vendita & Usato",
  contract: "Vendita & Usato",
  decor: "Vendita & Usato",
  "sport e tempo libero": "Vendita & Usato",
  "giochi, lego e collezionismo": "Vendita & Usato",
  "casa, arredo e elettrodomestici": "Vendita & Usato",
  "informatica, telefonia e foto": "Vendita & Usato",
  "abbigliamento, accessori e infanzia": "Vendita & Usato",
  "veicoli, ricambi e altro": "Autonoleggio",
  altro: "Vendita & Usato",
};

function normAnnuncioKeyCore(val: unknown): string {
  return String(val || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function resolveProductCategoryNodeCore(
  rawCategoria: unknown,
  rawSottocategoria?: unknown,
  rawSlug?: unknown
): ProductCategorySeedNode | null {
  const cleanSlug = String(rawSlug || "").trim().toLowerCase();
  if (cleanSlug) {
    const bySlug = PRODUCT_CATEGORY_FLAT_CORE.find((n) => n.slug === cleanSlug);
    if (bySlug) return bySlug;
  }

  const cleanCat = String(rawCategoria || "").trim();
  const cleanSub = String(rawSottocategoria || "").trim();
  const normCat = normAnnuncioKeyCore(cleanCat);
  const normSub = normAnnuncioKeyCore(cleanSub);

  if (normSub) {
    let pool: readonly ProductCategorySeedNode[] = PRODUCT_CATEGORY_FLAT_CORE;
    if (normCat) {
      const rootPool = PRODUCT_CATEGORY_FLAT_CORE.filter((n) => normAnnuncioKeyCore(n.root_nome) === normCat);
      if (rootPool.length > 0) {
        pool = rootPool;
      } else {
        const subRootNode = PRODUCT_CATEGORY_FLAT_CORE.find(
          (n) => normAnnuncioKeyCore(n.nome) === normCat || normAnnuncioKeyCore(n.path) === normCat
        );
        if (subRootNode) {
          pool = PRODUCT_CATEGORY_FLAT_CORE.filter(
            (n) =>
              n.slug === subRootNode.slug ||
              n.slug.startsWith(`${subRootNode.slug}/`)
          );
        } else {
          const macroFallback = LEGACY_ANNUNCIO_TO_MACRO_CORE[normCat];
          if (macroFallback) {
            pool = PRODUCT_CATEGORY_FLAT_CORE.filter(
              (n) => normAnnuncioKeyCore(n.root_nome) === normAnnuncioKeyCore(macroFallback)
            );
          } else {
            pool = [];
          }
        }
      }
    }

    const exactPath = pool.find(
      (n) =>
        normAnnuncioKeyCore(n.sub_path) === normSub ||
        normAnnuncioKeyCore(n.path) === normSub
    );
    if (exactPath) return exactPath;

    const byLeafName = pool.find((n) => n.depth >= 2 && normAnnuncioKeyCore(n.nome) === normSub);
    if (byLeafName) return byLeafName;

    const globalExact = PRODUCT_CATEGORY_FLAT_CORE.find(
      (n) =>
        normAnnuncioKeyCore(n.sub_path) === normSub ||
        normAnnuncioKeyCore(n.path) === normSub ||
        (n.depth >= 2 && normAnnuncioKeyCore(n.nome) === normSub)
    );
    if (globalExact) return globalExact;
  }

  if (normCat) {
    const byRootOrPath = PRODUCT_CATEGORY_FLAT_CORE.find(
      (n) =>
        normAnnuncioKeyCore(n.path) === normCat ||
        (n.depth === 1 && normAnnuncioKeyCore(n.nome) === normCat)
    );
    if (byRootOrPath) return byRootOrPath;

    const byNodeName = PRODUCT_CATEGORY_FLAT_CORE.find((n) => normAnnuncioKeyCore(n.nome) === normCat);
    if (byNodeName) return byNodeName;

    const macroFallback = LEGACY_ANNUNCIO_TO_MACRO_CORE[normCat];
    if (macroFallback) {
      const rootNode = PRODUCT_CATEGORY_TREE_CORE.find(
        (n) => normAnnuncioKeyCore(n.nome) === normAnnuncioKeyCore(macroFallback)
      );
      if (rootNode) return rootNode;
    }
  }

  return null;
}

export function resolveAnnuncioCategoryCore(raw: unknown): string {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  const norm = normAnnuncioKeyCore(clean);
  const prodNode = resolveProductCategoryNodeCore(clean);
  if (prodNode) return prodNode.root_nome;
  if (LEGACY_ANNUNCIO_TO_MACRO_CORE[norm]) return LEGACY_ANNUNCIO_TO_MACRO_CORE[norm];
  const direct = Object.keys(CATEGORIE_ANNUNCI_CORE).find((k) => normAnnuncioKeyCore(k) === norm);
  if (direct) return direct;
  const legacy = LEGACY_CATEGORIE_ANNUNCI_KEYS.find((k) => normAnnuncioKeyCore(k) === norm);
  if (legacy) return LEGACY_ANNUNCIO_TO_MACRO_CORE[normAnnuncioKeyCore(legacy)] || legacy;
  const svc = SERVICE_CATEGORIES_CORE.find((k) => normAnnuncioKeyCore(k) === norm);
  if (svc) return svc;
  for (const [catName, subs] of Object.entries(CATEGORIE_ANNUNCI_CORE)) {
    if (subs.some((s) => normAnnuncioKeyCore(s) === norm)) return catName;
  }
  return clean;
}

export function getAnnuncioCategoryFilterTermsCore(rawCategoria: unknown, rawSlug?: unknown): string[] {
  const terms = new Set<string>();
  const add = (val: unknown) => {
    const clean = String(val || "").trim();
    if (clean) terms.add(clean);
  };

  const cleanCat = String(rawCategoria || "").trim();
  const cleanSlug = String(rawSlug || "").trim().toLowerCase();
  add(cleanCat);

  const node = cleanSlug
    ? resolveProductCategoryNodeCore("", "", cleanSlug)
    : cleanCat
      ? resolveProductCategoryNodeCore(cleanCat)
      : null;

  if (node) {
    if (node.depth === 1) {
      add(node.nome);
      for (const child of node.children || []) {
        add(child.nome);
      }
      for (const [legacyKey, macroNome] of Object.entries(LEGACY_ANNUNCIO_TO_MACRO_CORE)) {
        if (normAnnuncioKeyCore(macroNome) === normAnnuncioKeyCore(node.nome)) {
          const origKey = LEGACY_CATEGORIE_ANNUNCI_KEYS.find((k) => normAnnuncioKeyCore(k) === legacyKey);
          if (origKey) add(origKey);
        }
      }
    } else {
      add(node.root_nome);
      add(node.nome);
    }
  }

  return Array.from(terms);
}

export function isValidAnnuncioCategory(cat: unknown): boolean {
  const clean = String(cat || "").trim();
  if (!clean) return false;
  const norm = normAnnuncioKeyCore(clean);
  if (resolveProductCategoryNodeCore(clean)) return true;
  if (LEGACY_ANNUNCIO_TO_MACRO_CORE[norm]) return true;
  if (Object.keys(CATEGORIE_ANNUNCI_CORE).some((k) => normAnnuncioKeyCore(k) === norm)) return true;
  if (LEGACY_CATEGORIE_ANNUNCI_KEYS.some((k) => normAnnuncioKeyCore(k) === norm)) return true;
  if (SERVICE_CATEGORIES_CORE.some((k) => normAnnuncioKeyCore(k) === norm)) return true;
  return Object.values(CATEGORIE_ANNUNCI_CORE).some((subs) =>
    subs.some((s) => normAnnuncioKeyCore(s) === norm)
  );
}

export function getLegacySubcategoryCompatSqlCore(rawSub: unknown): string {
  const n = normAnnuncioKeyCore(rawSub);
  if (!n) return "";
  if (n === "carrelli elevatori elettrici") {
    return "(COALESCE(sottocategoria, '') ILIKE 'Carrelli elevatori e sollevatori telescopici%' AND (titolo ILIKE '%elettric%' OR descrizione ILIKE '%elettric%')) OR (titolo ILIKE '%carrell%' AND titolo ILIKE '%elettric%')";
  }
  if (n === "carrelli elevatori diesel") {
    return "(COALESCE(sottocategoria, '') ILIKE 'Carrelli elevatori e sollevatori telescopici%' AND (titolo ILIKE '%diesel%' OR descrizione ILIKE '%diesel%')) OR (titolo ILIKE '%carrell%' AND titolo ILIKE '%diesel%')";
  }
  if (n === "miniescavatori") {
    return "(COALESCE(sottocategoria, '') ILIKE 'Movimento terra%' AND (titolo ILIKE '%miniescavator%' OR titolo ILIKE '%escavator%' OR descrizione ILIKE '%miniescavator%'))";
  }
  if (n === "mini dumper") {
    return "(COALESCE(sottocategoria, '') ILIKE 'Movimento terra%' AND (titolo ILIKE '%dumper%' OR descrizione ILIKE '%dumper%'))";
  }
  if (n === "stoccatori elettrici autocaricanti") {
    return "(titolo ILIKE '%stoccator%' AND titolo ILIKE '%autocaricant%')";
  }
  if (n === "transpallet") {
    return "COALESCE(sottocategoria, '') ILIKE 'Transpallet manuali ed elettrici%'";
  }
  if (n === "stoccatori elettrici") {
    return "(COALESCE(sottocategoria, '') ILIKE 'Transpallet manuali ed elettrici%' AND titolo ILIKE '%stoccator%') OR (titolo ILIKE '%stoccator%' AND (titolo ILIKE '%elettric%' OR descrizione ILIKE '%elettric%'))";
  }
  return "";
}

export function buildOrderedAnnunciMetaCore(treeRows?: any[] | null, opts: { fromNeon?: boolean } = {}) {
  const hasRows = Array.isArray(treeRows) && treeRows.length > 0;
  const fromNeon = Boolean(opts.fromNeon || hasRows);
  const tree = hasRows
    ? buildProductTreeFromRowsCore(treeRows as any[])
    : fromNeon
      ? []
      : PRODUCT_CATEGORY_TREE_CORE.map(cloneProductTreeNodeCore);

  const dynamicRootsMap: Record<string, string[]> = {};
  const dynamicRootNames: string[] = [];

  for (const root of tree) {
    const subs = flattenProductCategoryTreeCore(root.children || [])
      .map((n) => n.sub_path)
      .filter(Boolean);
    dynamicRootsMap[root.nome] = subs;
    dynamicRootNames.push(root.nome);
  }

  return {
    source: fromNeon ? "neon" : "static",
    categorie: dynamicRootNames,
    sottocategorie: dynamicRootsMap,
    albero_categorie_prodotti: tree,
    unita: [...UNITA_ANNUNCI_CORE],
    stati_usato: [...STATI_USATO_CORE],
    condizioni: ["nuovo", "usato"],
  };
}

export function normalizeProductCondizione(raw: unknown, fallback: "nuovo" | "usato" = "nuovo"): "nuovo" | "usato" {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return fallback;
  if (s === "nuovo" || s === "new" || s.includes("nuov")) return "nuovo";
  if (s === "usato" || s === "used" || ["ottimo", "buono", "revisionato", "da sistemare"].includes(s) || s.includes("usat")) {
    return "usato";
  }
  return fallback;
}

export const TIPI_ANNUNCI_CORE = ["noleggio", "usato", "nuovo", "marketplace"] as const;
export const UNITA_ANNUNCI_CORE = ["giorno", "ora", "settimana", "mese", "fisso"] as const;
export const STATI_USATO_CORE = ["Nuovo", "Ottimo", "Buono", "Revisionato", "Da sistemare"] as const;

export function haversineKmCore(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface GeoJsonPoint {
  type: "Point";
  coordinates: [number, number];
}

function parseFiniteGeoNumber(val: unknown): number | null {
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  if (typeof val === "string") {
    const trimmed = val.trim().replace(",", ".");
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function buildValidGeoPoint(latRaw: unknown, lngRaw: unknown): GeoJsonPoint | null {
  const lat = parseFiniteGeoNumber(latRaw);
  const lng = parseFiniteGeoNumber(lngRaw);
  if (lat === null || lng === null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { type: "Point", coordinates: [lng, lat] };
}

export function normalizeGeoLocationPoint(
  rawLoc: unknown,
  rawLat?: unknown,
  rawLng?: unknown
): GeoJsonPoint | null {
  let loc: any = rawLoc;
  if (typeof loc === "string") {
    const s = loc.trim();
    if (s.startsWith("{") || s.startsWith("[")) {
      try {
        loc = JSON.parse(s);
      } catch {
        loc = null;
      }
    } else {
      loc = null;
    }
  }

  if (Array.isArray(loc) && loc.length >= 2) {
    const pt = buildValidGeoPoint(loc[1], loc[0]);
    if (pt) return pt;
  }

  if (loc && typeof loc === "object") {
    if (Array.isArray(loc.coordinates) && loc.coordinates.length >= 2) {
      const pt = buildValidGeoPoint(loc.coordinates[1], loc.coordinates[0]);
      if (pt) return pt;
    }
    const objLat = loc.lat ?? loc.latitude;
    const objLng = loc.lng ?? loc.lon ?? loc.longitude;
    if (objLat !== undefined && objLng !== undefined) {
      const pt = buildValidGeoPoint(objLat, objLng);
      if (pt) return pt;
    }
  }

  if (rawLat !== undefined || rawLng !== undefined) {
    return buildValidGeoPoint(rawLat, rawLng);
  }
  return null;
}

const GENERIC_NON_GEO_TERMS = new Set([
  "italia",
  "italy",
  "tutta italia",
  "nazionale",
  "online",
  "ovunque",
  "-",
  "n/d",
]);

function isMeaningfulGeoTerm(val: string): boolean {
  const clean = val.trim().replace(/\s+/g, " ");
  if (clean.length < 2) return false;
  return !GENERIC_NON_GEO_TERMS.has(clean.toLowerCase());
}

function stripItalianAddressNoise(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/\bs\.?\s*n\.?\s*c\.?\b/gi, " ")
    .replace(/\b\d{5}\b/g, " ")
    .replace(/\s*[-–/]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .trim();
}

const LOCATION_LOCALE_CONFIG_CORE: Record<
  string,
  { countrycodes: string; acceptLanguage: string; countryHint: string; defaultCountryCode: string | null }
> = {
  it: { countrycodes: "it", acceptLanguage: "it", countryHint: "Italia", defaultCountryCode: "IT" },
  es: { countrycodes: "es", acceptLanguage: "es", countryHint: "España", defaultCountryCode: "ES" },
  en: {
    countrycodes: "gb,us,ie,it,es,pt,fr,de",
    acceptLanguage: "en",
    countryHint: "",
    defaultCountryCode: null,
  },
  pt: { countrycodes: "pt", acceptLanguage: "pt", countryHint: "Portugal", defaultCountryCode: "PT" },
  fr: { countrycodes: "fr", acceptLanguage: "fr", countryHint: "France", defaultCountryCode: "FR" },
  de: { countrycodes: "de", acceptLanguage: "de", countryHint: "Deutschland", defaultCountryCode: "DE" },
};

const COUNTRY_HINT_BY_ISO2_CORE: Record<string, string> = {
  it: "Italia",
  es: "España",
  pt: "Portugal",
  fr: "France",
  de: "Deutschland",
  gb: "United Kingdom",
  us: "United States",
  ie: "Ireland",
  ch: "Switzerland",
  at: "Austria",
  be: "Belgium",
};

function sanitizeCountryCodesCore(raw: unknown): string {
  const txt = String(raw ?? "").trim().toLowerCase();
  if (!txt) return "";
  if (txt === "all" || txt === "*" || txt === "world" || txt === "any") return "__ALL__";
  const tokens = txt
    .split(/[\s,;|]+/)
    .map((t) => (t === "uk" ? "gb" : t))
    .filter((t) => /^[a-z]{2}$/.test(t));
  return Array.from(new Set(tokens)).join(",");
}

export function resolveAziendaLocaleAndCountryCore(
  lang?: unknown,
  country?: unknown
): { locale: string | null; country_code: string | null } {
  const rawLang = String(lang ?? "")
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  const locale = rawLang && /^[a-z]{2}$/.test(rawLang) ? rawLang : null;

  const rawCountry = String(country ?? "")
    .trim()
    .toUpperCase()
    .slice(0, 2);
  let country_code: string | null = rawCountry && /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : null;
  if (!country_code && locale) {
    country_code = LOCATION_LOCALE_CONFIG_CORE[locale]?.defaultCountryCode || null;
  }
  return { locale, country_code };
}

export function resolveLocationSearchParamsCore(input: {
  countrycodes?: unknown;
  country_code?: unknown;
  country?: unknown;
  lang?: unknown;
  locale?: unknown;
  limit?: unknown;
}): {
  locale: string;
  countrycodes: string;
  acceptLanguage: string;
  countryHint: string;
  limit: number;
} {
  const rawLang = String(input.lang ?? input.locale ?? "")
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  const locale = LOCATION_LOCALE_CONFIG_CORE[rawLang] ? rawLang : "it";
  const baseCfg = LOCATION_LOCALE_CONFIG_CORE[locale] || LOCATION_LOCALE_CONFIG_CORE.it;

  const explicit = sanitizeCountryCodesCore(
    input.countrycodes ?? input.country_code ?? input.country
  );
  let countrycodes = baseCfg.countrycodes;
  let countryHint = baseCfg.countryHint;
  if (explicit === "__ALL__") {
    countrycodes = "";
    countryHint = "";
  } else if (explicit) {
    countrycodes = explicit;
    countryHint = explicit.includes(",") ? "" : COUNTRY_HINT_BY_ISO2_CORE[explicit] || "";
  }

  const parsedLimit = Number(input.limit);
  const limit = Number.isFinite(parsedLimit)
    ? Math.max(1, Math.min(10, Math.round(parsedLimit)))
    : 5;

  return {
    locale,
    countrycodes,
    acceptLanguage: baseCfg.acceptLanguage,
    countryHint,
    limit,
  };
}

export interface LocationSearchResultItem {
  label: string;
  comune: string;
  provincia: string;
  cap: string;
  country_code: string;
  lat: number;
  lng: number;
}

export async function searchLocationsNominatimCore(
  input: {
    q?: unknown;
    countrycodes?: unknown;
    country_code?: unknown;
    country?: unknown;
    lang?: unknown;
    locale?: unknown;
    limit?: unknown;
  },
  timeoutMs = 4500
): Promise<{
  items: LocationSearchResultItem[];
  locale: string;
  countrycodes: string;
  acceptLanguage: string;
}> {
  const cleanQuery = String(input.q ?? "").trim();
  const cfg = resolveLocationSearchParamsCore(input);
  if (cleanQuery.length < 2) {
    return {
      items: [],
      locale: cfg.locale,
      countrycodes: cfg.countrycodes,
      acceptLanguage: cfg.acceptLanguage,
    };
  }

  const qs = new URLSearchParams({
    format: "jsonv2",
    q: cleanQuery,
    addressdetails: "1",
    limit: String(cfg.limit),
    "accept-language": cfg.acceptLanguage,
  });
  if (cfg.countrycodes) {
    qs.set("countrycodes", cfg.countrycodes);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${qs.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "CasaLavoroPRO/1.0 (+https://casalavoropro.com)",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        items: [],
        locale: cfg.locale,
        countrycodes: cfg.countrycodes,
        acceptLanguage: cfg.acceptLanguage,
      };
    }
    const raw = await res.json();
    const list = Array.isArray(raw) ? raw : [];
    const items: LocationSearchResultItem[] = [];
    for (const item of list) {
      const addr = item?.address || {};
      const comune = String(
        addr.city || addr.town || addr.village || addr.municipality || item?.name || ""
      ).trim();
      const rawProv = String(addr.county || addr.state_district || addr.state || "").trim();
      const provincia =
        rawProv.length <= 4
          ? rawProv.toUpperCase()
          : String(addr["ISO3166-2-lvl6"] || "").split("-")[1] || rawProv;
      const cap = String(addr.postcode || "").trim();
      const countryCode = String(addr.country_code || "").trim().toUpperCase();
      const lat = Number(item?.lat);
      const lng = Number(item?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const parts = [comune];
      if (provincia && provincia !== comune) parts.push(`(${provincia})`);
      if (cap) parts.push(`- ${cap}`);
      const label = parts.filter(Boolean).join(" ") || String(item?.display_name || cleanQuery);
      items.push({
        label,
        comune: comune || String(item?.display_name || cleanQuery).split(",")[0].trim(),
        provincia,
        cap,
        country_code: countryCode,
        lat,
        lng,
      });
    }
    return {
      items,
      locale: cfg.locale,
      countrycodes: cfg.countrycodes,
      acceptLanguage: cfg.acceptLanguage,
    };
  } catch {
    return {
      items: [],
      locale: cfg.locale,
      countrycodes: cfg.countrycodes,
      acceptLanguage: cfg.acceptLanguage,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function buildGeocodeQueryCandidates(input: {
  indirizzo?: unknown;
  indirizzo_2?: unknown;
  indirizzo_3?: unknown;
  zone?: unknown;
  citta?: unknown;
  comune?: unknown;
  lang?: unknown;
  locale?: unknown;
  countrycodes?: unknown;
  country_code?: unknown;
  country?: unknown;
}): string[] {
  const { countryHint } = resolveLocationSearchParamsCore(input);
  const rawZones = Array.isArray(input.zone)
    ? input.zone.map((z) => String(z || "").trim())
    : typeof input.zone === "string"
      ? input.zone.split(/[,|;]/).map((z) => z.trim())
      : [];
  const extraPlace = [input.citta, input.comune]
    .map((x) => String(x || "").trim())
    .filter(isMeaningfulGeoTerm);
  const zones = [...rawZones, ...extraPlace].filter(isMeaningfulGeoTerm);
  const firstZone = zones[0] || "";

  const candidates: string[] = [];
  const seen = new Set<string>();
  const push = (q: string) => {
    const clean = q.replace(/\s+/g, " ").replace(/,\s*,+/g, ",").trim();
    if (!clean || clean.length < 3) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(clean);
  };
  const withCountryHint = (q: string) => (countryHint ? `${q}, ${countryHint}` : q);

  const rawAddresses = [input.indirizzo, input.indirizzo_2, input.indirizzo_3]
    .map((a) => String(a || "").trim())
    .filter(isMeaningfulGeoTerm);

  for (const addr of rawAddresses) {
    if (firstZone && !addr.toLowerCase().includes(firstZone.toLowerCase())) {
      push(withCountryHint(`${addr}, ${firstZone}`));
    }
    push(withCountryHint(addr));
    const simplified = stripItalianAddressNoise(addr);
    if (simplified && simplified.toLowerCase() !== addr.toLowerCase()) {
      if (firstZone && !simplified.toLowerCase().includes(firstZone.toLowerCase())) {
        push(withCountryHint(`${simplified}, ${firstZone}`));
      }
      push(withCountryHint(simplified));
    }
  }

  for (const z of zones.slice(0, 3)) {
    push(withCountryHint(z));
    const simplifiedZone = stripItalianAddressNoise(z);
    if (simplifiedZone && simplifiedZone.toLowerCase() !== z.toLowerCase()) {
      push(withCountryHint(simplifiedZone));
    }
  }

  return candidates.slice(0, 6);
}

export async function geocodeAddressNominatimCore(
  input: {
    indirizzo?: unknown;
    indirizzo_2?: unknown;
    indirizzo_3?: unknown;
    zone?: unknown;
    citta?: unknown;
    comune?: unknown;
    lang?: unknown;
    locale?: unknown;
    countrycodes?: unknown;
    country_code?: unknown;
    country?: unknown;
  },
  cache?: Map<string, GeoJsonPoint | null>,
  timeoutMs = 3500
): Promise<GeoJsonPoint | null> {
  const candidates = buildGeocodeQueryCandidates(input);
  if (candidates.length === 0) return null;
  const searchCfg = resolveLocationSearchParamsCore(input);

  for (const query of candidates) {
    const cacheKey = `${searchCfg.countrycodes}|${searchCfg.acceptLanguage}|${query.toLowerCase()}`;
    if (cache && cache.has(cacheKey)) {
      const cached = cache.get(cacheKey) || null;
      if (cached) return cached;
      continue;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const qs = new URLSearchParams({
        format: "jsonv2",
        q: query,
        limit: "1",
        "accept-language": searchCfg.acceptLanguage,
      });
      if (searchCfg.countrycodes) {
        qs.set("countrycodes", searchCfg.countrycodes);
      }
      const url = `https://nominatim.openstreetmap.org/search?${qs.toString()}`;
      const res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "CasaLavoroPRO/1.0 (+https://casalavoropro.com)",
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        if (cache) cache.set(cacheKey, null);
        if (res.status === 429) return null;
        continue;
      }
      const data = await res.json();
      const first = Array.isArray(data) ? data[0] : null;
      const point = first ? buildValidGeoPoint(first.lat, first.lon) : null;
      if (cache) cache.set(cacheKey, point);
      if (point) return point;
    } catch {
      if (cache) cache.set(cacheKey, null);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

const CATEGORIE_SERVIZI_SEED_SQL = (() => {
  const rows = SERVICE_CATEGORY_CATALOG_CORE.map((cat, catIdx) => {
    const safeSlug = cat.slug.replace(/'/g, "''");
    const safeName = cat.name.replace(/'/g, "''");
    return `('${safeSlug}', '${safeName}', ${catIdx + 1}, TRUE)`;
  });
  return `INSERT INTO categorie_servizi (slug, nome, ordine, attiva)
VALUES ${rows.join(", ")}
ON CONFLICT DO NOTHING`;
})();

const SOTTOCATEGORIE_SERVIZI_SEED_SQL = (() => {
  const rows = SERVICE_CATEGORY_CATALOG_CORE.flatMap((cat) => {
    const safeCatSlug = cat.slug.replace(/'/g, "''");
    return cat.subcategories.map((sub, subIdx) => {
      const subSlug = `${cat.slug}-${sub
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")}`;
      const safeSubName = sub.replace(/'/g, "''");
      return `('${subSlug}', '${safeCatSlug}', '${safeSubName}', ${subIdx + 1}, TRUE)`;
    });
  });
  return `INSERT INTO sottocategorie_servizi (slug, categoria_slug, nome, ordine, attiva)
VALUES ${rows.join(", ")}
ON CONFLICT DO NOTHING`;
})();

const CATEGORIE_PRODOTTI_SEED_SQL = (() => {
  const esc = (v: string) => v.replace(/'/g, "''");
  const statements = PRODUCT_CATEGORY_FLAT_CORE.map((node) => {
    const parentExpr = node.parent_slug
      ? `(SELECT id FROM categorie_prodotti WHERE slug = '${esc(node.parent_slug)}' LIMIT 1)`
      : `NULL`;
    return `INSERT INTO categorie_prodotti (parent_id, slug, nome, sort_order, depth, path, attiva)
SELECT ${parentExpr}, '${esc(node.slug)}', '${esc(node.nome)}', ${node.sort_order}, ${node.depth}, '${esc(node.path)}', TRUE
WHERE ${node.parent_slug ? `${parentExpr} IS NOT NULL` : "TRUE"}
ON CONFLICT (slug) DO NOTHING`;
  });
  return statements.join(";\n");
})();

const LEGACY_CLEANUP_BLOCK_BODY = `DECLARE r RECORD;
BEGIN
  BEGIN ALTER TABLE mercatino ALTER COLUMN azienda_id DROP NOT NULL; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TABLE mercatino ALTER COLUMN owner_id DROP NOT NULL; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TABLE mercatino ALTER COLUMN prezzo DROP NOT NULL; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TABLE mercatino ALTER COLUMN prezzo SET DEFAULT NULL; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TABLE offerte_lavoro ALTER COLUMN owner_id DROP NOT NULL; EXCEPTION WHEN others THEN NULL; END;
  FOR r IN
    SELECT tc.table_name, tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_name = ccu.constraint_name
     AND tc.constraint_schema = ccu.constraint_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name IN ('profili', 'aziende', 'mercatino')
      AND ccu.table_schema = 'auth'
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', r.table_name, r.constraint_name);
  END LOOP;
  FOR r IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('profili', 'aziende', 'mercatino')
      AND is_nullable = 'NO'
      AND column_default IS NULL
      AND column_name NOT IN ('id', 'email', 'password_hash', 'name', 'nome', 'titolo')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', r.table_name, r.column_name);
  END LOOP;
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'mercatino' AND column_name = 'creato_il'
    ) THEN
      ALTER TABLE public.mercatino ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      EXECUTE 'UPDATE public.mercatino SET created_at = creato_il WHERE created_at IS NULL AND creato_il IS NOT NULL';
    END IF;
  EXCEPTION WHEN others THEN NULL;
  END;
EXCEPTION WHEN others THEN NULL;
END;`;

const NEON_CORE_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS profili (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL DEFAULT '',
    nome TEXT DEFAULT '',
    cognome TEXT DEFAULT '',
    full_name TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'privato',
    telefono TEXT DEFAULT '',
    citta TEXT DEFAULT '',
    provincia TEXT DEFAULT '',
    cap TEXT DEFAULT '',
    indirizzo TEXT DEFAULT '',
    avatar_url TEXT,
    verificato BOOLEAN NOT NULL DEFAULT FALSE,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    attivo BOOLEAN NOT NULL DEFAULT TRUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    suspended BOOLEAN NOT NULL DEFAULT FALSE,
    note_admin TEXT DEFAULT '',
    deve_cambiare_password BOOLEAN NOT NULL DEFAULT FALSE,
    ip_address TEXT DEFAULT '',
    user_agent TEXT DEFAULT '',
    accepted_terms_at TIMESTAMPTZ,
    terms_version TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE profili
    ADD COLUMN IF NOT EXISTS email TEXT,
    ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS nome TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS cognome TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS full_name TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'privato',
    ADD COLUMN IF NOT EXISTS telefono TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS citta TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS provincia TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS cap TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS indirizzo TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS verificato BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS attivo BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS suspended BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS note_admin TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS deve_cambiare_password BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS ip_address TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS user_agent TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS accepted_terms_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS terms_version TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE TABLE IF NOT EXISTS aziende (
    id TEXT PRIMARY KEY,
    owner_id TEXT,
    nome TEXT NOT NULL,
    categorie TEXT[] NOT NULL DEFAULT '{}',
    sottocategorie TEXT[] NOT NULL DEFAULT '{}',
    zone TEXT[] NOT NULL DEFAULT '{}',
    piva TEXT DEFAULT '',
    descrizione TEXT DEFAULT '',
    telefono TEXT DEFAULT '',
    tipo_telefono TEXT DEFAULT '',
    email TEXT DEFAULT '',
    pec TEXT DEFAULT '',
    indirizzo TEXT DEFAULT '',
    indirizzo_2 TEXT DEFAULT '',
    indirizzo_3 TEXT DEFAULT '',
    sito TEXT DEFAULT '',
    whatsapp TEXT DEFAULT '',
    logo_url TEXT,
    foto JSONB NOT NULL DEFAULT '[]'::jsonb,
    docs JSONB NOT NULL DEFAULT '[]'::jsonb,
    docs_uploaded_at TIMESTAMPTZ,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    verificato BOOLEAN NOT NULL DEFAULT FALSE,
    verificata BOOLEAN NOT NULL DEFAULT FALSE,
    is_claimed BOOLEAN NOT NULL DEFAULT FALSE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_premium BOOLEAN NOT NULL DEFAULT FALSE,
    verification_status TEXT NOT NULL DEFAULT 'pending',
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
    attivo BOOLEAN NOT NULL DEFAULT TRUE,
    suspended BOOLEAN NOT NULL DEFAULT FALSE,
    created_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
    ip_address TEXT DEFAULT '',
    user_agent TEXT DEFAULT '',
    accepted_terms_at TIMESTAMPTZ,
    terms_version TEXT DEFAULT '',
    locale TEXT DEFAULT NULL,
    country_code VARCHAR(8) DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE aziende
    ADD COLUMN IF NOT EXISTS nome TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS owner_id TEXT,
    ADD COLUMN IF NOT EXISTS categorie TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS sottocategorie TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS zone TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS piva TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS descrizione TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS telefono TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS tipo_telefono TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS email TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS pec TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS indirizzo TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS indirizzo_2 TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS indirizzo_3 TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS sito TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS whatsapp TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS logo_url TEXT,
    ADD COLUMN IF NOT EXISTS foto JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS docs JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS docs_uploaded_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS verificato BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS verificata BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_claimed BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_premium BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'free',
    ADD COLUMN IF NOT EXISTS piano TEXT NOT NULL DEFAULT 'free',
    ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'none',
    ADD COLUMN IF NOT EXISTS founder50 BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS trial_used BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS emergenze BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS emergenze_weekend BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS emergenze_notturno BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS emergenze_telefono TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS location JSONB,
    ADD COLUMN IF NOT EXISTS rating NUMERIC(3,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS recensioni_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS attivo BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS suspended BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS created_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS ip_address TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS user_agent TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS accepted_terms_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS terms_version TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS locale TEXT DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS country_code VARCHAR(8) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_aziende_created_at ON aziende (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_aziende_owner_id ON aziende (owner_id)`,
  `CREATE TABLE IF NOT EXISTS registration_audit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    azienda_id TEXT,
    role TEXT NOT NULL,
    email TEXT NOT NULL,
    piva TEXT DEFAULT '',
    ip_address TEXT DEFAULT '',
    user_agent TEXT DEFAULT '',
    accepted_terms BOOLEAN NOT NULL DEFAULT FALSE,
    accepted_terms_at TIMESTAMPTZ,
    terms_version TEXT NOT NULL DEFAULT 'v1.0-2026',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_registration_audit_logs_user_id ON registration_audit_logs (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_registration_audit_logs_created_at ON registration_audit_logs (created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS mercatino (
    id TEXT PRIMARY KEY,
    tipo TEXT NOT NULL DEFAULT 'noleggio',
    titolo TEXT NOT NULL,
    descrizione TEXT DEFAULT '',
    categoria TEXT NOT NULL DEFAULT 'Edilizia',
    sottocategoria TEXT,
    comune TEXT DEFAULT '',
    zona TEXT DEFAULT '',
    prezzo NUMERIC(12,2) DEFAULT NULL,
    unita TEXT NOT NULL DEFAULT 'giorno',
    unita_misura TEXT NOT NULL DEFAULT 'giorno',
    modalita_prezzo TEXT DEFAULT 'giorno',
    chiedi_info BOOLEAN NOT NULL DEFAULT FALSE,
    iva_inclusa BOOLEAN NOT NULL DEFAULT FALSE,
    stato TEXT,
    condizione TEXT,
    cauzione NUMERIC(12,2),
    disponibile BOOLEAN NOT NULL DEFAULT TRUE,
    attivo BOOLEAN NOT NULL DEFAULT TRUE,
    venduto BOOLEAN NOT NULL DEFAULT FALSE,
    azienda_id TEXT,
    azienda_nome TEXT DEFAULT '',
    azienda_verified BOOLEAN NOT NULL DEFAULT FALSE,
    azienda_telefono TEXT DEFAULT '',
    contatto_telefono TEXT DEFAULT '',
    telefono_whatsapp TEXT DEFAULT '',
    email_contatto TEXT DEFAULT '',
    venditore_privato BOOLEAN NOT NULL DEFAULT FALSE,
    owner_id TEXT,
    immagine_url TEXT,
    foto JSONB NOT NULL DEFAULT '[]'::jsonb,
    rating NUMERIC(3,2) NOT NULL DEFAULT 0,
    recensioni INTEGER NOT NULL DEFAULT 0,
    created_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
    categoria_id INTEGER,
    categoria_slug TEXT,
    categoria_path TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE mercatino
    ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'noleggio',
    ADD COLUMN IF NOT EXISTS titolo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS descrizione TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS categoria TEXT NOT NULL DEFAULT 'Edilizia',
    ADD COLUMN IF NOT EXISTS sottocategoria TEXT,
    ADD COLUMN IF NOT EXISTS comune TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS zona TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS prezzo NUMERIC(12,2) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS unita TEXT NOT NULL DEFAULT 'giorno',
    ADD COLUMN IF NOT EXISTS unita_misura TEXT NOT NULL DEFAULT 'giorno',
    ADD COLUMN IF NOT EXISTS modalita_prezzo TEXT DEFAULT 'giorno',
    ADD COLUMN IF NOT EXISTS chiedi_info BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS iva_inclusa BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS stato TEXT,
    ADD COLUMN IF NOT EXISTS condizione TEXT,
    ADD COLUMN IF NOT EXISTS cauzione NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS disponibile BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS attivo BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS venduto BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS azienda_id TEXT,
    ADD COLUMN IF NOT EXISTS azienda_nome TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS azienda_telefono TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS contatto_telefono TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS telefono_whatsapp TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS email_contatto TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS venditore_privato BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS owner_id TEXT,
    ADD COLUMN IF NOT EXISTS immagine_url TEXT,
    ADD COLUMN IF NOT EXISTS foto JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS rating NUMERIC(3,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS recensioni INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS created_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS categoria_id INTEGER,
    ADD COLUMN IF NOT EXISTS categoria_slug TEXT,
    ADD COLUMN IF NOT EXISTS categoria_path TEXT,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_mercatino_tipo_created ON mercatino (tipo, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_mercatino_disponibile ON mercatino (disponibile, attivo, venduto)`,
  `CREATE INDEX IF NOT EXISTS idx_mercatino_owner_id ON mercatino (owner_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_mercatino_azienda_id ON mercatino (azienda_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS statistiche_sito (
    id TEXT PRIMARY KEY,
    count BIGINT NOT NULL DEFAULT 0,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS recensioni (
    id TEXT PRIMARY KEY,
    richiesta_id TEXT,
    azienda_id TEXT NOT NULL,
    client_id TEXT,
    client_name TEXT NOT NULL,
    voto INTEGER NOT NULL CHECK (voto >= 1 AND voto <= 5),
    commento TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE recensioni
    ADD COLUMN IF NOT EXISTS richiesta_id TEXT,
    ADD COLUMN IF NOT EXISTS azienda_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS client_id TEXT,
    ADD COLUMN IF NOT EXISTS client_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS voto INTEGER,
    ADD COLUMN IF NOT EXISTS commento TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_recensioni_azienda ON recensioni (azienda_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS offerte_lavoro (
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
  )`,
  `ALTER TABLE offerte_lavoro
    ADD COLUMN IF NOT EXISTS titolo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS descrizione TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS zona TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS tipo_contratto TEXT NOT NULL DEFAULT 'Full-time',
    ADD COLUMN IF NOT EXISTS retribuzione TEXT,
    ADD COLUMN IF NOT EXISTS contatto_email TEXT,
    ADD COLUMN IF NOT EXISTS contatto_telefono TEXT,
    ADD COLUMN IF NOT EXISTS in_evidenza BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS attivo BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS azienda_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_nome TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS owner_id TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`,
  `CREATE INDEX IF NOT EXISTS idx_offerte_azienda ON offerte_lavoro (azienda_id, attivo, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS preferiti (
    user_id TEXT NOT NULL,
    azienda_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, azienda_id)
  )`,
  `ALTER TABLE preferiti
    ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE TABLE IF NOT EXISTS preferiti_annunci (
    user_id TEXT NOT NULL,
    annuncio_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, annuncio_id)
  )`,
  `ALTER TABLE preferiti_annunci
    ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS annuncio_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS company_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    azienda_id TEXT,
    azienda_nome TEXT,
    author_name TEXT NOT NULL,
    author_meta TEXT,
    avatar_url TEXT,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT NOT NULL,
    positiva TEXT,
    location TEXT,
    service_category TEXT,
    period_label TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE company_reviews
    ADD COLUMN IF NOT EXISTS azienda_id TEXT,
    ADD COLUMN IF NOT EXISTS azienda_nome TEXT,
    ADD COLUMN IF NOT EXISTS author_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS author_meta TEXT,
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS rating INTEGER,
    ADD COLUMN IF NOT EXISTS comment TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS positiva TEXT,
    ADD COLUMN IF NOT EXISTS location TEXT,
    ADD COLUMN IF NOT EXISTS service_category TEXT,
    ADD COLUMN IF NOT EXISTS period_label TEXT,
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_company_reviews_active_created ON company_reviews (is_active, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_company_reviews_azienda_id ON company_reviews (azienda_id, is_active, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS platform_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    user_role TEXT NOT NULL DEFAULT 'privato',
    azienda_id TEXT,
    author_name TEXT NOT NULL DEFAULT '',
    author_label TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE platform_reviews
    ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS user_role TEXT NOT NULL DEFAULT 'privato',
    ADD COLUMN IF NOT EXISTS azienda_id TEXT,
    ADD COLUMN IF NOT EXISTS author_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS author_label TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS rating INTEGER,
    ADD COLUMN IF NOT EXISTS comment TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_platform_reviews_active_created ON platform_reviews (is_active, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_platform_reviews_user_id ON platform_reviews (user_id, created_at DESC)`,
];

const NEON_FEATURE_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS artigiani (
    id SERIAL PRIMARY KEY,
    nome_ditta TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    pec TEXT DEFAULT '',
    password_hash TEXT,
    categoria TEXT,
    citta TEXT,
    recensioni JSONB NOT NULL DEFAULT '[]'::jsonb,
    deve_cambiare_password BOOLEAN NOT NULL DEFAULT TRUE,
    reset_token TEXT,
    reset_token_scadenza TIMESTAMP WITH TIME ZONE,
    creato_il TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE artigiani
    ADD COLUMN IF NOT EXISTS nome_ditta TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS email TEXT,
    ADD COLUMN IF NOT EXISTS pec TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS password_hash TEXT,
    ADD COLUMN IF NOT EXISTS categoria TEXT,
    ADD COLUMN IF NOT EXISTS citta TEXT,
    ADD COLUMN IF NOT EXISTS recensioni JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS deve_cambiare_password BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS reset_token TEXT,
    ADD COLUMN IF NOT EXISTS reset_token_scadenza TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS creato_il TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_artigiani_reset_token ON artigiani (reset_token) WHERE reset_token IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS categorie_prodotti (
    id SERIAL PRIMARY KEY,
    parent_id INTEGER REFERENCES categorie_prodotti(id) ON DELETE CASCADE,
    slug TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    depth INTEGER NOT NULL DEFAULT 1,
    path TEXT NOT NULL DEFAULT '',
    attiva BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_categorie_prodotti_parent_sort ON categorie_prodotti (parent_id, sort_order, id)`,
  `CREATE TABLE IF NOT EXISTS prodotti_marketplace (
    id SERIAL PRIMARY KEY,
    artigiano_id INTEGER REFERENCES artigiani(id) ON DELETE CASCADE,
    azienda_id TEXT,
    titolo TEXT NOT NULL,
    categoria TEXT DEFAULT 'Vendita & Usato',
    sottocategoria TEXT,
    categoria_id INTEGER REFERENCES categorie_prodotti(id) ON DELETE SET NULL,
    categoria_slug TEXT,
    categoria_path TEXT,
    condizione TEXT NOT NULL DEFAULT 'nuovo',
    stato_prodotto TEXT NOT NULL DEFAULT 'nuovo',
    descrizione TEXT,
    prezzo NUMERIC(10,2),
    iva_inclusa BOOLEAN NOT NULL DEFAULT FALSE,
    disponibilita BOOLEAN DEFAULT TRUE,
    immagine_url TEXT,
    creato_il TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  )`,
  `ALTER TABLE prodotti_marketplace
    ADD COLUMN IF NOT EXISTS artigiano_id INTEGER,
    ADD COLUMN IF NOT EXISTS azienda_id TEXT,
    ADD COLUMN IF NOT EXISTS titolo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS categoria TEXT DEFAULT 'Vendita & Usato',
    ADD COLUMN IF NOT EXISTS sottocategoria TEXT,
    ADD COLUMN IF NOT EXISTS categoria_id INTEGER,
    ADD COLUMN IF NOT EXISTS categoria_slug TEXT,
    ADD COLUMN IF NOT EXISTS categoria_path TEXT,
    ADD COLUMN IF NOT EXISTS condizione TEXT DEFAULT 'nuovo',
    ADD COLUMN IF NOT EXISTS stato_prodotto TEXT DEFAULT 'nuovo',
    ADD COLUMN IF NOT EXISTS descrizione TEXT,
    ADD COLUMN IF NOT EXISTS prezzo NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS iva_inclusa BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS disponibilita BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS immagine_url TEXT,
    ADD COLUMN IF NOT EXISTS creato_il TIMESTAMP WITH TIME ZONE DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_prodotti_marketplace_artigiano ON prodotti_marketplace (artigiano_id, creato_il DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_prodotti_marketplace_azienda ON prodotti_marketplace (azienda_id, creato_il DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_prodotti_marketplace_cat_sub ON prodotti_marketplace (categoria, sottocategoria, condizione)`,
  `CREATE INDEX IF NOT EXISTS idx_prodotti_marketplace_cat_slug ON prodotti_marketplace (categoria_slug, condizione)`,
  `CREATE TABLE IF NOT EXISTS richieste (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL DEFAULT '',
    titolo TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT 'Altri Servizi',
    sottocategoria TEXT DEFAULT '',
    zona TEXT NOT NULL DEFAULT '',
    budget TEXT DEFAULT '',
    descrizione TEXT NOT NULL DEFAULT '',
    urgente BOOLEAN NOT NULL DEFAULT FALSE,
    stato TEXT NOT NULL DEFAULT 'aperta',
    risposte_count INTEGER NOT NULL DEFAULT 0,
    risposta_accettata TEXT,
    foto JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE richieste
    ADD COLUMN IF NOT EXISTS client_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS client_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS titolo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS categoria TEXT NOT NULL DEFAULT 'Altri Servizi',
    ADD COLUMN IF NOT EXISTS sottocategoria TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS zona TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS budget TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS descrizione TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS urgente BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS stato TEXT NOT NULL DEFAULT 'aperta',
    ADD COLUMN IF NOT EXISTS risposte_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS risposta_accettata TEXT,
    ADD COLUMN IF NOT EXISTS foto JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_richieste_client ON richieste (client_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_richieste_cat_stato ON richieste (categoria, stato, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS risposte (
    id TEXT PRIMARY KEY,
    richiesta_id TEXT NOT NULL,
    azienda_id TEXT NOT NULL,
    azienda_nome TEXT NOT NULL DEFAULT '',
    azienda_verified BOOLEAN NOT NULL DEFAULT FALSE,
    prezzo NUMERIC(12,2) NOT NULL DEFAULT 0,
    durata_giorni INTEGER NOT NULL DEFAULT 1,
    messaggio TEXT NOT NULL DEFAULT '',
    stato TEXT NOT NULL DEFAULT 'inviata',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE risposte
    ADD COLUMN IF NOT EXISTS richiesta_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_nome TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS prezzo NUMERIC(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS durata_giorni INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS messaggio TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS stato TEXT NOT NULL DEFAULT 'inviata',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_risposte_richiesta ON risposte (richiesta_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_risposte_azienda ON risposte (azienda_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS messaggi (
    id TEXT PRIMARY KEY,
    risposta_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_role TEXT NOT NULL DEFAULT 'privato',
    sender_name TEXT NOT NULL DEFAULT '',
    testo TEXT NOT NULL DEFAULT '',
    letto BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE messaggi
    ADD COLUMN IF NOT EXISTS risposta_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS sender_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS sender_role TEXT NOT NULL DEFAULT 'privato',
    ADD COLUMN IF NOT EXISTS sender_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS testo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS letto BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_messaggi_risposta ON messaggi (risposta_id, created_at ASC)`,
  `CREATE TABLE IF NOT EXISTS notifiche (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    titolo TEXT NOT NULL DEFAULT '',
    testo TEXT NOT NULL DEFAULT '',
    link TEXT DEFAULT '',
    letto BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE notifiche
    ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS titolo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS testo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS link TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS letto BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_notifiche_user ON notifiche (user_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS file_blobs (
    path TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT '',
    content_type TEXT NOT NULL DEFAULT 'image/jpeg',
    filename TEXT NOT NULL DEFAULT 'foto.jpg',
    data_base64 TEXT NOT NULL DEFAULT '',
    size_bytes INTEGER NOT NULL DEFAULT 0,
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE file_blobs
    ADD COLUMN IF NOT EXISTS owner_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS content_type TEXT NOT NULL DEFAULT 'image/jpeg',
    ADD COLUMN IF NOT EXISTS filename TEXT NOT NULL DEFAULT 'foto.jpg',
    ADD COLUMN IF NOT EXISTS data_base64 TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS size_bytes INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_file_blobs_owner ON file_blobs (owner_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS interventi (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    titolo TEXT NOT NULL,
    cliente TEXT,
    indirizzo TEXT,
    data TEXT,
    importo NUMERIC(12,2),
    note TEXT,
    stato TEXT NOT NULL DEFAULT 'pianificato',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE interventi
    ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS titolo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS cliente TEXT,
    ADD COLUMN IF NOT EXISTS indirizzo TEXT,
    ADD COLUMN IF NOT EXISTS data TEXT,
    ADD COLUMN IF NOT EXISTS importo NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS note TEXT,
    ADD COLUMN IF NOT EXISTS stato TEXT NOT NULL DEFAULT 'pianificato',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_interventi_user ON interventi (user_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS prenotazioni (
    id TEXT PRIMARY KEY,
    annuncio_id TEXT NOT NULL,
    annuncio_titolo TEXT NOT NULL DEFAULT '',
    azienda_id TEXT NOT NULL DEFAULT '',
    azienda_nome TEXT NOT NULL DEFAULT '',
    owner_id TEXT NOT NULL DEFAULT '',
    client_id TEXT NOT NULL DEFAULT '',
    client_name TEXT NOT NULL DEFAULT '',
    dal TEXT NOT NULL,
    al TEXT NOT NULL,
    giorni INTEGER NOT NULL DEFAULT 1,
    prezzo NUMERIC(12,2) NOT NULL DEFAULT 0,
    unita TEXT NOT NULL DEFAULT 'giorno',
    totale NUMERIC(12,2) NOT NULL DEFAULT 0,
    nota TEXT DEFAULT '',
    stato TEXT NOT NULL DEFAULT 'richiesta',
    annullata_da TEXT,
    motivo_annullamento TEXT,
    caparra_importo NUMERIC(12,2),
    caparra_stato TEXT,
    caparra_paid_at TIMESTAMPTZ,
    caparra_refunded_at TIMESTAMPTZ,
    recensione JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ
  )`,
  `ALTER TABLE prenotazioni
    ADD COLUMN IF NOT EXISTS annuncio_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS annuncio_titolo TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_nome TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS owner_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS client_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS client_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS dal TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS al TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS giorni INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS prezzo NUMERIC(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS unita TEXT NOT NULL DEFAULT 'giorno',
    ADD COLUMN IF NOT EXISTS totale NUMERIC(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS nota TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS stato TEXT NOT NULL DEFAULT 'richiesta',
    ADD COLUMN IF NOT EXISTS annullata_da TEXT,
    ADD COLUMN IF NOT EXISTS motivo_annullamento TEXT,
    ADD COLUMN IF NOT EXISTS caparra_importo NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS caparra_stato TEXT,
    ADD COLUMN IF NOT EXISTS caparra_paid_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS caparra_refunded_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS recensione JSONB,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`,
  `CREATE INDEX IF NOT EXISTS idx_prenotazioni_owner_dal ON prenotazioni (owner_id, dal)`,
  `CREATE INDEX IF NOT EXISTS idx_prenotazioni_client_dal ON prenotazioni (client_id, dal)`,
  `CREATE INDEX IF NOT EXISTS idx_prenotazioni_annuncio ON prenotazioni (annuncio_id, stato)`,
  `CREATE TABLE IF NOT EXISTS categorie_servizi (
    slug TEXT PRIMARY KEY,
    nome TEXT UNIQUE NOT NULL,
    ordine INTEGER NOT NULL DEFAULT 0,
    attiva BOOLEAN NOT NULL DEFAULT TRUE,
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE categorie_servizi
    ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE TABLE IF NOT EXISTS sottocategorie_servizi (
    slug TEXT PRIMARY KEY,
    categoria_slug TEXT NOT NULL REFERENCES categorie_servizi(slug) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    ordine INTEGER NOT NULL DEFAULT 0,
    attiva BOOLEAN NOT NULL DEFAULT TRUE,
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (categoria_slug, nome)
  )`,
  `ALTER TABLE sottocategorie_servizi
    ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE categorie_prodotti
    ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_categorie_servizi_attiva_ordine ON categorie_servizi (attiva, ordine, nome)`,
  `CREATE INDEX IF NOT EXISTS idx_sottocategorie_servizi_cat_ordine ON sottocategorie_servizi (categoria_slug, attiva, ordine, nome)`,
  `CREATE INDEX IF NOT EXISTS idx_categorie_prodotti_attiva_sort ON categorie_prodotti (attiva, depth, sort_order, id)`,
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_review_invites_company_status ON review_invites (company_id, status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_review_invites_token_hash ON review_invites (token_hash)`,
  `CREATE TABLE IF NOT EXISTS review_invite_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invite_id UUID NOT NULL REFERENCES review_invites(id) ON DELETE CASCADE,
    company_id UUID,
    review_id TEXT,
    ip_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_review_invite_submissions_invite ON review_invite_submissions (invite_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_review_invite_submissions_ip ON review_invite_submissions (ip_hash, created_at DESC)`,
  `ALTER TABLE company_reviews
    ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'direct',
    ADD COLUMN IF NOT EXISTS invite_id UUID,
    ADD COLUMN IF NOT EXISTS consent_verified BOOLEAN NOT NULL DEFAULT FALSE`,
  `CREATE INDEX IF NOT EXISTS idx_company_reviews_invite_id ON company_reviews (invite_id) WHERE invite_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS negozi (
    id TEXT PRIMARY KEY,
    owner_id TEXT UNIQUE NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    nome TEXT NOT NULL,
    bio TEXT DEFAULT '',
    logo_url TEXT,
    citta TEXT DEFAULT '',
    provincia TEXT DEFAULT '',
    tipo_venditore TEXT NOT NULL DEFAULT 'privato' CHECK (tipo_venditore IN ('privato', 'artigiano')),
    telefono TEXT DEFAULT '',
    email_contatto TEXT DEFAULT '',
    attivo BOOLEAN NOT NULL DEFAULT TRUE,
    ritiro_mano BOOLEAN NOT NULL DEFAULT TRUE,
    spedizione BOOLEAN NOT NULL DEFAULT FALSE,
    ragione_sociale TEXT DEFAULT '',
    azienda_id TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE negozi
    ADD COLUMN IF NOT EXISTS owner_id TEXT,
    ADD COLUMN IF NOT EXISTS slug TEXT,
    ADD COLUMN IF NOT EXISTS nome TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS logo_url TEXT,
    ADD COLUMN IF NOT EXISTS citta TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS provincia TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS tipo_venditore TEXT NOT NULL DEFAULT 'privato',
    ADD COLUMN IF NOT EXISTS telefono TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS email_contatto TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS attivo BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS ritiro_mano BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS spedizione BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS ragione_sociale TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS azienda_id TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `CREATE INDEX IF NOT EXISTS idx_negozi_slug ON negozi (LOWER(slug))`,
  `CREATE INDEX IF NOT EXISTS idx_negozi_tipo_attivo ON negozi (tipo_venditore, attivo)`,
  `ALTER TABLE mercatino
    ADD COLUMN IF NOT EXISTS quantita INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS consegna TEXT NOT NULL DEFAULT 'ritiro'`,
  `CREATE TABLE IF NOT EXISTS annunci_traduzioni (
    annuncio_id TEXT NOT NULL,
    lang TEXT NOT NULL,
    source_hash TEXT NOT NULL,
    titolo TEXT NOT NULL,
    descrizione TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (annuncio_id, lang)
  )`,
  `INSERT INTO statistiche_sito (id, count) VALUES ('homepage_visits', 0) ON CONFLICT (id) DO NOTHING`,
];

// Statement singoli e idempotenti: garantiscono che created_at/updated_at esistano anche se un ALTER TABLE multi-colonna precedente fallisce su un'altra colonna legacy.
export const NEON_CREATED_AT_MIGRATION_STATEMENTS: readonly string[] = [
  `ALTER TABLE public.profili ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.aziende ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.mercatino ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.mercatino ADD COLUMN IF NOT EXISTS quantita INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE public.mercatino ADD COLUMN IF NOT EXISTS consegna TEXT NOT NULL DEFAULT 'ritiro'`,
  `ALTER TABLE public.negozi ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.negozi ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.recensioni ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.offerte_lavoro ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.preferiti ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.preferiti_annunci ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.password_reset_tokens ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.company_reviews ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.platform_reviews ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.registration_audit_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.categorie_prodotti ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.richieste ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.risposte ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.messaggi ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.notifiche ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.file_blobs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.interventi ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.prenotazioni ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.review_invites ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.review_invites ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.review_invite_submissions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  `ALTER TABLE public.statistiche_sito ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
];

export const NEON_SCHEMA_STATEMENTS: readonly string[] = [
  ...NEON_CORE_DDL_STATEMENTS,
  ...NEON_FEATURE_DDL_STATEMENTS,
  ...NEON_CREATED_AT_MIGRATION_STATEMENTS,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM public.categorie_servizi LIMIT 1) THEN ${CATEGORIE_SERVIZI_SEED_SQL}; END IF; EXCEPTION WHEN others THEN NULL; END $$`,
  `DO $$ BEGIN ${SOTTOCATEGORIE_SERVIZI_SEED_SQL}; EXCEPTION WHEN others THEN NULL; END $$`,
  `DO $$ BEGIN ${CATEGORIE_PRODOTTI_SEED_SQL}; EXCEPTION WHEN others THEN NULL; END $$`,
  `DO $$ ${LEGACY_CLEANUP_BLOCK_BODY} $$`,
];

function wrapStatementsInSafeEdgeBlock(tag: string, statements: readonly string[], extraInnerBlocks: string[] = []): string {
  const inner = statements.map(
    (s) =>
      `  BEGIN\n    ${s};\n  EXCEPTION WHEN duplicate_column OR duplicate_table OR duplicate_object OR invalid_table_definition OR unique_violation OR undefined_table OR insufficient_privilege OR lock_not_available OR query_canceled THEN NULL;\n  END;`
  );
  return `DO $${tag}$
BEGIN
${inner.join("\n")}
${extraInnerBlocks.join("\n")}
END $${tag}$;`;
}

// 2 blocchi PL/pgSQL idempotenti per Cloudflare Edge: garantiscono al massimo 2 subrequests di migrazione.
export const NEON_EDGE_DDL_BLOCKS: readonly string[] = [
  wrapStatementsInSafeEdgeBlock("clpro_edge_core", NEON_CORE_DDL_STATEMENTS),
  wrapStatementsInSafeEdgeBlock("clpro_edge_feat", [...NEON_FEATURE_DDL_STATEMENTS, ...NEON_CREATED_AT_MIGRATION_STATEMENTS], [
    `  BEGIN\n    IF NOT EXISTS (SELECT 1 FROM public.categorie_servizi LIMIT 1) THEN\n      ${CATEGORIE_SERVIZI_SEED_SQL};\n    END IF;\n  EXCEPTION WHEN others THEN NULL;\n  END;`,
    `  BEGIN\n    ${SOTTOCATEGORIE_SERVIZI_SEED_SQL};\n  EXCEPTION WHEN others THEN NULL;\n  END;`,
    `  BEGIN\n    ${CATEGORIE_PRODOTTI_SEED_SQL};\n  EXCEPTION WHEN others THEN NULL;\n  END;`,
    `  ${LEGACY_CLEANUP_BLOCK_BODY}`,
  ]),
];

export function sanitizePgError(error: any, _fallback?: string): string {
  if (!error) return "Errore sconosciuto durante la connessione al database.";

  const code = String(error.code || error.pgCode || error.sourceError?.code || "").toUpperCase();
  const rawMsg = String(error.message || error.detail || error.sourceError?.message || "").trim();
  const msg = rawMsg.replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "postgresql://[redacted]");
  const low = msg.toLowerCase();

  if (isNeonQuotaErrorCore(error)) {
    return "Quota temporanea database Neon raggiunta. Riprova tra poco.";
  }

  if (code === "3D000") {
    return "Database indicato nella connection string non trovato su Neon (3D000).";
  }

  if (code === "28P01" || code === "28000" || (low.includes("role") && low.includes("does not exist"))) {
    return `Ruolo o utente Neon non trovato: ${msg}`;
  }

  if (code === "42703" || (low.includes("column") && low.includes("does not exist"))) {
    return `Schema incompatibile: colonna mancante su tabella esistente (${msg}).`;
  }

  if (low.includes("endpoint") && low.includes("does not exist")) {
    return `Endpoint Neon non trovato o branch sospeso/eliminato (${msg}).`;
  }

  if (low.includes("does not exist") && !code) {
    return `Oggetto non trovato su Neon: ${msg}`;
  }

  return msg || _fallback || "Errore di connessione o query su Neon.";
}

export function mapProfiloRow(r: any) {
  if (!r) return null;
  const rawRole = String(r.role || "privato").trim().toLowerCase();
  const role: "privato" | "azienda" | "admin" =
    rawRole === "company" || rawRole === "azienda"
      ? "azienda"
      : rawRole === "admin"
        ? "admin"
        : "privato";
  const rawName = String(r.name || "").trim();
  const rawFull = String(r.full_name || "").trim();
  const rawNome = String(r.nome || "").trim();
  const rawCognome = String(r.cognome || "").trim();
  const baseFull = rawFull || `${rawNome} ${rawCognome}`.trim() || rawName;
  const parts = baseFull ? baseFull.split(/\s+/).filter(Boolean) : [];
  const nome = rawNome || parts[0] || "";
  const cognome = rawCognome || (parts.length > 1 ? parts.slice(1).join(" ") : "");
  const fullName = baseFull || `${nome} ${cognome}`.trim();
  const name = rawName || fullName;
  const isVerified = Boolean(r.verified ?? r.verificato ?? false);
  const isSuspended = Boolean(r.suspended) || r.attivo === false || r.active === false;
  return {
    id: String(r.id),
    email: String(r.email),
    name,
    nome,
    cognome,
    full_name: fullName,
    role,
    telefono: String(r.telefono || "").trim(),
    citta: String(r.citta || "").trim(),
    provincia: String(r.provincia || "").trim(),
    cap: String(r.cap || "").trim(),
    indirizzo: String(r.indirizzo || "").trim(),
    note_admin: String(r.note_admin || "").trim(),
    avatar_url: r.avatar_url || null,
    verificato: isVerified,
    verified: isVerified,
    attivo: !isSuspended,
    active: !isSuspended,
    suspended: isSuspended,
    deve_cambiare_password: Boolean(r.deve_cambiare_password),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
}

export const REGISTERED_AZIENDA_SQL =
  "(COALESCE(created_by_admin, FALSE) = FALSE AND ((owner_id IS NOT NULL AND NULLIF(BTRIM(owner_id::text), '') IS NOT NULL) OR COALESCE(is_claimed, FALSE) = TRUE))";

export const PUBLIC_AZIENDA_SQL =
  `(${REGISTERED_AZIENDA_SQL} AND COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE)`;

export function isImportedOrUnclaimedRow(r: any): boolean {
  if (!r) return true;
  if (Boolean(r.created_by_admin)) return true;
  const hasOwner = Boolean(r.owner_id && String(r.owner_id).trim() !== "");
  const isClaimed = Boolean(r.is_claimed);
  return !hasOwner && !isClaimed;
}

export function mapAziendaRow(r: any, dropOwner = false) {
  if (!r) return null;
  const hasOwner = Boolean(r.owner_id);
  const isClaimed =
    r.is_claimed !== undefined && r.is_claimed !== null ? Boolean(r.is_claimed) : hasOwner;
  const rawVerified = r.is_verified ?? r.verificato ?? r.verificata ?? r.verified;
  const isVerified = rawVerified !== undefined && rawVerified !== null ? Boolean(rawVerified) : false;
  const isPremium = Boolean(r.is_premium || r.piano === "pro" || r.plan === "pro");
  const plan = isPremium ? "pro" : r.plan || r.piano || "free";
  const isSuspended = Boolean(r.suspended) || r.attivo === false;
  const isActive = !isSuspended;
  const rawCats = r.categorie ?? r.categoria;
  const rawSubcats = r.sottocategorie ?? r.sottocategoria;
  const rawZones = r.zone ?? r.zona ?? r.citta;

  const out: any = {
    id: String(r.id),
    nome: String(r.nome || r.nome_ditta || r.company_name || r.name || ""),
    categorie: normalizeTextArray(rawCats),
    sottocategorie: normalizeTextArray(rawSubcats),
    zone: normalizeTextArray(rawZones),
    piva: r.piva || "",
    descrizione: r.descrizione || "",
    telefono: r.telefono || "",
    tipo_telefono: r.tipo_telefono || "",
    email: r.email || "",
    pec: r.pec ? String(r.pec).trim() : "",
    indirizzo: r.indirizzo || "",
    indirizzo_2: r.indirizzo_2 || "",
    indirizzo_3: r.indirizzo_3 || "",
    addresses: [r.indirizzo, r.indirizzo_2, r.indirizzo_3]
      .map((s) => String(s || "").trim())
      .filter(Boolean),
    sito: r.sito || "",
    whatsapp: r.whatsapp || "",
    logo: r.logo_url || r.logo || r.avatar_url || null,
    logo_url: r.logo_url || r.logo || r.avatar_url || null,
    foto: normalizeJsonb(r.foto, [], "foto"),
    docs: Array.isArray(r.docs) ? r.docs : [],
    verified: isVerified,
    verificato: isVerified,
    verificata: isVerified,
    is_claimed: isClaimed,
    is_verified: isVerified,
    is_premium: isPremium,
    unclaimed: hasOwner ? false : !isClaimed,
    verification_status: r.verification_status || (isVerified ? "verificata" : "pending"),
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
    location: normalizeGeoLocationPoint(r.location, r.lat, r.lng),
    rating: Number(r.rating) || 0,
    recensioni: Number(r.recensioni_count ?? r.recensioni ?? 0) || 0,
    recensioni_count: Number(r.recensioni_count ?? r.recensioni ?? 0) || 0,
    attivo: isActive,
    suspended: isSuspended,
    locale: r.locale ? String(r.locale).trim().toLowerCase() : null,
    country_code: r.country_code ? String(r.country_code).trim().toUpperCase() : null,
    piva_it_normalized: r.piva_it_normalized ? String(r.piva_it_normalized).trim() : null,
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
  if (!dropOwner) {
    out.owner_id = r.owner_id || "";
    out.created_by_admin = Boolean(r.created_by_admin);
  }
  return out;
}

export function isCompanyProfiloRow(p: any): boolean {
  if (!p || Boolean(p.suspended)) return false;
  const role = String(p.role || "").trim().toLowerCase();
  return role === "azienda" || role === "company";
}

export function mapProfiloToAziendaFallback(p: any, dropOwner = true) {
  if (!p) return null;
  const profiloId = String(p.id || "").trim();
  const fallbackName = String(
    p.nome_ditta ||
      p.company_name ||
      p.ragione_sociale ||
      p.nome ||
      p.name ||
      (p.email ? String(p.email).split("@")[0] : "Azienda")
  ).trim();
  const rawCats = p.categorie ?? p.categoria ?? p.settore;
  const rawSubcats = p.sottocategorie ?? p.sottocategoria;
  const rawZones = p.zone ?? p.zona ?? p.citta ?? p.comune;
  const rawVerified = p.is_verified ?? p.verificato ?? p.verificata ?? p.verified;
  const isVerified = rawVerified !== undefined && rawVerified !== null ? Boolean(rawVerified) : false;
  const isPremium = Boolean(p.is_premium || p.piano === "pro" || p.plan === "pro");
  const plan = isPremium ? "pro" : p.plan || p.piano || "free";
  const isSuspended = Boolean(p.suspended) || p.attivo === false;

  const out: any = {
    id: `profilo-${profiloId}`,
    profilo_id: profiloId,
    nome: fallbackName || "Azienda",
    categorie: normalizeTextArray(rawCats),
    sottocategorie: normalizeTextArray(rawSubcats),
    zone: normalizeTextArray(rawZones),
    piva: String(p.piva || ""),
    descrizione: String(p.descrizione || p.bio || ""),
    telefono: String(p.telefono || ""),
    tipo_telefono: String(p.tipo_telefono || ""),
    email: String(p.email || ""),
    pec: String(p.pec || "").trim(),
    indirizzo: String(p.indirizzo || ""),
    indirizzo_2: String(p.indirizzo_2 || ""),
    indirizzo_3: String(p.indirizzo_3 || ""),
    addresses: [p.indirizzo, p.indirizzo_2, p.indirizzo_3]
      .map((s) => String(s || "").trim())
      .filter(Boolean),
    sito: String(p.sito || ""),
    whatsapp: String(p.whatsapp || ""),
    logo: p.logo_url || p.logo || p.avatar_url || null,
    logo_url: p.logo_url || p.logo || p.avatar_url || null,
    foto: normalizeJsonb(p.foto, [], "foto"),
    docs: [],
    verified: isVerified,
    verificato: isVerified,
    verificata: isVerified,
    is_claimed: true,
    is_verified: isVerified,
    is_premium: isPremium,
    unclaimed: false,
    verification_status: p.verification_status || (isVerified ? "verificata" : "pending"),
    plan,
    piano: plan,
    subscription_status: p.subscription_status || (plan === "pro" ? "active" : "none"),
    founder50: Boolean(p.founder50),
    trial_used: Boolean(p.trial_used),
    trial_ends_at:
      p.trial_ends_at instanceof Date ? p.trial_ends_at.toISOString() : p.trial_ends_at || null,
    emergenze: Boolean(p.emergenze),
    emergenze_weekend: Boolean(p.emergenze_weekend),
    emergenze_notturno: Boolean(p.emergenze_notturno),
    emergenze_telefono: String(p.emergenze_telefono || ""),
    location: normalizeGeoLocationPoint(p.location, p.lat, p.lng),
    rating: Number(p.rating) || 0,
    recensioni: Number(p.recensioni_count ?? p.recensioni ?? 0) || 0,
    recensioni_count: Number(p.recensioni_count ?? p.recensioni ?? 0) || 0,
    attivo: !isSuspended,
    suspended: isSuspended,
    created_at: p.created_at instanceof Date ? p.created_at.toISOString() : String(p.created_at || nowIsoCore()),
  };
  if (!dropOwner) {
    out.owner_id = profiloId;
    out.created_by_admin = false;
  }
  return out;
}

export function mergeAziendeWithProfiliFallback(
  aziendeRows: any[],
  profiliRows: any[],
  dropOwner = true
): any[] {
  const activeAziende = (aziendeRows || []).filter((r) => r && !Boolean(r.suspended) && r.attivo !== false);
  const linkedOwnerIds = new Set<string>();
  const linkedEmails = new Set<string>();
  const linkedIds = new Set<string>();

  for (const r of activeAziende) {
    const ownerId = String(r.owner_id || "").trim();
    const email = String(r.email || "").trim().toLowerCase();
    const id = String(r.id || "").trim();
    if (ownerId) linkedOwnerIds.add(ownerId);
    if (email) linkedEmails.add(email);
    if (id) linkedIds.add(id);
  }

  const mapped = activeAziende
    .map((r) => mapAziendaRow(r, dropOwner))
    .filter(Boolean);

  for (const p of profiliRows || []) {
    if (!isCompanyProfiloRow(p)) continue;
    const pid = String(p.id || "").trim();
    const pemail = String(p.email || "").trim().toLowerCase();
    if (pid && (linkedOwnerIds.has(pid) || linkedIds.has(pid))) continue;
    if (pemail && linkedEmails.has(pemail)) continue;
    const fallbackItem = mapProfiloToAziendaFallback(p, dropOwner);
    if (fallbackItem) mapped.push(fallbackItem);
  }

  return mapped;
}

export function filterAndSortAziendeCore(
  items: any[],
  opts: {
    categoria?: string;
    sottocategoria?: string;
    zona?: string;
    q?: string;
    verificate?: boolean;
    emergenze?: boolean;
    weekend?: boolean;
    notturno?: boolean;
    lat?: number | null;
    lng?: number | null;
    radiusKm?: number;
  } = {}
): any[] {
  const categoria = String(opts.categoria || "").trim();
  const sottocategoria = String(opts.sottocategoria || "").trim();
  const zonaLow = String(opts.zona || "").trim().toLowerCase();
  const qLow = String(opts.q || "").trim().toLowerCase();

  // Support pipe-separated (|) multi-macro / multi-subcategory filters because Italian category names contain commas
  const rawCatTokens = categoria
    ? categoria
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const rawSubTokens = sottocategoria
    ? sottocategoria
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const catFilterNorms = rawCatTokens.length > 0
    ? new Set(
        rawCatTokens.flatMap((tok) => expandCategorySynonymsServer(tok).map(normCategoryLookupKey)).filter(Boolean)
      )
    : null;
  const subFilterNorms = rawSubTokens.length > 0
    ? new Set(
        rawSubTokens.flatMap((tok) => expandCategorySynonymsServer(tok).map(normCategoryLookupKey)).filter(Boolean)
      )
    : null;
  const isAltriFilter = Boolean(catFilterNorms?.has("altri servizi"));

  const filtered = (items || []).filter((a) => {
    if (!a || a.suspended || a.attivo === false) return false;
    const cats = normalizeTextArray(a.categorie);
    const subcats = normalizeTextArray(a.sottocategorie);
    const zones = normalizeTextArray(a.zone);
    const allCatAndSub = [...cats, ...subcats];

    if (catFilterNorms) {
      if (allCatAndSub.length === 0) {
        if (!isAltriFilter) return false;
      } else {
        const matchesCat = allCatAndSub.some((c) => {
          const cNorm = normCategoryLookupKey(c);
          if (catFilterNorms.has(cNorm)) return true;
          const mappedCanon = HOME_CATEGORY_SYNONYM_MAP[cNorm];
          if (mappedCanon && catFilterNorms.has(normCategoryLookupKey(mappedCanon))) return true;
          return false;
        });
        if (!matchesCat) return false;
      }
    }

    if (subFilterNorms) {
      const matchesSub = allCatAndSub.some((s) => subFilterNorms.has(normCategoryLookupKey(s)));
      if (!matchesSub) return false;
    }

    const addrAll = [a.indirizzo, a.indirizzo_2, a.indirizzo_3].filter(Boolean).join(" ").toLowerCase();
    if (zonaLow) {
      const hasZone = zones.some((z) => z.toLowerCase().includes(zonaLow));
      if (!hasZone && !addrAll.includes(zonaLow)) return false;
    }

    if (qLow) {
      const hay = [
        a.nome,
        a.descrizione,
        addrAll,
        ...cats,
        ...subcats,
        ...zones,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(qLow)) return false;
    }

    if (opts.verificate && !(a.is_verified ?? a.verificato ?? a.verificata ?? a.verified)) return false;
    if (opts.emergenze && !a.emergenze) return false;
    if (opts.weekend && !a.emergenze_weekend) return false;
    if (opts.notturno && !a.emergenze_notturno) return false;
    return true;
  });

  filtered.sort((a, b) => {
    const av = Boolean(a.is_verified ?? a.verificato ?? a.verificata ?? a.verified);
    const bv = Boolean(b.is_verified ?? b.verificato ?? b.verificata ?? b.verified);
    if (av !== bv) return av ? -1 : 1;
    const ap = Boolean(a.is_premium || a.plan === "pro" || a.piano === "pro");
    const bp = Boolean(b.is_premium || b.plan === "pro" || b.piano === "pro");
    if (ap !== bp) return ap ? -1 : 1;
    const ac = String(a.created_at || "");
    const bc = String(b.created_at || "");
    if (ac !== bc) return bc.localeCompare(ac);
    return String(a.nome || "").localeCompare(String(b.nome || ""));
  });

  const lat = opts.lat;
  const lng = opts.lng;
  const radiusKm = opts.radiusKm ?? 25;
  const geoSearch = lat !== null && lat !== undefined && lng !== null && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng);
  if (!geoSearch) return filtered;

  return filtered
    .map((item) => {
      const pt = normalizeGeoLocationPoint(item.location, item.lat, item.lng);
      if (!pt) return null;
      const dist = haversineKmCore(lat!, lng!, pt.coordinates[1], pt.coordinates[0]);
      if (dist > radiusKm) return null;
      return { ...item, location: pt, distance_km: Math.round(dist * 10) / 10 };
    })
    .filter(Boolean)
    .sort((a: any, b: any) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9));
}

export function normalizeDuplicateTitleKeyCore(title: unknown): string {
  return String(title || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeIvaInclusaCore(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const s = value.trim().toLowerCase();
    if (["true", "1", "si", "sì", "inclusa", "iva_inclusa", "incl"].includes(s)) return true;
    if (["false", "0", "no", "esclusa", "iva_esclusa", "+iva", "escl"].includes(s)) return false;
  }
  return fallback;
}

const DATA_URL_IMG_RE = /^data:(image\/(?:webp|jpeg|jpg|png|gif|avif));base64,([A-Za-z0-9+/=\s]+)$/i;

export function parseImageDataUrlCore(rawUrl: unknown): {
  mime: string;
  ext: string;
  base64: string;
  sizeBytes: number;
} | null {
  const s = String(rawUrl || "").trim();
  if (!s.startsWith("data:image/")) return null;
  const m = s.match(DATA_URL_IMG_RE);
  if (!m) return null;
  const rawMime = m[1].toLowerCase();
  const mime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const ext = mime === "image/webp" ? "webp" : mime === "image/png" ? "png" : mime === "image/gif" ? "gif" : "jpg";
  const base64 = m[2].replace(/\s+/g, "");
  if (!base64) return null;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const sizeBytes = Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
  return { mime, ext, base64, sizeBytes };
}

export type NoleggioModalitaPrezzo = "giorno" | "ora" | "chiedi_info" | "fisso";

export function normalizeNoleggioPricingCore(
  raw: {
    tipo?: unknown;
    prezzo?: unknown;
    unita?: unknown;
    unita_misura?: unknown;
    modalita_prezzo?: unknown;
    chiedi_info?: unknown;
    iva_inclusa?: unknown;
  },
  fallbackModalita: "giorno" | "ora" | "chiedi_info" = "giorno"
): {
  prezzo: number | null;
  unita: string;
  modalita_prezzo: NoleggioModalitaPrezzo;
  chiedi_info: boolean;
  iva_inclusa: boolean;
} {
  const tipo = String(raw.tipo || "noleggio").trim().toLowerCase();
  const rawMod = String(raw.modalita_prezzo || "").trim().toLowerCase();
  const rawUnita = String(raw.unita || raw.unita_misura || "").trim().toLowerCase();
  const rawPriceStr = raw.prezzo === null || raw.prezzo === undefined ? "" : String(raw.prezzo).trim().toLowerCase();
  const iva_inclusa = normalizeIvaInclusaCore(raw.iva_inclusa, false);

  if (tipo !== "noleggio") {
    const explicitSaleChiediInfo =
      normalizeBoolean(raw.chiedi_info, false) ||
      ["chiedi_info", "richiesta", "su richiesta", "trattativa", "info"].includes(rawMod) ||
      ["chiedi info", "chiedi_info", "trattativa", "trattativa riservata", "su richiesta", "info", "da concordare", "n/d"].includes(rawPriceStr);
    if (explicitSaleChiediInfo || rawPriceStr === "") {
      return {
        prezzo: null,
        unita: "fisso",
        modalita_prezzo: "chiedi_info",
        chiedi_info: true,
        iva_inclusa,
      };
    }
    const num = normalizeNumber(raw.prezzo, null);
    if (num === null || !Number.isFinite(num) || num < 0) {
      return {
        prezzo: null,
        unita: "fisso",
        modalita_prezzo: "chiedi_info",
        chiedi_info: true,
        iva_inclusa,
      };
    }
    return {
      prezzo: Math.round(num * 100) / 100,
      unita: String(raw.unita || raw.unita_misura || "fisso").trim() || "fisso",
      modalita_prezzo: "fisso",
      chiedi_info: false,
      iva_inclusa,
    };
  }

  const explicitChiediInfo =
    normalizeBoolean(raw.chiedi_info, false) ||
    rawMod === "chiedi_info" ||
    rawMod === "richiesta" ||
    rawMod === "su richiesta" ||
    rawMod === "info" ||
    rawUnita === "chiedi_info" ||
    rawUnita === "su richiesta" ||
    ["chiedi info", "chiedi_info", "su richiesta", "info", "da concordare", "n/d"].includes(rawPriceStr);

  if (explicitChiediInfo || rawPriceStr === "") {
    return {
      prezzo: null,
      unita: rawUnita === "ora" ? "ora" : "giorno",
      modalita_prezzo: "chiedi_info",
      chiedi_info: true,
      iva_inclusa,
    };
  }

  const parsedPrice = normalizeNumber(raw.prezzo, null);
  if (parsedPrice === null || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
    return {
      prezzo: null,
      unita: rawUnita === "ora" ? "ora" : "giorno",
      modalita_prezzo: "chiedi_info",
      chiedi_info: true,
      iva_inclusa,
    };
  }

  const isOra = rawMod === "ora" || (rawMod === "" && rawUnita === "ora") || (fallbackModalita === "ora" && rawMod === "" && rawUnita === "");
  const modalita_prezzo: "giorno" | "ora" = isOra ? "ora" : "giorno";
  const unita = isOra
    ? "ora"
    : ["giorno", "settimana", "mese"].includes(rawUnita)
      ? rawUnita
      : "giorno";

  return {
    prezzo: Math.round(parsedPrice * 100) / 100,
    unita,
    modalita_prezzo,
    chiedi_info: false,
    iva_inclusa,
  };
}

export function mapMercatinoRow(r: any, dropOwner = true) {
  if (!r) return null;
  const matchedNode = resolveProductCategoryNodeCore(r.categoria, r.sottocategoria, r.categoria_slug);
  const parsedFoto = normalizeJsonb(r.foto, [], "foto");
  const fotoList = Array.isArray(parsedFoto) ? parsedFoto : [];
  const firstFotoPath =
    fotoList[0] && typeof fotoList[0] === "object"
      ? String(fotoList[0].path || fotoList[0].url || "").trim()
      : typeof fotoList[0] === "string"
        ? String(fotoList[0]).trim()
        : "";
  const tipo = String(r.tipo || "noleggio");
  const isNoleggio = tipo.toLowerCase() === "noleggio";
  const rawPrice = r.prezzo === null || r.prezzo === undefined || r.prezzo === "" ? null : Number(r.prezzo);
  const numericPrice = rawPrice !== null && Number.isFinite(rawPrice) ? rawPrice : null;
  const rawModalita = String(r.modalita_prezzo || "").trim().toLowerCase();
  const rawUnita = String(r.unita || r.unita_misura || (isNoleggio ? "giorno" : "fisso")).trim();
  const chiediInfo = isNoleggio
    ? Boolean(r.chiedi_info) ||
      rawModalita === "chiedi_info" ||
      numericPrice === null ||
      numericPrice <= 0
    : Boolean(r.chiedi_info) ||
      rawModalita === "chiedi_info" ||
      rawModalita === "trattativa" ||
      numericPrice === null;
  const modalitaPrezzo: NoleggioModalitaPrezzo = !isNoleggio
    ? chiediInfo
      ? "chiedi_info"
      : "fisso"
    : chiediInfo
      ? "chiedi_info"
      : rawModalita === "ora" || rawUnita.toLowerCase() === "ora"
        ? "ora"
        : "giorno";
  const resolvedUnita = isNoleggio && modalitaPrezzo === "ora" ? "ora" : rawUnita || (isNoleggio ? "giorno" : "fisso");
  const resolvedWhatsapp = String(r.telefono_whatsapp || r.contatto_telefono || r.azienda_telefono || "").trim();
  const resolvedEmail = String(r.email_contatto || r.azienda_email || "").trim();
  const resolvedTel = String(r.azienda_telefono || r.contatto_telefono || r.telefono_whatsapp || "").trim();

  const out: any = {
    id: String(r.id),
    tipo,
    titolo: String(r.titolo || ""),
    descrizione: r.descrizione || "",
    categoria: matchedNode ? matchedNode.root_nome : String(r.categoria || "Edilizia"),
    sottocategoria: r.sottocategoria || (matchedNode?.sub_path || null),
    categoria_id: r.categoria_id !== null && r.categoria_id !== undefined ? Number(r.categoria_id) : null,
    categoria_slug: r.categoria_slug ? String(r.categoria_slug).trim() : matchedNode?.slug || null,
    categoria_path: r.categoria_path ? String(r.categoria_path).trim() : matchedNode?.path || null,
    comune: r.comune || r.zona || "",
    zona: r.zona || r.comune || "",
    prezzo: chiediInfo ? null : numericPrice,
    unita: resolvedUnita,
    unita_misura: resolvedUnita,
    modalita_prezzo: modalitaPrezzo,
    chiedi_info: chiediInfo,
    iva_inclusa: normalizeIvaInclusaCore(r.iva_inclusa, false),
    stato: r.stato || null,
    condizione:
      r.condizione ||
      (tipo.toLowerCase() === "nuovo" || String(r.stato || "").toLowerCase() === "nuovo"
        ? "nuovo"
        : isNoleggio
          ? null
          : "usato"),
    cauzione: r.cauzione !== null && r.cauzione !== undefined ? Number(r.cauzione) : null,
    disponibile: r.disponibile !== false,
    attivo: r.attivo !== false,
    venduto: Boolean(r.venduto),
    azienda_id: r.azienda_id || "",
    azienda_nome: r.azienda_nome || "",
    azienda_verified: Boolean(r.azienda_verified),
    azienda_telefono: resolvedTel,
    contatto_telefono: String(r.contatto_telefono || resolvedWhatsapp || resolvedTel).trim(),
    telefono_whatsapp: resolvedWhatsapp,
    email_contatto: resolvedEmail,
    azienda_email: resolvedEmail,
    venditore_privato: Boolean(r.venditore_privato),
    quantita: normalizeQuantitaCore(r.quantita, 1),
    consegna: normalizeConsegnaCore(r.consegna),
    negozio_slug: r.negozio_slug ? String(r.negozio_slug).trim() : null,
    negozio_nome: r.negozio_nome ? String(r.negozio_nome).trim() : null,
    negozio_logo_url: sanitizeShopLogoUrlCore(r.negozio_logo_url),
    negozio_tipo_venditore: r.negozio_tipo_venditore
      ? normalizeTipoVenditoreCore(r.negozio_tipo_venditore)
      : Boolean(r.venditore_privato)
        ? "privato"
        : "artigiano",
    negozio_citta: r.negozio_citta ? String(r.negozio_citta).trim() : null,
    negozio_provincia: r.negozio_provincia ? String(r.negozio_provincia).trim() : null,
    immagine_url: r.immagine_url || firstFotoPath || null,
    foto: fotoList,
    rating: Number(r.rating) || 0,
    recensioni: Number(r.recensioni) || 0,
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
  if (!dropOwner) {
    out.owner_id = r.owner_id || "";
    out.created_by_admin = Boolean(r.created_by_admin);
  }
  return out;
}

export type NormalizedMarketplaceProduct = {
  titolo: string;
  categoria: string;
  sottocategoria: string | null;
  categoria_slug: string | null;
  categoria_path: string | null;
  condizione: "nuovo" | "usato";
  stato_prodotto: "nuovo" | "usato";
  descrizione: string | null;
  prezzo: number | null;
  iva_inclusa: boolean;
  disponibilita: boolean;
  immagine_url: string | null;
};

export function normalizeMarketplaceProductInput(
  raw: any,
  defaults: {
    categoria?: string;
    sottocategoria?: string | null;
    categoria_slug?: string | null;
    condizione?: "nuovo" | "usato";
  } = {}
): NormalizedMarketplaceProduct | null {
  if (!raw || typeof raw !== "object") return null;
  const titolo = String(
    raw.titolo ?? raw.nome ?? raw.name ?? raw.title ?? raw.prodotto ?? raw.articolo ?? ""
  ).trim();
  if (!titolo) return null;

  const fallbackCat = String(defaults.categoria || "").trim() || "Vendita & Usato";
  const rawCat = String(raw.categoria ?? raw.category ?? raw.reparto ?? "").trim() || fallbackCat;
  const fallbackSub = String(defaults.sottocategoria || "").trim() || null;
  const rawSub =
    String(raw.sottocategoria ?? raw.subcategory ?? raw.sotto_categoria ?? "").trim() || fallbackSub;
  const rawSlug = String(raw.categoria_slug ?? defaults.categoria_slug ?? "").trim() || null;

  const matchedNode = resolveProductCategoryNodeCore(rawCat, rawSub, rawSlug);
  const categoria = matchedNode ? matchedNode.root_nome : rawCat;
  const sottocategoria = matchedNode ? (matchedNode.sub_path || rawSub) : rawSub;
  const categoria_slug = matchedNode ? matchedNode.slug : rawSlug;
  const categoria_path = matchedNode ? matchedNode.path : null;

  const fallbackCond = defaults.condizione === "usato" ? "usato" : "nuovo";
  const condizione = normalizeProductCondizione(
    raw.condizione ?? raw.stato_prodotto ?? raw.stato ?? raw.condition ?? raw.modalita,
    fallbackCond
  );

  const descrizioneRaw = String(
    raw.descrizione ?? raw.description ?? raw.note ?? raw.dettagli ?? ""
  ).trim();
  const skuRaw = String(raw.sku ?? raw.codice ?? raw.code ?? "").trim();
  const descrizione = descrizioneRaw
    ? skuRaw && !descrizioneRaw.toLowerCase().includes(skuRaw.toLowerCase())
      ? `${descrizioneRaw}\nCodice SKU: ${skuRaw}`
      : descrizioneRaw
    : skuRaw
      ? `Codice SKU: ${skuRaw}`
      : null;

  const rawPrezzo = raw.prezzo ?? raw.price ?? raw.costo;
  let prezzo: number | null = null;
  if (rawPrezzo !== undefined && rawPrezzo !== null && String(rawPrezzo).trim() !== "") {
    if (typeof rawPrezzo === "number") {
      if (Number.isFinite(rawPrezzo) && rawPrezzo >= 0) prezzo = Math.round(rawPrezzo * 100) / 100;
    } else {
      let cleaned = String(rawPrezzo).replace(/[€$\s]/g, "").trim();
      if (cleaned.includes(",") && cleaned.includes(".")) {
        if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
          cleaned = cleaned.replace(/\./g, "").replace(",", ".");
        } else {
          cleaned = cleaned.replace(/,/g, "");
        }
      } else if (cleaned.includes(",")) {
        cleaned = cleaned.replace(",", ".");
      }
      const parsed = Number(cleaned);
      if (Number.isFinite(parsed) && parsed >= 0) {
        prezzo = Math.round(parsed * 100) / 100;
      }
    }
  }

  const rawDisp = raw.disponibilita ?? raw.disponibile ?? raw.in_stock ?? raw.attivo;
  const disponibilita = rawDisp === undefined || rawDisp === null || rawDisp === ""
    ? true
    : normalizeBoolean(rawDisp, true);

  const imgRaw = String(
    raw.immagine_url ?? raw.immagine ?? raw.image_url ?? raw.image ?? raw.foto ?? ""
  ).trim();

  return {
    titolo,
    categoria,
    sottocategoria,
    categoria_slug,
    categoria_path,
    condizione,
    stato_prodotto: condizione,
    descrizione,
    prezzo,
    iva_inclusa: normalizeIvaInclusaCore(raw.iva_inclusa, false),
    disponibilita,
    immagine_url: imgRaw || null,
  };
}

export function mapProdottoMarketplaceRow(r: any) {
  if (!r) return null;
  const rawId = String(r.id ?? "").trim();
  const id = rawId.startsWith("pm-") ? rawId : `pm-${rawId}`;
  const img = r.immagine_url ? String(r.immagine_url).trim() : null;
  const condizione = normalizeProductCondizione(r.condizione ?? r.stato_prodotto ?? r.stato, "nuovo");
  const matchedNode = resolveProductCategoryNodeCore(r.categoria, r.sottocategoria, r.categoria_slug);
  const rawPrice = r.prezzo !== null && r.prezzo !== undefined && r.prezzo !== "" ? Number(r.prezzo) : null;
  const numericPrice = rawPrice !== null && Number.isFinite(rawPrice) ? rawPrice : null;
  const chiediInfo = numericPrice === null;
  return {
    id,
    source_table: "prodotti_marketplace",
    tipo: condizione === "usato" ? "usato" : "nuovo",
    titolo: String(r.titolo || ""),
    descrizione: r.descrizione || "",
    categoria: matchedNode ? matchedNode.root_nome : String(r.categoria || "Vendita & Usato"),
    sottocategoria: r.sottocategoria
      ? String(r.sottocategoria).trim()
      : matchedNode?.sub_path || null,
    categoria_id: r.categoria_id !== null && r.categoria_id !== undefined ? Number(r.categoria_id) : null,
    categoria_slug: r.categoria_slug ? String(r.categoria_slug).trim() : matchedNode?.slug || null,
    categoria_path: r.categoria_path ? String(r.categoria_path).trim() : matchedNode?.path || null,
    comune: r.comune || r.citta || r.zona || "",
    zona: r.zona || r.citta || r.comune || "",
    prezzo: chiediInfo ? null : numericPrice,
    unita: "fisso",
    unita_misura: "fisso",
    modalita_prezzo: chiediInfo ? "chiedi_info" : "fisso",
    chiedi_info: chiediInfo,
    iva_inclusa: normalizeIvaInclusaCore(r.iva_inclusa, false),
    stato: condizione === "usato" ? "Buono" : "Nuovo",
    condizione,
    stato_prodotto: condizione,
    cauzione: null,
    disponibile: r.disponibilita !== false,
    attivo: r.disponibilita !== false,
    venduto: false,
    azienda_id: r.azienda_id ? String(r.azienda_id) : "",
    azienda_nome: String(r.azienda_nome || r.nome_ditta || ""),
    azienda_verified: r.azienda_verified !== undefined ? Boolean(r.azienda_verified) : true,
    azienda_telefono: r.azienda_telefono || r.contatto_telefono || "",
    contatto_telefono: r.contatto_telefono || r.azienda_telefono || "",
    telefono_whatsapp: r.telefono_whatsapp || r.azienda_whatsapp || r.contatto_telefono || r.azienda_telefono || "",
    email_contatto: r.email_contatto || r.azienda_email || r.email || "",
    azienda_email: r.azienda_email || r.email_contatto || r.email || "",
    venditore_privato: false,
    quantita: 1,
    consegna: "ritiro" as const,
    negozio_slug: null,
    negozio_nome: null,
    negozio_logo_url: null,
    negozio_tipo_venditore: "artigiano" as const,
    negozio_citta: null,
    negozio_provincia: null,
    immagine_url: img,
    foto: img ? [{ id: `${id}-img`, path: img, filename: "prodotto.jpg" }] : [],
    rating: Number(r.rating) || 0,
    recensioni: Number(r.recensioni) || 0,
    created_at:
      r.creato_il instanceof Date
        ? r.creato_il.toISOString()
        : r.created_at instanceof Date
          ? r.created_at.toISOString()
          : String(r.creato_il || r.created_at || nowIsoCore()),
  };
}

export type ParsedCompanySaleProduct = {
  tipo: "nuovo" | "usato";
  condizione: "nuovo" | "usato";
  titolo: string;
  descrizione: string;
  categoria: string;
  sottocategoria: string | null;
  categoria_slug: string | null;
  categoria_path: string | null;
  comune: string;
  zona: string;
  prezzo: number | null;
  unita: string;
  modalita_prezzo: NoleggioModalitaPrezzo;
  chiedi_info: boolean;
  iva_inclusa: boolean;
  stato: string;
  immagine_url: string | null;
  foto: any[];
  telefono_whatsapp: string;
  contatto_telefono: string;
  email_contatto: string;
  disponibile: boolean;
  attivo: boolean;
};

export function parseCompanySaleProductInputCore(
  raw: any,
  index = 0,
  defaults: {
    defaultZone?: string;
    defaultWhatsapp?: string;
    defaultEmail?: string;
  } = {}
): { data?: ParsedCompanySaleProduct; skip?: true; error?: string } {
  if (!raw || typeof raw !== "object") {
    return { skip: true };
  }
  const titolo = String(raw.titolo ?? raw.nome ?? raw.name ?? raw.title ?? "").trim();
  const descrizione = String(raw.descrizione ?? raw.description ?? "").trim();
  const rawImgUrl = String(raw.immagine_url ?? raw.immagine ?? raw.image_url ?? "").trim();
  const rawFoto = normalizeJsonb(raw.foto, [], "foto");
  const fotoList = Array.isArray(rawFoto) ? rawFoto.filter((f: any) => f && (typeof f === "string" ? f.trim() : f.path || f.url)) : [];
  const rawPrice = raw.prezzo ?? raw.price;
  const rawPriceStr = rawPrice === undefined || rawPrice === null ? "" : String(rawPrice).trim();

  if (!titolo && !descrizione && !rawImgUrl && fotoList.length === 0 && !rawPriceStr) {
    return { skip: true };
  }
  if (!titolo) {
    return { error: `Prodotto in vendita #${index + 1}: inserisci il titolo del prodotto.` };
  }

  const condRaw = String(raw.condizione ?? raw.stato_prodotto ?? raw.stato ?? raw.tipo ?? "").trim().toLowerCase();
  const condizione: "nuovo" | "usato" = condRaw === "usato" ? "usato" : "nuovo";
  const tipo: "nuovo" | "usato" = condizione === "usato" ? "usato" : "nuovo";

  const priceLow = rawPriceStr.toLowerCase();
  const isTrattativaKeyword = ["chiedi info", "chiedi_info", "trattativa", "trattativa riservata", "su richiesta", "info", "da concordare", "n/d"].includes(priceLow);
  const explicitChiediInfo =
    normalizeBoolean(raw.chiedi_info, false) ||
    ["chiedi_info", "trattativa", "richiesta", "su richiesta"].includes(String(raw.modalita_prezzo || "").trim().toLowerCase()) ||
    isTrattativaKeyword;

  let validatedPrezzo: number | null = null;
  if (!explicitChiediInfo && rawPriceStr !== "") {
    let cleaned = rawPriceStr.replace(/[€$\s]/g, "");
    if (cleaned.includes(",") && cleaned.includes(".")) {
      if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
        cleaned = cleaned.replace(/\./g, "").replace(",", ".");
      } else {
        cleaned = cleaned.replace(/,/g, "");
      }
    } else if (cleaned.includes(",")) {
      cleaned = cleaned.replace(",", ".");
    }
    const parsedNum = Number(cleaned);
    if (!Number.isFinite(parsedNum) || parsedNum < 0) {
      return {
        error: `Prodotto "${titolo}": inserisci un prezzo valido (0 o superiore) oppure lascia vuoto per Trattativa / Info.`,
      };
    }
    validatedPrezzo = Math.round(parsedNum * 100) / 100;
  }

  const pricing = normalizeNoleggioPricingCore({
    tipo,
    prezzo: validatedPrezzo,
    modalita_prezzo: explicitChiediInfo || validatedPrezzo === null ? "chiedi_info" : "fisso",
    chiedi_info: explicitChiediInfo || validatedPrezzo === null,
    iva_inclusa: raw.iva_inclusa,
  });

  const defaultCat = "Vendita & Usato";
  const rawCat = String(raw.categoria || "").trim() || defaultCat;
  const rawSub = raw.sottocategoria ? String(raw.sottocategoria).trim() : null;
  const rawSlug = raw.categoria_slug ? String(raw.categoria_slug).trim().toLowerCase() : null;
  const matchedNode = resolveProductCategoryNodeCore(rawCat, rawSub, rawSlug);
  const resolvedCat = matchedNode ? matchedNode.root_nome : resolveAnnuncioCategoryCore(rawCat) || defaultCat;
  const resolvedSub = matchedNode ? (matchedNode.sub_path || rawSub || null) : rawSub;
  const resolvedSlug = matchedNode ? matchedNode.slug : rawSlug;
  const resolvedPath = matchedNode
    ? matchedNode.path
    : resolvedSub
      ? `${resolvedCat} > ${resolvedSub}`
      : resolvedCat;

  const normalizedFoto = fotoList.map((f: any, fIdx: number) =>
    typeof f === "string"
      ? { id: `prod-img-${Date.now()}-${fIdx}`, path: f.trim(), filename: `prodotto-${fIdx + 1}.jpg` }
      : {
          id: String(f.id || `prod-img-${Date.now()}-${fIdx}`),
          path: String(f.path || f.url || "").trim(),
          filename: String(f.filename || `prodotto-${fIdx + 1}.jpg`),
        }
  );
  const immagineUrl = rawImgUrl || normalizedFoto[0]?.path || null;
  if (immagineUrl && !normalizedFoto.some((f) => f.path === immagineUrl)) {
    normalizedFoto.unshift({
      id: `prod-main-${Date.now()}-${index}`,
      path: immagineUrl,
      filename: "prodotto.jpg",
    });
  }

  const comune = String(raw.comune || raw.zona || defaults.defaultZone || "").trim();
  const zona = String(raw.zona || raw.comune || defaults.defaultZone || "").trim();
  const whatsapp = String(raw.telefono_whatsapp ?? raw.whatsapp ?? raw.contatto_telefono ?? defaults.defaultWhatsapp ?? "").trim();
  const contattoTel = String(raw.contatto_telefono ?? whatsapp ?? defaults.defaultWhatsapp ?? "").trim();
  const emailContatto = String(raw.email_contatto ?? raw.email ?? defaults.defaultEmail ?? "").trim().toLowerCase();
  const attivo = raw.attivo !== undefined ? Boolean(raw.attivo) : true;
  const disponibile = raw.disponibile !== undefined ? Boolean(raw.disponibile) : attivo;
  const stato = condizione === "nuovo" ? "Nuovo" : String(raw.stato || "Buono").trim() || "Buono";

  return {
    data: {
      tipo,
      condizione,
      titolo,
      descrizione,
      categoria: resolvedCat,
      sottocategoria: resolvedSub,
      categoria_slug: resolvedSlug,
      categoria_path: resolvedPath,
      comune,
      zona,
      prezzo: pricing.prezzo,
      unita: pricing.unita,
      modalita_prezzo: pricing.modalita_prezzo,
      chiedi_info: pricing.chiedi_info,
      iva_inclusa: pricing.iva_inclusa,
      stato,
      immagine_url: immagineUrl,
      foto: normalizedFoto,
      telefono_whatsapp: whatsapp,
      contatto_telefono: contattoTel,
      email_contatto: emailContatto,
      disponibile,
      attivo,
    },
  };
}

const SERVER_PERIOD_STRIP_RE =
  /\b(oggi|ieri|today|yesterday|(?:un|una|a|an)\s+(?:giorn[oa]|settiman[ae]|mes[ei]|ann[oi]|or[ae]|day|week|month|year|hour)\s+(?:fa|ago)|\d+\s+(?:second[oi]|minut[oi]|or[ae]|giorn[oi]|settiman[ae]|mes[ei]|ann[oi]|seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+(?:fa|ago))\b/gi;
const SERVER_EXPLICIT_DATE_STRIP_RE =
  /\b(\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2}\s+(?:gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\s+\d{2,4})\b/gi;
const SERVER_NUMERIC_RATING_RE =
  /(?:^|[^\d.,])([1-5])(?:[.,]([0-9]))?\s*(?:\/\s*5|su\s*5|di\s*5|out\s+of\s+5|of\s+5|stell[ae](?:\s+su\s*5)?|stars?(?:\s+out\s+of\s*5)?|★)(?=$|\s|[.,;:!?)])/i;
const SERVER_LABELED_RATING_RE =
  /\b(?:valutazione|voto|stelle|rating|punteggio|score)\s*[:=\-–]?\s*([1-5])(?:[.,]([0-9]))?(?:\s*(?:\/\s*5|su\s*5|di\s*5))?\b/i;

export function extractStarRatingFromText(rawText: string): number | null {
  const line = String(rawText || "").replace(/\uFE0F/g, "").trim();
  if (!line) return null;

  const numMatch = line.match(SERVER_NUMERIC_RATING_RE) || line.match(SERVER_LABELED_RATING_RE);
  if (numMatch) {
    const val = Number(`${numMatch[1]}.${numMatch[2] || "0"}`);
    if (Number.isFinite(val) && val >= 1 && val <= 5) {
      return Math.min(5, Math.max(1, Math.round(val)));
    }
  }

  const withoutPeriods = line
    .replace(SERVER_PERIOD_STRIP_RE, " ")
    .replace(SERVER_EXPLICIT_DATE_STRIP_RE, " ")
    .trim();

  const scorePrefixMatch = withoutPeriods.match(/^\s*(?:[★⭐🌟\ue838]\s*)?([1-5])(?:[.,]([0-9]))?\s*(?:[·•|,\-–]|$)/);
  if (scorePrefixMatch && (!/[★⭐🌟☆\ue838\ue839]/.test(withoutPeriods) || (withoutPeriods.match(/[★⭐🌟\ue838]/g) || []).length === 1)) {
    const val = Number(`${scorePrefixMatch[1]}.${scorePrefixMatch[2] || "0"}`);
    if (Number.isFinite(val) && val >= 1 && val <= 5) {
      return Math.min(5, Math.max(1, Math.round(val)));
    }
  }

  const filled = (line.match(/[★⭐🌟\ue838]/g) || []).length;
  const empty = (line.match(/[☆\ue839]/g) || []).length;
  if (filled >= 1 && filled <= 5) {
    if (filled === 1 && empty === 0) {
      const bareAfterIcon = withoutPeriods.replace(/[★⭐🌟☆\ue838\ue839\s·•|/\\-]/g, "");
      if (/^[1-5](?:[.,]0)?$/.test(bareAfterIcon)) {
        return Number(bareAfterIcon[0]);
      }
    }
    const remainder = withoutPeriods.replace(/[★⭐🌟☆\ue838\ue839\s·•|/\\-]/g, "");
    if (filled >= 2 || empty >= 1 || remainder === "") {
      return filled;
    }
  }

  const bareNum = withoutPeriods.match(/^\s*([1-5])(?:[.,]([0-9]))?\s*$/);
  if (bareNum) {
    const val = Number(`${bareNum[1]}.${bareNum[2] || "0"}`);
    if (Number.isFinite(val) && val >= 1 && val <= 5) {
      return Math.min(5, Math.max(1, Math.round(val)));
    }
  }
  return null;
}

export function parseReviewRatingValue(rawVal: unknown): number | null {
  if (rawVal === undefined || rawVal === null) return null;
  if (typeof rawVal === "number") {
    if (!Number.isFinite(rawVal) || rawVal < 1 || rawVal > 5) return null;
    return Math.round(rawVal);
  }
  const s = String(rawVal).trim();
  if (!s) return null;
  const pureMatch = s.match(/^([1-5])(?:[.,]([0-9]))?$/);
  if (pureMatch) {
    const num = Number(`${pureMatch[1]}.${pureMatch[2] || "0"}`);
    if (Number.isFinite(num) && num >= 1 && num <= 5) {
      return Math.min(5, Math.max(1, Math.round(num)));
    }
  }
  return extractStarRatingFromText(s);
}

export function mapCompanyReviewRow(r: any) {
  if (!r) return null;
  const parsedRating = Number(r.rating);
  const rating =
    Number.isFinite(parsedRating) && parsedRating >= 1 && parsedRating <= 5
      ? Math.round(parsedRating)
      : null;
  const source = r.source ? String(r.source).trim().toLowerCase() : null;
  return {
    id: String(r.id),
    azienda_id: r.azienda_id ? String(r.azienda_id).trim() : null,
    azienda_nome: r.azienda_nome ? String(r.azienda_nome).trim() : null,
    author_name: String(r.author_name || "").trim(),
    author_meta: r.author_meta ? String(r.author_meta).trim() : null,
    avatar_url: source === "google" ? null : r.avatar_url ? String(r.avatar_url).trim() : null,
    rating,
    comment: String(r.comment || "").trim(),
    positiva: r.positiva ? String(r.positiva).trim() : null,
    location: r.location ? String(r.location).trim() : null,
    service_category: r.service_category ? String(r.service_category).trim() : null,
    period_label: r.period_label ? String(r.period_label).trim() : null,
    source,
    is_active: r.is_active !== false,
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
}

export function mapPlatformReviewRow(r: any) {
  if (!r) return null;
  const parsedRating = Number(r.rating);
  const rating =
    Number.isFinite(parsedRating) && parsedRating >= 1 && parsedRating <= 5
      ? Math.round(parsedRating)
      : null;
  const rawRole = String(r.user_role || "privato").trim().toLowerCase();
  const userRole: "privato" | "azienda" = rawRole === "azienda" || rawRole === "company" ? "azienda" : "privato";
  return {
    id: String(r.id),
    user_id: String(r.user_id || "").trim(),
    user_role: userRole,
    azienda_id: r.azienda_id ? String(r.azienda_id).trim() : null,
    author_name: String(r.author_name || "").trim(),
    author_label:
      String(r.author_label || "").trim() ||
      (userRole === "azienda" ? "Artigiano / Azienda iscritta" : "Privato iscritto"),
    rating,
    comment: String(r.comment || "").trim(),
    is_active: r.is_active !== false,
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
}

export function parsePlatformReviewInputCore(raw: any): {
  data?: { rating: number; comment: string };
  error?: string;
} {
  const comment = String(raw?.comment ?? raw?.commento ?? raw?.testo ?? "").trim();
  const rating = parseReviewRatingValue(
    raw?.rating ?? raw?.voto ?? raw?.stelle ?? raw?.punteggio ?? raw?.stars
  );
  if (rating === null || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: "Seleziona una valutazione da 1 a 5 stelle." };
  }
  if (comment.length < 5) {
    return { error: "Scrivi almeno 5 caratteri nella recensione." };
  }
  if (comment.length > 1500) {
    return { error: "Il testo della recensione può contenere al massimo 1500 caratteri." };
  }
  return {
    data: {
      rating,
      comment,
    },
  };
}

export function mapRichiestaRow(r: any) {
  if (!r) return null;
  return {
    id: String(r.id),
    client_id: String(r.client_id || ""),
    client_name: String(r.client_name || "").trim(),
    titolo: String(r.titolo || ""),
    categoria: String(r.categoria || "Altri Servizi"),
    sottocategoria: String(r.sottocategoria || ""),
    zona: String(r.zona || ""),
    budget: String(r.budget || ""),
    descrizione: String(r.descrizione || ""),
    urgente: Boolean(r.urgente),
    stato: (r.stato || "aperta") as "aperta" | "in_lavorazione" | "chiusa",
    risposte_count: Number(r.risposte_count || 0),
    risposta_accettata: r.risposta_accettata ? String(r.risposta_accettata) : undefined,
    foto: normalizeJsonb(r.foto, [], "foto"),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
}

export function mapRispostaRow(r: any) {
  if (!r) return null;
  return {
    id: String(r.id),
    richiesta_id: String(r.richiesta_id || ""),
    azienda_id: String(r.azienda_id || ""),
    azienda_nome: String(r.azienda_nome || ""),
    azienda_verified: Boolean(r.azienda_verified),
    prezzo: Number(r.prezzo) || 0,
    durata_giorni: Number(r.durata_giorni) || 1,
    messaggio: String(r.messaggio || ""),
    stato: (r.stato || "inviata") as "inviata" | "accettata" | "rifiutata",
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
}

export function mapMessaggioRow(r: any) {
  if (!r) return null;
  return {
    id: String(r.id),
    risposta_id: String(r.risposta_id || ""),
    sender_id: String(r.sender_id || ""),
    sender_role: String(r.sender_role || "privato") as "privato" | "azienda",
    sender_name: String(r.sender_name || ""),
    testo: String(r.testo || ""),
    letto: Boolean(r.letto),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
}

export function mapInterventoRow(r: any) {
  if (!r) return null;
  const statoRaw = String(r.stato || "pianificato").trim();
  const stato = ["pianificato", "in_corso", "completato"].includes(statoRaw) ? statoRaw : "pianificato";
  return {
    id: String(r.id),
    user_id: String(r.user_id || ""),
    titolo: String(r.titolo || ""),
    cliente: r.cliente != null && String(r.cliente).trim() !== "" ? String(r.cliente).trim() : null,
    indirizzo: r.indirizzo != null && String(r.indirizzo).trim() !== "" ? String(r.indirizzo).trim() : null,
    data: r.data != null && String(r.data).trim() !== "" ? String(r.data).trim() : null,
    importo: r.importo !== null && r.importo !== undefined && r.importo !== "" ? Number(r.importo) : null,
    note: r.note != null && String(r.note).trim() !== "" ? String(r.note).trim() : null,
    stato: stato as "pianificato" | "in_corso" | "completato",
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
}

export function mapPrenotazioneRow(r: any, dropOwner = true) {
  if (!r) return null;
  const out: any = {
    id: String(r.id),
    annuncio_id: String(r.annuncio_id || ""),
    annuncio_titolo: String(r.annuncio_titolo || ""),
    azienda_id: String(r.azienda_id || ""),
    azienda_nome: String(r.azienda_nome || ""),
    client_id: String(r.client_id || ""),
    client_name: String(r.client_name || ""),
    dal: String(r.dal || ""),
    al: String(r.al || ""),
    giorni: Number(r.giorni || 1),
    prezzo: Number(r.prezzo || 0),
    unita: String(r.unita || "giorno"),
    totale: Number(r.totale || 0),
    nota: String(r.nota || ""),
    stato: String(r.stato || "richiesta"),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
  };
  if (r.annullata_da) out.annullata_da = String(r.annullata_da);
  if (r.motivo_annullamento) out.motivo_annullamento = String(r.motivo_annullamento);
  if (r.caparra_importo !== null && r.caparra_importo !== undefined) out.caparra_importo = Number(r.caparra_importo);
  if (r.caparra_stato) out.caparra_stato = String(r.caparra_stato);
  if (r.caparra_paid_at) {
    out.caparra_paid_at = r.caparra_paid_at instanceof Date ? r.caparra_paid_at.toISOString() : String(r.caparra_paid_at);
  }
  if (r.caparra_refunded_at) {
    out.caparra_refunded_at =
      r.caparra_refunded_at instanceof Date ? r.caparra_refunded_at.toISOString() : String(r.caparra_refunded_at);
  }
  if (r.recensione) out.recensione = normalizeJsonb(r.recensione, null, "object");
  if (r.updated_at) out.updated_at = r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at);
  if (!dropOwner) out.owner_id = String(r.owner_id || "");
  return out;
}

export function normalizeReviewCreatedAt(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (!s) return nowIsoCore();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const dt = new Date(`${s}T12:00:00.000Z`);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  const dt = new Date(s);
  if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  return nowIsoCore();
}

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(val: unknown): boolean {
  return UUID_REGEX.test(String(val ?? "").trim());
}

export function deterministicUuidFromString(input: string): string {
  const hash = crypto.createHash("sha256").update(String(input)).digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function newUuidOrHex(): string {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = crypto.randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function normalizeNullableId(val: unknown): string | null {
  const s = String(val ?? "").trim();
  return s === "" ? null : s;
}

export type NeonColumnMeta = {
  data_type: string;
  udt_name: string;
  is_nullable: boolean;
};

export type NeonSchemaMeta = Record<string, Record<string, NeonColumnMeta>>;

export const REQUIRED_SCHEMA_COLUMNS: Record<string, readonly string[]> = {
  profili: [
    "id",
    "email",
    "password_hash",
    "name",
    "nome",
    "cognome",
    "full_name",
    "role",
    "telefono",
    "citta",
    "provincia",
    "cap",
    "indirizzo",
    "avatar_url",
    "verificato",
    "verified",
    "attivo",
    "active",
    "suspended",
    "note_admin",
    "deve_cambiare_password",
    "ip_address",
    "user_agent",
    "accepted_terms_at",
    "terms_version",
    "created_at",
  ],
  aziende: [
    "id",
    "owner_id",
    "nome",
    "categorie",
    "sottocategorie",
    "zone",
    "piva",
    "descrizione",
    "telefono",
    "email",
    "pec",
    "indirizzo",
    "indirizzo_2",
    "indirizzo_3",
    "logo_url",
    "foto",
    "verified",
    "verificato",
    "verificata",
    "is_claimed",
    "is_verified",
    "is_premium",
    "verification_status",
    "verified_at",
    "plan",
    "piano",
    "subscription_status",
    "attivo",
    "suspended",
    "created_by_admin",
    "ip_address",
    "user_agent",
    "accepted_terms_at",
    "terms_version",
    "locale",
    "country_code",
    "created_at",
  ],
  mercatino: [
    "id",
    "tipo",
    "titolo",
    "descrizione",
    "categoria",
    "sottocategoria",
    "comune",
    "zona",
    "prezzo",
    "unita",
    "unita_misura",
    "modalita_prezzo",
    "chiedi_info",
    "iva_inclusa",
    "stato",
    "condizione",
    "disponibile",
    "attivo",
    "venduto",
    "azienda_id",
    "azienda_telefono",
    "contatto_telefono",
    "telefono_whatsapp",
    "email_contatto",
    "venditore_privato",
    "owner_id",
    "immagine_url",
    "foto",
    "categoria_id",
    "categoria_slug",
    "categoria_path",
    "created_by_admin",
    "created_at",
  ],
  statistiche_sito: ["id", "count", "metadata", "updated_at"],
  recensioni: ["id", "richiesta_id", "azienda_id", "client_id", "client_name", "voto", "commento", "created_at"],
  offerte_lavoro: ["id", "titolo", "azienda_id", "owner_id", "attivo", "created_at"],
  preferiti: ["user_id", "azienda_id"],
  preferiti_annunci: ["user_id", "annuncio_id"],
  password_reset_tokens: ["token", "email", "used", "expires_at"],
  company_reviews: [
    "id",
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
    "is_active",
    "created_at",
  ],
  platform_reviews: [
    "id",
    "user_id",
    "user_role",
    "azienda_id",
    "author_name",
    "author_label",
    "rating",
    "comment",
    "is_active",
    "created_at",
  ],
  categorie_prodotti: [
    "id",
    "parent_id",
    "slug",
    "nome",
    "sort_order",
    "depth",
    "path",
    "attiva",
    "created_at",
  ],
  prodotti_marketplace: [
    "id",
    "artigiano_id",
    "azienda_id",
    "titolo",
    "categoria",
    "sottocategoria",
    "categoria_id",
    "categoria_slug",
    "categoria_path",
    "condizione",
    "stato_prodotto",
    "descrizione",
    "prezzo",
    "iva_inclusa",
    "disponibilita",
    "immagine_url",
    "creato_il",
  ],
  richieste: [
    "id",
    "client_id",
    "client_name",
    "titolo",
    "categoria",
    "sottocategoria",
    "zona",
    "budget",
    "descrizione",
    "urgente",
    "stato",
    "risposte_count",
    "risposta_accettata",
    "foto",
    "created_at",
  ],
  risposte: [
    "id",
    "richiesta_id",
    "azienda_id",
    "azienda_nome",
    "azienda_verified",
    "prezzo",
    "durata_giorni",
    "messaggio",
    "stato",
    "created_at",
  ],
  messaggi: [
    "id",
    "risposta_id",
    "sender_id",
    "sender_role",
    "sender_name",
    "testo",
    "letto",
    "created_at",
  ],
  notifiche: ["id", "user_id", "titolo", "testo", "link", "letto", "created_at"],
  file_blobs: ["path", "owner_id", "content_type", "filename", "data_base64", "size_bytes", "is_public", "is_deleted", "created_at"],
  interventi: ["id", "user_id", "titolo", "cliente", "indirizzo", "data", "importo", "note", "stato", "created_at"],
  prenotazioni: [
    "id",
    "annuncio_id",
    "annuncio_titolo",
    "azienda_id",
    "azienda_nome",
    "owner_id",
    "client_id",
    "client_name",
    "dal",
    "al",
    "giorni",
    "prezzo",
    "unita",
    "totale",
    "nota",
    "stato",
    "annullata_da",
    "motivo_annullamento",
    "caparra_importo",
    "caparra_stato",
    "caparra_paid_at",
    "caparra_refunded_at",
    "recensione",
    "created_at",
    "updated_at",
  ],
  categorie_servizi: ["slug", "nome", "ordine", "attiva"],
  sottocategorie_servizi: ["slug", "categoria_slug", "nome", "ordine", "attiva"],
  registration_audit_logs: [
    "id",
    "user_id",
    "azienda_id",
    "role",
    "email",
    "piva",
    "ip_address",
    "user_agent",
    "accepted_terms",
    "accepted_terms_at",
    "terms_version",
    "created_at",
  ],
};

export function buildSchemaMetaFromInfoRows(rows: any[]): NeonSchemaMeta {
  const meta: NeonSchemaMeta = {};
  for (const r of rows || []) {
    const tbl = String(r.table_name || "").toLowerCase();
    const col = String(r.column_name || "").toLowerCase();
    if (!tbl || !col) continue;
    if (!meta[tbl]) meta[tbl] = {};
    meta[tbl][col] = {
      data_type: String(r.data_type || "").toLowerCase(),
      udt_name: String(r.udt_name || "").toLowerCase(),
      is_nullable: String(r.is_nullable || "YES").toUpperCase() !== "NO",
    };
  }
  return meta;
}

export function hasAllRequiredSchemaColumns(meta: NeonSchemaMeta): boolean {
  for (const [tbl, cols] of Object.entries(REQUIRED_SCHEMA_COLUMNS)) {
    const tableCols = meta[tbl];
    if (!tableCols) return false;
    for (const c of cols) {
      if (!tableCols[c]) return false;
    }
  }
  return true;
}

export function hasOptionalShopColumns(meta: NeonSchemaMeta | null | undefined): boolean {
  if (!meta) return false;
  return Boolean(
    meta.negozi?.owner_id &&
      meta.negozi?.slug &&
      meta.negozi?.nome &&
      meta.negozi?.logo_url &&
      meta.negozi?.citta &&
      meta.negozi?.provincia &&
      meta.negozi?.tipo_venditore &&
      meta.negozi?.attivo &&
      meta.mercatino?.quantita &&
      meta.mercatino?.consegna
  );
}

export function hasOptionalTableColumn(
  meta: NeonSchemaMeta | null | undefined,
  table: string,
  col: string
): boolean {
  return Boolean(meta?.[table]?.[col]);
}

export function resolveOrderCreatedAtExpr(
  meta: NeonSchemaMeta | null | undefined,
  table: string,
  alias = ""
): string {
  const safeAlias = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(alias) ? `${alias}.` : "";
  const cols = meta?.[table];
  if (!cols) return `${safeAlias}id`;
  if (cols.created_at) return `${safeAlias}created_at`;
  if (cols.creato_il) return `${safeAlias}creato_il`;
  if (cols.updated_at) return `${safeAlias}updated_at`;
  return `${safeAlias}id`;
}

export function resolveSelectCreatedAtExpr(
  meta: NeonSchemaMeta | null | undefined,
  table: string,
  alias = ""
): string {
  const safeAlias = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(alias) ? `${alias}.` : "";
  const cols = meta?.[table];
  if (!cols) return `NOW() AS created_at`;
  if (cols.created_at) return `${safeAlias}created_at AS created_at`;
  if (cols.creato_il) return `${safeAlias}creato_il AS created_at`;
  if (cols.updated_at) return `${safeAlias}updated_at AS created_at`;
  return `NOW() AS created_at`;
}

export function isUuidColumn(meta: NeonSchemaMeta | null | undefined, table: string, col: string): boolean {
  const info = meta?.[table]?.[col];
  if (!info) return false;
  return info.udt_name === "uuid" || info.data_type === "uuid";
}

export function isJsonColumn(meta: NeonSchemaMeta | null | undefined, table: string, col: string): boolean {
  const info = meta?.[table]?.[col];
  if (!info) return false;
  return info.udt_name === "jsonb" || info.udt_name === "json" || info.data_type === "jsonb" || info.data_type === "json";
}

export function isIntegerColumn(meta: NeonSchemaMeta | null | undefined, table: string, col: string): boolean {
  const info = meta?.[table]?.[col];
  if (!info) return false;
  return (
    info.udt_name === "int4" ||
    info.udt_name === "int8" ||
    info.udt_name === "int2" ||
    info.data_type === "integer" ||
    info.data_type === "bigint" ||
    info.data_type === "smallint"
  );
}

export function adaptIdForColumn(
  meta: NeonSchemaMeta | null | undefined,
  table: string,
  col: string,
  rawVal: unknown,
  opts: { allowNull?: boolean; generateIfEmpty?: boolean } = {}
): string | null {
  const allowNull = opts.allowNull ?? true;
  const generateIfEmpty = opts.generateIfEmpty ?? false;
  const trimmed = String(rawVal ?? "").trim();

  if (!trimmed) {
    if (generateIfEmpty) return newUuidOrHex();
    return allowNull ? null : "";
  }

  if (isUuidColumn(meta, table, col)) {
    return isValidUuid(trimmed) ? trimmed.toLowerCase() : deterministicUuidFromString(trimmed);
  }
  return trimmed;
}

export function adaptArrayForColumn(
  meta: NeonSchemaMeta | null | undefined,
  table: string,
  col: string,
  items: string[]
): { cast: "::text[]" | "::jsonb" | "::text"; value: any } {
  const info = meta?.[table]?.[col];
  if (info && (info.udt_name === "jsonb" || info.udt_name === "json" || info.data_type === "jsonb")) {
    return { cast: "::jsonb", value: JSON.stringify(items) };
  }
  if (info && info.data_type !== "ARRAY" && !info.udt_name.startsWith("_")) {
    return { cast: "::text", value: JSON.stringify(items) };
  }
  return { cast: "::text[]", value: items };
}

export const HOME_CATEGORY_CARD_LIST = [
  "Idraulica & Termoidraulica",
  "Elettricità & Fotovoltaico",
  "Edilizia & Muratura",
  "Pittura, Cartongesso & Finiture",
  "Serramenti, Infissi & Fabbro",
  "Pavimenti & Rivestimenti",
  "Giardinaggio & Esterni",
  "Pulizie, Sanificazioni & Sgomberi",
  "Traslochi & Trasporti",
  "Tecnici & Pratiche Edilizie",
  "Corsi di formazione",
  "Idraulica",
  "Termoidraulica",
  "Elettricità",
  "Edilizia",
  "Imbiancatura",
  "Giardinaggio",
  "Consulenti Luce e Gas",
  "Altri Servizi",
] as const;

const normCatName = (s: string) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const HOME_CATEGORY_SYNONYM_MAP: Record<string, string> = {
  "edilizia & muratura": "Edilizia & Muratura",
  edilizia: "Edilizia & Muratura",
  ristrutturazioni: "Edilizia & Muratura",
  "ristrutturazione casa": "Edilizia & Muratura",
  muratore: "Edilizia & Muratura",
  "idraulica & termoidraulica": "Idraulica & Termoidraulica",
  idraulica: "Idraulica & Termoidraulica",
  idraulico: "Idraulica & Termoidraulica",
  termoidraulica: "Idraulica & Termoidraulica",
  "installazione condizionatori": "Idraulica & Termoidraulica",
  "caldaie e climatizzazione": "Idraulica & Termoidraulica",
  "pompe di calore": "Idraulica & Termoidraulica",
  spurghi: "Idraulica & Termoidraulica",
  "riparazione elettrodomestici": "Idraulica & Termoidraulica",
  "elettricita & fotovoltaico": "Elettricità & Fotovoltaico",
  elettricita: "Elettricità & Fotovoltaico",
  elettricista: "Elettricità & Fotovoltaico",
  "installazione fotovoltaico": "Elettricità & Fotovoltaico",
  domotica: "Elettricità & Fotovoltaico",
  "sicurezza e allarmi": "Elettricità & Fotovoltaico",
  "pittura, cartongesso & finiture": "Pittura, Cartongesso & Finiture",
  imbiancatura: "Pittura, Cartongesso & Finiture",
  imbianchino: "Pittura, Cartongesso & Finiture",
  cartongesso: "Pittura, Cartongesso & Finiture",
  "serramenti, infissi & fabbro": "Serramenti, Infissi & Fabbro",
  "serramenti e infissi": "Serramenti, Infissi & Fabbro",
  fabbro: "Serramenti, Infissi & Fabbro",
  zanzariere: "Serramenti, Infissi & Fabbro",
  "tende da sole e pergole": "Serramenti, Infissi & Fabbro",
  falegname: "Serramenti, Infissi & Fabbro",
  "pavimenti & rivestimenti": "Pavimenti & Rivestimenti",
  "pavimenti e rivestimenti": "Pavimenti & Rivestimenti",
  "giardinaggio & esterni": "Giardinaggio & Esterni",
  giardinaggio: "Giardinaggio & Esterni",
  giardiniere: "Giardinaggio & Esterni",
  "pulizie, sanificazioni & sgomberi": "Pulizie, Sanificazioni & Sgomberi",
  pulizia: "Pulizie, Sanificazioni & Sgomberi",
  "pulizie a fondo": "Pulizie, Sanificazioni & Sgomberi",
  "svuota cantine": "Pulizie, Sanificazioni & Sgomberi",
  disinfestazione: "Pulizie, Sanificazioni & Sgomberi",
  "traslochi & trasporti": "Traslochi & Trasporti",
  traslochi: "Traslochi & Trasporti",
  trasporti: "Traslochi & Trasporti",
  ncc: "Traslochi & Trasporti",
  "noleggio con conducente": "Traslochi & Trasporti",
  "tecnici & pratiche edilizie": "Tecnici & Pratiche Edilizie",
  geometra: "Tecnici & Pratiche Edilizie",
  "architetto / interior designer": "Tecnici & Pratiche Edilizie",
  "consulenti luce e gas": "Tecnici & Pratiche Edilizie",
  broker: "Tecnici & Pratiche Edilizie",
  "corsi di formazione": "Corsi di formazione",
  corsi: "Corsi di formazione",
  formazione: "Corsi di formazione",
  "formazione professionale": "Corsi di formazione",
  "corsi di sicurezza": "Corsi di formazione",
  "altri servizi": "Altri Servizi",
  catering: "Altri Servizi",
  assicurazione: "Altri Servizi",
  "investigatore privato": "Altri Servizi",
};

export function aggregateCategoryCounts(
  rows: Array<{ categorie?: unknown; categoria?: unknown }>,
  activeServiceCategories?: ReadonlyArray<string | { nome?: unknown; name?: unknown }>
) {
  const countsByNorm = new Map<string, { label: string; count: number }>();
  const cardCounts: Record<string, number> = {};
  const activeByNorm = new Map<string, string>();

  for (const c of HOME_CATEGORY_CARD_LIST) {
    cardCounts[c] = 0;
  }

  for (const entry of activeServiceCategories || []) {
    const rawName = typeof entry === "string" ? entry : entry?.nome ?? entry?.name ?? "";
    const cleanName = String(rawName).replace(/\s+/g, " ").trim();
    if (!cleanName) continue;
    const key = normCatName(cleanName);
    if (!key) continue;
    if (!activeByNorm.has(key)) {
      activeByNorm.set(key, cleanName);
    }
    if (!Object.prototype.hasOwnProperty.call(cardCounts, cleanName)) {
      cardCounts[cleanName] = 0;
    }
  }

  for (const row of rows || []) {
    const cats = normalizeTextArray(row?.categorie ?? row?.categoria);
    const effectiveCats = cats.length > 0 ? cats : ["Altri Servizi"];
    const seenRawNorm = new Set<string>();
    const seenCards = new Set<string>();

    for (const rawCat of effectiveCats) {
      const trimmed = String(rawCat || "").replace(/\s+/g, " ").trim();
      if (!trimmed) continue;
      const normKey = normCatName(trimmed);
      if (!normKey) continue;

      const canonicalActive = activeByNorm.get(normKey);
      if (!seenRawNorm.has(normKey)) {
        seenRawNorm.add(normKey);
        const existing = countsByNorm.get(normKey);
        if (existing) {
          existing.count += 1;
          if (canonicalActive) existing.label = canonicalActive;
        } else {
          countsByNorm.set(normKey, {
            label: canonicalActive || trimmed,
            count: 1,
          });
        }
      }

      const mappedCard = canonicalActive || HOME_CATEGORY_SYNONYM_MAP[normKey] || "Altri Servizi";
      if (!seenCards.has(mappedCard)) {
        seenCards.add(mappedCard);
        cardCounts[mappedCard] = (cardCounts[mappedCard] || 0) + 1;
      }
    }
  }

  // Garanzia di sicurezza: nessuna categoria attiva in public.categorie_servizi o card nota
  // resta bloccata a 0 se compare nei conteggi raw (confronto trim/case-insensitive).
  for (const [normKey, activeName] of activeByNorm.entries()) {
    const rawEntry = countsByNorm.get(normKey);
    if (rawEntry && rawEntry.count > 0 && (cardCounts[activeName] || 0) === 0) {
      cardCounts[activeName] = rawEntry.count;
    }
  }
  for (const c of HOME_CATEGORY_CARD_LIST) {
    const normKey = normCatName(c);
    const rawEntry = countsByNorm.get(normKey);
    if (rawEntry && rawEntry.count > 0 && (cardCounts[c] || 0) === 0) {
      cardCounts[c] = rawEntry.count;
    }
  }

  const counts: Record<string, number> = {};
  for (const entry of countsByNorm.values()) {
    counts[entry.label] = (counts[entry.label] || 0) + entry.count;
  }

  return {
    counts,
    card_counts: cardCounts,
    totale: (rows || []).length,
  };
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

export function normalizeTextArray(val: unknown): string[] {
  if (val === null || val === undefined) return [];
  if (Array.isArray(val)) {
    return val
      .map((item) => String(item ?? "").trim())
      .filter((s) => s.length > 0);
  }
  const raw = String(val).trim();
  if (!raw || raw === "[]" || raw === "{}" || raw.toLowerCase() === "null") return [];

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

  const sep = raw.includes("|") ? "|" : raw.includes(";") ? ";" : ",";
  return raw
    .split(sep)
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

export function normalizeJsonb(val: unknown, fallback: any = [], mode: "foto" | "object" | "array" = "array"): any {
  if (val === null || val === undefined || val === "") {
    return fallback;
  }

  let current: any = val;
  if (typeof current === "string") {
    let trimmed = current.trim();
    if (!trimmed || trimmed.toLowerCase() === "null") return fallback;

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
        const parts = current.startsWith("data:image/")
          ? [current]
          : current
              .split(/[|\n,;]+/)
              .map((s) => s.trim())
              .filter(Boolean);
        return parts.map((p, idx) => ({
          id: `imp-${idx + 1}-${crypto.randomBytes(4).toString("hex")}`,
          path: p,
          filename: p.startsWith("data:image/") ? `foto-${idx + 1}.jpg` : p.split("/").pop() || `foto-${idx + 1}.jpg`,
          created_at: nowIsoCore(),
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
            created_at: nowIsoCore(),
          };
        }
        return {
          id: String(item.id || `imp-${idx + 1}-${crypto.randomBytes(4).toString("hex")}`),
          path: String(item.path || item.url || item.src || ""),
          filename: String(item.filename || item.name || `foto-${idx + 1}.jpg`),
          created_at: String(item.created_at || nowIsoCore()),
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

export function isValidOptionalEmailCore(raw: unknown): boolean {
  const s = String(raw ?? "").trim();
  if (!s) return true;
  if (s.length > 254 || /[\r\n]/.test(s)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

export function validateAndNormalizeRegistrationPhoneCore(rawPhone: unknown): {
  valid: boolean;
  digits: string;
  normalized: string;
  error: string;
} {
  const raw = String(rawPhone ?? "").trim();
  if (!raw) {
    return {
      valid: false,
      digits: "",
      normalized: "",
      error: "Inserisci il numero di telefono/WhatsApp per continuare.",
    };
  }
  if (!/^[+\d\s().\-/]+$/.test(raw)) {
    return {
      valid: false,
      digits: "",
      normalized: "",
      error: "Inserisci un numero di telefono valido (es. 340 123 4567 oppure +39 340 123 4567).",
    };
  }
  let cleaned = raw.replace(/[\s().\-/]+/g, "");
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith("00")) {
    cleaned = cleaned.slice(2);
  }
  if (!/^\d+$/.test(cleaned) || /^0+$/.test(cleaned)) {
    return {
      valid: false,
      digits: "",
      normalized: "",
      error: "Inserisci un numero di telefono valido (es. 340 123 4567 oppure +39 340 123 4567).",
    };
  }
  let digits = cleaned;
  if (!digits.startsWith("39")) {
    const isItalianMobile = digits.startsWith("3") && digits.length >= 9 && digits.length <= 10;
    const isItalianLandline = digits.startsWith("0") && digits.length >= 6 && digits.length <= 11;
    if (isItalianMobile || isItalianLandline) {
      digits = `39${digits}`;
    }
  }
  if (digits.length < 9 || digits.length > 15) {
    return {
      valid: false,
      digits: "",
      normalized: "",
      error: "Inserisci un numero di telefono valido (es. 340 123 4567 oppure +39 340 123 4567).",
    };
  }
  return {
    valid: true,
    digits,
    normalized: `+${digits}`,
    error: "",
  };
}

export function isLikelyPecAddress(raw: unknown): boolean {
  const addr = String(raw ?? "").trim().toLowerCase();
  if (!addr || !addr.includes("@")) return false;
  const domain = addr.split("@").pop() || "";
  if (!domain) return false;
  return (
    domain === "pec.it" ||
    domain.startsWith("pec.") ||
    domain.includes(".pec.") ||
    domain.includes("arubapec") ||
    domain.includes("legalmail") ||
    domain.includes("postacert") ||
    domain.includes("telecompost") ||
    domain.includes("registerpec") ||
    domain.includes("sicurezzapostale") ||
    domain.includes("cert.legalmail") ||
    domain.includes("namirial") ||
    domain.includes("pec-email") ||
    domain.includes("actalis") ||
    domain.includes("postecert") ||
    domain.includes("mypec") ||
    domain.includes("gigapec") ||
    domain.includes("kpnqwest") ||
    domain.includes("infocert")
  );
}

export function normalizeCompanyEmailAndPec(
  rawEmail: unknown,
  rawPec: unknown,
  options: { autoClassifyFromEmail?: boolean } = {}
): { email: string; pec: string } {
  let email = String(rawEmail ?? "").trim().toLowerCase();
  let pec = String(rawPec ?? "").trim().toLowerCase();

  if (options.autoClassifyFromEmail !== false) {
    if (email && !pec && /[,\s;/]/.test(email) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      const tokens = email
        .split(/[,;/\s]+/)
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.includes("@"));
      const detectedPec = tokens.find((t) => isLikelyPecAddress(t)) || "";
      const detectedOrd = tokens.find((t) => !isLikelyPecAddress(t)) || "";
      if (detectedPec || detectedOrd) {
        email = detectedOrd;
        pec = detectedPec;
      }
    } else if (!pec && email && isLikelyPecAddress(email)) {
      pec = email;
      email = "";
    }
  }

  return { email, pec };
}

export function normalizeImportRow(table: AllowedImportTable, raw: Record<string, any>): Record<string, any> {
  const now = nowIsoCore();
  if (table === "aziende") {
    const id = String(raw.id || "").trim() || newUuidOrHex();
    const isVerified = normalizeBoolean(raw.is_verified ?? raw.verificato ?? raw.verificata ?? raw.verified, false);
    const isClaimed = normalizeBoolean(raw.is_claimed, Boolean(raw.owner_id));
    const planRaw = String(raw.plan || raw.piano || (normalizeBoolean(raw.is_premium, false) ? "pro" : "free"))
      .trim()
      .toLowerCase();
    const plan = planRaw === "pro" ? "pro" : "free";
    const isPremium = plan === "pro" && normalizeBoolean(raw.is_premium, true);
    const rawSuspended = normalizeBoolean(raw.suspended, false);
    const isActive = raw.attivo !== undefined ? normalizeBoolean(raw.attivo, !rawSuspended) : !rawSuspended;
    const isSuspended = !isActive;

    const location = normalizeGeoLocationPoint(
      raw.location,
      raw.lat ?? raw.latitude,
      raw.lng ?? raw.lon ?? raw.longitude
    );

    const nome = String(raw.nome || raw.name || "").trim();
    if (!nome) throw new Error("Ogni riga della tabella 'aziende' deve avere il campo 'nome'.");

    const { email, pec } = normalizeCompanyEmailAndPec(
      raw.email ?? raw.mail ?? raw.e_mail ?? raw.email_ordinaria ?? "",
      raw.pec ?? raw.email_pec ?? raw.pec_email ?? raw.posta_certificata ?? raw.posta_elettronica_certificata ?? "",
      { autoClassifyFromEmail: true }
    );
    if (!isValidOptionalEmailCore(email)) {
      throw new Error(`Email ordinaria non valida: "${email}".`);
    }
    if (!isValidOptionalEmailCore(pec)) {
      throw new Error(`Email PEC non valida: "${pec}".`);
    }

    return {
      id,
      owner_id: normalizeNullableId(raw.owner_id),
      nome,
      categorie: normalizeTextArray(raw.categorie ?? raw.categoria),
      sottocategorie: normalizeTextArray(raw.sottocategorie ?? raw.sottocategoria),
      zone: normalizeTextArray(raw.zone ?? raw.zona),
      piva: String(raw.piva || "").trim(),
      descrizione: String(raw.descrizione || "").trim(),
      telefono: String(raw.telefono || "").trim(),
      tipo_telefono: String(raw.tipo_telefono || "").trim(),
      email,
      pec,
      indirizzo: String(raw.indirizzo || "").trim(),
      indirizzo_2: String(raw.indirizzo_2 || "").trim(),
      indirizzo_3: String(raw.indirizzo_3 || "").trim(),
      sito: String(raw.sito || "").trim(),
      whatsapp: String(raw.whatsapp || "").trim(),
      logo_url: raw.logo_url || raw.logo ? String(raw.logo_url || raw.logo).trim() : null,
      foto: normalizeJsonb(raw.foto ?? raw.work_photos ?? raw.portfolio, [], "foto"),
      docs: normalizeJsonb(raw.docs, [], "array"),
      verified: isVerified,
      verificato: isVerified,
      verificata: isVerified,
      is_claimed: isClaimed,
      is_verified: isVerified,
      is_premium: isPremium,
      verification_status: String(raw.verification_status || (isVerified ? "verificata" : "pending")).trim(),
      plan,
      piano: plan,
      subscription_status: String(raw.subscription_status || (isPremium ? "active" : "none")).trim(),
      founder50: false,
      trial_used: normalizeBoolean(raw.trial_used, false),
      emergenze: normalizeBoolean(raw.emergenze, false),
      emergenze_weekend: normalizeBoolean(raw.emergenze_weekend, false),
      emergenze_notturno: normalizeBoolean(raw.emergenze_notturno, false),
      emergenze_telefono: String(raw.emergenze_telefono || "").trim(),
      location,
      rating: normalizeNumber(raw.rating, 0) ?? 0,
      recensioni_count: Math.max(0, Math.round(normalizeNumber(raw.recensioni_count ?? raw.recensioni, 0) ?? 0)),
      attivo: isActive,
      suspended: isSuspended,
      created_by_admin: true,
      created_at: raw.created_at ? String(raw.created_at).trim() : now,
    };
  }

  if (table === "mercatino") {
    const id = String(raw.id || "").trim() || newUuidOrHex();
    const titolo = String(raw.titolo || raw.title || "").trim();
    if (!titolo) throw new Error("Ogni riga della tabella 'mercatino' deve avere il campo 'titolo'.");
    const condRaw = String(raw.condizione ?? raw.stato_prodotto ?? "").trim().toLowerCase();
    const statoRaw = String(raw.stato || "").trim();
    const tipoRaw = String(raw.tipo || (condRaw ? (condRaw === "usato" ? "usato" : "nuovo") : "noleggio")).trim().toLowerCase();
    const tipo =
      tipoRaw === "noleggio"
        ? "noleggio"
        : tipoRaw === "nuovo" || condRaw === "nuovo" || statoRaw.toLowerCase() === "nuovo"
          ? "nuovo"
          : ["vendita", "usato", "marketplace"].includes(tipoRaw)
            ? "usato"
            : "noleggio";
    const isNoleggio = tipo === "noleggio";
    const condizione = isNoleggio ? null : tipo === "nuovo" ? "nuovo" : normalizeProductCondizione(raw.condizione ?? raw.stato, "usato");
    const pricing = normalizeNoleggioPricingCore({
      tipo,
      prezzo: raw.prezzo ?? raw.tariffa ?? raw.price,
      unita: raw.unita,
      unita_misura: raw.unita_misura,
      modalita_prezzo: raw.modalita_prezzo ?? raw.modalita,
      chiedi_info: raw.chiedi_info,
      iva_inclusa: raw.iva_inclusa,
    });
    const unita = pricing.unita;
    const stato = isNoleggio
      ? (statoRaw || null)
      : condizione === "nuovo"
        ? "Nuovo"
        : (statoRaw || "Buono");
    const defaultCat = isNoleggio ? "Edilizia" : "Vendita & Usato";
    const matchedNode = resolveProductCategoryNodeCore(
      raw.categoria || defaultCat,
      raw.sottocategoria || "",
      raw.categoria_slug || raw.slug || ""
    );
    const categoria = matchedNode ? matchedNode.root_nome : String(raw.categoria || defaultCat).trim();
    const sottocategoria = matchedNode
      ? (matchedNode.sub_path || (raw.sottocategoria ? String(raw.sottocategoria).trim() : null))
      : (raw.sottocategoria ? String(raw.sottocategoria).trim() : null);
    const categoria_slug = matchedNode
      ? matchedNode.slug
      : (raw.categoria_slug ? String(raw.categoria_slug).trim().toLowerCase() : null);
    const categoria_path = matchedNode
      ? matchedNode.path
      : (raw.categoria_path ? String(raw.categoria_path).trim() : null);
    const rawCatId = normalizeNumber(raw.categoria_id, null);
    const categoria_id = rawCatId !== null && Number.isInteger(rawCatId) ? rawCatId : null;
    const comune = String(raw.comune || raw.zona || "").trim();
    const zona = String(raw.zona || raw.comune || "").trim();
    const disponibile = normalizeBoolean(raw.disponibile ?? raw.attivo, true);
    const venduto = normalizeBoolean(raw.venduto, false);
    const rawWa = String(raw.telefono_whatsapp ?? raw.whatsapp ?? raw.contatto_telefono ?? raw.azienda_telefono ?? raw.telefono ?? "").trim();
    const rawTel = String(raw.azienda_telefono ?? raw.contatto_telefono ?? raw.telefono ?? rawWa).trim();
    const rawEmailContatto = String(raw.email_contatto ?? raw.email ?? raw.azienda_email ?? "").trim().toLowerCase();

    return {
      id,
      tipo,
      titolo,
      descrizione: String(raw.descrizione || "").trim(),
      categoria,
      sottocategoria,
      categoria_id,
      categoria_slug,
      categoria_path,
      comune,
      zona,
      prezzo: pricing.prezzo,
      unita,
      unita_misura: unita,
      modalita_prezzo: pricing.modalita_prezzo,
      chiedi_info: pricing.chiedi_info,
      iva_inclusa: pricing.iva_inclusa,
      stato,
      condizione,
      cauzione: normalizeNumber(raw.cauzione, null),
      disponibile,
      attivo: normalizeBoolean(raw.attivo ?? raw.disponibile, disponibile),
      venduto,
      azienda_id: normalizeNullableId(raw.azienda_id),
      azienda_nome: String(raw.azienda_nome || "").trim(),
      azienda_verified: normalizeBoolean(raw.azienda_verified, false),
      azienda_telefono: rawTel,
      contatto_telefono: String(raw.contatto_telefono || rawWa || rawTel).trim(),
      telefono_whatsapp: rawWa,
      email_contatto: rawEmailContatto,
      venditore_privato: normalizeBoolean(raw.venditore_privato, false),
      owner_id: normalizeNullableId(raw.owner_id),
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
    const rawNome = String(raw.nome || raw.first_name || "").trim();
    const rawCognome = String(raw.cognome || raw.last_name || "").trim();
    const rawFull = String(raw.full_name || raw.name || "").trim();
    const derivedParts = rawFull ? rawFull.split(/\s+/).filter(Boolean) : [];
    const nome = rawNome || derivedParts[0] || email.split("@")[0];
    const cognome = rawCognome || (derivedParts.length > 1 ? derivedParts.slice(1).join(" ") : "");
    const fullName = rawFull || `${nome} ${cognome}`.trim() || nome;
    const name = String(raw.name || fullName).trim();
    const roleRaw = String(raw.role || raw.ruolo || "privato").trim().toLowerCase();
    const role = ["privato", "azienda", "admin"].includes(roleRaw) ? roleRaw : "privato";
    const passwordHash = raw.password_hash
      ? String(raw.password_hash).trim()
      : raw.password
      ? hashPasswordCore(String(raw.password))
      : `!imported-${newUuidOrHex()}`;
    const isVerified = role === "privato" ? false : normalizeBoolean(raw.verified ?? raw.verificato, false);
    const isSuspended =
      role === "privato"
        ? false
        : normalizeBoolean(raw.suspended, false) ||
          (raw.attivo !== undefined ? !normalizeBoolean(raw.attivo, true) : false) ||
          (raw.active !== undefined ? !normalizeBoolean(raw.active, true) : false);

    return {
      id,
      email,
      password_hash: passwordHash,
      name,
      nome,
      cognome,
      full_name: fullName,
      role,
      telefono: String(raw.telefono || raw.phone || "").trim(),
      citta: String(raw.citta || raw.city || raw.comune || "").trim(),
      provincia: String(raw.provincia || raw.prov || "").trim().toUpperCase().slice(0, 10),
      cap: String(raw.cap || raw.postal_code || "").trim(),
      indirizzo: String(raw.indirizzo || raw.address || "").trim(),
      avatar_url: raw.avatar_url ? String(raw.avatar_url).trim() : null,
      verificato: isVerified,
      verified: isVerified,
      attivo: !isSuspended,
      active: !isSuspended,
      suspended: isSuspended,
      note_admin: String(raw.note_admin || raw.note || "").trim(),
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
    const parsedVoto = parseReviewRatingValue(
      raw.voto ?? raw.rating ?? raw.stelle ?? raw.punteggio ?? raw.stars
    );
    if (parsedVoto === null) {
      throw new Error("Ogni recensione deve avere un voto valido da 1 a 5 stelle (campo 'voto' o 'rating').");
    }
    return {
      id,
      richiesta_id: normalizeNullableId(raw.richiesta_id),
      azienda_id: aziendaId,
      client_id: normalizeNullableId(raw.client_id),
      client_name: String(raw.client_name || raw.author_name || raw.autore || "Cliente").trim(),
      voto: parsedVoto,
      commento: String(raw.commento || raw.comment || "").trim(),
      created_at: raw.created_at ? String(raw.created_at).trim() : now,
    };
  }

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
    owner_id: normalizeNullableId(raw.owner_id),
    created_at: raw.created_at ? String(raw.created_at).trim() : now,
  };
}

export function buildImportStatement(
  table: AllowedImportTable,
  row: Record<string, any>,
  mode: "upsert" | "skip" = "upsert",
  schemaMeta?: NeonSchemaMeta | null
): { text: string; params: any[] } {
  if (table === "aziende") {
    const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", row.categorie || []);
    const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", row.sottocategorie || []);
    const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", row.zone || []);
    const azIdVal = adaptIdForColumn(schemaMeta, "aziende", "id", row.id, { allowNull: false, generateIfEmpty: true });
    const azOwnerVal = adaptIdForColumn(schemaMeta, "aziende", "owner_id", row.owner_id, { allowNull: true });
    const conflictSql =
      mode === "upsert"
        ? `ON CONFLICT (id) DO UPDATE SET
             owner_id = COALESCE(EXCLUDED.owner_id, aziende.owner_id),
             nome = EXCLUDED.nome,
             categorie = EXCLUDED.categorie,
             sottocategorie = EXCLUDED.sottocategorie,
             zone = EXCLUDED.zone,
             piva = EXCLUDED.piva,
             descrizione = EXCLUDED.descrizione,
             telefono = EXCLUDED.telefono,
             tipo_telefono = EXCLUDED.tipo_telefono,
             email = EXCLUDED.email,
             pec = EXCLUDED.pec,
             indirizzo = EXCLUDED.indirizzo,
             indirizzo_2 = EXCLUDED.indirizzo_2,
             indirizzo_3 = EXCLUDED.indirizzo_3,
             sito = EXCLUDED.sito,
             whatsapp = EXCLUDED.whatsapp,
             logo_url = COALESCE(EXCLUDED.logo_url, aziende.logo_url),
             foto = EXCLUDED.foto,
             docs = EXCLUDED.docs,
             verified = EXCLUDED.verified,
             verificato = EXCLUDED.verificato,
             verificata = EXCLUDED.verificata,
             is_claimed = EXCLUDED.is_claimed,
             is_verified = EXCLUDED.is_verified,
             is_premium = EXCLUDED.is_premium,
             verification_status = EXCLUDED.verification_status,
             plan = EXCLUDED.plan,
             piano = EXCLUDED.piano,
             subscription_status = EXCLUDED.subscription_status,
             attivo = EXCLUDED.attivo,
             suspended = EXCLUDED.suspended,
             emergenze = EXCLUDED.emergenze,
             emergenze_weekend = EXCLUDED.emergenze_weekend,
             emergenze_notturno = EXCLUDED.emergenze_notturno,
             emergenze_telefono = EXCLUDED.emergenze_telefono,
             location = COALESCE(EXCLUDED.location, aziende.location),
             rating = EXCLUDED.rating,
             recensioni_count = EXCLUDED.recensioni_count`
        : `ON CONFLICT (id) DO NOTHING`;

    return {
      text: `INSERT INTO aziende (
         id, owner_id, nome, categorie, sottocategorie, zone, piva, descrizione, telefono, tipo_telefono,
         email, pec, indirizzo, indirizzo_2, indirizzo_3, sito, whatsapp, logo_url, foto, docs,
         verified, verificato, verificata, is_claimed, is_verified, is_premium, verification_status,
         plan, piano, subscription_status, founder50, trial_used,
         emergenze, emergenze_weekend, emergenze_notturno, emergenze_telefono,
         location, rating, recensioni_count, attivo, suspended, created_by_admin, created_at
       ) VALUES (
         $1, $2, $3, $4${catParam.cast}, $5${subcatParam.cast}, $6${zoneParam.cast}, $7, $8, $9, $10,
         $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb, $20::jsonb,
         $21, $22, $23, $24, $25, $26, $27,
         $28, $29, $30, $31, $32,
         $33, $34, $35, $36,
         $37::jsonb, $38, $39, $40, $41, $42, $43::timestamptz
       ) ${conflictSql}`,
      params: [
        azIdVal,
        azOwnerVal,
        row.nome,
        catParam.value,
        subcatParam.value,
        zoneParam.value,
        row.piva,
        row.descrizione,
        row.telefono,
        row.tipo_telefono,
        row.email || "",
        row.pec || "",
        row.indirizzo,
        row.indirizzo_2 || "",
        row.indirizzo_3 || "",
        row.sito,
        row.whatsapp,
        row.logo_url,
        JSON.stringify(row.foto),
        JSON.stringify(row.docs),
        row.verified,
        row.verificato,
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
        row.attivo,
        row.suspended,
        row.created_by_admin,
        row.created_at,
      ],
    };
  }

  if (table === "mercatino") {
    const mercIdVal = adaptIdForColumn(schemaMeta, "mercatino", "id", row.id, { allowNull: false, generateIfEmpty: true });
    const mercAzIdVal = adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", row.azienda_id, { allowNull: true });
    const mercOwnerVal = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", row.owner_id, { allowNull: true });
    const conflictSql =
      mode === "upsert"
        ? `ON CONFLICT (id) DO UPDATE SET
             tipo = EXCLUDED.tipo,
             titolo = EXCLUDED.titolo,
             descrizione = EXCLUDED.descrizione,
             categoria = EXCLUDED.categoria,
             sottocategoria = EXCLUDED.sottocategoria,
             categoria_id = COALESCE(EXCLUDED.categoria_id, mercatino.categoria_id),
             categoria_slug = COALESCE(EXCLUDED.categoria_slug, mercatino.categoria_slug),
             categoria_path = COALESCE(EXCLUDED.categoria_path, mercatino.categoria_path),
             comune = EXCLUDED.comune,
             zona = EXCLUDED.zona,
             prezzo = EXCLUDED.prezzo,
             unita = EXCLUDED.unita,
             unita_misura = EXCLUDED.unita_misura,
             modalita_prezzo = EXCLUDED.modalita_prezzo,
             chiedi_info = EXCLUDED.chiedi_info,
             iva_inclusa = EXCLUDED.iva_inclusa,
             stato = EXCLUDED.stato,
             condizione = EXCLUDED.condizione,
             cauzione = EXCLUDED.cauzione,
             disponibile = EXCLUDED.disponibile,
             attivo = EXCLUDED.attivo,
             venduto = EXCLUDED.venduto,
             azienda_id = EXCLUDED.azienda_id,
             azienda_nome = EXCLUDED.azienda_nome,
             azienda_verified = EXCLUDED.azienda_verified,
             azienda_telefono = EXCLUDED.azienda_telefono,
             contatto_telefono = EXCLUDED.contatto_telefono,
             telefono_whatsapp = EXCLUDED.telefono_whatsapp,
             email_contatto = EXCLUDED.email_contatto,
             venditore_privato = EXCLUDED.venditore_privato,
             owner_id = EXCLUDED.owner_id,
             immagine_url = COALESCE(EXCLUDED.immagine_url, mercatino.immagine_url),
             foto = EXCLUDED.foto,
             rating = EXCLUDED.rating,
             recensioni = EXCLUDED.recensioni`
        : `ON CONFLICT (id) DO NOTHING`;

    return {
      text: `INSERT INTO mercatino (
         id, tipo, titolo, descrizione, categoria, sottocategoria,
         categoria_id, categoria_slug, categoria_path, comune, zona,
         prezzo, unita, unita_misura, modalita_prezzo, chiedi_info, iva_inclusa,
         stato, condizione, cauzione, disponibile, attivo, venduto,
         azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono,
         telefono_whatsapp, email_contatto,
         venditore_privato, owner_id, immagine_url, foto, rating, recensioni,
         created_by_admin, created_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11,
         $12, $13, $14, $15, $16, $17,
         $18, $19, $20, $21, $22, $23,
         $24, $25, $26, $27, $28,
         $29, $30,
         $31, $32, $33, $34::jsonb, $35, $36,
         $37, $38::timestamptz
       ) ${conflictSql}`,
      params: [
        mercIdVal,
        row.tipo,
        row.titolo,
        row.descrizione,
        row.categoria,
        row.sottocategoria,
        row.categoria_id ?? null,
        row.categoria_slug ?? null,
        row.categoria_path ?? null,
        row.comune,
        row.zona,
        row.prezzo ?? null,
        row.unita,
        row.unita_misura,
        row.modalita_prezzo || (row.chiedi_info ? "chiedi_info" : row.tipo === "noleggio" ? "giorno" : "fisso"),
        Boolean(row.chiedi_info),
        normalizeIvaInclusaCore(row.iva_inclusa, false),
        row.stato,
        row.condizione ?? null,
        row.cauzione,
        row.disponibile,
        row.attivo,
        row.venduto,
        mercAzIdVal,
        row.azienda_nome,
        row.azienda_verified,
        row.azienda_telefono,
        row.contatto_telefono,
        row.telefono_whatsapp || "",
        row.email_contatto || "",
        row.venditore_privato,
        mercOwnerVal,
        row.immagine_url,
        JSON.stringify(row.foto),
        row.rating,
        row.recensioni,
        row.created_by_admin,
        row.created_at,
      ],
    };
  }

  if (table === "profili") {
    const profIdVal = adaptIdForColumn(schemaMeta, "profili", "id", row.id, { allowNull: false, generateIfEmpty: true });
    const conflictSql =
      mode === "upsert"
        ? `ON CONFLICT (id) DO UPDATE SET
             email = EXCLUDED.email,
             name = EXCLUDED.name,
             nome = EXCLUDED.nome,
             cognome = EXCLUDED.cognome,
             full_name = EXCLUDED.full_name,
             role = EXCLUDED.role,
             telefono = EXCLUDED.telefono,
             citta = EXCLUDED.citta,
             provincia = EXCLUDED.provincia,
             cap = EXCLUDED.cap,
             indirizzo = EXCLUDED.indirizzo,
             avatar_url = COALESCE(EXCLUDED.avatar_url, profili.avatar_url),
             verificato = EXCLUDED.verificato,
             verified = EXCLUDED.verified,
             attivo = EXCLUDED.attivo,
             active = EXCLUDED.active,
             suspended = EXCLUDED.suspended,
             note_admin = EXCLUDED.note_admin`
        : `ON CONFLICT DO NOTHING`;

    return {
      text: `INSERT INTO profili (
         id, email, password_hash, name, nome, cognome, full_name, role, telefono,
         citta, provincia, cap, indirizzo, avatar_url, verificato, verified,
         attivo, active, suspended, note_admin, created_at
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9,
         $10, $11, $12, $13, $14, $15, $16,
         $17, $18, $19, $20, $21::timestamptz
       )
       ${conflictSql}`,
      params: [
        profIdVal,
        row.email,
        row.password_hash,
        row.name,
        row.nome || "",
        row.cognome || "",
        row.full_name || row.name,
        row.role,
        row.telefono,
        row.citta || "",
        row.provincia || "",
        row.cap || "",
        row.indirizzo || "",
        row.avatar_url,
        Boolean(row.verificato),
        Boolean(row.verified),
        row.attivo !== false,
        row.active !== false,
        Boolean(row.suspended),
        row.note_admin || "",
        row.created_at,
      ],
    };
  }

  if (table === "statistiche_sito") {
    const conflictSql =
      mode === "upsert"
        ? `ON CONFLICT (id) DO UPDATE SET
             count = EXCLUDED.count,
             metadata = EXCLUDED.metadata,
             updated_at = EXCLUDED.updated_at`
        : `ON CONFLICT (id) DO NOTHING`;

    return {
      text: `INSERT INTO statistiche_sito (id, count, metadata, updated_at)
       VALUES ($1, $2, $3::jsonb, $4::timestamptz)
       ${conflictSql}`,
      params: [row.id, row.count, JSON.stringify(row.metadata), row.updated_at],
    };
  }

  if (table === "recensioni") {
    const recIdVal = adaptIdForColumn(schemaMeta, "recensioni", "id", row.id, { allowNull: false, generateIfEmpty: true });
    const recRichVal = adaptIdForColumn(schemaMeta, "recensioni", "richiesta_id", row.richiesta_id, { allowNull: true });
    const recAzVal = adaptIdForColumn(schemaMeta, "recensioni", "azienda_id", row.azienda_id, { allowNull: false });
    const recClientVal = adaptIdForColumn(schemaMeta, "recensioni", "client_id", row.client_id, { allowNull: true });
    const conflictSql =
      mode === "upsert"
        ? `ON CONFLICT (id) DO UPDATE SET
             voto = EXCLUDED.voto,
             commento = EXCLUDED.commento,
             client_name = EXCLUDED.client_name`
        : `ON CONFLICT (id) DO NOTHING`;

    return {
      text: `INSERT INTO recensioni (id, richiesta_id, azienda_id, client_id, client_name, voto, commento, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)
       ${conflictSql}`,
      params: [
        recIdVal,
        recRichVal,
        recAzVal,
        recClientVal,
        row.client_name,
        row.voto,
        row.commento,
        row.created_at,
      ],
    };
  }

  const jobIdVal = adaptIdForColumn(schemaMeta, "offerte_lavoro", "id", row.id, { allowNull: false, generateIfEmpty: true });
  const jobAzVal = adaptIdForColumn(schemaMeta, "offerte_lavoro", "azienda_id", row.azienda_id, { allowNull: false });
  const jobOwnerVal = adaptIdForColumn(schemaMeta, "offerte_lavoro", "owner_id", row.owner_id, { allowNull: true });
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

  return {
    text: `INSERT INTO offerte_lavoro (
       id, titolo, descrizione, zona, tipo_contratto, retribuzione,
       contatto_email, contatto_telefono, in_evidenza, attivo,
       azienda_id, azienda_nome, azienda_verified, owner_id, created_at
     ) VALUES (
       $1, $2, $3, $4, $5, $6,
       $7, $8, $9, $10,
       $11, $12, $13, $14, $15::timestamptz
     ) ${conflictSql}`,
    params: [
      jobIdVal,
      row.titolo,
      row.descrizione,
      row.zona,
      row.tipo_contratto,
      row.retribuzione,
      row.contatto_email,
      row.contatto_telefono,
      row.in_evidenza,
      row.attivo,
      jobAzVal,
      row.azienda_nome,
      row.azienda_verified,
      jobOwnerVal,
      row.created_at,
    ],
  };
}

export interface AdminNewCompanyWhatsAppPayload {
  id: string;
  nome: string;
  piva?: string | null;
  citta?: string | null;
  provincia?: string | null;
  zone?: string[] | string | null;
  indirizzo?: string | null;
  categorie?: string[] | string | null;
  source?: "register" | "admin_create" | "admin_import";
}

export interface AdminWhatsAppNotifyResult {
  ok: boolean;
  skipped?: boolean;
  status?: number;
  provider?: "meta_cloud" | "webhook";
  reason?: string;
}

const PRIVATE_OR_LOOPBACK_HOST_RE =
  /^(?:localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|::1|169\.254\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[0-1])\.\d+\.\d+)$/i;

function isSafeOutboundWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.replace(/^\[|\]$/g, "");
    if (!host || PRIVATE_OR_LOOPBACK_HOST_RE.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

function normalizeWaPhoneDigits(raw: string): string {
  const digits = String(raw || "").replace(/\D+/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.length === 10 && digits.startsWith("3")) return `39${digits}`;
  return digits;
}

function maskPhoneForLog(digits: string): string {
  if (!digits || digits.length < 4) return "***";
  return `***${digits.slice(-4)}`;
}

function formatLocationSummaryForWa(payload: AdminNewCompanyWhatsAppPayload): string {
  const city = String(payload.citta || "").trim();
  const prov = String(payload.provincia || "").trim().toUpperCase();
  if (city && prov) return `${city} (${prov})`;
  if (city) return city;
  const zones = Array.isArray(payload.zone)
    ? payload.zone.map((z) => String(z || "").trim()).filter(Boolean)
    : typeof payload.zone === "string"
      ? payload.zone.split(",").map((z) => z.trim()).filter(Boolean)
      : [];
  const addr = String(payload.indirizzo || "").trim();
  if (zones.length > 0) return prov ? `${zones[0]} (${prov})` : zones[0];
  if (addr) return addr.slice(0, 80);
  return "Non indicata";
}

function formatCategoriesSummaryForWa(raw: string[] | string | null | undefined): string {
  const list = Array.isArray(raw)
    ? raw.map((c) => String(c || "").trim()).filter(Boolean)
    : typeof raw === "string"
      ? raw.split(",").map((c) => c.trim()).filter(Boolean)
      : [];
  if (list.length === 0) return "Non indicata";
  return list.slice(0, 3).join(", ");
}

export function buildAdminNewCompanyWhatsAppMessage(payload: AdminNewCompanyWhatsAppPayload): {
  text: string;
  companyUrl: string;
} {
  const baseUrl = serverEnv.publicAppUrl.replace(/\/+$/, "");
  const cleanId = String(payload.id || "").trim();
  const companyUrl = cleanId ? `${baseUrl}/aziende/${encodeURIComponent(cleanId)}` : baseUrl;
  const sourceLabel =
    payload.source === "admin_import"
      ? "importata da admin"
      : payload.source === "admin_create"
        ? "creata da admin"
        : "registrata";
  const lines = [
    `Nuova azienda ${sourceLabel} su CasaLavoroPRO`,
    `Nome: ${String(payload.nome || "Senza nome").trim()}`,
  ];
  const cleanPiva = String(payload.piva || "").trim();
  if (cleanPiva) lines.push(`P.IVA: ${cleanPiva}`);
  lines.push(`Citta/Prov: ${formatLocationSummaryForWa(payload)}`);
  lines.push(`Categoria: ${formatCategoriesSummaryForWa(payload.categorie)}`);
  if (cleanId) lines.push(`ID: ${cleanId}`);
  lines.push(`Scheda: ${companyUrl}`);
  return { text: lines.join("\n"), companyUrl };
}

/**
 * Invia una notifica WhatsApp non bloccante all'admin alla creazione/registrazione di una nuova azienda.
 * Supporta:
 * - Meta WhatsApp Cloud API (WHATSAPP_PHONE_NUMBER_ID + WHATSAPP_API_TOKEN + ADMIN_WHATSAPP_PHONE)
 * - Webhook / provider HTTP generico (WHATSAPP_API_URL + opzionale WHATSAPP_API_TOKEN + ADMIN_WHATSAPP_PHONE)
 * Non lancia mai eccezioni e non logga mai segreti o numeri completi.
 */
export async function notifyAdminNewCompanyWhatsApp(
  payload: AdminNewCompanyWhatsAppPayload
): Promise<AdminWhatsAppNotifyResult> {
  const toDigits = normalizeWaPhoneDigits(serverEnv.adminWhatsappPhone);
  const webhookUrl = String(serverEnv.whatsappApiUrl || "").trim();
  const token = String(serverEnv.whatsappApiToken || "").trim();
  const phoneNumberId = String(serverEnv.whatsappPhoneNumberId || "").trim();

  if (!toDigits || (!webhookUrl && !(phoneNumberId && token))) {
    return { ok: false, skipped: true, reason: "not_configured" };
  }

  const { text, companyUrl } = buildAdminNewCompanyWhatsAppMessage(payload);
  const maskedTo = maskPhoneForLog(toDigits);
  const useMetaCloud = !webhookUrl && Boolean(phoneNumberId && token);
  const targetUrl = useMetaCloud
    ? `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`
    : webhookUrl;

  if (!isSafeOutboundWebhookUrl(targetUrl)) {
    console.warn("[whatsapp-admin] URL provider rifiutato (non sicuro o non valido)");
    return { ok: false, skipped: true, reason: "invalid_provider_url" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const body = useMetaCloud
      ? {
          messaging_product: "whatsapp",
          to: toDigits,
          type: "text",
          text: { body: text, preview_url: false },
        }
      : {
          to: toDigits,
          phone: toDigits,
          message: text,
          text,
          company_id: String(payload.id || "").trim(),
          company_name: String(payload.nome || "").trim(),
          company_url: companyUrl,
          source: payload.source || "register",
        };

    const res = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      console.warn(
        `[whatsapp-admin] invio fallito (provider=${useMetaCloud ? "meta_cloud" : "webhook"} to=${maskedTo} status=${res.status})`
      );
      return {
        ok: false,
        status: res.status,
        provider: useMetaCloud ? "meta_cloud" : "webhook",
        reason: `http_${res.status}`,
      };
    }

    console.info(
      `[whatsapp-admin] notifica inviata (provider=${useMetaCloud ? "meta_cloud" : "webhook"} to=${maskedTo} companyId=${String(payload.id || "").slice(0, 12)})`
    );
    return {
      ok: true,
      status: res.status,
      provider: useMetaCloud ? "meta_cloud" : "webhook",
    };
  } catch (err: any) {
    const reason = err?.name === "AbortError" ? "timeout" : "network_error";
    console.warn(
      `[whatsapp-admin] errore non bloccante (provider=${useMetaCloud ? "meta_cloud" : "webhook"} to=${maskedTo} reason=${reason})`
    );
    return {
      ok: false,
      provider: useMetaCloud ? "meta_cloud" : "webhook",
      reason,
    };
  } finally {
    clearTimeout(timer);
  }
}

export type ShopVendorType = "privato" | "artigiano";
export type ProductDeliveryMode = "ritiro" | "spedizione" | "entrambi";

export function slugifyNegozioName(raw: unknown): string {
  const base = String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
  return base || "negozio";
}

export function normalizeTipoVenditoreCore(raw: unknown): ShopVendorType {
  const clean = String(raw || "").trim().toLowerCase();
  if (clean === "artigiano" || clean === "artisan" || clean === "artesano" || clean === "handwerker" || clean === "artesao") {
    return "artigiano";
  }
  return "privato";
}

export function normalizeConsegnaCore(raw: unknown): ProductDeliveryMode {
  const clean = String(raw || "").trim().toLowerCase();
  if (clean === "spedizione" || clean === "shipping") return "spedizione";
  if (clean === "entrambi" || clean === "ritiro_spedizione" || clean === "both") return "entrambi";
  return "ritiro";
}

export function normalizeQuantitaCore(raw: unknown, fallback = 1): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(9999, n);
}

export function sanitizeShopLogoUrlCore(raw: unknown): string | null {
  const str = String(raw || "").trim();
  if (!str) return null;
  if (str.startsWith("/api/files/")) return str;
  if (str.startsWith("/")) return str.startsWith("//") ? null : str;
  if (/^https?:\/\//i.test(str)) return str;
  return null;
}

export function normalizeOptionalAziendaIdCore(raw: unknown): { ok: boolean; value: string } {
  const str = String(raw || "").trim();
  if (!str) return { ok: true, value: "" };
  let candidate = str;
  const pathMatch = str.match(/\/aziende?\/([a-zA-Z0-9_-]{3,80})(?:[/?#]|$)/i);
  if (pathMatch?.[1]) {
    candidate = pathMatch[1];
  } else if (/[:/\s?#]/.test(str)) {
    return { ok: false, value: "" };
  }
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(candidate)) {
    return { ok: false, value: "" };
  }
  return { ok: true, value: candidate };
}

export function mapNegozioRow(r: any, includeOwner = false) {
  if (!r) return null;
  const aziendaNorm = normalizeOptionalAziendaIdCore(r.azienda_id);
  const out: any = {
    id: String(r.id),
    slug: String(r.slug || ""),
    nome: String(r.nome || ""),
    bio: String(r.bio || ""),
    logo_url: sanitizeShopLogoUrlCore(r.logo_url),
    citta: String(r.citta || ""),
    provincia: String(r.provincia || ""),
    tipo_venditore: normalizeTipoVenditoreCore(r.tipo_venditore),
    telefono: String(r.telefono || ""),
    email_contatto: String(r.email_contatto || ""),
    attivo: r.attivo !== false,
    ritiro_mano: r.ritiro_mano !== false,
    spedizione: Boolean(r.spedizione),
    ragione_sociale: String(r.ragione_sociale || ""),
    azienda_id: aziendaNorm.ok ? aziendaNorm.value : "",
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIsoCore()),
    updated_at: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || nowIsoCore()),
  };
  if (includeOwner) {
    out.owner_id = String(r.owner_id || "");
  }
  return out;
}
export const QUOTES_DASHBOARD_LINK = "/dashboard/richieste";

export function parseZonaComuneProvinciaCore(
  zonaRaw: unknown,
  comuneRaw?: unknown,
  provinciaRaw?: unknown
): { comune: string; provincia: string; zona: string } {
  const zona = String(zonaRaw ?? "").trim();
  const explicitComune = String(comuneRaw ?? "").trim();
  const explicitProvincia = String(provinciaRaw ?? "").trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

  if (explicitComune || explicitProvincia) {
    return {
      comune: explicitComune || zona,
      provincia: explicitProvincia,
      zona: zona || [explicitComune, explicitProvincia].filter(Boolean).join(" "),
    };
  }

  // Es. "Milano (MI)", "Milano, MI", "Milano - MI", "Milano MI"
  const matchParen = zona.match(/^(.+?)\s*\(\s*([A-Za-z]{2})\s*\)\s*$/);
  if (matchParen) {
    return {
      comune: matchParen[1].trim(),
      provincia: matchParen[2].toUpperCase(),
      zona,
    };
  }
  const matchSep = zona.match(/^(.+?)\s*[,-]\s*([A-Za-z]{2})\s*$/);
  if (matchSep) {
    return {
      comune: matchSep[1].trim(),
      provincia: matchSep[2].toUpperCase(),
      zona,
    };
  }
  const matchSpace = zona.match(/^(.+?)\s+([A-Z]{2})$/);
  if (matchSpace) {
    return {
      comune: matchSpace[1].trim(),
      provincia: matchSpace[2].toUpperCase(),
      zona,
    };
  }
  return { comune: zona, provincia: "", zona };
}

export function parseOptionalBudgetTotalCore(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 && raw < 100000000 ? Math.round(raw * 100) / 100 : null;
  }
  const s = String(raw).trim();
  if (!s) return null;
  // Rimuovi simbolo valuta e parola euro/eur
  const cleaned = s
    .replace(/€|euro?\b/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return null;
  // Escludi intervalli o espressioni non numeriche (es. "500-1000", "1000/1500", "da definire")
  if (!/^\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?$|^\d+(?:[.,]\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  let normalized = cleaned;
  const hasDot = normalized.includes(".");
  const hasComma = normalized.includes(",");
  if (hasDot && hasComma) {
    if (normalized.lastIndexOf(",") > normalized.lastIndexOf(".")) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  } else if (hasComma) {
    normalized = /,\d{1,2}$/.test(normalized)
      ? normalized.replace(",", ".")
      : normalized.replace(/,/g, "");
  } else if (hasDot && /\.\d{3}$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0 || num >= 100000000) return null;
  return Math.round(num * 100) / 100;
}

export interface PreventivoRichiestaInput {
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
}

export function buildPreventivoFromRichiestaCore(input: PreventivoRichiestaInput) {
  const titolo = String(input.titolo ?? "").trim();
  const clientName = String(input.client_name ?? "").trim();
  const loc = parseZonaComuneProvinciaCore(input.zona, input.comune, input.provincia);
  const oggetto =
    titolo ||
    `${clientName || "Cliente"} cerca: ${String(input.categoria || "Intervento").trim()}${
      loc.comune ? ` (${loc.comune})` : ""
    }`;
  const rawUserId = String(input.utente_id ?? "").trim();
  const clienteId = isValidUuid(rawUserId) ? rawUserId : null;
  const rawAzId = String(input.azienda_id ?? "").trim();
  const aziendaId = rawAzId || null;
  const budgetStr = input.budget === null || input.budget === undefined ? "" : String(input.budget).trim();
  const totale = parseOptionalBudgetTotalCore(input.budget);
  const fotoArr = Array.isArray(input.foto) ? input.foto : [];

  return {
    oggetto: oggetto.slice(0, 240),
    cliente_id: clienteId,
    azienda_id: aziendaId,
    dettagli: {
      ...(input.richiesta_id ? { richiesta_id: String(input.richiesta_id) } : {}),
      categoria: String(input.categoria ?? "").trim(),
      sottocategoria: String(input.sottocategoria ?? "").trim(),
      comune: loc.comune,
      provincia: loc.provincia,
      zona: loc.zona,
      budget: budgetStr,
      client_name: clientName,
      descrizione: String(input.descrizione ?? "").trim(),
      foto: fotoArr,
    },
    totale,
    stato: "richiesta" as const,
  };
}

export function getNotificationDedupeModeCore(titolo: string): "permanent" | "by_text" | null {
  const key = String(titolo || "").trim().toLowerCase();
  if (key === "benvenuto su casalavoropro") return "permanent";
  if (
    key === "nuova richiesta di preventivo" ||
    key === "richiesta urgente di preventivo" ||
    key === "nuovo preventivo ricevuto" ||
    key === "nuovo messaggio dal cliente" ||
    key === "nuovo messaggio dall'azienda" ||
    key.startsWith("nuovo messaggio da ")
  ) {
    return "by_text";
  }
  return null;
}

const BROAD_ZONE_MARKERS = new Set([
  "tutta italia",
  "italia",
  "nazionale",
  "ovunque",
  "tutte",
  "all",
  "italy",
]);

const ZONE_STOP_WORDS = new Set([
  "via",
  "viale",
  "corso",
  "piazza",
  "piazzale",
  "largo",
  "vicolo",
  "strada",
  "localita",
  "loc",
  "frazione",
  "fraz",
  "zona",
  "provincia",
  "comune",
  "citta",
  "regione",
  "italia",
  "italy",
  "n",
  "nr",
  "snc",
]);

function normalizeZoneTextCore(raw: unknown): string {
  return String(raw ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractZoneStringsFromLocationCore(location: unknown): string[] {
  if (!location) return [];
  if (typeof location === "string") {
    const trimmed = location.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return extractZoneStringsFromLocationCore(JSON.parse(trimmed));
      } catch {
        return [trimmed];
      }
    }
    return [trimmed];
  }
  if (typeof location !== "object" || Array.isArray(location)) return [];
  const obj = location as Record<string, unknown>;
  const out: string[] = [];
  for (const key of ["citta", "comune", "provincia", "zona", "zone", "indirizzo", "address", "display_name", "label", "city", "town", "county", "state", "region"]) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) {
      out.push(val.trim());
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === "string" && item.trim()) out.push(item.trim());
      }
    }
  }
  return out;
}

export function matchesAziendaZoneCore(
  az: { zone?: unknown; indirizzo?: unknown; indirizzo_2?: unknown; indirizzo_3?: unknown; location?: unknown },
  reqZonaRaw: unknown
): boolean {
  const reqZona = String(reqZonaRaw ?? "").trim();
  if (!reqZona) return true;

  const azZonesArr = normalizeTextArray(az?.zone);
  const rawSources = [
    ...azZonesArr,
    String(az?.indirizzo ?? "").trim(),
    String(az?.indirizzo_2 ?? "").trim(),
    String(az?.indirizzo_3 ?? "").trim(),
    ...extractZoneStringsFromLocationCore(az?.location),
  ].filter(Boolean);

  const normalizedSources = rawSources
    .map((s) => normalizeZoneTextCore(s))
    .filter(Boolean);

  // Se l'azienda non ha configurato zone/indirizzo/location testuali, non nascondere richieste utili.
  if (normalizedSources.length === 0) return true;

  // Se l'azienda copre tutta Italia, mostra tutte le richieste.
  for (const src of normalizedSources) {
    if (BROAD_ZONE_MARKERS.has(src)) return true;
  }

  const parsedReq = parseZonaComuneProvinciaCore(reqZona);
  const reqNormFull = normalizeZoneTextCore(reqZona);
  const reqComuneNorm = normalizeZoneTextCore(parsedReq.comune);
  const reqProvNorm = normalizeZoneTextCore(parsedReq.provincia);

  if (reqProvNorm.length === 2) {
    const provRe = new RegExp(`\\b${reqProvNorm}\\b`);
    if (normalizedSources.some((src) => provRe.test(src))) return true;
  }

  const reqTokens = Array.from(
    new Set(
      `${reqComuneNorm} ${reqNormFull}`
        .split(" ")
        .filter((tok) => tok.length >= 3 && !/^\d+$/.test(tok) && !ZONE_STOP_WORDS.has(tok))
    )
  );

  if (reqComuneNorm.length >= 3 && normalizedSources.some((src) => src.includes(reqComuneNorm))) {
    return true;
  }

  for (const tok of reqTokens) {
    const tokRe = new RegExp(`\\b${tok}\\b`);
    if (normalizedSources.some((src) => tokRe.test(src) || (tok.length >= 5 && src.includes(tok)))) {
      return true;
    }
  }

  return false;
}

