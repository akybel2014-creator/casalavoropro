import type { AppLang } from "./i18n";

export const REGISTRATION_TERMS_VERSION = "v1.0-2026";

export const REGISTRATION_DECLARATION_TEXT =
  "Dichiaro sotto la mia responsabilità di essere il titolare o il legale rappresentante autorizzato dell’azienda inserita e che i dati forniti sono veritieri.";

const BLOCKED_FAKE_PIVAS = new Set([
  "12345678901",
  "01234567890",
  "98765432109",
  "09876543210",
]);

export function normalizeItalianPartitaIva(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/^IT/, "")
    .replace(/[\s.\-/]+/g, "");
}

export function normalizeGenericVatId(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s.\-/]+/g, "");
}

export interface PartitaIvaValidationResult {
  valid: boolean;
  normalized: string;
  error: string;
}

export interface LocalizedVatValidationResult {
  valid: boolean;
  blocking: boolean;
  formalValid: boolean;
  normalized: string;
  error: string;
  warning: string;
}

/**
 * Validazione formale ufficiale della Partita IVA italiana (11 cifre + cifra di controllo
 * secondo l'algoritmo Agenzia delle Entrate / Luhn modificato).
 */
export function validateItalianPartitaIva(
  raw: unknown,
  opts: { required?: boolean } = {}
): PartitaIvaValidationResult {
  const normalized = normalizeItalianPartitaIva(raw);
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

  if (/^(\d)\1{10}$/.test(normalized) || BLOCKED_FAKE_PIVAS.has(normalized)) {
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

const LOCAL_VAT_PATTERNS: Record<Exclude<AppLang, "it">, { regex: RegExp; warning: string }> = {
  es: {
    regex: /^(ES)?([A-HJNP-SUVW]\d{7}[0-9A-J]|\d{8}[A-Z]|[XYZ]\d{7}[A-Z])$/,
    warning: "Formato NIF/CIF/IVA no estándar (ej. ESB12345678). No bloquea el registro inicial.",
  },
  fr: {
    regex: /^(FR[0-9A-Z]{2}\d{9}|\d{9}|\d{14})$/,
    warning: "Format TVA/SIRET inhabituel (ex. FR12345678901 ou 14 chiffres). Non bloquant pour l'inscription.",
  },
  pt: {
    regex: /^(PT)?\d{9}$/,
    warning: "Formato NIF/NIPC não padrão (ex. PT123456789). Não bloqueia o registo inicial.",
  },
  de: {
    regex: /^(DE\d{9}|\d{10,11})$/,
    warning: "Ungewöhnliches USt-IdNr./Steuernummer-Format (z. B. DE123456789). Blockiert die Registrierung nicht.",
  },
  en: {
    regex: /^(?=.*\d)[A-Z]{0,2}[0-9A-Z]{6,14}$/,
    warning: "Non-standard VAT/Tax ID format. Does not block initial registration.",
  },
};

/**
 * Applica l'algoritmo P.IVA a 11 cifre SOLO per IT.
 * Per ES, FR, PT, DE ed EN usa una validazione formale locale non bloccante per l'iscrizione iniziale.
 */
export function validateTaxIdByLanguage(
  raw: unknown,
  lang: AppLang = "it",
  opts: { requiredForIt?: boolean } = {}
): LocalizedVatValidationResult {
  if (lang === "it") {
    const itRes = validateItalianPartitaIva(raw, { required: opts.requiredForIt ?? true });
    return {
      valid: itRes.valid,
      blocking: !itRes.valid,
      formalValid: itRes.valid,
      normalized: itRes.normalized,
      error: itRes.error,
      warning: "",
    };
  }

  const normalized = normalizeGenericVatId(raw);
  if (!normalized) {
    return {
      valid: true,
      blocking: false,
      formalValid: true,
      normalized: "",
      error: "",
      warning: "",
    };
  }

  const rule = LOCAL_VAT_PATTERNS[lang] || LOCAL_VAT_PATTERNS.en;
  const formalValid = rule.regex.test(normalized) && !/^([0-9A-Z])\1{6,}$/.test(normalized);
  return {
    valid: true,
    blocking: false,
    formalValid,
    normalized,
    error: "",
    warning: formalValid ? "" : rule.warning,
  };
}
