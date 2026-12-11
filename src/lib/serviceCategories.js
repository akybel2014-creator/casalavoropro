export const CORSI_FORMAZIONE_CATEGORY = "Corsi di formazione";

export const CORSI_FORMAZIONE_OPTIONS = [
    "Sicurezza sul lavoro / D.Lgs. 81/08",
    "Primo soccorso e antincendio",
    "Abilitazione uso mezzi e macchine operatrici",
    "Ponteggi e lavori in quota",
    "Impiantistica e normative tecniche",
    "Edilizia e posa / resine / cappotto",
    "Aggiornamento professionale",
];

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
    {
        id: "corsi-di-formazione",
        name: CORSI_FORMAZIONE_CATEGORY,
        subcategories: [...CORSI_FORMAZIONE_OPTIONS],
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
    "corsi di formazione": CORSI_FORMAZIONE_CATEGORY,
    corsi: CORSI_FORMAZIONE_CATEGORY,
    formazione: CORSI_FORMAZIONE_CATEGORY,
    "formazione professionale": CORSI_FORMAZIONE_CATEGORY,
    "corsi di sicurezza": CORSI_FORMAZIONE_CATEGORY,
};

const normStr = (s) =>
    String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();

export function isCorsiCategory(catName) {
    const canonical = resolveCanonicalCategory(catName);
    return canonical === CORSI_FORMAZIONE_CATEGORY || normStr(catName) === normStr(CORSI_FORMAZIONE_CATEGORY);
}

export function hasCorsiCategorySelected(categoriesList) {
    return Array.isArray(categoriesList) && categoriesList.some((c) => isCorsiCategory(c));
}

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

export function filterSubcategoriesOnCategoryToggle(nextCategories, removedCategory, currentSubcategories) {
    const subs = Array.isArray(currentSubcategories) ? currentSubcategories : [];
    if (!removedCategory) return subs;
    const removedSubs = new Set(getSubcategoriesFor(removedCategory).map((s) => normStr(s)));
    const remainingAllowed = new Set(getSubcategoriesForList(nextCategories).map((s) => normStr(s)));
    const corsiStillActive = hasCorsiCategorySelected(nextCategories);
    const allKnownStandard = new Set(
        SERVICE_CATEGORY_CATALOG.flatMap((cat) => cat.subcategories.map((s) => normStr(s)))
    );

    return subs.filter((s) => {
        const key = normStr(s);
        if (remainingAllowed.has(key)) return true;
        if (removedSubs.has(key)) return false;
        // Preserva i corsi personalizzati mentre "Corsi di formazione" è selezionata
        if (corsiStillActive && !allKnownStandard.has(key)) return true;
        return !isCorsiCategory(removedCategory) && corsiStillActive && !allKnownStandard.has(key);
    });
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
    {
        nome: "Edilizia, Materiali e Finiture",
        children: [
            {
                nome: "Edilizia e Cantiere",
                children: [
                    { nome: "Utensili manuali" },
                    { nome: "Elettroutensili" },
                    { nome: "Ponteggi e Scale" },
                    { nome: "Sicurezza e DPI" },
                    { nome: "Materiali edili" },
                    { nome: "Betoniere e Impastatrici" },
                    { nome: "Casseforme e Puntelli" },
                    { nome: "Malte, Cementi e Premiscelati" },
                ],
            },
            {
                nome: "Colori e Vernici",
                children: [
                    { nome: "Idropitture" },
                    { nome: "Smalti e Lacche" },
                    { nome: "Fondi e Primer" },
                    { nome: "Stucchi e Rasanti" },
                    { nome: "Pennelli e Rulli" },
                    { nome: "Nastri e Coperture" },
                    { nome: "Sverniciatori e Solventi" },
                    { nome: "Resine e Protettivi" },
                ],
            },
            {
                nome: "Pavimenti e Rivestimenti",
                children: [
                    { nome: "Piastrelle e Gres Porcellanato" },
                    { nome: "Parquet e Laminati" },
                    { nome: "Resine e Microcemento" },
                    { nome: "Colle, Stucchi e Distanziatori" },
                    { nome: "Battiscopa e Profili" },
                ],
            },
            {
                nome: "Serramenti e Infissi",
                children: [
                    { nome: "Finestre e Portefinestre" },
                    { nome: "Porte interne e Blindate" },
                    { nome: "Tapparelle e Persiane" },
                    { nome: "Zanzariere e Tende" },
                    { nome: "Accessori e Maniglie" },
                    { nome: "Vetri e Guarnizioni" },
                ],
            },
            {
                nome: "Idraulica e Termoidraulica",
                children: [
                    { nome: "Tubi e Raccordi" },
                    { nome: "Rubinetteria e Sanitari" },
                    { nome: "Caldaie e Scaldabagni" },
                    { nome: "Climatizzazione e Pompe di Calore" },
                    { nome: "Pompe e Disgorgatrici" },
                    { nome: "Radiatori e Valvole" },
                    { nome: "Addolcitori e Filtri Acqua" },
                ],
            },
            {
                nome: "Elettricità e Illuminazione",
                children: [
                    { nome: "Cavi e Canalizzazioni" },
                    { nome: "Quadri e Interruttori" },
                    { nome: "Illuminazione LED" },
                    { nome: "Domotica e Sicurezza" },
                    { nome: "Strumenti di misura" },
                    { nome: "Fotovoltaico e Inverter" },
                    { nome: "Prese, Placche e Serie Civili" },
                ],
            },
        ],
    },
    {
        nome: "Macchine, Utensili e Giardinaggio",
        children: [
            {
                nome: "Mezzi e Attrezzature",
                children: [
                    { nome: "Escavatori e Miniescavatori" },
                    { nome: "Piattaforme aeree" },
                    { nome: "Carrelli elevatori e Transpallet" },
                    { nome: "Generatori e Compressori" },
                    { nome: "Idropulitrici e Pulizia industriale" },
                    { nome: "Furgoni e Mezzi da trasporto" },
                ],
            },
            {
                nome: "Ferramenta e Fissaggi",
                children: [
                    { nome: "Viteria e Bulloneria" },
                    { nome: "Tasselli e Ancoraggi" },
                    { nome: "Serrature e Cerniere" },
                    { nome: "Colle e Sigillanti" },
                    { nome: "Dischi e Punte" },
                    { nome: "Scale, Scaffali e Bancali" },
                ],
            },
            {
                nome: "Utensileria Professionale",
                children: [
                    { nome: "Trapani e Avvitatori" },
                    { nome: "Smerigliatrici e Troncatrici" },
                    { nome: "Seghe e Fresatrici" },
                    { nome: "Saldatrici e Compressori" },
                    { nome: "Strumenti di misurazione laser" },
                ],
            },
            {
                nome: "Giardinaggio e Esterni",
                children: [
                    { nome: "Tagliaerba e Decespugliatori" },
                    { nome: "Potatura e Motoseghe" },
                    { nome: "Irrigazione" },
                    { nome: "Arredo e Recinzioni" },
                    { nome: "Terricci e Concimi" },
                    { nome: "Idropulitrici da esterno" },
                    { nome: "Piscine e Spa da giardino" },
                ],
            },
        ],
    },
    {
        nome: "Sport e Tempo Libero",
        children: [
            {
                nome: "Sci e Sport Invernali",
                children: [
                    { nome: "Sci" },
                    { nome: "Scarponi da sci" },
                    { nome: "Attacchi e Bastoncini" },
                    { nome: "Snowboard" },
                    { nome: "Caschi, Maschere e Protezioni" },
                    { nome: "Abbigliamento da sci" },
                ],
            },
            {
                nome: "Ciclismo e Mobilità",
                children: [
                    { nome: "Biciclette da corsa e MTB" },
                    { nome: "E-bike e Bici elettriche" },
                    { nome: "Monopattini elettrici" },
                    { nome: "Caschi, Ricambi e Accessori bici" },
                ],
            },
            {
                nome: "Fitness e Palestra",
                children: [
                    { nome: "Pesi, Manubri e Bilancieri" },
                    { nome: "Tapis roulant e Cyclette" },
                    { nome: "Panche e Rack" },
                    { nome: "Yoga e Pilates" },
                ],
            },
            {
                nome: "Sport Acquatici, Campeggio e Outdoor",
                children: [
                    { nome: "Campeggio e Trekking" },
                    { nome: "SUP, Kayak e Vela" },
                    { nome: "Calcio, Tennis e Padel" },
                    { nome: "Caccia, Pesca e Subacquea" },
                ],
            },
            {
                nome: "Strumenti Musicali e Tempo Libero",
                children: [
                    { nome: "Chitarre, Bassi e Amplificatori" },
                    { nome: "Pianoforti e Tastiere" },
                    { nome: "Batterie e Percussioni" },
                    { nome: "Audio DJ e Strumentazione studio" },
                ],
            },
        ],
    },
    {
        nome: "Giochi, LEGO e Collezionismo",
        children: [
            {
                nome: "LEGO e Costruzioni",
                children: [
                    { nome: "Set LEGO nuovi e sigillati" },
                    { nome: "Set LEGO usati e completi" },
                    { nome: "Minifigure e Pezzi sfusi" },
                    { nome: "Costruzioni e Mattoncini compatibili" },
                ],
            },
            {
                nome: "Giochi e Giocattoli",
                children: [
                    { nome: "Giochi da tavolo e di società" },
                    { nome: "Puzzle" },
                    { nome: "Bambole, Peluche e Action Figure" },
                    { nome: "Modellismo e Droni giocattolo" },
                ],
            },
            {
                nome: "Videogiochi e Console",
                children: [
                    { nome: "Console PlayStation, Xbox e Nintendo" },
                    { nome: "Giochi per console e PC" },
                    { nome: "Accessori Gaming e Volanti" },
                ],
            },
            {
                nome: "Collezionismo e Vintage",
                children: [
                    { nome: "Carte collezionabili" },
                    { nome: "Monete, Francobolli e Cartoline" },
                    { nome: "Fumetti e Manga" },
                    { nome: "Antiquariato e Modernariato" },
                ],
            },
        ],
    },
    {
        nome: "Casa, Arredo e Elettrodomestici",
        children: [
            {
                nome: "Mobili e Arredamento",
                children: [
                    { nome: "Divani, Poltrone e Salotto" },
                    { nome: "Tavoli, Sedie e Cucina" },
                    { nome: "Letti, Armadi e Camera" },
                    { nome: "Scrivanie e Arredo Ufficio" },
                ],
            },
            {
                nome: "Elettrodomestici",
                children: [
                    { nome: "Grandi elettrodomestici" },
                    { nome: "Piccoli elettrodomestici cucina" },
                    { nome: "Aspirapolvere e Pulizia casa" },
                    { nome: "Climatizzatori e Stufe" },
                ],
            },
            {
                nome: "Casalinghi e Tessili",
                children: [
                    { nome: "Lampadari, Applique e Lampade" },
                    { nome: "Tende, Tappeti e Biancheria" },
                    { nome: "Pentole, Stoviglie e Servizio tavola" },
                    { nome: "Organizzazione casa e Cantina" },
                ],
            },
        ],
    },
    {
        nome: "Informatica, Telefonia e Foto",
        children: [
            {
                nome: "Informatica e Computer",
                children: [
                    { nome: "Notebook e Portatili" },
                    { nome: "PC Desktop e Workstation" },
                    { nome: "Monitor, Stampanti e Scanner" },
                    { nome: "Componenti PC e Rete" },
                ],
            },
            {
                nome: "Telefonia e Tablet",
                children: [
                    { nome: "Smartphone" },
                    { nome: "Tablet e iPad" },
                    { nome: "Smartwatch e Wearable" },
                    { nome: "Cover, Caricatori e Accessori" },
                ],
            },
            {
                nome: "Foto, Video e Audio Hi-Fi",
                children: [
                    { nome: "Fotocamere e Obiettivi" },
                    { nome: "Videocamere e Droni" },
                    { nome: "TV, Soundbar e Home Cinema" },
                    { nome: "Cuffie, Casse e Giradischi" },
                ],
            },
        ],
    },
    {
        nome: "Abbigliamento, Accessori e Infanzia",
        children: [
            {
                nome: "Abbigliamento e Calzature",
                children: [
                    { nome: "Abbigliamento Uomo" },
                    { nome: "Abbigliamento Donna" },
                    { nome: "Scarpe e Sneakers" },
                    { nome: "Abbigliamento da Lavoro e Antinfortunistica" },
                ],
            },
            {
                nome: "Borse, Orologi e Accessori",
                children: [
                    { nome: "Borse, Zaini e Valigie" },
                    { nome: "Orologi e Gioielli" },
                    { nome: "Occhiali e Pelletteria" },
                ],
            },
            {
                nome: "Infanzia e Premaman",
                children: [
                    { nome: "Passeggini, Trio e Seggiolini auto" },
                    { nome: "Lettini, Culle e Fasciatoi" },
                    { nome: "Abbigliamento Bimbi" },
                    { nome: "Giochi prima infanzia" },
                ],
            },
        ],
    },
    {
        nome: "Veicoli, Ricambi e Altro",
        children: [
            {
                nome: "Auto, Moto e Veicoli Commerciali",
                children: [
                    { nome: "Auto" },
                    { nome: "Moto e Scooter" },
                    { nome: "Furgoni e Veicoli da lavoro" },
                    { nome: "Camper, Rimorchi e Barche" },
                ],
            },
            {
                nome: "Ricambi e Accessori Veicoli",
                children: [
                    { nome: "Cerchi e Pneumatici" },
                    { nome: "Ricambi Auto e Moto" },
                    { nome: "Autoradio, Navigatori e Box tetto" },
                    { nome: "Caschi e Abbigliamento moto" },
                ],
            },
            {
                nome: "Altro",
                children: [
                    { nome: "Attrezzature varie" },
                    { nome: "Materiali vari" },
                    { nome: "Libri, Riviste e Ufficio" },
                    { nome: "Altro" },
                ],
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

const LEGACY_ANNUNCIO_TO_MACRO = {
    "movimento terra": "Macchine, Utensili e Giardinaggio",
    "edilizia e betoniere": "Edilizia, Materiali e Finiture",
    "ponteggi e facciate": "Edilizia, Materiali e Finiture",
    "lavori in quota": "Edilizia, Materiali e Finiture",
    elettroutensili: "Edilizia, Materiali e Finiture",
    giardinaggio: "Macchine, Utensili e Giardinaggio",
    "idraulica e riscaldamento": "Edilizia, Materiali e Finiture",
    "trasporto e sollevamento": "Macchine, Utensili e Giardinaggio",
    "pulizia industriale": "Macchine, Utensili e Giardinaggio",
    "edilizia e cantiere": "Edilizia, Materiali e Finiture",
    "colori e vernici": "Edilizia, Materiali e Finiture",
    "idraulica e termoidraulica": "Edilizia, Materiali e Finiture",
    "elettricita e illuminazione": "Edilizia, Materiali e Finiture",
    "serramenti e infissi": "Edilizia, Materiali e Finiture",
    "pavimenti e rivestimenti": "Edilizia, Materiali e Finiture",
    "ferramenta e fissaggi": "Macchine, Utensili e Giardinaggio",
    "giardinaggio e esterni": "Macchine, Utensili e Giardinaggio",
    "mezzi e attrezzature": "Macchine, Utensili e Giardinaggio",
    altro: "Veicoli, Ricambi e Altro",
};

function cloneProductTreeNode(node) {
    return {
        ...node,
        children: Array.isArray(node?.children) ? node.children.map(cloneProductTreeNode) : [],
    };
}

function mergeProductTrees(primaryNodes, fallbackNodes = PRODUCT_CATEGORY_TREE) {
    const base = Array.isArray(primaryNodes) ? primaryNodes.map(cloneProductTreeNode) : [];
    const bySlug = new Map();
    for (const node of base) {
        if (node?.slug) bySlug.set(String(node.slug).toLowerCase(), node);
    }
    for (const seed of Array.isArray(fallbackNodes) ? fallbackNodes : []) {
        const key = String(seed?.slug || "").toLowerCase();
        const existing = bySlug.get(key);
        if (existing) {
            existing.children = mergeProductTrees(existing.children || [], seed.children || []);
        } else {
            const cloned = cloneProductTreeNode(seed);
            base.push(cloned);
            if (key) bySlug.set(key, cloned);
        }
    }
    return base;
}

export function getProductTreeFromMeta(metaOrTree) {
    if (Array.isArray(metaOrTree) && metaOrTree.length > 0) {
        return mergeProductTrees(metaOrTree, PRODUCT_CATEGORY_TREE);
    }
    if (Array.isArray(metaOrTree?.albero_categorie_prodotti) && metaOrTree.albero_categorie_prodotti.length > 0) {
        return mergeProductTrees(metaOrTree.albero_categorie_prodotti, PRODUCT_CATEGORY_TREE);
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
        let pool = flat;
        if (nCat) {
            const rootPool = flat.filter((n) => normStr(n.root_nome) === nCat);
            if (rootPool.length > 0) {
                pool = rootPool;
            } else {
                const subRootNode = flat.find((n) => normStr(n.nome) === nCat || normStr(n.path) === nCat);
                if (subRootNode) {
                    pool = flat.filter(
                        (n) => n.slug === subRootNode.slug || String(n.slug || "").startsWith(`${subRootNode.slug}/`)
                    );
                } else if (LEGACY_ANNUNCIO_TO_MACRO[nCat]) {
                    const macro = normStr(LEGACY_ANNUNCIO_TO_MACRO[nCat]);
                    pool = flat.filter((n) => normStr(n.root_nome) === macro);
                } else {
                    pool = [];
                }
            }
        }

        const exact = pool.find(
            (n) => normStr(n.sub_path) === nSub || normStr(n.path) === nSub
        );
        if (exact) return exact;

        const byName = pool.find((n) => Number(n.depth || 1) >= 2 && normStr(n.nome) === nSub);
        if (byName) return byName;

        const globalMatch = flat.find(
            (n) =>
                normStr(n.sub_path) === nSub ||
                normStr(n.path) === nSub ||
                (Number(n.depth || 1) >= 2 && normStr(n.nome) === nSub)
        );
        if (globalMatch) return globalMatch;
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

        if (LEGACY_ANNUNCIO_TO_MACRO[nCat]) {
            const macro = normStr(LEGACY_ANNUNCIO_TO_MACRO[nCat]);
            const macroNode = tree.find((n) => normStr(n.nome) === macro);
            if (macroNode) return macroNode;
        }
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
    const itemResolvedMacro = normStr(resolveAnnuncioCategory(item.categoria));
    const itemSub = normStr(item.sottocategoria);
    const itemSlug = String(item.categoria_slug || "").trim().toLowerCase();
    const cleanSlug = String(targetSlug || "").trim().toLowerCase();

    if (cleanSlug) {
        if (itemSlug) {
            return itemSlug === cleanSlug || itemSlug.startsWith(`${cleanSlug}/`);
        }
        const slugNode = resolveProductCategoryNode(metaOrTree, "", "", cleanSlug);
        if (slugNode) {
            const targetRoot = normStr(slugNode.root_nome);
            if (itemCat !== targetRoot && itemResolvedMacro !== targetRoot) return false;
            if (!slugNode.sub_path) return true;
            const nSubPath = normStr(slugNode.sub_path);
            const nLeafName = normStr(slugNode.nome);
            return (
                itemSub === nSubPath ||
                itemSub.startsWith(`${nSubPath} > `) ||
                itemCat === nLeafName ||
                itemSub === nLeafName ||
                itemSub.startsWith(`${nLeafName} > `)
            );
        }
    }

    if (targetCategoria && targetCategoria !== "Tutti") {
        const nTargetCat = normStr(targetCategoria);
        const targetMacro = normStr(resolveAnnuncioCategory(targetCategoria));
        const directMatch = itemCat.includes(nTargetCat) || nTargetCat.includes(itemCat);
        const macroMatch =
            Boolean(targetMacro) &&
            (itemResolvedMacro === targetMacro || itemCat === targetMacro);
        if (!directMatch && !macroMatch) {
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

export const ANNUNCI_CATEGORY_CATALOG = [...ORDERED_PRODUCT_ANNUNCI_CATALOG];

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
    if (LEGACY_ANNUNCIO_TO_MACRO[n]) return LEGACY_ANNUNCIO_TO_MACRO[n];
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
    const remoteTree = mergeProductTrees(
        Array.isArray(remoteMeta?.albero_categorie_prodotti) ? remoteMeta.albero_categorie_prodotti : [],
        PRODUCT_CATEGORY_TREE
    );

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
