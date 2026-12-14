import { GoogleGenAI, Type } from "@google/genai";
import { serverEnv } from "./env.ts";
import { CATEGORIE_ANNUNCI_CORE } from "./neon-core.ts";

const GEMINI_VISION_MODEL = "gemini-4-hydrogen";

function getGeminiClient(): GoogleGenAI {
  const apiKey = serverEnv.geminiApiKey;
  if (!apiKey) {
    throw new Error("Servizio AI non configurato: verifica la chiave API nel pannello Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export function bytesToBase64(input: ArrayBuffer | Uint8Array): string {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function formatGeminiErrorMessage(err: any): string {
  const msg = String(err?.message || err || "");
  if (msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID") || msg.includes("403")) {
    return "Chiave API Gemini non valida o mancante. Controlla il pannello Settings > Secrets.";
  }
  if (msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429")) {
    return "Quota AI esaurita temporaneamente. Riprova tra qualche istante o verifica il piano in Settings > Secrets.";
  }
  return msg || "Analisi AI non riuscita, riprova più tardi.";
}

function parseJsonSafe(rawText: string | undefined): Record<string, any> {
  let t = (rawText || "").trim();
  if (t.startsWith("```")) {
    const parts = t.split("```");
    t = parts[1] || t;
    if (t.trimStart().startsWith("json")) {
      t = t.trimStart().slice(4);
    }
  }
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    t = t.slice(start, end + 1);
  }
  return JSON.parse(t);
}

function stripDecorations(text: unknown, preserveParagraphs = false): string {
  const cleaned = String(text || "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\u2600-\u27BF]/g, "")
    .replace(/[•▪▫◆◇✦★☆►▸→⇒✔✓✖✕]/g, "")
    .replace(/\r\n/g, "\n");

  if (!preserveParagraphs) {
    return cleaned.replace(/\s+/g, " ").trim();
  }

  return cleaned
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t\n]+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 3)
    .join("\n\n");
}

function matchSiteCategory(rawCategory: unknown): string {
  const categories = Object.keys(CATEGORIE_ANNUNCI_CORE);
  const target = String(rawCategory || "").trim().toLowerCase();
  if (!target) return "Edilizia";

  const exact = categories.find((c) => c.toLowerCase() === target);
  if (exact) return exact;

  const synonymMap: Array<[RegExp, string]> = [
    [/moviment|piattaform|trabattell|transpallet|carrell.*elevat|escavat|miniescavat|minipal|dumper|argan|paranc|ramp/, "Movimentazione"],
    [/giardin|motoseg|potator|biotritur|cippat|rasaerba|trattorin|decespugliat|tagliasiep|soffiat|trivell|motozapp|sement|terricc|irrigaz/, "Giardinaggio"],
    [/climat|riscaldat|aria calda|condizionat|raffrescat|deumidif|essiccat|ventilat|estrattor|gazebo|tendon|event|transenn/, "Climatizzazione ed eventi"],
    [/illuminaz|torr.*far|grupp.*elettrogen|power station|quadr.*elettric|prolung|compressor|pneumatic/, "Illuminazione e generatori"],
    [/puliz|idropulit|lavasciug|monospazz|lucidat|aspirat|spazzatric|vapor|sanificaz/, "Pulizia"],
    [/autonolegg|furgon|pulmin|autovettur|veicol.*commercial|rimorch/, "Autonoleggio"],
    [/usato|ex-noleggio|ricamb|stock/, "Vendita & Usato"],
    [/ediliz|betonier|impastatric|demoliz|martell|levigat|scanalat|carteggiat|taglio|carotagg|troncatric|compattaz|costipat|pontegg|puntell|casseform|livell.*laser|cantiere/, "Edilizia"],
  ];

  for (const [pattern, mapped] of synonymMap) {
    if (pattern.test(target) && categories.includes(mapped)) {
      return mapped;
    }
  }

  const partial = categories.find(
    (c) => c.toLowerCase().includes(target) || target.includes(c.toLowerCase())
  );
  return partial || "Edilizia";
}

const BOLLETTA_SYSTEM =
  "Sei un analista esperto di bollette energetiche italiane (luce e gas). " +
  "Rispondi ESCLUSIVAMENTE con un oggetto JSON valido conforme allo schema richiesto.";

const BOLLETTA_PROMPT =
  "Analizza la bolletta allegata ed estrai i dati richiesti: fornitore, tipo_fornitura (luce, gas o dual), " +
  "consumo_annuo (kWh per la luce, Smc per il gas), unita_consumo (kWh o Smc), costo_materia_prima (EUR/kWh o EUR/Smc attuale), " +
  "spesa_annua_stimata (EUR totali stimati all'anno), codice_pod (luce, formato IT...), codice_pdr (gas), " +
  "risparmio_stimato_annuo (EUR risparmiabili stimati confrontando il costo materia prima con gli indici PUN/PSV correnti del mercato italiano) e note.";

const MACCHINARIO_SYSTEM =
  "Sei un perito esperto di attrezzature edili, macchinari e utensili per il noleggio e marketplace. " +
  "Rispondi ESCLUSIVAMENTE con un oggetto JSON valido conforme allo schema richiesto.";

const ANNUNCIO_CATEGORIES = Object.keys(CATEGORIE_ANNUNCI_CORE);

const MACCHINARIO_PROMPT =
  "Analizza la foto dell'attrezzo/macchinario allegata e compila i campi suggeriti per un annuncio in italiano: " +
  `titolo_suggerito (breve e concreto), categoria (una tra: ${ANNUNCIO_CATEGORIES.join(", ")}), ` +
  "stato_usura (Nuovo, Ottimo, Buono, Revisionato, Da sistemare), descrizione_breve (1-2 frasi) e tag_ricerca (3-6 parole chiave).";

const ANNUNCIO_FOTO_SYSTEM =
  "Sei un perito tecnico esperto di attrezzature edili, utensili da lavoro e mezzi da cantiere per la piattaforma italiana CasaLavoroPRO (noleggio e marketplace). " +
  "Rispondi ESCLUSIVAMENTE con un oggetto JSON valido conforme allo schema richiesto, senza alcun testo aggiuntivo.";

const ANNUNCIO_FOTO_PROMPT = [
  "Analizza l'attrezzo, utensile o mezzo visibile nell'immagine caricata e genera i campi pronti per un annuncio su CasaLavoroPRO.",
  `Categorie disponibili sul sito (scegli esattamente una di queste stringhe): ${ANNUNCIO_CATEGORIES.join(", ")}.`,
  "Regole rigorose:",
  "- titolo: stringa pulita, concreta e concisa in italiano (es. tipologia dell'attrezzo o mezzo, includendo marca/modello solo se chiaramente leggibili nella foto). Nessuna emoji e nessun simbolo decorativo.",
  "- categoria: scegli la categoria esatta tra quelle elencate sopra (usa 'Altro' solo se nessuna delle precedenti è pertinente).",
  "- descrizione: testo in italiano chiaro, diretto e professionale suddiviso in 2-3 brevi paragrafi (separati da riga vuota), facile da leggere da smartphone.",
  "- Non inserire mai emoji, asterischi decorativi, elenchi puntati con simboli o frasi commerciali esagerate.",
  "- Non inventare mai dati tecnici, potenze, dimensioni, anno o marchi se non sono visibili con certezza nell'immagine.",
].join("\n");

export interface AnnuncioPhotoAnalysisResult {
  titolo: string;
  categoria: string;
  descrizione: string;
}

export async function analyzeAnnuncioPhoto(
  input: ArrayBuffer | Uint8Array | string,
  mimeType: string
): Promise<AnnuncioPhotoAnalysisResult> {
  const ai = getGeminiClient();
  const base64Data = typeof input === "string" ? input : bytesToBase64(input);

  const response = await ai.models.generateContent({
    model: GEMINI_VISION_MODEL,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        { text: ANNUNCIO_FOTO_PROMPT },
      ],
    },
    config: {
      systemInstruction: ANNUNCIO_FOTO_SYSTEM,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          titolo: {
            type: Type.STRING,
            description: "Stringa pulita e concisa per il titolo dell'annuncio, senza emoji né simboli decorativi.",
          },
          categoria: {
            type: Type.STRING,
            description: `Categoria rilevata tra: ${ANNUNCIO_CATEGORIES.join(", ")}.`,
          },
          descrizione: {
            type: Type.STRING,
            description:
              "Descrizione in italiano chiaro e professionale in 2-3 brevi paragrafi, senza emoji, senza simboli decorativi e senza inventare dati tecnici o marchi non chiaramente visibili.",
          },
        },
        required: ["titolo", "categoria", "descrizione"],
      },
    },
  });

  const parsed = parseJsonSafe(response.text);
  const titolo = stripDecorations(parsed?.titolo, false).slice(0, 120) || "Attrezzatura da lavoro";
  const categoria = matchSiteCategory(parsed?.categoria);
  const descrizione =
    stripDecorations(parsed?.descrizione, true) ||
    "Attrezzatura professionale visibile in foto, disponibile per utilizzo operativo in cantiere o laboratorio.\n\nContattare l'inserzionista per verificare disponibilità, condizioni d'uso e modalità di ritiro o consegna.";

  return {
    titolo,
    categoria,
    descrizione,
  };
}

export async function analyzeBollettaFiles(
  files: Array<{ data: Buffer | Uint8Array; mimeType: string }>
): Promise<Record<string, any>> {
  const ai = getGeminiClient();
  const parts: Array<any> = files.map((f) => ({
    inlineData: {
      mimeType: f.mimeType,
      data: bytesToBase64(f.data),
    },
  }));
  parts.push({ text: BOLLETTA_PROMPT });

  const response = await ai.models.generateContent({
    model: GEMINI_VISION_MODEL,
    contents: { parts },
    config: {
      systemInstruction: BOLLETTA_SYSTEM,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          fornitore: { type: Type.STRING, nullable: true },
          tipo_fornitura: { type: Type.STRING, nullable: true },
          consumo_annuo: { type: Type.NUMBER, nullable: true },
          unita_consumo: { type: Type.STRING, nullable: true },
          costo_materia_prima: { type: Type.NUMBER, nullable: true },
          spesa_annua_stimata: { type: Type.NUMBER, nullable: true },
          codice_pod: { type: Type.STRING, nullable: true },
          codice_pdr: { type: Type.STRING, nullable: true },
          risparmio_stimato_annuo: { type: Type.NUMBER, nullable: true },
          note: { type: Type.STRING, nullable: true },
        },
      },
    },
  });

  return parseJsonSafe(response.text);
}

export async function analyzeMacchinarioImage(
  data: Buffer | Uint8Array,
  mimeType: string
): Promise<Record<string, any>> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: GEMINI_VISION_MODEL,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: bytesToBase64(data),
          },
        },
        { text: MACCHINARIO_PROMPT },
      ],
    },
    config: {
      systemInstruction: MACCHINARIO_SYSTEM,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          titolo_suggerito: { type: Type.STRING },
          categoria: { type: Type.STRING },
          stato_usura: { type: Type.STRING },
          descrizione_breve: { type: Type.STRING },
          tag_ricerca: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
    },
  });

  return parseJsonSafe(response.text);
}
