import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronRight, Share2 } from "lucide-react";
import { toast } from "sonner";
import {
    ARTICLE_NOLEGGIO_METADATA,
    ARTICLE_ANNUNCIO_USATO_METADATA,
    MainNoleggioArticleContent,
    SecondaryAnnuncioArticleContent,
    NoleggioCategoryActions
} from "@/pages/BlogNoleggioAttrezzature";

export { ARTICLE_NOLEGGIO_METADATA, ARTICLE_ANNUNCIO_USATO_METADATA };

export default function ArticleNoleggioAttrezzature() {
    useEffect(() => {
        const prevTitle = document.title;
        document.title = ARTICLE_NOLEGGIO_METADATA.seoTitle;
        return () => {
            document.title = prevTitle;
        };
    }, []);

    const handleShare = () => {
        if (navigator.share) {
            navigator
                .share({
                    title: ARTICLE_NOLEGGIO_METADATA.title,
                    url: window.location.href
                })
                .catch(() => {});
        } else {
            navigator.clipboard.writeText(window.location.href);
            toast.success("Link dell'articolo copiato negli appunti");
        }
    };

    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                    <Link to="/" className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <Link to="/blog" className="hover:text-white transition-colors">Blog &amp; Guide</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <Link to="/blog/noleggio-e-attrezzature" className="hover:text-white transition-colors">
                        Noleggio &amp; Attrezzature
                    </Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200 truncate">Noleggiare o comprare attrezzature edili</span>
                </nav>

                <div className="flex items-center justify-between gap-4">
                    <Link
                        to="/blog/noleggio-e-attrezzature"
                        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna alla sezione Noleggio &amp; Attrezzature
                    </Link>

                    <button
                        type="button"
                        onClick={handleShare}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:border-white/20 text-slate-300 text-xs transition-colors"
                    >
                        <Share2 className="h-3.5 w-3.5" />
                        Condividi articolo
                    </button>
                </div>

                <MainNoleggioArticleContent showHeading={false} />

                <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold text-brand">Approfondimento correlato</p>
                        <h3 className="font-display font-bold text-white text-base mt-1">
                            {ARTICLE_ANNUNCIO_USATO_METADATA.title}
                        </h3>
                    </div>
                    <Link
                        to={`/blog/${ARTICLE_ANNUNCIO_USATO_METADATA.slug}`}
                        className="text-xs font-semibold text-brand hover:underline whitespace-nowrap shrink-0"
                    >
                        Leggi articolo completo →
                    </Link>
                </div>

                <NoleggioCategoryActions />

                <div className="pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
                    <Link to="/blog" className="inline-flex items-center gap-1.5 hover:text-white transition-colors">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna a tutti gli articoli del Blog
                    </Link>
                    <Link to="/noleggio" className="text-brand hover:underline">
                        Esplora Noleggio Attrezzi →
                    </Link>
                </div>
            </div>
        </div>
    );
}

export function ArticleAnnuncioUsato() {
    useEffect(() => {
        const prevTitle = document.title;
        document.title = ARTICLE_ANNUNCIO_USATO_METADATA.seoTitle;
        return () => {
            document.title = prevTitle;
        };
    }, []);

    const handleShare = () => {
        if (navigator.share) {
            navigator
                .share({
                    title: ARTICLE_ANNUNCIO_USATO_METADATA.title,
                    url: window.location.href
                })
                .catch(() => {});
        } else {
            navigator.clipboard.writeText(window.location.href);
            toast.success("Link dell'articolo copiato negli appunti");
        }
    };

    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                    <Link to="/" className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <Link to="/blog" className="hover:text-white transition-colors">Blog &amp; Guide</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <Link to="/blog/noleggio-e-attrezzature" className="hover:text-white transition-colors">
                        Noleggio &amp; Attrezzature
                    </Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200 truncate">Annuncio attrezzature usate</span>
                </nav>

                <div className="flex items-center justify-between gap-4">
                    <Link
                        to="/blog/noleggio-e-attrezzature"
                        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna alla sezione Noleggio &amp; Attrezzature
                    </Link>

                    <button
                        type="button"
                        onClick={handleShare}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:border-white/20 text-slate-300 text-xs transition-colors"
                    >
                        <Share2 className="h-3.5 w-3.5" />
                        Condividi articolo
                    </button>
                </div>

                <SecondaryAnnuncioArticleContent showHeading={false} />

                <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold text-brand">Guida principale della categoria</p>
                        <h3 className="font-display font-bold text-white text-base mt-1">
                            {ARTICLE_NOLEGGIO_METADATA.title}
                        </h3>
                    </div>
                    <Link
                        to={`/blog/${ARTICLE_NOLEGGIO_METADATA.slug}`}
                        className="text-xs font-semibold text-brand hover:underline whitespace-nowrap shrink-0"
                    >
                        Leggi articolo completo →
                    </Link>
                </div>

                <NoleggioCategoryActions />

                <div className="pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
                    <Link to="/blog" className="inline-flex items-center gap-1.5 hover:text-white transition-colors">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna a tutti gli articoli del Blog
                    </Link>
                    <Link to="/marketplace" className="text-brand hover:underline">
                        Vai al Marketplace →
                    </Link>
                </div>
            </div>
        </div>
    );
}
