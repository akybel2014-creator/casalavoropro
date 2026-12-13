import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronRight, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import CompanyReviewsSection from "@/components/CompanyReviewsSection";

export const ARTICLE_NOLEGGIO_METADATA = {
    slug: "noleggiare-o-comprare-attrezzature-edili",
    title: "Noleggiare o comprare attrezzature edili: guida pratica per scegliere senza sbagliare",
    seoTitle: "Noleggiare o Comprare Attrezzature Edili: Guida Pratica | CasaLavoroPRO",
    metaDescription:
        "Come scegliere tra noleggio, acquisto nuovo o usato, verificare lo stato di macchinari e utensili e organizzare i lavori senza imprevisti.",
    canonicalUrl: "/blog/noleggiare-o-comprare-attrezzature-edili",
    date: "13 Dicembre 2026",
    readTime: "7 min di lettura",
    category: "noleggio",
    categoryLabel: "Noleggio & Attrezzature",
    author: "Redazione Tecnica CasaLavoroPRO",
    excerpt:
        "Come scegliere tra noleggio, acquisto nuovo o usato, verificare lo stato di macchinari e utensili e organizzare i lavori senza imprevisti."
};

export const ARTICLE_ANNUNCIO_USATO_METADATA = {
    slug: "attrezzature-usate-da-cantiere-annuncio-chiaro",
    title: "Attrezzature usate da cantiere: come preparare un annuncio chiaro e completo",
    seoTitle: "Attrezzature Usate da Cantiere: Come Preparare un Annuncio Chiaro | CasaLavoroPRO",
    metaDescription:
        "Guida pratica per pubblicare un annuncio efficace nel Marketplace di CasaLavoroPRO: marca, modello, stato reale, foto nitide e descrizione tecnica onesta.",
    canonicalUrl: "/blog/attrezzature-usate-da-cantiere-annuncio-chiaro",
    date: "13 Dicembre 2026",
    readTime: "5 min di lettura",
    category: "noleggio",
    categoryLabel: "Noleggio & Attrezzature",
    author: "Redazione Tecnica CasaLavoroPRO",
    excerpt:
        "Guida sintetica su come pubblicare un annuncio efficace nel Marketplace di CasaLavoroPRO: marca e modello, stato reale nuovo o usato, foto nitide e zona di ritiro."
};

export function MainNoleggioArticleContent({ showHeading = true }) {
    return (
        <article className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 lg:p-10 space-y-8">
            <header className="border-b border-white/10 pb-6">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-3">
                    <span className="font-semibold text-brand">{ARTICLE_NOLEGGIO_METADATA.categoryLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ARTICLE_NOLEGGIO_METADATA.date}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ARTICLE_NOLEGGIO_METADATA.readTime}</span>
                </div>
                {showHeading ? (
                    <h2 className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight leading-snug">
                        {ARTICLE_NOLEGGIO_METADATA.title}
                    </h2>
                ) : (
                    <h1 className="font-display font-black text-3xl sm:text-4xl lg:text-5xl text-white tracking-tight leading-tight">
                        {ARTICLE_NOLEGGIO_METADATA.title}
                    </h1>
                )}
            </header>

            <div className="space-y-8 text-sm sm:text-base leading-relaxed text-slate-300">
                <section className="space-y-3">
                    <h3 className="font-display font-bold text-xl text-white">
                        Quando conviene il noleggio e quando conviene l&apos;acquisto
                    </h3>
                    <p>
                        In cantiere come nei lavori di ristrutturazione domestica, immobilizzare budget su macchinari usati
                        solo pochi giorni all&apos;anno raramente è la scelta più efficiente. Il noleggio conviene quando
                        l&apos;attrezzatura serve per un intervento circoscritto — ad esempio una demolizione controllata, la
                        levigatura di un pavimento, il taglio di materiali specifici o il lavoro in quota — perché evita
                        costi di manutenzione ordinaria, ricambi, revisione e spazio in magazzino. L&apos;acquisto, sul nuovo o
                        sull&apos;usato selezionato, diventa invece vantaggioso per utensili ad uso frequente o dotazioni di
                        base che rientrano nella routine quotidiana dell&apos;artigiano o dell&apos;impresa.
                    </p>
                </section>

                <section className="space-y-3">
                    <h3 className="font-display font-bold text-xl text-white">
                        Attrezzature usate: cosa verificare prima di concludere
                    </h3>
                    <p>
                        Il mercato dell&apos;usato professionale permette di accedere a macchine robuste a condizioni più
                        accessibili, purché la verifica sia accurata. Prima di accordarsi è buona norma controllare:
                    </p>
                    <ul className="space-y-2.5 text-sm text-slate-300 list-disc pl-5 marker:text-brand">
                        <li>
                            Integrità strutturale di telai, carter, protezioni e impugnature, verificando l&apos;assenza di
                            crepe, saldature improvvisate o giochi meccanici eccessivi.
                        </li>
                        <li>
                            Stato di cavi, spine, batterie, tubazioni o raccordi, accertandosi che non vi siano perdite,
                            surriscaldamenti o cali evidenti di potenza sotto carico.
                        </li>
                        <li>
                            Presenza di accessori essenziali, manuali d&apos;uso e marcature leggibili sul corpo macchina.
                        </li>
                        <li>
                            Chiarezza sulle modalità di prova, consegna o ritiro e sulle condizioni economiche concordate
                            direttamente tra venditore e acquirente.
                        </li>
                    </ul>
                </section>

                <section className="space-y-3">
                    <h3 className="font-display font-bold text-xl text-white">
                        Organizzare il noleggio senza tempi morti
                    </h3>
                    <p>
                        Un noleggio ben pianificato riduce i fermi lavorativi. Prima di prenotare o richiedere
                        disponibilità conviene definire con precisione:
                    </p>
                    <ul className="space-y-2.5 text-sm text-slate-300 list-disc pl-5 marker:text-brand">
                        <li>
                            Durata effettiva dell&apos;impiego, distinguendo tra giornate lavorative e giorni di fermo.
                        </li>
                        <li>
                            Condizioni di accesso al cantiere o all&apos;abitazione (spazi di manovra, portata dei solai,
                            disponibilità di corrente monofase o trifase).
                        </li>
                        <li>
                            Modalità di consegna, ritiro e riconsegna dell&apos;attrezzatura pulita e funzionante secondo gli
                            accordi presi con il noleggiatore.
                        </li>
                    </ul>
                </section>

                <section className="space-y-3">
                    <h3 className="font-display font-bold text-xl text-white">
                        Sicurezza e idoneità operativa
                    </h3>
                    <p>
                        Ogni macchina o utensile va scelto in base al lavoro reale da svolgere e utilizzato nel rispetto
                        delle istruzioni del costruttore e dei dispositivi di protezione individuale adeguati. Per
                        attrezzature complesse o lavorazioni che richiedono abilitazioni specifiche, è fondamentale
                        affidarsi a operatori qualificati e verificare sempre l&apos;idoneità del mezzo prima dell&apos;avvio.
                    </p>
                </section>
            </div>
        </article>
    );
}

export function SecondaryAnnuncioArticleContent({ showHeading = true }) {
    return (
        <article className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 lg:p-10 space-y-6">
            <header className="border-b border-white/10 pb-6">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-3">
                    <span className="font-semibold text-brand">{ARTICLE_ANNUNCIO_USATO_METADATA.categoryLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ARTICLE_ANNUNCIO_USATO_METADATA.date}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ARTICLE_ANNUNCIO_USATO_METADATA.readTime}</span>
                </div>
                {showHeading ? (
                    <h2 className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight leading-snug">
                        {ARTICLE_ANNUNCIO_USATO_METADATA.title}
                    </h2>
                ) : (
                    <h1 className="font-display font-black text-3xl sm:text-4xl lg:text-5xl text-white tracking-tight leading-tight">
                        {ARTICLE_ANNUNCIO_USATO_METADATA.title}
                    </h1>
                )}
            </header>

            <div className="space-y-6 text-sm sm:text-base leading-relaxed text-slate-300">
                <p>
                    Quando metti in vendita o proponi sul Marketplace di CasaLavoroPRO un macchinario o un utensile da
                    cantiere, la chiarezza dell&apos;annuncio riduce le richieste fuori tema e ti mette in contatto
                    rapidamente con artigiani, imprese o privati davvero interessati.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div className="p-4 rounded-xl border border-white/10 bg-navy/40 space-y-1.5">
                        <h3 className="font-display font-bold text-white text-base">
                            Titolo con marca e modello
                        </h3>
                        <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                            Evita titoli generici come &ldquo;vendo trapano&rdquo; o &ldquo;attrezzatura edile&rdquo;. Indica subito
                            tipologia, marca, modello esatto e dato tecnico principale (potenza, diametro disco, portata o
                            tensione di alimentazione).
                        </p>
                    </div>

                    <div className="p-4 rounded-xl border border-white/10 bg-navy/40 space-y-1.5">
                        <h3 className="font-display font-bold text-white text-base">
                            Stato reale: nuovo o usato
                        </h3>
                        <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                            Specifica chiaramente se il prodotto è nuovo imballato o usato, segnalando l&apos;anzianità
                            indicativa, gli interventi di manutenzione eseguiti e l&apos;eventuale presenza di difetti estetici
                            o componenti da sostituire.
                        </p>
                    </div>

                    <div className="p-4 rounded-xl border border-white/10 bg-navy/40 space-y-1.5">
                        <h3 className="font-display font-bold text-white text-base">
                            Foto nitide da più angolazioni
                        </h3>
                        <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                            Scatta immagini alla luce naturale mostrando il corpo macchina completo, la targhetta
                            identificativa, eventuali valigette, batterie o accessori inclusi e i punti più soggetti a
                            usura come mandrini, cavi o piani di appoggio.
                        </p>
                    </div>

                    <div className="p-4 rounded-xl border border-white/10 bg-navy/40 space-y-1.5">
                        <h3 className="font-display font-bold text-white text-base">
                            Zona di ritiro e descrizione onesta
                        </h3>
                        <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                            Indica comune o provincia di ritiro, se è possibile provare l&apos;attrezzo sul posto e se
                            prevedi spedizione o consegna in zona. Una scheda tecnica onesta previene trattative inutili e
                            accelera la chiusura dell&apos;accordo.
                        </p>
                    </div>
                </div>
            </div>
        </article>
    );
}

export function NoleggioCategoryActions() {
    return (
        <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-brand">
                    CasaLavoroPRO · 100% gratuito per privati e aziende
                </p>
                <h3 className="font-display font-bold text-xl text-white mt-1">
                    Passa dalla guida alla ricerca sul campo
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xl">
                    Consulta le disponibilità di noleggio nella tua zona oppure esplora gli annunci di attrezzature nuove e
                    usate sul Marketplace.
                </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Button asChild className="bg-brand hover:bg-brand/90 text-white font-semibold">
                    <Link to="/noleggio">
                        Esplora Noleggio Attrezzi
                        <ArrowRight className="h-4 w-4 ml-1.5" />
                    </Link>
                </Button>
                <Button
                    asChild
                    variant="outline"
                    className="border-white/15 bg-navy/60 text-white hover:bg-white/10 hover:text-white"
                >
                    <Link to="/marketplace">
                        Vai al Marketplace
                    </Link>
                </Button>
            </div>
        </div>
    );
}

export function NoleggioAttrezzatureSection({ embedded = false }) {
    return (
        <div className="space-y-8">
            {embedded && (
                <div className="border-b border-white/10 pb-6">
                    <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-3 flex-wrap">
                        <Link to="/" className="hover:text-white transition-colors">Home</Link>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                        <span>Blog &amp; Guide</span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                        <span className="text-slate-200">Noleggio &amp; Attrezzature</span>
                    </nav>
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div>
                            <h2 className="font-display font-black text-2xl sm:text-3xl text-white tracking-tight">
                                Noleggio &amp; Attrezzature: guide pratiche per cantiere e lavori in casa
                            </h2>
                            <p className="mt-2 text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
                                Come scegliere tra noleggio, acquisto nuovo o usato, verificare lo stato di macchinari e
                                utensili e organizzare i lavori senza imprevisti.
                            </p>
                        </div>
                        <Link
                            to="/blog/noleggio-e-attrezzature"
                            className="text-xs font-semibold text-brand hover:underline whitespace-nowrap shrink-0"
                        >
                            Apri pagina dedicata →
                        </Link>
                    </div>
                </div>
            )}

            <MainNoleggioArticleContent showHeading />
            <SecondaryAnnuncioArticleContent showHeading />
            <NoleggioCategoryActions />
        </div>
    );
}

export default function BlogNoleggioAttrezzature() {
    useEffect(() => {
        const prevTitle = document.title;
        document.title = "Noleggio & Attrezzature: Guide Pratiche | CasaLavoroPRO";
        return () => {
            document.title = prevTitle;
        };
    }, []);

    const handleShare = () => {
        if (navigator.share) {
            navigator
                .share({
                    title: "Noleggio & Attrezzature: guide pratiche per cantiere e lavori in casa",
                    url: window.location.href
                })
                .catch(() => {});
        } else {
            navigator.clipboard.writeText(window.location.href);
            toast.success("Link della sezione copiato negli appunti");
        }
    };

    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20" data-testid="blog-noleggio-page">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-6 flex-wrap">
                    <Link to="/" className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <Link to="/blog" className="hover:text-white transition-colors">Blog &amp; Guide</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200">Noleggio &amp; Attrezzature</span>
                </nav>

                <div className="mb-6 flex items-center justify-between gap-4">
                    <Link
                        to="/blog"
                        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna a Blog &amp; Guide
                    </Link>

                    <button
                        type="button"
                        onClick={handleShare}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:border-white/20 text-slate-300 text-xs transition-colors"
                    >
                        <Share2 className="h-3.5 w-3.5" />
                        Condividi guida
                    </button>
                </div>

                <header className="border-b border-white/10 pb-8 mb-10">
                    <p className="text-xs font-semibold text-brand mb-3">
                        Noleggio &amp; Attrezzature
                    </p>
                    <h1 className="font-display font-black text-3xl sm:text-4xl lg:text-5xl text-white tracking-tight leading-tight">
                        Noleggio &amp; Attrezzature: guide pratiche per cantiere e lavori in casa
                    </h1>
                    <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
                        Come scegliere tra noleggio, acquisto nuovo o usato, verificare lo stato di macchinari e utensili e
                        organizzare i lavori senza imprevisti.
                    </p>
                </header>

                <NoleggioAttrezzatureSection />

                <div className="mt-14 pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
                    <Link
                        to="/blog"
                        className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna a tutti gli articoli del Blog
                    </Link>
                    <Link to="/noleggio" className="text-brand hover:underline">
                        Esplora Noleggio Attrezzi →
                    </Link>
                </div>
            </div>

            <div className="mt-16">
                <CompanyReviewsSection variant="compact" maxItems={3} />
            </div>
        </div>
    );
}
