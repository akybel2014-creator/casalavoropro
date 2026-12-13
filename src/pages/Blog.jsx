import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    BookOpen,
    ChevronRight,
    ArrowLeft,
    Clock,
    Search,
    ArrowRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import CompanyReviewsSection from "@/components/CompanyReviewsSection";

import ArticleBonusEdilizi2027, { ARTICLE_METADATA } from "@/pages/ArticleBonusEdilizi2027";
import ArticleRistrutturazioniCasa, { ARTICLE_RISTRUTTURAZIONI_METADATA } from "@/pages/ArticleRistrutturazioniCasa";
import ArticleImpiantiRiscaldamento, { ARTICLE_IMPIANTI_METADATA } from "@/pages/ArticleImpiantiRiscaldamento";
import ArticleEfficienzaEnergetica, { ARTICLE_EFFICIENZA_METADATA } from "@/pages/ArticleEfficienzaEnergetica";
import ArticleNoleggioAttrezzature, {
    ArticleAnnuncioUsato,
    ARTICLE_NOLEGGIO_METADATA,
    ARTICLE_ANNUNCIO_USATO_METADATA
} from "@/pages/ArticleNoleggioAttrezzature";
import BlogNoleggioAttrezzature, { NoleggioAttrezzatureSection } from "@/pages/BlogNoleggioAttrezzature";

const ALL_PUBLISHED_ARTICLES = [
    ARTICLE_NOLEGGIO_METADATA,
    ARTICLE_ANNUNCIO_USATO_METADATA,
    ARTICLE_EFFICIENZA_METADATA,
    ARTICLE_IMPIANTI_METADATA,
    ARTICLE_RISTRUTTURAZIONI_METADATA,
    ARTICLE_METADATA,
];

const CATEGORIES = [
    { id: "tutti", label: "Tutte le categorie" },
    { id: "ristrutturazioni", label: "Ristrutturazioni" },
    { id: "impianti", label: "Impianti e riscaldamento" },
    { id: "efficienza", label: "Efficienza energetica" },
    { id: "noleggio", label: "Noleggio & Attrezzature" },
    { id: "normative", label: "Normative & Bonus Edili" },
];

export default function Blog() {
    const { slug } = useParams();
    const [selectedCategory, setSelectedCategory] = useState("tutti");
    const [searchQuery, setSearchQuery] = useState("");

    if (slug === "noleggio-e-attrezzature") {
        return <BlogNoleggioAttrezzature />;
    }

    if (slug === ARTICLE_NOLEGGIO_METADATA.slug) {
        return <ArticleNoleggioAttrezzature />;
    }

    if (slug === ARTICLE_ANNUNCIO_USATO_METADATA.slug) {
        return <ArticleAnnuncioUsato />;
    }

    if (slug === ARTICLE_EFFICIENZA_METADATA.slug) {
        return <ArticleEfficienzaEnergetica />;
    }

    if (slug === ARTICLE_IMPIANTI_METADATA.slug) {
        return <ArticleImpiantiRiscaldamento />;
    }

    if (slug === ARTICLE_RISTRUTTURAZIONI_METADATA.slug) {
        return <ArticleRistrutturazioniCasa />;
    }

    if (slug === ARTICLE_METADATA.slug) {
        return <ArticleBonusEdilizi2027 />;
    }

    if (slug) {
        return (
            <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
                    <h1 className="font-display font-black text-3xl text-white">Articolo non trovato</h1>
                    <p className="mt-3 text-sm text-slate-400">
                        La guida richiesta non è disponibile oppure l&apos;indirizzo non è corretto.
                    </p>
                    <Button asChild className="mt-6 bg-brand hover:bg-brand/90 text-white">
                        <Link to="/blog">
                            <ArrowLeft className="h-4 w-4 mr-1.5" />
                            Torna a Blog &amp; Guide
                        </Link>
                    </Button>
                </div>
            </div>
        );
    }

    const q = searchQuery.toLowerCase().trim();
    const showDedicatedNoleggioView = selectedCategory === "noleggio" && !q;

    const publishedArticles = ALL_PUBLISHED_ARTICLES.filter((art) => {
        const matchesCategory = selectedCategory === "tutti" || art.category === selectedCategory;
        const matchesSearch =
            !q ||
            art.title.toLowerCase().includes(q) ||
            art.excerpt.toLowerCase().includes(q) ||
            art.categoryLabel.toLowerCase().includes(q);
        return matchesCategory && matchesSearch;
    });

    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20" data-testid="blog-page">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Breadcrumb */}
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-6">
                    <Link to="/" className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200">Blog &amp; Guide</span>
                    {selectedCategory === "noleggio" && (
                        <>
                            <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                            <span className="text-slate-200">Noleggio &amp; Attrezzature</span>
                        </>
                    )}
                </nav>

                {/* Header */}
                <div className="max-w-3xl mb-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-brand/10 text-brand border border-brand/20 mb-4">
                        <BookOpen className="h-3.5 w-3.5" />
                        Guide pratiche e approfondimenti
                    </div>
                    <h1 className="font-display font-black text-3xl sm:text-5xl text-white tracking-tight">
                        Blog &amp; Guide per la Casa
                    </h1>
                    <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
                        Approfondimenti tecnici, novità su bonus edilizi, consigli per scegliere artigiani qualificati
                        e guide per attrezzature, noleggio e manutenzione.
                    </p>
                </div>

                {/* Filtri categorie e ricerca */}
                <div className="mb-10 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                    {/* Categorie */}
                    <div className="flex flex-wrap items-center gap-2">
                        {CATEGORIES.map((cat) => {
                            const active = selectedCategory === cat.id;
                            return (
                                <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setSelectedCategory(cat.id)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                                        active
                                            ? "bg-brand text-white shadow-sm shadow-brand/20"
                                            : "bg-navy-700/60 text-slate-400 hover:text-white hover:bg-navy-700 border border-white/10"
                                    }`}
                                >
                                    {cat.label}
                                </button>
                            );
                        })}
                    </div>

                    {/* Ricerca */}
                    <div className="relative min-w-[240px] max-w-sm">
                        <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Cerca argomenti o guide…"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 rounded-xl bg-navy-700/60 border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand"
                        />
                    </div>
                </div>

                {/* Vista dedicata Noleggio & Attrezzature quando il filtro è attivo */}
                {showDedicatedNoleggioView ? (
                    <div className="mb-14">
                        <NoleggioAttrezzatureSection embedded />
                    </div>
                ) : publishedArticles.length > 0 ? (
                    <div className="mb-14">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h2 className="font-display font-bold text-xl text-white">Articoli in Primo Piano</h2>
                                <p className="text-xs text-slate-400">Guide pratiche e approfondimenti tecnici per i tuoi lavori</p>
                            </div>
                            <span className="text-xs font-semibold text-brand px-2.5 py-1 rounded-full bg-brand/10 border border-brand/20">
                                Guide aggiornate
                            </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {publishedArticles.map((art) => (
                                <Link
                                    key={art.slug}
                                    to={`/blog/${art.slug}`}
                                    className="group rounded-2xl border border-white/10 bg-navy-700/60 p-6 sm:p-7 flex flex-col justify-between transition-all hover:border-brand/40 hover:-translate-y-1"
                                >
                                    <div>
                                        <div className="flex items-center justify-between text-xs text-slate-400 mb-3 gap-2">
                                            <span className="font-semibold text-brand">
                                                {art.categoryLabel}
                                            </span>
                                            <span className="flex items-center gap-1 text-slate-400 shrink-0">
                                                <Clock className="h-3 w-3" />
                                                {art.readTime}
                                            </span>
                                        </div>
                                        <h3 className="font-display font-bold text-white text-lg sm:text-xl group-hover:text-brand transition-colors line-clamp-2">
                                            {art.title}
                                        </h3>
                                        <p className="mt-3 text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-3">
                                            {art.excerpt}
                                        </p>
                                    </div>
                                    <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-xs">
                                        <span className="text-slate-400">{art.date}</span>
                                        <span className="text-brand font-semibold inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                                            Leggi articolo completo <ArrowRight className="h-3.5 w-3.5" />
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-8 sm:p-10 text-center max-w-2xl mx-auto my-10">
                        <h2 className="font-display font-bold text-xl text-white mb-2">
                            Nessun articolo trovato
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed mb-6">
                            Nessuna guida corrisponde ai filtri selezionati. Prova a selezionare &ldquo;Tutte le categorie&rdquo; o a reimpostare la ricerca.
                        </p>
                        <Button
                            type="button"
                            onClick={() => {
                                setSelectedCategory("tutti");
                                setSearchQuery("");
                            }}
                            className="bg-brand hover:bg-brand/90 text-white text-xs"
                        >
                            Mostra tutte le guide
                        </Button>
                    </div>
                )}

                {/* Box di orientamento verso i servizi gratuiti della piattaforma */}
                <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                            Servizi gratuiti su CasaLavoroPRO
                        </p>
                        <h2 className="font-display font-bold text-xl text-white mt-1">
                            Cerchi attrezzature o preventivi nella tua zona?
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xl">
                            Confronta gli annunci di noleggio, scopri le attrezzature usate e nuove nel Marketplace oppure invia una richiesta gratuita alle imprese.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <Button asChild className="bg-brand hover:bg-brand/90 text-white text-xs font-semibold">
                            <Link to="/noleggio">
                                Esplora Noleggio Attrezzi
                                <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                            </Link>
                        </Button>
                        <Button
                            asChild
                            variant="outline"
                            className="border-white/15 bg-navy/60 text-white hover:bg-white/10 hover:text-white text-xs"
                        >
                            <Link to="/marketplace">
                                Vai al Marketplace
                            </Link>
                        </Button>
                    </div>
                </div>
            </div>
            <div className="mt-16">
                <CompanyReviewsSection variant="compact" maxItems={3} />
            </div>
        </div>
    );
}
