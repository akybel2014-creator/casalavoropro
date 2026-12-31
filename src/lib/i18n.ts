export const SUPPORTED_LANGS = ["it", "es", "en", "pt", "fr", "de"] as const;
export type AppLang = (typeof SUPPORTED_LANGS)[number];

export const PREFIX_LANGS = ["es", "en", "pt", "fr", "de"] as const;
export const DEFAULT_LANG: AppLang = "it";
export const LANG_STORAGE_KEY = "casalavoropro_lang";
export const LANG_COOKIE_KEY = "clpro_lang";

export interface LangMeta {
  code: AppLang;
  shortLabel: string;
  nativeName: string;
  hreflang: string;
  ogLocale: string;
  countryCode: string;
}

export const LANG_CONFIG: Record<AppLang, LangMeta> = {
  it: {
    code: "it",
    shortLabel: "IT",
    nativeName: "Italiano",
    hreflang: "it",
    ogLocale: "it_IT",
    countryCode: "IT",
  },
  es: {
    code: "es",
    shortLabel: "ES",
    nativeName: "Español",
    hreflang: "es",
    ogLocale: "es_ES",
    countryCode: "ES",
  },
  en: {
    code: "en",
    shortLabel: "EN",
    nativeName: "English",
    hreflang: "en",
    ogLocale: "en_US",
    countryCode: "EN",
  },
  pt: {
    code: "pt",
    shortLabel: "PT",
    nativeName: "Português",
    hreflang: "pt",
    ogLocale: "pt_PT",
    countryCode: "PT",
  },
  fr: {
    code: "fr",
    shortLabel: "FR",
    nativeName: "Français",
    hreflang: "fr",
    ogLocale: "fr_FR",
    countryCode: "FR",
  },
  de: {
    code: "de",
    shortLabel: "DE",
    nativeName: "Deutsch",
    hreflang: "de",
    ogLocale: "de_DE",
    countryCode: "DE",
  },
};

export const LANG_OPTIONS: LangMeta[] = SUPPORTED_LANGS.map((code) => LANG_CONFIG[code]);

export function normalizeLang(raw: unknown): AppLang {
  const clean = String(raw ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 2);
  if ((SUPPORTED_LANGS as readonly string[]).includes(clean)) {
    return clean as AppLang;
  }
  return DEFAULT_LANG;
}

export function extractLangFromPathname(pathname: string): {
  lang: AppLang;
  strippedPath: string;
} {
  const raw = String(pathname || "/");
  const match = raw.match(/^\/(es|en|pt|fr|de)(?=\/|$)(.*)$/i);
  if (!match) {
    const normalized = raw === "/" ? "/" : raw.replace(/\/+$/, "") || "/";
    return { lang: "it", strippedPath: normalized };
  }
  const lang = normalizeLang(match[1]);
  const rest = match[2] || "/";
  const normalizedRest = rest === "/" ? "/" : rest.replace(/\/+$/, "") || "/";
  return { lang, strippedPath: normalizedRest.startsWith("/") ? normalizedRest : `/${normalizedRest}` };
}

export function stripLangPrefix(pathname: string): string {
  return extractLangFromPathname(pathname).strippedPath;
}

export function localizePath(to: string, lang: AppLang): string {
  const raw = String(to || "/");
  if (/^(https?:|mailto:|tel:)/i.test(raw)) {
    return raw;
  }

  let pathPart = raw;
  let searchPart = "";
  let hashPart = "";

  const hashIdx = pathPart.indexOf("#");
  if (hashIdx !== -1) {
    hashPart = pathPart.slice(hashIdx);
    pathPart = pathPart.slice(0, hashIdx);
  }
  const searchIdx = pathPart.indexOf("?");
  if (searchIdx !== -1) {
    searchPart = pathPart.slice(searchIdx);
    pathPart = pathPart.slice(0, searchIdx);
  }

  const normalizedInput = pathPart ? (pathPart.startsWith("/") ? pathPart : `/${pathPart}`) : "/";
  const { strippedPath } = extractLangFromPathname(normalizedInput);

  let localizedBase: string;
  if (lang === "it") {
    localizedBase = strippedPath;
  } else if (strippedPath === "/") {
    localizedBase = `/${lang}/`;
  } else {
    localizedBase = `/${lang}${strippedPath}`;
  }

  return `${localizedBase}${searchPart}${hashPart}`;
}

export function persistLanguagePreference(lang: AppLang): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignora errori storage
    }
  }
  if (typeof document !== "undefined") {
    try {
      document.cookie = `${LANG_COOKIE_KEY}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // ignora errori cookie
    }
  }
}

export function readStoredLanguagePreference(): AppLang | null {
  if (typeof window !== "undefined") {
    try {
      const val = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (val && (SUPPORTED_LANGS as readonly string[]).includes(val.toLowerCase())) {
        return val.toLowerCase() as AppLang;
      }
    } catch {
      // ignora
    }
  }
  if (typeof document !== "undefined") {
    try {
      const match = document.cookie.match(/(?:^|;\s*)clpro_lang=(it|es|en|pt|fr|de)(?:;|$)/i);
      if (match) {
        return match[1].toLowerCase() as AppLang;
      }
    } catch {
      // ignora
    }
  }
  return null;
}

export function getLocationSearchConfig(
  lang: AppLang,
  overrideCountryCodes?: string
): { countrycodes: string; acceptLanguage: string } {
  const defaults: Record<AppLang, { countrycodes: string; acceptLanguage: string }> = {
    it: { countrycodes: "it", acceptLanguage: "it" },
    es: { countrycodes: "es", acceptLanguage: "es" },
    en: { countrycodes: "gb,us,ie,it,es,pt,fr,de", acceptLanguage: "en" },
    pt: { countrycodes: "pt", acceptLanguage: "pt" },
    fr: { countrycodes: "fr", acceptLanguage: "fr" },
    de: { countrycodes: "de", acceptLanguage: "de" },
  };
  const base = defaults[lang] || defaults.it;
  if (typeof overrideCountryCodes === "string") {
    const raw = overrideCountryCodes.trim().toLowerCase();
    if (raw === "all" || raw === "*") {
      return { countrycodes: "", acceptLanguage: base.acceptLanguage };
    }
    const sanitized = raw
      .split(",")
      .map((c) => c.trim())
      .filter((c) => /^[a-z]{2}$/.test(c))
      .join(",");
    if (sanitized) {
      return { countrycodes: sanitized, acceptLanguage: base.acceptLanguage };
    }
  }
  return base;
}

export interface TranslationSchema {
  langSwitcher: {
    ariaLabel: string;
    label: string;
  };
  launch: {
    desktop: string;
    mobile: string;
    cta: string;
  };
  nav: {
    howItWorks: string;
    categories: string;
    companies: string;
    rental: string;
    marketplace: string;
    forCompanies: string;
    free: string;
    contact: string;
    openShop: string;
    manageShop: string;
    more: string;
  };
  auth: {
    login: string;
    register: string;
    logout: string;
    dashboardAdmin: string;
    dashboardCompany: string;
    dashboardPrivate: string;
    openMenu: string;
  };
  hero: {
    eyebrow: string;
    titleLine1: string;
    titleLine2Before: string;
    titleLine2Highlight: string;
    subtitle: string;
    searchTitle: string;
    searchSubtitle: string;
    whatLabel: string;
    whatPlaceholder: string;
    whereLabel: string;
    wherePlaceholder: string;
    descLabel: string;
    descOptional: string;
    descPlaceholder: string;
    photoLabel: string;
    photoHint: string;
    photoUpload: string;
    photoAddMore: string;
    photoWord: string;
    submitSearch: string;
    submitQuote: string;
    submitting: string;
    popularCats: string;
    appStandbyBadge: string;
    appDownloadBadge: string;
    appTitle: string;
    appStandbyNote: string;
    verifiedSingular: string;
    verifiedPlural: string;
    reviewSingular: string;
    reviewPlural: string;
    companySingular: string;
    companyPlural: string;
    controlledProfiles: string;
  };
  cookie: {
    eyebrow: string;
    title: string;
    bodyBefore: string;
    privacyLink: string;
    bodyMiddle: string;
    policyLink: string;
    manage: string;
    reject: string;
    accept: string;
  };
  shopPopup: {
    badge: string;
    title: string;
    body: string;
    cta: string;
    dismiss: string;
    closeAria: string;
  };
  shopManager: {
    myShopTitle: string;
    myShopSubtitle: string;
    uploadLogo: string;
    changeLogo: string;
    removeLogo: string;
    shopNameLabel: string;
    shopNamePlaceholder: string;
    cityLabel: string;
    cityPlaceholder: string;
    provinceLabel: string;
    provincePlaceholder: string;
    vendorTypeLabel: string;
    vendorPrivate: string;
    vendorArtisan: string;
    bioLabel: string;
    bioPlaceholder: string;
    phoneLabel: string;
    emailLabel: string;
    saveShop: string;
    savingShop: string;
    shopSavedToast: string;
    shopNameError: string;
    logoInvalidError: string;
    publicPreview: string;
    previewHint: string;
    productsTitle: string;
    productsSubtitle: string;
    newProduct: string;
    editProduct: string;
    conditionField: string;
    conditionNew: string;
    conditionUsed: string;
    quantityField: string;
    deliveryField: string;
    deliveryPickup: string;
    deliveryShipping: string;
    deliveryBoth: string;
    statusPublished: string;
    statusHidden: string;
    statusSold: string;
    markSold: string;
    relist: string;
    hide: string;
    show: string;
    edit: string;
    delete: string;
    emptyProductsTitle: string;
    emptyProductsSubtitle: string;
    sellerFilterLabel: string;
    sellerAll: string;
    sellerPrivate: string;
    sellerArtisan: string;
    publicNotFoundTitle: string;
    publicNotFoundBody: string;
    backToMarketplace: string;
    publicProductsCountSingular: string;
    publicProductsCountPlural: string;
    publicEmptyProducts: string;
    contactWhatsApp: string;
    contactCall: string;
    contactEmail: string;
    visitShop: string;
    pcsShort: string;
  };
  footer: {
    tagline: string;
    navigation: string;
    contact: string;
    hours: string;
    copyright: string;
    privacy: string;
    terms: string;
    cookie: string;
    gdpr: string;
    blog: string;
  };
  notFound: {
    title: string;
    subtitle: string;
    backHome: string;
  };
  login: {
    title: string;
    subtitle: string;
    subtitleDownload: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    forgotLink: string;
    forgotSent: string;
    forgotPlaceholder: string;
    sendLink: string;
    submit: string;
    submitting: string;
    noAccount: string;
    registerFree: string;
    invalidEmail: string;
    welcomeBack: string;
    firstLoginPassword: string;
    appCompanyOnly: string;
  };
  register: {
    title: string;
    subtitle: string;
    subtitleDownload: string;
    languageLabel: string;
    rolePrivate: string;
    roleCompany: string;
    nameLabel: string;
    nameRefSuffix: string;
    namePlaceholder: string;
    freeBoxText: string;
    companyNameLabel: string;
    companyNamePlaceholder: string;
    categoriesLabel: string;
    subcategoriesLabel: string;
    zonesLabel: string;
    zonesPlaceholder: string;
    vatLabel: string;
    vatPlaceholder: string;
    vatNonBlockingHint: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    phoneHint: string;
    phoneRequiredError: string;
    phoneInvalidError: string;
    passwordLabel: string;
    declarationText: string;
    declarationRequiredError: string;
    submitCompany: string;
    submitPrivate: string;
    submitting: string;
    planNote: string;
    hasAccount: string;
    loginLink: string;
    emailConfirmationSent: string;
    welcomeToast: string;
    appCompanyOnly: string;
  };
  seo: {
    routes: Record<string, { title: string; description: string }>;
  };
  common: {
    verifiedBadge: string;
    verifiedCompanyTitle: string;
    homeServicesFallback: string;
    italyFallback: string;
    loading: string;
    newLabel: string;
  };
  categories: {
    service: Record<string, string>;
    annunci: Record<string, string>;
  };
  locationPicker: {
    searchPlaceholder: string;
    useMyLocation: string;
    myLocationLabel: string;
    removeLocationAria: string;
    geoUnsupportedError: string;
    geoDeniedError: string;
  };
  howItWorks: {
    eyebrow: string;
    title: string;
    steps: Array<{ n: string; title: string; desc: string; badge: string; id: string }>;
  };
  categoryGrid: {
    eyebrow: string;
    title: string;
    requestQuote: string;
    companySingular: string;
    companyPlural: string;
    activeCompanySingular: string;
    activeCompanyPlural: string;
    otherCategoriesPrefix: string;
    otherCategoriesSuffix: string;
    browseAll: string;
  };
  featuredAziende: {
    eyebrow: string;
    title: string;
    subtitle: string;
    viewAll: string;
    empty: string;
    registerCompany: string;
    viewCard: string;
  };
  faq: {
    eyebrow: string;
    title: string;
    items: Array<{ q: string; a: string }>;
  };
  directory: {
    eyebrow: string;
    title: string;
    searchPlaceholder: string;
    zonePlaceholder: string;
    categoryPlaceholder: string;
    allCategories: string;
    subcategoryPlaceholder: string;
    allSubcategories: string;
    filterButton: string;
    verifiedOnly: string;
    emergencies247: string;
    nearbyPlaceholder: string;
    radiusPrefix: string;
    sortedByDistance: string;
    enableLocationHint: string;
    loading: string;
    emptyTitle: string;
    emptyRadiusHint: string;
    emptyDefaultHint: string;
    foundSingular: string;
    foundPlural: string;
    sortedSuffix: string;
    viewGrid: string;
    viewMap: string;
    mapHint: string;
    emergenciesBadge: string;
    viewProfile: string;
  };
  annunciPage: {
    noleggio: {
      eyebrow: string;
      title: string;
      text: string;
      empty: string;
    };
    usato: {
      eyebrow: string;
      title: string;
      text: string;
      empty: string;
    };
    conditionLabel: string;
    conditionAll: string;
    conditionNew: string;
    conditionUsed: string;
    searchPlaceholder: string;
    zonePlaceholder: string;
    allCategories: string;
    priceMin: string;
    priceMax: string;
    subcategoryPlaceholder: string;
    detailPlaceholder: string;
    allSubcategories: string;
    allTypes: string;
    filterButton: string;
    resetFilters: string;
    reloadTooltip: string;
    reloadButton: string;
    switchToMarketplace: string;
    switchToRental: string;
    loadingText: string;
    emptyHint: string;
    showAllAds: string;
    availableSingular: string;
    availablePlural: string;
    forCategoryPrefix: string;
    loadMore: string;
    loadingMore: string;
    savedToast: string;
  };
  ristrutturazioni: {
    breadcrumbCurrent: string;
    badge: string;
    heroTitle: string;
    heroSubtitle: string;
    heroCta: string;
    trustVerified: string;
    trustFree: string;
    trustLocal: string;
    howEyebrow: string;
    howTitle: string;
    howSubtitle: string;
    steps: Array<{ step: string; title: string; desc: string }>;
    typesEyebrow: string;
    typesTitle: string;
    typesSubtitle: string;
    typeCta: string;
    types: Array<{ title: string; desc: string; tag: string; categoria: string }>;
    prepEyebrow: string;
    prepTitle: string;
    prepSubtitle: string;
    prepItems: Array<{ title: string; desc: string }>;
    costEyebrow: string;
    costTitle: string;
    costSubtitle: string;
    costIntro: string;
    costBullets: Array<{ lead: string; text: string }>;
    costFreeTitle: string;
    costFreeBody: string;
    permitsEyebrow: string;
    permitsTitle: string;
    permitsSubtitle: string;
    permitsBoxTitle: string;
    permitsIntro: string;
    permitsItems: Array<{ lead: string; text: string }>;
    deductionsBoxTitle: string;
    deductionsIntro: string;
    deductionsBullets: string[];
    deductionsLink: string;
    permitsDisclaimer: string;
    faqBadge: string;
    faqTitle: string;
    faqs: Array<{ q: string; a: string }>;
    ctaEyebrow: string;
    ctaTitle: string;
    ctaSubtitle: string;
    ctaButton: string;
  };
}

export const TRANSLATIONS: Record<AppLang, TranslationSchema> = {
  it: {
    langSwitcher: {
      ariaLabel: "Seleziona lingua",
      label: "Lingua",
    },
    launch: {
      desktop: "Iscrizione gratis per tutti · Aziende e privati, registratevi senza alcun costo.",
      mobile: "Iscrizione gratis per tutti.",
      cta: "Registrati gratis",
    },
    nav: {
      howItWorks: "Come funziona",
      categories: "Categorie",
      companies: "Aziende",
      rental: "Noleggio Attrezzi",
      marketplace: "Marketplace",
      forCompanies: "Per le aziende",
      free: "100% Gratuito",
      contact: "Contatti",
      openShop: "Apri il tuo negozio",
      manageShop: "Gestisci negozio",
      more: "Altro",
    },
    auth: {
      login: "Accedi",
      register: "Registrati",
      logout: "Esci",
      dashboardAdmin: "Area Admin",
      dashboardCompany: "Area Aziende",
      dashboardPrivate: "Area Privati",
      openMenu: "Apri menu",
    },
    hero: {
      eyebrow: "Il marketplace dei lavori in casa",
      titleLine1: "Trova l'artigiano",
      titleLine2Before: "giusto per ",
      titleLine2Highlight: "casa tua",
      subtitle:
        "Aziende e artigiani verificati per ristrutturazioni, impianti, riparazioni e piccoli lavori di casa in tutta Italia. Cerca nella tua zona e richiedi un preventivo gratuito in pochi minuti.",
      searchTitle: "Trova Professionista",
      searchSubtitle: "Cerca aziende e artigiani verificati nella tua zona e richiedi un preventivo gratuito.",
      whatLabel: "Cosa cerchi",
      whatPlaceholder: "Es. Idraulico, Elettricista",
      whereLabel: "Dove",
      wherePlaceholder: "Vicenza",
      descLabel: "Descrivi il lavoro da fare",
      descOptional: "(facoltativo)",
      descPlaceholder: "Spiega brevemente cosa bisogna sistemare o realizzare",
      photoLabel: "Carica foto del lavoro da fare",
      photoHint: "(max 6 foto, JPG/PNG/WEBP fino a 5 MB)",
      photoUpload: "Carica foto del lavoro da fare (anteprima prima dell'invio)",
      photoAddMore: "Aggiungi altra foto",
      photoWord: "foto",
      submitSearch: "Avvia Ricerca",
      submitQuote: "Invia richiesta preventivo",
      submitting: "Invio richiesta in corso...",
      popularCats: "Categorie più richieste",
      appStandbyBadge: "In standby",
      appDownloadBadge: "Scarica Subito",
      appTitle: "App Gestionale Mobile",
      appStandbyNote: "Gestionale in standby: registrazione nuove aziende non ancora attiva.",
      verifiedSingular: "1 artigiano verificato",
      verifiedPlural: "artigiani verificati",
      reviewSingular: "recensione",
      reviewPlural: "recensioni",
      companySingular: "azienda verificata",
      companyPlural: "aziende verificate",
      controlledProfiles: "Profili controllati",
    },
    cookie: {
      eyebrow: "Informativa cookie",
      title: "Gestione dei cookie",
      bodyBefore:
        "Utilizziamo cookie tecnici necessari al funzionamento della piattaforma e cookie di terze parti per migliorare i servizi offerti. Consulta la ",
      privacyLink: "Privacy Policy",
      bodyMiddle: " e la ",
      policyLink: "Cookie Policy",
      manage: "Gestisci",
      reject: "Rifiuta non necessari",
      accept: "Accetta tutti",
    },
    shopPopup: {
      badge: "Gratis",
      title: "Apri il tuo negozio gratis",
      body: "Privati e artigiani possono creare la propria vetrina su CasaLavoroPRO e vendere prodotti e materiali in pochi clic.",
      cta: "Apri il negozio",
      dismiss: "Non ora",
      closeAria: "Chiudi",
    },
    shopManager: {
      myShopTitle: "Il mio negozio",
      myShopSubtitle: "Personalizza la tua vetrina pubblica per vendere prodotti e materiali su CasaLavoroPRO.",
      uploadLogo: "Carica logo",
      changeLogo: "Cambia logo",
      removeLogo: "Rimuovi",
      shopNameLabel: "Nome negozio",
      shopNamePlaceholder: "Es. Bottega Legno & Ferro",
      cityLabel: "Città",
      cityPlaceholder: "Es. Vicenza",
      provinceLabel: "Provincia",
      provincePlaceholder: "VI",
      vendorTypeLabel: "Tipo venditore",
      vendorPrivate: "Privato",
      vendorArtisan: "Artigiano",
      bioLabel: "Bio / Descrizione vetrina",
      bioPlaceholder: "Racconta cosa vendi, la qualità dei materiali e le condizioni di ritiro o spedizione…",
      phoneLabel: "Telefono / WhatsApp",
      emailLabel: "Email di contatto",
      saveShop: "Salva negozio",
      savingShop: "Salvataggio…",
      shopSavedToast: "Negozio aggiornato.",
      shopNameError: "Inserisci un nome negozio valido (min 2 caratteri).",
      logoInvalidError: "Formato logo non valido (usa JPG, PNG o WebP).",
      publicPreview: "Vedi vetrina pubblica",
      previewHint: "Salva il negozio per attivare il link pubblico.",
      productsTitle: "I tuoi prodotti",
      productsSubtitle: "Gestisci prezzi, disponibilità, quantità e modalità di consegna.",
      newProduct: "Nuovo prodotto",
      editProduct: "Modifica prodotto",
      conditionField: "Condizione",
      conditionNew: "Nuovo",
      conditionUsed: "Usato",
      quantityField: "Quantità",
      deliveryField: "Ritiro / Spedizione",
      deliveryPickup: "Solo ritiro",
      deliveryShipping: "Solo spedizione",
      deliveryBoth: "Ritiro e spedizione",
      statusPublished: "Pubblicato",
      statusHidden: "Nascosto",
      statusSold: "Venduto",
      markSold: "Venduto",
      relist: "Rimetti in vendita",
      hide: "Nascondi",
      show: "Pubblica",
      edit: "Modifica",
      delete: "Elimina",
      emptyProductsTitle: "Nessun prodotto in vendita",
      emptyProductsSubtitle: "Pubblica il tuo primo annuncio: è gratuito e compare subito nella tua vetrina e nel Marketplace.",
      sellerFilterLabel: "Venditore:",
      sellerAll: "Tutti",
      sellerPrivate: "Privati",
      sellerArtisan: "Artigiani",
      publicNotFoundTitle: "Negozio non trovato",
      publicNotFoundBody: "Questa vetrina non esiste oppure non è al momento attiva.",
      backToMarketplace: "Torna al Marketplace",
      publicProductsCountSingular: "prodotto disponibile",
      publicProductsCountPlural: "prodotti disponibili",
      publicEmptyProducts: "Questo negozio non ha ancora prodotti pubblicati.",
      contactWhatsApp: "WhatsApp",
      contactCall: "Chiama",
      contactEmail: "Email",
      visitShop: "Visita negozio",
      pcsShort: "pz",
    },
    footer: {
      tagline:
        "Directory e bacheca che mettono in contatto diretto privati e professionisti del settore casa. Zero commissioni sui lavori o sulle opere.",
      navigation: "Navigazione",
      contact: "Contatti",
      hours: "Lun–Ven 9:00–18:00 · Supporto piattaforma, messaggistica e richieste (non direzione lavori o consulenza legale/tecnica)",
      copyright: "© 2026 CasaLavoroPRO. Tutti i diritti riservati.",
      privacy: "Privacy Policy",
      terms: "Termini di servizio",
      cookie: "Cookie Policy",
      gdpr: "Diritti GDPR",
      blog: "Blog",
    },
    notFound: {
      title: "Pagina non trovata",
      subtitle: "Il link che hai seguito non esiste o è stato spostato.",
      backHome: "Torna alla home",
    },
    login: {
      title: "Accedi",
      subtitle: "Entra nella tua area CasaLavoroPRO",
      subtitleDownload: "Accedi con il tuo account azienda per scaricare e installare l'App Gestionale Mobile.",
      emailLabel: "Email",
      emailPlaceholder: "tu@email.it",
      passwordLabel: "Password",
      forgotLink: "Password dimenticata?",
      forgotSent: "Se l'email esiste, ti abbiamo inviato il link per il reset. Controlla la posta (anche lo spam).",
      forgotPlaceholder: "La tua email",
      sendLink: "Invia link",
      submit: "Accedi",
      submitting: "Accesso…",
      noAccount: "Non hai un account?",
      registerFree: "Registrati gratis",
      invalidEmail: "Inserisci un indirizzo email valido.",
      welcomeBack: "Bentornato",
      firstLoginPassword: "Primo accesso: imposta una nuova password personale per continuare.",
      appCompanyOnly: "L'App Gestionale Mobile è riservata alle aziende. Registrati come azienda per accedervi.",
    },
    register: {
      title: "Crea il tuo account",
      subtitle: "Gratis, senza vincoli. Scegli chi sei.",
      subtitleDownload: "Registrati gratis come azienda per scaricare e installare l'App Gestionale Mobile.",
      languageLabel: "Lingua / Paese",
      rolePrivate: "Sono un Privato",
      roleCompany: "Sono un'Azienda",
      nameLabel: "Il tuo nome",
      nameRefSuffix: "(referente)",
      namePlaceholder: "Mario Rossi",
      freeBoxText: "Iscrizione gratuita: nessun abbonamento, nessun gettone sui lead e nessuna carta richiesta.",
      companyNameLabel: "Nome dell'azienda",
      companyNamePlaceholder: "EdilNuova Srl",
      categoriesLabel: "Categorie di lavoro",
      subcategoriesLabel: "Sottocategorie e specializzazioni (opzionale)",
      zonesLabel: "Zone (separate da virgola)",
      zonesPlaceholder: "Milano, Monza",
      vatLabel: "Partita IVA *",
      vatPlaceholder: "IT01234567890",
      vatNonBlockingHint: "Controllo formale indicativo: non blocca la registrazione.",
      descriptionLabel: "Descrizione azienda",
      descriptionPlaceholder: "Cosa fa la tua azienda, esperienze, servizi offerti…",
      emailLabel: "Email",
      emailPlaceholder: "tu@email.it",
      phoneLabel: "Telefono / WhatsApp *",
      phonePlaceholder: "+39 340 123 4567",
      phoneHint: "Serve esclusivamente per inviare il messaggio di verifica del profilo e le richieste di recensione su WhatsApp. Non viene rivenduto a terzi.",
      phoneRequiredError: "Inserisci il numero di telefono/WhatsApp per continuare.",
      phoneInvalidError: "Inserisci un numero di telefono valido (es. 340 123 4567 oppure +39 340 123 4567).",
      passwordLabel: "Password (min 8 caratteri)",
      declarationText:
        "Dichiaro sotto la mia responsabilità di essere il titolare o il legale rappresentante autorizzato dell’azienda inserita e che i dati forniti sono veritieri.",
      declarationRequiredError:
        "Devi selezionare la dichiarazione di responsabilità prima di completare la registrazione aziendale.",
      submitCompany: "Crea Account Azienda Gratis",
      submitPrivate: "Registrati",
      submitting: "Creazione…",
      planNote:
        "Profilo in directory, richieste della tua zona, cantieri, annunci e offerte di lavoro inclusi senza abbonamenti, crediti a pagamento sui lead né commissioni sulle opere.",
      hasAccount: "Hai già un account?",
      loginLink: "Accedi",
      emailConfirmationSent: "Account creato! Controlla la tua email per confermare la registrazione e poi accedi.",
      welcomeToast: "Benvenuto su CasaLavoroPRO",
      appCompanyOnly: "L'App Gestionale Mobile è riservata esclusivamente alle aziende.",
    },
    seo: {
      routes: {
        "/": {
          title: "CasaLavoroPRO — Trova Artigiani e Professionisti in tutta Italia",
          description:
            "Piattaforma gratuita per trovare artigiani, idraulici, elettricisti, imbianchini e imprese edili in tutta Italia. Nessun costo a preventivo, contatto diretto e annunci locali.",
        },
        "/aziende": {
          title: "Directory Artigiani, Imprese e Professionisti in Italia | CasaLavoroPRO",
          description:
            "Cerca artigiani, idraulici, elettricisti, imbianchini, consulenti energetici e imprese edili nella tua città. Contatto diretto senza commissioni.",
        },
        "/noleggio": {
          title: "Noleggio Attrezzature e Mezzi da Cantiere in Italia | CasaLavoroPRO",
          description:
            "Trova attrezzature edili, piattaforme, ponteggi e mezzi da cantiere a noleggio dalle imprese locali in tutta Italia.",
        },
        "/marketplace": {
          title: "Annunci Attrezzature Usate e Materiali Edili | CasaLavoroPRO",
          description: "Esplora gli annunci locali di attrezzature usate, utensili e macchinari da lavoro su CasaLavoroPRO.",
        },
        "/ristrutturazioni": {
          title: "Ristrutturazioni Casa: Contatto Diretto con Imprese Italiane | CasaLavoroPRO",
          description:
            "Trova imprese per ristrutturare casa, bagno, cucina o impianti in tutta Italia con contatto diretto e zero costi a preventivo.",
        },
        "/prezzi": {
          title: "Piattaforma Gratuita per Artigiani e Privati | CasaLavoroPRO",
          description:
            "CasaLavoroPRO è una bacheca di contatto diretto: nessun abbonamento, nessun gettone sui lead e zero commissioni sui lavori.",
        },
        "/gratuito": {
          title: "Piattaforma 100% Gratuita | CasaLavoroPRO",
          description:
            "Niente abbonamenti, niente crediti sui lead e nessuna carta di credito in registrazione per privati, artigiani e imprese.",
        },
        "/blog": {
          title: "Guide Casa, Impianti, Ristrutturazioni e Lavoro | CasaLavoroPRO",
          description:
            "Approfondimenti pratici su ristrutturazioni, impianti termici, efficienza energetica, attrezzature e normative in Italia.",
        },
        "/registrati": {
          title: "Registrati Gratis — Privati, Artigiani e Aziende | CasaLavoroPRO",
          description:
            "Crea gratuitamente il tuo account privato o aziendale su CasaLavoroPRO e entra in contatto diretto in tutta Italia.",
        },
        "/categorie": {
          title: "Categorie Servizi e Artigiani in Italia | CasaLavoroPRO",
          description: "Esplora tutte le categorie di artigiani, tecnici, imprese edili e servizi per la casa disponibili su CasaLavoroPRO.",
        },
        "/negozio": {
          title: "Negozio e Vetrina Prodotti | CasaLavoroPRO",
          description: "Scopri la vetrina del venditore, gli attrezzi e i materiali disponibili su CasaLavoroPRO.",
        },
        "/login": {
          title: "Accedi al tuo Account | CasaLavoroPRO",
          description: "Accedi alla tua area personale o aziendale su CasaLavoroPRO.",
        },
      },
    },
    common: {
      verifiedBadge: "Verificata",
      verifiedCompanyTitle: "Azienda verificata",
      homeServicesFallback: "Servizi per la casa",
      italyFallback: "Italia",
      loading: "Caricamento…",
      newLabel: "Nuova",
    },
    categories: {
      service: {
        "Edilizia & Muratura": "Edilizia & Muratura",
        "Idraulica & Termoidraulica": "Idraulica & Termoidraulica",
        "Elettricità & Fotovoltaico": "Elettricità & Fotovoltaico",
        "Pittura, Cartongesso & Finiture": "Pittura, Cartongesso & Finiture",
        "Serramenti, Infissi & Fabbro": "Serramenti, Infissi & Fabbro",
        "Pavimenti & Rivestimenti": "Pavimenti & Rivestimenti",
        "Giardinaggio & Esterni": "Giardinaggio & Esterni",
        "Pulizie, Sanificazioni & Sgomberi": "Pulizie, Sanificazioni & Sgomberi",
        "Traslochi & Trasporti": "Traslochi & Trasporti",
        "Tecnici & Pratiche Edilizie": "Tecnici & Pratiche Edilizie",
        "Corsi di formazione": "Corsi di formazione",
      },
      annunci: {
        Edilizia: "Edilizia",
        Movimentazione: "Movimentazione",
        Giardinaggio: "Giardinaggio",
        "Climatizzazione ed eventi": "Climatizzazione ed eventi",
        "Illuminazione e generatori": "Illuminazione e generatori",
        Pulizia: "Pulizia",
        Autonoleggio: "Autonoleggio",
        "Vendita & Usato": "Vendita & Usato",
      },
    },
    locationPicker: {
      searchPlaceholder: "Cerca un indirizzo o una città",
      useMyLocation: "Usa la mia posizione",
      myLocationLabel: "La mia posizione",
      removeLocationAria: "Rimuovi posizione",
      geoUnsupportedError: "Geolocalizzazione non disponibile su questo browser",
      geoDeniedError: "Posizione non disponibile: consenti la geolocalizzazione al browser",
    },
    howItWorks: {
      eyebrow: "Come funziona",
      title: "Dalla richiesta al cantiere, in quattro passi",
      steps: [
        {
          n: "01",
          title: "Per i Privati",
          desc: "Inserisci città e tipo di lavoro: la richiesta raggiunge i professionisti della zona e puoi confrontare le proposte ricevute (di norma fino a 5 per richiesta) senza impegno.",
          badge: "Gratuito",
          id: "come-funziona-step-1",
        },
        {
          n: "02",
          title: "Per le Aziende",
          desc: "Crea il profilo in directory e carica portfolio e specializzazioni. Ricevi le richieste aperte nella tua zona senza tetti mensili né gettoni a pagamento sui lead.",
          badge: "Contatto Diretto",
          id: "come-funziona-step-2",
        },
        {
          n: "03",
          title: "Bacheca e contatto diretto",
          desc: "Directory, bacheca richieste e messaggistica riunite in un unico spazio per mettere in contatto clienti e professionisti. Zero commissioni sui lavori o sulle opere.",
          badge: "Zero Commissioni",
          id: "come-funziona-step-3",
        },
        {
          n: "04",
          title: "Verifica Formale Profilo",
          desc: "Per il badge 'Azienda Verificata' controlliamo dati anagrafici, P.IVA / visura e coerenza del profilo. Non equivale a certificazione tecnica, DURC/SOA, collaudo o garanzia sul cantiere.",
          badge: "Aziende Verificate",
          id: "come-funziona-step-4",
        },
      ],
    },
    categoryGrid: {
      eyebrow: "Categorie",
      title: "Ogni lavoro ha il suo professionista",
      requestQuote: "Richiedi un preventivo",
      companySingular: "azienda",
      companyPlural: "aziende",
      activeCompanySingular: "azienda attiva registrata",
      activeCompanyPlural: "aziende attive registrate",
      otherCategoriesPrefix: "· incluse",
      otherCategoriesSuffix: "con categorie generali o da aggiornare",
      browseAll: "Sfoglia tutte le aziende",
    },
    featuredAziende: {
      eyebrow: "Professionisti",
      title: "Aziende e artigiani attivi",
      subtitle: "Imprese locali disponibili per preventivi e lavori in casa.",
      viewAll: "Vedi tutte le aziende",
      empty: "Nessuna azienda ancora pubblicata al momento.",
      registerCompany: "Registra la tua azienda",
      viewCard: "Scheda",
    },
    faq: {
      eyebrow: "FAQ",
      title: "Domande frequenti",
      items: [
        {
          q: "Quanto costa chiedere preventivi per un privato?",
          a: "Nulla. Pubblicare la richiesta e confrontare le proposte ricevute (di norma fino a 5 per singola richiesta) è gratuito e senza impegno. Zero commissioni sui lavori o sulle opere.",
        },
        {
          q: "Cosa controlla il badge 'Azienda Verificata'?",
          a: "Controlliamo formalmente dati anagrafici, Partita IVA / eventuale visura e coerenza del profilo prima di attivare il badge. Non equivale a certificazione tecnica, collaudo, verifica DURC/SOA né a garanzia sull'esecuzione del cantiere.",
        },
        {
          q: "In quanto tempo ricevo le risposte?",
          a: "Le aziende della tua zona vengono notificate dopo l'invio della richiesta. Nella maggior parte dei casi i primi riscontri arrivano entro 24-48 ore.",
        },
        {
          q: "In quali città è attivo CasaLavoroPRO?",
          a: "Siamo presenti in tutta Italia e nei mercati europei supportati: la ricerca funziona per città e provincia. Se non trovi aziende nella tua zona, scrivici e attiveremo la tua area il prima possibile.",
        },
        {
          q: "L'iscrizione e la ricezione richieste per le aziende sono gratuite?",
          a: "Sì. Niente abbonamenti, niente gettoni o crediti a pagamento sui lead e nessuna carta di credito in registrazione. Le aziende ricevono senza tetti mensili le richieste pubblicate nella propria zona e possono gestire liberamente le offerte; per singola richiesta del cliente raccogliamo di norma fino a 5 proposte per mantenere il confronto ordinato.",
        },
        {
          q: "Cosa copre l'assistenza CasaLavoroPRO?",
          a: "Il supporto riguarda l'uso della piattaforma, la messaggistica interna e la gestione delle richieste o segnalazioni. Non fornisce direzione lavori, consulenza tecnica di cantiere né pareri legali sostitutivi di un professionista abilitato.",
        },
      ],
    },
    directory: {
      eyebrow: "Directory",
      title: "Aziende del settore casa",
      searchPlaceholder: "Cerca per nome o attività",
      zonePlaceholder: "Zona: città o provincia",
      categoryPlaceholder: "Categoria",
      allCategories: "Tutte le categorie",
      subcategoryPlaceholder: "Sottocategoria",
      allSubcategories: "Tutte le sottocategorie",
      filterButton: "Filtra",
      verifiedOnly: "Solo verificate",
      emergencies247: "Emergenze 24/7",
      nearbyPlaceholder: "Cerca un indirizzo per trovare le aziende vicine",
      radiusPrefix: "Raggio",
      sortedByDistance: "Aziende ordinate per distanza",
      enableLocationHint: "Attiva la posizione per vedere la distanza e ordinare per vicinanza",
      loading: "Caricamento aziende…",
      emptyTitle: "Nessuna azienda trovata",
      emptyRadiusHint: "Nessuna azienda entro il raggio scelto: prova ad allargarlo o rimuovi i filtri.",
      emptyDefaultHint: "Prova a rimuovere qualche filtro o amplia la zona di ricerca.",
      foundSingular: "azienda trovata",
      foundPlural: "aziende trovate",
      sortedSuffix: "· ordinate per distanza",
      viewGrid: "Griglia",
      viewMap: "Mappa",
      mapHint: "Clicca su un pin per aprire il profilo azienda. Mostrata con OpenStreetMap.",
      emergenciesBadge: "Emergenze",
      viewProfile: "Vedi profilo",
    },
    annunciPage: {
      noleggio: {
        eyebrow: "Noleggio Attrezzi",
        title: "Macchinari e attrezzature a noleggio",
        text: "Bacheca aggiornata con attrezzature pubblicate da imprese e professionisti locali: contatto diretto e condizioni definite nell'annuncio.",
        empty: "Nessun attrezzo disponibile con i filtri selezionati.",
      },
      usato: {
        eyebrow: "Marketplace",
        title: "Prodotti nuovi e attrezzatura usata",
        text: "Bacheca aggiornata con materiali nuovi, utensili e attrezzature venduti direttamente da aziende e inserzionisti: il controllo riguarda il profilo, non la perizia tecnica del bene.",
        empty: "Nessun articolo del marketplace con questi filtri.",
      },
      conditionLabel: "Condizione:",
      conditionAll: "Tutti (Nuovo e Usato)",
      conditionNew: "Solo Nuovo",
      conditionUsed: "Solo Usato",
      searchPlaceholder: "Cerca prodotto, modello o marca",
      zonePlaceholder: "Comune / zona",
      allCategories: "Tutte le categorie",
      priceMin: "Min",
      priceMax: "Max",
      subcategoryPlaceholder: "Sottocategoria",
      detailPlaceholder: "Dettaglio sottocategoria",
      allSubcategories: "Tutte le sottocategorie",
      allTypes: "Tutte le tipologie",
      filterButton: "Filtra",
      resetFilters: "Azzera filtri",
      reloadTooltip: "Aggiorna catalogo",
      reloadButton: "Ricarica",
      switchToMarketplace: "Vai al Marketplace",
      switchToRental: "Vai al Noleggio Attrezzi",
      loadingText: "Caricamento attrezzi in corso…",
      emptyHint: "Prova a selezionare un'altra categoria o ad azzerare i filtri di ricerca.",
      showAllAds: "Mostra tutti gli annunci",
      availableSingular: "attrezzo disponibile",
      availablePlural: "attrezzi disponibili",
      forCategoryPrefix: "per",
      loadMore: "Carica altri annunci",
      loadingMore: "Caricamento…",
      savedToast: "Salvato nei preferiti.",
    },
    ristrutturazioni: {
      breadcrumbCurrent: "Ristrutturazioni casa",
      badge: "Guida e Servizio Ristrutturazioni",
      heroTitle: "Ristrutturazioni casa: trova professionisti e chiedi un preventivo",
      heroSubtitle:
        "Devi rinnovare il bagno, rifare la cucina o pianificare la ristrutturazione completa del tuo appartamento? Su CasaLavoroPRO descrivi il lavoro da fare, selezioni la tua zona e metti a confronto le proposte tecniche ed economiche di imprese e artigiani qualificati del territorio.",
      heroCta: "Chiedi un preventivo gratuito",
      trustVerified: "Verifica formale profilo (P.IVA / dati)",
      trustFree: "Richiesta gratuita per privati",
      trustLocal: "Professionisti attivi nella tua zona",
      howEyebrow: "Procedura trasparente",
      howTitle: "Come chiedere un preventivo per ristrutturare casa",
      howSubtitle:
        "Quattro passaggi lineari per descrivere l'intervento e mettere a confronto preventivi in contatto diretto con i professionisti.",
      steps: [
        {
          step: "01",
          title: "Scegli l'intervento e indica la zona",
          desc: "Seleziona se hai bisogno di una ristrutturazione globale o di un lavoro specifico (bagno, cucina, pavimenti, impianti) e indica il comune o la provincia in cui si trova l'immobile.",
        },
        {
          step: "02",
          title: "Descrivi il lavoro in parole semplici",
          desc: "Non servono tecnicismi: spiega cosa desideri rinnovare, gli ambienti interessati, i problemi da risolvere (es. perdite, umidità) e le tue tempistiche indicative.",
        },
        {
          step: "03",
          title: "La richiesta raggiunge le imprese locali",
          desc: "La tua richiesta viene notificata alle aziende e agli artigiani iscritti attivi nella tua zona per la categoria prescelta, senza commissioni sui lavori né costi per te.",
        },
        {
          step: "04",
          title: "Valuta le risposte e scegli senza impegno",
          desc: "I professionisti esaminano la richiesta, possono concordare con te un eventuale sopralluogo tecnico e ti formulano un preventivo dettagliato che potrai valutare liberamente.",
        },
      ],
      typesEyebrow: "Categorie coperte",
      typesTitle: "Principali interventi di ristrutturazione supportati",
      typesSubtitle:
        "Le lavorazioni realmente disponibili su CasaLavoroPRO per le quali puoi richiedere preventivi a ditte specializzate.",
      typeCta: "Richiedi per questa categoria",
      types: [
        {
          title: "Ristrutturazione completa casa o appartamento",
          desc: "Interventi coordinati per rinnovare l'intero immobile: redistribuzione degli ambienti, rifacimento di tutti gli impianti (elettrico, idrico, riscaldamento), nuove pavimentazioni, intonaci e serramenti.",
          categoria: "Ristrutturazione Casa",
          tag: "Completa",
        },
        {
          title: "Rifacimento bagno",
          desc: "Demolizione e smaltimento vecchi rivestimenti, rifacimento delle tubazioni sottotraccia di carico e scarico, posa piastrelle, impermeabilizzazione con guaine liquide, installazione sanitari, box doccia o vasca.",
          categoria: "Idraulica",
          tag: "Bagno",
        },
        {
          title: "Ristrutturazione cucina",
          desc: "Riprogettazione dei punti presa elettrici per elettrodomestici, adeguamento allacci gas e scarichi idraulici, posa paraschizzi e rivestimenti, predisposizione cappa aspirante.",
          categoria: "Ristrutturazioni",
          tag: "Cucina",
        },
        {
          title: "Pavimenti e rivestimenti",
          desc: "Posa in opera di gres porcellanato, parquet laminato o prefinito, resine e pietre naturali. Ripristino o rifacimento massetti di sottofondo e posa battiscopa.",
          categoria: "Ristrutturazioni",
          tag: "Pavimenti",
        },
        {
          title: "Tinteggiatura e opere in cartongesso",
          desc: "Riparazione crepe, rasature a gesso, tinteggiature traspiranti o lavabili, trattamenti antimuffa. Creazione di pareti divisorie, contropareti termoisolanti e controsoffitti.",
          categoria: "Imbiancatura",
          tag: "Finiture",
        },
        {
          title: "Impianti termoidraulici e climatizzazione",
          desc: "Installazione o sostituzione pompe di calore, caldaie a condensazione, impianti a pavimento radiante, condizionatori split e rilascio delle dichiarazioni di conformità DM 37/08.",
          categoria: "Termoidraulica",
          tag: "Impianti",
        },
        {
          title: "Impianto elettrico e illuminazione",
          desc: "Rifacimento quadro elettrico salvavita, passaggio nuovi conduttori sottotraccia, aggiunta punti luce e prese, certificazione di rispondenza e conformità normativa.",
          categoria: "Elettricità",
          tag: "Elettricità",
        },
        {
          title: "Infissi, serramenti e zanzariere",
          desc: "Sostituzione finestre in PVC, legno o alluminio a taglio termico per miglioramento dell'isolamento acustico ed energetico, porte blindate e zanzariere su misura.",
          categoria: "Zanzariere",
          tag: "Serramenti",
        },
      ],
      prepEyebrow: "Guida per il privato",
      prepTitle: "Come preparare una descrizione utile del lavoro",
      prepSubtitle:
        "Un artigiano ha bisogno di alcuni elementi chiave per comprendere la fattibilità e formulare una stima accurata. Ecco quali dettagli puoi indicare senza dover conoscere termini tecnici:",
      prepItems: [
        {
          title: "Ambienti e porzione di casa",
          desc: "Specifica quale parte dell'immobile vuoi ristrutturare: bagno principale, cucina abitabile, zona giorno, terrazzo o l'intero alloggio. Se conosci i metri quadri indicativi (anche approssimativi), indicali.",
        },
        {
          title: "Stato attuale e problemi riscontrati",
          desc: "Racconta brevemente lo stato dei luoghi: immobile d'epoca o recente, presenza di tubature vecchie in ferro, infiltrazioni, piastrelle sollevate o umidità su alcune pareti.",
        },
        {
          title: "Opere desiderate ed eventuali forniture",
          desc: "Chiarisci se hai già acquistato o sceglierai in autonomia sanitari, piastrelle o parquet, oppure se preferisci che la fornitura completa dei materiali sia a carico dell'impresa.",
        },
        {
          title: "Accessibilità e tempistiche",
          desc: "Indica il piano dell'immobile, l'eventuale presenza di ascensore (importante per il trasporto materiali) e il periodo in cui vorresti avviare i lavori (es. \"entro due mesi\" o \"data flessibile\").",
        },
      ],
      costEyebrow: "Economia del cantiere",
      costTitle: "Da cosa dipende il costo di una ristrutturazione?",
      costSubtitle:
        "Diffida da tabelle con costi forfettari al metro quadro: ogni casa presenta caratteristiche strutturali e impiantistiche uniche.",
      costIntro: "I preventivi per lavori edili e impiantistici variano sensibilmente in base a fattori oggettivi:",
      costBullets: [
        {
          lead: "Entità delle demolizioni:",
          text: "rimozione di tramezzi, pavimenti esistenti e relativo trasporto a discarica autorizzata.",
        },
        {
          lead: "Stato degli impianti:",
          text: "adeguamento parziale o rifacimento completo sotto traccia con rilascio delle conformità di legge.",
        },
        {
          lead: "Tipologia dei materiali:",
          text: "finiture standard rispetto a gres di grande formato, marmi, resine o parquet pregiati.",
        },
        {
          lead: "Logistica del cantiere:",
          text: "facilità di carico/scarico, presenza di cortili, montacarichi o limitazioni ZTL.",
        },
        {
          lead: "Pratiche autorizzative:",
          text: "necessità di asseverazione tecnica da parte di un geometra o architetto (CILA/SCIA).",
        },
      ],
      costFreeTitle: "La richiesta su CasaLavoroPRO è gratuita:",
      costFreeBody:
        "la piattaforma non impone commissioni sui preventivi ai privati. Il prezzo finale delle opere viene concordato in modo trasparente direttamente con l'artigiano dopo l'esame puntuale dei lavori o l'eventuale sopralluogo conoscitivo.",
      permitsEyebrow: "Quadro normativo sintetico",
      permitsTitle: "Permessi edilizi e detrazioni fiscali",
      permitsSubtitle:
        "Informazioni essenziali verificate per orientarsi tra adempimenti comunali e opportunità di sgravio fiscale.",
      permitsBoxTitle: "Permessi e Titoli Abilitativi",
      permitsIntro: "In base al D.P.R. 380/2001 (Testo Unico Edilizia) e al D.M. 2 marzo 2018 (Glossario Edilizia Libera):",
      permitsItems: [
        {
          lead: "Edilizia libera:",
          text: "manutenzione ordinaria (tinteggiatura, posa piastrelle, sostituzione sanitari con allacci invariati, infissi della medesima misura). Non richiede comunicazioni al Comune.",
        },
        {
          lead: "CILA (Comunicazione Inizio Lavori Asseverata):",
          text: "necessaria per manutenzione straordinaria senza modifiche strutturali (spostamento di tramezzi interni, apertura porte su pareti non portanti, rifacimento impianti con nuove tracce). Richiede la relazione asseverata di un professionista abilitato.",
        },
        {
          lead: "SCIA:",
          text: "necessaria per interventi che toccano elementi portanti o modificano la sagoma dell'edificio.",
        },
      ],
      deductionsBoxTitle: "Detrazioni per Ristrutturazioni",
      deductionsIntro:
        "Il Bonus Casa (art. 16-bis D.P.R. 917/1986) e la normativa sulle detrazioni fiscali consentono di recuperare in dichiarazione dei redditi una percentuale delle spese sostenute per interventi di manutenzione straordinaria e riqualificazione.",
      deductionsBullets: [
        "Obbligo di pagamento con bonifico bancario/postale parlante dedicato.",
        "Comunicazione telematica all'ENEA entro 90 giorni dal collaudo per tutti i lavori che determinano risparmio energetico.",
        "Differenziazione tra abitazione principale e altri immobili.",
      ],
      deductionsLink: "Leggi la nostra guida completa: Bonus edilizi 2027",
      permitsDisclaimer:
        "Nota: le prescrizioni edilizie possono variare a seconda dei regolamenti edilizi locali adottati dal singolo Comune. Questa sezione ha scopo puramente informativo e non sostituisce il parere di un tecnico abilitato.",
      faqBadge: "Risposte rapide",
      faqTitle: "Domande Frequenti sulle Ristrutturazioni Casa",
      faqs: [
        {
          q: "Come posso chiedere un preventivo per una ristrutturazione su CasaLavoroPRO?",
          a: "È sufficiente accedere alla sezione 'Nuova richiesta', selezionare la categoria del lavoro (ad esempio 'Ristrutturazione Casa', 'Edilizia' o 'Idraulica'), inserire la tua città o provincia e descrivere brevemente cosa intendi realizzare. La richiesta verrà inoltrata ai professionisti della tua zona.",
        },
        {
          q: "Quali informazioni è consigliabile inserire nella richiesta?",
          a: "Per ricevere preventivi più accurati, indica quali ambienti desideri ristrutturare, la superficie indicativa (se la conosci), i lavori principali (es. rifacimento massetto, cambio sanitari, tinteggiatura), le condizioni attuali dell'immobile e il periodo ideale in cui vorresti iniziare i lavori.",
        },
        {
          q: "Posso chiedere un preventivo solo per un lavoro parziale, come il bagno o la cucina?",
          a: "Certamente. Puoi richiedere preventivi per singoli interventi parziali come il rifacimento completo del bagno, la posa di nuovi pavimenti, l'adeguamento dell'impianto elettrico o la sola tinteggiatura degli interni.",
        },
        {
          q: "Quanto costa ristrutturare casa e da cosa dipende il prezzo?",
          a: "Il costo effettivo dipende da numerose variabili specifiche del cantiere: superficie dell'immobile, complessità degli impianti, necessità di demolizioni e smaltimento macerie, accessibilità del piano, qualità dei materiali scelti e necessità di pratiche edilizie. Per questo è sempre opportuno richiedere una stima personalizzata dopo aver descritto le proprie esigenze.",
        },
        {
          q: "Servono sempre permessi comunali per ristrutturare?",
          a: "Non per tutti i lavori. Le opere di manutenzione ordinaria (come tinteggiature, sostituzione piastrelle o sanitari senza spostare tubature principali) rientrano nell'edilizia libera. Lavori più rilevanti che modificano la disposizione interna (apertura o rimozione di tramezzi) o rinnovano gli impianti richiedono invece pratiche asseverate da un tecnico abilitato (CILA o SCIA).",
        },
        {
          q: "La richiesta tramite CasaLavoroPRO è gratuita?",
          a: "Sì. Per gli utenti privati, la registrazione al portale e l'invio delle richieste di preventivo sono completamente gratuiti e privi di vincoli contrattuali. Gli accordi economici e il contratto d'opera vengono concordati direttamente tra il committente e l'impresa selezionata.",
        },
        {
          q: "Cosa succede dopo aver inviato la richiesta?",
          a: "Le imprese della tua zona abilitate per la categoria ricevono la notifica della tua richiesta. Gli artigiani interessati possono risponderti con una proposta preliminare o contattarti per concordare un sopralluogo tecnico per verificare lo stato dei luoghi prima di formulare il preventivo finale.",
        },
      ],
      ctaEyebrow: "Pronto a iniziare?",
      ctaTitle: "Descrivi il tuo progetto e ricevi preventivi",
      ctaSubtitle:
        "Bastano due minuti per inserire i dettagli del lavoro. Le aziende verificate della tua provincia riceveranno la richiesta e formuleranno la loro proposta senza alcun impegno da parte tua.",
      ctaButton: "Invia richiesta di preventivo",
    },
  },
  es: {
    langSwitcher: {
      ariaLabel: "Seleccionar idioma",
      label: "Idioma",
    },
    launch: {
      desktop: "Registro gratuito para todos · Empresas y particulares, regístrense sin coste.",
      mobile: "Registro gratis para todos.",
      cta: "Regístrate gratis",
    },
    nav: {
      howItWorks: "Cómo funciona",
      categories: "Categorías",
      companies: "Empresas",
      rental: "Alquiler de Equipos",
      marketplace: "Marketplace",
      forCompanies: "Para empresas",
      free: "100% Gratis",
      contact: "Contacto",
      openShop: "Abre tu tienda",
      manageShop: "Gestionar tienda",
      more: "Más",
    },
    auth: {
      login: "Iniciar sesión",
      register: "Registrarse",
      logout: "Salir",
      dashboardAdmin: "Área Admin",
      dashboardCompany: "Área Empresas",
      dashboardPrivate: "Área Privada",
      openMenu: "Abrir menú",
    },
    hero: {
      eyebrow: "El marketplace para reformas y hogar",
      titleLine1: "Encuentra al profesional",
      titleLine2Before: "ideal para ",
      titleLine2Highlight: "tu hogar",
      subtitle:
        "Empresas y profesionales verificados para reformas, instalaciones, reparaciones y trabajos del hogar. Busca en tu zona y solicita presupuesto gratuito en pocos minutos.",
      searchTitle: "Buscar Profesional",
      searchSubtitle: "Encuentra empresas y profesionales verificados cerca de ti y pide presupuesto gratis.",
      whatLabel: "Qué buscas",
      whatPlaceholder: "Ej. Fontanero, Electricista",
      whereLabel: "Dónde",
      wherePlaceholder: "Madrid, Barcelona",
      descLabel: "Describe el trabajo",
      descOptional: "(opcional)",
      descPlaceholder: "Explica brevemente qué necesitas reparar o realizar",
      photoLabel: "Sube fotos del trabajo",
      photoHint: "(máx. 6 fotos, JPG/PNG/WEBP hasta 5 MB)",
      photoUpload: "Subir fotos del trabajo (vista previa antes de enviar)",
      photoAddMore: "Añadir otra foto",
      photoWord: "fotos",
      submitSearch: "Buscar",
      submitQuote: "Enviar solicitud de presupuesto",
      submitting: "Enviando solicitud...",
      popularCats: "Categorías más solicitadas",
      appStandbyBadge: "En espera",
      appDownloadBadge: "Descarga Ahora",
      appTitle: "App de Gestión Móvil",
      appStandbyNote: "App en espera: el registro de nuevas empresas aún no está activo.",
      verifiedSingular: "1 profesional verificado",
      verifiedPlural: "profesionales verificados",
      reviewSingular: "reseña",
      reviewPlural: "reseñas",
      companySingular: "empresa verificada",
      companyPlural: "empresas verificadas",
      controlledProfiles: "Perfiles verificados",
    },
    cookie: {
      eyebrow: "Aviso de cookies",
      title: "Gestión de cookies",
      bodyBefore:
        "Utilizamos cookies técnicas necesarias para el funcionamiento de la plataforma y cookies de terceros para mejorar nuestros servicios. Consulta la ",
      privacyLink: "Política de Privacidad",
      bodyMiddle: " y la ",
      policyLink: "Política de Cookies",
      manage: "Gestionar",
      reject: "Rechazar no necesarias",
      accept: "Aceptar todas",
    },
    shopPopup: {
      badge: "Gratis",
      title: "Abre tu tienda gratis",
      body: "Particulares y profesionales pueden crear su propio escaparate en CasaLavoroPRO y vender productos y materiales en pocos clics.",
      cta: "Abrir la tienda",
      dismiss: "Ahora no",
      closeAria: "Cerrar",
    },
    shopManager: {
      myShopTitle: "Mi tienda",
      myShopSubtitle: "Personaliza tu escaparate público para vender productos y materiales en CasaLavoroPRO.",
      uploadLogo: "Subir logo",
      changeLogo: "Cambiar logo",
      removeLogo: "Quitar",
      shopNameLabel: "Nombre de la tienda",
      shopNamePlaceholder: "Ej. Taller Madera y Hierro",
      cityLabel: "Ciudad",
      cityPlaceholder: "Ej. Madrid",
      provinceLabel: "Provincia",
      provincePlaceholder: "MD",
      vendorTypeLabel: "Tipo de vendedor",
      vendorPrivate: "Particular",
      vendorArtisan: "Artesano",
      bioLabel: "Bio / Descripción",
      bioPlaceholder: "Cuenta qué vendes, la calidad de tus productos y condiciones de entrega…",
      phoneLabel: "Teléfono / WhatsApp",
      emailLabel: "Correo de contacto",
      saveShop: "Guardar tienda",
      savingShop: "Guardando…",
      shopSavedToast: "Tienda actualizada.",
      shopNameError: "Introduce un nombre válido (mín. 2 caracteres).",
      logoInvalidError: "Formato de logo no válido (usa JPG, PNG o WebP).",
      publicPreview: "Ver escaparate público",
      previewHint: "Guarda la tienda para activar el enlace público.",
      productsTitle: "Tus productos",
      productsSubtitle: "Gestiona precios, disponibilidad, cantidad y entrega.",
      newProduct: "Nuevo producto",
      editProduct: "Editar producto",
      conditionField: "Condición",
      conditionNew: "Nuevo",
      conditionUsed: "Usado",
      quantityField: "Cantidad",
      deliveryField: "Recogida / Envío",
      deliveryPickup: "Solo recogida",
      deliveryShipping: "Solo envío",
      deliveryBoth: "Recogida y envío",
      statusPublished: "Publicado",
      statusHidden: "Oculto",
      statusSold: "Vendido",
      markSold: "Vendido",
      relist: "Volver a publicar",
      hide: "Ocultar",
      show: "Publicar",
      edit: "Editar",
      delete: "Eliminar",
      emptyProductsTitle: "Sin productos en venta",
      emptyProductsSubtitle: "Publica tu primer artículo: es gratis y aparece en tu tienda y en el Marketplace.",
      sellerFilterLabel: "Vendedor:",
      sellerAll: "Todos",
      sellerPrivate: "Particulares",
      sellerArtisan: "Artesanos",
      publicNotFoundTitle: "Tienda no encontrada",
      publicNotFoundBody: "Este escaparate no existe o no está activo en este momento.",
      backToMarketplace: "Volver al Marketplace",
      publicProductsCountSingular: "producto disponible",
      publicProductsCountPlural: "productos disponibles",
      publicEmptyProducts: "Esta tienda aún no tiene productos publicados.",
      contactWhatsApp: "WhatsApp",
      contactCall: "Llamar",
      contactEmail: "Correo",
      visitShop: "Visitar tienda",
      pcsShort: "uds",
    },
    footer: {
      tagline:
        "La plataforma que conecta a particulares con empresas cualificadas del sector hogar. Presupuestos gratuitos, contacto directo sin comisiones.",
      navigation: "Navegación",
      contact: "Contacto",
      hours: "Lun–Vie 9:00–18:00 · Atención dedicada para particulares y empresas",
      copyright: "© 2026 CasaLavoroPRO. Todos los derechos reservados.",
      privacy: "Privacidad",
      terms: "Términos de servicio",
      cookie: "Cookies",
      gdpr: "Derechos RGPD",
      blog: "Blog",
    },
    notFound: {
      title: "Página no encontrada",
      subtitle: "El enlace que has seguido no existe o se ha movido.",
      backHome: "Volver al inicio",
    },
    login: {
      title: "Iniciar sesión",
      subtitle: "Accede a tu área de CasaLavoroPRO",
      subtitleDownload: "Inicia sesión con tu cuenta de empresa para descargar la App de Gestión Móvil.",
      emailLabel: "Correo electrónico",
      emailPlaceholder: "tu@email.es",
      passwordLabel: "Contraseña",
      forgotLink: "¿Olvidaste tu contraseña?",
      forgotSent: "Si el correo existe, te enviamos un enlace para restablecerla. Revisa tu bandeja o spam.",
      forgotPlaceholder: "Tu correo electrónico",
      sendLink: "Enviar enlace",
      submit: "Entrar",
      submitting: "Accediendo…",
      noAccount: "¿No tienes cuenta?",
      registerFree: "Regístrate gratis",
      invalidEmail: "Introduce un correo electrónico válido.",
      welcomeBack: "Bienvenido de nuevo",
      firstLoginPassword: "Primer acceso: establece una nueva contraseña personal para continuar.",
      appCompanyOnly: "La App de Gestión Móvil está reservada a empresas.",
    },
    register: {
      title: "Crea tu cuenta",
      subtitle: "Gratis y sin compromiso. Elige tu perfil.",
      subtitleDownload: "Regístrate gratis como empresa para descargar la App de Gestión Móvil.",
      languageLabel: "Idioma / País",
      rolePrivate: "Soy Particular",
      roleCompany: "Soy Empresa",
      nameLabel: "Tu nombre",
      nameRefSuffix: "(contacto)",
      namePlaceholder: "Carlos García",
      freeBoxText: "Registro gratuito, sin costes ni tarjeta de crédito.",
      companyNameLabel: "Nombre de la empresa",
      companyNamePlaceholder: "Reformas García SL",
      categoriesLabel: "Categorías de trabajo",
      subcategoriesLabel: "Subcategorías y especialidades (opcional)",
      zonesLabel: "Zonas (separadas por coma)",
      zonesPlaceholder: "Madrid, Valencia",
      vatLabel: "NIF / CIF / IVA (opcional)",
      vatPlaceholder: "ESB12345678",
      vatNonBlockingHint: "Validación formal no bloqueante para el registro inicial.",
      descriptionLabel: "Descripción de la empresa",
      descriptionPlaceholder: "Qué hace tu empresa, experiencia, servicios ofrecidos…",
      emailLabel: "Correo electrónico",
      emailPlaceholder: "tu@email.es",
      phoneLabel: "Teléfono / WhatsApp *",
      phonePlaceholder: "+34 600 123 456",
      phoneHint: "Se usa exclusivamente para enviar el mensaje de verificación del perfil y las solicitudes de reseña por WhatsApp. No se vende a terceros.",
      phoneRequiredError: "Introduce tu número de teléfono/WhatsApp para continuar.",
      phoneInvalidError: "Introduce un número de teléfono válido (ej. +34 600 123 456 o +39 340 123 4567).",
      passwordLabel: "Contraseña (mín. 8 caracteres)",
      declarationText:
        "Declaro bajo mi responsabilidad que soy el titular o el representante legal autorizado de la empresa registrada y que los datos proporcionados son veraces.",
      declarationRequiredError:
        "Debes marcar la declaración de responsabilidad antes de completar el registro de empresa.",
      submitCompany: "Crear Cuenta de Empresa Gratis",
      submitPrivate: "Registrarse",
      submitting: "Creando…",
      planNote:
        "El registro es totalmente gratuito: perfil en el directorio, presupuestos, obras, anuncios y ofertas de empleo incluidos. Sin suscripciones ni tarjeta de crédito.",
      hasAccount: "¿Ya tienes una cuenta?",
      loginLink: "Iniciar sesión",
      emailConfirmationSent: "¡Cuenta creada! Revisa tu correo para confirmar el registro y luego inicia sesión.",
      welcomeToast: "Bienvenido a CasaLavoroPRO",
      appCompanyOnly: "La App de Gestión Móvil está reservada exclusivamente a empresas.",
    },
    seo: {
      routes: {
        "/": {
          title: "CasaLavoroPRO — Encuentra Profesionales y Empresas del Hogar",
          description:
            "Plataforma gratuita para contactar directamente con fontaneros, electricistas, pintores y empresas de reformas sin costes por presupuesto.",
        },
        "/aziende": {
          title: "Directorio de Profesionales y Empresas | CasaLavoroPRO",
          description:
            "Busca fontaneros, electricistas, pintores y empresas de reformas en tu ciudad con contacto directo gratuito.",
        },
        "/noleggio": {
          title: "Alquiler de Equipos y Maquinaria de Obra | CasaLavoroPRO",
          description: "Encuentra maquinaria, plataformas y equipos de construcción en alquiler cerca de ti.",
        },
        "/marketplace": {
          title: "Anuncios de Equipos Usados y Materiales | CasaLavoroPRO",
          description: "Explora anuncios locales de herramientas y maquinaria usada en CasaLavoroPRO.",
        },
        "/ristrutturazioni": {
          title: "Reformas del Hogar: Contacto Directo | CasaLavoroPRO",
          description: "Encuentra empresas para reformas integrales, baño, cocina o instalaciones sin intermediarios.",
        },
        "/prezzi": {
          title: "Plataforma 100% Gratuita | CasaLavoroPRO",
          description: "CasaLavoroPRO es gratuita: sin costes por presupuesto ni créditos.",
        },
        "/gratuito": {
          title: "Plataforma 100% Gratuita | CasaLavoroPRO",
          description: "Registro gratuito sin costes ni tarjeta de crédito para particulares y empresas.",
        },
        "/blog": {
          title: "Guías del Hogar, Reformas e Instalaciones | CasaLavoroPRO",
          description: "Consejos prácticos sobre reformas, eficiencia energética, instalaciones y herramientas.",
        },
        "/registrati": {
          title: "Regístrate Gratis — Particulares y Empresas | CasaLavoroPRO",
          description: "Crea gratis tu cuenta de particular o empresa en CasaLavoroPRO.",
        },
        "/categorie": {
          title: "Categorías de Servicios y Profesionales | CasaLavoroPRO",
          description: "Explora todas las categorías de profesionales, técnicos y empresas de reformas disponibles en CasaLavoroPRO.",
        },
        "/negozio": {
          title: "Tienda y Escaparate de Productos | CasaLavoroPRO",
          description: "Descubre la tienda del vendedor, sus herramientas y materiales disponibles en CasaLavoroPRO.",
        },
        "/login": {
          title: "Iniciar sesión | CasaLavoroPRO",
          description: "Accede a tu área privada o de empresa en CasaLavoroPRO.",
        },
      },
    },
    common: {
      verifiedBadge: "Verificada",
      verifiedCompanyTitle: "Empresa verificada",
      homeServicesFallback: "Servicios para el hogar",
      italyFallback: "España",
      loading: "Cargando…",
      newLabel: "Nueva",
    },
    categories: {
      service: {
        "Edilizia & Muratura": "Construcción y Albañilería",
        "Idraulica & Termoidraulica": "Fontanería y Climatización",
        "Elettricità & Fotovoltaico": "Electricidad y Fotovoltaica",
        "Pittura, Cartongesso & Finiture": "Pintura, Pladur y Acabados",
        "Serramenti, Infissi & Fabbro": "Carpintería, Ventanas y Cerrajería",
        "Pavimenti & Rivestimenti": "Suelos y Revestimientos",
        "Giardinaggio & Esterni": "Jardinería y Exteriores",
        "Pulizie, Sanificazioni & Sgomberi": "Limpieza y Desescombros",
        "Traslochi & Trasporti": "Mudanzas y Transportes",
        "Tecnici & Pratiche Edilizie": "Técnicos y Trámites de Obra",
        "Corsi di formazione": "Cursos de formación",
      },
      annunci: {
        Edilizia: "Construcción",
        Movimentazione: "Maquinaria de elevación",
        Giardinaggio: "Jardinería",
        "Climatizzazione ed eventi": "Climatización y eventos",
        "Illuminazione e generatori": "Iluminación y generadores",
        Pulizia: "Limpieza",
        Autonoleggio: "Alquiler de vehículos",
        "Vendita & Usato": "Venta y Segunda mano",
      },
    },
    locationPicker: {
      searchPlaceholder: "Busca una dirección o una ciudad",
      useMyLocation: "Usar mi ubicación",
      myLocationLabel: "Mi ubicación",
      removeLocationAria: "Eliminar ubicación",
      geoUnsupportedError: "La geolocalización no está disponible en este navegador",
      geoDeniedError: "Ubicación no disponible: permite la geolocalización en tu navegador",
    },
    howItWorks: {
      eyebrow: "Cómo funciona",
      title: "De la solicitud a la obra, en cuatro pasos",
      steps: [
        {
          n: "01",
          title: "Para Particulares",
          desc: "Publica tu solicitud indicando la ciudad y el tipo de trabajo. Recibe hasta 5 presupuestos transparentes de las mejores empresas cercanas.",
          badge: "100% Gratuito",
          id: "come-funziona-step-1",
        },
        {
          n: "02",
          title: "Para Empresas",
          desc: "Crea el perfil profesional de tu empresa, añade certificaciones y trabajos realizados. Recibe solicitudes cualificadas de clientes de tu zona.",
          badge: "Nuevos Clientes",
          id: "come-funziona-step-2",
        },
        {
          n: "03",
          title: "Un único punto de contacto",
          desc: "CasaLavoroPRO reúne mensajería, verificaciones y presupuestos en una plataforma intuitiva, sin costes ocultos ni comisiones sobre las obras.",
          badge: "Simple y Directo",
          id: "come-funziona-step-3",
        },
        {
          n: "04",
          title: "Seguridad y Garantía",
          desc: "Todas las empresas verificadas pasan una comprobación de identificación fiscal y cuentan con reseñas reales de clientes con obras completadas.",
          badge: "Empresas Verificadas",
          id: "come-funziona-step-4",
        },
      ],
    },
    categoryGrid: {
      eyebrow: "Categorías",
      title: "Cada trabajo tiene su profesional",
      requestQuote: "Solicitar presupuesto",
      companySingular: "empresa",
      companyPlural: "empresas",
      activeCompanySingular: "empresa activa registrada",
      activeCompanyPlural: "empresas activas registradas",
      otherCategoriesPrefix: "· incluidas",
      otherCategoriesSuffix: "con categorías generales o por actualizar",
      browseAll: "Explorar todas las empresas",
    },
    featuredAziende: {
      eyebrow: "Profesionales",
      title: "Empresas y profesionales activos",
      subtitle: "Empresas locales disponibles para presupuestos y trabajos del hogar.",
      viewAll: "Ver todas las empresas",
      empty: "Aún no hay empresas publicadas en este momento.",
      registerCompany: "Registra tu empresa",
      viewCard: "Ficha",
    },
    faq: {
      eyebrow: "FAQ",
      title: "Preguntas frecuentes",
      items: [
        {
          q: "¿Cuánto cuesta pedir presupuestos para un particular?",
          a: "Nada. Explicar el trabajo que necesitas, recibir hasta 5 presupuestos y comparar empresas es totalmente gratuito y sin compromiso. No aplicamos comisiones sobre las obras.",
        },
        {
          q: "¿Cómo se verifican las empresas?",
          a: "Cada empresa aporta sus datos fiscales y documentación: nuestro equipo revisa el perfil y aprueba manualmente la insignia de empresa verificada.",
        },
        {
          q: "¿En cuánto tiempo recibo respuestas?",
          a: "Las empresas de tu zona reciben el aviso en cuanto envías la solicitud. En la mayoría de los casos los primeros presupuestos llegan en 24-48 horas.",
        },
        {
          q: "¿Dónde está disponible CasaLavoroPRO?",
          a: "La plataforma funciona por ciudad y provincia en España, Italia, Portugal, Francia, Alemania y mercados internacionales.",
        },
        {
          q: "¿El registro y uso para empresas son gratuitos?",
          a: "Sí. CasaLavoroPRO es 100% gratuito tanto para particulares como para empresas: perfil en el directorio, solicitudes ilimitadas, gestión de obras, alquiler/segunda mano y ofertas de empleo incluidos sin suscripción.",
        },
      ],
    },
    directory: {
      eyebrow: "Directorio",
      title: "Empresas del sector hogar",
      searchPlaceholder: "Buscar por nombre o actividad",
      zonePlaceholder: "Zona: ciudad o provincia",
      categoryPlaceholder: "Categoría",
      allCategories: "Todas las categorías",
      subcategoryPlaceholder: "Subcategoría",
      allSubcategories: "Todas las subcategorías",
      filterButton: "Filtrar",
      verifiedOnly: "Solo verificadas",
      emergencies247: "Urgencias 24/7",
      nearbyPlaceholder: "Busca una dirección para ver empresas cercanas",
      radiusPrefix: "Radio",
      sortedByDistance: "Empresas ordenadas por distancia",
      enableLocationHint: "Activa la ubicación para ver la distancia y ordenar por cercanía",
      loading: "Cargando empresas…",
      emptyTitle: "No se encontraron empresas",
      emptyRadiusHint: "No hay empresas en el radio seleccionado: prueba a ampliarlo o quita los filtros.",
      emptyDefaultHint: "Prueba a quitar algún filtro o amplía la zona de búsqueda.",
      foundSingular: "empresa encontrada",
      foundPlural: "empresas encontradas",
      sortedSuffix: "· ordenadas por distancia",
      viewGrid: "Cuadrícula",
      viewMap: "Mapa",
      mapHint: "Haz clic en un marcador para abrir el perfil de la empresa. Mapa con OpenStreetMap.",
      emergenciesBadge: "Urgencias",
      viewProfile: "Ver perfil",
    },
    annunciPage: {
      noleggio: {
        eyebrow: "Alquiler de Equipos",
        title: "Maquinaria y herramientas en alquiler",
        text: "Catálogo actualizado: equipos profesionales verificados, alquiler por días o por horas y tarifas transparentes.",
        empty: "No hay equipos disponibles con los filtros seleccionados.",
      },
      usato: {
        eyebrow: "Marketplace",
        title: "Productos nuevos y equipos de segunda mano",
        text: "Catálogo actualizado: materiales nuevos, herramientas y maquinaria profesional vendida por empresas y profesionales verificados.",
        empty: "No hay artículos en el marketplace con estos filtros.",
      },
      conditionLabel: "Estado:",
      conditionAll: "Todos (Nuevo y Usado)",
      conditionNew: "Solo Nuevo",
      conditionUsed: "Solo Segunda Mano",
      searchPlaceholder: "Buscar producto, modelo o marca",
      zonePlaceholder: "Ciudad / zona",
      allCategories: "Todas las categorías",
      priceMin: "Mín",
      priceMax: "Máx",
      subcategoryPlaceholder: "Subcategoría",
      detailPlaceholder: "Detalle de subcategoría",
      allSubcategories: "Todas las subcategorías",
      allTypes: "Todos los tipos",
      filterButton: "Filtrar",
      resetFilters: "Restablecer filtros",
      reloadTooltip: "Actualizar catálogo",
      reloadButton: "Recargar",
      switchToMarketplace: "Ir al Marketplace",
      switchToRental: "Ir al Alquiler de Equipos",
      loadingText: "Cargando equipos…",
      emptyHint: "Prueba a seleccionar otra categoría o restablece los filtros de búsqueda.",
      showAllAds: "Mostrar todos los anuncios",
      availableSingular: "equipo disponible",
      availablePlural: "equipos disponibles",
      forCategoryPrefix: "en",
      loadMore: "Cargar más anuncios",
      loadingMore: "Cargando…",
      savedToast: "Guardado en favoritos.",
    },
    ristrutturazioni: {
      breadcrumbCurrent: "Reformas del hogar",
      badge: "Guía y Servicio de Reformas",
      heroTitle: "Reformas del hogar: encuentra profesionales y pide presupuesto",
      heroSubtitle:
        "¿Quieres renovar el baño, cambiar la cocina o planificar la reforma integral de tu vivienda? En CasaLavoroPRO describes el trabajo, eliges tu zona y comparas propuestas directas de empresas y profesionales cualificados.",
      heroCta: "Solicitar presupuesto gratuito",
      trustVerified: "Empresas comprobadas",
      trustFree: "Solicitud 100% gratuita para particulares",
      trustLocal: "Profesionales activos en tu zona",
      howEyebrow: "Proceso transparente",
      howTitle: "Cómo pedir presupuesto para reformar tu casa",
      howSubtitle:
        "Cuatro pasos sencillos para explicar lo que necesitas y recibir presupuestos comparables sin intermediarios obligatorios.",
      steps: [
        {
          step: "01",
          title: "Elige la reforma e indica la zona",
          desc: "Indica si necesitas una reforma integral o un trabajo concreto (baño, cocina, suelos, instalaciones) y señala la ciudad o provincia del inmueble.",
        },
        {
          step: "02",
          title: "Describe el trabajo con palabras sencillas",
          desc: "No hace falta lenguaje técnico: explica qué quieres renovar, las estancias, los problemas actuales (humedades, fugas) y tus plazos aproximados.",
        },
        {
          step: "03",
          title: "Tu solicitud llega a empresas locales",
          desc: "Se notifica a las empresas y autónomos activos en tu zona para la categoría elegida, sin costes de intermediación para ti.",
        },
        {
          step: "04",
          title: "Compara respuestas y elige sin compromiso",
          desc: "Los profesionales revisan tu solicitud, pueden acordar una visita técnica si es necesario y envían un presupuesto detallado.",
        },
      ],
      typesEyebrow: "Categorías cubiertas",
      typesTitle: "Principales trabajos de reforma disponibles",
      typesSubtitle:
        "Especialidades reales disponibles en CasaLavoroPRO para solicitar presupuestos directos a empresas locales.",
      typeCta: "Solicitar para esta categoría",
      types: [
        {
          title: "Reforma integral de vivienda o piso",
          desc: "Trabajos coordinados para renovar toda la vivienda: nueva distribución, renovación eléctrica y fontanería, suelos, revestimientos y carpintería.",
          categoria: "Ristrutturazione Casa",
          tag: "Integral",
        },
        {
          title: "Reforma de baño",
          desc: "Demolición de alicatados antiguos, renovación de tuberías, impermeabilización, colocación de cerámica, plato de ducha o bañera y sanitarios.",
          categoria: "Idraulica",
          tag: "Baño",
        },
        {
          title: "Reforma de cocina",
          desc: "Adecuación de puntos eléctricos para electrodomésticos, tomas de agua y desagües, alicatado y preinstalación de campana extractora.",
          categoria: "Ristrutturazioni",
          tag: "Cocina",
        },
        {
          title: "Suelos y revestimientos",
          desc: "Instalación de gres porcelánico, tarima flotante o parquet, microcemento y piedra natural, nivelación de soleras y rodapiés.",
          categoria: "Ristrutturazioni",
          tag: "Suelos",
        },
        {
          title: "Pintura y trabajos de pladur",
          desc: "Reparación de grietas, alisado de paredes, pintura interior y tratamientos antihumedad. Tabiques de cartón yeso, trasdosados aislantes y falsos techos.",
          categoria: "Imbiancatura",
          tag: "Acabados",
        },
        {
          title: "Fontanería, calefacción y aire acondicionado",
          desc: "Instalación o sustitución de aerotermia, calderas de condensación, suelo radiante, aire acondicionado split y certificados reglamentarios.",
          categoria: "Termoidraulica",
          tag: "Instalaciones",
        },
        {
          title: "Instalación eléctrica e iluminación",
          desc: "Renovación de cuadro eléctrico, cableado completo, nuevos puntos de luz y enchufes y boletín eléctrico certificado.",
          categoria: "Elettricità",
          tag: "Electricidad",
        },
        {
          title: "Ventanas, cerramientos y mosquiteras",
          desc: "Sustitución de ventanas de PVC, aluminio con rotura de puente térmico o madera para mejorar el aislamiento térmico y acústico.",
          categoria: "Zanzariere",
          tag: "Ventanas",
        },
      ],
      prepEyebrow: "Guía para particulares",
      prepTitle: "Cómo redactar una buena descripción del proyecto",
      prepSubtitle:
        "Un profesional necesita unos datos clave para valorar la viabilidad y preparar una estimación realista:",
      prepItems: [
        {
          title: "Estancias y superficie",
          desc: "Indica qué parte de la vivienda quieres reformar (baño, cocina, salón o piso completo) y los metros cuadrados aproximados.",
        },
        {
          title: "Estado actual y averías",
          desc: "Explica brevemente el estado del inmueble: antigüedad, tuberías antiguas, humedades o piezas sueltas.",
        },
        {
          title: "Trabajos deseados y materiales",
          desc: "Aclara si ya has comprado sanitarios o revestimientos o si prefieres que la empresa suministre todo el material.",
        },
        {
          title: "Acceso y fechas",
          desc: "Indica la planta, si hay ascensor para subir materiales y cuándo te gustaría empezar la obra.",
        },
      ],
      costEyebrow: "Presupuesto de obra",
      costTitle: "¿De qué depende el precio de una reforma?",
      costSubtitle:
        "Desconfía de tarifas cerradas por metro cuadrado: cada vivienda tiene condiciones técnicas distintas.",
      costIntro: "Los presupuestos de reforma dependen principalmente de factores objetivos:",
      costBullets: [
        {
          lead: "Demoliciones y escombros:",
          text: "retirada de tabiques, suelos antiguos y gestión en punto limpio o vertedero autorizado.",
        },
        {
          lead: "Estado de las instalaciones:",
          text: "actualización parcial o renovación completa de electricidad, fontanería y climatización.",
        },
        {
          lead: "Calidad de materiales:",
          text: "acabados estándar frente a porcelánicos de gran formato, piedra natural o tarimas especiales.",
        },
        {
          lead: "Logística de acceso:",
          text: "facilidad de carga/descarga, zonas peatonales, altura y uso de montacargas.",
        },
        {
          lead: "Licencias y trámites:",
          text: "necesidad de licencia municipal de obra menor o proyecto técnico firmado.",
        },
      ],
      costFreeTitle: "Solicitar en CasaLavoroPRO es gratuito:",
      costFreeBody:
        "la plataforma no cobra comisiones sobre presupuestos. El precio final se acuerda directamente con el profesional tras revisar la obra o realizar una visita.",
      permitsEyebrow: "Normativa y licencias",
      permitsTitle: "Permisos municipales y ayudas disponibles",
      permitsSubtitle:
        "Puntos clave para organizar los permisos municipales y posibles deducciones o subvenciones locales.",
      permitsBoxTitle: "Licencias de obra",
      permitsIntro: "Según la normativa municipal aplicable en cada localidad:",
      permitsItems: [
        {
          lead: "Obras sin licencia o comunicación previa:",
          text: "pequeños trabajos de mantenimiento como pintura o sustitución de acabados sin modificar tabiques ni estructura.",
        },
        {
          lead: "Declaración responsable / obra menor:",
          text: "necesaria habitualmente para reformas interiores de baños, cocinas, tabiques no portantes o renovación de instalaciones.",
        },
        {
          lead: "Licencia de obra mayor:",
          text: "obligatoria cuando la reforma afecta a elementos estructurales, fachada o distribución general con proyecto técnico.",
        },
      ],
      deductionsBoxTitle: "Subvenciones y eficiencia energética",
      deductionsIntro:
        "Consulta las deducciones fiscales o programas locales vigentes para rehabilitación energética, cambio de ventanas y climatización eficiente.",
      deductionsBullets: [
        "Conserva facturas oficiales y justificantes de pago bancario.",
        "Solicita certificados técnicos cuando renueves climatización o envolvente térmica.",
        "Verifica las ordenanzas de tu ayuntamiento antes de iniciar la obra.",
      ],
      deductionsLink: "Consulta nuestras guías prácticas del hogar",
      permitsDisclaimer:
        "Nota: los requisitos administrativos varían según el municipio y país. Esta información es orientativa y no sustituye el criterio de un técnico colegiado.",
      faqBadge: "Respuestas rápidas",
      faqTitle: "Preguntas Frecuentes sobre Reformas",
      faqs: [
        {
          q: "¿Cómo pido presupuesto para una reforma en CasaLavoroPRO?",
          a: "Accede a 'Nueva solicitud', selecciona la categoría de trabajo, indica tu ciudad y describe brevemente tu proyecto. Tu petición llegará a profesionales de tu zona.",
        },
        {
          q: "¿Qué detalles conviene incluir en la solicitud?",
          a: "Estancias a reformar, superficie aproximada, estado actual de instalaciones y fecha orientativa de inicio.",
        },
        {
          q: "¿Puedo pedir presupuesto solo para el baño o la cocina?",
          a: "Sí. Puedes solicitar presupuestos tanto para reformas parciales (baño, cocina, pintura, suelos) como para reformas integrales.",
        },
        {
          q: "¿Cuánto cuesta reformar una vivienda?",
          a: "Depende de los metros cuadrados, demoliciones, calidad de materiales y actualización de instalaciones. Lo mejor es recibir presupuestos personalizados.",
        },
        {
          q: "¿Siempre hacen falta permisos municipales?",
          a: "No para trabajos simples de pintura o mantenimiento ligero, pero cambiar distribución o instalaciones suele requerir comunicación previa o licencia municipal.",
        },
        {
          q: "¿Tiene algún coste pedir presupuesto?",
          a: "No. Para particulares es 100% gratuito y sin compromiso.",
        },
        {
          q: "¿Qué ocurre después de enviar la solicitud?",
          a: "Las empresas de tu zona reciben el aviso y pueden responderte directamente o concertar una visita técnica para cerrar el presupuesto.",
        },
      ],
      ctaEyebrow: "¿Listo para empezar?",
      ctaTitle: "Describe tu proyecto y recibe presupuestos",
      ctaSubtitle:
        "Tardarás solo dos minutos en detallar la reforma. Las empresas de tu zona responderán con su propuesta sin compromiso.",
      ctaButton: "Enviar solicitud de presupuesto",
    },
  },
  en: {
    langSwitcher: {
      ariaLabel: "Select language",
      label: "Language",
    },
    launch: {
      desktop: "Free registration for everyone · Companies and homeowners can sign up at zero cost.",
      mobile: "Free sign-up for everyone.",
      cta: "Sign up free",
    },
    nav: {
      howItWorks: "How it works",
      categories: "Categories",
      companies: "Companies",
      rental: "Equipment Rental",
      marketplace: "Marketplace",
      forCompanies: "For companies",
      free: "100% Free",
      contact: "Contact",
      openShop: "Open your shop",
      manageShop: "Manage shop",
      more: "More",
    },
    auth: {
      login: "Log in",
      register: "Sign up",
      logout: "Log out",
      dashboardAdmin: "Admin Area",
      dashboardCompany: "Company Area",
      dashboardPrivate: "Private Area",
      openMenu: "Open menu",
    },
    hero: {
      eyebrow: "The home-services marketplace",
      titleLine1: "Find the right",
      titleLine2Before: "tradesperson for ",
      titleLine2Highlight: "your home",
      subtitle:
        "Verified tradespeople and contractors for renovations, plumbing, electrical work, repairs, and home projects. Search locally and request a free quote in minutes.",
      searchTitle: "Find a Professional",
      searchSubtitle: "Search verified tradespeople and businesses in your area and request a free quote.",
      whatLabel: "What you need",
      whatPlaceholder: "e.g. Plumber, Electrician",
      whereLabel: "Where",
      wherePlaceholder: "City or area",
      descLabel: "Describe the job",
      descOptional: "(optional)",
      descPlaceholder: "Briefly explain what needs to be fixed or built",
      photoLabel: "Upload photos of the job",
      photoHint: "(max 6 photos, JPG/PNG/WEBP up to 5 MB)",
      photoUpload: "Upload job photos (preview before sending)",
      photoAddMore: "Add another photo",
      photoWord: "photos",
      submitSearch: "Start Search",
      submitQuote: "Send quote request",
      submitting: "Sending request...",
      popularCats: "Popular categories",
      appStandbyBadge: "On standby",
      appDownloadBadge: "Download Now",
      appTitle: "Mobile Management App",
      appStandbyNote: "Management app on standby: new company registration is not active yet.",
      verifiedSingular: "1 verified pro",
      verifiedPlural: "verified pros",
      reviewSingular: "review",
      reviewPlural: "reviews",
      companySingular: "verified company",
      companyPlural: "verified companies",
      controlledProfiles: "Verified profiles",
    },
    cookie: {
      eyebrow: "Cookie notice",
      title: "Cookie preferences",
      bodyBefore:
        "We use essential technical cookies required for the platform to operate and third-party cookies to improve our services. Read our ",
      privacyLink: "Privacy Policy",
      bodyMiddle: " and ",
      policyLink: "Cookie Policy",
      manage: "Manage",
      reject: "Reject non-essential",
      accept: "Accept all",
    },
    shopPopup: {
      badge: "Free",
      title: "Open your free shop",
      body: "Private sellers and tradespeople can create their own storefront on CasaLavoroPRO and sell products and materials in just a few clicks.",
      cta: "Open shop",
      dismiss: "Not now",
      closeAria: "Close",
    },
    shopManager: {
      myShopTitle: "My shop",
      myShopSubtitle: "Customize your public storefront to sell products and materials on CasaLavoroPRO.",
      uploadLogo: "Upload logo",
      changeLogo: "Change logo",
      removeLogo: "Remove",
      shopNameLabel: "Shop name",
      shopNamePlaceholder: "e.g. Wood & Iron Workshop",
      cityLabel: "City",
      cityPlaceholder: "e.g. Milan",
      provinceLabel: "Province",
      provincePlaceholder: "MI",
      vendorTypeLabel: "Seller type",
      vendorPrivate: "Private",
      vendorArtisan: "Artisan",
      bioLabel: "Bio / Storefront description",
      bioPlaceholder: "Tell buyers what you sell, product quality, and pickup/shipping details…",
      phoneLabel: "Phone / WhatsApp",
      emailLabel: "Contact email",
      saveShop: "Save shop",
      savingShop: "Saving…",
      shopSavedToast: "Shop updated.",
      shopNameError: "Enter a valid shop name (min 2 characters).",
      logoInvalidError: "Invalid logo format (use JPG, PNG, or WebP).",
      publicPreview: "View public shop",
      previewHint: "Save your shop to activate the public link.",
      productsTitle: "Your products",
      productsSubtitle: "Manage prices, availability, stock quantity, and delivery options.",
      newProduct: "New product",
      editProduct: "Edit product",
      conditionField: "Condition",
      conditionNew: "New",
      conditionUsed: "Used",
      quantityField: "Quantity",
      deliveryField: "Pickup / Shipping",
      deliveryPickup: "Pickup only",
      deliveryShipping: "Shipping only",
      deliveryBoth: "Pickup & shipping",
      statusPublished: "Published",
      statusHidden: "Hidden",
      statusSold: "Sold",
      markSold: "Sold",
      relist: "Relist",
      hide: "Hide",
      show: "Publish",
      edit: "Edit",
      delete: "Delete",
      emptyProductsTitle: "No products listed",
      emptyProductsSubtitle: "Publish your first item: it's free and appears on your storefront and in the Marketplace.",
      sellerFilterLabel: "Seller:",
      sellerAll: "All",
      sellerPrivate: "Private",
      sellerArtisan: "Artisans",
      publicNotFoundTitle: "Shop not found",
      publicNotFoundBody: "This storefront does not exist or is currently inactive.",
      backToMarketplace: "Back to Marketplace",
      publicProductsCountSingular: "product available",
      publicProductsCountPlural: "products available",
      publicEmptyProducts: "This shop has no published products yet.",
      contactWhatsApp: "WhatsApp",
      contactCall: "Call",
      contactEmail: "Email",
      visitShop: "Visit shop",
      pcsShort: "pcs",
    },
    footer: {
      tagline:
        "The marketplace connecting homeowners with qualified home-service businesses. Free quotes, direct contact, zero commissions.",
      navigation: "Navigation",
      contact: "Contact",
      hours: "Mon–Fri 9:00–18:00 · Dedicated support for homeowners and businesses",
      copyright: "© 2026 CasaLavoroPRO. All rights reserved.",
      privacy: "Privacy Policy",
      terms: "Terms of Service",
      cookie: "Cookie Policy",
      gdpr: "GDPR Rights",
      blog: "Blog",
    },
    notFound: {
      title: "Page not found",
      subtitle: "The link you followed does not exist or has moved.",
      backHome: "Back to home",
    },
    login: {
      title: "Log in",
      subtitle: "Access your CasaLavoroPRO account",
      subtitleDownload: "Log in with your company account to download the Mobile Management App.",
      emailLabel: "Email",
      emailPlaceholder: "you@email.com",
      passwordLabel: "Password",
      forgotLink: "Forgot password?",
      forgotSent: "If this email exists, we have sent a password reset link. Check your inbox or spam.",
      forgotPlaceholder: "Your email",
      sendLink: "Send link",
      submit: "Log in",
      submitting: "Signing in…",
      noAccount: "Don't have an account?",
      registerFree: "Sign up free",
      invalidEmail: "Please enter a valid email address.",
      welcomeBack: "Welcome back",
      firstLoginPassword: "First login: please set a new personal password to continue.",
      appCompanyOnly: "The Mobile Management App is exclusively for registered companies.",
    },
    register: {
      title: "Create your account",
      subtitle: "Free, no strings attached. Choose your role.",
      subtitleDownload: "Sign up free as a company to download the Mobile Management App.",
      languageLabel: "Language / Country",
      rolePrivate: "I'm a Homeowner",
      roleCompany: "I'm a Business",
      nameLabel: "Your name",
      nameRefSuffix: "(contact person)",
      namePlaceholder: "Alex Smith",
      freeBoxText: "Free sign-up, no fees and no credit card required.",
      companyNameLabel: "Company name",
      companyNamePlaceholder: "BuildPro Ltd",
      categoriesLabel: "Work categories",
      subcategoriesLabel: "Subcategories & specialties (optional)",
      zonesLabel: "Service areas (comma-separated)",
      zonesPlaceholder: "London, Milan",
      vatLabel: "VAT / Tax ID (optional)",
      vatPlaceholder: "EU / VAT ID",
      vatNonBlockingHint: "Informational format check: does not block initial sign-up.",
      descriptionLabel: "Company description",
      descriptionPlaceholder: "Describe what your business does, experience, and services offered…",
      emailLabel: "Email",
      emailPlaceholder: "you@email.com",
      phoneLabel: "Phone / WhatsApp *",
      phonePlaceholder: "+39 340 123 4567",
      phoneHint: "Used exclusively to send your profile verification message and WhatsApp review requests. It is never sold to third parties.",
      phoneRequiredError: "Please enter your phone/WhatsApp number to continue.",
      phoneInvalidError: "Please enter a valid phone number (e.g. 340 123 4567 or +39 340 123 4567).",
      passwordLabel: "Password (min 8 characters)",
      declarationText:
        "I declare under my responsibility that I am the owner or authorized legal representative of the registered company and that the information provided is true and accurate.",
      declarationRequiredError:
        "You must check the responsibility declaration before completing business registration.",
      submitCompany: "Create Free Business Account",
      submitPrivate: "Sign up",
      submitting: "Creating…",
      planNote:
        "Registration is completely free: directory profile, quotes, job sites, classifieds, and job listings included. No subscription and no credit card required.",
      hasAccount: "Already have an account?",
      loginLink: "Log in",
      emailConfirmationSent: "Account created! Check your email to confirm your registration, then log in.",
      welcomeToast: "Welcome to CasaLavoroPRO",
      appCompanyOnly: "The Mobile Management App is reserved exclusively for companies.",
    },
    seo: {
      routes: {
        "/": {
          title: "CasaLavoroPRO — Find Verified Tradespeople & Home Pros",
          description:
            "Free platform connecting homeowners with plumbers, electricians, painters, and builders. No lead fees, direct contact, and local listings.",
        },
        "/aziende": {
          title: "Tradespeople & Home-Service Directory | CasaLavoroPRO",
          description: "Find verified tradespeople, builders, and home pros near you with free direct contact.",
        },
        "/noleggio": {
          title: "Construction Equipment & Tool Rental | CasaLavoroPRO",
          description: "Browse construction equipment, scaffolding, and machinery rentals from local companies.",
        },
        "/marketplace": {
          title: "Used Equipment & Building Materials Listings | CasaLavoroPRO",
          description: "Explore local listings for used tools, equipment, and building supplies on CasaLavoroPRO.",
        },
        "/ristrutturazioni": {
          title: "Home Renovations: Direct Contact with Contractors | CasaLavoroPRO",
          description: "Connect directly with renovation contractors for home, bathroom, kitchen, or systems upgrades.",
        },
        "/prezzi": {
          title: "100% Free Platform for Pros & Homeowners | CasaLavoroPRO",
          description: "CasaLavoroPRO is free: no quote fees, no credits to buy, and direct contact.",
        },
        "/gratuito": {
          title: "100% Free Platform | CasaLavoroPRO",
          description: "Free sign-up with no fees and no credit card required.",
        },
        "/blog": {
          title: "Home Guides, Renovations & Systems | CasaLavoroPRO",
          description: "Practical guides on home renovations, heating systems, energy efficiency, and tools.",
        },
        "/registrati": {
          title: "Sign Up Free — Homeowners & Businesses | CasaLavoroPRO",
          description: "Create your free homeowner or company account on CasaLavoroPRO.",
        },
        "/categorie": {
          title: "Service Categories & Home Pros | CasaLavoroPRO",
          description: "Browse all categories of tradespeople, technicians, builders, and home services on CasaLavoroPRO.",
        },
        "/negozio": {
          title: "Seller Shop & Product Storefront | CasaLavoroPRO",
          description: "Explore the seller storefront, tools, and materials available on CasaLavoroPRO.",
        },
        "/login": {
          title: "Log in to Your Account | CasaLavoroPRO",
          description: "Sign in to your homeowner or company dashboard on CasaLavoroPRO.",
        },
      },
    },
    common: {
      verifiedBadge: "Verified",
      verifiedCompanyTitle: "Verified company",
      homeServicesFallback: "Home services",
      italyFallback: "International",
      loading: "Loading…",
      newLabel: "New",
    },
    categories: {
      service: {
        "Edilizia & Muratura": "Building & Masonry",
        "Idraulica & Termoidraulica": "Plumbing & Heating",
        "Elettricità & Fotovoltaico": "Electrical & Solar PV",
        "Pittura, Cartongesso & Finiture": "Painting, Drywall & Finishes",
        "Serramenti, Infissi & Fabbro": "Windows, Doors & Metalwork",
        "Pavimenti & Rivestimenti": "Flooring & Tiling",
        "Giardinaggio & Esterni": "Gardening & Landscaping",
        "Pulizie, Sanificazioni & Sgomberi": "Cleaning & Clearances",
        "Traslochi & Trasporti": "Removals & Transport",
        "Tecnici & Pratiche Edilizie": "Surveyors & Building Permits",
        "Corsi di formazione": "Training Courses",
      },
      annunci: {
        Edilizia: "Construction",
        Movimentazione: "Handling & Lifting",
        Giardinaggio: "Gardening",
        "Climatizzazione ed eventi": "HVAC & Events",
        "Illuminazione e generatori": "Lighting & Generators",
        Pulizia: "Cleaning",
        Autonoleggio: "Vehicle Rental",
        "Vendita & Usato": "For Sale & Used",
      },
    },
    locationPicker: {
      searchPlaceholder: "Search an address or city",
      useMyLocation: "Use my location",
      myLocationLabel: "My location",
      removeLocationAria: "Remove location",
      geoUnsupportedError: "Geolocation is not supported by this browser",
      geoDeniedError: "Location unavailable: please allow geolocation in your browser",
    },
    howItWorks: {
      eyebrow: "How it works",
      title: "From request to completed job, in four steps",
      steps: [
        {
          n: "01",
          title: "For Homeowners",
          desc: "Post your job request specifying your city and trade needed. Receive up to 5 transparent quotes from top local companies near you.",
          badge: "100% Free",
          id: "come-funziona-step-1",
        },
        {
          n: "02",
          title: "For Businesses",
          desc: "Create your company profile, showcase certifications and past projects. Receive qualified requests directly from local homeowners.",
          badge: "New Clients",
          id: "come-funziona-step-2",
        },
        {
          n: "03",
          title: "One Direct Hub",
          desc: "CasaLavoroPRO brings messaging, company checks, and quotes into one intuitive platform with zero hidden fees or project commissions.",
          badge: "Simple & Direct",
          id: "come-funziona-step-3",
        },
        {
          n: "04",
          title: "Trust & Verification",
          desc: "Verified businesses undergo tax/registration review and carry real reviews submitted only by clients with completed jobs.",
          badge: "Verified Companies",
          id: "come-funziona-step-4",
        },
      ],
    },
    categoryGrid: {
      eyebrow: "Categories",
      title: "The right professional for every job",
      requestQuote: "Request a quote",
      companySingular: "company",
      companyPlural: "companies",
      activeCompanySingular: "active registered company",
      activeCompanyPlural: "active registered companies",
      otherCategoriesPrefix: "· including",
      otherCategoriesSuffix: "in general or pending categories",
      browseAll: "Browse all companies",
    },
    featuredAziende: {
      eyebrow: "Professionals",
      title: "Active companies and tradespeople",
      subtitle: "Local contractors available for quotes and home improvement jobs.",
      viewAll: "View all companies",
      empty: "No companies published yet at the moment.",
      registerCompany: "Register your business",
      viewCard: "Profile",
    },
    faq: {
      eyebrow: "FAQ",
      title: "Frequently asked questions",
      items: [
        {
          q: "How much does it cost homeowners to request quotes?",
          a: "Nothing. Describing your project, receiving up to 5 quotes, and comparing local companies is completely free with no obligation and zero commissions.",
        },
        {
          q: "How are businesses verified?",
          a: "Businesses submit their VAT/tax registration details and credentials. Our team reviews documentation before awarding the Verified badge.",
        },
        {
          q: "How fast will I receive responses?",
          a: "Local businesses in your category are notified immediately. Most homeowners receive initial replies within 24-48 hours.",
        },
        {
          q: "Where is CasaLavoroPRO available?",
          a: "We support city and regional search across Italy, Spain, Portugal, France, Germany, and international English listings.",
        },
        {
          q: "Is sign-up and usage free for businesses too?",
          a: "Yes. CasaLavoroPRO is 100% free for both homeowners and businesses: directory profile, unlimited quote leads, job tracking, rental/used listings, and job posts are included with no subscription.",
        },
      ],
    },
    directory: {
      eyebrow: "Directory",
      title: "Home service companies",
      searchPlaceholder: "Search by name or trade",
      zonePlaceholder: "Area: city or region",
      categoryPlaceholder: "Category",
      allCategories: "All categories",
      subcategoryPlaceholder: "Subcategory",
      allSubcategories: "All subcategories",
      filterButton: "Filter",
      verifiedOnly: "Verified only",
      emergencies247: "24/7 Emergencies",
      nearbyPlaceholder: "Search an address to find nearby companies",
      radiusPrefix: "Radius",
      sortedByDistance: "Companies sorted by distance",
      enableLocationHint: "Enable location to see distances and sort by proximity",
      loading: "Loading companies…",
      emptyTitle: "No companies found",
      emptyRadiusHint: "No companies found within the selected radius: try widening the radius or clearing filters.",
      emptyDefaultHint: "Try removing some filters or expanding your search area.",
      foundSingular: "company found",
      foundPlural: "companies found",
      sortedSuffix: "· sorted by distance",
      viewGrid: "Grid",
      viewMap: "Map",
      mapHint: "Click a pin to open the company profile. Powered by OpenStreetMap.",
      emergenciesBadge: "Emergencies",
      viewProfile: "View profile",
    },
    annunciPage: {
      noleggio: {
        eyebrow: "Equipment Rental",
        title: "Machinery and tools for rent",
        text: "Updated catalog: verified professional equipment, daily or hourly rentals, and transparent rates.",
        empty: "No rental equipment available with the selected filters.",
      },
      usato: {
        eyebrow: "Marketplace",
        title: "New supplies and used equipment",
        text: "Updated catalog: new materials, power tools, and professional machinery sold by verified businesses and pros.",
        empty: "No marketplace items match these filters.",
      },
      conditionLabel: "Condition:",
      conditionAll: "All (New & Used)",
      conditionNew: "New Only",
      conditionUsed: "Used Only",
      searchPlaceholder: "Search product, model, or brand",
      zonePlaceholder: "City / area",
      allCategories: "All categories",
      priceMin: "Min",
      priceMax: "Max",
      subcategoryPlaceholder: "Subcategory",
      detailPlaceholder: "Subcategory detail",
      allSubcategories: "All subcategories",
      allTypes: "All types",
      filterButton: "Filter",
      resetFilters: "Reset filters",
      reloadTooltip: "Refresh catalog",
      reloadButton: "Reload",
      switchToMarketplace: "Go to Marketplace",
      switchToRental: "Go to Equipment Rental",
      loadingText: "Loading equipment listings…",
      emptyHint: "Try selecting another category or clearing your search filters.",
      showAllAds: "Show all listings",
      availableSingular: "item available",
      availablePlural: "items available",
      forCategoryPrefix: "for",
      loadMore: "Load more listings",
      loadingMore: "Loading…",
      savedToast: "Saved to favorites.",
    },
    ristrutturazioni: {
      breadcrumbCurrent: "Home renovations",
      badge: "Home Renovation Guide & Service",
      heroTitle: "Home renovations: find trusted pros and request a free quote",
      heroSubtitle:
        "Planning a bathroom remodel, kitchen upgrade, or full apartment renovation? Describe your project on CasaLavoroPRO, choose your area, and compare proposals directly from qualified local contractors.",
      heroCta: "Request a free quote",
      trustVerified: "Screened companies (Tax/VAT checked)",
      trustFree: "100% free requests for homeowners",
      trustLocal: "Active contractors in your area",
      howEyebrow: "Transparent process",
      howTitle: "How to request a home renovation quote",
      howSubtitle:
        "Four straightforward steps to explain your project and receive comparable quotes with zero forced intermediaries.",
      steps: [
        {
          step: "01",
          title: "Pick the job type and location",
          desc: "Choose whether you need a full remodel or a specific job (bathroom, kitchen, flooring, systems) and enter your city or region.",
        },
        {
          step: "02",
          title: "Describe the work in plain language",
          desc: "No technical jargon needed: explain what you want upgraded, which rooms are involved, existing issues, and your ideal timeline.",
        },
        {
          step: "03",
          title: "Your request reaches local contractors",
          desc: "Active tradespeople and companies in your area receive your request directly with zero platform commission for you.",
        },
        {
          step: "04",
          title: "Compare proposals with no obligation",
          desc: "Interested pros review your details, arrange an optional site visit, and send an itemized quote for you to evaluate freely.",
        },
      ],
      typesEyebrow: "Covered trades",
      typesTitle: "Main renovation services supported",
      typesSubtitle:
        "Real specialties available on CasaLavoroPRO where you can request direct quotes from vetted specialists.",
      typeCta: "Request for this category",
      types: [
        {
          title: "Full house or apartment renovation",
          desc: "Turnkey upgrades: layout reconfiguration, electrical and plumbing rewiring/repiping, heating systems, flooring, plastering, and windows.",
          categoria: "Ristrutturazione Casa",
          tag: "Full",
        },
        {
          title: "Bathroom remodeling",
          desc: "Tile removal, supply and drain pipe replacement, waterproofing membranes, tiling, and shower, tub, or sanitary ware installation.",
          categoria: "Idraulica",
          tag: "Bathroom",
        },
        {
          title: "Kitchen renovation",
          desc: "Reworking appliance electrical outlets, plumbing/gas connections, backsplash tiling, and extractor hood ducting.",
          categoria: "Ristrutturazioni",
          tag: "Kitchen",
        },
        {
          title: "Flooring & tiling",
          desc: "Installation of porcelain stoneware, hardwood or laminate flooring, resin coatings, natural stone, screed leveling, and skirting boards.",
          categoria: "Ristrutturazioni",
          tag: "Flooring",
        },
        {
          title: "Painting & drywall partitions",
          desc: "Crack repair, skim coating, breathable or washable interior paint, anti-mold treatment, drywall partitions, and insulated ceilings.",
          categoria: "Imbiancatura",
          tag: "Finishes",
        },
        {
          title: "Heating, plumbing & AC systems",
          desc: "Heat pumps, condensing boilers, underfloor heating, split air conditioning installation, and regulatory compliance sign-off.",
          categoria: "Termoidraulica",
          tag: "Systems",
        },
        {
          title: "Electrical wiring & lighting",
          desc: "Consumer unit/breaker upgrades, concealed rewiring, extra sockets and lighting points, and certified safety compliance.",
          categoria: "Elettricità",
          tag: "Electrical",
        },
        {
          title: "Windows, doors & screens",
          desc: "High-efficiency PVC, timber, or thermal-break aluminum windows, security doors, and custom insect screens.",
          categoria: "Zanzariere",
          tag: "Windows",
        },
      ],
      prepEyebrow: "Homeowner guide",
      prepTitle: "How to write a clear project brief",
      prepSubtitle:
        "Sharing a few practical details helps contractors assess feasibility and give you accurate pricing without needing technical terminology:",
      prepItems: [
        {
          title: "Rooms & approximate area",
          desc: "Specify which rooms are involved (main bathroom, kitchen, living room, or full home) and approximate square meters/feet.",
        },
        {
          title: "Current condition & issues",
          desc: "Mention property age and any visible issues such as old piping, dampness, leaks, or loose tiles.",
        },
        {
          title: "Scope & material supply",
          desc: "Clarify whether you will supply fixtures/tiles yourself or prefer full supply and installation from the contractor.",
        },
        {
          title: "Site access & schedule",
          desc: "Note the floor level, elevator availability for materials, and when you aim to start works.",
        },
      ],
      costEyebrow: "Project budgeting",
      costTitle: "What determines renovation costs?",
      costSubtitle:
        "Be wary of generic flat per-square-meter tables: every property has unique structural and system requirements.",
      costIntro: "Construction and trade quotes vary significantly based on objective factors:",
      costBullets: [
        {
          lead: "Demolition & disposal:",
          text: "removing old walls, tiles, and licensed waste haulage.",
        },
        {
          lead: "Systems condition:",
          text: "partial updates versus full rewiring, repiping, and compliance certificates.",
        },
        {
          lead: "Material grades:",
          text: "standard finishes versus large-format porcelain, natural stone, resins, or hardwood.",
        },
        {
          lead: "Site logistics:",
          text: "unloading access, upper floors, hoists, or restricted traffic zones.",
        },
        {
          lead: "Permits & sign-offs:",
          text: "local council filings or certified architectural/engineering supervision.",
        },
      ],
      costFreeTitle: "Requesting on CasaLavoroPRO is free:",
      costFreeBody:
        "the platform charges no quote fees to homeowners. Final pricing is agreed transparently with the contractor after reviewing the scope or site visit.",
      permitsEyebrow: "Regulatory overview",
      permitsTitle: "Building permits & tax incentives",
      permitsSubtitle:
        "Key points to help navigate local municipal permits and energy/renovation incentives.",
      permitsBoxTitle: "Permits & Approvals",
      permitsIntro: "Depending on your country and municipal building code:",
      permitsItems: [
        {
          lead: "Permitted minor maintenance:",
          text: "like-for-like painting, retiling, or fixture swaps without altering layout or structure typically require no council filing.",
        },
        {
          lead: "Notice / minor works permit:",
          text: "commonly required for moving non-load-bearing partitions or full plumbing/electrical upgrades.",
        },
        {
          lead: "Full planning / structural permit:",
          text: "required for structural alterations, facade changes, or extensions signed off by a licensed engineer or architect.",
        },
      ],
      deductionsBoxTitle: "Renovation Tax Relief & Grants",
      deductionsIntro:
        "Many European jurisdictions offer tax credits or energy-efficiency grants for insulation, heat pumps, solar PV, and thermal windows.",
      deductionsBullets: [
        "Always pay via traceable bank transfer and retain itemized invoices.",
        "Submit required post-completion energy filings within statutory deadlines.",
        "Confirm local municipal eligibility rules before starting work.",
      ],
      deductionsLink: "Read our practical home & building guides",
      permitsDisclaimer:
        "Note: building regulations vary by municipality and country. This guide is informational and does not replace advice from a licensed surveyor or architect.",
      faqBadge: "Quick answers",
      faqTitle: "Home Renovation FAQs",
      faqs: [
        {
          q: "How do I request a renovation quote on CasaLavoroPRO?",
          a: "Go to 'New Request', select the trade category, enter your city, and briefly describe your project. Local contractors will receive your request.",
        },
        {
          q: "What information should I include?",
          a: "Mention the rooms involved, approximate size, current state, and your target start date.",
        },
        {
          q: "Can I request a quote for just a bathroom or kitchen?",
          a: "Yes. You can request quotes for single rooms or specific trades as well as full property renovations.",
        },
        {
          q: "How much does a home renovation cost?",
          a: "Costs depend on floor area, demolition, system upgrades, and finish materials. Requesting tailored quotes is always the best approach.",
        },
        {
          q: "Are municipal permits always needed?",
          a: "Cosmetic maintenance usually needs no permit, whereas moving walls or altering structures typically requires local notification or approval.",
        },
        {
          q: "Is requesting quotes free?",
          a: "Yes. Signing up and requesting quotes is 100% free with zero obligation for homeowners.",
        },
        {
          q: "What happens after I submit my request?",
          a: "Qualified local companies receive a notification and reply directly or schedule a site inspection to issue an accurate quote.",
        },
      ],
      ctaEyebrow: "Ready to start?",
      ctaTitle: "Describe your project and get quotes",
      ctaSubtitle:
        "It takes two minutes to enter your job details. Verified local contractors will reply with their proposals at no obligation.",
      ctaButton: "Send quote request",
    },
  },
  pt: {
    langSwitcher: {
      ariaLabel: "Selecionar idioma",
      label: "Idioma",
    },
    launch: {
      desktop: "Registo gratuito para todos · Empresas e particulares, inscrevam-se sem custos.",
      mobile: "Registo grátis para todos.",
      cta: "Registar grátis",
    },
    nav: {
      howItWorks: "Como funciona",
      categories: "Categorias",
      companies: "Empresas",
      rental: "Aluguer de Equipamentos",
      marketplace: "Marketplace",
      forCompanies: "Para empresas",
      free: "100% Gratuito",
      contact: "Contactos",
      openShop: "Abre a tua loja",
      manageShop: "Gerir loja",
      more: "Mais",
    },
    auth: {
      login: "Entrar",
      register: "Registar",
      logout: "Sair",
      dashboardAdmin: "Área Admin",
      dashboardCompany: "Área Empresas",
      dashboardPrivate: "Área Privada",
      openMenu: "Abrir menu",
    },
    hero: {
      eyebrow: "O marketplace para obras em casa",
      titleLine1: "Encontre o profissional",
      titleLine2Before: "certo para a ",
      titleLine2Highlight: "sua casa",
      subtitle:
        "Empresas e profissionais verificados para remodelações, canalização, eletricidade, reparações e obras domésticas. Pesquise na sua zona e peça um orçamento gratuito em minutos.",
      searchTitle: "Encontrar Profissional",
      searchSubtitle: "Procure empresas e profissionais verificados na sua zona e peça orçamento grátis.",
      whatLabel: "O que procura",
      whatPlaceholder: "Ex. Canalizador, Eletricista",
      whereLabel: "Onde",
      wherePlaceholder: "Lisboa, Porto",
      descLabel: "Descreva o trabalho",
      descOptional: "(opcional)",
      descPlaceholder: "Explique brevemente o que precisa de reparar ou construir",
      photoLabel: "Carregar fotos do trabalho",
      photoHint: "(máx. 6 fotos, JPG/PNG/WEBP até 5 MB)",
      photoUpload: "Carregar fotos do trabalho (pré-visualização antes de enviar)",
      photoAddMore: "Adicionar outra foto",
      photoWord: "fotos",
      submitSearch: "Pesquisar",
      submitQuote: "Enviar pedido de orçamento",
      submitting: "A enviar pedido...",
      popularCats: "Categorias mais procuradas",
      appStandbyBadge: "Em espera",
      appDownloadBadge: "Descarregar Agora",
      appTitle: "App de Gestão Móvel",
      appStandbyNote: "App em espera: o registo de novas empresas ainda não está ativo.",
      verifiedSingular: "1 profissional verificado",
      verifiedPlural: "profissionais verificados",
      reviewSingular: "avaliação",
      reviewPlural: "avaliações",
      companySingular: "empresa verificada",
      companyPlural: "empresas verificadas",
      controlledProfiles: "Perfis verificados",
    },
    cookie: {
      eyebrow: "Aviso de cookies",
      title: "Gestão de cookies",
      bodyBefore:
        "Utilizamos cookies técnicos necessários ao funcionamento da plataforma e cookies de terceiros para melhorar os nossos serviços. Consulte a ",
      privacyLink: "Política de Privacidade",
      bodyMiddle: " e a ",
      policyLink: "Política de Cookies",
      manage: "Gerir",
      reject: "Rejeitar não essenciais",
      accept: "Aceitar todos",
    },
    shopPopup: {
      badge: "Grátis",
      title: "Abre a tua loja grátis",
      body: "Particulares e artesãos podem criar a sua própria montra no CasaLavoroPRO e vender produtos e materiais em poucos cliques.",
      cta: "Abrir loja",
      dismiss: "Agora não",
      closeAria: "Fechar",
    },
    shopManager: {
      myShopTitle: "A minha loja",
      myShopSubtitle: "Personaliza a tua montra pública para vender produtos e materiais no CasaLavoroPRO.",
      uploadLogo: "Carregar logótipo",
      changeLogo: "Alterar logótipo",
      removeLogo: "Remover",
      shopNameLabel: "Nome da loja",
      shopNamePlaceholder: "Ex. Oficina Madeira & Ferro",
      cityLabel: "Cidade",
      cityPlaceholder: "Ex. Lisboa",
      provinceLabel: "Distrito / Província",
      provincePlaceholder: "LX",
      vendorTypeLabel: "Tipo de vendedor",
      vendorPrivate: "Particular",
      vendorArtisan: "Artesão",
      bioLabel: "Bio / Descrição",
      bioPlaceholder: "Descreve o que vendes, a qualidade dos materiais e condições de entrega…",
      phoneLabel: "Telefone / WhatsApp",
      emailLabel: "Email de contacto",
      saveShop: "Guardar loja",
      savingShop: "A guardar…",
      shopSavedToast: "Loja atualizada.",
      shopNameError: "Insere um nome válido (mín. 2 caracteres).",
      logoInvalidError: "Formato de logótipo inválido (usa JPG, PNG ou WebP).",
      publicPreview: "Ver montra pública",
      previewHint: "Guarda a loja para ativar a ligação pública.",
      productsTitle: "Os teus produtos",
      productsSubtitle: "Gere preços, disponibilidade, quantidade e entrega.",
      newProduct: "Novo produto",
      editProduct: "Editar produto",
      conditionField: "Condição",
      conditionNew: "Novo",
      conditionUsed: "Usado",
      quantityField: "Quantidade",
      deliveryField: "Levantamento / Envio",
      deliveryPickup: "Só levantamento",
      deliveryShipping: "Só envio",
      deliveryBoth: "Levantamento e envio",
      statusPublished: "Publicado",
      statusHidden: "Oculto",
      statusSold: "Vendido",
      markSold: "Vendido",
      relist: "Voltar a vender",
      hide: "Ocultar",
      show: "Publicar",
      edit: "Editar",
      delete: "Eliminar",
      emptyProductsTitle: "Sem produtos à venda",
      emptyProductsSubtitle: "Publica o teu primeiro artigo: é gratuito e aparece na tua loja e no Marketplace.",
      sellerFilterLabel: "Vendedor:",
      sellerAll: "Todos",
      sellerPrivate: "Particulares",
      sellerArtisan: "Artesãos",
      publicNotFoundTitle: "Loja não encontrada",
      publicNotFoundBody: "Esta montra não existe ou não está ativa neste momento.",
      backToMarketplace: "Voltar ao Marketplace",
      publicProductsCountSingular: "produto disponível",
      publicProductsCountPlural: "produtos disponíveis",
      publicEmptyProducts: "Esta loja ainda não tem produtos publicados.",
      contactWhatsApp: "WhatsApp",
      contactCall: "Ligar",
      contactEmail: "Email",
      visitShop: "Visitar loja",
      pcsShort: "un",
    },
    footer: {
      tagline:
        "A plataforma que liga particulares a empresas qualificadas do setor da casa. Orçamentos gratuitos, contacto direto e sem comissões.",
      navigation: "Navegação",
      contact: "Contactos",
      hours: "Seg–Sex 9:00–18:00 · Apoio dedicado para particulares e empresas",
      copyright: "© 2026 CasaLavoroPRO. Todos os direitos reservados.",
      privacy: "Privacidade",
      terms: "Termos de serviço",
      cookie: "Cookies",
      gdpr: "Direitos RGPD",
      blog: "Blog",
    },
    notFound: {
      title: "Página não encontrada",
      subtitle: "A ligação que seguiu não existe ou foi movida.",
      backHome: "Voltar ao início",
    },
    login: {
      title: "Entrar",
      subtitle: "Aceda à sua área CasaLavoroPRO",
      subtitleDownload: "Entre com a sua conta de empresa para descarregar a App de Gestão Móvel.",
      emailLabel: "Email",
      emailPlaceholder: "voce@email.pt",
      passwordLabel: "Palavra-passe",
      forgotLink: "Esqueceu-se da palavra-passe?",
      forgotSent: "Se o email existir, enviámos uma ligação de reposição. Verifique a caixa de entrada ou spam.",
      forgotPlaceholder: "O seu email",
      sendLink: "Enviar ligação",
      submit: "Entrar",
      submitting: "A entrar…",
      noAccount: "Ainda não tem conta?",
      registerFree: "Registar grátis",
      invalidEmail: "Introduza um endereço de email válido.",
      welcomeBack: "Bem-vindo de volta",
      firstLoginPassword: "Primeiro acesso: defina uma nova palavra-passe pessoal para continuar.",
      appCompanyOnly: "A App de Gestão Móvel é reservada a empresas.",
    },
    register: {
      title: "Crie a sua conta",
      subtitle: "Grátis e sem compromissos. Escolha o seu perfil.",
      subtitleDownload: "Registe-se grátis como empresa para descarregar a App de Gestão Móvel.",
      languageLabel: "Idioma / País",
      rolePrivate: "Sou Particular",
      roleCompany: "Sou Empresa",
      nameLabel: "O seu nome",
      nameRefSuffix: "(responsável)",
      namePlaceholder: "João Silva",
      freeBoxText: "Registo gratuito, sem custos nem cartão de crédito.",
      companyNameLabel: "Nome da empresa",
      companyNamePlaceholder: "Obras Silva Lda",
      categoriesLabel: "Categorias de trabalho",
      subcategoriesLabel: "Subcategorias e especialidades (opcional)",
      zonesLabel: "Zonas (separadas por vírgula)",
      zonesPlaceholder: "Lisboa, Porto",
      vatLabel: "NIF / NIPC (opcional)",
      vatPlaceholder: "PT123456789",
      vatNonBlockingHint: "Verificação formal não bloqueante para o registo inicial.",
      descriptionLabel: "Descrição da empresa",
      descriptionPlaceholder: "O que faz a sua empresa, experiência e serviços prestados…",
      emailLabel: "Email",
      emailPlaceholder: "voce@email.pt",
      phoneLabel: "Telefone / WhatsApp *",
      phonePlaceholder: "+351 912 345 678",
      phoneHint: "Usado exclusivamente para enviar a mensagem de verificação do perfil e pedidos de avaliação no WhatsApp. Não é vendido a terceiros.",
      phoneRequiredError: "Introduza o número de telefone/WhatsApp para continuar.",
      phoneInvalidError: "Introduza um número de telefone válido (ex. +351 912 345 678 ou +39 340 123 4567).",
      passwordLabel: "Palavra-passe (mín. 8 caracteres)",
      declarationText:
        "Declaro sob a minha responsabilidade que sou o titular ou o representante legal autorizado da empresa registada e que os dados fornecidos são verdadeiros.",
      declarationRequiredError:
        "Deve assinalar a declaração de responsabilidade antes de concluir o registo da empresa.",
      submitCompany: "Criar Conta de Empresa Grátis",
      submitPrivate: "Registar",
      submitting: "A criar…",
      planNote:
        "A inscrição é totalmente gratuita: perfil no diretório, orçamentos, obras, anúncios e ofertas de emprego incluídos. Sem subscrições nem cartão de crédito.",
      hasAccount: "Já tem conta?",
      loginLink: "Entrar",
      emailConfirmationSent: "Conta criada! Verifique o seu email para confirmar o registo e depois entre.",
      welcomeToast: "Bem-vindo ao CasaLavoroPRO",
      appCompanyOnly: "A App de Gestão Móvel destina-se exclusivamente a empresas.",
    },
    seo: {
      routes: {
        "/": {
          title: "CasaLavoroPRO — Encontre Profissionais e Empresas para Casa",
          description:
            "Plataforma gratuita para encontrar canalizadores, eletricistas, pintores e empresas de construção com contacto direto e sem custos por orçamento.",
        },
        "/aziende": {
          title: "Diretório de Profissionais e Empresas | CasaLavoroPRO",
          description: "Pesquise profissionais e empresas de obras na sua zona com contacto direto gratuito.",
        },
        "/noleggio": {
          title: "Aluguer de Equipamentos e Máquinas | CasaLavoroPRO",
          description: "Encontre equipamentos de construção e máquinas para aluguer junto de empresas locais.",
        },
        "/marketplace": {
          title: "Anúncios de Equipamentos Usados e Materiais | CasaLavoroPRO",
          description: "Explore anúncios locais de ferramentas e equipamentos usados no CasaLavoroPRO.",
        },
        "/ristrutturazioni": {
          title: "Remodelações em Casa: Contacto Direto | CasaLavoroPRO",
          description: "Contacte empresas para remodelações de casas, casas de banho, cozinhas ou instalações.",
        },
        "/prezzi": {
          title: "Plataforma 100% Gratuita | CasaLavoroPRO",
          description: "O CasaLavoroPRO é gratuito: sem custos por orçamento nem créditos.",
        },
        "/gratuito": {
          title: "Plataforma 100% Gratuita | CasaLavoroPRO",
          description: "Registo gratuito sem custos nem cartão de crédito.",
        },
        "/blog": {
          title: "Guias de Casa, Obras e Instalações | CasaLavoroPRO",
          description: "Guias práticos sobre remodelações, eficiência energética e equipamentos.",
        },
        "/registrati": {
          title: "Registe-se Grátis — Particulares e Empresas | CasaLavoroPRO",
          description: "Crie gratuitamente a sua conta particular ou empresarial no CasaLavoroPRO.",
        },
        "/categorie": {
          title: "Categorias de Serviços e Profissionais | CasaLavoroPRO",
          description: "Explore todas as categorias de profissionais, técnicos e empresas de obras disponíveis no CasaLavoroPRO.",
        },
        "/negozio": {
          title: "Loja e Montra de Produtos | CasaLavoroPRO",
          description: "Descubra a loja do vendedor, ferramentas e materiais disponíveis no CasaLavoroPRO.",
        },
        "/login": {
          title: "Entrar na sua Conta | CasaLavoroPRO",
          description: "Aceda à sua área privada ou empresarial no CasaLavoroPRO.",
        },
      },
    },
    common: {
      verifiedBadge: "Verificada",
      verifiedCompanyTitle: "Empresa verificada",
      homeServicesFallback: "Serviços para casa",
      italyFallback: "Portugal",
      loading: "A carregar…",
      newLabel: "Nova",
    },
    categories: {
      service: {
        "Edilizia & Muratura": "Construção e Alvenaria",
        "Idraulica & Termoidraulica": "Canalização e Climatização",
        "Elettricità & Fotovoltaico": "Eletricidade e Fotovoltaico",
        "Pittura, Cartongesso & Finiture": "Pintura, Pladur e Acabamentos",
        "Serramenti, Infissi & Fabbro": "Caixilharia, Portas e Serralharia",
        "Pavimenti & Rivestimenti": "Pavimentos e Revestimentos",
        "Giardinaggio & Esterni": "Jardinagem e Exteriores",
        "Pulizie, Sanificazioni & Sgomberi": "Limpezas e Desentulhos",
        "Traslochi & Trasporti": "Mudanças e Transportes",
        "Tecnici & Pratiche Edilizie": "Técnicos e Licenciamento",
        "Corsi di formazione": "Cursos de formação",
      },
      annunci: {
        Edilizia: "Construção",
        Movimentazione: "Elevação e Movimentação",
        Giardinaggio: "Jardinagem",
        "Climatizzazione ed eventi": "Climatização e eventos",
        "Illuminazione e generatori": "Iluminação e geradores",
        Pulizia: "Limpeza",
        Autonoleggio: "Aluguer de viaturas",
        "Vendita & Usato": "Venda e Usados",
      },
    },
    locationPicker: {
      searchPlaceholder: "Pesquise uma morada ou cidade",
      useMyLocation: "Usar a minha localização",
      myLocationLabel: "A minha localização",
      removeLocationAria: "Remover localização",
      geoUnsupportedError: "A geolocalização não está disponível neste navegador",
      geoDeniedError: "Localização indisponível: autorize a geolocalização no navegador",
    },
    howItWorks: {
      eyebrow: "Como funciona",
      title: "Do pedido à obra concluída, em quatro passos",
      steps: [
        {
          n: "01",
          title: "Para Particulares",
          desc: "Envie o seu pedido indicando a cidade e o tipo de serviço. Receba até 5 orçamentos transparentes das melhores empresas perto de si.",
          badge: "100% Gratuito",
          id: "come-funziona-step-1",
        },
        {
          n: "02",
          title: "Para Empresas",
          desc: "Crie o perfil profissional da sua empresa, adicione certificações e portfólio. Receba pedidos qualificados de clientes da sua zona.",
          badge: "Novos Clientes",
          id: "come-funziona-step-2",
        },
        {
          n: "03",
          title: "Um único ponto de contacto",
          desc: "A CasaLavoroPRO reúne mensagens, verificações e orçamentos numa plataforma intuitiva, sem custos ocultos nem comissões sobre obras.",
          badge: "Simples e Direto",
          id: "come-funziona-step-3",
        },
        {
          n: "04",
          title: "Segurança e Garantia",
          desc: "As empresas verificadas passam por controlo documental e apresentam avaliações reais de clientes com trabalhos realizados.",
          badge: "Empresas Verificadas",
          id: "come-funziona-step-4",
        },
      ],
    },
    categoryGrid: {
      eyebrow: "Categorias",
      title: "Cada trabalho tem o seu profissional",
      requestQuote: "Pedir orçamento",
      companySingular: "empresa",
      companyPlural: "empresas",
      activeCompanySingular: "empresa ativa registada",
      activeCompanyPlural: "empresas ativas registadas",
      otherCategoriesPrefix: "· incluindo",
      otherCategoriesSuffix: "com categorias gerais ou por atualizar",
      browseAll: "Ver todas as empresas",
    },
    featuredAziende: {
      eyebrow: "Profissionais",
      title: "Empresas e profissionais ativos",
      subtitle: "Empresas locais disponíveis para orçamentos e obras em casa.",
      viewAll: "Ver todas as empresas",
      empty: "Ainda não existem empresas publicadas neste momento.",
      registerCompany: "Registe a sua empresa",
      viewCard: "Ficha",
    },
    faq: {
      eyebrow: "FAQ",
      title: "Perguntas frequentes",
      items: [
        {
          q: "Quanto custa pedir orçamentos para um particular?",
          a: "Nada. Descrever o trabalho, receber até 5 orçamentos e comparar empresas é totalmente gratuito e sem compromisso, sem comissões sobre a obra.",
        },
        {
          q: "Como são verificadas as empresas?",
          a: "Cada empresa envia os dados fiscais e documentação; a nossa equipa analisa os documentos antes de atribuir o selo de empresa verificada.",
        },
        {
          q: "Em quanto tempo recebo respostas?",
          a: "As empresas da sua zona são notificadas imediatamente. Na maioria dos casos, os primeiros orçamentos chegam em 24-48 horas.",
        },
        {
          q: "Onde está ativa a CasaLavoroPRO?",
          a: "A pesquisa funciona por cidade e região em Portugal, Itália, Espanha, França, Alemanha e mercados internacionais.",
        },
        {
          q: "O registo e utilização para empresas são gratuitos?",
          a: "Sim. A CasaLavoroPRO é 100% gratuita para particulares e empresas: perfil no diretório, pedidos ilimitados, gestão de obras, aluguer/usados e ofertas de emprego sem subscrição.",
        },
      ],
    },
    directory: {
      eyebrow: "Diretório",
      title: "Empresas de serviços para a casa",
      searchPlaceholder: "Pesquisar por nome ou atividade",
      zonePlaceholder: "Zona: cidade ou distrito",
      categoryPlaceholder: "Categoria",
      allCategories: "Todas as categorias",
      subcategoryPlaceholder: "Subcategoria",
      allSubcategories: "Todas as subcategorias",
      filterButton: "Filtrar",
      verifiedOnly: "Apenas verificadas",
      emergencies247: "Urgências 24/7",
      nearbyPlaceholder: "Pesquise uma morada para encontrar empresas próximas",
      radiusPrefix: "Raio",
      sortedByDistance: "Empresas ordenadas por distância",
      enableLocationHint: "Ative a localização para ver a distância e ordenar por proximidade",
      loading: "A carregar empresas…",
      emptyTitle: "Nenhuma empresa encontrada",
      emptyRadiusHint: "Nenhuma empresa no raio escolhido: tente aumentar o raio ou limpar os filtros.",
      emptyDefaultHint: "Tente remover alguns filtros ou alargar a zona de pesquisa.",
      foundSingular: "empresa encontrada",
      foundPlural: "empresas encontradas",
      sortedSuffix: "· ordenadas por distância",
      viewGrid: "Grelha",
      viewMap: "Mapa",
      mapHint: "Clique num marcador para abrir o perfil da empresa. Mapa com OpenStreetMap.",
      emergenciesBadge: "Urgências",
      viewProfile: "Ver perfil",
    },
    annunciPage: {
      noleggio: {
        eyebrow: "Aluguer de Equipamentos",
        title: "Máquinas e ferramentas para aluguer",
        text: "Catálogo atualizado: equipamentos profissionais verificados, aluguer diário ou horário e tarifas transparentes.",
        empty: "Nenhum equipamento disponível com os filtros selecionados.",
      },
      usato: {
        eyebrow: "Marketplace",
        title: "Produtos novos e equipamentos usados",
        text: "Catálogo atualizado: materiais novos, ferramentas e equipamentos profissionais vendidos por empresas verificadas.",
        empty: "Nenhum artigo no marketplace com estes filtros.",
      },
      conditionLabel: "Estado:",
      conditionAll: "Todos (Novo e Usado)",
      conditionNew: "Apenas Novo",
      conditionUsed: "Apenas Usado",
      searchPlaceholder: "Pesquisar produto, modelo ou marca",
      zonePlaceholder: "Cidade / zona",
      allCategories: "Todas as categorias",
      priceMin: "Mín",
      priceMax: "Máx",
      subcategoryPlaceholder: "Subcategoria",
      detailPlaceholder: "Detalhe da subcategoria",
      allSubcategories: "Todas as subcategorias",
      allTypes: "Todos os tipos",
      filterButton: "Filtrar",
      resetFilters: "Limpar filtros",
      reloadTooltip: "Atualizar catálogo",
      reloadButton: "Recarregar",
      switchToMarketplace: "Ir para o Marketplace",
      switchToRental: "Ir para Aluguer de Equipamentos",
      loadingText: "A carregar equipamentos…",
      emptyHint: "Tente selecionar outra categoria ou limpar os filtros de pesquisa.",
      showAllAds: "Mostrar todos os anúncios",
      availableSingular: "equipamento disponível",
      availablePlural: "equipamentos disponíveis",
      forCategoryPrefix: "em",
      loadMore: "Carregar mais anúncios",
      loadingMore: "A carregar…",
      savedToast: "Guardado nos favoritos.",
    },
    ristrutturazioni: {
      breadcrumbCurrent: "Remodelações em casa",
      badge: "Guia e Serviço de Remodelações",
      heroTitle: "Remodelações em casa: encontre profissionais e peça orçamento",
      heroSubtitle:
        "Quer renovar a casa de banho, remodelar a cozinha ou planear uma obra completa no apartamento? Descreva o trabalho na CasaLavoroPRO, escolha a sua zona e compare propostas diretas de empresas qualificadas.",
      heroCta: "Pedir orçamento gratuito",
      trustVerified: "Empresas verificadas",
      trustFree: "Pedido 100% gratuito para particulares",
      trustLocal: "Profissionais ativos na sua zona",
      howEyebrow: "Processo transparente",
      howTitle: "Como pedir um orçamento de remodelação",
      howSubtitle:
        "Quatro passos simples para explicar o que precisa e receber orçamentos comparáveis sem intermediários obrigatórios.",
      steps: [
        {
          step: "01",
          title: "Escolha a obra e indique a zona",
          desc: "Indique se pretende uma remodelação total ou um trabalho específico (casa de banho, cozinha, pavimentos, instalações) e a localidade do imóvel.",
        },
        {
          step: "02",
          title: "Descreva o trabalho de forma simples",
          desc: "Sem termos técnicos obrigatórios: explique o que pretende renovar, as divisões envolvidas, problemas atuais e prazos desejados.",
        },
        {
          step: "03",
          title: "O pedido chega às empresas locais",
          desc: "As empresas e profissionais da sua zona recebem o pedido diretamente, sem custos de intermediação para si.",
        },
        {
          step: "04",
          title: "Avalie as respostas sem compromisso",
          desc: "Os profissionais analisam o pedido, podem agendar uma visita técnica ao local e enviam um orçamento detalhado.",
        },
      ],
      typesEyebrow: "Categorias abrangidas",
      typesTitle: "Principais trabalhos de remodelação suportados",
      typesSubtitle:
        "Especialidades disponíveis na CasaLavoroPRO para pedir orçamentos diretos a empresas especializadas.",
      typeCta: "Pedir para esta categoria",
      types: [
        {
          title: "Remodelação completa de casa ou apartamento",
          desc: "Obras coordenadas para renovar todo o imóvel: alteração de divisões, redes elétricas e hidráulicas, pavimentos, estuques e caixilharia.",
          categoria: "Ristrutturazione Casa",
          tag: "Completa",
        },
        {
          title: "Remodelação de casa de banho",
          desc: "Demolição de revestimentos antigos, substituição de canalizações, impermeabilização, assentamento de cerâmica e louças sanitárias.",
          categoria: "Idraulica",
          tag: "Casa de banho",
        },
        {
          title: "Remodelação de cozinha",
          desc: "Adaptação de pontos elétricos para eletrodomésticos, ligações de água e esgotos, revestimentos e exaustão.",
          categoria: "Ristrutturazioni",
          tag: "Cozinha",
        },
        {
          title: "Pavimentos e revestimentos",
          desc: "Aplicação de grés porcelânico, pavimento flutuante ou soalho, resinas, pedra natural, betonilhas de regularização e rodapés.",
          categoria: "Ristrutturazioni",
          tag: "Pavimentos",
        },
        {
          title: "Pintura e obras em pladur",
          desc: "Reparação de fissuras, barramento, pintura interior e tratamento antifúngico. Divisórias em gesso cartonado, isolamento e tetos falsos.",
          categoria: "Imbiancatura",
          tag: "Acabamentos",
        },
        {
          title: "Canalização, aquecimento e climatização",
          desc: "Instalação de bombas de calor, caldeiras de condensação, piso radiante, ar condicionado split e certificação técnica.",
          categoria: "Termoidraulica",
          tag: "Instalações",
        },
        {
          title: "Instalação elétrica e iluminação",
          desc: "Renovação de quadro elétrico, cablagem embutida, novos pontos de luz e tomadas e certificação regulamentar.",
          categoria: "Elettricità",
          tag: "Eletricidade",
        },
        {
          title: "Janelas, portas e redes mosquiteiras",
          desc: "Substituição de janelas em PVC, alumínio com corte térmico ou madeira para maior isolamento térmico e acústico.",
          categoria: "Zanzariere",
          tag: "Caixilharia",
        },
      ],
      prepEyebrow: "Guia para particulares",
      prepTitle: "Como preparar uma descrição útil da obra",
      prepSubtitle:
        "Alguns detalhes simples ajudam o profissional a avaliar a viabilidade e preparar uma estimativa rigorosa:",
      prepItems: [
        {
          title: "Divisões e área aproximada",
          desc: "Indique que parte do imóvel pretende remodelar (casa de banho, cozinha, sala ou imóvel inteiro) e os metros quadrados aproximados.",
        },
        {
          title: "Estado atual e problemas existentes",
          desc: "Explique brevemente o estado do imóvel: idade da construção, canalizações antigas, infiltrações ou humidades.",
        },
        {
          title: "Trabalhos pretendidos e materiais",
          desc: "Indique se já escolheu ou comprou materiais e louças ou se pretende fornecimento completo pela empresa.",
        },
        {
          title: "Acessos e prazos",
          desc: "Informe o andar, se existe elevador para transporte de materiais e a altura prevista para iniciar os trabalhos.",
        },
      ],
      costEyebrow: "Custos de obra",
      costTitle: "De que depende o custo de uma remodelação?",
      costSubtitle:
        "Desconfie de tabelas fechadas ao metro quadrado: cada habitação tem características técnicas únicas.",
      costIntro: "Os orçamentos dependem sobretudo de fatores objetivos:",
      costBullets: [
        {
          lead: "Demolições e entulho:",
          text: "remoção de paredes, pavimentos antigos e transporte para operador licenciado.",
        },
        {
          lead: "Estado das redes:",
          text: "adaptação parcial ou substituição total das instalações elétricas e hidráulicas.",
        },
        {
          lead: "Gama de materiais:",
          text: "acabamentos padrão face a grandes formatos cerâmicos, pedra natural ou soalho maciço.",
        },
        {
          lead: "Logística no local:",
          text: "facilidade de cargas/descargas, acesso ao piso e necessidade de meios elevatórios.",
        },
        {
          lead: "Licenciamento:",
          text: "necessidade de comunicação prévia ou projeto assinado por técnico habilitado.",
        },
      ],
      costFreeTitle: "O pedido na CasaLavoroPRO é gratuito:",
      costFreeBody:
        "a plataforma não cobra comissões aos particulares. O valor final é acordado diretamente com a empresa após análise ou visita ao local.",
      permitsEyebrow: "Enquadramento legal",
      permitsTitle: "Licenças camarárias e apoios fiscais",
      permitsSubtitle:
        "Noções essenciais para orientar pedidos de licenciamento local e programas de eficiência energética.",
      permitsBoxTitle: "Licenças e Comunicações",
      permitsIntro: "De acordo com a regulamentação municipal aplicável:",
      permitsItems: [
        {
          lead: "Obras de escassa relevância / isentas:",
          text: "trabalhos simples de manutenção como pintura ou substituição de acabamentos sem alterar estrutura nem fachada.",
        },
        {
          lead: "Comunicação prévia / obra interior:",
          text: "geralmente aplicável quando há alteração de divisórias interiores não estruturais ou renovação completa de redes.",
        },
        {
          lead: "Licenciamento completo:",
          text: "exigido para alterações estruturais, fachadas ou ampliações com projeto técnico habilitado.",
        },
      ],
      deductionsBoxTitle: "Apoios e Eficiência Energética",
      deductionsIntro:
        "Verifique os programas locais de apoio à reabilitação urbana e melhoria energética para janelas, bombas de calor e isolamento.",
      deductionsBullets: [
        "Efetue pagamentos rastreáveis e guarde todas as faturas detalhadas.",
        "Peça certificados energéticos e declarações técnicas no final dos trabalhos.",
        "Confirme sempre as regras da câmara municipal antes de começar.",
      ],
      deductionsLink: "Consulte os nossos guias práticos",
      permitsDisclaimer:
        "Nota: os requisitos variam consoante o município e o país. Esta secção é meramente informativa e não dispensa consulta a um técnico habilitado.",
      faqBadge: "Respostas rápidas",
      faqTitle: "Perguntas Frequentes sobre Remodelações",
      faqs: [
        {
          q: "Como pedir um orçamento de remodelação na CasaLavoroPRO?",
          a: "Aceda a 'Novo Pedido', selecione a categoria, indique a sua cidade e descreva o projeto. O pedido é enviado aos profissionais da sua zona.",
        },
        {
          q: "Que informações devo indicar no pedido?",
          a: "Divisões a remodelar, área aproximada, estado atual e prazo previsto para início.",
        },
        {
          q: "Posso pedir orçamento apenas para a casa de banho ou cozinha?",
          a: "Sim. Pode pedir orçamentos tanto para obras parciais como para remodelações integrais.",
        },
        {
          q: "Quanto custa remodelar uma casa?",
          a: "Depende da área, demolições, materiais escolhidos e estado das instalações. Pedir orçamentos personalizados é sempre o mais indicado.",
        },
        {
          q: "São sempre necessárias licenças camarárias?",
          a: "Não para pequenas manutenções, mas alterações interiores importantes ou estruturais podem exigir comunicação prévia ou licença.",
        },
        {
          q: "O pedido é gratuito?",
          a: "Sim. Para particulares, o registo e os pedidos de orçamento são 100% gratuitos.",
        },
        {
          q: "O que acontece após enviar o pedido?",
          a: "As empresas da sua zona recebem a notificação e podem responder diretamente ou agendar uma visita técnica.",
        },
      ],
      ctaEyebrow: "Pronto para começar?",
      ctaTitle: "Descreva o seu projeto e receba orçamentos",
      ctaSubtitle:
        "Leva apenas dois minutos a indicar os detalhes da obra. Empresas verificadas da sua zona responderão sem compromisso.",
      ctaButton: "Enviar pedido de orçamento",
    },
  },
  fr: {
    langSwitcher: {
      ariaLabel: "Choisir la langue",
      label: "Langue",
    },
    launch: {
      desktop: "Inscription gratuite pour tous · Entreprises et particuliers, inscrivez-vous sans aucuns frais.",
      mobile: "Inscription gratuite pour tous.",
      cta: "S'inscrire gratuitement",
    },
    nav: {
      howItWorks: "Comment ça marche",
      categories: "Catégories",
      companies: "Entreprises",
      rental: "Location de Matériel",
      marketplace: "Marketplace",
      forCompanies: "Pour les entreprises",
      free: "100% Gratuit",
      contact: "Contact",
      openShop: "Ouvrir votre boutique",
      manageShop: "Gérer la boutique",
      more: "Plus",
    },
    auth: {
      login: "Connexion",
      register: "S'inscrire",
      logout: "Déconnexion",
      dashboardAdmin: "Espace Admin",
      dashboardCompany: "Espace Entreprise",
      dashboardPrivate: "Espace Particulier",
      openMenu: "Ouvrir le menu",
    },
    hero: {
      eyebrow: "La marketplace des travaux de la maison",
      titleLine1: "Trouvez le bon",
      titleLine2Before: "artisan pour ",
      titleLine2Highlight: "votre maison",
      subtitle:
        "Entreprises et artisans vérifiés pour rénovations, plomberie, électricité, dépannage et travaux du bâtiment. Recherchez près de chez vous et demandez un devis gratuit en quelques minutes.",
      searchTitle: "Trouver un Professionnel",
      searchSubtitle: "Recherchez des artisans et entreprises vérifiés près de chez vous et demandez un devis gratuit.",
      whatLabel: "Que recherchez-vous",
      whatPlaceholder: "Ex. Plombier, Électricien",
      whereLabel: "Où",
      wherePlaceholder: "Paris, Lyon",
      descLabel: "Décrivez les travaux",
      descOptional: "(facultatif)",
      descPlaceholder: "Expliquez brièvement ce qu'il faut réparer ou réaliser",
      photoLabel: "Ajouter des photos du chantier",
      photoHint: "(max 6 photos, JPG/PNG/WEBP jusqu'à 5 Mo)",
      photoUpload: "Ajouter des photos des travaux (aperçu avant envoi)",
      photoAddMore: "Ajouter une autre photo",
      photoWord: "photos",
      submitSearch: "Lancer la recherche",
      submitQuote: "Envoyer la demande de devis",
      submitting: "Envoi en cours...",
      popularCats: "Catégories les plus demandées",
      appStandbyBadge: "En attente",
      appDownloadBadge: "Télécharger",
      appTitle: "Application Mobile de Gestion",
      appStandbyNote: "Application en attente : l'inscription des nouvelles entreprises n'est pas encore active.",
      verifiedSingular: "1 artisan vérifié",
      verifiedPlural: "artisans vérifiés",
      reviewSingular: "avis",
      reviewPlural: "avis",
      companySingular: "entreprise vérifiée",
      companyPlural: "entreprises vérifiées",
      controlledProfiles: "Profils contrôlés",
    },
    cookie: {
      eyebrow: "Gestion des cookies",
      title: "Préférences de cookies",
      bodyBefore:
        "Nous utilisons des cookies techniques nécessaires au fonctionnement de la plateforme et des cookies tiers pour améliorer nos services. Consultez la ",
      privacyLink: "Politique de confidentialité",
      bodyMiddle: " et la ",
      policyLink: "Politique de cookies",
      manage: "Gérer",
      reject: "Refuser les non essentiels",
      accept: "Tout accepter",
    },
    shopPopup: {
      badge: "Gratuit",
      title: "Ouvrez votre boutique gratuitement",
      body: "Particuliers et artisans peuvent créer leur propre vitrine sur CasaLavoroPRO et vendre produits et matériaux en quelques clics.",
      cta: "Ouvrir la boutique",
      dismiss: "Pas maintenant",
      closeAria: "Fermer",
    },
    shopManager: {
      myShopTitle: "Ma boutique",
      myShopSubtitle: "Personnalisez votre vitrine publique pour vendre produits et matériaux sur CasaLavoroPRO.",
      uploadLogo: "Importer un logo",
      changeLogo: "Changer le logo",
      removeLogo: "Retirer",
      shopNameLabel: "Nom de la boutique",
      shopNamePlaceholder: "Ex. Atelier Bois & Fer",
      cityLabel: "Ville",
      cityPlaceholder: "Ex. Lyon",
      provinceLabel: "Département / Province",
      provincePlaceholder: "69",
      vendorTypeLabel: "Type de vendeur",
      vendorPrivate: "Particulier",
      vendorArtisan: "Artisan",
      bioLabel: "Bio / Description",
      bioPlaceholder: "Présentez vos produits, leur qualité et vos conditions de retrait ou d'envoi…",
      phoneLabel: "Téléphone / WhatsApp",
      emailLabel: "Email de contact",
      saveShop: "Enregistrer la boutique",
      savingShop: "Enregistrement…",
      shopSavedToast: "Boutique mise à jour.",
      shopNameError: "Saisissez un nom valide (min. 2 caractères).",
      logoInvalidError: "Format de logo invalide (JPG, PNG ou WebP).",
      publicPreview: "Voir la vitrine publique",
      previewHint: "Enregistrez votre boutique pour activer le lien public.",
      productsTitle: "Vos produits",
      productsSubtitle: "Gérez les prix, la disponibilité, les quantités et la livraison.",
      newProduct: "Nouveau produit",
      editProduct: "Modifier le produit",
      conditionField: "État",
      conditionNew: "Neuf",
      conditionUsed: "Occasion",
      quantityField: "Quantité",
      deliveryField: "Retrait / Livraison",
      deliveryPickup: "Retrait uniquement",
      deliveryShipping: "Livraison uniquement",
      deliveryBoth: "Retrait et livraison",
      statusPublished: "Publié",
      statusHidden: "Masqué",
      statusSold: "Vendu",
      markSold: "Vendu",
      relist: "Remettre en vente",
      hide: "Masquer",
      show: "Publier",
      edit: "Modifier",
      delete: "Supprimer",
      emptyProductsTitle: "Aucun produit en vente",
      emptyProductsSubtitle: "Publiez votre premier article : c'est gratuit et visible dans votre boutique et le Marketplace.",
      sellerFilterLabel: "Vendeur :",
      sellerAll: "Tous",
      sellerPrivate: "Particuliers",
      sellerArtisan: "Artisans",
      publicNotFoundTitle: "Boutique introuvable",
      publicNotFoundBody: "Cette vitrine n'existe pas ou n'est pas active actuellement.",
      backToMarketplace: "Retour au Marketplace",
      publicProductsCountSingular: "produit disponible",
      publicProductsCountPlural: "produits disponibles",
      publicEmptyProducts: "Cette boutique n'a pas encore de produits publiés.",
      contactWhatsApp: "WhatsApp",
      contactCall: "Appeler",
      contactEmail: "Email",
      visitShop: "Visiter la boutique",
      pcsShort: "pcs",
    },
    footer: {
      tagline:
        "La plateforme qui met en relation directe les particuliers et les entreprises qualifiées du bâtiment. Devis gratuits, contact direct sans commission.",
      navigation: "Navigation",
      contact: "Contact",
      hours: "Lun–Ven 9h00–18h00 · Assistance dédiée particuliers et entreprises",
      copyright: "© 2026 CasaLavoroPRO. Tous droits réservés.",
      privacy: "Confidentialité",
      terms: "Conditions d'utilisation",
      cookie: "Cookies",
      gdpr: "Droits RGPD",
      blog: "Blog",
    },
    notFound: {
      title: "Page introuvable",
      subtitle: "Le lien que vous avez suivi n'existe pas ou a été déplacé.",
      backHome: "Retour à l'accueil",
    },
    login: {
      title: "Connexion",
      subtitle: "Accédez à votre espace CasaLavoroPRO",
      subtitleDownload: "Connectez-vous avec votre compte entreprise pour télécharger l'application mobile.",
      emailLabel: "Email",
      emailPlaceholder: "vous@email.fr",
      passwordLabel: "Mot de passe",
      forgotLink: "Mot de passe oublié ?",
      forgotSent: "Si cette adresse existe, un lien de réinitialisation a été envoyé. Vérifiez vos spams.",
      forgotPlaceholder: "Votre email",
      sendLink: "Envoyer le lien",
      submit: "Se connecter",
      submitting: "Connexion…",
      noAccount: "Pas encore de compte ?",
      registerFree: "S'inscrire gratuitement",
      invalidEmail: "Veuillez saisir une adresse email valide.",
      welcomeBack: "Bon retour",
      firstLoginPassword: "Première connexion : définissez un nouveau mot de passe personnel pour continuer.",
      appCompanyOnly: "L'application mobile de gestion est réservée aux entreprises.",
    },
    register: {
      title: "Créer votre compte",
      subtitle: "Gratuit et sans engagement. Choisissez votre profil.",
      subtitleDownload: "Inscrivez-vous gratuitement en tant qu'entreprise pour télécharger l'application mobile.",
      languageLabel: "Langue / Pays",
      rolePrivate: "Je suis Particulier",
      roleCompany: "Je suis Entreprise",
      nameLabel: "Votre nom",
      nameRefSuffix: "(contact)",
      namePlaceholder: "Jean Dupont",
      freeBoxText: "Inscription gratuite, sans frais ni carte bancaire.",
      companyNameLabel: "Nom de l'entreprise",
      companyNamePlaceholder: "BâtiPro SARL",
      categoriesLabel: "Catégories d'activité",
      subcategoriesLabel: "Sous-catégories et spécialités (facultatif)",
      zonesLabel: "Zones d'intervention (séparées par virgule)",
      zonesPlaceholder: "Paris, Lyon",
      vatLabel: "N° TVA / SIRET (optionnel)",
      vatPlaceholder: "FR12345678901",
      vatNonBlockingHint: "Vérification formelle non bloquante pour l'inscription initiale.",
      descriptionLabel: "Présentation de l'entreprise",
      descriptionPlaceholder: "Activité de votre entreprise, expérience, services proposés…",
      emailLabel: "Email",
      emailPlaceholder: "vous@email.fr",
      phoneLabel: "Téléphone / WhatsApp *",
      phonePlaceholder: "+33 6 12 34 56 78",
      phoneHint: "Utilisé exclusivement pour envoyer le message de vérification du profil et les demandes d'avis sur WhatsApp. Jamais revendu à des tiers.",
      phoneRequiredError: "Veuillez saisir votre numéro de téléphone/WhatsApp pour continuer.",
      phoneInvalidError: "Veuillez saisir un numéro de téléphone valide (ex. +33 6 12 34 56 78 ou +39 340 123 4567).",
      passwordLabel: "Mot de passe (min. 8 caractères)",
      declarationText:
        "Je déclare sous ma responsabilité être le titulaire ou le représentant légal autorisé de l'entreprise enregistrée et que les informations fournies sont exactes.",
      declarationRequiredError:
        "Vous devez cocher la déclaration sur l'honneur avant de finaliser l'inscription de l'entreprise.",
      submitCompany: "Créer un Compte Entreprise Gratuit",
      submitPrivate: "S'inscrire",
      submitting: "Création…",
      planNote:
        "L'inscription est entièrement gratuite : fiche annuaire, devis, chantiers, annonces et offres d'emploi inclus. Sans abonnement ni carte bancaire.",
      hasAccount: "Vous avez déjà un compte ?",
      loginLink: "Connexion",
      emailConfirmationSent: "Compte créé ! Vérifiez votre boîte mail pour confirmer votre inscription puis connectez-vous.",
      welcomeToast: "Bienvenue sur CasaLavoroPRO",
      appCompanyOnly: "L'application mobile est réservée exclusivement aux entreprises.",
    },
    seo: {
      routes: {
        "/": {
          title: "CasaLavoroPRO — Trouvez Artisans et Professionnels du Bâtiment",
          description:
            "Plateforme gratuite pour trouver plombiers, électriciens, peintres et entreprises de rénovation sans frais de devis et en contact direct.",
        },
        "/aziende": {
          title: "Annuaire Artisans et Entreprises | CasaLavoroPRO",
          description: "Recherchez artisans et professionnels près de chez vous avec mise en relation gratuite.",
        },
        "/noleggio": {
          title: "Location de Matériel et Engins de Chantier | CasaLavoroPRO",
          description: "Trouvez du matériel BTP, échafaudages et engins à louer auprès d'entreprises locales.",
        },
        "/marketplace": {
          title: "Annonces Matériel d'Occasion et Outillage | CasaLavoroPRO",
          description: "Consultez les annonces locales d'outillage et matériel d'occasion sur CasaLavoroPRO.",
        },
        "/ristrutturazioni": {
          title: "Rénovation Maison : Contact Direct | CasaLavoroPRO",
          description: "Contactez directement des entreprises pour vos travaux de rénovation, salle de bain ou cuisine.",
        },
        "/prezzi": {
          title: "Plateforme 100% Gratuite | CasaLavoroPRO",
          description: "CasaLavoroPRO est gratuite : aucuns frais de devis ni crédits.",
        },
        "/gratuito": {
          title: "Plateforme 100% Gratuite | CasaLavoroPRO",
          description: "Inscription gratuite sans frais ni carte bancaire.",
        },
        "/blog": {
          title: "Guides Travaux, Rénovation et Énergie | CasaLavoroPRO",
          description: "Guides pratiques sur les rénovations, le chauffage, la performance énergétique et l'outillage.",
        },
        "/registrati": {
          title: "Inscription Gratuite — Particuliers et Entreprises | CasaLavoroPRO",
          description: "Créez gratuitement votre compte particulier ou entreprise sur CasaLavoroPRO.",
        },
        "/categorie": {
          title: "Catégories de Services et Artisans | CasaLavoroPRO",
          description: "Découvrez toutes les catégories d'artisans, techniciens et entreprises du bâtiment sur CasaLavoroPRO.",
        },
        "/negozio": {
          title: "Boutique et Vitrine Produits | CasaLavoroPRO",
          description: "Découvrez la boutique du vendeur, ses outils et matériaux disponibles sur CasaLavoroPRO.",
        },
        "/login": {
          title: "Connexion à votre Compte | CasaLavoroPRO",
          description: "Accédez à votre espace particulier ou entreprise sur CasaLavoroPRO.",
        },
      },
    },
    common: {
      verifiedBadge: "Vérifiée",
      verifiedCompanyTitle: "Entreprise vérifiée",
      homeServicesFallback: "Services pour la maison",
      italyFallback: "France",
      loading: "Chargement…",
      newLabel: "Nouvelle",
    },
    categories: {
      service: {
        "Edilizia & Muratura": "Maçonnerie & Gros œuvre",
        "Idraulica & Termoidraulica": "Plomberie & Chauffage",
        "Elettricità & Fotovoltaico": "Électricité & Photovoltaïque",
        "Pittura, Cartongesso & Finiture": "Peinture, Plâtrerie & Finitions",
        "Serramenti, Infissi & Fabbro": "Menuiserie, Fenêtres & Serrurerie",
        "Pavimenti & Rivestimenti": "Sols & Carrelage",
        "Giardinaggio & Esterni": "Jardinage & Extérieurs",
        "Pulizie, Sanificazioni & Sgomberi": "Nettoyage & Débarras",
        "Traslochi & Trasporti": "Déménagement & Transport",
        "Tecnici & Pratiche Edilizie": "Maîtrise d'œuvre & Permis",
        "Corsi di formazione": "Formations",
      },
      annunci: {
        Edilizia: "Construction & BTP",
        Movimentazione: "Manutention & Levage",
        Giardinaggio: "Jardinage",
        "Climatizzazione ed eventi": "Climatisation & Événements",
        "Illuminazione e generatori": "Éclairage & Groupes électrogènes",
        Pulizia: "Nettoyage",
        Autonoleggio: "Location de véhicules",
        "Vendita & Usato": "Vente & Occasion",
      },
    },
    locationPicker: {
      searchPlaceholder: "Rechercher une adresse ou une ville",
      useMyLocation: "Utiliser ma position",
      myLocationLabel: "Ma position",
      removeLocationAria: "Supprimer la position",
      geoUnsupportedError: "La géolocalisation n'est pas prise en charge par ce navigateur",
      geoDeniedError: "Position indisponible : veuillez autoriser la géolocalisation dans votre navigateur",
    },
    howItWorks: {
      eyebrow: "Comment ça marche",
      title: "De votre demande au chantier, en quatre étapes",
      steps: [
        {
          n: "01",
          title: "Pour les Particuliers",
          desc: "Décrivez votre besoin en précisant votre ville et le corps de métier. Recevez jusqu'à 5 devis transparents des meilleures entreprises locales.",
          badge: "100% Gratuit",
          id: "come-funziona-step-1",
        },
        {
          n: "02",
          title: "Pour les Entreprises",
          desc: "Créez votre profil professionnel, ajoutez vos certifications et réalisations. Recevez des demandes qualifiées de clients proches de chez vous.",
          badge: "Nouveaux Clients",
          id: "come-funziona-step-2",
        },
        {
          n: "03",
          title: "Un point de contact unique",
          desc: "CasaLavoroPRO centralise messagerie, vérifications et devis sur une plateforme claire, sans frais cachés ni commissions sur les travaux.",
          badge: "Simple & Direct",
          id: "come-funziona-step-3",
        },
        {
          n: "04",
          title: "Sécurité & Fiabilité",
          desc: "Les entreprises vérifiées font l'objet d'un contrôle administratif et reçoivent des avis authentiques après travaux réalisés.",
          badge: "Entreprises Vérifiées",
          id: "come-funziona-step-4",
        },
      ],
    },
    categoryGrid: {
      eyebrow: "Catégories",
      title: "Chaque projet mérite son spécialiste",
      requestQuote: "Demander un devis",
      companySingular: "entreprise",
      companyPlural: "entreprises",
      activeCompanySingular: "entreprise active inscrite",
      activeCompanyPlural: "entreprises actives inscrites",
      otherCategoriesPrefix: "· dont",
      otherCategoriesSuffix: "avec catégories générales ou à mettre à jour",
      browseAll: "Parcourir toutes les entreprises",
    },
    featuredAziende: {
      eyebrow: "Professionnels",
      title: "Artisans et entreprises actifs",
      subtitle: "Entreprises locales disponibles pour vos devis et travaux de l'habitat.",
      viewAll: "Voir toutes les entreprises",
      empty: "Aucune entreprise publiée pour le moment.",
      registerCompany: "Inscrire votre entreprise",
      viewCard: "Fiche",
    },
    faq: {
      eyebrow: "FAQ",
      title: "Questions fréquentes",
      items: [
        {
          q: "Combien coûte une demande de devis pour un particulier ?",
          a: "Rien du tout. Décrire votre projet, recevoir jusqu'à 5 devis et comparer les entreprises est 100% gratuit et sans engagement, sans aucune commission.",
        },
        {
          q: "Comment les entreprises sont-elles vérifiées ?",
          a: "Chaque entreprise transmet ses justificatifs légaux et fiscaux ; notre équipe les vérifie avant d'attribuer le badge Entreprise vérifiée.",
        },
        {
          q: "En combien de temps reçoit-on les réponses ?",
          a: "Les artisans de votre secteur sont notifiés immédiatement. La plupart des premiers devis arrivent sous 24 à 48 heures.",
        },
        {
          q: "Où CasaLavoroPRO est-il disponible ?",
          a: "La recherche couvre les villes et régions en France, Italie, Espagne, Portugal, Allemagne et à l'international.",
        },
        {
          q: "L'inscription et l'utilisation sont-elles gratuites pour les pros ?",
          a: "Oui. CasaLavoroPRO est 100% gratuit pour particuliers et professionnels : fiche annuaire, demandes illimitées, gestion de chantiers, annonces location/occasion et offres d'emploi inclus sans abonnement.",
        },
      ],
    },
    directory: {
      eyebrow: "Annuaire",
      title: "Artisans et entreprises du bâtiment",
      searchPlaceholder: "Rechercher par nom ou métier",
      zonePlaceholder: "Zone : ville ou département",
      categoryPlaceholder: "Catégorie",
      allCategories: "Toutes les catégories",
      subcategoryPlaceholder: "Sous-catégorie",
      allSubcategories: "Toutes les sous-catégories",
      filterButton: "Filtrer",
      verifiedOnly: "Vérifiées uniquement",
      emergencies247: "Urgences 24/7",
      nearbyPlaceholder: "Rechercher une adresse pour trouver des pros proches",
      radiusPrefix: "Rayon",
      sortedByDistance: "Entreprises triées par distance",
      enableLocationHint: "Activez la position pour voir les distances et trier par proximité",
      loading: "Chargement des entreprises…",
      emptyTitle: "Aucune entreprise trouvée",
      emptyRadiusHint: "Aucune entreprise dans le rayon choisi : élargissez le rayon ou retirez des filtres.",
      emptyDefaultHint: "Essayez de retirer quelques filtres ou d'élargir votre zone de recherche.",
      foundSingular: "entreprise trouvée",
      foundPlural: "entreprises trouvées",
      sortedSuffix: "· triées par distance",
      viewGrid: "Grille",
      viewMap: "Carte",
      mapHint: "Cliquez sur un repère pour ouvrir la fiche entreprise. Carte OpenStreetMap.",
      emergenciesBadge: "Urgences",
      viewProfile: "Voir le profil",
    },
    annunciPage: {
      noleggio: {
        eyebrow: "Location de Matériel",
        title: "Engins et outillage à louer",
        text: "Catalogue à jour : matériel professionnel vérifié, location à la journée ou à l'heure et tarifs transparents.",
        empty: "Aucun matériel disponible avec les filtres sélectionnés.",
      },
      usato: {
        eyebrow: "Marketplace",
        title: "Matériel neuf et équipement d'occasion",
        text: "Catalogue à jour : matériaux neufs, outillage et engins professionnels vendus par des pros vérifiés.",
        empty: "Aucun article ne correspond à ces filtres dans la marketplace.",
      },
      conditionLabel: "État :",
      conditionAll: "Tous (Neuf & Occasion)",
      conditionNew: "Neuf uniquement",
      conditionUsed: "Occasion uniquement",
      searchPlaceholder: "Rechercher produit, modèle ou marque",
      zonePlaceholder: "Ville / zone",
      allCategories: "Toutes les catégories",
      priceMin: "Min",
      priceMax: "Max",
      subcategoryPlaceholder: "Sous-catégorie",
      detailPlaceholder: "Détail sous-catégorie",
      allSubcategories: "Toutes les sous-catégories",
      allTypes: "Tous les types",
      filterButton: "Filtrer",
      resetFilters: "Réinitialiser",
      reloadTooltip: "Actualiser le catalogue",
      reloadButton: "Actualiser",
      switchToMarketplace: "Aller à la Marketplace",
      switchToRental: "Aller à la Location Matériel",
      loadingText: "Chargement des annonces…",
      emptyHint: "Essayez une autre catégorie ou réinitialisez les filtres.",
      showAllAds: "Afficher toutes les annonces",
      availableSingular: "équipement disponible",
      availablePlural: "équipements disponibles",
      forCategoryPrefix: "pour",
      loadMore: "Charger plus d'annonces",
      loadingMore: "Chargement…",
      savedToast: "Ajouté aux favoris.",
    },
    ristrutturazioni: {
      breadcrumbCurrent: "Rénovation maison",
      badge: "Guide et Service Rénovation",
      heroTitle: "Rénovation maison : trouvez des artisans et demandez un devis",
      heroSubtitle:
        "Vous souhaitez refaire la salle de bain, rénover la cuisine ou planifier la rénovation complète d'un appartement ? Décrivez vos travaux sur CasaLavoroPRO et comparez les devis directs d'artisans locaux qualifiés.",
      heroCta: "Demander un devis gratuit",
      trustVerified: "Entreprises contrôlées",
      trustFree: "Demande 100% gratuite pour particuliers",
      trustLocal: "Artisans actifs près de chez vous",
      howEyebrow: "Démarche transparente",
      howTitle: "Comment demander un devis de rénovation",
      howSubtitle:
        "Quatre étapes simples pour exposer votre projet et recevoir des devis comparables sans intermédiaires payants.",
      steps: [
        {
          step: "01",
          title: "Choisissez les travaux et le secteur",
          desc: "Précisez s'il s'agit d'une rénovation complète ou d'un chantier ciblé (salle de bain, cuisine, sols, réseaux) et indiquez votre commune.",
        },
        {
          step: "02",
          title: "Décrivez simplement votre besoin",
          desc: "Pas besoin de jargon technique : indiquez les pièces concernées, les défauts éventuels (fuites, humidité) et vos délais souhaités.",
        },
        {
          step: "03",
          title: "Votre demande est transmise localement",
          desc: "Les artisans et entreprises de votre zone actifs dans cette spécialité reçoivent votre demande sans frais de mise en relation.",
        },
        {
          step: "04",
          title: "Comparez les propositions librement",
          desc: "Les professionnels intéressés étudient le chantier, peuvent proposer une visite technique et établissent un devis détaillé.",
        },
      ],
      typesEyebrow: "Domaines couverts",
      typesTitle: "Principaux travaux de rénovation pris en charge",
      typesSubtitle:
        "Les corps de métier disponibles sur CasaLavoroPRO pour recevoir des devis directs d'entreprises spécialisées.",
      typeCta: "Demander pour cette catégorie",
      types: [
        {
          title: "Rénovation complète maison ou appartement",
          desc: "Travaux coordonnés : réagencement des pièces, réfection électricité et plomberie, chauffage, revêtements de sol, plâtrerie et menuiseries.",
          categoria: "Ristrutturazione Casa",
          tag: "Complète",
        },
        {
          title: "Réfection de salle de bain",
          desc: "Dépose de l'ancien carrelage, plomberie encastrée, étanchéité sous carrelage, pose faïence, douche à l'italienne ou baignoire et sanitaires.",
          categoria: "Idraulica",
          tag: "Salle de bain",
        },
        {
          title: "Rénovation de cuisine",
          desc: "Adaptation des circuits électriques pour l'électroménager, arrivées d'eau et évacuations, crédence et raccordement hotte.",
          categoria: "Ristrutturazioni",
          tag: "Cuisine",
        },
        {
          title: "Sols et revêtements",
          desc: "Pose de grès cérame, parquet massif ou stratifié, résines et pierre naturelle, ragréage des chapes et pose de plinthes.",
          categoria: "Ristrutturazioni",
          tag: "Sols",
        },
        {
          title: "Peinture et travaux de plâtrerie",
          desc: "Rebouchage fissures, enduit de lissage, peinture intérieure et traitements anti-humidité. Cloisons placo, doublages isolants et faux plafonds.",
          categoria: "Imbiancatura",
          tag: "Finitions",
        },
        {
          title: "Plomberie, chauffage et climatisation",
          desc: "Installation ou remplacement de pompes à chaleur, chaudières à condensation, planchers chauffants, climatisations split et mise en conformité.",
          categoria: "Termoidraulica",
          tag: "Équipements",
        },
        {
          title: "Installation électrique et éclairage",
          desc: "Mise aux normes tableau électrique, tirage de gaines encastrées, ajout de prises et points lumineux avec attestation de conformité.",
          categoria: "Elettricità",
          tag: "Électricité",
        },
        {
          title: "Fenêtres, menuiseries et moustiquaires",
          desc: "Remplacement de fenêtres PVC, bois ou aluminium à rupture de pont thermique pour améliorer l'isolation thermique et acoustique.",
          categoria: "Zanzariere",
          tag: "Menuiseries",
        },
      ],
      prepEyebrow: "Guide particulier",
      prepTitle: "Comment préparer un descriptif de travaux utile",
      prepSubtitle:
        "Quelques repères concrets suffisent aux artisans pour évaluer la faisabilité et chiffrer justement votre projet :",
      prepItems: [
        {
          title: "Pièces et surface indicative",
          desc: "Précisez la zone concernée (salle de bain, cuisine, séjour ou logement entier) et la surface approximative en m².",
        },
        {
          title: "État existant et anomalies",
          desc: "Signalez brièvement l'état actuel : ancienneté, canalisations vétustes, traces d'humidité ou carrelage décollé.",
        },
        {
          title: "Prestations et fournitures",
          desc: "Indiquez si vous fournissez les équipements (sanitaires, carrelage, parquet) ou si l'entreprise gère l'approvisionnement complet.",
        },
        {
          title: "Accessibilité et calendrier",
          desc: "Précisez l'étage, la présence d'un ascenseur pour les matériaux et la période idéale de démarrage.",
        },
      ],
      costEyebrow: "Budget chantier",
      costTitle: "De quoi dépend le coût d'une rénovation ?",
      costSubtitle:
        "Méfiez-vous des barèmes forfaitaires au m² : chaque bien possède des contraintes techniques propres.",
      costIntro: "Les devis varient principalement selon des critères objectifs :",
      costBullets: [
        {
          lead: "Démolition et évacuation :",
          text: "dépose de cloisons ou sols existants et mise en déchetterie agréée.",
        },
        {
          lead: "État des réseaux :",
          text: "mise en sécurité partielle ou réfection complète de l'électricité et de la plomberie.",
        },
        {
          lead: "Gamme des matériaux :",
          text: "finitions standard versus grands formats, pierre naturelle ou parquets massifs.",
        },
        {
          lead: "Logistique d'accès :",
          text: "stationnement, étages élevés, monte-charge ou zones à accès réglementé.",
        },
        {
          lead: "Démarches administratives :",
          text: "déclaration préalable ou maîtrise d'œuvre selon la nature des travaux.",
        },
      ],
      costFreeTitle: "La demande sur CasaLavoroPRO est gratuite :",
      costFreeBody:
        "la plateforme ne prélève aucune commission sur les devis. Le prix final est convenu directement avec l'artisan après visite ou étude précise.",
      permitsEyebrow: "Cadre réglementaire",
      permitsTitle: "Autorisations d'urbanisme et aides",
      permitsSubtitle:
        "Repères essentiels concernant les démarches en mairie et les dispositifs d'aide à la rénovation énergétique.",
      permitsBoxTitle: "Autorisations de travaux",
      permitsIntro: "Selon le code de l'urbanisme local :",
      permitsItems: [
        {
          lead: "Travaux sans formalité :",
          text: "entretien courant intérieur (peinture, changement de carrelage ou sanitaires à l'identique) sans modification d'aspect extérieur.",
        },
        {
          lead: "Déclaration préalable :",
          text: "nécessaire dès modification de l'aspect extérieur (fenêtres différentes, façade) ou certains aménagements.",
        },
        {
          lead: "Permis de construire :",
          text: "obligatoire pour les extensions importantes, modifications structurelles majeures ou changements de destination.",
        },
      ],
      deductionsBoxTitle: "Aides à la rénovation énergétique",
      deductionsIntro:
        "Renseignez-vous sur les dispositifs nationaux et locaux pour l'isolation, les pompes à chaleur et le remplacement des menuiseries.",
      deductionsBullets: [
        "Conservez devis signés, factures détaillées et justificatifs bancaires.",
        "Vérifiez les certifications requises pour les travaux de performance énergétique.",
        "Consultez le service urbanisme de votre mairie avant d'engager les travaux.",
      ],
      deductionsLink: "Découvrir nos guides pratiques travaux",
      permitsDisclaimer:
        "Note : les règles varient selon les communes et les pays. Cette rubrique est informative et ne remplace pas l'avis d'un professionnel du bâtiment.",
      faqBadge: "Réponses rapides",
      faqTitle: "Questions Fréquentes sur la Rénovation",
      faqs: [
        {
          q: "Comment demander un devis de rénovation sur CasaLavoroPRO ?",
          a: "Ouvrez la page 'Nouvelle demande', sélectionnez la catégorie, indiquez votre ville et décrivez votre besoin. Votre demande est envoyée aux artisans proches.",
        },
        {
          q: "Quelles précisions inclure dans la demande ?",
          a: "Les pièces à rénover, la surface approximative, l'état actuel du bien et votre calendrier souhaité.",
        },
        {
          q: "Puis-je demander un devis uniquement pour une salle de bain ou une cuisine ?",
          a: "Oui, tout à fait. Les demandes fonctionnent aussi bien pour des travaux ciblés que pour une rénovation complète.",
        },
        {
          q: "Combien coûte une rénovation ?",
          a: "Le tarif dépend de la surface, de la démolition, des réseaux techniques et du niveau de finition choisi.",
        },
        {
          q: "Faut-il toujours une autorisation de la mairie ?",
          a: "Non pour l'entretien intérieur courant, mais toute modification de façade ou de structure requiert des démarches préalables.",
        },
        {
          q: "La demande de devis est-elle gratuite ?",
          a: "Oui. Pour les particuliers, l'inscription et l'envoi de demandes sont 100% gratuits et sans engagement.",
        },
        {
          q: "Que se passe-t-il après l'envoi de la demande ?",
          a: "Les artisans qualifiés de votre secteur sont avertis et vous répondent directement pour affiner l'estimation ou fixer une visite.",
        },
      ],
      ctaEyebrow: "Prêt à démarrer ?",
      ctaTitle: "Décrivez votre projet et recevez des devis",
      ctaSubtitle:
        "Deux minutes suffisent pour détailler vos travaux. Les entreprises vérifiées de votre secteur vous répondent sans engagement.",
      ctaButton: "Envoyer ma demande de devis",
    },
  },
  de: {
    langSwitcher: {
      ariaLabel: "Sprache wählen",
      label: "Sprache",
    },
    launch: {
      desktop: "Kostenlose Registrierung für alle · Betriebe und Privatkunden melden sich ohne Gebühren an.",
      mobile: "Kostenlose Registrierung für alle.",
      cta: "Kostenlos registrieren",
    },
    nav: {
      howItWorks: "So funktioniert's",
      categories: "Kategorien",
      companies: "Betriebe",
      rental: "Geräteverleih",
      marketplace: "Marktplatz",
      forCompanies: "Für Betriebe",
      free: "100% Kostenlos",
      contact: "Kontakt",
      openShop: "Eigenen Shop öffnen",
      manageShop: "Shop verwalten",
      more: "Mehr",
    },
    auth: {
      login: "Anmelden",
      register: "Registrieren",
      logout: "Abmelden",
      dashboardAdmin: "Admin-Bereich",
      dashboardCompany: "Firmenbereich",
      dashboardPrivate: "Privatbereich",
      openMenu: "Menü öffnen",
    },
    hero: {
      eyebrow: "Der Marktplatz für Handwerk & Haus",
      titleLine1: "Finden Sie den richtigen",
      titleLine2Before: "Handwerker für ",
      titleLine2Highlight: "Ihr Zuhause",
      subtitle:
        "Geprüfte Handwerker und Fachbetriebe für Renovierung, Sanitär, Elektrik, Reparaturen und Bauarbeiten. Suchen Sie vor Ort und fordern Sie in wenigen Minuten ein kostenloses Angebot an.",
      searchTitle: "Fachbetrieb finden",
      searchSubtitle: "Finden Sie geprüfte Handwerker in Ihrer Nähe und fordern Sie ein kostenloses Angebot an.",
      whatLabel: "Was suchen Sie",
      whatPlaceholder: "z. B. Klempner, Elektriker",
      whereLabel: "Wo",
      wherePlaceholder: "München, Berlin",
      descLabel: "Auftrag beschreiben",
      descOptional: "(optional)",
      descPlaceholder: "Beschreiben Sie kurz, was repariert oder gebaut werden soll",
      photoLabel: "Fotos hochladen",
      photoHint: "(max. 6 Fotos, JPG/PNG/WEBP bis 5 MB)",
      photoUpload: "Fotos vom Projekt hochladen (Vorschau vor dem Senden)",
      photoAddMore: "Weiteres Foto hinzufügen",
      photoWord: "Fotos",
      submitSearch: "Suche starten",
      submitQuote: "Angebotsanfrage senden",
      submitting: "Anfrage wird gesendet...",
      popularCats: "Beliebte Kategorien",
      appStandbyBadge: "Bereitschaft",
      appDownloadBadge: "Jetzt laden",
      appTitle: "Mobile Management-App",
      appStandbyNote: "App im Standby-Modus: Registrierungen neuer Betriebe sind noch nicht aktiv.",
      verifiedSingular: "1 geprüfter Betrieb",
      verifiedPlural: "geprüfte Betriebe",
      reviewSingular: "Bewertung",
      reviewPlural: "Bewertungen",
      companySingular: "geprüftes Unternehmen",
      companyPlural: "geprüfte Unternehmen",
      controlledProfiles: "Geprüfte Profile",
    },
    cookie: {
      eyebrow: "Cookie-Hinweis",
      title: "Cookie-Einstellungen",
      bodyBefore:
        "Wir verwenden technisch notwendige Cookies für den Betrieb der Plattform sowie Cookies von Drittanbietern zur Verbesserung unserer Dienste. Lesen Sie unsere ",
      privacyLink: "Datenschutzerklärung",
      bodyMiddle: " und die ",
      policyLink: "Cookie-Richtlinie",
      manage: "Verwalten",
      reject: "Nicht notwendige ablehnen",
      accept: "Alle akzeptieren",
    },
    shopPopup: {
      badge: "Kostenlos",
      title: "Eröffnen Sie Ihren kostenlosen Shop",
      body: "Privatpersonen und Handwerker können auf CasaLavoroPRO ihr eigenes Schaufenster erstellen und Produkte sowie Materialien mit wenigen Klicks verkaufen.",
      cta: "Shop eröffnen",
      dismiss: "Nicht jetzt",
      closeAria: "Schließen",
    },
    shopManager: {
      myShopTitle: "Mein Shop",
      myShopSubtitle: "Gestalten Sie Ihr öffentliches Schaufenster für Produkte und Materialien auf CasaLavoroPRO.",
      uploadLogo: "Logo hochladen",
      changeLogo: "Logo ändern",
      removeLogo: "Entfernen",
      shopNameLabel: "Shop-Name",
      shopNamePlaceholder: "z. B. Werkstatt Holz & Eisen",
      cityLabel: "Stadt",
      cityPlaceholder: "z. B. München",
      provinceLabel: "Region / Provinz",
      provincePlaceholder: "BY",
      vendorTypeLabel: "Verkäufertyp",
      vendorPrivate: "Privat",
      vendorArtisan: "Handwerker",
      bioLabel: "Bio / Beschreibung",
      bioPlaceholder: "Beschreiben Sie Ihr Angebot, Qualität und Abhol- oder Versandbedingungen…",
      phoneLabel: "Telefon / WhatsApp",
      emailLabel: "Kontakt-E-Mail",
      saveShop: "Shop speichern",
      savingShop: "Speichern…",
      shopSavedToast: "Shop aktualisiert.",
      shopNameError: "Bitte einen gültigen Shop-Namen eingeben (mind. 2 Zeichen).",
      logoInvalidError: "Ungültiges Logoformat (JPG, PNG oder WebP).",
      publicPreview: "Öffentlichen Shop ansehen",
      previewHint: "Speichern Sie Ihren Shop, um den öffentlichen Link zu aktivieren.",
      productsTitle: "Ihre Produkte",
      productsSubtitle: "Verwalten Sie Preise, Verfügbarkeit, Menge und Versand.",
      newProduct: "Neues Produkt",
      editProduct: "Produkt bearbeiten",
      conditionField: "Zustand",
      conditionNew: "Neu",
      conditionUsed: "Gebraucht",
      quantityField: "Menge",
      deliveryField: "Abholung / Versand",
      deliveryPickup: "Nur Abholung",
      deliveryShipping: "Nur Versand",
      deliveryBoth: "Abholung & Versand",
      statusPublished: "Veröffentlicht",
      statusHidden: "Verborgen",
      statusSold: "Verkauft",
      markSold: "Verkauft",
      relist: "Wieder einstellen",
      hide: "Verbergen",
      show: "Veröffentlichen",
      edit: "Bearbeiten",
      delete: "Löschen",
      emptyProductsTitle: "Keine Produkte eingestellt",
      emptyProductsSubtitle: "Stellen Sie Ihren ersten Artikel ein: kostenlos sichtbar in Ihrem Shop und im Marketplace.",
      sellerFilterLabel: "Verkäufer:",
      sellerAll: "Alle",
      sellerPrivate: "Privat",
      sellerArtisan: "Handwerker",
      publicNotFoundTitle: "Shop nicht gefunden",
      publicNotFoundBody: "Dieses Schaufenster existiert nicht oder ist derzeit nicht aktiv.",
      backToMarketplace: "Zurück zum Marketplace",
      publicProductsCountSingular: "Produkt verfügbar",
      publicProductsCountPlural: "Produkte verfügbar",
      publicEmptyProducts: "Dieser Shop hat noch keine veröffentlichten Produkte.",
      contactWhatsApp: "WhatsApp",
      contactCall: "Anrufen",
      contactEmail: "E-Mail",
      visitShop: "Shop besuchen",
      pcsShort: "Stk",
    },
    footer: {
      tagline:
        "Die Plattform für direkten Kontakt zwischen Privatkunden und qualifizierten Handwerksbetrieben. Kostenlose Angebote ohne Provision.",
      navigation: "Navigation",
      contact: "Kontakt",
      hours: "Mo–Fr 9:00–18:00 · Persönlicher Support für Privatkunden und Betriebe",
      copyright: "© 2026 CasaLavoroPRO. Alle Rechte vorbehalten.",
      privacy: "Datenschutz",
      terms: "Nutzungsbedingungen",
      cookie: "Cookies",
      gdpr: "DSGVO-Rechte",
      blog: "Blog",
    },
    notFound: {
      title: "Seite nicht gefunden",
      subtitle: "Der aufgerufene Link existiert nicht oder wurde verschoben.",
      backHome: "Zur Startseite",
    },
    login: {
      title: "Anmelden",
      subtitle: "Melden Sie sich bei CasaLavoroPRO an",
      subtitleDownload: "Melden Sie sich mit Ihrem Firmenkonto an, um die Mobile Management-App herunterzuladen.",
      emailLabel: "E-Mail",
      emailPlaceholder: "sie@email.de",
      passwordLabel: "Passwort",
      forgotLink: "Passwort vergessen?",
      forgotSent: "Falls die E-Mail existiert, haben wir einen Link zum Zurücksetzen gesendet. Prüfen Sie auch den Spam-Ordner.",
      forgotPlaceholder: "Ihre E-Mail",
      sendLink: "Link senden",
      submit: "Anmelden",
      submitting: "Anmeldung…",
      noAccount: "Noch kein Konto?",
      registerFree: "Kostenlos registrieren",
      invalidEmail: "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
      welcomeBack: "Willkommen zurück",
      firstLoginPassword: "Erste Anmeldung: Bitte legen Sie ein neues persönliches Passwort fest.",
      appCompanyOnly: "Die Mobile Management-App ist ausschließlich für Unternehmen bestimmt.",
    },
    register: {
      title: "Konto erstellen",
      subtitle: "Kostenlos und unverbindlich. Wählen Sie Ihr Profil.",
      subtitleDownload: "Registrieren Sie sich kostenlos als Betrieb für den App-Download.",
      languageLabel: "Sprache / Land",
      rolePrivate: "Privatkunde",
      roleCompany: "Unternehmen / Handwerker",
      nameLabel: "Ihr Name",
      nameRefSuffix: "(Ansprechpartner)",
      namePlaceholder: "Max Mustermann",
      freeBoxText: "Kostenlose Registrierung, ohne Gebühren und ohne Kreditkarte.",
      companyNameLabel: "Firmenname",
      companyNamePlaceholder: "Bau & Handwerk GmbH",
      categoriesLabel: "Arbeitsbereiche",
      subcategoriesLabel: "Unterkategorien & Spezialgebiete (optional)",
      zonesLabel: "Einsatzgebiete (kommagetrennt)",
      zonesPlaceholder: "München, Augsburg",
      vatLabel: "USt-IdNr. / Steuernr. (optional)",
      vatPlaceholder: "DE123456789",
      vatNonBlockingHint: "Formale Prüfung: blockiert die Erstregistrierung nicht.",
      descriptionLabel: "Unternehmensbeschreibung",
      descriptionPlaceholder: "Leistungen, Erfahrung und Fachgebiete Ihres Betriebs…",
      emailLabel: "E-Mail",
      emailPlaceholder: "sie@email.de",
      phoneLabel: "Telefon / WhatsApp *",
      phonePlaceholder: "+49 170 1234567",
      phoneHint: "Wird ausschließlich für die Profilbestätigung und Bewertungsanfragen per WhatsApp verwendet. Keine Weitergabe an Dritte.",
      phoneRequiredError: "Bitte geben Sie Ihre Telefon-/WhatsApp-Nummer ein, um fortzufahren.",
      phoneInvalidError: "Bitte geben Sie eine gültige Telefonnummer ein (z. B. +49 170 1234567 oder +39 340 123 4567).",
      passwordLabel: "Passwort (mind. 8 Zeichen)",
      declarationText:
        "Ich erkläre eigenverantwortlich, Inhaber oder bevollmächtigter gesetzlicher Vertreter des eingetragenen Unternehmens zu sein und dass alle gemachten Angaben wahrheitsgemäß sind.",
      declarationRequiredError:
        "Bitte bestätigen Sie die Eigenverantwortungserklärung, um die Firmenregistrierung abzuschließen.",
      submitCompany: "Kostenloses Firmenkonto erstellen",
      submitPrivate: "Registrieren",
      submitting: "Wird erstellt…",
      planNote:
        "Die Anmeldung ist komplett kostenlos: Verzeichnisprofil, Angebote, Baustellen, Anzeigen und Stellenangebote inklusive. Kein Abo, keine Kreditkarte.",
      hasAccount: "Sie haben bereits ein Konto?",
      loginLink: "Anmelden",
      emailConfirmationSent: "Konto erstellt! Bestätigen Sie Ihre E-Mail-Adresse und melden Sie sich an.",
      welcomeToast: "Willkommen bei CasaLavoroPRO",
      appCompanyOnly: "Die Mobile Management-App ist nur für Unternehmen verfügbar.",
    },
    seo: {
      routes: {
        "/": {
          title: "CasaLavoroPRO — Handwerker & Fachbetriebe direkt finden",
          description:
            "Kostenlose Plattform für Klempner, Elektriker, Maler und Bauunternehmen ohne Angebotsgebühren und mit direktem Kontakt.",
        },
        "/aziende": {
          title: "Verzeichnis für Handwerker & Betriebe | CasaLavoroPRO",
          description: "Finden Sie geprüfte Handwerker und Bauunternehmen vor Ort mit kostenlosem Direktkontakt.",
        },
        "/noleggio": {
          title: "Baumaschinen- & Geräteverleih | CasaLavoroPRO",
          description: "Mieten Sie Baugeräte, Gerüste und Maschinen direkt von lokalen Betrieben.",
        },
        "/marketplace": {
          title: "Kleinanzeigen für Gebrauchtwerkzeug & Material | CasaLavoroPRO",
          description: "Entdecken Sie lokale Angebote für gebrauchte Werkzeuge und Baustoffe.",
        },
        "/ristrutturazioni": {
          title: "Haussanierung & Renovierung: Direkter Kontakt | CasaLavoroPRO",
          description: "Finden Sie Fachbetriebe für Bad, Küche, Heizung und Komplettsanierung.",
        },
        "/prezzi": {
          title: "100% Kostenlose Plattform | CasaLavoroPRO",
          description: "CasaLavoroPRO ist kostenlos: keine Angebotsgebühren und keine Credits.",
        },
        "/gratuito": {
          title: "100% Kostenlose Plattform | CasaLavoroPRO",
          description: "Kostenlose Registrierung ohne Gebühren und ohne Kreditkarte.",
        },
        "/blog": {
          title: "Ratgeber Bauen, Sanieren & Energie | CasaLavoroPRO",
          description: "Praxistipps zu Renovierung, Heiztechnik, Energieeffizienz und Werkzeugen.",
        },
        "/registrati": {
          title: "Kostenlos registrieren — Privat & Betriebe | CasaLavoroPRO",
          description: "Erstellen Sie Ihr kostenloses Privat- oder Firmenkonto auf CasaLavoroPRO.",
        },
        "/categorie": {
          title: "Kategorien für Handwerker & Services | CasaLavoroPRO",
          description: "Entdecken Sie alle Kategorien für Handwerker, Techniker und Bauunternehmen auf CasaLavoroPRO.",
        },
        "/negozio": {
          title: "Shop & Produktvitrine | CasaLavoroPRO",
          description: "Entdecken Sie den Shop des Verkäufers sowie verfügbare Werkzeuge und Materialien auf CasaLavoroPRO.",
        },
        "/login": {
          title: "Anmelden | CasaLavoroPRO",
          description: "Melden Sie sich in Ihrem Konto bei CasaLavoroPRO an.",
        },
      },
    },
    common: {
      verifiedBadge: "Geprüft",
      verifiedCompanyTitle: "Geprüfter Betrieb",
      homeServicesFallback: "Haus- & Handwerksservices",
      italyFallback: "Deutschland",
      loading: "Wird geladen…",
      newLabel: "Neu",
    },
    categories: {
      service: {
        "Edilizia & Muratura": "Bau & Mauerwerk",
        "Idraulica & Termoidraulica": "Sanitär & Heizungstechnik",
        "Elettricità & Fotovoltaico": "Elektrik & Photovoltaik",
        "Pittura, Cartongesso & Finiture": "Malerarbeiten & Trockenbau",
        "Serramenti, Infissi & Fabbro": "Fenster, Türen & Schlosserei",
        "Pavimenti & Rivestimenti": "Bodenbeläge & Fliesen",
        "Giardinaggio & Esterni": "Garten- & Außenanlagen",
        "Pulizie, Sanificazioni & Sgomberi": "Reinigung & Entrümpelung",
        "Traslochi & Trasporti": "Umzüge & Transport",
        "Tecnici & Pratiche Edilizie": "Bauplanung & Genehmigungen",
        "Corsi di formazione": "Weiterbildungen & Kurse",
      },
      annunci: {
        Edilizia: "Bauwesen",
        Movimentazione: "Hebe- & Fördertechnik",
        Giardinaggio: "Gartenbau",
        "Climatizzazione ed eventi": "Klima- & Eventtechnik",
        "Illuminazione e generatori": "Beleuchtung & Generatoren",
        Pulizia: "Reinigung",
        Autonoleggio: "Fahrzeugvermietung",
        "Vendita & Usato": "Verkauf & Gebrauchtware",
      },
    },
    locationPicker: {
      searchPlaceholder: "Adresse oder Stadt suchen",
      useMyLocation: "Meinen Standort verwenden",
      myLocationLabel: "Mein Standort",
      removeLocationAria: "Standort entfernen",
      geoUnsupportedError: "Standortermittlung wird von diesem Browser nicht unterstützt",
      geoDeniedError: "Standort nicht verfügbar: Bitte Standortfreigabe im Browser erlauben",
    },
    howItWorks: {
      eyebrow: "So funktioniert's",
      title: "Von der Anfrage bis zur Baustelle, in vier Schritten",
      steps: [
        {
          n: "01",
          title: "Für Privatkunden",
          desc: "Geben Sie Ihre Anfrage mit Stadt und gewünschtem Gewerk ein. Erhalten Sie bis zu 5 transparente Angebote von Betrieben in Ihrer Nähe.",
          badge: "100% Kostenlos",
          id: "come-funziona-step-1",
        },
        {
          n: "02",
          title: "Für Betriebe",
          desc: "Erstellen Sie Ihr Firmenprofil mit Nachweisen und Referenzen. Erhalten Sie qualifizierte Kundenanfragen direkt aus Ihrer Region.",
          badge: "Neue Kunden",
          id: "come-funziona-step-2",
        },
        {
          n: "03",
          title: "Direkt & ohne Gebühren",
          desc: "CasaLavoroPRO bündelt Nachrichten, Prüfungen und Angebote auf einer übersichtlichen Plattform – ohne versteckte Gebühren oder Provisionen.",
          badge: "Einfach & Direkt",
          id: "come-funziona-step-3",
        },
        {
          n: "04",
          title: "Sicherheit & Vertrauen",
          desc: "Geprüfte Fachbetriebe durchlaufen eine Registrierungsprüfung und sammeln echte Bewertungen abgeschlossener Aufträge.",
          badge: "Geprüfte Betriebe",
          id: "come-funziona-step-4",
        },
      ],
    },
    categoryGrid: {
      eyebrow: "Kategorien",
      title: "Für jedes Projekt der passende Fachbetrieb",
      requestQuote: "Angebot anfragen",
      companySingular: "Betrieb",
      companyPlural: "Betriebe",
      activeCompanySingular: "aktiver registrierter Betrieb",
      activeCompanyPlural: "aktive registrierte Betriebe",
      otherCategoriesPrefix: "· inkl.",
      otherCategoriesSuffix: "in allgemeinen oder zu aktualisierenden Kategorien",
      browseAll: "Alle Betriebe durchsuchen",
    },
    featuredAziende: {
      eyebrow: "Fachbetriebe",
      title: "Aktive Betriebe und Handwerker",
      subtitle: "Lokale Fachunternehmen für Angebote und Arbeiten rund ums Haus.",
      viewAll: "Alle Betriebe ansehen",
      empty: "Aktuell sind noch keine Betriebe veröffentlicht.",
      registerCompany: "Betrieb registrieren",
      viewCard: "Profil",
    },
    faq: {
      eyebrow: "FAQ",
      title: "Häufig gestellte Fragen",
      items: [
        {
          q: "Was kostet eine Angebotsanfrage für Privatkunden?",
          a: "Nichts. Projekt beschreiben, bis zu 5 Angebote erhalten und Betriebe vergleichen ist komplett kostenlos und unverbindlich – ohne Provision.",
        },
        {
          q: "Wie werden Betriebe geprüft?",
          a: "Unternehmen reichen ihre Umsatzsteuer- bzw. Gewerbedaten ein. Unser Team prüft die Angaben vor der Vergabe des Prüf-Abzeichens.",
        },
        {
          q: "Wie schnell erhalte ich Antworten?",
          a: "Betriebe aus Ihrer Region werden sofort benachrichtigt. Erste Rückmeldungen treffen meist innerhalb von 24–48 Stunden ein.",
        },
        {
          q: "Wo ist CasaLavoroPRO verfügbar?",
          a: "Die Suche funktioniert nach Stadt und Region in Deutschland, Italien, Spanien, Portugal, Frankreich und international.",
        },
        {
          q: "Sind Anmeldung und Nutzung für Betriebe kostenlos?",
          a: "Ja. CasaLavoroPRO ist sowohl für Privatkunden als auch für Betriebe zu 100% kostenlos: Verzeichnisprofil, unbegrenzte Anfragen, Baustellenverwaltung, Miet-/Gebrauchtanzeigen und Stellenangebote ohne Abo.",
        },
      ],
    },
    directory: {
      eyebrow: "Verzeichnis",
      title: "Handwerker & Haus-Fachbetriebe",
      searchPlaceholder: "Nach Name oder Gewerk suchen",
      zonePlaceholder: "Region: Stadt oder Landkreis",
      categoryPlaceholder: "Kategorie",
      allCategories: "Alle Kategorien",
      subcategoryPlaceholder: "Unterkategorie",
      allSubcategories: "Alle Unterkategorien",
      filterButton: "Filtern",
      verifiedOnly: "Nur geprüfte",
      emergencies247: "Notdienst 24/7",
      nearbyPlaceholder: "Adresse eingeben, um Betriebe in der Nähe zu finden",
      radiusPrefix: "Umkreis",
      sortedByDistance: "Betriebe nach Entfernung sortiert",
      enableLocationHint: "Standort aktivieren, um Entfernungen anzuzeigen und nach Nähe zu sortieren",
      loading: "Betriebe werden geladen…",
      emptyTitle: "Keine Betriebe gefunden",
      emptyRadiusHint: "Keine Betriebe im gewählten Umkreis: Vergrößern Sie den Radius oder entfernen Sie Filter.",
      emptyDefaultHint: "Entfernen Sie einige Filter oder erweitern Sie das Suchgebiet.",
      foundSingular: "Betrieb gefunden",
      foundPlural: "Betriebe gefunden",
      sortedSuffix: "· nach Entfernung sortiert",
      viewGrid: "Raster",
      viewMap: "Karte",
      mapHint: "Klicken Sie auf eine Markierung, um das Firmenprofil zu öffnen. Karte via OpenStreetMap.",
      emergenciesBadge: "Notdienst",
      viewProfile: "Profil ansehen",
    },
    annunciPage: {
      noleggio: {
        eyebrow: "Geräteverleih",
        title: "Baumaschinen & Geräte mieten",
        text: "Aktueller Katalog: geprüfte Profigeräte, Tages- oder Stundenmiete und transparente Konditionen.",
        empty: "Mit den gewählten Filtern sind keine Geräte verfügbar.",
      },
      usato: {
        eyebrow: "Marktplatz",
        title: "Neuware und gebrauchte Ausstattung",
        text: "Aktueller Katalog: neue Baustoffe, Werkzeuge und Profigeräte von geprüften Betrieben und Fachleuten.",
        empty: "Keine Marktplatz-Artikel mit diesen Filtern gefunden.",
      },
      conditionLabel: "Zustand:",
      conditionAll: "Alle (Neu & Gebraucht)",
      conditionNew: "Nur Neu",
      conditionUsed: "Nur Gebraucht",
      searchPlaceholder: "Produkt, Modell oder Marke suchen",
      zonePlaceholder: "Stadt / Region",
      allCategories: "Alle Kategorien",
      priceMin: "Min",
      priceMax: "Max",
      subcategoryPlaceholder: "Unterkategorie",
      detailPlaceholder: "Detail-Unterkategorie",
      allSubcategories: "Alle Unterkategorien",
      allTypes: "Alle Typen",
      filterButton: "Filtern",
      resetFilters: "Filter zurücksetzen",
      reloadTooltip: "Katalog aktualisieren",
      reloadButton: "Neu laden",
      switchToMarketplace: "Zum Marktplatz",
      switchToRental: "Zum Geräteverleih",
      loadingText: "Einträge werden geladen…",
      emptyHint: "Wählen Sie eine andere Kategorie oder setzen Sie die Suchfilter zurück.",
      showAllAds: "Alle Anzeigen anzeigen",
      availableSingular: "Gerät verfügbar",
      availablePlural: "Geräte verfügbar",
      forCategoryPrefix: "für",
      loadMore: "Weitere Anzeigen laden",
      loadingMore: "Wird geladen…",
      savedToast: "Zu Favoriten hinzugefügt.",
    },
    ristrutturazioni: {
      breadcrumbCurrent: "Haussanierung",
      badge: "Ratgeber & Service Sanierung",
      heroTitle: "Haussanierung: Fachbetriebe finden & kostenlos Angebote einholen",
      heroSubtitle:
        "Sie planen ein neues Bad, eine Küchenrenovierung oder eine Kernsanierung? Beschreiben Sie Ihr Vorhaben auf CasaLavoroPRO, wählen Sie Ihre Region und vergleichen Sie direkte Angebote qualifizierter Handwerksbetriebe.",
      heroCta: "Kostenlos Angebot anfragen",
      trustVerified: "Geprüfte Fachbetriebe",
      trustFree: "100% kostenlose Anfrage für Privatkunden",
      trustLocal: "Aktive Betriebe in Ihrer Region",
      howEyebrow: "Transparenter Ablauf",
      howTitle: "So fragen Sie ein Sanierungsangebot an",
      howSubtitle:
        "Vier klare Schritte, um Ihr Projekt zu schildern und vergleichbare Angebote ohne kostenpflichtige Vermittler zu erhalten.",
      steps: [
        {
          step: "01",
          title: "Maßnahme & Region wählen",
          desc: "Geben Sie an, ob eine Komplettsanierung oder ein einzelnes Gewerk (Bad, Küche, Boden, Technik) benötigt wird, und nennen Sie Ihren Ort.",
        },
        {
          step: "02",
          title: "Vorhaben einfach beschreiben",
          desc: "Ohne Fachchinesisch: Erklären Sie, welche Räume renoviert werden sollen, welche Mängel vorliegen und wann gestartet werden soll.",
        },
        {
          step: "03",
          title: "Anfrage geht an lokale Betriebe",
          desc: "Aktive Handwerksbetriebe in Ihrer Umgebung erhalten Ihre Anfrage direkt – ohne Vermittlungsgebühren für Sie.",
        },
        {
          step: "04",
          title: "Angebote in Ruhe vergleichen",
          desc: "Interessierte Fachbetriebe prüfen die Angaben, vereinbaren bei Bedarf einen Ortstermin und senden ein detailliertes Angebot.",
        },
      ],
      typesEyebrow: "Abgedeckte Gewerke",
      typesTitle: "Wichtige Sanierungsleistungen im Überblick",
      typesSubtitle:
        "Leistungsbereiche auf CasaLavoroPRO, für die Sie direkt Angebote von spezialisierten Fachbetrieben einholen können.",
      typeCta: "Für diese Kategorie anfragen",
      types: [
        {
          title: "Komplettsanierung von Haus oder Wohnung",
          desc: "Koordinierte Gesamtsanierung: Grundrissänderung, neue Elektro-, Wasser- und Heizungsleitungen, Bodenbeläge, Putz und Fenster.",
          categoria: "Ristrutturazione Casa",
          tag: "Komplett",
        },
        {
          title: "Badsanierung",
          desc: "Rückbau alter Fliesen, Erneuerung von Zu- und Abwasserleitungen, Abdichtung, Fliesenverlegung sowie Montage von Dusche, Wanne und Sanitärkeramik.",
          categoria: "Idraulica",
          tag: "Bad",
        },
        {
          title: "Küchenrenovierung",
          desc: "Anpassung von Stromkreisen für Küchengeräte, Wasser- und Abwasseranschlüsse, Fliesenspiegel und Abluftanschluss.",
          categoria: "Ristrutturazioni",
          tag: "Küche",
        },
        {
          title: "Böden & Fliesenarbeiten",
          desc: "Verlegung von Feinsteinzeug, Parkett, Laminat, Beschichtungen und Naturstein inklusive Estrichausgleich und Sockelleisten.",
          categoria: "Ristrutturazioni",
          tag: "Böden",
        },
        {
          title: "Maler- & Trockenbauarbeiten",
          desc: "Rissbeseitigung, Spachtelarbeiten, Innenanstriche, Schimmelschutz sowie Trockenbauwände, Dämmvorsatzschalen und abgehängte Decken.",
          categoria: "Imbiancatura",
          tag: "Ausbau",
        },
        {
          title: "Heizung, Sanitär & Klimatechnik",
          desc: "Installation von Wärmepumpen, Brennwertkesseln, Fußbodenheizung, Split-Klimaanlagen inklusive fachgerechter Abnahme.",
          categoria: "Termoidraulica",
          tag: "Haustechnik",
        },
        {
          title: "Elektroinstallation & Beleuchtung",
          desc: "Erneuerung von Sicherungskästen, Unterputzverkabelung, neuen Steckdosen und Lichtpunkten mit Sicherheitsprüfung.",
          categoria: "Elettricità",
          tag: "Elektrik",
        },
        {
          title: "Fenster, Türen & Insektenschutz",
          desc: "Austausch von Kunststoff-, Holz- oder thermisch getrennten Aluminiumfenstern für besseren Wärme- und Schallschutz.",
          categoria: "Zanzariere",
          tag: "Fenster",
        },
      ],
      prepEyebrow: "Leitfaden für Eigentümer",
      prepTitle: "So formulieren Sie eine hilfreiche Projektbeschreibung",
      prepSubtitle:
        "Mit wenigen praktischen Angaben können Fachbetriebe Machbarkeit und Kostenrahmen zuverlässig einschätzen:",
      prepItems: [
        {
          title: "Räume & ungefähre Fläche",
          desc: "Nennen Sie die betroffenen Bereiche (Bad, Küche, Wohnbereich oder gesamtes Objekt) sowie die ungefähre Quadratmeterzahl.",
        },
        {
          title: "Ist-Zustand & bekannte Mängel",
          desc: "Beschreiben Sie kurz Baujahr und Zustand, z. B. alte Leitungen, Feuchtigkeit oder lockere Fliesen.",
        },
        {
          title: "Gewünschte Arbeiten & Material",
          desc: "Geben Sie an, ob Fliesen oder Sanitärobjekte selbst gestellt werden oder komplett über den Fachbetrieb bezogen werden sollen.",
        },
        {
          title: "Zugang & Zeitplan",
          desc: "Nennen Sie das Stockwerk, ob ein Aufzug vorhanden ist und Ihren gewünschten Ausführungszeitraum.",
        },
      ],
      costEyebrow: "Baukosten verstehen",
      costTitle: "Wovon hängen die Kosten einer Sanierung ab?",
      costSubtitle:
        "Vorsicht vor pauschalen Quadratmeterpreisen: Jedes Gebäude bringt individuelle bauliche Gegebenheiten mit.",
      costIntro: "Angebote für Bau- und Handwerksleistungen richten sich vor allem nach objektiven Faktoren:",
      costBullets: [
        {
          lead: "Abbruch & Entsorgung:",
          text: "Rückbau alter Wände oder Beläge inklusive fachgerechter Bauschuttentsorgung.",
        },
        {
          lead: "Zustand der Haustechnik:",
          text: "Teilanpassung oder komplette Neuinstallation von Elektrik, Wasser und Heizung.",
        },
        {
          lead: "Materialqualität:",
          text: "Standardausstattung gegenüber Großformatfliesen, Naturstein oder Massivparkett.",
        },
        {
          lead: "Baustellenlogistik:",
          text: "Ladezonen, Etagenlage, Bauaufzug oder Zufahrtsbeschränkungen.",
        },
        {
          lead: "Genehmigungen & Statik:",
          text: "Erforderliche Bauanträge oder statische Nachweise durch Architekt bzw. Bauingenieur.",
        },
      ],
      costFreeTitle: "Die Anfrage über CasaLavoroPRO ist kostenlos:",
      costFreeBody:
        "Die Plattform erhebt keine Angebotsgebühren. Der Endpreis wird nach Prüfung oder Ortstermin direkt mit dem Fachbetrieb vereinbart.",
      permitsEyebrow: "Rechtlicher Überblick",
      permitsTitle: "Baugenehmigungen & Förderprogramme",
      permitsSubtitle:
        "Wichtige Grundregeln zu kommunalen Bauvorschriften und möglichen Fördermitteln für energetische Sanierungen.",
      permitsBoxTitle: "Bauvorschriften & Genehmigungen",
      permitsIntro: "Abhängig von der jeweiligen Landesbauordnung und Kommune:",
      permitsItems: [
        {
          lead: "Verfahrensfreie Instandhaltung:",
          text: "Malerarbeiten, Fliesen- oder Sanitäraustausch ohne Eingriff in Statik oder Außenansicht.",
        },
        {
          lead: "Anzeigepflichtige Innenumbauten:",
          text: "Bei Änderungen nichttragender Innenwände oder umfangreichen Technikumbauten je nach Kommune.",
        },
        {
          lead: "Baugenehmigung:",
          text: "Erforderlich bei Eingriffen in tragende Bauteile, Fassadenänderungen, Anbauten oder Nutzungsänderungen.",
        },
      ],
      deductionsBoxTitle: "Förderungen & Energieeffizienz",
      deductionsIntro:
        "Informieren Sie sich über staatliche und regionale Zuschüsse oder steuerliche Vergünstigungen für Wärmepumpen, Dämmung und neue Fenster.",
      deductionsBullets: [
        "Rechnungen und Überweisungsbelege vollständig aufbewahren.",
        "Erforderliche Fachunternehmererklärungen vor bzw. nach Ausführung einholen.",
        "Vor Baubeginn kommunale Vorgaben und Förderfristen prüfen.",
      ],
      deductionsLink: "Zu unseren praktischen Bau-Ratgebern",
      permitsDisclaimer:
        "Hinweis: Bauvorschriften unterscheiden sich nach Land, Bundesland und Kommune. Diese Übersicht ersetzt keine Beratung durch einen zugelassenen Bauvorlageberechtigten.",
      faqBadge: "Schnelle Antworten",
      faqTitle: "Häufige Fragen zur Haussanierung",
      faqs: [
        {
          q: "Wie frage ich ein Sanierungsangebot auf CasaLavoroPRO an?",
          a: "Wählen Sie unter 'Neue Anfrage' die passende Kategorie, geben Sie Ihren Ort ein und beschreiben Sie Ihr Projekt kurz.",
        },
        {
          q: "Welche Angaben sind in der Anfrage sinnvoll?",
          a: "Betroffene Räume, ungefähre Fläche, aktueller Zustand und gewünschter Starttermin.",
        },
        {
          q: "Kann ich auch nur für Bad oder Küche anfragen?",
          a: "Ja, selbstverständlich – sowohl Einzelgewerke als auch Komplettsanierungen sind möglich.",
        },
        {
          q: "Was kostet eine Haussanierung?",
          a: "Die Kosten hängen von Fläche, Technikzustand, Rückbau und Materialien ab. Individuelle Angebote geben die beste Orientierung.",
        },
        {
          q: "Ist immer eine Baugenehmigung nötig?",
          a: "Für einfache Renovierungen meist nicht; bei statischen oder äußeren Änderungen hingegen häufig ja.",
        },
        {
          q: "Ist die Anfrage über CasaLavoroPRO kostenlos?",
          a: "Ja, für Privatkunden sind Registrierung und Angebotsanfragen zu 100% kostenlos und unverbindlich.",
        },
        {
          q: "Wie geht es nach dem Absenden weiter?",
          a: "Passende Fachbetriebe aus Ihrer Region werden informiert und melden sich direkt für Rückfragen oder einen Ortstermin.",
        },
      ],
      ctaEyebrow: "Bereit für den Start?",
      ctaTitle: "Projekt beschreiben und Angebote erhalten",
      ctaSubtitle:
        "In zwei Minuten sind alle Eckdaten eingetragen. Geprüfte Fachbetriebe aus Ihrer Region antworten unverbindlich.",
      ctaButton: "Angebotsanfrage senden",
    },
  },
};

export function getTranslation(lang: AppLang): TranslationSchema {
  return TRANSLATIONS[lang] || TRANSLATIONS.it;
}
