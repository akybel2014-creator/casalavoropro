import { Link } from "react-router-dom";
import { Cookie, ChevronRight, ShieldCheck, ArrowLeft, ExternalLink, SlidersHorizontal, Info } from "lucide-react";

const COOKIE_INVENTORY = [
    {
        name: "access_token",
        provider: "CasaLavoroPRO (Prima parte)",
        type: "Cookie HTTP (HttpOnly, Secure)",
        category: "Tecnico / Strettamente Necessario",
        duration: "2 ore",
        purpose: "Autenticazione sicura dell'utente, verifica della sessione attiva e protezione contro accessi non autorizzati alle chiamate API."
    },
    {
        name: "refresh_token",
        provider: "CasaLavoroPRO (Prima parte)",
        type: "Cookie HTTP (HttpOnly, Secure)",
        category: "Tecnico / Strettamente Necessario",
        duration: "14 giorni",
        purpose: "Rinnovo automatico della sessione autenticata senza richiedere il reinserimento continuativo di email e password."
    },
    {
        name: "clpro_access_token",
        provider: "CasaLavoroPRO (Prima parte)",
        type: "Web Storage (localStorage)",
        category: "Tecnico / Funzionale",
        duration: "Fino al logout o cancellazione dati del browser",
        purpose: "Memorizzazione locale del token di accesso per garantire la persistenza dell'autenticazione sui dispositivi desktop e mobili."
    },
    {
        name: "clpro_refresh_token",
        provider: "CasaLavoroPRO (Prima parte)",
        type: "Web Storage (localStorage)",
        category: "Tecnico / Funzionale",
        duration: "Fino al logout o cancellazione dati del browser",
        purpose: "Memorizzazione locale del token di rinnovo sessione per consentire il refresh trasparente della sessione."
    }
];

const THIRD_PARTY_RESOURCES = [
    {
        name: "Google Fonts",
        provider: "Google Ireland Limited / Google LLC",
        type: "Servizio di visualizzazione font (CDN)",
        purpose: "Caricamento e corretta visualizzazione dei caratteri tipografici del sito (Outfit e Plus Jakarta Sans).",
        dataProcessed: "Indirizzo IP del visitatore, intestazioni HTTP e dati tecnici di richiesta risorsa.",
        link: "https://policies.google.com/privacy"
    },
    {
        name: "OpenStreetMap / Leaflet Tiles",
        provider: "OpenStreetMap Foundation (OSMF)",
        type: "Mappe digitali e coordinate geografiche",
        purpose: "Visualizzazione della mappa interattiva e localizzazione geografica delle aziende nella directory.",
        dataProcessed: "Indirizzo IP per il download delle mappe georeferenziate.",
        link: "https://wiki.osmfoundation.org/wiki/Privacy_Policy"
    }
];

export default function CookiePolicy() {
    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Breadcrumb */}
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-6">
                    <Link to="/" className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200">Cookie Policy</span>
                </nav>

                {/* Header */}
                <div className="border-b border-white/10 pb-8 mb-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-brand/10 text-brand border border-brand/20 mb-4">
                        <Cookie className="h-3.5 w-3.5" />
                        Informativa sui Cookie e Tracciatori
                    </div>
                    <h1 className="font-display font-black text-3xl sm:text-4xl text-white tracking-tight">
                        Informativa sull&apos;Uso dei Cookie e Strumenti Analoghi
                    </h1>
                    <p className="mt-3 text-sm text-slate-400 leading-relaxed">
                        In conformità alle Linee guida del Garante Privacy e all&apos;art. 122 del Codice Privacy (D.Lgs. 196/2003),
                        questa pagina descrive in modo trasparente tutti i cookie tecnici e gli strumenti di archiviazione locale
                        utilizzati dalla piattaforma CasaLavoroPRO.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>Piattaforma: CasaLavoroPRO</span>
                        <span>·</span>
                        <span>Versione: 1.0</span>
                    </div>
                </div>

                {/* Box Stato del Consenso */}
                <div className="mb-10 rounded-2xl border border-white/10 bg-navy-700/60 p-6 sm:p-7">
                    <h2 className="font-display font-bold text-base text-white mb-2 flex items-center gap-2">
                        <SlidersHorizontal className="h-5 w-5 text-brand" />
                        Cookie Tecnici e Gestione del Consenso
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-3">
                        CasaLavoroPRO utilizza <strong>esclusivamente cookie e identificatori tecnici di prima parte</strong>,
                        indispensabili per consentire l&apos;accesso autenticato alle aree riservate e il funzionamento sicuro della piattaforma.
                    </p>
                    <div className="p-3.5 rounded-xl border border-white/10 bg-navy/60 text-xs text-slate-300 space-y-2">
                        <p className="flex items-start gap-2">
                            <ShieldCheck className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                            <span>
                                <strong>Cookie strettamente necessari:</strong> ai sensi della normativa vigente (art. 122, comma 1 del Codice Privacy),
                                i cookie tecnici e i token necessari all&apos;erogazione del servizio richiesto dall&apos;utente non richiedono consenso preventivo.
                            </span>
                        </p>
                        <p className="flex items-start gap-2">
                            <Info className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                            <span>
                                <strong>Assenza di cookie di profilazione o marketing:</strong> sulla piattaforma non sono utilizzati cookie di profilazione
                                commerciale, pixel pubblicitari né tracciatori analitici di terze parti.
                            </span>
                        </p>
                    </div>
                </div>

                {/* Sezioni */}
                <div className="space-y-10 text-sm leading-relaxed text-slate-300">
                    {/* 1. Cosa sono i cookie */}
                    <section className="scroll-mt-28" id="cosa-sono">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">01.</span>
                            Cosa sono i cookie e gli strumenti di archiviazione locale
                        </h2>
                        <p>
                            I cookie sono stringhe di testo di piccole dimensioni che i siti web visitati dall&apos;utente inviano al suo terminale
                            (computer, tablet o smartphone), dove vengono memorizzati per essere poi ritrasmessi agli stessi siti alla successiva visita.
                        </p>
                        <p className="mt-2">
                            Oltre ai cookie HTTP tradizionali, CasaLavoroPRO utilizza meccanismi di <strong>Web Storage (localStorage)</strong>,
                            che consentono all&apos;applicazione di salvare token tecnici direttamente nel browser dell&apos;utente per mantenere attiva
                            la sessione autenticata.
                        </p>
                    </section>

                    {/* 2. Inventario effettivo dei cookie */}
                    <section className="scroll-mt-28" id="inventario">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">02.</span>
                            Elenco dei Cookie e Strumenti Tecnici Utilizzati
                        </h2>
                        <p className="mb-4 text-xs text-slate-400">
                            La seguente lista riporta gli strumenti tecnici attivi su CasaLavoroPRO:
                        </p>

                        <div className="space-y-4">
                            {COOKIE_INVENTORY.map((c) => (
                                <div key={c.name} className="rounded-2xl border border-white/10 bg-navy-700/60 p-5 text-xs text-slate-300">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                        <code className="text-sm font-bold text-white bg-navy/80 px-2.5 py-0.5 rounded border border-white/10">
                                            {c.name}
                                        </code>
                                        <span className="px-2.5 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20 font-semibold">
                                            {c.category}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 py-2 border-y border-white/10 my-2">
                                        <div><strong className="text-white">Fornitore:</strong> {c.provider}</div>
                                        <div><strong className="text-white">Tipologia:</strong> {c.type}</div>
                                        <div><strong className="text-white">Durata:</strong> {c.duration}</div>
                                    </div>
                                    <p className="text-slate-300">
                                        <strong className="text-white">Finalità:</strong> {c.purpose}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* 3. Risorse terze parti */}
                    <section className="scroll-mt-28" id="terze-parti">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">03.</span>
                            Risorse Esterne e Servizi Tecnici di Terze Parti
                        </h2>
                        <p className="mb-4">
                            Per la corretta visualizzazione tipografica e la consultazione delle mappe nella directory, il sito utilizza i seguenti servizi tecnici:
                        </p>

                        <div className="space-y-4">
                            {THIRD_PARTY_RESOURCES.map((r) => (
                                <div key={r.name} className="rounded-2xl border border-white/10 bg-navy-700/60 p-5 text-xs text-slate-300">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                        <h3 className="font-display font-semibold text-white text-sm">{r.name}</h3>
                                        <a
                                            href={r.link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-brand hover:underline"
                                        >
                                            Informativa privacy esterna <ExternalLink className="h-3 w-3" />
                                        </a>
                                    </div>
                                    <p className="text-slate-400 mb-2"><strong>Fornitore:</strong> {r.provider} ({r.type})</p>
                                    <p className="mb-1"><strong>Finalità:</strong> {r.purpose}</p>
                                    <p className="text-slate-400"><strong>Dati trattati:</strong> {r.dataProcessed}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* 4. Come disabilitare i cookie */}
                    <section className="scroll-mt-28" id="gestione">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">04.</span>
                            Come gestire o disabilitare i cookie dal browser
                        </h2>
                        <p>
                            L&apos;utente può in qualunque momento bloccare o cancellare i cookie modificando le impostazioni del proprio browser.
                            La disattivazione dei cookie tecnici di CasaLavoroPRO impedisce tuttavia l&apos;accesso autenticato alle aree riservate
                            e l&apos;utilizzo delle funzionalità interattive del profilo.
                        </p>
                        <p className="mt-2 text-xs text-slate-400">
                            Guide ufficiali dei principali browser:
                        </p>
                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <a
                                href="https://support.google.com/chrome/answer/95647"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-3 rounded-xl border border-white/10 bg-navy-700/60 hover:bg-white/10 transition-colors flex items-center justify-between text-white"
                            >
                                <span>Google Chrome</span>
                                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                            </a>
                            <a
                                href="https://support.mozilla.org/it/kb/protezione-antitracciamento-avanzata-firefox-desktop"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-3 rounded-xl border border-white/10 bg-navy-700/60 hover:bg-white/10 transition-colors flex items-center justify-between text-white"
                            >
                                <span>Mozilla Firefox</span>
                                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                            </a>
                            <a
                                href="https://support.apple.com/it-it/guide/safari/sfri11471/mac"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-3 rounded-xl border border-white/10 bg-navy-700/60 hover:bg-white/10 transition-colors flex items-center justify-between text-white"
                            >
                                <span>Apple Safari</span>
                                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                            </a>
                            <a
                                href="https://support.microsoft.com/it-it/windows/gestire-i-cookie-in-microsoft-edge-168dab11-0753-043d-7c16-ede5947fc64d"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-3 rounded-xl border border-white/10 bg-navy-700/60 hover:bg-white/10 transition-colors flex items-center justify-between text-white"
                            >
                                <span>Microsoft Edge</span>
                                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                            </a>
                        </div>
                    </section>

                    {/* 5. Contatti */}
                    <section className="scroll-mt-28" id="contatti">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">05.</span>
                            Domande e Contatti
                        </h2>
                        <p>
                            Per qualsiasi chiarimento sull&apos;uso dei cookie tecnici su CasaLavoroPRO puoi scrivere all&apos;indirizzo{" "}
                            <a href="mailto:info@casalavoropro.com" className="text-brand hover:underline font-medium">info@casalavoropro.com</a>.
                        </p>
                    </section>
                </div>

                {/* Footer link indietro */}
                <div className="mt-14 pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
                    <Link to="/" className="inline-flex items-center gap-1.5 hover:text-white transition-colors">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna alla Home
                    </Link>
                    <div className="flex items-center gap-3">
                        <Link to="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
                        <span>·</span>
                        <Link to="/termini" className="hover:text-white transition-colors">Termini di Servizio</Link>
                        <span>·</span>
                        <Link to="/gdpr" className="hover:text-white transition-colors">Diritti GDPR</Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
