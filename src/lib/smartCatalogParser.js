import {
    PRODUCT_CATEGORY_TREE,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";

const NOISE_LINE_PATTERNS = [
    /^(?:accetta(?:\s+tutti)?|rifiuta(?:\s+tutti)?|gestisci(?:\s+preferenze)?|impostazioni|consenti)(?:\s+(?:i|le))?\s*(?:cookie|preferenze)?$/i,
    /^(?:accetta|rifiuta|gestisci|consenti)\b.*\bcookie\b/i,
    /^(?:cookie\s+policy|privacy\s+policy|termini\s+e\s+condizioni|informativa\s+privacy|note\s+legali)$/i,
    /^(?:accedi|registrati|login|logout|carrello|il\s+mio\s+account|area\s+riservata|lista\s+desideri|preferiti|confronta)$/i,
    /^(?:home|chi\s+siamo|contatti|dove\s+siamo|lavora\s+con\s+noi|blog|faq|aiuto|assistenza|menu|cerca|ricerca|filtra|ordina\s+per|mostra\s+tutti|torna\s+su|vai\s+al\s+contenuto)$/i,
    /^(?:seguici\s+su|condividi\s+su)\b.*$/i,
    /^(?:iscriviti\s+alla\s+newsletter|newsletter|tutti\s+i\s+diritti\s+riservati|copyright|©\s*\d{4}.*|p\.?\s*iva\s*[:\s]*(?:it)?\s*\d+)$/i,
    /^(?:aggiungi\s+al\s+carrello|vai\s+alla\s+scheda|scopri\s+di\s+pi[uù]|leggi\s+tutto|dettagli\s+prodotto|scheda\s+tecnica\s+pdf|scarica\s+brochure)$/i,
    /^(?:utilizziamo\s+i\s+cookie|questo\s+sito\s+utilizza\s+cookie|proseguendo\s+la\s+navigazione)/i,
];

const NOISE_FRAGMENT_REGEX = /\b(?:accetta(?:\s+tutti)?(?:\s+i)?\s+cookie|rifiuta(?:\s+tutti)?(?:\s+i)?\s+cookie|gestisci(?:\s+preferenze)?(?:\s+i)?\s+cookie|cookie\s+policy|privacy\s+policy|termini\s+e\s+condizioni|informativa\s+privacy|aggiungi\s+al\s+carrello|iscriviti\s+alla\s+newsletter|tutti\s+i\s+diritti\s+riservati|p\.?\s*iva\s*[:\s]*(?:it)?\s*\d{8,13}|seguici\s+su\s+(?:instagram|facebook|linkedin|youtube|tiktok|twitter|x))\b/gi;

const NAV_TOKEN_PATTERN = /^(?:menu|home|chi\s+siamo|contatti|dove\s+siamo|lavora\s+con\s+noi|blog|faq|aiuto|assistenza|cerca|ricerca|filtra|accedi|registrati|login|logout|carrello|area\s+riservata|preferiti|confronta|instagram|facebook|linkedin|youtube|tiktok|copyright|©\s*\d{4})$/i;

const MACRO_SYNONYM_KEYWORDS = {
    Edilizia: [
        "betoniera", "betoniere", "impastatrice", "impastatrici", "malta", "calcestruzzo", "cemento",
        "martello demolitore", "demolitore", "demolizione", "tassellatore", "scalpellatore", "picconatore",
        "levigatrice", "levigatrici", "scanalatrice", "carteggiatrice", "fresatrice", "pialla",
        "carotatrice", "carotaggio", "troncatrice", "tagliapiastrelle", "tagliasfalto", "tagliamuri", "sega circolare", "flessibile", "smerigliatrice",
        "costipatore", "piastra vibrante", "vibrocostipatore", "vibratore calcestruzzo", "rullo compattatore",
        "ponteggio", "ponteggi", "puntelli", "casseforme", "casseratura", "cavalletto",
        "livella laser", "tracciatore", "distanziometro", "teodolite", "stazione totale",
        "trapano", "avvitatore", "saldatrice", "cantiere", "attrezzo edile", "edile", "edilizia",
    ],
    Movimentazione: [
        "piattaforma aerea", "piattaforme aeree", "piattaforma articolata", "piattaforma telescopica", "pantografo", "ragno", "cestello", "autocarrata",
        "trabattello", "trabattelli", "scala professionale", "scale professionali", "scala telescopica",
        "transpallet", "transpallet elettrico", "transpallet manuale",
        "stoccatore", "stoccatori", "stoccatore elettrico", "stoccatori elettrici", "stoccatore elettrico autocaricante", "stoccatori elettrici autocaricanti",
        "carrello elevatore", "carrelli elevatori", "carrelli elevatori elettrici", "carrello elevatore elettrico", "carrelli elevatori diesel", "carrello elevatore diesel",
        "muletto", "muletti", "sollevatore telescopico", "merlo", "manitou", "jlg", "genie", "haulotte",
        "miniescavatore", "miniescavatori", "escavatore", "minipala", "pala gommata", "bobcat", "dumper", "mini dumper", "minidumper", "movimento terra", "terna", "ruspa",
        "argano", "argani", "paranco", "paranchi", "gru", "sollevamento carichi", "elevatore a bandiera",
        "rampa di carico", "rampe di carico", "carrello trasporto", "ventosa", "sollevatore lastre",
    ],
    Giardinaggio: [
        "motosega", "motoseghe", "potatore", "potatori", "svettatoio", "abbattimento",
        "biotrituratore", "biotrituratori", "cippatrice", "cippatrici", "trituratore",
        "rasaerba", "tagliaerba", "tosaerba", "trattorino", "decespugliatore", "decespugliatori", "arieggiatore",
        "tagliasiepi", "soffiatore", "soffiatori", "aspirafoglie",
        "trivella", "trivelle", "motozappa", "motozappe", "motocoltivatore", "motocoltivatori", "fresa terreno",
        "semente", "sementi", "terriccio", "terricci", "concime", "concimi", "prato",
        "irrigazione", "pompa giardino", "elettropompa", "motopompa", "giardinaggio", "giardino", "verde",
    ],
    "Climatizzazione ed eventi": [
        "riscaldatore", "riscaldatori", "generatore aria calda", "cannone aria calda", "stufa a fungo", "fungo riscaldante",
        "condizionatore", "condizionatori", "raffrescatore", "raffrescatori", "climatizzatore", "climatizzazione",
        "deumidificatore", "deumidificatori", "essiccatore", "essiccatori",
        "ventilatore", "ventilatori", "estrattore d'aria", "estrattori d'aria",
        "gazebo", "tendone", "tendoni", "copertura eventi", "tensostruttura", "pagoda",
        "tavoli", "sedie", "panchine", "transenne", "palco", "allestimento", "allestimenti", "eventi",
    ],
    "Illuminazione e generatori": [
        "torre faro", "torri faro", "faro led", "fari da cantiere", "proiettore led", "illuminazione",
        "gruppo elettrogeno", "gruppi elettrogeni", "generatore di corrente", "generatore silenziato", "motogeneratore", "genset",
        "caricabatterie", "avviatore", "power station", "batteria portatile",
        "quadro elettrico", "quadri elettrici", "prolunga industriale", "avvolgicavo", "presa cee",
        "compressore", "compressori", "motocompressore", "utensili pneumatici", "pistola pneumatica",
    ],
    Pulizia: [
        "idropulitrice", "idropulitrici", "acqua calda", "acqua fredda", "alta pressione",
        "lavasciuga", "lavapavimenti", "lavasciuga pavimenti",
        "monospazzola", "monospazzole", "lucidatrice", "lucidatrici",
        "aspiratore industriale", "aspiratori industriali", "aspirapolvere industriale", "aspiraliquidi", "aspirapolveri",
        "spazzatrice", "spazzatrici", "motoscopa",
        "generatore di vapore", "sanificazione", "pulitore a vapore", "ozonizzatore", "pulizia",
    ],
    Autonoleggio: [
        "furgone chiuso", "furgoni chiusi", "furgone passo lungo", "furgone passo medio", "ducato", "daily", "sprinter", "transit",
        "furgone cassonato", "cassone fisso", "ribaltabile", "autocarro", "iveco",
        "sponda idraulica", "sponda caricatrice",
        "pulmino 9 posti", "pulmini 9 posti", "minivan 9 posti", "navetta",
        "autovettura", "autovetture", "veicolo commerciale", "veicoli commerciali", "autonoleggio", "furgone",
        "rimorchio", "rimorchi", "carrello appendice", "porta attrezzature",
    ],
    "Vendita & Usato": [
        "ex noleggio", "ex-noleggio", "fine noleggio", "flotta usata",
        "attrezzatura usata", "attrezzi usati", "in vendita", "occasione", "usato garantito",
        "ricambi", "ricambio", "accessori", "stock materiali", "lotto",
    ],
};

function normalizeMatchText(str) {
    return String(str || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\p{L}\p{N}\s€/+.,:-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function scorePhraseMatch(haystack, phrase) {
    const cleanPhrase = normalizeMatchText(phrase);
    if (!cleanPhrase || cleanPhrase.length < 3) return 0;
    const exactRe = new RegExp(`(?:^|\\s)${escapeRegExp(cleanPhrase)}(?:$|\\s)`, "i");
    if (exactRe.test(haystack)) return 8 + Math.min(6, cleanPhrase.split(" ").length * 2);
    if (haystack.includes(cleanPhrase)) return 4;
    return 0;
}

export function inferCategoryAndSubcategory(text, fallbackCat = "", tipo = "noleggio", titleText = "") {
    const cleanText = normalizeMatchText(text);
    const cleanTitle = normalizeMatchText(titleText);
    const defaultRoot =
        fallbackCat || (tipo === "noleggio" ? "Edilizia" : "Vendita & Usato");

    if (!cleanText && !cleanTitle) {
        const fallbackNode = resolveProductCategoryNode(null, defaultRoot);
        return {
            categoria: fallbackNode?.root_nome || defaultRoot,
            sottocategoria: fallbackNode?.sub_path || "",
            categoria_slug: fallbackNode?.slug || "",
            categoria_path: fallbackNode?.path || defaultRoot,
        };
    }

    const haystack = cleanText || cleanTitle;
    let bestRoot = null;
    let bestRootScore = 0;
    let bestLeaf = null;
    let bestLeafScore = 0;

    for (const root of PRODUCT_CATEGORY_TREE) {
        let rootScore = scorePhraseMatch(haystack, root.nome) * 2;
        if (cleanTitle) rootScore += scorePhraseMatch(cleanTitle, root.nome) * 4;
        const keywords = MACRO_SYNONYM_KEYWORDS[root.nome] || [];
        for (const kw of keywords) {
            rootScore += scorePhraseMatch(haystack, kw);
            if (cleanTitle) {
                rootScore += scorePhraseMatch(cleanTitle, kw) * 3;
            }
        }

        for (const child of root.children || []) {
            let childScore = scorePhraseMatch(haystack, child.nome) * 3;
            if (cleanTitle) childScore += scorePhraseMatch(cleanTitle, child.nome) * 5;
            const tokens = normalizeMatchText(child.nome)
                .split(/[\s,()/-]+/)
                .filter((t) => t.length >= 4 && !["macchine", "attrezzature", "vendita", "accessori", "professionali", "portatili", "industriali"].includes(t));
            for (const tok of tokens) {
                const stem = tok.length >= 6 ? tok.slice(0, -1) : tok;
                if (haystack.includes(tok) || (stem.length >= 5 && haystack.includes(stem))) {
                    childScore += 4;
                }
                if (cleanTitle && (cleanTitle.includes(tok) || (stem.length >= 5 && cleanTitle.includes(stem)))) {
                    childScore += 10;
                }
            }
            if (childScore > 0) {
                rootScore += Math.min(childScore, 24);
            }
            if (childScore > bestLeafScore) {
                bestLeafScore = childScore;
                bestLeaf = child;
            }
        }

        if (rootScore > bestRootScore) {
            bestRootScore = rootScore;
            bestRoot = root;
        }
    }

    // Se un nodo foglia ha un punteggio forte, usa il suo root reale per evitare mismatch
    if (bestLeaf && bestLeafScore >= 8) {
        const parentRoot = PRODUCT_CATEGORY_TREE.find((r) => r.nome === bestLeaf.root_nome);
        if (parentRoot && (bestLeafScore >= bestRootScore || bestRoot?.nome === parentRoot.nome)) {
            return {
                categoria: parentRoot.nome,
                sottocategoria: bestLeaf.sub_path || bestLeaf.nome,
                categoria_slug: bestLeaf.slug,
                categoria_path: bestLeaf.path,
            };
        }
    }

    if (bestRoot && bestRootScore > 0) {
        // Cerca comunque la miglior sottocategoria dentro bestRoot
        let bestChildInRoot = null;
        let bestChildScore = 0;
        for (const child of bestRoot.children || []) {
            let s = scorePhraseMatch(haystack, child.nome) * 3;
            if (cleanTitle) s += scorePhraseMatch(cleanTitle, child.nome) * 5;
            const tokens = normalizeMatchText(child.nome)
                .split(/[\s,()/-]+/)
                .filter((t) => t.length >= 4);
            for (const tok of tokens) {
                const stem = tok.length >= 6 ? tok.slice(0, -1) : tok;
                if (haystack.includes(tok) || (stem.length >= 5 && haystack.includes(stem))) s += 3;
                if (cleanTitle && (cleanTitle.includes(tok) || (stem.length >= 5 && cleanTitle.includes(stem)))) s += 8;
            }
            if (s > bestChildScore) {
                bestChildScore = s;
                bestChildInRoot = child;
            }
        }
        if (bestChildInRoot && bestChildScore >= 4) {
            return {
                categoria: bestRoot.nome,
                sottocategoria: bestChildInRoot.sub_path || bestChildInRoot.nome,
                categoria_slug: bestChildInRoot.slug,
                categoria_path: bestChildInRoot.path,
            };
        }
        return {
            categoria: bestRoot.nome,
            sottocategoria: "",
            categoria_slug: bestRoot.slug,
            categoria_path: bestRoot.path,
        };
    }

    const fallbackNode = resolveProductCategoryNode(null, defaultRoot);
    return {
        categoria: fallbackNode?.root_nome || defaultRoot,
        sottocategoria: fallbackNode?.sub_path || "",
        categoria_slug: fallbackNode?.slug || "",
        categoria_path: fallbackNode?.path || defaultRoot,
    };
}

function parseItalianPriceNumber(rawNumStr) {
    let cleaned = String(rawNumStr || "").replace(/[€$\s]/g, "").trim();
    if (!cleaned) return null;
    if (cleaned.includes(",") && cleaned.includes(".")) {
        if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
            cleaned = cleaned.replace(/\./g, "").replace(",", ".");
        } else {
            cleaned = cleaned.replace(/,/g, "");
        }
    } else if (cleaned.includes(",")) {
        const afterComma = cleaned.split(",")[1] || "";
        if (afterComma.length <= 2) {
            cleaned = cleaned.replace(",", ".");
        } else {
            cleaned = cleaned.replace(/,/g, "");
        }
    } else if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
        cleaned = cleaned.replace(/\./g, "");
    }
    const n = Number(cleaned);
    if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return null;
    return Math.round(n * 100) / 100;
}

const SPURIOUS_LINE_PATTERNS = [
    /^\s*(?:#\s*\d+|n\.?\s*\d+|\d{1,6}(?:[.,]\d{1,2})?)\s*$/i,
    /^\s*(?:pag(?:ina)?\.?\s*\d+(?:\s*(?:di|su|\/)\s*\d+)?|\d+\s*\/\s*\d+|\d+\s*[-–]\s*\d+\s*(?:di|su)\s*\d+)\s*$/i,
    /^\s*\(?\d{1,5}\)?\s*(?:prodotti|articoli|mezzi|risultati|annunci|elementi|schede|foto|immagini|recensioni|voti|preferiti)(?:\s+trovat[ioe])?\s*$/i,
    /^\s*(?:risultati|prodotti|articoli|totale)\s*[:\-]?\s*\d{1,5}\s*$/i,
    /^\s*[(\[]\s*\d{1,4}\s*[)\]]\s*$/,
    /^\s*(?:€|eur|euro|\+|-|•|\.\.\.|…)\s*$/i,
    /^\s*(?:disponibile|non\s+disponibile|in\s+stock|esaurito|confronta(?:\s*\(\d+\))?|vedi\s+scheda|apri\s+scheda|mostra\s+altro|carica\s+altri|filtri\s+attivi|azzera\s+filtri)\s*$/i,
];

export function isSpuriousCatalogLine(line) {
    const clean = String(line || "").trim();
    if (!clean) return false;
    if (/^[-=*_]{3,}$/.test(clean) || /^https?:\/\//i.test(clean)) return false;
    if (SPURIOUS_LINE_PATTERNS.some((re) => re.test(clean))) return true;
    const hasPriceCue = /(?:€|eur|euro)\s*\d|\d\s*(?:€|eur|euro)/i.test(clean);
    if (!hasPriceCue && !/[a-zà-ù]{2,}/i.test(clean)) {
        return true;
    }
    return false;
}

export function normalizeCatalogDuplicateKey(title) {
    return String(title || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
}

export function extractPricingFromText(text, forcedTipo = "auto", defaultIvaInclusa = false) {
    const raw = String(text || "");
    const lower = raw.toLowerCase();

    // Estrai eventuale cauzione separata per non confonderla con la tariffa
    let cauzione = "";
    const cauzioneMatch = raw.match(/\bcauzione\s*[:\-]?\s*(?:€|eur|euro)?\s*(\d[\d.,]*)/i);
    if (cauzioneMatch) {
        const cNum = parseItalianPriceNumber(cauzioneMatch[1]);
        if (cNum !== null && cNum > 0) cauzione = String(cNum);
    }

    // Rimuovi righe/frammenti cauzione dal testo per la lettura del prezzo principale
    const withoutCauzione = raw.replace(/\bcauzione\s*[:\-]?\s*(?:€|eur|euro)?\s*\d[\d.,]*(?:\s*€)?/gi, " ");

    const hasIvaInclusaCue = /\b(?:iva\s*(?:inclusa|compresa|incl\.?)|inclus[oa]\s*iva|compres[oa]\s*iva|i\.i\.?)\b/i.test(withoutCauzione);
    const hasIvaEsclusaCue = /(?:\+\s*iva\b|\biva\s*(?:esclusa|escl\.?)|\besclus[oa]\s*iva|\bpi[uù]\s*iva|\bi\.e\.?\b)/i.test(withoutCauzione);
    const iva_inclusa = hasIvaInclusaCue && !hasIvaEsclusaCue ? true : hasIvaEsclusaCue ? false : Boolean(defaultIvaInclusa);

    const hasHourlyCue = /\b(?:all['’]ora|l['’]ora|per\s+ora|orari[oa]|\/\s*ora|\/\s*h\b|€\s*\/\s*h\b)/i.test(withoutCauzione);
    const hasDailyCue = /\b(?:al\s+giorno|giornalier[oa]|per\s+giorno|a\s+giornata|\/\s*giorno|\/\s*gg\b|\/\s*d[iì]\b)/i.test(withoutCauzione);
    const hasRentalCue =
        hasHourlyCue ||
        hasDailyCue ||
        /\b(?:noleggio|noleggiare|tariffa|affitto|nolo|cauzione)\b/i.test(lower);
    const hasUsedCue = /\b(?:usato|usata|usati|usate|ex[- ]?noleggio|seconda\s+mano|revisionato)\b/i.test(lower);
    const hasNewCue = /\b(?:nuovo|nuova|nuovi|nuove|in\s+vendita|listino\s+vendita|acquisto|acquista)\b/i.test(lower);

    let tipo = forcedTipo;
    if (!tipo || tipo === "auto") {
        if (hasRentalCue && !/\b(?:ex[- ]?noleggio|in\s+vendita)\b/i.test(lower)) {
            tipo = "noleggio";
        } else if (hasUsedCue) {
            tipo = "usato";
        } else if (hasNewCue) {
            tipo = "nuovo";
        } else {
            tipo = "noleggio";
        }
    }

    const asksForInfo = /\b(?:chiedi\s+info|prezzo\s+su\s+richiesta|su\s+richiesta|a\s+richiesta|richiedi\s+preventivo|preventivo\s+gratuito|trattativa(?:\s+riservata)?|da\s+concordare|contattaci\s+per\s+(?:il\s+)?prezzo)\b/i.test(
        withoutCauzione
    );

    // 1. Cerca tariffe orarie esplicite
    const hourlyPatterns = [
        /(?:€|eur|euro)\s*(\d[\d.,]*)\s*(?:\+\s*iva|iva\s*(?:esclusa|inclusa|compresa))?\s*(?:\/|al|all['’]|per)?\s*(?:ora|ore|h)\b/i,
        /(\d[\d.,]*)\s*(?:€|eur|euro)\s*(?:\+\s*iva|iva\s*(?:esclusa|inclusa|compresa))?\s*(?:\/|al|all['’]|per)?\s*(?:ora|ore|h)\b/i,
        /(?:tariffa\s+oraria|prezzo\s+orario|all['’]ora)\s*[:\-]?\s*(?:€|eur|euro)?\s*(\d[\d.,]*)/i,
    ];
    for (const re of hourlyPatterns) {
        const m = withoutCauzione.match(re);
        if (m) {
            const p = parseItalianPriceNumber(m[1]);
            if (p !== null && p > 0) {
                return {
                    tipo: forcedTipo && forcedTipo !== "auto" ? forcedTipo : "noleggio",
                    modalita_prezzo: tipo === "noleggio" || !forcedTipo || forcedTipo === "auto" ? "ora" : "fisso",
                    unita_misura: tipo === "noleggio" || !forcedTipo || forcedTipo === "auto" ? "ora" : "fisso",
                    chiedi_info: false,
                    prezzo: String(p),
                    iva_inclusa,
                    cauzione,
                };
            }
        }
    }

    // 2. Cerca tariffe giornaliere esplicite
    const dailyPatterns = [
        /(?:€|eur|euro)\s*(\d[\d.,]*)\s*(?:\+\s*iva|iva\s*(?:esclusa|inclusa|compresa))?\s*(?:\/|al|a|per)?\s*(?:giorno|giornata|gg|d[iì])\b/i,
        /(\d[\d.,]*)\s*(?:€|eur|euro)\s*(?:\+\s*iva|iva\s*(?:esclusa|inclusa|compresa))?\s*(?:\/|al|a|per)?\s*(?:giorno|giornata|gg|d[iì])\b/i,
        /(?:tariffa\s+giornaliera|prezzo\s+al\s+giorno|al\s+giorno)\s*[:\-]?\s*(?:€|eur|euro)?\s*(\d[\d.,]*)/i,
    ];
    for (const re of dailyPatterns) {
        const m = withoutCauzione.match(re);
        if (m) {
            const p = parseItalianPriceNumber(m[1]);
            if (p !== null && p > 0) {
                return {
                    tipo: forcedTipo && forcedTipo !== "auto" ? forcedTipo : "noleggio",
                    modalita_prezzo: tipo === "noleggio" || !forcedTipo || forcedTipo === "auto" ? "giorno" : "fisso",
                    unita_misura: tipo === "noleggio" || !forcedTipo || forcedTipo === "auto" ? "giorno" : "fisso",
                    chiedi_info: false,
                    prezzo: String(p),
                    iva_inclusa,
                    cauzione,
                };
            }
        }
    }

    // 3. Cerca prezzo generico con valuta o etichetta
    const genericPatterns = [
        /(?:prezzo|tariffa|costo|listino|vendita)\s*[:\-]?\s*(?:€|eur|euro)?\s*(\d[\d.,]*)/i,
        /(?:€|(?:eur|euro)\b)\s*(\d[\d.,]*)/i,
        /(\d[\d.,]*)\s*(?:€|(?:eur|euro)\b)/i,
    ];
    for (const re of genericPatterns) {
        const m = withoutCauzione.match(re);
        if (m) {
            const p = parseItalianPriceNumber(m[1]);
            if (p !== null && p > 0) {
                const isRent = tipo === "noleggio";
                const rentMode = hasHourlyCue ? "ora" : "giorno";
                return {
                    tipo,
                    modalita_prezzo: isRent ? rentMode : "fisso",
                    unita_misura: isRent ? rentMode : "fisso",
                    chiedi_info: false,
                    prezzo: String(p),
                    iva_inclusa,
                    cauzione,
                };
            }
        }
    }

    // 4. Nessun prezzo numerico o richiesta info/preventivo -> Chiedi info automatico
    const isRent = tipo === "noleggio";
    return {
        tipo,
        modalita_prezzo: "chiedi_info",
        unita_misura: isRent ? "giorno" : "fisso",
        chiedi_info: true,
        prezzo: "",
        iva_inclusa,
        cauzione,
        inferredInfoOnly: asksForInfo || true,
    };
}

export function extractContactsAndLocation(text, defaults = {}) {
    const raw = String(text || "");
    const emailMatch = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const email = emailMatch ? emailMatch[0].toLowerCase().trim() : String(defaults.defaultEmail || "").trim();

    let phone = "";
    const phoneLabeled = raw.match(
        /(?:tel(?:efono)?|cell(?:ulare)?|whatsapp|wa|contatto|chiama)\s*[:\-]?\s*(\+?\d[\d\s.\-/]{7,17}\d)/i
    );
    if (phoneLabeled) {
        phone = phoneLabeled[1].replace(/\s+/g, " ").trim();
    } else {
        const mobileMatch = raw.match(/(?:\+39|0039)?[\s.-]*3\d{2}[\s.-]*\d{3}[\s.-]*\d{3,4}/);
        if (mobileMatch) {
            phone = mobileMatch[0].replace(/\s+/g, " ").trim();
        } else {
            const landMatch = raw.match(/(?:\+39\s*)?0\d{1,3}[\s.-]*\d{5,8}/);
            if (landMatch) phone = landMatch[0].replace(/\s+/g, " ").trim();
        }
    }
    if (!phone) phone = String(defaults.defaultWhatsapp || "").trim();

    let comune = "";
    const zoneLabeled = raw.match(
        /(?:comune|citt[àa]|localit[àa]|zona|ritiro(?:\s+a|\s+in)?|sede(?:\s+a|\s+in)?|provincia)\s*[:\-]?\s*([A-ZÀ-Ùa-zà-ù'’\s.-]{2,45}(?:\([A-Z]{2}\))?)/i
    );
    if (zoneLabeled) {
        comune = zoneLabeled[1].split(/[\n\r|•;]/)[0].trim();
    } else {
        const provMatch = raw.match(/\b([A-ZÀ-Ù][a-zà-ù'’]+(?:\s+[A-ZÀ-Ùa-zà-ù'’]+){0,2}\s*\([A-Z]{2}\))/);
        if (provMatch) {
            comune = provMatch[1].trim();
        }
    }
    if (!comune) comune = String(defaults.defaultZone || "").trim();

    return {
        email_contatto: email,
        telefono_whatsapp: phone,
        comune,
    };
}

function isNavOnlyLine(line) {
    const clean = String(line || "").trim();
    if (!clean || !/[a-zà-ù]{2,}/i.test(clean) || /^[-=*_]{3,}$/.test(clean) || /[€$]|\d+\s*(?:€|(?:eur|euro)\b)/i.test(clean)) {
        return false;
    }
    // Controlla prima separazione con pipe / bullet (es. "Menu | Carrello | Home")
    if (/[|•·]/.test(clean)) {
        const parts = clean
            .split(/[|•·]+/)
            .map((p) => p.trim())
            .filter(Boolean);
        if (parts.length > 0 && parts.every((p) => NOISE_LINE_PATTERNS.some((re) => re.test(p)) || NAV_TOKEN_PATTERN.test(p))) {
            return true;
        }
    }
    // Controlla righe navbar composte solo da parole di navigazione concatenate (es. "Menu Home Chi siamo Contatti")
    const strippedNav = clean
        .replace(/\b(?:chi\s+siamo|dove\s+siamo|lavora\s+con\s+noi|area\s+riservata|seguici\s+su|menu|home|contatti|blog|faq|aiuto|assistenza|cerca|ricerca|accedi|registrati|login|logout|carrello|preferiti|confronta|instagram|facebook|linkedin|youtube|tiktok)\b/gi, "")
        .replace(/[|•·>/\-–—,\s]+/g, "")
        .trim();
    return strippedNav.length === 0;
}

export function cleanCopiedNoiseLines(rawText) {
    const rawLines = String(rawText || "")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\r\n?/g, "\n")
        .split("\n");

    const kept = [];
    let noiseRemovedCount = 0;

    for (const rawLine of rawLines) {
        const original = rawLine.replace(/\t+/g, "  ").trim();
        if (!original) {
            if (kept.length > 0 && kept[kept.length - 1] !== "") {
                kept.push("");
            }
            continue;
        }

        if (NOISE_LINE_PATTERNS.some((re) => re.test(original)) || isNavOnlyLine(original) || isSpuriousCatalogLine(original)) {
            noiseRemovedCount++;
            continue;
        }

        let line = original
            .replace(NOISE_FRAGMENT_REGEX, "")
            .replace(/^[\s|•·]+|[\s|•·]+$/g, "")
            .replace(/\s*[|•·]{2,}\s*/g, " ")
            .trim();

        if (!line || NOISE_LINE_PATTERNS.some((re) => re.test(line)) || isNavOnlyLine(line) || isSpuriousCatalogLine(line)) {
            noiseRemovedCount++;
            continue;
        }

        if (line !== original) {
            noiseRemovedCount++;
        }
        kept.push(line);
    }

    while (kept.length > 0 && kept[kept.length - 1] === "") kept.pop();
    return { cleanedLines: kept, noiseRemovedCount };
}

function isPriceOrTariffLine(line) {
    const clean = String(line || "").trim();
    if (!clean) return false;
    return (
        /(?:€|(?:eur|euro)\b)\s*\d|\d\s*(?:€|(?:eur|euro)\b)/i.test(clean) ||
        /\b(?:chiedi\s+info|prezzo\s+su\s+richiesta|su\s+richiesta|trattativa)\b/i.test(clean)
    );
}

export function splitCatalogBlocks(cleanedLines) {
    const text = cleanedLines.join("\n").trim();
    if (!text) return [];

    // 1. Separatori espliciti (---, ===, ***)
    const hasExplicitDivider = cleanedLines.some((l) => /^[-=*_]{3,}$/.test(l));
    if (hasExplicitDivider) {
        const groups = [];
        let cur = [];
        for (const l of cleanedLines) {
            if (/^[-=*_]{3,}$/.test(l)) {
                if (cur.some((x) => x.trim())) groups.push(cur.join("\n").trim());
                cur = [];
            } else {
                cur.push(l);
            }
        }
        if (cur.some((x) => x.trim())) groups.push(cur.join("\n").trim());
        if (groups.length >= 1) return groups;
    }

    // 2. Blocchi con etichette ripetute ("Titolo:", "Prodotto:", "Mezzo:", "Articolo:")
    const titleLabelIndices = [];
    cleanedLines.forEach((l, idx) => {
        if (/^(?:titolo|prodotto|mezzo|articolo|nome(?:\s+prodotto|\s+mezzo)?)\s*[:\-]/i.test(l)) {
            titleLabelIndices.push(idx);
        }
    });
    if (titleLabelIndices.length >= 2) {
        const groups = [];
        for (let i = 0; i < titleLabelIndices.length; i++) {
            const start = titleLabelIndices[i];
            const end = i + 1 < titleLabelIndices.length ? titleLabelIndices[i + 1] : cleanedLines.length;
            const block = cleanedLines.slice(start, end).join("\n").trim();
            if (block) groups.push(block);
        }
        return groups;
    }

    // 3. Paragrafi separati da righe vuote quando ci sono almeno 2 blocchi con prezzo/tariffa o struttura scheda
    const paragraphs = text
        .split(/\n\s*\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);

    if (paragraphs.length >= 2) {
        const priceBearingCount = paragraphs.filter((p) => isPriceOrTariffLine(p)).length;
        if (priceBearingCount >= 2) {
            const merged = [];
            for (const p of paragraphs) {
                const lines = p.split("\n").map((s) => s.trim()).filter(Boolean);
                const looksStandalone = isPriceOrTariffLine(p) || lines.length >= 2 || p.length >= 70;
                if (looksStandalone || merged.length === 0) {
                    merged.push(p);
                } else {
                    merged[merged.length - 1] = `${merged[merged.length - 1]}\n${p}`;
                }
            }
            if (merged.length >= 2) return merged;
        }
    }

    // 4. Lista riga-per-riga (es. elenco catalogo compatto dove ogni riga ha nome + prezzo/info)
    const nonEmpty = cleanedLines.filter((l) => l.trim().length > 0);
    if (nonEmpty.length >= 2) {
        const priceLinesCount = nonEmpty.filter((l) => isPriceOrTariffLine(l)).length;
        if (priceLinesCount >= 2 && priceLinesCount >= Math.ceil(nonEmpty.length * 0.6)) {
            return nonEmpty;
        }
    }

    return [text];
}

function cleanTitleText(rawTitle) {
    let t = String(rawTitle || "")
        .replace(/^(?:titolo|prodotto|mezzo|articolo|nome(?:\s+prodotto|\s+mezzo)?)\s*[:\-]\s*/i, "")
        .replace(/^\d+[.)]\s+/, "")
        .replace(/^[•▪▫▸►–—-]\s+/, "")
        .replace(/\s+/g, " ")
        .trim();
    t = t
        .replace(/(?:\s+[-–|•]\s*|\s*[-–|•]\s+)(?:(?:prezzo|tariffa)\s*(?:[:\-]\s*)?)?(?:(?:€|(?:eur|euro)\b)\s*\d[\d.,]*|\d[\d.,]*\s*(?:€|(?:eur|euro)\b))(?:\s*(?:\+\s*iva|iva\s*(?:esclusa|inclusa)))?(?:\s*(?:\/|al|all['’])\s*(?:giorno|ora|h|gg))?.*$/i, "")
        .replace(/(?:\s+[-–|•]\s*|\s*[-–|•]\s+)(?:chiedi\s+info|su\s+richiesta|a\s+richiesta|trattativa(?:\s+riservata)?).*$/i, "")
        .trim();
    return t.slice(0, 140);
}

function parseSingleBlock(blockText, index, options = {}) {
    const lines = String(blockText || "")
        .split("\n")
        .map((s) => s.trim())
        .filter((s) => Boolean(s) && !isSpuriousCatalogLine(s));

    if (lines.length === 0) return null;

    // Estrai eventuali URL immagine incollati nel testo
    const imgUrls = [];
    const urlMatches = String(blockText || "").match(/https?:\/\/[^\s"'<>]+?\.(?:jpg|jpeg|png|webp|avif)(?:\?[^\s"'<>]*)?/gi) || [];
    for (const u of urlMatches) {
        if (!imgUrls.includes(u)) imgUrls.push(u);
    }

    // 1. Titolo (ignora numeri isolati, contatori o righe solo prezzo/url)
    let titolo = "";
    const labeledTitleLineIdx = lines.findIndex((l) =>
        /^(?:titolo|prodotto|mezzo|articolo|nome(?:\s+prodotto|\s+mezzo)?)\s*[:\-]/i.test(l)
    );
    let titleLineIdx = -1;
    if (labeledTitleLineIdx !== -1) {
        const cleanedLabeled = cleanTitleText(lines[labeledTitleLineIdx]);
        if (cleanedLabeled.length >= 3 && /[a-zà-ù]{2,}/i.test(cleanedLabeled) && !isSpuriousCatalogLine(cleanedLabeled)) {
            titolo = cleanedLabeled;
            titleLineIdx = labeledTitleLineIdx;
        }
    }
    if (!titolo) {
        for (let i = 0; i < lines.length; i++) {
            const candidate = lines[i];
            if (/^https?:\/\//i.test(candidate)) continue;
            if (/^(?:tel|cell|whatsapp|email|e-mail|comune|zona|prezzo|tariffa|categoria|descrizione|cauzione)\s*[:\-]/i.test(candidate)) {
                continue;
            }
            const stripped = cleanTitleText(candidate);
            if (stripped.length >= 3 && /[a-zà-ù]{2,}/i.test(stripped) && !isSpuriousCatalogLine(stripped)) {
                titolo = stripped;
                titleLineIdx = i;
                break;
            }
        }
    }
    if (!titolo) {
        return null;
    }

    // 2. Pricing, IVA & Tipo
    const pricing = extractPricingFromText(blockText, options.defaultTipo || "auto", Boolean(options.defaultIvaInclusa));

    // 3. Contatti e Località
    const contacts = extractContactsAndLocation(blockText, {
        defaultZone: options.defaultZone || "",
        defaultWhatsapp: options.defaultWhatsapp || "",
        defaultEmail: options.defaultEmail || "",
    });

    // 4. Categoria & Sottocategoria
    const explicitCatLine = lines.find((l) => /^categoria\s*[:\-]/i.test(l));
    const explicitSubLine = lines.find((l) => /^sottocategoria\s*[:\-]/i.test(l));
    const explicitCatVal = explicitCatLine ? explicitCatLine.replace(/^categoria\s*[:\-]\s*/i, "").trim() : "";
    const explicitSubVal = explicitSubLine ? explicitSubLine.replace(/^sottocategoria\s*[:\-]\s*/i, "").trim() : "";
    const catResult = inferCategoryAndSubcategory(
        `${titolo} ${explicitCatVal} ${explicitSubVal} ${blockText}`,
        options.defaultCategoria || "",
        pricing.tipo,
        `${titolo} ${explicitCatVal} ${explicitSubVal}`.trim()
    );

    // 5. Descrizione ripulita
    const descParts = [];
    for (let i = 0; i < lines.length; i++) {
        if (i === titleLineIdx && lines.length > 1) continue;
        const l = lines[i];
        if (/^https?:\/\/\S+$/i.test(l)) continue;
        if (/^(?:categoria|sottocategoria|comune|zona|citt[àa]|telefono|cellulare|whatsapp|email|e-mail)\s*[:\-]/i.test(l)) {
            continue;
        }
        const cleanedLine = l.replace(/^descrizione\s*[:\-]\s*/i, "").trim();
        if (!cleanedLine || isSpuriousCatalogLine(cleanedLine)) continue;
        if (/^(?:prezzo|tariffa)\s*[:\-]?\s*(?:€|eur|euro)?\s*\d[\d.,]*(?:\s*(?:€|eur|euro))?(?:\s*(?:\+\s*iva|iva\s*(?:esclusa|inclusa)))?(?:\s*\/\s*(?:giorno|ora|gg|h))?$/i.test(cleanedLine)) {
            continue;
        }
        descParts.push(cleanedLine);
    }

    const descrizione = descParts.join("\n").trim();
    const immagineUrl = imgUrls[0] || "";
    const foto = imgUrls.map((u, idx) => ({
        id: `parsed-img-${Date.now()}-${index}-${idx}`,
        path: u,
        filename: u.split("/").pop()?.split("?")[0] || `foto-${idx + 1}.jpg`,
    }));

    return {
        draftId: `smart-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        titolo,
        tipo: pricing.tipo,
        condizione: pricing.tipo === "nuovo" ? "nuovo" : pricing.tipo === "usato" ? "usato" : null,
        stato: pricing.tipo === "nuovo" ? "Nuovo" : pricing.tipo === "usato" ? "Buono" : null,
        modalita_prezzo: pricing.modalita_prezzo,
        chiedi_info: pricing.chiedi_info,
        prezzo: pricing.prezzo,
        iva_inclusa: Boolean(pricing.iva_inclusa),
        unita_misura: pricing.unita_misura,
        cauzione: pricing.cauzione || "",
        categoria: catResult.categoria,
        sottocategoria: catResult.sottocategoria || "",
        categoria_slug: catResult.categoria_slug || "",
        categoria_path: catResult.categoria_path || catResult.categoria,
        comune: contacts.comune,
        telefono_whatsapp: contacts.telefono_whatsapp,
        email_contatto: contacts.email_contatto,
        descrizione,
        immagine_url: immagineUrl,
        foto,
        saved: false,
        saving: false,
        error: "",
    };
}

export function parseCopiedCatalogText(rawText, options = {}) {
    const trimmed = String(rawText || "").trim();
    if (!trimmed) {
        return {
            items: [],
            totalBlocks: 0,
            noiseRemovedCount: 0,
            duplicatesRemovedCount: 0,
            existingDuplicatesCount: 0,
        };
    }

    const { cleanedLines, noiseRemovedCount } = cleanCopiedNoiseLines(trimmed);
    const blocks = splitCatalogBlocks(cleanedLines);
    const existingSet = new Set(
        Array.isArray(options.existingTitles)
            ? options.existingTitles.map((t) => normalizeCatalogDuplicateKey(t)).filter(Boolean)
            : []
    );

    const seenInPaste = new Set();
    const items = [];
    let duplicatesRemovedCount = 0;
    let existingDuplicatesCount = 0;

    for (let idx = 0; idx < blocks.length; idx++) {
        const parsed = parseSingleBlock(blocks[idx], idx, options);
        if (!parsed || !parsed.titolo) continue;
        const dupKey = normalizeCatalogDuplicateKey(parsed.titolo);
        if (!dupKey) continue;
        if (seenInPaste.has(dupKey)) {
            duplicatesRemovedCount++;
            continue;
        }
        seenInPaste.add(dupKey);
        if (existingSet.has(dupKey)) {
            existingDuplicatesCount++;
            parsed.isDuplicateExisting = true;
            parsed.error = "Già presente nel catalogo di questa azienda.";
        }
        items.push(parsed);
    }

    return {
        items,
        totalBlocks: blocks.length,
        noiseRemovedCount,
        duplicatesRemovedCount,
        existingDuplicatesCount,
    };
}

export const SMART_PAGE_SAMPLE_TEXT = `Accetta tutti i cookie  |  Privacy Policy  |  Menu  |  Carrello
1 / 12
Miniescavatore Bobcat E19 - 19 q.li con benna
Motore diesel 3 cilindri, carro allargabile idraulico, impianto martello demolitore incluso.
Tariffa: 130 €/giorno + IVA - Cauzione: 300 €
Ritiro: Vicenza (VI) - WhatsApp: +39 333 1234567 - Email: noleggio@edilenord.it
---
Piattaforma aerea pantografo elettrica 10m
Altezza di lavoro 10 metri, ideale per interni e capannoni industriali, batteria lunga durata.
Tariffa oraria: 28 €/ora IVA inclusa
---
Gruppo elettrogeno silenziato 15 kVA trifase
Disponibile per cantieri ed eventi all'aperto, quadro prese CEE integrato.
Prezzo su richiesta - Chiedi info per disponibilità settimanale`;
