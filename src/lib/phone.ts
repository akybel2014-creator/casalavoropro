export interface PhoneValidationResult {
    valid: boolean;
    digits: string;
    normalized: string;
    error: string;
}

/**
 * Normalizza e valida un numero di telefono/WhatsApp (italiano con o senza +39,
 * oppure internazionale standard) in modo coerente con i link wa.me di /recensione/:token.
 */
export function validateAndNormalizePhone(
    rawPhone: unknown,
    messages?: { required?: string; invalid?: string }
): PhoneValidationResult {
    const requiredMsg =
        messages?.required || "Inserisci il numero di telefono/WhatsApp per continuare.";
    const invalidMsg =
        messages?.invalid ||
        "Inserisci un numero di telefono valido (es. 340 123 4567 oppure +39 340 123 4567).";

    const raw = String(rawPhone ?? "").trim();
    if (!raw) {
        return { valid: false, digits: "", normalized: "", error: requiredMsg };
    }

    // Rifiuta lettere o caratteri inattesi (consente solo cifre, spazi, +, -, (), ., /)
    if (!/^[+\d\s().\-/]+$/.test(raw)) {
        return { valid: false, digits: "", normalized: "", error: invalidMsg };
    }

    let cleaned = raw.replace(/[\s().\-/]+/g, "");
    if (cleaned.startsWith("+")) {
        cleaned = cleaned.slice(1);
    } else if (cleaned.startsWith("00")) {
        cleaned = cleaned.slice(2);
    }

    // Non accetta '+' residui in mezzo al numero
    if (!/^\d+$/.test(cleaned) || /^0+$/.test(cleaned)) {
        return { valid: false, digits: "", normalized: "", error: invalidMsg };
    }

    let normalizedDigits = cleaned;
    if (!normalizedDigits.startsWith("39")) {
        const isItalianMobile =
            normalizedDigits.startsWith("3") &&
            normalizedDigits.length >= 9 &&
            normalizedDigits.length <= 10;
        const isItalianLandline =
            normalizedDigits.startsWith("0") &&
            normalizedDigits.length >= 6 &&
            normalizedDigits.length <= 11;
        if (isItalianMobile || isItalianLandline) {
            normalizedDigits = `39${normalizedDigits}`;
        }
    }

    if (normalizedDigits.length < 9 || normalizedDigits.length > 15) {
        return { valid: false, digits: "", normalized: "", error: invalidMsg };
    }

    return {
        valid: true,
        digits: normalizedDigits,
        normalized: `+${normalizedDigits}`,
        error: "",
    };
}
