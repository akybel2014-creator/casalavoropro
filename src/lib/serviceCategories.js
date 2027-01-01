import { formatPrezzoIvaBreakdown, normalizeIvaInclusaFlag } from "@/lib/prezzo";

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
    {
        id: "progettazione-e-direzione-lavori",
        name: "Progettazione e direzione lavori",
        subcategories: [
            "Architetti",
            "Ingegneri civili e strutturali",
            "Ingegneri edili",
            "Geometri",
            "Periti edili",
            "Interior designer / Arredatori d'interni",
            "Progettisti del verde / Paesaggisti",
        ],
    },
    {
        id: "catasto-rilievi-e-pratiche",
        name: "Catasto, rilievi e pratiche",
        subcategories: [
            "Pratiche edilizie e CILA / SCIA / Permessi",
            "Catasto e volture catastali",
            "Rilievi topografici e laser scanner",
            "Droni per ispezioni e rilievi",
            "Frazionamenti e riconfinazioni",
            "Stime immobiliari e perizie di parte",
            "Consulenze tecniche (CTP)",
            "Accatastamenti e planimetrie",
        ],
    },
    {
        id: "impianti-energia-e-certificazioni",
        name: "Impianti, energia e certificazioni",
        subcategories: [
            "Certificazioni energetiche (APE)",
            "Termotecnici / Ingegneri energetici",
            "Diagnosi energetiche e riqualificazione",
            "Progettazione impianti elettrici",
            "Progettazione impianti idrici e termoidraulici",
            "Collaudi e verifiche impianti",
            "Consulenti fotovoltaico e comunità energetiche",
        ],
    },
    {
        id: "sicurezza-acustica-e-norme",
        name: "Sicurezza, acustica e norme",
        subcategories: [
            "Coordinatori della sicurezza (CSP / CSE)",
            "Piani di sicurezza e cantieri (PSC / POS)",
            "Tecnici competenti in acustica",
            "Prevenzione incendi e pratiche VV.F.",
            "Geologi e indagini geognostiche",
            "Collaudatori statici e strutturali",
            "Direzione lavori e contabilità di cantiere",
        ],
    },
    {
        id: "consulenza-operativa-e-bonus",
        name: "Consulenza operativa e bonus",
        subcategories: [
            "Pratiche detrazioni e bonus edilizi",
            "Computi metrici e capitolati",
            "Gestione appalti e verifica fornitori",
            "Due diligence tecnico-immobiliare",
        ],
    },
    // Progettazione e direzione lavori
    {
        id: "architetti",
        name: "Architetti",
        subcategories: [
            "Progettazione architettonica e ristrutturazioni",
            "Pratiche edilizie e autorizzazioni",
            "Riqualificazione energetica e design",
        ],
    },
    {
        id: "geometri",
        name: "Geometri",
        subcategories: [
            "Pratiche CILA, SCIA e permessi comunali",
            "Catasto, rilievi e planimetrie",
            "Direzione lavori e contabilità cantiere",
        ],
    },
    {
        id: "ingegneri-civili-e-strutturali",
        name: "Ingegneri civili e strutturali",
        subcategories: [
            "Calcoli strutturali e antisismica",
            "Consolidamento e adeguamento sismico",
            "Progettazione opere civili",
        ],
    },
    {
        id: "ingegneri-edili",
        name: "Ingegneri edili",
        subcategories: [
            "Progettazione integrata edificio",
            "Direzione lavori e gestione cantiere",
            "Recupero e manutenzione fabbricati",
        ],
    },
    {
        id: "interior-designer-arredatori-interni",
        name: "Interior designer / Arredatori d'interni",
        subcategories: [
            "Progettazione spazi interni e layout",
            "Arredo su misura e illuminazione",
            "Rendering 3D e scelta materiali",
        ],
    },
    {
        id: "periti-edili",
        name: "Periti edili",
        subcategories: [
            "Stime tecniche e rilievi fabbricati",
            "Computi metrici e assistenza cantiere",
            "Verifica conformità edilizia",
        ],
    },
    {
        id: "progettisti-del-verde-paesaggisti",
        name: "Progettisti del verde / Paesaggisti",
        subcategories: [
            "Progettazione giardini e parchi",
            "Architettura del paesaggio ed esterni",
            "Scelta essenze e impianti irrigazione",
        ],
    },
    // Catasto, rilievi e pratiche
    {
        id: "accatastamenti-e-planimetrie",
        name: "Accatastamenti e planimetrie",
        subcategories: [
            "Pratiche DOCFA e nuove costruzioni",
            "Variazioni e planimetrie catastali",
            "Allineamento dati catastali",
        ],
    },
    {
        id: "catasto-e-volture-catastali",
        name: "Catasto e volture catastali",
        subcategories: [
            "Volture e visure catastali",
            "Rettifiche e istanze catasto",
            "Aggiornamento intestazioni",
        ],
    },
    {
        id: "consulenze-tecniche-ctp",
        name: "Consulenze tecniche (CTP)",
        subcategories: [
            "Perizie di parte per contenziosi",
            "Accertamenti tecnici preventivi",
            "Assistenza tecnica legale",
        ],
    },
    {
        id: "droni-per-ispezioni-e-rilievi",
        name: "Droni per ispezioni e rilievi",
        subcategories: [
            "Ispezione tetti, facciate e pannelli",
            "Fotogrammetria e modelli 3D",
            "Termografia aerea",
        ],
    },
    {
        id: "frazionamenti-e-riconfinazioni",
        name: "Frazionamenti e riconfinazioni",
        subcategories: [
            "Tipi di frazionamento terreni (PREGEO)",
            "Riconfinazioni e tracciamenti",
            "Verifica confini catastali",
        ],
    },
    {
        id: "pratiche-edilizie-cila-scia-permessi",
        name: "Pratiche edilizie e CILA / SCIA / Permessi",
        subcategories: [
            "CILA e SCIA per ristrutturazioni",
            "Permesso di costruire e sanatorie",
            "Segnalazione certificata di agibilità",
        ],
    },
    {
        id: "rilievi-topografici-e-laser-scanner",
        name: "Rilievi topografici e laser scanner",
        subcategories: [
            "Rilievi plano-altimetrici e GPS",
            "Rilievi architettonici laser scanner 3D",
            "Restituzione nuvole di punti",
        ],
    },
    {
        id: "stime-immobiliari-e-perizie-di-parte",
        name: "Stime immobiliari e perizie di parte",
        subcategories: [
            "Valutazioni commerciali immobili",
            "Perizie danni e vizi costruttivi",
            "Stime per divisioni e successioni",
        ],
    },
    // Impianti: progettazione, energia e certificazioni
    {
        id: "certificazioni-energetiche-ape",
        name: "Certificazioni energetiche (APE)",
        subcategories: [
            "Redazione APE per compravendita e affitto",
            "APE post-intervento e detrazioni",
            "Verifica classe energetica edificio",
        ],
    },
    {
        id: "collaudi-e-verifiche-impianti",
        name: "Collaudi e verifiche impianti",
        subcategories: [
            "Collaudo impianti elettrici e termici",
            "Dichiarazioni di rispondenza (DiRi)",
            "Verifiche periodiche di sicurezza",
        ],
    },
    {
        id: "consulenti-fotovoltaico-e-cer",
        name: "Consulenti fotovoltaico e comunità energetiche",
        subcategories: [
            "Studi di fattibilità fotovoltaico",
            "Configurazione comunità energetiche (CER)",
            "Pratiche GSE e connessione rete",
        ],
    },
    {
        id: "diagnosi-energetiche-e-riqualificazione",
        name: "Diagnosi energetiche e riqualificazione",
        subcategories: [
            "Audit energetici residenziali e aziendali",
            "Piani di efficientamento involucro",
            "Relazioni Legge 10",
        ],
    },
    {
        id: "progettazione-impianti-elettrici",
        name: "Progettazione impianti elettrici",
        subcategories: [
            "Schemi unifilari e quadri elettrici",
            "Impianti civili, terziario e industriali",
            "Illuminotecnica e protezione scariche",
        ],
    },
    {
        id: "progettazione-impianti-idrici-e-termoidraulici",
        name: "Progettazione impianti idrici e termoidraulici",
        subcategories: [
            "Impianti riscaldamento e climatizzazione",
            "Calcoli dispersioni termiche",
            "Pompe di calore e ventilazione (VMC)",
        ],
    },
    {
        id: "termotecnici-ingegneri-energetici",
        name: "Termotecnici / Ingegneri energetici",
        subcategories: [
            "Progettazione termotecnica e Legge 10",
            "Analisi ponti termici e isolamento",
            "Ottimizzazione sistemi energetici",
        ],
    },
    // Sicurezza, acustica e norme
    {
        id: "collaudatori-statici-e-strutturali",
        name: "Collaudatori statici e strutturali",
        subcategories: [
            "Collaudo statico nuove opere",
            "Prove di carico e verifiche strutturali",
            "Certificati di idoneità statica",
        ],
    },
    {
        id: "coordinatori-sicurezza-csp-cse",
        name: "Coordinatori della sicurezza (CSP / CSE)",
        subcategories: [
            "Coordinamento in fase di progettazione (CSP)",
            "Coordinamento in fase di esecuzione (CSE)",
            "Sopralluoghi e verbali sicurezza cantiere",
        ],
    },
    {
        id: "direzione-lavori-e-contabilita-cantiere",
        name: "Direzione lavori e contabilità di cantiere",
        subcategories: [
            "Direzione artistica e tecnica lavori",
            "Stati avanzamento lavori (SAL)",
            "Controllo qualità e tempi cantiere",
        ],
    },
    {
        id: "geologi-e-indagini-geognostiche",
        name: "Geologi e indagini geognostiche",
        subcategories: [
            "Relazioni geologiche e sismiche",
            "Prove penetrometriche e sondaggi",
            "Stabilità versanti e fondazioni",
        ],
    },
    {
        id: "piani-sicurezza-cantieri-psc-pos",
        name: "Piani di sicurezza e cantieri (PSC / POS)",
        subcategories: [
            "Redazione PSC e fascicolo dell'opera",
            "Redazione POS per imprese esecutrici",
            "PiMUS e piani di emergenza cantiere",
        ],
    },
    {
        id: "prevenzione-incendi-e-pratiche-vvf",
        name: "Prevenzione incendi e pratiche VV.F.",
        subcategories: [
            "Valutazione progetti e SCIA antincendio",
            "Rinnovi periodici conformità VV.F.",
            "Classificazione resistenza al fuoco",
        ],
    },
    {
        id: "tecnici-competenti-in-acustica",
        name: "Tecnici competenti in acustica",
        subcategories: [
            "Valutazione impatto e clima acustico",
            "Requisiti acustici passivi edifici",
            "Collaudi e fonometrie certificate",
        ],
    },
    // Consulenza operativa e bonus
    {
        id: "computi-metrici-e-capitolati",
        name: "Computi metrici e capitolati",
        subcategories: [
            "Computi metrici estimativi dettagliati",
            "Capitolati speciali d'appalto",
            "Confronto preventivi e analisi prezzi",
        ],
    },
    {
        id: "due-diligence-tecnico-immobiliare",
        name: "Due diligence tecnico-immobiliare",
        subcategories: [
            "Verifica conformità urbanistica e catastale",
            "Analisi documentale pre-acquisto",
            "Stima interventi manutentivi",
        ],
    },
    {
        id: "gestione-appalti-e-verifica-fornitori",
        name: "Gestione appalti e verifica fornitori",
        subcategories: [
            "Preparazione gare e contratti appalto",
            "Verifica requisiti tecnico-professionali",
            "Monitoraggio fornitori e subappalti",
        ],
    },
    {
        id: "pratiche-detrazioni-e-bonus-edilizi",
        name: "Pratiche detrazioni e bonus edilizi",
        subcategories: [
            "Pratiche ENEA e asseverazioni",
            "Bonus ristrutturazione ed Ecobonus",
            "Sismabonus e verifica documentale",
        ],
    },
    // Legale e Avvocati
    {
        id: "avvocato-amministrativista",
        name: "Avvocato amministrativista",
        subcategories: [
            "Ricorsi TAR e atti amministrativi",
            "Permessi edilizi e urbanistica",
            "Appalti pubblici e gare",
        ],
    },
    {
        id: "avvocato-civilista",
        name: "Avvocato civilista",
        subcategories: [
            "Contenziosi civili e responsabilità",
            "Contratti e obbligazioni",
            "Successioni e tutela patrimonio",
        ],
    },
    {
        id: "avvocato-del-lavoro",
        name: "Avvocato del lavoro",
        subcategories: [
            "Contratti di lavoro e collaborazioni",
            "Licenziamenti e vertenze sindacali",
            "Sicurezza e compliance aziendale",
        ],
    },
    {
        id: "avvocato-penalista",
        name: "Avvocato penalista",
        subcategories: [
            "Difesa penale e assistenza indagini",
            "Reati edilizi e sicurezza cantiere",
            "Responsabilità penale d'impresa",
        ],
    },
    {
        id: "avvocato-tributarista-fiscale",
        name: "Avvocato tributarista / fiscale",
        subcategories: [
            "Contenzioso tributario e cartelle",
            "Consulenza fiscale e bonus edilizi",
            "Accertamenti e verifiche fiscali",
        ],
    },
    {
        id: "consulenza-legale-imprese-e-appalti",
        name: "Consulenza legale per imprese e appalti",
        subcategories: [
            "Contratti d'appalto e subappalto",
            "Gestione riserve e ritardi cantiere",
            "Assistenza continuativa aziende",
        ],
    },
    {
        id: "diritto-condominiale",
        name: "Diritto condominiale",
        subcategories: [
            "Impugnazione delibere assembleari",
            "Controversie tra condomini e spese",
            "Lavori straordinari e parti comuni",
        ],
    },
    {
        id: "diritto-immobiliare-e-locazioni",
        name: "Diritto immobiliare e locazioni",
        subcategories: [
            "Compravendite e preliminari",
            "Contratti di locazione e sfratti",
            "Vizi occulti e tutele acquirente",
        ],
    },
    {
        id: "recupero-crediti-e-contrattualistica",
        name: "Recupero crediti e contrattualistica",
        subcategories: [
            "Diffide e decreti ingiuntivi",
            "Redazione e revisione contratti",
            "Gestione insoluti B2B e privati",
        ],
    },
    {
        id: "risarcimento-danni-e-infortunistica",
        name: "Risarcimento danni e infortunistica",
        subcategories: [
            "Danni da cantiere e ristrutturazione",
            "Infortuni sul lavoro e responsabilità",
            "Sinistri e pratiche assicurative",
        ],
    },
];

export const SERVICE_MACRO_CATEGORIES = [
    {
        id: "edilizia-finiture",
        label: "Edilizia, muratura e finiture",
        items: [
            "Edilizia & Muratura",
            "Pavimenti & Rivestimenti",
            "Pittura, Cartongesso & Finiture",
            "Serramenti, Infissi & Fabbro",
        ],
    },
    {
        id: "impianti-esecuzione-manutenzione",
        label: "Impianti: installazione e manutenzione",
        items: [
            "Elettricità & Fotovoltaico",
            "Idraulica & Termoidraulica",
        ],
    },
    {
        id: "esterni-pulizie-trasporti",
        label: "Esterni, pulizie e trasporti",
        items: [
            "Giardinaggio & Esterni",
            "Pulizie, Sanificazioni & Sgomberi",
            "Traslochi & Trasporti",
        ],
    },
    {
        id: "corsi-di-formazione",
        label: "Corsi di formazione",
        items: [CORSI_FORMAZIONE_CATEGORY],
    },
    {
        id: "progettazione-direzione-lavori",
        label: "Progettazione e direzione lavori",
        items: [
            "Architetti",
            "Geometri",
            "Ingegneri civili e strutturali",
            "Ingegneri edili",
            "Interior designer / Arredatori d'interni",
            "Periti edili",
            "Progettisti del verde / Paesaggisti",
        ],
    },
    {
        id: "catasto-rilievi-pratiche",
        label: "Catasto, rilievi e pratiche",
        items: [
            "Accatastamenti e planimetrie",
            "Catasto e volture catastali",
            "Consulenze tecniche (CTP)",
            "Droni per ispezioni e rilievi",
            "Frazionamenti e riconfinazioni",
            "Pratiche edilizie e CILA / SCIA / Permessi",
            "Rilievi topografici e laser scanner",
            "Stime immobiliari e perizie di parte",
            "Tecnici & Pratiche Edilizie",
        ],
    },
    {
        id: "impianti-energia-e-certificazioni",
        label: "Impianti, energia e certificazioni",
        items: [
            "Certificazioni energetiche (APE)",
            "Collaudi e verifiche impianti",
            "Consulenti fotovoltaico e comunità energetiche",
            "Diagnosi energetiche e riqualificazione",
            "Progettazione impianti elettrici",
            "Progettazione impianti idrici e termoidraulici",
            "Termotecnici / Ingegneri energetici",
        ],
    },
    {
        id: "sicurezza-acustica-norme",
        label: "Sicurezza, acustica e norme",
        items: [
            "Collaudatori statici e strutturali",
            "Coordinatori della sicurezza (CSP / CSE)",
            "Direzione lavori e contabilità di cantiere",
            "Geologi e indagini geognostiche",
            "Piani di sicurezza e cantieri (PSC / POS)",
            "Prevenzione incendi e pratiche VV.F.",
            "Tecnici competenti in acustica",
        ],
    },
    {
        id: "consulenza-operativa-bonus",
        label: "Consulenza operativa e bonus",
        items: [
            "Computi metrici e capitolati",
            "Due diligence tecnico-immobiliare",
            "Gestione appalti e verifica fornitori",
            "Pratiche detrazioni e bonus edilizi",
        ],
    },
    {
        id: "legale-avvocati",
        label: "Legale e Avvocati",
        items: [
            "Avvocato amministrativista",
            "Avvocato civilista",
            "Avvocato del lavoro",
            "Avvocato penalista",
            "Avvocato tributarista / fiscale",
            "Consulenza legale per imprese e appalti",
            "Diritto condominiale",
            "Diritto immobiliare e locazioni",
            "Recupero crediti e contrattualistica",
            "Risarcimento danni e infortunistica",
        ],
    },
];

export const CANONICAL_SERVICE_GROUPS = [
    ...SERVICE_CATEGORY_CATALOG.slice(0, 16).map((c) => ({
        id: c.id,
        slug: c.id,
        label: c.name,
        items: [...(Array.isArray(c.subcategories) ? c.subcategories : [])],
    })),
    {
        id: "legale-e-avvocati",
        slug: "legale-e-avvocati",
        label: "Legale e Avvocati",
        items: [
            "Avvocato civilista",
            "Avvocato penalista",
            "Avvocato del lavoro",
            "Avvocato amministrativista",
            "Avvocato tributarista / fiscale",
            "Diritto immobiliare e locazioni",
            "Diritto condominiale",
            "Recupero crediti e contrattualistica",
            "Risarcimento danni e infortunistica",
            "Consulenza legale per imprese e appalti",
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
    architetto: "Architetti",
    "ingegnere civile": "Ingegneri civili e strutturali",
    "ingegnere strutturale": "Ingegneri civili e strutturali",
    "ingegnere edile": "Ingegneri edili",
    "perito edile": "Periti edili",
    "interior designer": "Interior designer / Arredatori d'interni",
    paesaggista: "Progettisti del verde / Paesaggisti",
    ape: "Certificazioni energetiche (APE)",
    "certificazione energetica": "Certificazioni energetiche (APE)",
    cila: "Pratiche edilizie e CILA / SCIA / Permessi",
    scia: "Pratiche edilizie e CILA / SCIA / Permessi",
    "pratiche edilizie": "Pratiche edilizie e CILA / SCIA / Permessi",
    catasto: "Catasto e volture catastali",
    docfa: "Accatastamenti e planimetrie",
    ctp: "Consulenze tecniche (CTP)",
    termotecnico: "Termotecnici / Ingegneri energetici",
    geologo: "Geologi e indagini geognostiche",
    "csp / cse": "Coordinatori della sicurezza (CSP / CSE)",
    "psc / pos": "Piani di sicurezza e cantieri (PSC / POS)",
    "bonus edilizi": "Pratiche detrazioni e bonus edilizi",
    avvocato: "Avvocato civilista",
    "studio legale": "Avvocato civilista",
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
        nome: "Edilizia",
        children: [
            { nome: "Betoniere e impastatrici" },
            { nome: "Demolizione e martelli demolitori" },
            { nome: "Levigatrici, scanalatrici e carteggiatrici" },
            { nome: "Taglio, carotaggio e troncatrici" },
            { nome: "Compattazione, vibrazione e costipatori" },
            { nome: "Ponteggi, puntelli e casseforme" },
            { nome: "Misurazione, livelle laser e tracciatori" },
            { nome: "Attrezzatura manuale e accessori cantiere" },
        ],
    },
    {
        nome: "Movimentazione",
        children: [
            { nome: "Piattaforme aeree" },
            { nome: "Trabatelli e scale professionali" },
            { nome: "Transpallet" },
            { nome: "Transpallet manuali ed elettrici" },
            { nome: "Carrelli Elevatori Elettrici" },
            { nome: "Carrelli Elevatori Diesel" },
            { nome: "Stoccatori Elettrici" },
            { nome: "Stoccatori Elettrici Autocaricanti" },
            { nome: "Carrelli elevatori e sollevatori telescopici" },
            { nome: "Miniescavatori" },
            { nome: "Mini Dumper" },
            { nome: "Movimento terra (miniescavatori, minipale, dumper)" },
            { nome: "Argani, paranchi e sollevamento carichi" },
            { nome: "Rampe di carico e carrelli trasporto" },
        ],
    },
    {
        nome: "Giardinaggio",
        children: [
            { nome: "Motoseghe e potatori" },
            { nome: "Biotrituratori e cippatrici" },
            { nome: "Rasaerba, trattorini e decespugliatori" },
            { nome: "Tagliasiepi e soffiatori" },
            { nome: "Trivelle, motozappe e motocoltivatori" },
            { nome: "Sementi, terricci e concimi" },
            { nome: "Irrigazione, pompe e accessori giardino" },
        ],
    },
    {
        nome: "Climatizzazione ed eventi",
        children: [
            { nome: "Riscaldatori e generatori di aria calda" },
            { nome: "Condizionatori e raffrescatori portatili" },
            { nome: "Deumidificatori ed essiccatori da cantiere" },
            { nome: "Ventilatori ed estrattori d'aria" },
            { nome: "Gazebo, tendoni e coperture eventi" },
            { nome: "Tavoli, sedie, transenne e allestimenti" },
        ],
    },
    {
        nome: "Illuminazione e generatori",
        children: [
            { nome: "Torri faro e fari da cantiere LED" },
            { nome: "Gruppi elettrogeni silenziati e portatili" },
            { nome: "Caricabatterie, avviatori e power station" },
            { nome: "Quadri elettrici da cantiere e prolunghe industriali" },
            { nome: "Compressori d'aria e utensili pneumatici" },
        ],
    },
    {
        nome: "Pulizia",
        children: [
            { nome: "Idropulitrici ad acqua fredda e calda" },
            { nome: "Lavasciuga pavimenti" },
            { nome: "Monospazzole e lucidatrici" },
            { nome: "Aspiratori industriali" },
            { nome: "Spazzatrici meccaniche e motorizzate" },
            { nome: "Generatori di vapore e sanificazione" },
        ],
    },
    {
        nome: "Autonoleggio",
        children: [
            { nome: "Furgoni chiusi" },
            { nome: "Furgoni cassonati e ribaltabili" },
            { nome: "Furgoni con sponda idraulica" },
            { nome: "Pulmini 9 posti" },
            { nome: "Autovetture e veicoli commerciali" },
            { nome: "Rimorchi e carrelli appendice" },
        ],
    },
    {
        nome: "Vendita & Usato",
        children: [
            { nome: "Mezzi e macchinari ex-noleggio" },
            { nome: "Attrezzature edili usate e nuove" },
            { nome: "Macchine movimento terra e sollevamento in vendita" },
            { nome: "Attrezzature giardinaggio e pulizia in vendita" },
            { nome: "Veicoli commerciali e furgoni usati" },
            { nome: "Ricambi, accessori e stock materiali" },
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
    "movimento terra": "Movimentazione",
    "piattaforme aeree": "Movimentazione",
    "trasporto e sollevamento": "Movimentazione",
    "lavori in quota": "Movimentazione",
    "carrelli elevatori elettrici": "Movimentazione",
    "carrelli elevatori diesel": "Movimentazione",
    miniescavatori: "Movimentazione",
    "mini dumper": "Movimentazione",
    "stoccatori elettrici autocaricanti": "Movimentazione",
    transpallet: "Movimentazione",
    "stoccatori elettrici": "Movimentazione",
    "edilizia e betoniere": "Edilizia",
    "ponteggi e facciate": "Edilizia",
    elettroutensili: "Edilizia",
    "edilizia e cantiere": "Edilizia",
    "edilizia, materiali e finiture": "Edilizia",
    "colori e vernici": "Edilizia",
    "pavimenti e rivestimenti": "Edilizia",
    "serramenti e infissi": "Edilizia",
    "idraulica e termoidraulica": "Edilizia",
    "idraulica e riscaldamento": "Climatizzazione ed eventi",
    "elettricita e illuminazione": "Illuminazione e generatori",
    "macchine, utensili e giardinaggio": "Giardinaggio",
    "giardinaggio e esterni": "Giardinaggio",
    "ferramenta e fissaggi": "Edilizia",
    "mezzi e attrezzature": "Movimentazione",
    "pulizia industriale": "Pulizia",
    "veicoli, ricambi e altro": "Autonoleggio",
    bagno: "Vendita & Usato",
    contract: "Vendita & Usato",
    decor: "Vendita & Usato",
    "sport e tempo libero": "Vendita & Usato",
    "giochi, lego e collezionismo": "Vendita & Usato",
    "casa, arredo e elettrodomestici": "Vendita & Usato",
    "informatica, telefonia e foto": "Vendita & Usato",
    "abbigliamento, accessori e infanzia": "Vendita & Usato",
    altro: "Vendita & Usato",
};

function cloneProductTreeNode(node) {
    return {
        ...node,
        children: Array.isArray(node?.children) ? node.children.map(cloneProductTreeNode) : [],
    };
}

function mergeProductTrees(primaryNodes, fallbackNodes = PRODUCT_CATEGORY_TREE) {
    const primaryList = Array.isArray(primaryNodes) ? primaryNodes : [];
    const primaryBySlug = new Map();
    const primaryByName = new Map();
    for (const node of primaryList) {
        if (node?.slug) primaryBySlug.set(String(node.slug).toLowerCase(), node);
        if (node?.nome) primaryByName.set(normStr(node.nome), node);
    }

    return (Array.isArray(fallbackNodes) ? fallbackNodes : []).map((seed) => {
        const key = String(seed?.slug || "").toLowerCase();
        const nameKey = normStr(seed?.nome);
        const existing = primaryBySlug.get(key) || primaryByName.get(nameKey);
        const merged = cloneProductTreeNode(seed);
        if (existing) {
            if (existing.id !== undefined) merged.id = existing.id;
            if (existing.parent_id !== undefined) merged.parent_id = existing.parent_id;
        }
        merged.children = mergeProductTrees(existing?.children || [], seed.children || []);
        return merged;
    });
}

export function getProductTreeFromMeta(metaOrTree) {
    if (Array.isArray(metaOrTree) && metaOrTree.length > 0) {
        return metaOrTree.some((n) => n && (n.id !== undefined || n.source === "neon"))
            ? metaOrTree
            : mergeProductTrees(metaOrTree, PRODUCT_CATEGORY_TREE);
    }
    if (metaOrTree?.source === "neon" && Array.isArray(metaOrTree?.albero_categorie_prodotti)) {
        return metaOrTree.albero_categorie_prodotti;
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
                if (itemSlug === scoped.slug || itemSlug.startsWith(`${scoped.slug}/`)) {
                    return true;
                }
            }
        }
        if (
            itemSub === nTargetSub ||
            itemSub.startsWith(`${nTargetSub} > `) ||
            itemSub.endsWith(` > ${nTargetSub}`) ||
            itemCat === nTargetSub
        ) {
            return true;
        }
        const hay = normStr(`${item.titolo || ""} ${item.descrizione || ""}`);
        if (nTargetSub === "carrelli elevatori elettrici") {
            return (itemSub.startsWith("carrelli elevatori e sollevatori telescopici") && hay.includes("elettric")) || (hay.includes("carrell") && hay.includes("elettric"));
        }
        if (nTargetSub === "carrelli elevatori diesel") {
            return (itemSub.startsWith("carrelli elevatori e sollevatori telescopici") && hay.includes("diesel")) || (hay.includes("carrell") && hay.includes("diesel"));
        }
        if (nTargetSub === "miniescavatori") {
            return itemSub.startsWith("movimento terra") && (hay.includes("miniescavator") || hay.includes("escavator"));
        }
        if (nTargetSub === "mini dumper") {
            return itemSub.startsWith("movimento terra") && hay.includes("dumper");
        }
        if (nTargetSub === "stoccatori elettrici autocaricanti") {
            return hay.includes("stoccator") && hay.includes("autocaricant");
        }
        if (nTargetSub === "transpallet") {
            return itemSub.startsWith("transpallet manuali ed elettrici");
        }
        if (nTargetSub === "stoccatori elettrici") {
            return (itemSub.startsWith("transpallet manuali ed elettrici") && hay.includes("stoccator")) || (hay.includes("stoccator") && hay.includes("elettric"));
        }
        return false;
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

export const ANNUNCI_CATEGORY_CATALOG = [...ORDERED_PRODUCT_ANNUNCI_CATALOG];

export const ANNUNCI_CATEGORIES = ANNUNCI_CATEGORY_CATALOG.map((c) => c.name);

export const ANNUNCI_SUBCATEGORIES_MAP = Object.fromEntries(
    ANNUNCI_CATEGORY_CATALOG.map((c) => [c.name, c.subcategories])
);

export const ANNUNCI_UNITA_DEFAULT = ["giorno", "ora", "settimana", "mese", "fisso"];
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
    add(ANNUNCI_SUBCATEGORIES_MAP[canonical]);
    add(ANNUNCI_SUBCATEGORIES_MAP[raw]);
    if (extraMap && typeof extraMap === "object" && ANNUNCI_SUBCATEGORIES_MAP[canonical]) {
        const allowedKeys = new Set(ANNUNCI_SUBCATEGORIES_MAP[canonical].map((x) => normStr(x)));
        const filteredRemote = (Array.isArray(extraMap[canonical]) ? extraMap[canonical] : [])
            .filter((x) => allowedKeys.has(normStr(x)));
        add(filteredRemote);
    }
    return out;
}

export function mergeAnnunciMeta(remoteMeta) {
    const isLiveNeon = remoteMeta?.source === "neon";
    const remoteTree = isLiveNeon && Array.isArray(remoteMeta?.albero_categorie_prodotti)
        ? remoteMeta.albero_categorie_prodotti
        : mergeProductTrees(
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

    const mergedCats = remoteTree.map((root) => root.nome).filter(Boolean);
    const remoteUnita = Array.isArray(remoteMeta?.unita) ? remoteMeta.unita : [];
    const unitaSet = new Set(["giorno", "ora", "settimana", "mese", "fisso", ...remoteUnita]);

    return {
        source: isLiveNeon ? "neon" : "static",
        categorie: isLiveNeon ? mergedCats : mergedCats.length > 0 ? mergedCats : ANNUNCI_CATEGORIES,
        sottocategorie: isLiveNeon
            ? mergedSubMap
            : Object.keys(mergedSubMap).length > 0
                ? mergedSubMap
                : ANNUNCI_SUBCATEGORIES_MAP,
        albero_categorie_prodotti: remoteTree,
        unita: Array.from(unitaSet),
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

export function formatAnnuncioPrice(item) {
    if (!item) {
        return {
            hasNumericPrice: false,
            isChiediInfo: true,
            text: "Chiedi info",
            priceLabel: "Chiedi info",
            unitLabel: "",
            ivaInclusa: false,
            ivaBreakdown: null,
        };
    }
    const tipo = String(item.tipo || "").trim().toLowerCase();
    const modalita = String(item.modalita_prezzo || "").trim().toLowerCase();
    const hasRawValue = item.prezzo !== null && item.prezzo !== undefined && String(item.prezzo).trim() !== "";
    const rawNum = hasRawValue ? Number(item.prezzo) : NaN;
    const isChiediInfo =
        Boolean(item.chiedi_info) ||
        modalita === "chiedi_info" ||
        (tipo === "noleggio" && (!hasRawValue || !Number.isFinite(rawNum) || rawNum <= 0));

    if (isChiediInfo) {
        const labelText = tipo === "noleggio" ? "Chiedi info" : "Trattativa / Info";
        return {
            hasNumericPrice: false,
            isChiediInfo: true,
            text: labelText,
            priceLabel: labelText,
            unitLabel: "",
            ivaInclusa: false,
            ivaBreakdown: null,
        };
    }

    const ivaInclusa = normalizeIvaInclusaFlag(item.iva_inclusa, false);
    const numeric = Number.isFinite(rawNum) && rawNum >= 0 ? rawNum : 0;
    const formatted = `€ ${numeric.toLocaleString("it-IT", {
        minimumFractionDigits: numeric % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    })}`;

    if (tipo === "noleggio") {
        const rawUnit = modalita === "ora" ? "ora" : modalita === "giorno" ? "giorno" : String(item.unita || "giorno").trim().toLowerCase() || "giorno";
        const unit = rawUnit === "fisso" ? "giorno" : rawUnit;
        const unitLabel = `/ ${unit}`;
        return {
            hasNumericPrice: true,
            isChiediInfo: false,
            text: `${formatted} / ${unit}`,
            priceLabel: formatted,
            unitLabel,
            unit,
            ivaInclusa,
            ivaBreakdown: formatPrezzoIvaBreakdown(numeric, ivaInclusa, unitLabel),
        };
    }

    return {
        hasNumericPrice: true,
        isChiediInfo: false,
        text: formatted,
        priceLabel: formatted,
        unitLabel: "",
        unit: "fisso",
        ivaInclusa,
        ivaBreakdown: formatPrezzoIvaBreakdown(numeric, ivaInclusa, ""),
    };
}

export function normalizeItalianPhoneForWhatsApp(rawPhone) {
    const clean = String(rawPhone || "").trim();
    if (!clean) return "";
    let digits = clean.replace(/[^\d+]/g, "");
    if (digits.startsWith("+")) digits = digits.slice(1);
    else if (digits.startsWith("00")) digits = digits.slice(2);
    digits = digits.replace(/\D/g, "");
    if (!digits || digits.length < 6) return "";
    if (!digits.startsWith("39") && digits.length >= 9 && digits.length <= 10) {
        return `39${digits}`;
    }
    return digits;
}

export function buildQuickWhatsAppUrl(phone, toolTitle, aziendaNome = "") {
    const waDigits = normalizeItalianPhoneForWhatsApp(phone);
    if (!waDigits) return "";
    const titlePart = String(toolTitle || "questa attrezzatura").trim();
    const companyPart = String(aziendaNome || "").trim();
    const text = companyPart
        ? `Ciao ${companyPart}, vorrei informazioni su "${titlePart}" visto su CasaLavoroPRO.`
        : `Ciao, vorrei informazioni su "${titlePart}" visto su CasaLavoroPRO.`;
    return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
}

export function buildQuickMailtoUrl(email, toolTitle, tipo = "noleggio") {
    const cleanEmail = String(email || "").trim();
    if (!cleanEmail || !cleanEmail.includes("@")) return "";
    const titlePart = String(toolTitle || "Prodotto / Attrezzatura").trim();
    const isRental = String(tipo || "").trim().toLowerCase() === "noleggio";
    const subject = isRental ? `Richiesta info noleggio: ${titlePart}` : `Richiesta info prodotto: ${titlePart}`;
    const body = `Ciao,\nvorrei ricevere maggiori informazioni su "${titlePart}" visto su CasaLavoroPRO.`;
    return `mailto:${cleanEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function resolveShareOrigin(origin = "") {
    const explicit = String(origin || "").trim();
    if (explicit) return explicit.replace(/\/+$/, "");
    if (typeof window !== "undefined" && window.location?.origin) {
        const current = window.location.origin.replace(/\/+$/, "");
        if (/^https?:\/\/[a-z0-9.-]*pages\.dev$/i.test(current)) {
            return "https://casalavoropro.com";
        }
        return current;
    }
    return "https://casalavoropro.com";
}

export function buildPlatformReviewPageUrl(origin = "") {
    return `${resolveShareOrigin(origin)}/?recensione-piattaforma=1#recensione-piattaforma`;
}

export function buildPlatformReviewShareWhatsAppUrl(origin = "") {
    const reviewUrl = buildPlatformReviewPageUrl(origin);
    const text = `Ciao! Se hai usato CasaLavoroPRO, puoi lasciare una breve recensione sulla piattaforma cliccando qui: ${reviewUrl}\nGrazie per il tuo supporto!`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildCompanyReviewPageUrl(aziendaId, origin = "") {
    const cleanId = String(aziendaId || "").trim();
    const base = resolveShareOrigin(origin);
    if (!cleanId) return buildPlatformReviewPageUrl(base);
    return `${base}/recensione?azienda=${encodeURIComponent(cleanId)}`;
}

export function buildCompanyClientReviewWhatsAppUrl(azienda, reviewUrl = "", phone = "", origin = "") {
    const digits = normalizeItalianPhoneForWhatsApp(phone);
    const nome = String(azienda?.nome || "la nostra azienda").trim();
    const targetUrl = String(reviewUrl || "").trim() || buildCompanyReviewPageUrl(azienda?.id, origin);
    const text = `Ciao, grazie per aver scelto ${nome}. Puoi lasciare una breve recensione sul lavoro svolto cliccando qui: ${targetUrl}\nGrazie per il tuo tempo!`;
    if (digits) {
        return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildReviewRequestWhatsAppUrl(azienda, origin = "") {
    const digits = normalizeItalianPhoneForWhatsApp(azienda?.whatsapp || azienda?.telefono || "");
    const nome = String(azienda?.nome || "artigiano").trim();
    const reviewUrl = buildPlatformReviewPageUrl(origin);
    const text = `Ciao ${nome}, siamo lo staff di CasaLavoroPRO. Se hai avuto una buona esperienza sulla nostra piattaforma, puoi lasciarci una breve recensione cliccando qui: ${reviewUrl}\nGrazie per il tuo supporto!`;
    if (digits) {
        return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildReviewRequestMailtoUrl(azienda, origin = "") {
    const email = String(azienda?.email || azienda?.pec || "").trim();
    if (!email || !email.includes("@")) return "";
    const nome = String(azienda?.nome || "artigiano").trim();
    const reviewUrl = buildPlatformReviewPageUrl(origin);
    const subject = `CasaLavoroPRO - Lascia una recensione sulla piattaforma`;
    const body = `Ciao ${nome},\n\nsiamo lo staff di CasaLavoroPRO. Se hai avuto una buona esperienza sulla nostra piattaforma, puoi lasciarci una breve recensione aprendo questo link:\n${reviewUrl}\n\nGrazie per la collaborazione!\nStaff CasaLavoroPRO`;
    return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

