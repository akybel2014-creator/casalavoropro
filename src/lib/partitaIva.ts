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

export interface PartitaIvaValidationResult {
    valid: boolean;
    normalized: string;
    error: string;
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
