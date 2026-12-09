export const SERVICE_CATEGORY_CATALOG = [
    {
        id: "edilizia-muratura",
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
        id: "idraulica-termoidraulica",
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
        id: "elettricita-fotovoltaico",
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
        id: "pittura-cartongesso-finiture",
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
        id: "serramenti-infissi-fabbro",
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
        id: "pavimenti-rivestimenti",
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
        id: "giardinaggio-esterni",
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
        id: "pulizie-sanificazioni-sgomberi",
        name: "Pulizie, Sanificazioni & Sgomberi",
        subcategories: [
            "Pulizie post-cantiere e ristrutturazione",
            "Sgombero cantine, soffitte e locali",
            "Pulizia vetrate e facciate",
            "Sanificazioni e disinfestazioni",
        ],
    },
    {
        id: "traslochi-trasporti",
        name: "Traslochi & Trasporti",
        subcategories: [
            "Traslochi abitazioni e uffici",
            "Noleggio autoscala con operatore",
            "Imballaggio e smontaggio mobili",
            "Trasporto merci ed attrezzature",
        ],
    },
    {
        id: "tecnici-pratiche-edilizie",
        name: "Tecnici & Pratiche Edilizie",
        subcategories: [
            "Geometri e progettazione",
            "Attestato Prestazione Energetica (APE)",
            "Pratiche edilizie (CILA, SCIA, DOCFA)",
            "Sicurezza cantieri e direzione lavori",
            "Pratiche Bonus e detrazioni fiscali",
        ],
    },
];

export const SERVICE_CATEGORIES = SERVICE_CATEGORY_CATALOG.map((c) => c.name);

export const SERVICE_SUBCATEGORIES_MAP = Object.fromEntries(
    SERVICE_CATEGORY_CATALOG.map((c) => [c.name, c.subcategories])
);

const LEGACY_CATEGORY_TO_CANONICAL = {
    edilizia: "Edilizia & Muratura",
    ristrutturazioni: "Edilizia & Muratura",
    "ristrutturazione casa": "Edilizia & Muratura",
    muratore: "Edilizia & Muratura",
    idraulica: "Idraulica & Termoidraulica",
    idraulico: "Idraulica & Termoidraulica",
    termoidraulica: "Idraulica & Termoidraulica",
    "installazione condizionatori": "Idraulica & Termoidraulica",
    "caldaie e climatizzazione": "Idraulica & Termoidraulica",
    "pompe di calore": "Idraulica & Termoidraulica",
    spurghi: "Idraulica & Termoidraulica",
    elettricita: "Elettricità & Fotovoltaico",
    elettricista: "Elettricità & Fotovoltaico",
    "installazione fotovoltaico": "Elettricità & Fotovoltaico",
    domotica: "Elettricità & Fotovoltaico",
    "sicurezza e allarmi": "Elettricità & Fotovoltaico",
    imbiancatura: "Pittura, Cartongesso & Finiture",
    imbianchino: "Pittura, Cartongesso & Finiture",
    cartongesso: "Pittura, Cartongesso & Finiture",
    "serramenti e infissi": "Serramenti, Infissi & Fabbro",
    fabbro: "Serramenti, Infissi & Fabbro",
    zanzariere: "Serramenti, Infissi & Fabbro",
    "tende da sole e pergole": "Serramenti, Infissi & Fabbro",
    falegname: "Serramenti, Infissi & Fabbro",
    "pavimenti e rivestimenti": "Pavimenti & Rivestimenti",
    giardinaggio: "Giardinaggio & Esterni",
    giardiniere: "Giardinaggio & Esterni",
    pulizia: "Pulizie, Sanificazioni & Sgomberi",
    "pulizie a fondo": "Pulizie, Sanificazioni & Sgomberi",
    "svuota cantine": "Pulizie, Sanificazioni & Sgomberi",
    disinfestazione: "Pulizie, Sanificazioni & Sgomberi",
    traslochi: "Traslochi & Trasporti",
    trasporti: "Traslochi & Trasporti",
    geometra: "Tecnici & Pratiche Edilizie",
    "architetto / interior designer": "Tecnici & Pratiche Edilizie",
    "consulenti luce e gas": "Tecnici & Pratiche Edilizie",
};

const normStr = (s) =>
    String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();

export function resolveCanonicalCategory(raw) {
    const clean = String(raw || "").trim();
    if (!clean) return "";
    const n = normStr(clean);
    const exact = SERVICE_CATEGORIES.find((c) => normStr(c) === n);
    if (exact) return exact;
    if (LEGACY_CATEGORY_TO_CANONICAL[n]) return LEGACY_CATEGORY_TO_CANONICAL[n];
    for (const item of SERVICE_CATEGORY_CATALOG) {
        if (item.subcategories.some((sub) => normStr(sub) === n)) {
            return item.name;
        }
    }
    return "";
}

export function getSubcategoriesFor(categoryName) {
    const canonical = resolveCanonicalCategory(categoryName) || String(categoryName || "").trim();
    return SERVICE_SUBCATEGORIES_MAP[canonical] || [];
}

export function getSubcategoriesForList(categoriesList) {
    const list = Array.isArray(categoriesList) ? categoriesList : [];
    const seen = new Set();
    const out = [];
    for (const cat of list) {
        for (const sub of getSubcategoriesFor(cat)) {
            const key = sub.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                out.push(sub);
            }
        }
    }
    return out;
}

export const ANNUNCI_CATEGORY_CATALOG = [
    {
        id: "edilizia-e-cantiere",
        name: "Edilizia e Cantiere",
        subcategories: [
            "Utensili manuali",
            "Elettroutensili",
            "Ponteggi e Scale",
            "Sicurezza e DPI",
            "Materiali edili",
            "Betoniere e Impastatrici",
            "Casseforme e Puntelli",
            "Malte, Cementi e Premiscelati",
        ],
    },
    {
        id: "colori-e-vernici",
        name: "Colori e Vernici",
        subcategories: [
            "Idropitture",
            "Smalti e Lacche",
            "Fondi e Primer",
            "Stucchi e Rasanti",
            "Pennelli e Rulli",
            "Nastri e Coperture",
            "Sverniciatori e Solventi",
            "Resine e Protettivi",
        ],
    },
    {
        id: "idraulica-e-termoidraulica",
        name: "Idraulica e Termoidraulica",
        subcategories: [
            "Tubi e Raccordi",
            "Rubinetteria e Sanitari",
            "Caldaie e Scaldabagni",
            "Climatizzazione e Pompe di Calore",
            "Pompe e Disgorgatrici",
            "Radiatori e Valvole",
            "Addolcitori e Filtri Acqua",
        ],
    },
    {
        id: "elettricita-e-illuminazione",
        name: "Elettricità e Illuminazione",
        subcategories: [
            "Cavi e Canalizzazioni",
            "Quadri e Interruttori",
            "Illuminazione LED",
            "Domotica e Sicurezza",
            "Strumenti di misura",
            "Fotovoltaico e Inverter",
            "Prese, Placche e Serie Civili",
        ],
    },
    {
        id: "serramenti-e-infissi",
        name: "Serramenti e Infissi",
        subcategories: [
            "Finestre e Portefinestre",
            "Porte interne e Blindate",
            "Tapparelle e Persiane",
            "Zanzariere e Tende",
            "Accessori e Maniglie",
            "Vetri e Guarnizioni",
        ],
    },
    {
        id: "ferramenta-e-fissaggi",
        name: "Ferramenta e Fissaggi",
        subcategories: [
            "Viteria e Bulloneria",
            "Tasselli e Ancoraggi",
            "Serrature e Cerniere",
            "Colle e Sigillanti",
            "Dischi e Punte",
            "Scale, Scaffali e Bancali",
        ],
    },
    {
        id: "giardinaggio-e-esterni",
        name: "Giardinaggio e Esterni",
        subcategories: [
            "Tagliaerba e Decespugliatori",
            "Potatura e Motoseghe",
            "Irrigazione",
            "Arredo e Recinzioni",
            "Terricci e Concimi",
            "Idropulitrici da esterno",
        ],
    },
    {
        id: "mezzi-e-attrezzature",
        name: "Mezzi e Attrezzature",
        subcategories: [
            "Escavatori e Miniescavatori",
            "Piattaforme aeree",
            "Carrelli elevatori e Transpallet",
            "Generatori e Compressori",
            "Idropulitrici e Pulizia industriale",
            "Furgoni e Mezzi da trasporto",
        ],
    },
    {
        id: "pavimenti-e-rivestimenti",
        name: "Pavimenti e Rivestimenti",
        subcategories: [
            "Piastrelle e Gres Porcellanato",
            "Parquet e Laminati",
            "Resine e Microcemento",
            "Colle, Stucchi e Distanziatori",
            "Battiscopa e Profili",
        ],
    },
    {
        id: "altro",
        name: "Altro",
        subcategories: [
            "Attrezzature varie",
            "Materiali vari",
            "Altro",
        ],
    },
];

export const ANNUNCI_CATEGORIES = ANNUNCI_CATEGORY_CATALOG.map((c) => c.name);

export const ANNUNCI_SUBCATEGORIES_MAP = Object.fromEntries(
    ANNUNCI_CATEGORY_CATALOG.map((c) => [c.name, c.subcategories])
);

export const ANNUNCI_UNITA_DEFAULT = ["giorno", "settimana", "mese", "fisso"];
export const ANNUNCI_STATI_USATO_DEFAULT = ["Nuovo", "Ottimo", "Buono", "Revisionato", "Da sistemare"];

export const DEFAULT_ANNUNCI_META = {
    categorie: ANNUNCI_CATEGORIES,
    sottocategorie: ANNUNCI_SUBCATEGORIES_MAP,
    unita: ANNUNCI_UNITA_DEFAULT,
    stati_usato: ANNUNCI_STATI_USATO_DEFAULT,
    condizioni: ["nuovo", "usato"],
};

export function resolveAnnuncioCategory(raw) {
    const clean = String(raw || "").trim();
    if (!clean) return "";
    const n = normStr(clean);
    const exact = ANNUNCI_CATEGORIES.find((c) => normStr(c) === n);
    if (exact) return exact;
    for (const item of ANNUNCI_CATEGORY_CATALOG) {
        if (item.subcategories.some((sub) => normStr(sub) === n)) {
            return item.name;
        }
    }
    return clean;
}

export function getAnnunciSubcategoriesFor(categoryName, extraMap = null) {
    const raw = String(categoryName || "").trim();
    if (!raw) return [];
    const canonical = resolveAnnuncioCategory(raw);
    const out = [];
    const seen = new Set();
    const add = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const item of arr) {
            const clean = String(item || "").trim();
            if (!clean) continue;
            const key = normStr(clean);
            if (!seen.has(key)) {
                seen.add(key);
                out.push(clean);
            }
        }
    };
    if (extraMap && typeof extraMap === "object") {
        add(extraMap[raw]);
        add(extraMap[canonical]);
    }
    add(ANNUNCI_SUBCATEGORIES_MAP[canonical]);
    add(ANNUNCI_SUBCATEGORIES_MAP[raw]);
    return out;
}

export function mergeAnnunciMeta(remoteMeta) {
    const mergedSubMap = { ...ANNUNCI_SUBCATEGORIES_MAP };
    const remoteSubs = remoteMeta?.sottocategorie;
    if (remoteSubs && typeof remoteSubs === "object") {
        for (const [cat, list] of Object.entries(remoteSubs)) {
            const cleanCat = String(cat || "").trim();
            if (!cleanCat) continue;
            const base = Array.isArray(mergedSubMap[cleanCat]) ? mergedSubMap[cleanCat] : [];
            const extra = Array.isArray(list) ? list.map((x) => String(x || "").trim()).filter(Boolean) : [];
            const seen = new Set(base.map((x) => normStr(x)));
            const combined = [...base];
            for (const sub of extra) {
                if (!seen.has(normStr(sub))) {
                    seen.add(normStr(sub));
                    combined.push(sub);
                }
            }
            mergedSubMap[cleanCat] = combined;
        }
    }

    const catSeen = new Set();
    const mergedCats = [];
    const addCat = (c) => {
        const clean = String(c || "").trim();
        if (!clean) return;
        const k = normStr(clean);
        if (!catSeen.has(k)) {
            catSeen.add(k);
            mergedCats.push(clean);
        }
    };
    ANNUNCI_CATEGORIES.forEach(addCat);
    if (Array.isArray(remoteMeta?.categorie)) {
        remoteMeta.categorie.forEach(addCat);
    }

    return {
        categorie: mergedCats,
        sottocategorie: mergedSubMap,
        unita:
            Array.isArray(remoteMeta?.unita) && remoteMeta.unita.length > 0
                ? remoteMeta.unita
                : ANNUNCI_UNITA_DEFAULT,
        stati_usato:
            Array.isArray(remoteMeta?.stati_usato) && remoteMeta.stati_usato.length > 0
                ? remoteMeta.stati_usato
                : ANNUNCI_STATI_USATO_DEFAULT,
        condizioni:
            Array.isArray(remoteMeta?.condizioni) && remoteMeta.condizioni.length > 0
                ? remoteMeta.condizioni
                : ["nuovo", "usato"],
    };
}

