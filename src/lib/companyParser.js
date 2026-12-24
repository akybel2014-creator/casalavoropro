// Pure client-side Italian company text parser (zero external API calls).

const ITALIAN_PROVINCES = new Set([
    "AG", "AL", "AN", "AO", "AR", "AP", "AT", "AV", "BA", "BT", "BL", "BN", "BG", "BI", "BO",
    "BZ", "BS", "BR", "CA", "CL", "CB", "CI", "CE", "CT", "CZ", "CH", "CO", "CS", "CR", "KR",
    "CN", "EN", "FM", "FE", "FI", "FG", "FC", "FR", "GE", "GO", "GR", "IM", "IS", "SP", "AQ",
    "LT", "LE", "LC", "LI", "LO", "LU", "MC", "MN", "MS", "MT", "VS", "ME", "MI", "MO", "MB",
    "NA", "NO", "NU", "OG", "OT", "OR", "PD", "PA", "PR", "PV", "PG", "PU", "PE", "PC", "PI",
    "PT", "PN", "PZ", "PO", "RG", "RA", "RC", "RE", "RI", "RN", "RM", "RO", "SA", "SS", "SV",
    "SI", "SR", "SO", "SU", "TA", "TE", "TR", "TO", "TP", "TN", "TV", "TS", "UD", "VA", "VE",
    "VB", "VC", "VR", "VV", "VI", "VT",
]);

const PEC_DOMAIN_RE = /(?:^|\.)(?:pec|legalmail|postecert|arubapec|telecompost|namirial|infocert|sicurezzapostale|registerpec|pecmail|cert|postacert)\./i;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_WITH_SCHEME_RE = /\bhttps?:\/\/[^\s<>"')\]|,;]+/gi;
const WWW_DOMAIN_RE = /\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"')\]|,;]*)?/gi;
const BARE_DOMAIN_RE = /\b([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)*\.(?:it|com|eu|net|org|info|biz|co|io|srl|pro|tech|online|site|store|shop|cloud|studio|agency|design|build|house|home|services|service|group|energy|solar|casa|work|tv|me|app))\b(?:\/[^\s<>"')\]|,;]*)?/gi;

const MAPS_HOST_RE = /(?:maps\.google\.|google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl|g\.page\/)/i;
const SOCIAL_HOST_RE = /(?:facebook\.com|fb\.com|instagram\.com|linkedin\.com|tiktok\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|pinterest\.)/i;
const WA_HOST_RE = /(?:wa\.me\/|api\.whatsapp\.com\/)/i;

const STREET_PREFIX_RE = /\b(?:via|viale|v\.le|corso|c\.so|piazza|p\.zza|piazzale|p\.le|largo|vicolo|strada|s\.s\.|s\.p\.|s\.r\.|localit[àa]|loc\.|contrada|c\.da|frazione|fraz\.|zona\s+industriale|z\.i\.|galleria|salita|lungarno|lungotevere|circonvallazione|traversa|borgo|campo|campiello|calle|fondamenta|parco|residenza)\s+[^,\n;|]+/i;

const NOISE_LINE_RE = /^(?:salva|salvato|indicazioni(?:\s+stradali)?|condividi(?:\s+link)?|invia\s+al\s+telefono|chiama(?:\s+ora)?|sito\s+web|apri\s+su\s+google\s+maps|vedi\s+sulla\s+mappa|panoramica|recensioni|foto|informazioni|servizi|prodotti|menu(?:\s+principale)?|post|aggiornamenti|aperto(?:\s+24\s+ore)?|chiuso|chiude\s+alle|apre\s+alle|suggerisci\s+una\s+modifica|sei\s+il\s+proprietario|aggiungi\s+|segnala\s+|valutazione|scrivi\s+una\s+recensione|cookies?|privacy\s+policy|termini\s+di\s+servizio|\d[.,]\d(?:\s*\(\d+\))?|\(\d+\)|[•·⋅▪▸›*]+)$/i;

const LABEL_ONLY_RE = /^(?:nome(?:\s+azienda|\s+ditta)?|azienda|ditta|ragione\s+sociale|denominazione|indirizzo|sede(?:\s+legale|\s+operativa)?|telefono|tel\.?|cell\.?|cellulare|mobile|whatsapp|wa|email|e-mail|mail|pec|sito(?:\s+web)?|web|website|url|p\.?\s*iva|partita\s+iva|vat|c\.?\s*f\.?|codice\s+fiscale|rea|r\.e\.a\.|sdi|iban|cap\.?\s*soc\.?|orari[o]?(?:\s+di\s+apertura)?|categori[ae]|settore|descrizione|info|chi\s+siamo|contatti|social|google\s+maps|mappa)\s*:?$/i;

const LINE_STARTS_WITH_LABEL_RE = /^(?:nome(?:\s+azienda|\s+ditta)?|azienda|ditta|ragione\s+sociale|denominazione|indirizzo(?:\s+sede|\s+legale|\s+operativo)?|sede(?:\s+legale|\s+operativa)?|dove\s+siamo|telefono|tel\.?|fisso|ufficio|phone|cell\.?|cellulare|mobile|gsm|whatsapp|wa|fax|e-?mail|mail|posta|pec|p\.e\.c\.|sito(?:\s+web)?|web|website|url|p\.?\s*i\.?v\.?a\.?|partita\s+iva|vat|c\.?\s*f\.?|codice\s+fiscale|rea|r\.e\.a\.|sdi|codice\s+univoco|iban|cap\.?\s*soc\.?|capitale\s+sociale|orari[o]?(?:\s+di\s+apertura)?|categori[ae]|settore|attivit[àa]|descrizione|chi\s+siamo|presentazione|servizi(?:\s+offerti)?)\s*[:.#-]/i;

const CATEGORY_KEYWORDS = [
    { terms: ["idraulic", "termoidraulic", "rubinetter", "perdite acqua", "sanitari"], match: ["Idraulica", "Idraulico", "Termoidraulica"] },
    { terms: ["elettricist", "impianti elettric", "quadri elettric", "automazion"], match: ["Elettricista", "Impianti Elettrici"] },
    { terms: ["ristrutturazion", "chiavi in mano", "rifacimento bagno", "rifacimento casa"], match: ["Ristrutturazioni", "Edilizia"] },
    { terms: ["impresa edile", "impresa di costruzion", "costruzioni", "edilizi", "murator", "opere murarie"], match: ["Edilizia", "Muratore", "Impresa Edile"] },
    { terms: ["fotovoltaic", "pannelli solar", "energia solare", "accumulo"], match: ["Installazione Fotovoltaico", "Fotovoltaico"] },
    { terms: ["pompe di calore", "pompa di calore"], match: ["Pompe di Calore"] },
    { terms: ["caldaia", "caldaie", "climatizzazion", "condizionator", "aria condizionata", "riscaldament", "hvac"], match: ["Caldaie e Climatizzazione", "Climatizzazione", "Caldaie"] },
    { terms: ["serrament", "infiss", "finestre", "porte interne", "blindat"], match: ["Serramenti e Infissi", "Infissi", "Serramenti"] },
    { terms: ["tende da sole", "pergol", "gazebo", "schermature solari", "bioclimatic"], match: ["Tende da Sole e Pergole", "Tende da Sole"] },
    { terms: ["cartongess", "controsoffitt", "pareti divisorie"], match: ["Cartongesso"] },
    { terms: ["paviment", "rivestiment", "piastrell", "posatore", "parquet", "gres", "resina", "resinart"], match: ["Pavimenti e Rivestimenti", "Pavimenti"] },
    { terms: ["falegnam", "mobili su misura", "ebanist"], match: ["Falegname", "Falegnameria"] },
    { terms: ["fabbro", "carpenteria metallica", "cancelli", "inferriat", "serrature", "pronto intervento fabbro"], match: ["Fabbro", "Carpenteria Metallica"] },
    { terms: ["imbianchin", "pittur", "tinteggiatur", "decorazion", "verniciatur"], match: ["Imbianchino", "Tinteggiatura", "Pittore"] },
    { terms: ["giardinier", "manutenzione verde", "potatur", "giardini", "irrigazion"], match: ["Giardinaggio", "Giardiniere"] },
    { terms: ["pulizi", "sanificazion", "impresa di pulizi"], match: ["Pulizie", "Impresa di Pulizie"] },
    { terms: ["spurg", "autospurg", "disostruzion", "fosse biologiche"], match: ["Spurghi"] },
    { terms: ["trasloch", "sgomber", "facchinaggi"], match: ["Traslochi", "Sgomberi"] },
    { terms: ["disinfestazion", "derattizzazion", "sanificazione ambientale"], match: ["Disinfestazione"] },
    { terms: ["allarm", "videosorveglianz", "antifurt", "sicurezza", "telecamer"], match: ["Sicurezza e Allarmi"] },
    { terms: ["noleggi", "piattaforme aeree", "ponteggi", "attrezzature edili", "escavator"], match: ["Noleggio", "Noleggio Attrezzature"] },
    { terms: ["copertur", "tetti", "lattonier", "grondaie", "impermeabilizzazion"], match: ["Tetti e Coperture", "Lattoniere"] },
    { terms: ["cappotto termico", "isolamento termico", "coibentazion"], match: ["Cappotto Termico", "Isolamento"] },
    { terms: ["piscin"], match: ["Piscine"] },
    { terms: ["domotic", "smart home"], match: ["Domotica", "Domotica Avanzata"] },
    { terms: ["corso ", "corsi di formazione", "formazione sicurezza", "haccp", "d.lgs. 81"], match: ["Corsi e Formazione", "Corsi"] },
];

const HOURS_LINE_RE = /^(?:orari[o]?(?:\s+di\s+apertura)?\s*:|lun(?:ed[ìi])?|mar(?:ted[ìi])?|mer(?:coled[ìi])?|gio(?:ved[ìi])?|ven(?:erd[ìi])?|sab(?:ato)?|dom(?:enica)?|lun\s*[-–—]\s*(?:ven|sab|dom)|dal\s+luned[ìi]|aperto\s+(?:24\s*h|tutti\s+i\s+giorni|dal|[•·⋅])|h\s*24|24\s*\/\s*7)/i;

const CF_RE = /\b([A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z])\b/i;

function normalizeRawInput(rawText) {
    return String(rawText || "")
        .replace(/[\u200B-\u200F\uFEFF]/g, "")
        .replace(/\u00A0/g, " ")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .trim();
}

function cleanTrailingPunctuation(val) {
    return String(val || "").replace(/[.,;:!?)'"\]]+$/, "").trim();
}

function normalizeUrl(raw) {
    const cleaned = cleanTrailingPunctuation(raw);
    if (!cleaned) return "";
    if (/^https?:\/\//i.test(cleaned)) {
        try {
            const parsed = new URL(cleaned);
            if (parsed.protocol === "http:" || parsed.protocol === "https:") {
                return parsed.toString().replace(/\/$/, "");
            }
            return "";
        } catch {
            return "";
        }
    }
    try {
        const parsed = new URL(`https://${cleaned}`);
        if (parsed.hostname && parsed.hostname.includes(".")) {
            return parsed.toString().replace(/\/$/, "");
        }
    } catch {
        return "";
    }
    return "";
}

function formatItalianPhone(raw) {
    const trimmed = String(raw || "")
        .replace(/^[^\d+]+/, "")
        .replace(/[^\d+\s.\-()/]+$/, "")
        .replace(/\s+/g, " ")
        .trim();
    const digitsOnly = trimmed.replace(/\D+/g, "");
    if (digitsOnly.length < 8 || digitsOnly.length > 14) return "";
    if (trimmed.startsWith("+")) {
        return trimmed.replace(/[./()\-]+/g, " ").replace(/\s+/g, " ").trim();
    }
    if (digitsOnly.startsWith("0039") && digitsOnly.length >= 12) {
        return `+39 ${trimmed.replace(/^0039\s*/, "").replace(/[./()\-]+/g, " ").replace(/\s+/g, " ").trim()}`;
    }
    const clean = trimmed.replace(/[./()\-]+/g, " ").replace(/\s+/g, " ").trim();
    if (digitsOnly.startsWith("800") && (digitsOnly.length === 9 || digitsOnly.length === 10)) {
        return clean;
    }
    if (digitsOnly.startsWith("3") && digitsOnly.length === 10) {
        return `+39 ${clean}`;
    }
    if (digitsOnly.startsWith("0") && digitsOnly.length >= 8 && digitsOnly.length <= 11) {
        return `+39 ${clean}`;
    }
    return clean;
}

function normalizeDigits(raw) {
    return String(raw || "").replace(/\D+/g, "");
}

function isItalianMobile(rawDigits) {
    let d = String(rawDigits || "");
    if (d.startsWith("0039")) d = d.slice(4);
    else if (d.startsWith("39") && d.length >= 11) d = d.slice(2);
    return d.startsWith("3") && d.length >= 9 && d.length <= 10;
}

function isSamePhone(a, b) {
    const da = normalizeDigits(a).replace(/^(?:00)?39/, "");
    const db = normalizeDigits(b).replace(/^(?:00)?39/, "");
    return Boolean(da && db && da === db);
}

function stripMetadataSuffixes(line) {
    return String(line || "")
        .replace(/\s*[|•·]\s*(?:rea|r\.e\.a\.|sdi|codice\s+univoco|cap\.?\s*soc\.?|capitale\s+sociale|iban|p\.?\s*i\.?v\.?a\.?|partita\s+iva|c\.?\s*f\.?)\b.*$/i, "")
        .replace(/\s+(?:rea|r\.e\.a\.)\s*[:.]?\s*[A-Z]{2}[\s-]?\d+.*$/i, "")
        .trim();
}

function expandInlineLabeledLines(lines) {
    // Splits lines like "P.IVA:01234567890 REA:VI-123456" or "Tel:0444.123456 Cell:333.9876543"
    const INLINE_SPLIT_RE = /\s+(?=(?:p\.?\s*i\.?v\.?a\.?|partita\s+iva|vat|c\.?\s*f\.?|codice\s+fiscale|rea|r\.e\.a\.|sdi|iban|tel\.?|telefono|cell\.?|cellulare|mobile|whatsapp|wa|fax|e-?mail|mail|pec|p\.e\.c\.|sito(?:\s+web)?|web|website|url|orari[o]?|sede(?:\s+legale|\s+operativa)?|indirizzo)\s*[:.#-]?)/i;
    const out = [];
    for (const line of lines) {
        const pipeParts = line.split(/\s*[|;]+\s*/).map((p) => p.trim()).filter(Boolean);
        for (const pp of pipeParts) {
            const subParts = pp.split(INLINE_SPLIT_RE).map((p) => p.trim()).filter(Boolean);
            for (const sp of subParts) {
                if (sp) out.push(sp);
            }
        }
    }
    return out;
}

function extractLabeledValue(lines, labelRe) {
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const m = line.match(labelRe);
        if (m) {
            const rest = line.slice(m[0].length).replace(/^[\s:–—-]+/, "").trim();
            if (rest) return { value: rest, lineIndex: i };
            const next = lines[i + 1];
            if (next && !LABEL_ONLY_RE.test(next) && !NOISE_LINE_RE.test(next)) {
                return { value: next.trim(), lineIndex: i + 1 };
            }
        }
    }
    return { value: "", lineIndex: -1 };
}

function extractLabeledBlock(lines, labelRe) {
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const m = line.match(labelRe);
        if (!m) continue;
        const collected = [];
        const firstRest = line.slice(m[0].length).replace(/^[\s:–—-]+/, "").trim();
        if (firstRest) collected.push(firstRest);
        for (let j = i + 1; j < lines.length && collected.length < 6; j++) {
            const next = lines[j];
            if (!next || NOISE_LINE_RE.test(next) || LINE_STARTS_WITH_LABEL_RE.test(next)) break;
            if (EMAIL_RE.test(next) || URL_WITH_SCHEME_RE.test(next) || HOURS_LINE_RE.test(next)) {
                EMAIL_RE.lastIndex = 0;
                URL_WITH_SCHEME_RE.lastIndex = 0;
                break;
            }
            if (STREET_PREFIX_RE.test(next)) break;
            collected.push(next);
        }
        if (collected.length > 0) return collected.join(" ").replace(/\s+/g, " ").trim();
    }
    return "";
}

function extractCityAndProvinceFromSegment(segment) {
    const seg = String(segment || "")
        .replace(/[\s,|•·-]+(?:italia|italy|it)\s*$/i, "")
        .trim();
    if (!seg) return { cap: "", citta: "", provincia: "" };

    let cap = "";
    let citta = "";
    let provincia = "";

    // Pattern 1: "36100 Vicenza (VI)" or "36100 Vicenza VI" or "36100 - Vicenza - VI"
    const mCapCity = seg.match(
        /\b(\d{5})\b[\s,–—-]*([A-Za-zÀ-ÖØ-öø-ÿ'’.\s-]{2,40}?)(?:[\s,–—-]*\(?\s*([A-Z]{2})\s*\)?(?=$|[\s,;|•·-]))?$/i
    );
    if (mCapCity) {
        cap = mCapCity[1];
        let candCity = mCapCity[2].replace(/\s+/g, " ").trim();
        let candProv = mCapCity[3] ? mCapCity[3].toUpperCase() : "";

        if (!candProv) {
            const tailProv = candCity.match(/^(.*?)[\s,–—-]+\(?([A-Z]{2})\)?$/);
            if (tailProv && ITALIAN_PROVINCES.has(tailProv[2])) {
                candCity = tailProv[1].trim();
                candProv = tailProv[2];
            }
        }
        if (candProv && !ITALIAN_PROVINCES.has(candProv)) {
            candProv = "";
        }
        candCity = candCity.replace(/\b(?:italia|italy|it)\b$/i, "").replace(/[\s,–—-]+$/, "").trim();
        citta = candCity;
        provincia = candProv;
        return { cap, citta, provincia };
    }

    // Pattern 2: "Vicenza (VI)" or "Vicenza VI" without CAP
    const mCityProv =
        seg.match(/^([A-Za-zÀ-ÖØ-öø-ÿ'’.\s-]{2,40}?)[\s,–—-]*\(([A-Z]{2})\)\s*$/) ||
        seg.match(/^([A-Za-zÀ-ÖØ-öø-ÿ'’.\s-]{2,40}?)[\s,–—-]+([A-Z]{2})\s*$/);
    if (mCityProv && ITALIAN_PROVINCES.has(mCityProv[2].toUpperCase())) {
        citta = mCityProv[1].replace(/\b(?:italia|italy)\b$/i, "").replace(/[\s,–—-]+$/, "").trim();
        provincia = mCityProv[2].toUpperCase();
        return { cap, citta, provincia };
    }

    // Pattern 3: City only after dash/comma (e.g. "Via Roma 12 - Vicenza")
    if (
        /^[A-Za-zÀ-ÖØ-öø-ÿ'’.\s-]{2,35}$/.test(seg) &&
        !STREET_PREFIX_RE.test(seg) &&
        !/\d/.test(seg) &&
        !NOISE_LINE_RE.test(seg)
    ) {
        citta = seg.replace(/[\s,–—-]+$/, "").trim();
        return { cap, citta, provincia };
    }

    // Fallback CAP only
    const mCapOnly = seg.match(/\b(\d{5})\b/);
    if (mCapOnly) cap = mCapOnly[1];
    return { cap, citta, provincia };
}

function stripTrailingCityDetailsFromAddress(raw) {
    return String(raw || "")
        .replace(/[\s,|•·-]+(?:italia|italy)\s*$/i, "")
        .replace(/[\s,|•·-]+$/, "")
        .trim();
}

function matchCategoriesFromText(text, lines, availableCategories = []) {
    const cleanAvailable = Array.isArray(availableCategories)
        ? availableCategories.map((c) => String(c || "").trim()).filter(Boolean)
        : [];
    const byLower = new Map(cleanAvailable.map((c) => [c.toLowerCase(), c]));
    const found = [];
    const seen = new Set();

    const addCat = (rawCat) => {
        const clean = String(rawCat || "").trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        const canonical = byLower.get(key) || "";
        const toAdd = canonical || (cleanAvailable.length === 0 ? clean : "");
        if (!toAdd) return;
        const k = toAdd.toLowerCase();
        if (!seen.has(k)) {
            seen.add(k);
            found.push(toAdd);
        }
    };

    // 1. Explicit label "Categoria:" / "Settore:" / "Attività:"
    const labeled = extractLabeledValue(lines, /^(?:categori[ae]|settore|attivit[àa])\s*:/i);
    if (labeled.value) {
        const parts = labeled.value
            .split(/[,;|/•·]+/)
            .map((p) => p.trim())
            .filter(Boolean);
        for (const p of parts) {
            const exact = byLower.get(p.toLowerCase());
            if (exact) {
                addCat(exact);
            } else {
                const partial = cleanAvailable.find(
                    (c) =>
                        c.toLowerCase().includes(p.toLowerCase()) ||
                        p.toLowerCase().includes(c.toLowerCase())
                );
                if (partial) addCat(partial);
            }
        }
    }

    // 2. Direct name match of available categories in the first few lines
    const headerSample = lines.slice(0, 6).join(" \n ").toLowerCase();
    for (const cat of cleanAvailable) {
        if (cat.length < 4) continue;
        if (headerSample.includes(cat.toLowerCase())) {
            addCat(cat);
        }
    }

    // 3. Keyword dictionary matching
    const fullLow = `${headerSample}\n${String(text || "").toLowerCase()}`;
    if (found.length < 3) {
        for (const rule of CATEGORY_KEYWORDS) {
            if (rule.terms.some((term) => fullLow.includes(term))) {
                for (const target of rule.match) {
                    if (byLower.has(target.toLowerCase())) {
                        addCat(byLower.get(target.toLowerCase()));
                        break;
                    }
                    const partial = cleanAvailable.find((c) =>
                        c.toLowerCase().includes(target.toLowerCase())
                    );
                    if (partial) {
                        addCat(partial);
                        break;
                    }
                }
                if (found.length >= 3) break;
            }
        }
    }

    return found;
}

export function parseCompanyText(rawText, options = {}) {
    const raw = normalizeRawInput(rawText);
    const availableCategories = Array.isArray(options?.availableCategories)
        ? options.availableCategories
        : [];

    const empty = {
        nome: "",
        email: "",
        pec: "",
        telefono: "",
        whatsapp: "",
        sito: "",
        piva: "",
        codice_fiscale: "",
        via: "",
        cap: "",
        citta: "",
        provincia: "",
        indirizzo: "",
        zone: "",
        categorie: [],
        orari: "",
        maps_url: "",
        social_urls: [],
        descrizione: "",
    };

    if (!raw) return empty;

    const lines = raw
        .split("\n")
        .map((l) => l.replace(/^[•·▪▸›*\s]+/, "").trim())
        .filter(Boolean);

    const expandedLines = expandInlineLabeledLines(lines);

    // --- 1. Emails & PEC ---
    const emailMatches = [...new Set((raw.match(EMAIL_RE) || []).map((e) => e.trim().toLowerCase()))];
    let pec = "";
    let email = "";

    const labeledPec = extractLabeledValue(expandedLines, /^p\.?\s*e\.?\s*c\.?\s*:/i);
    if (labeledPec.value) {
        const m = labeledPec.value.match(EMAIL_RE);
        if (m && m[0]) pec = m[0].toLowerCase();
    }
    const labeledEmail = extractLabeledValue(expandedLines, /^(?:e-?mail|mail|posta(?:\s+elettronica)?)\s*:/i);
    if (labeledEmail.value) {
        const m = labeledEmail.value.match(EMAIL_RE);
        if (m && m[0]) {
            const candidate = m[0].toLowerCase();
            if (PEC_DOMAIN_RE.test(candidate.split("@")[1] || "")) {
                if (!pec) pec = candidate;
            } else {
                email = candidate;
            }
        }
    }

    for (const candidate of emailMatches) {
        const domain = candidate.split("@")[1] || "";
        const isPec = PEC_DOMAIN_RE.test(domain) || /^pec@/i.test(candidate);
        if (isPec) {
            if (!pec) pec = candidate;
        } else if (!email) {
            email = candidate;
        }
    }

    // --- 2. P.IVA & Codice Fiscale ---
    let piva = "";
    const pivaLabeledMatch = raw.match(
        /\b(?:p\.?\s*i\.?v\.?a\.?|partita\s+iva|p\.i\.|c\.?f\.?\s*[/e]\s*p\.?\s*iva|vat(?:\s*id|\s*no\.?)?)[\s:.#-]*?(?:IT\s*)?(\d[\d\s.]{9,14}\d)(?=\D|$)/i
    );
    if (pivaLabeledMatch) {
        const d = normalizeDigits(pivaLabeledMatch[1]);
        if (d.length === 11) piva = d;
    }
    if (!piva) {
        const itVatMatch = raw.match(/\bIT\s*(\d{11})\b/);
        if (itVatMatch) piva = itVatMatch[1];
    }
    if (!piva) {
        for (const line of expandedLines) {
            if (/(?:tel|cell|phone|wa|whatsapp|fax|iban|sdi|rea|r\.e\.a\.)\b/i.test(line)) continue;
            const m = line.match(/(?<![+\d])(\d{11})(?!\d)/);
            if (m && !m[1].startsWith("393") && !m[1].startsWith("390")) {
                piva = m[1];
                break;
            }
        }
    }

    let codiceFiscale = "";
    const cfLabeled = raw.match(/\b(?:c\.?\s*f\.?|codice\s+fiscale)[\s:.#-]*([A-Z0-9]{11,16})\b/i);
    if (cfLabeled) {
        const val = cfLabeled[1].toUpperCase();
        if (val.length === 16 || val.length === 11) codiceFiscale = val;
    }
    if (!codiceFiscale) {
        const cfMatch = raw.match(CF_RE);
        if (cfMatch) codiceFiscale = cfMatch[1].toUpperCase();
    }

    // --- 3. Website, Google Maps, Social, wa.me ---
    // Mask emails so domains after "@" never leak into website.
    const textWithoutEmails = raw.replace(EMAIL_RE, " ");
    const allUrls = [];
    const seenUrls = new Set();
    const pushUrl = (rawUrl) => {
        const cleaned = cleanTrailingPunctuation(rawUrl);
        if (!cleaned) return;
        const low = cleaned.toLowerCase();
        if (seenUrls.has(low)) return;
        seenUrls.add(low);
        allUrls.push(cleaned);
    };

    for (const m of textWithoutEmails.match(URL_WITH_SCHEME_RE) || []) pushUrl(m);
    for (const m of textWithoutEmails.match(WWW_DOMAIN_RE) || []) pushUrl(m);
    const lowerCollected = allUrls.map((u) => u.toLowerCase()).join(" ");
    for (const m of textWithoutEmails.match(BARE_DOMAIN_RE) || []) {
        const low = m.toLowerCase();
        if (/\b(?:s\.r\.l|s\.p\.a|s\.n\.c|s\.a\.s)\b/i.test(low)) continue;
        if (lowerCollected.includes(low)) continue;
        if (/(?:pec|legalmail|postecert|arubapec)\.it$/i.test(low)) continue;
        if (/^(?:gmail|yahoo|hotmail|outlook|icloud|libero|virgilio|tiscali|alice|fastwebnet)\./i.test(low)) continue;
        if (/^[a-z]\./i.test(low)) continue;
        pushUrl(m);
    }

    let sito = "";
    let mapsUrl = "";
    let waFromUrl = "";
    const socialUrls = [];

    for (const u of allUrls) {
        if (MAPS_HOST_RE.test(u)) {
            if (!mapsUrl) mapsUrl = normalizeUrl(u);
            continue;
        }
        if (WA_HOST_RE.test(u)) {
            const digits = normalizeDigits(u.split("?")[0]);
            if (digits.length >= 9) waFromUrl = formatItalianPhone(`+${digits}`);
            continue;
        }
        if (SOCIAL_HOST_RE.test(u)) {
            const norm = normalizeUrl(u);
            if (norm && !socialUrls.includes(norm)) socialUrls.push(norm);
            continue;
        }
        if (!sito) {
            const norm = normalizeUrl(u);
            if (norm) sito = norm;
        }
    }

    if (!sito) {
        const labeledSite = extractLabeledValue(expandedLines, /^(?:sito(?:\s+web)?|web|website|url)\s*:/i);
        if (labeledSite.value) {
            const candidate = labeledSite.value.split(/\s+/)[0];
            if (candidate && candidate.includes(".") && !candidate.includes("@")) {
                sito = normalizeUrl(candidate);
            }
        }
    }

    // --- 4. Phones & WhatsApp ---
    let telefono = "";
    let whatsapp = waFromUrl || "";

    const phoneTokenRe = /(?:\+39|0039|\+?\d{2,4})?[\s.-]*(?:\(0\d{1,3}\)|0\d{1,3}|3\d{2}|800)[\s.-]*\d{2,4}[\s.-]*\d{2,4}(?:[\s.-]*\d{1,4})?/g;

    const extractPhoneFromLine = (line) => {
        if (!line) return "";
        const sanitized = line
            .replace(EMAIL_RE, " ")
            .replace(URL_WITH_SCHEME_RE, " ")
            .replace(/^(?:tel\.?|telefono|cell\.?|cellulare|mobile|gsm|whatsapp|wa|fisso|ufficio|phone|numero|chiamaci)\s*[:.#-]?/i, " ")
            .replace(/\b\d{5}\b/g, " ");
        const candidates = sanitized.match(phoneTokenRe) || [];
        for (const c of candidates) {
            const digits = normalizeDigits(c);
            if (digits.length < 8 || digits.length > 14) continue;
            if (piva && digits === piva) continue;
            if (
                digits.startsWith("0") ||
                digits.startsWith("3") ||
                digits.startsWith("800") ||
                digits.startsWith("39") ||
                digits.startsWith("0039")
            ) {
                return formatItalianPhone(c);
            }
        }
        return "";
    };

    const collectedPhones = [];
    for (const line of expandedLines) {
        if (/\b(?:p\.?\s*i\.?v\.?a\.?|partita\s+iva|vat|codice\s+fiscale|c\.f\.|iban|rea|r\.e\.a\.|sdi|codice\s+univoco|cap\.?\s*soc\.?|fax)\b/i.test(line)) {
            continue;
        }
        const isWaLine = /\b(?:whatsapp|wa)\b/i.test(line);
        const isMobLine = /\b(?:cell\.?|cellulare|mobile|gsm)\b/i.test(line);
        const isTelLine = /\b(?:tel\.?|telefono|fisso|ufficio|phone|numero|chiamaci)\b/i.test(line);

        const segments = line.split(/\s+[–—-]\s+(?=(?:tel|cell|wa|whatsapp|fisso|mobile|\+39|0\d|3\d|800))/i);
        for (const seg of segments) {
            const segWa = /\b(?:whatsapp|wa)\b/i.test(seg);
            const segMob = /\b(?:cell\.?|cellulare|mobile)\b/i.test(seg);
            const segTel = /\b(?:tel\.?|telefono|fisso|ufficio|phone)\b/i.test(seg);
            const p = extractPhoneFromLine(seg);
            if (!p) continue;
            const digits = normalizeDigits(p);
            if (piva && digits === piva) continue;
            collectedPhones.push({
                value: p,
                mobile: isItalianMobile(digits),
                labeledWa: segWa || (segments.length === 1 && isWaLine),
                labeledMob: segMob || (segments.length === 1 && isMobLine),
                labeledTel: segTel || (segments.length === 1 && isTelLine),
            });
        }
    }

    const uniquePhones = [];
    for (const p of collectedPhones) {
        if (!uniquePhones.some((x) => isSamePhone(x.value, p.value))) {
            uniquePhones.push(p);
        }
    }

    const explicitWa = uniquePhones.find((p) => p.labeledWa);
    const explicitTel = uniquePhones.find((p) => p.labeledTel && !p.labeledWa);
    const firstMobile = uniquePhones.find((p) => p.mobile);
    const firstLandline = uniquePhones.find((p) => !p.mobile);

    if (explicitWa && !whatsapp) whatsapp = explicitWa.value;
    if (explicitTel && !telefono) telefono = explicitTel.value;
    if (!telefono) {
        telefono = (firstLandline || uniquePhones[0])?.value || "";
    }
    if (!whatsapp) {
        const mobCandidate =
            uniquePhones.find((p) => p.labeledMob && !isSamePhone(p.value, telefono)) ||
            firstMobile;
        if (mobCandidate) whatsapp = mobCandidate.value;
    }

    // --- 5. Address, CAP, City, Province ---
    let via = "";
    let cap = "";
    let citta = "";
    let provincia = "";
    let indirizzo = "";

    const labeledAddr = extractLabeledValue(
        lines,
        /^(?:indirizzo(?:\s+sede|\s+legale|\s+operativo)?|sede(?:\s+legale|\s+operativa)?|dove\s+siamo|address)\s*:/i
    );
    let addrLine = labeledAddr.value || "";
    let addrLineIndex = labeledAddr.lineIndex;

    if (!addrLine) {
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (URL_WITH_SCHEME_RE.test(line) || EMAIL_RE.test(line)) {
                URL_WITH_SCHEME_RE.lastIndex = 0;
                EMAIL_RE.lastIndex = 0;
                continue;
            }
            if (STREET_PREFIX_RE.test(line)) {
                addrLine = line.replace(/^[📍\s]+/, "").trim();
                addrLineIndex = i;
                break;
            }
        }
    }

    if (addrLine) {
        const nextLine = addrLineIndex >= 0 ? lines[addrLineIndex + 1] : "";
        const cleanFirst = stripMetadataSuffixes(addrLine);
        const combined =
            !/\b\d{5}\b/.test(cleanFirst) &&
            nextLine &&
            /\b\d{5}\b/.test(nextLine) &&
            !EMAIL_RE.test(nextLine) &&
            !LINE_STARTS_WITH_LABEL_RE.test(nextLine)
                ? `${cleanFirst}, ${stripMetadataSuffixes(nextLine)}`
                : cleanFirst;
        EMAIL_RE.lastIndex = 0;

        const cleanAddr = stripTrailingCityDetailsFromAddress(
            combined.split(/\s+[|•·]\s+/)[0]
        );
        const rawParts = cleanAddr.split(",").map((p) => p.trim()).filter(Boolean);

        // Merge house number when written after comma: "Viale Milano, 24 - 36100 Vicenza VI"
        const parts = [...rawParts];
        if (parts.length >= 2 && /^(?:n\.?\s*)?\d+[a-z]?\/?[a-z0-9]*\b|^s\.?n\.?c\.?\b/i.test(parts[1])) {
            const mNumTail = parts[1].match(/^((?:n\.?\s*)?\d+[a-z]?\/?[a-z0-9]*|s\.?n\.?c\.?)(?:[\s–—-]+(.+))?$/i);
            if (mNumTail) {
                parts[0] = `${parts[0]}, ${mNumTail[1].trim()}`;
                if (mNumTail[2]?.trim()) {
                    parts[1] = mNumTail[2].trim();
                } else {
                    parts.splice(1, 1);
                }
            }
        }

        if (parts.length >= 2) {
            via = parts[0];
            const tail = parts.slice(1).join(" ").trim();
            const parsedTail = extractCityAndProvinceFromSegment(tail);
            cap = parsedTail.cap;
            citta = parsedTail.citta;
            provincia = parsedTail.provincia;
            if (!citta && !cap) {
                const fullParsed = extractCityAndProvinceFromSegment(parts[parts.length - 1]);
                cap = fullParsed.cap;
                citta = fullParsed.citta;
                provincia = fullParsed.provincia;
            }
        } else {
            // Single part like "Via Roma 12 - 36100 Vicenza (VI)" or "Via Roma 12 - Vicenza"
            const mSplitCap = cleanAddr.match(/^(.*?)[\s,–—-]+(\d{5}[\s,–—-].+)$/);
            const mSplitDash = cleanAddr.match(/^(.*?)\s+[–—-]\s+([A-Za-zÀ-ÖØ-öø-ÿ'’.\s()-]+)$/);
            if (mSplitCap) {
                via = mSplitCap[1].trim();
                const parsedTail = extractCityAndProvinceFromSegment(mSplitCap[2]);
                cap = parsedTail.cap;
                citta = parsedTail.citta;
                provincia = parsedTail.provincia;
            } else if (mSplitDash) {
                via = mSplitDash[1].trim();
                const parsedTail = extractCityAndProvinceFromSegment(mSplitDash[2]);
                cap = parsedTail.cap;
                citta = parsedTail.citta;
                provincia = parsedTail.provincia;
            } else {
                via = cleanAddr;
            }
        }

        const cityDisplay = [cap, citta, provincia ? `(${provincia})` : ""]
            .filter(Boolean)
            .join(" ");
        if (via && cityDisplay) {
            indirizzo = `${via}, ${cityDisplay}`;
        } else {
            indirizzo = cleanAddr;
        }
    } else {
        for (const line of lines) {
            if (/\b(?:p\.?\s*i\.?v\.?a\.?|partita\s+iva|tel|cell|email|http|rea|sdi)\b/i.test(line)) continue;
            const parsed = extractCityAndProvinceFromSegment(line);
            if (parsed.cap && parsed.citta) {
                cap = parsed.cap;
                citta = parsed.citta;
                provincia = parsed.provincia;
                indirizzo = [cap, citta, provincia ? `(${provincia})` : ""].filter(Boolean).join(" ");
                break;
            }
        }
    }

    const zone = citta || "";

    // --- 6. Company Name ---
    let nome = "";
    const labeledName = extractLabeledValue(
        expandedLines,
        /^(?:nome(?:\s+azienda|\s+ditta)?|azienda|ditta|ragione\s+sociale|denominazione)\s*:/i
    );
    if (labeledName.value) {
        nome = stripMetadataSuffixes(labeledName.value.split(/\s+[|•·]\s+/)[0]).trim();
    } else {
        for (const line of lines) {
            const cleaned = stripMetadataSuffixes(line.replace(/^[•·\-–—*]+\s*/, "").trim());
            if (cleaned.length < 2 || cleaned.length > 90) continue;
            if (NOISE_LINE_RE.test(cleaned)) continue;
            if (LABEL_ONLY_RE.test(cleaned)) continue;
            if (LINE_STARTS_WITH_LABEL_RE.test(cleaned)) continue;
            if (EMAIL_RE.test(cleaned) || URL_WITH_SCHEME_RE.test(cleaned) || WWW_DOMAIN_RE.test(cleaned)) {
                EMAIL_RE.lastIndex = 0;
                URL_WITH_SCHEME_RE.lastIndex = 0;
                WWW_DOMAIN_RE.lastIndex = 0;
                continue;
            }
            if (STREET_PREFIX_RE.test(cleaned)) continue;
            if (HOURS_LINE_RE.test(cleaned)) continue;
            if (/^[\d\s+().-]+$/.test(cleaned)) continue;
            nome = cleaned;
            break;
        }
    }

    // --- 7. Hours ---
    const hourLines = expandedLines.filter((l) => HOURS_LINE_RE.test(l)).slice(0, 3);
    const orari = hourLines
        .map((l) => l.replace(/^orari[o]?(?:\s+di\s+apertura)?\s*:\s*/i, "").trim())
        .filter(Boolean)
        .join(" · ");

    // --- 8. Categories ---
    const categorie = matchCategoriesFromText(raw, lines, availableCategories);

    // --- 9. Description (supports multi-line blocks) ---
    const labeledDesc = extractLabeledBlock(
        lines,
        /^(?:descrizione|chi\s+siamo|presentazione|servizi(?:\s+offerti)?|di\s+cosa\s+ci\s+occupiamo)\s*:/i
    );
    const descParts = [];
    if (labeledDesc) {
        descParts.push(labeledDesc);
    }
    if (codiceFiscale && codiceFiscale !== piva) {
        descParts.push(`C.F.: ${codiceFiscale}`);
    }
    if (orari) {
        descParts.push(`Orari: ${orari}`);
    }
    if (mapsUrl) {
        descParts.push(`Google Maps: ${mapsUrl}`);
    }
    if (socialUrls.length > 0) {
        descParts.push(`Social: ${socialUrls.join(", ")}`);
    }
    const descrizione = descParts.join("\n").trim();

    return {
        nome,
        email,
        pec,
        telefono,
        whatsapp,
        sito,
        piva,
        codice_fiscale: codiceFiscale,
        via,
        cap,
        citta,
        provincia,
        indirizzo,
        zone,
        categorie,
        orari,
        maps_url: mapsUrl,
        social_urls: socialUrls,
        descrizione,
    };
}
