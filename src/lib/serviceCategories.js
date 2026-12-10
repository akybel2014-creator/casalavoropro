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

const RAW_PRODUCT_CATEGORY_TREE = [
    {
        nome: "Bagno",
        children: [
            {
                nome: "Vasche e docce",
                children: [{ nome: "Box doccia" }],
            },
            {
                nome: "Arredo bagno",
                children: [
                    { nome: "Mobili lavabo" },
                    { nome: "Specchi bagno" },
                    { nome: "Mensole bagno" },
                    { nome: "Sgabelli per bagno" },
                ],
            },
            {
                nome: "Accessori per bagno",
                children: [
                    { nome: "Porta asciugamani" },
                    { nome: "Portasapone" },
                    { nome: "Dispenser sapone" },
                    { nome: "Portaspazzolino" },
                    { nome: "Porta accappatoio" },
                    { nome: "Portarotolo" },
                    { nome: "Scopini" },
                    { nome: "Pattumiere per bagno" },
                ],
            },
            {
                nome: "Bagni per disabili",
                children: [
                    { nome: "Maniglioni bagno per disabili" },
                    { nome: "Sedili doccia" },
                ],
            },
        ],
    },
    {
        nome: "Contract",
        children: [
            {
                nome: "Arredo strutture pubbliche",
                children: [
                    { nome: "Arredi per bagni pubblici" },
                    {
                        nome: "Bagni disabili",
                        children: [
                            { nome: "Maniglioni bagno per disabili" },
                            { nome: "Sedili doccia" },
                        ],
                    },
                ],
            },
            {
                nome: "Arredo hotel",
                children: [{ nome: "Accessori bagno hotel" }],
            },
        ],
    },
    {
        nome: "Decor",
        children: [
            {
                nome: "Decorazioni per la casa",
                children: [{ nome: "Posacenere" }],
            },
            {
                nome: "Contenitori ed organizzazione dello spazio",
                children: [{ nome: "Fermaporta" }],
            },
        ],
    },
];

function slugifyProductSegment(label) {
    return String(label || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function buildProductTreeSeed(defs, parentSlug = null, parentPath = "", rootNome = "", depth = 1) {
    return defs.map((def, idx) => {
        const seg = def.slugSegment || slugifyProductSegment(def.nome);
        const slug = parentSlug ? `${parentSlug}/${seg}` : seg;
        const path = parentPath ? `${parentPath} > ${def.nome}` : def.nome;
        const currentRoot = rootNome || def.nome;
        const sub_path = depth <= 1 ? "" : path.slice(currentRoot.length + 3);
        const children = Array.isArray(def.children) && def.children.length > 0
            ? buildProductTreeSeed(def.children, slug, path, currentRoot, depth + 1)
            : [];
        return {
            slug,
            nome: def.nome,
            sort_order: idx + 1,
            depth,
            path,
            sub_path,
            root_nome: currentRoot,
            parent_slug: parentSlug,
            children,
        };
    });
}

export const PRODUCT_CATEGORY_TREE = buildProductTreeSeed(RAW_PRODUCT_CATEGORY_TREE);

export function flattenProductCategoryTree(nodes = PRODUCT_CATEGORY_TREE) {
    const out = [];
    const visit = (list) => {
        if (!Array.isArray(list)) return;
        for (const node of list) {
            out.push(node);
            if (Array.isArray(node.children) && node.children.length > 0) {
                visit(node.children);
            }
        }
    };
    visit(nodes);
    return out;
}

export const PRODUCT_CATEGORY_FLAT = flattenProductCategoryTree(PRODUCT_CATEGORY_TREE);

export function getProductTreeFromMeta(metaOrTree) {
    if (Array.isArray(metaOrTree) && metaOrTree.length > 0) return metaOrTree;
    if (Array.isArray(metaOrTree?.albero_categorie_prodotti) && metaOrTree.albero_categorie_prodotti.length > 0) {
        return metaOrTree.albero_categorie_prodotti;
    }
    return PRODUCT_CATEGORY_TREE;
}

export function resolveProductCategoryNode(metaOrTree, rawCategoria, rawSottocategoria = "", rawSlug = "") {
    const tree = getProductTreeFromMeta(metaOrTree);
    const flat = flattenProductCategoryTree(tree);
    const cleanSlug = String(rawSlug || "").trim().toLowerCase();
    if (cleanSlug) {
        const bySlug = flat.find((n) => String(n.slug || "").toLowerCase() === cleanSlug);
        if (bySlug) return bySlug;
    }

    const cleanCat = String(rawCategoria || "").trim();
    const cleanSub = String(rawSottocategoria || "").trim();
    const nCat = normStr(cleanCat);
    const nSub = normStr(cleanSub);

    if (nSub) {
        const pool = nCat
            ? flat.filter((n) => normStr(n.root_nome) === nCat)
            : flat;

        const exact = pool.find(
            (n) => normStr(n.sub_path) === nSub || normStr(n.path) === nSub
        );
        if (exact) return exact;

        const byName = pool.find((n) => Number(n.depth || 1) >= 2 && normStr(n.nome) === nSub);
        if (byName) return byName;

        if (!nCat) {
            const globalMatch = flat.find(
                (n) =>
                    normStr(n.sub_path) === nSub ||
                    normStr(n.path) === nSub ||
                    (Number(n.depth || 1) >= 2 && normStr(n.nome) === nSub)
            );
            if (globalMatch) return globalMatch;
        }
    }

    if (nCat) {
        const exactRootOrPath = flat.find(
            (n) =>
                normStr(n.path) === nCat ||
                (Number(n.depth || 1) === 1 && normStr(n.nome) === nCat)
        );
        if (exactRootOrPath) return exactRootOrPath;

        const byNodeName = flat.find((n) => normStr(n.nome) === nCat);
        if (byNodeName) return byNodeName;
    }

    return null;
}

export function getCascadeLevelsForCategory(metaOrTree, selectedRootName, currentSubPath = "", currentSlug = "") {
    const tree = getProductTreeFromMeta(metaOrTree);
    const nRoot = normStr(selectedRootName);
    const rootNode = tree.find((n) => normStr(n.nome) === nRoot);
    if (!rootNode) {
        return {
            isTreeRoot: false,
            rootNode: null,
            selectedNodes: [],
            levels: [],
            resolvedNode: null,
        };
    }

    const selectedNodes = [];
    const targetNode = resolveProductCategoryNode(tree, selectedRootName, currentSubPath, currentSlug);
    const rawSegments =
        targetNode && normStr(targetNode.root_nome) === nRoot && targetNode.sub_path
            ? targetNode.sub_path.split(/\s*>\s*/).map((s) => s.trim()).filter(Boolean)
            : String(currentSubPath || "")
                  .split(/\s*>\s*/)
                  .map((s) => s.trim())
                  .filter(Boolean);

    let cursor = rootNode;
    for (const seg of rawSegments) {
        const kids = Array.isArray(cursor?.children) ? cursor.children : [];
        if (kids.length === 0) break;
        const matched = kids.find((k) => normStr(k.nome) === normStr(seg));
        if (!matched) break;
        selectedNodes.push(matched);
        cursor = matched;
    }

    const levels = [];
    let currentOptions = Array.isArray(rootNode.children) ? rootNode.children : [];
    let levelIdx = 0;
    while (currentOptions.length > 0) {
        const chosen = selectedNodes[levelIdx] || null;
        levels.push({
            levelIndex: levelIdx,
            depth: levelIdx + 2,
            options: currentOptions,
            selectedNode: chosen,
        });
        if (!chosen || !Array.isArray(chosen.children) || chosen.children.length === 0) {
            break;
        }
        currentOptions = chosen.children;
        levelIdx += 1;
    }

    const resolvedNode = selectedNodes[selectedNodes.length - 1] || rootNode;
    return {
        isTreeRoot: true,
        rootNode,
        selectedNodes,
        levels,
        resolvedNode,
    };
}

export function matchAnnuncioCategoryAndBranch(item, targetCategoria, targetSottocategoria, targetSlug = "", metaOrTree = null) {
    if (!item) return false;
    const itemCat = normStr(item.categoria);
    const itemSub = normStr(item.sottocategoria);
    const itemSlug = String(item.categoria_slug || "").trim().toLowerCase();
    const cleanSlug = String(targetSlug || "").trim().toLowerCase();

    if (cleanSlug) {
        if (itemSlug) {
            return itemSlug === cleanSlug || itemSlug.startsWith(`${cleanSlug}/`);
        }
        const slugNode = resolveProductCategoryNode(metaOrTree, "", "", cleanSlug);
        if (slugNode) {
            if (normStr(slugNode.root_nome) !== itemCat) return false;
            if (!slugNode.sub_path) return true;
            const nSubPath = normStr(slugNode.sub_path);
            return itemSub === nSubPath || itemSub.startsWith(`${nSubPath} > `);
        }
    }

    if (targetCategoria && targetCategoria !== "Tutti") {
        const nTargetCat = normStr(targetCategoria);
        if (!itemCat.includes(nTargetCat) && !nTargetCat.includes(itemCat)) {
            return false;
        }
    }

    if (targetSottocategoria && targetSottocategoria !== "Tutti") {
        const nTargetSub = normStr(targetSottocategoria);
        if (targetCategoria && targetCategoria !== "Tutti") {
            const scoped = resolveProductCategoryNode(metaOrTree, targetCategoria, targetSottocategoria, "");
            if (scoped && itemSlug) {
                return itemSlug === scoped.slug || itemSlug.startsWith(`${scoped.slug}/`);
            }
        }
        return (
            itemSub === nTargetSub ||
            itemSub.startsWith(`${nTargetSub} > `) ||
            itemSub.endsWith(` > ${nTargetSub}`)
        );
    }

    return true;
}

const ORDERED_PRODUCT_ANNUNCI_CATALOG = PRODUCT_CATEGORY_TREE.map((root) => ({
    id: root.slug,
    name: root.nome,
    subcategories: flattenProductCategoryTree(root.children || [])
        .map((n) => n.sub_path)
        .filter(Boolean),
}));

const LEGACY_ANNUNCI_CATEGORY_CATALOG = [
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

export const ANNUNCI_CATEGORY_CATALOG = [
    ...ORDERED_PRODUCT_ANNUNCI_CATALOG,
    ...LEGACY_ANNUNCI_CATEGORY_CATALOG,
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
    albero_categorie_prodotti: PRODUCT_CATEGORY_TREE,
    unita: ANNUNCI_UNITA_DEFAULT,
    stati_usato: ANNUNCI_STATI_USATO_DEFAULT,
    condizioni: ["nuovo", "usato"],
};

export function resolveAnnuncioCategory(raw) {
    const clean = String(raw || "").trim();
    if (!clean) return "";
    const prodNode = resolveProductCategoryNode(PRODUCT_CATEGORY_TREE, clean);
    if (prodNode) return prodNode.root_nome;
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
    const remoteTree = Array.isArray(remoteMeta?.albero_categorie_prodotti) && remoteMeta.albero_categorie_prodotti.length > 0
        ? remoteMeta.albero_categorie_prodotti
        : PRODUCT_CATEGORY_TREE;

    const mergedSubMap = {};
    for (const root of remoteTree) {
        if (!root?.nome) continue;
        mergedSubMap[root.nome] = flattenProductCategoryTree(root.children || [])
            .map((n) => n.sub_path)
            .filter(Boolean);
    }

    for (const [k, v] of Object.entries(ANNUNCI_SUBCATEGORIES_MAP)) {
        if (!mergedSubMap[k]) {
            mergedSubMap[k] = [...v];
        } else {
            const seen = new Set(mergedSubMap[k].map((x) => normStr(x)));
            for (const sub of v) {
                if (!seen.has(normStr(sub))) {
                    seen.add(normStr(sub));
                    mergedSubMap[k].push(sub);
                }
            }
        }
    }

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

    remoteTree.forEach((root) => addCat(root?.nome));
    if (Array.isArray(remoteMeta?.categorie)) {
        remoteMeta.categorie.forEach(addCat);
    }
    ANNUNCI_CATEGORIES.forEach(addCat);

    return {
        categorie: mergedCats,
        sottocategorie: mergedSubMap,
        albero_categorie_prodotti: remoteTree,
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
