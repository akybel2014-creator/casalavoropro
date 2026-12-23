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
const BARE_DOMAIN_RE = /\b([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)*\.(?:it|com|eu|net|org|info|biz|co|io|srl|pro|tech|online|site|store|shop|cloud|studio|agency|design|build|house|home|services|service))\b(?:\/[^\s<>"')\]|,;]*)?/gi;

const MAPS_HOST_RE = /(?:maps\.google\.|google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl|g\.page\/)/i;
const SOCIAL_HOST_RE = /(?:facebook\.com|fb\.com|instagram\.com|linkedin\.com|tiktok\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|pinterest\.)/i;
const WA_HOST_RE = /(?:wa\.me\/|api\.whatsapp\.com\/)/i;

const STREET_PREFIX_RE = /\b(?:via|viale|v\.le|corso|c\.so|piazza|p\.zza|piazzale|p\.le|largo|vicolo|strada|s\.s\.|s\.p\.|s\.r\.|localit[àa]|loc\.|contrada|c\.da|frazione|fraz\.|zona\s+industriale|z\.i\.|galleria|salita|lungarno|lungotevere|circonvallazione|traversa|borgo|campo|campiello|calle|fondamenta|parco|residenza)\s+[^,\n;|]+/i;

const NOISE_LINE_RE = /^(?:salva|salvato|indicazioni(?:\s+stradali)?|condividi|invia\s+al\s+telefono|chiama|sito\s+web|panoramica|recensioni|foto|informazioni|servizi|prodotti|menu|post|aggiornamenti|aperto(?:\s+24\s+ore)?|chiuso|chiude\s+alle|apre\s+alle|suggerisci\s+una\s+modifica|sei\s+il\s+proprietario|aggiungi\s+|segnala\s+|valutazione|scrivi\s+una\s+recensione|\d[.,]\d(?:\s*\(\d+\))?|\(\d+\)|[•·⋅]+|menu\s+principale)$/i;

const LABEL_ONLY_RE = /^(?:nome|azienda|ditta|ragione\s+sociale|indirizzo|sede(?:\s+legale|\s+operativa)?|telefono|tel\.?|cell\.?|cellulare|mobile|whatsapp|wa|email|e-mail|mail|pec|sito(?:\s+web)?|web|website|url|p\.?\s*iva|partita\s+iva|vat|c\.?\s*f\.?|codice\s+fiscale|orari(?:\s+di\s+apertura)?|categoria|settore|descrizione|info|chi\s+siamo|contatti|social|google\s+maps|mappa)\s*:?$/i;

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

const HOURS_LINE_RE = /^(?:orari(?:\s+di\s+apertura)?\s*:|lun(?:ed[ìi])?|mar(?:ted[ìi])?|mer(?:coled[ìi])?|gio(?:ved[ìi])?|ven(?:erd[ìi])?|sab(?:ato)?|dom(?:enica)?|lun\s*[-–—]\s*(?:ven|sab|dom)|dal\s+luned[ìi]|aperto\s+(?:24\s*h|tutti\s+i\s+giorni|dal)|h\s*24|24\s*\/\s*7)/i;

const CF_RE = /\b([A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z])\b/i;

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
    if (trimmed.startsWith("+")) return trimmed.replace(/[./()]+/g, " ").replace(/\s+/g, " ").trim();
    if (digitsOnly.startsWith("0039") && digitsOnly.length >= 12) {
        return `+39 ${trimmed.replace(/^0039\s*/, "").replace(/[./()-]+/g, " ").replace(/\s+/g, " ").trim()}`;
    }
    const clean = trimmed.replace(/[./()]+/g, " ").replace(/\s+/g, " ").trim();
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

function extractCityAndProvinceFromSegment(segment) {
    const seg = String(segment || "").trim();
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

        // Sometimes the province is right at the end of candCity: "Vicenza VI"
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
    const mCityProv = seg.match(
        /^([A-Za-zÀ-ÖØ-öø-ÿ'’.\s-]{2,40}?)[\s,–—-]*\(([A-Z]{2})\)\s*$/
    ) || seg.match(
        /^([A-Za-zÀ-ÖØ-öø-ÿ'’.\s-]{2,40}?)[\s,–—-]+([A-Z]{2})\s*$/
    );
    if (mCityProv && ITALIAN_PROVINCES.has(mCityProv[2].toUpperCase())) {
        citta = mCityProv[1].replace(/\b(?:italia|italy)\b$/i, "").replace(/[\s,–—-]+$/, "").trim();
        provincia = mCityProv[2].toUpperCase();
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
                // Partial match against availableCategories
                const partial = cleanAvailable.find(
                    (c) =>
                        c.toLowerCase().includes(p.toLowerCase()) ||
                        p.toLowerCase().includes(c.toLowerCase())
                );
                if (partial) addCat(partial);
            }
        }
    }

    // 2. Direct name match of available categories in the first few lines (Google Maps often puts category on line 2)
    const headerSample = lines.slice(0, 6).join(" \n ").toLowerCase();
    for (const cat of cleanAvailable) {
        if (cat.length < 4) continue;
        const catLow = cat.toLowerCase();
        if (headerSample.includes(catLow)) {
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
    const raw = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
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
        .map((l) => l.replace(/^[\u200E\u200F\uFEFF]+/, "").trim())
        .filter(Boolean);

    // --- 1. Emails & PEC ---
    const emailMatches = [...new Set((raw.match(EMAIL_RE) || []).map((e) => e.trim().toLowerCase()))];
    let pec = "";
    let email = "";

    const labeledPec = extractLabeledValue(lines, /^p\.?\s*e\.?\s*c\.?\s*:/i);
    if (labeledPec.value) {
        const m = labeledPec.value.match(EMAIL_RE);
        if (m && m[0]) pec = m[0].toLowerCase();
    }
    const labeledEmail = extractLabeledValue(lines, /^(?:e-?mail|mail|posta(?:\s+elettronica)?)\s*:/i);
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
        /\b(?:p\.?\s*iva|partita\s+iva|p\.i\.|c\.?f\.?\s*[/e]\s*p\.?\s*iva|vat(?:\s*id|\s*no\.?)?)\s*[:.#-]?\s*(?:IT\s*)?(\d[\d\s.]{9,14}\d)\b/i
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
        // Look for an isolated 11-digit number that is not prefixed by +39 / tel / cell
        for (const line of lines) {
            if (/(?:tel|cell|phone|wa|whatsapp|fax|iban|sdi|rea)\b/i.test(line)) continue;
            const m = line.match(/(?<![+\d])(\d{11})(?!\d)/);
            if (m && !m[1].startsWith("393") && !m[1].startsWith("390")) {
                piva = m[1];
                break;
            }
        }
    }

    let codiceFiscale = "";
    const cfLabeled = raw.match(/\b(?:c\.?\s*f\.?|codice\s+fiscale)\s*[:.#-]?\s*([A-Z0-9]{11,16})\b/i);
    if (cfLabeled) {
        const val = cfLabeled[1].toUpperCase();
        if (val.length === 16 || val.length === 11) codiceFiscale = val;
    }
    if (!codiceFiscale) {
        const cfMatch = raw.match(CF_RE);
        if (cfMatch) codiceFiscale = cfMatch[1].toUpperCase();
    }

    // --- 3. Website, Google Maps, Social, wa.me ---
    // Strip emails first so domains after "@" never become websites.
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
    // Bare domains only if not already covered by a full URL / www match
    const lowerCollected = allUrls.map((u) => u.toLowerCase()).join(" ");
    for (const m of textWithoutEmails.match(BARE_DOMAIN_RE) || []) {
        const low = m.toLowerCase();
        if (/\b(?:s\.r\.l|s\.p\.a|s\.n\.c|s\.a\.s)\b/i.test(low)) continue;
        if (lowerCollected.includes(low)) continue;
        if (/(?:pec|legalmail|postecert|arubapec)\.it$/i.test(low)) continue;
        if (/^(?:gmail|yahoo|hotmail|outlook|icloud|libero|virgilio|tiscali|alice|fastwebnet)\./i.test(low)) continue;
        // Skip Italian filename/abbreviation artifacts like "d.lgs", "n.01"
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
        const labeledSite = extractLabeledValue(lines, /^(?:sito(?:\s+web)?|web|website|url)\s*:/i);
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

    const phoneTokenRe = /(?:\+39|0039|\+?\d{2,4})?[\s.-]*(?:\(0\d{1,3}\)|0\d{1,3}|3\d{2})[\s.-]*\d{2,4}[\s.-]*\d{2,4}(?:[\s.-]*\d{1,4})?/g;

    const extractPhoneFromLine = (line) => {
        if (!line) return "";
        const sanitized = line
            .replace(EMAIL_RE, " ")
            .replace(URL_WITH_SCHEME_RE, " ")
            .replace(/\b\d{5}\b/g, " "); // avoid CAP
        const candidates = sanitized.match(phoneTokenRe) || [];
        for (const c of candidates) {
            const digits = normalizeDigits(c);
            if (digits.length < 8 || digits.length > 14) continue;
            if (piva && digits === piva) continue;
            if (digits.startsWith("0") || digits.startsWith("3") || digits.startsWith("39") || digits.startsWith("0039")) {
                return formatItalianPhone(c);
            }
        }
        return "";
    };

    const collectedPhones = [];
    for (const line of lines) {
        if (/\b(?:p\.?\s*iva|partita\s+iva|vat|codice\s+fiscale|c\.f\.|iban|rea|sdi|codice\s+univoco|fax)\b/i.test(line)) {
            continue;
        }
        const isWaLine = /\b(?:whatsapp|wa)\b/i.test(line);
        const isMobLine = /\b(?:cell\.?|cellulare|mobile|gsm)\b/i.test(line);
        const isTelLine = /\b(?:tel\.?|telefono|fisso|ufficio|phone|numero|chiamaci)\b/i.test(line);

        // If a line contains multiple phone segments separated by "/" or "|" or "-", handle each segment
        const segments = line.split(/[|;]+|\s+[–—-]\s+(?=(?:tel|cell|wa|whatsapp|fisso|mobile|\+39|0\d|3\d))/i);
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

    // Deduplicate collected phones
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
        // Sometimes Google Maps splits street and CAP/City across two lines
        const nextLine = addrLineIndex >= 0 ? lines[addrLineIndex + 1] : "";
        const combined =
            !/\b\d{5}\b/.test(addrLine) &&
            nextLine &&
            /\b\d{5}\b/.test(nextLine) &&
            !EMAIL_RE.test(nextLine)
                ? `${addrLine}, ${nextLine}`
                : addrLine;
        EMAIL_RE.lastIndex = 0;

        // Clean trailing "Italia" and pipe separators
        const cleanAddr = stripTrailingCityDetailsFromAddress(
            combined.split(/\s+[|•·]\s+/)[0]
        );
        const parts = cleanAddr.split(",").map((p) => p.trim()).filter(Boolean);

        if (parts.length >= 2) {
            via = parts[0];
            const tail = parts.slice(1).join(" ").trim();
            const parsedTail = extractCityAndProvinceFromSegment(tail);
            cap = parsedTail.cap;
            citta = parsedTail.citta;
            provincia = parsedTail.provincia;
            // Handle "Via Roma 12 - 36100 Vicenza (VI)" if street itself had a dash
            if (!citta && !cap) {
                const fullParsed = extractCityAndProvinceFromSegment(parts[parts.length - 1]);
                cap = fullParsed.cap;
                citta = fullParsed.citta;
                provincia = fullParsed.provincia;
            }
        } else {
            // Single part like "Via Roma 12 36100 Vicenza VI" or "Via Roma 12 - 36100 Vicenza (VI)"
            const mSplit = cleanAddr.match(/^(.*?)[\s–—-]+(\d{5}[\s,–—-].+)$/);
            if (mSplit) {
                via = mSplit[1].trim();
                const parsedTail = extractCityAndProvinceFromSegment(mSplit[2]);
                cap = parsedTail.cap;
                citta = parsedTail.citta;
                provincia = parsedTail.provincia;
            } else {
                via = cleanAddr;
            }
        }

        // Compose clean full address ready for geocoding in AdminAziendePanel
        const cityDisplay = [cap, citta, provincia ? `(${provincia})` : ""]
            .filter(Boolean)
            .join(" ");
        if (via && cityDisplay) {
            indirizzo = `${via}, ${cityDisplay}`;
        } else {
            indirizzo = cleanAddr;
        }
    } else {
        // No street line found, still try to extract standalone CAP + City + Province
        for (const line of lines) {
            if (/\b(?:p\.?\s*iva|partita\s+iva|tel|cell|email|http)/i.test(line)) continue;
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
        lines,
        /^(?:nome(?:\s+azienda|\s+ditta)?|azienda|ditta|ragione\s+sociale|denominazione)\s*:/i
    );
    if (labeledName.value) {
        nome = labeledName.value.split(/\s+[|•·]\s+/)[0].trim();
    } else {
        for (const line of lines) {
            const cleaned = line.replace(/^[•·\-–—*]+\s*/, "").trim();
            if (cleaned.length < 2 || cleaned.length > 90) continue;
            if (NOISE_LINE_RE.test(cleaned)) continue;
            if (LABEL_ONLY_RE.test(cleaned)) continue;
            if (/^(?:e-?mail|mail|pec|tel\.?|telefono|cell\.?|whatsapp|wa|sito|web|p\.?\s*iva|partita\s+iva|c\.?\s*f\.?|codice\s+fiscale|indirizzo|sede|orari|categoria|settore|descrizione)\s*:/i.test(cleaned)) continue;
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
    const hourLines = lines.filter((l) => HOURS_LINE_RE.test(l)).slice(0, 3);
    const orari = hourLines
        .map((l) => l.replace(/^orari(?:\s+di\s+apertura)?\s*:\s*/i, "").trim())
        .filter(Boolean)
        .join(" · ");

    // --- 8. Categories ---
    const categorie = matchCategoriesFromText(raw, lines, availableCategories);

    // --- 9. Description ---
    const labeledDesc = extractLabeledValue(
        lines,
        /^(?:descrizione|chi\s+siamo|presentazione|servizi(?:\s+offerti)?|di\s+cosa\s+ci\s+occupiamo)\s*:/i
    );
    const descParts = [];
    if (labeledDesc.value) {
        descParts.push(labeledDesc.value);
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
