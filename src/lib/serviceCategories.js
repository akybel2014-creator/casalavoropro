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
