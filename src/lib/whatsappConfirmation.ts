const PUBLIC_SITE_ORIGIN = "https://casalavoropro.com";

export const WHATSAPP_CONFIRMATION_CLOSING =
    "Se hai effettuato tu l'iscrizione non devi fare nulla, il profilo è attivo gratuitamente. Se vuoi modificare qualche dato o logo puoi farlo dal tuo account. Se non riconosci questa richiesta o non hai autorizzato la registrazione, rispondi pure a questo messaggio e sospendiamo subito la scheda.";

/**
 * Normalizza un numero di telefono per link wa.me:
 * - rimuove spazi, trattini, parentesi, `+` e prefisso internazionale `00`
 * - se manca il prefisso e il numero è italiano (cellulare `3xx` o fisso `0xx`), aggiunge `39`
 * - restituisce `null` se mancante o non valido
 */
export function normalizeWhatsAppConfirmationPhone(rawPhone: unknown): string | null {
    const raw = String(rawPhone ?? "").trim();
    if (!raw) return null;

    let cleaned = raw.replace(/[\s().\-/]+/g, "");
    if (cleaned.startsWith("+")) {
        cleaned = cleaned.slice(1);
    } else if (cleaned.startsWith("00")) {
        cleaned = cleaned.slice(2);
    }

    const digits = cleaned.replace(/\D/g, "");
    if (!digits || /^0+$/.test(digits)) return null;

    let normalized = digits;
    if (!normalized.startsWith("39")) {
        const isItalianMobile = normalized.startsWith("3") && normalized.length >= 9 && normalized.length <= 10;
        const isItalianLandline = normalized.startsWith("0") && normalized.length >= 6 && normalized.length <= 11;
        if (isItalianMobile || isItalianLandline) {
            normalized = `39${normalized}`;
        }
    }

    if (normalized.length < 8 || normalized.length > 15) {
        return null;
    }

    return normalized;
}

function resolvePublicLogoLabel(azienda: Record<string, any> | null | undefined, origin: string): string {
    const rawLogo = String(azienda?.logo_url || azienda?.logo || "").trim();
    if (!rawLogo) return "Non caricato";
    if (rawLogo.startsWith("data:")) return "Caricato (in salvataggio)";
    if (/^https?:\/\//i.test(rawLogo)) return rawLogo;
    const base = origin.replace(/\/+$/, "");
    return `${base}${rawLogo.startsWith("/") ? rawLogo : `/${rawLogo}`}`;
}

function resolveCompanyProfileUrl(azienda: Record<string, any> | null | undefined, origin: string): string {
    const id = String(azienda?.id || "").trim();
    if (!id) return "";
    const base = origin.replace(/\/+$/, "");
    return `${base}/aziende/${encodeURIComponent(id)}`;
}

function formatListValue(raw: unknown): string {
    if (Array.isArray(raw)) {
        return raw.map((x) => String(x || "").trim()).filter(Boolean).join(", ");
    }
    return String(raw || "").trim();
}

/**
 * Costruisce il testo italiano di conferma dati aziendali da inviare via WhatsApp.
 * Non include mai ip_address o user_agent.
 */
export function buildWhatsAppConfirmationMessage(
    azienda: Record<string, any> | null | undefined,
    origin: string = PUBLIC_SITE_ORIGIN
): string {
    const az = azienda || {};
    const safeOrigin = String(origin || "").trim() || PUBLIC_SITE_ORIGIN;

    const nome = String(az.nome || az.nome_ditta || az.company_name || "").trim() || "Non indicato";
    const piva = String(az.piva || "").trim() || "Non indicata";

    const categorie = formatListValue(az.categorie ?? az.categorieText);
    const sottocategorie = formatListValue(az.sottocategorie ?? az.sottocategorieText);
    const categoriaSettore =
        [categorie, sottocategorie ? `(${sottocategorie})` : ""].filter(Boolean).join(" ") || "Non indicata";

    const citta = String(az.citta || "").trim() || formatListValue(az.zone ?? az.zoneText) || "Non indicata";
    const provincia = String(az.provincia || "").trim() || "Non indicata";
    const cap = String(az.cap || "").trim() || "Non indicato";

    const indirizziList = [az.indirizzo, az.indirizzo_2, az.indirizzo_3]
        .map((v) => String(v || "").trim())
        .filter(Boolean);
    const indirizzoFallback = Array.isArray(az.addresses)
        ? az.addresses.map((v: unknown) => String(v || "").trim()).filter(Boolean)
        : [];
    const indirizzo =
        (indirizziList.length > 0 ? indirizziList : indirizzoFallback).join(" | ") || "Non indicato";

    const phones = [az.telefono, az.whatsapp]
        .map((v) => String(v || "").trim())
        .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx);
    const telefonoLabel = phones.join(" / ") || "Non indicato";

    const emailParts = [
        String(az.email || "").trim(),
        String(az.pec || "").trim() ? `PEC: ${String(az.pec).trim()}` : "",
    ].filter(Boolean);
    const emailLabel = emailParts.join(" · ") || "Non indicata";

    const sito = String(az.sito || "").trim() || "Non indicato";
    const logoLabel = resolvePublicLogoLabel(az, safeOrigin);

    const rawDesc = String(az.descrizione || "").replace(/\s+/g, " ").trim();
    const descrizione = rawDesc
        ? rawDesc.length > 320
            ? `${rawDesc.slice(0, 317)}...`
            : rawDesc
        : "Non inserita";

    const profileUrl = resolveCompanyProfileUrl(az, safeOrigin);

    const lines = [
        `Ciao ${nome}, ti scriviamo da CasaLavoroPRO per confermare i dati della tua scheda aziendale:`,
        "",
        `• Nome azienda: ${nome}`,
        `• Partita IVA: ${piva}`,
        `• Categoria / Settore: ${categoriaSettore}`,
        `• Città / Zone: ${citta}`,
        `• Provincia: ${provincia}`,
        `• CAP: ${cap}`,
        `• Indirizzo: ${indirizzo}`,
        `• Telefono / Cellulare: ${telefonoLabel}`,
        `• Email aziendale: ${emailLabel}`,
        `• Sito web: ${sito}`,
        `• Logo: ${logoLabel}`,
        `• Descrizione / Note: ${descrizione}`,
    ];

    if (profileUrl) {
        lines.push(`• Link scheda: ${profileUrl}`);
    }

    lines.push("", WHATSAPP_CONFIRMATION_CLOSING);

    return lines.join("\n");
}

/**
 * Restituisce il link https://wa.me/<numero>?text=<messaggio> per conferma dati aziendali,
 * oppure null se il telefono manca o non è valido.
 */
export function buildWhatsAppConfirmationLink(
    azienda: Record<string, any> | null | undefined,
    origin: string = PUBLIC_SITE_ORIGIN
): string | null {
    if (!azienda || typeof azienda !== "object") return null;
    const phoneDigits = normalizeWhatsAppConfirmationPhone(
        azienda.whatsapp || azienda.telefono || azienda.emergenze_telefono || ""
    );
    if (!phoneDigits) return null;

    const message = buildWhatsAppConfirmationMessage(azienda, origin);
    return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
}
