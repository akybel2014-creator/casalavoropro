import { Link } from "react-router-dom";
import {
    Hammer,
    Wrench,
    Paintbrush,
    Layers,
    Flame,
    Zap,
    DoorClosed,
    ShieldCheck,
    CheckCircle2,
    HelpCircle,
    ChevronRight,
    ArrowRight,
    FileText,
    Info,
    MapPin,
    Calendar,
    Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import CompanyReviewsSection from "@/components/CompanyReviewsSection";
import { useLanguage } from "@/context/LanguageContext";

export const RISTRUTTURAZIONI_METADATA = {
    seoTitle: "Ristrutturazioni Casa: Preventivi Gratuiti e Imprese | CasaLavoroPRO",
    metaDescription: "Cerchi un'impresa per ristrutturare casa, bagno o cucina? Descrivi il tuo intervento, trova professionisti verificati nella tua zona e ricevi preventivi gratuiti.",
    canonicalUrl: "/ristrutturazioni"
};

const INTERVENTO_ICONS = [
    Hammer,
    Wrench,
    Sparkles,
    Layers,
    Paintbrush,
    Flame,
    Zap,
    DoorClosed,
];

export default function Ristrutturazioni() {
    const { t, localizePath } = useLanguage();
    const r = t.ristrutturazioni;

    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20" data-testid="ristrutturazioni-service-page">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Breadcrumb */}
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-6">
                    <Link to={localizePath("/")} className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200">{r.breadcrumbCurrent}</span>
                </nav>

                {/* 1. SEZIONE INIZIALE HERO */}
                <header className="border-b border-white/10 pb-12 mb-14">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-brand/10 text-brand border border-brand/20 mb-4">
                        <Hammer className="h-3.5 w-3.5" />
                        {r.badge}
                    </div>

                    <h1 className="font-display font-black text-3xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-[1.05] max-w-4xl">
                        {r.heroTitle}
                    </h1>

                    <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
                        {r.heroSubtitle}
                    </p>

                    <div className="mt-8 flex flex-wrap items-center gap-4">
                        <Button asChild className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25 px-6 py-3 text-sm">
                            <Link to={localizePath("/nuova-richiesta?categoria=Ristrutturazioni")}>
                                {r.heroCta}
                                <ArrowRight className="h-4 w-4 ml-2" />
                            </Link>
                        </Button>
                    </div>

                    <div className="mt-8 flex flex-wrap items-center gap-y-2 gap-x-6 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1.5 text-slate-300">
                            <ShieldCheck className="h-4 w-4 text-emerald-400" /> {r.trustVerified}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-300">
                            <CheckCircle2 className="h-4 w-4 text-brand" /> {r.trustFree}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-300">
                            <MapPin className="h-4 w-4 text-brand" /> {r.trustLocal}
                        </span>
                    </div>
                </header>

                {/* 2. COME FUNZIONA */}
                <section className="mb-20 scroll-mt-28" id="come-funziona-richiesta">
                    <div className="max-w-2xl mb-8">
                        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-brand">{r.howEyebrow}</span>
                        <h2 className="font-display font-bold text-2xl sm:text-3xl text-white mt-1">
                            {r.howTitle}
                        </h2>
                        <p className="mt-2 text-sm text-slate-400">
                            {r.howSubtitle}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {r.steps.map((p) => (
                            <div key={p.step} className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 flex flex-col justify-between">
                                <div>
                                    <span className="font-mono text-2xl font-black text-brand/80 block mb-3">
                                        {p.step}
                                    </span>
                                    <h3 className="font-display font-bold text-white text-base mb-2">
                                        {p.title}
                                    </h3>
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                        {p.desc}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 3. TIPI DI RISTRUTTURAZIONE SUPPORTATI */}
                <section className="mb-20 scroll-mt-28" id="tipologie-lavori">
                    <div className="max-w-2xl mb-8">
                        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-brand">{r.typesEyebrow}</span>
                        <h2 className="font-display font-bold text-2xl sm:text-3xl text-white mt-1">
                            {r.typesTitle}
                        </h2>
                        <p className="mt-2 text-sm text-slate-400">
                            {r.typesSubtitle}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {r.types.map((item, idx) => {
                            const IconComponent = INTERVENTO_ICONS[idx % INTERVENTO_ICONS.length];
                            return (
                                <div key={item.title} className="rounded-2xl border border-white/10 bg-navy-700/60 p-5 flex flex-col justify-between hover:border-brand/40 transition-colors">
                                    <div>
                                        <div className="flex items-center justify-between mb-3">
                                            <div className="h-9 w-9 rounded-xl bg-brand/10 border border-brand/20 flex items-center justify-center text-brand">
                                                <IconComponent className="h-4 w-4" />
                                            </div>
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/5 border border-white/10 text-slate-300">
                                                {item.tag}
                                            </span>
                                        </div>
                                        <h3 className="font-display font-bold text-white text-base mb-2">
                                            {item.title}
                                        </h3>
                                        <p className="text-xs text-slate-400 leading-relaxed">
                                            {item.desc}
                                        </p>
                                    </div>
                                    <div className="mt-5 pt-3 border-t border-white/5">
                                        <Link
                                            to={localizePath(`/nuova-richiesta?categoria=${encodeURIComponent(item.categoria)}`)}
                                            className="text-xs text-brand hover:underline font-semibold inline-flex items-center gap-1"
                                        >
                                            {r.typeCta} <ChevronRight className="h-3 w-3" />
                                        </Link>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* 4. COME PREPARARE UNA RICHIESTA UTILE */}
                <section className="mb-20 rounded-3xl border border-white/10 bg-gradient-to-br from-navy-700/80 via-navy-700/50 to-navy-700/80 p-6 sm:p-10 scroll-mt-28" id="preparare-richiesta">
                    <div className="max-w-2xl mb-8">
                        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-brand">{r.prepEyebrow}</span>
                        <h2 className="font-display font-bold text-2xl sm:text-3xl text-white mt-1">
                            {r.prepTitle}
                        </h2>
                        <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                            {r.prepSubtitle}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300">
                        {r.prepItems.map((item) => (
                            <div key={item.title} className="p-4 rounded-xl border border-white/10 bg-white/5 space-y-1">
                                <strong className="text-white block text-sm font-semibold flex items-center gap-2">
                                    <span className="h-2 w-2 rounded-full bg-brand" /> {item.title}
                                </strong>
                                <p className="text-slate-400">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 5. PREZZI, PREVENTIVI E VARIABILI DI COSTO */}
                <section className="mb-20 scroll-mt-28" id="costi-e-variabili">
                    <div className="max-w-2xl mb-6">
                        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-brand">{r.costEyebrow}</span>
                        <h2 className="font-display font-bold text-2xl sm:text-3xl text-white mt-1">
                            {r.costTitle}
                        </h2>
                        <p className="mt-2 text-sm text-slate-400">
                            {r.costSubtitle}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 space-y-4 text-xs sm:text-sm text-slate-300">
                        <p className="leading-relaxed">
                            {r.costIntro}
                        </p>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 list-disc list-inside text-xs text-slate-300">
                            {r.costBullets.map((b) => (
                                <li key={b.lead}>
                                    <strong>{b.lead}</strong> {b.text}
                                </li>
                            ))}
                        </ul>
                        <div className="mt-4 p-4 rounded-xl border border-white/5 bg-white/5 text-xs text-slate-400 flex items-start gap-2.5">
                            <Info className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                            <span>
                                <strong>{r.costFreeTitle}</strong> {r.costFreeBody}
                            </span>
                        </div>
                    </div>
                </section>

                {/* 6. PERMESSI, PRATICHE E AGEVOLAZIONI */}
                <section className="mb-20 scroll-mt-28" id="permessi-e-normative">
                    <div className="max-w-2xl mb-6">
                        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-brand">{r.permitsEyebrow}</span>
                        <h2 className="font-display font-bold text-2xl sm:text-3xl text-white mt-1">
                            {r.permitsTitle}
                        </h2>
                        <p className="mt-2 text-sm text-slate-400">
                            {r.permitsSubtitle}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-300">
                        <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 space-y-3">
                            <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
                                <FileText className="h-4 w-4 text-brand" /> {r.permitsBoxTitle}
                            </h3>
                            <p className="leading-relaxed text-slate-400">
                                {r.permitsIntro}
                            </p>
                            <ul className="space-y-2 list-disc list-inside">
                                {r.permitsItems.map((item) => (
                                    <li key={item.lead}>
                                        <strong>{item.lead}</strong> {item.text}
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 space-y-3">
                            <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-emerald-400" /> {r.deductionsBoxTitle}
                            </h3>
                            <p className="leading-relaxed text-slate-400">
                                {r.deductionsIntro}
                            </p>
                            <ul className="space-y-1.5 list-disc list-inside">
                                {r.deductionsBullets.map((bullet) => (
                                    <li key={bullet}>{bullet}</li>
                                ))}
                            </ul>
                            <div className="pt-2">
                                <Link
                                    to={localizePath("/blog/bonus-edilizi-2027")}
                                    className="text-brand hover:underline font-semibold inline-flex items-center gap-1"
                                >
                                    {r.deductionsLink} <ChevronRight className="h-3 w-3" />
                                </Link>
                            </div>
                        </div>
                    </div>

                    <p className="mt-4 text-[11px] text-slate-500 italic">
                        {r.permitsDisclaimer}
                    </p>
                </section>

                {/* 7. DOMANDE FREQUENTI (FAQ) */}
                <section className="mb-20 scroll-mt-28" id="faq-ristrutturazioni">
                    <div className="max-w-2xl mb-8">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white/5 text-slate-300 border border-white/10 mb-2">
                            <HelpCircle className="h-3.5 w-3.5 text-brand" />
                            {r.faqBadge}
                        </div>
                        <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
                            {r.faqTitle}
                        </h2>
                    </div>

                    <div className="space-y-4">
                        {r.faqs.map((item, idx) => (
                            <div key={idx} className="rounded-2xl border border-white/10 bg-navy-700/60 p-5 text-xs text-slate-300">
                                <h3 className="font-display font-bold text-sm text-white mb-2">
                                    {item.q}
                                </h3>
                                <p className="leading-relaxed text-slate-400">
                                    {item.a}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 8. CALL TO ACTION FINALE */}
                <section className="rounded-3xl border border-white/10 bg-gradient-to-r from-brand/20 via-navy-700/80 to-navy-700/80 p-8 sm:p-12 text-center max-w-4xl mx-auto">
                    <span className="text-xs uppercase tracking-wider font-semibold text-brand">{r.ctaEyebrow}</span>
                    <h2 className="font-display font-black text-2xl sm:text-4xl text-white mt-2 mb-3">
                        {r.ctaTitle}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed mb-8">
                        {r.ctaSubtitle}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-4">
                        <Button asChild className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25 px-6 py-3 text-sm">
                            <Link to={localizePath("/nuova-richiesta?categoria=Ristrutturazioni")}>
                                {r.ctaButton}
                                <ArrowRight className="h-4 w-4 ml-2" />
                            </Link>
                        </Button>
                    </div>
                </section>
            </div>
            <div className="mt-16">
                <CompanyReviewsSection variant="compact" maxItems={3} />
            </div>
        </div>
    );
}
