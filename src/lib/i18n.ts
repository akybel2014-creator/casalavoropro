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
      appStandbyNote: "Gestionale in standby: registrazione nuovi utenti non ancora attiva.",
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
    footer: {
      tagline:
        "Il marketplace che unisce i privati alle aziende qualificate del settore casa. Preventivi gratuiti, aziende verificate, un solo intermediario.",
      navigation: "Navigazione",
      contact: "Contatti",
      hours: "Lun–Ven 9:00–18:00 · Assistenza dedicata per privati e aziende",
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
      freeBoxText: "Iscrizione gratuita, senza costi né carta di credito.",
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
      passwordLabel: "Password (min 8 caratteri)",
      declarationText:
        "Dichiaro sotto la mia responsabilità di essere il titolare o il legale rappresentante autorizzato dell’azienda inserita e che i dati forniti sono veritieri.",
      declarationRequiredError:
        "Devi selezionare la dichiarazione di responsabilità prima di completare la registrazione aziendale.",
      submitCompany: "Crea Account Azienda Gratis",
      submitPrivate: "Registrati",
      submitting: "Creazione…",
      planNote:
        "L'iscrizione è completamente gratuita: profilo in directory, preventivi, cantieri, annunci e offerte di lavoro inclusi. Nessun abbonamento e nessuna carta di credito.",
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
            "CasaLavoroPRO è gratuita: nessun costo a preventivo, nessun credito da acquistare e contatto diretto tra privati e professionisti.",
        },
        "/gratuito": {
          title: "Piattaforma 100% Gratuita per Artigiani e Privati | CasaLavoroPRO",
          description:
            "Iscrizione gratuita senza costi né carta di credito per privati, artigiani e imprese.",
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
        "/login": {
          title: "Accedi al tuo Account | CasaLavoroPRO",
          description: "Accedi alla tua area personale o aziendale su CasaLavoroPRO.",
        },
      },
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
      appStandbyNote: "App en espera: el registro de nuevos usuarios aún no está activo.",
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
        "/login": {
          title: "Iniciar sesión | CasaLavoroPRO",
          description: "Accede a tu área privada o de empresa en CasaLavoroPRO.",
        },
      },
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
      appStandbyNote: "Management app on standby: new user registration is not active yet.",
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
        "/login": {
          title: "Log in to Your Account | CasaLavoroPRO",
          description: "Sign in to your homeowner or company dashboard on CasaLavoroPRO.",
        },
      },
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
      appStandbyNote: "App em espera: o registo de novos utilizadores ainda não está ativo.",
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
        "/login": {
          title: "Entrar na sua Conta | CasaLavoroPRO",
          description: "Aceda à sua área privada ou empresarial no CasaLavoroPRO.",
        },
      },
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
      appStandbyNote: "Application en attente : l'inscription des nouveaux utilisateurs n'est pas encore active.",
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
        "/login": {
          title: "Connexion à votre Compte | CasaLavoroPRO",
          description: "Accédez à votre espace particulier ou entreprise sur CasaLavoroPRO.",
        },
      },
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
      appStandbyNote: "App im Standby-Modus: Neuregistrierungen sind noch nicht aktiv.",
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
        "/login": {
          title: "Anmelden | CasaLavoroPRO",
          description: "Melden Sie sich in Ihrem Konto bei CasaLavoroPRO an.",
        },
      },
    },
  },
};

export function getTranslation(lang: AppLang): TranslationSchema {
  return TRANSLATIONS[lang] || TRANSLATIONS.it;
}
