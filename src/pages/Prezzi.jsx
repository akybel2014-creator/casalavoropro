import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Check, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import CompanyReviewsSection from "@/components/CompanyReviewsSection";

const PRIVATI_FEATURES = [
    "Richieste di preventivo gratuite e senza impegno",
    "Contatto diretto tramite directory e bacheca, senza commissioni sui lavori",
    "Consultazione della mappa e ricerca per categoria o zona",
    "Noleggio attrezzature, marketplace e chat integrata",
    "Confronto ordinato delle proposte ricevute (di norma fino a 5 per richiesta)",
];

const AZIENDE_FEATURES = [
    "Presenza completa nella directory e sulla mappa dell'Italia",
    "Ricezione delle richieste aperte nella tua zona senza tetti mensili",
    "Agenda cantieri, interventi e caricamento portfolio lavori",
    "Pubblicazione annunci noleggio, usato, nuovo e offerte di lavoro",
    "Richiesta badge Azienda Verificata (controllo formale dati e P.IVA)",
    "Nessun abbonamento, nessun gettone sui lead e nessuna carta richiesta",
];

export default function Prezzi() {
    return (
        <div className="min-h-screen bg-navy grid-pattern pt-32 pb-24" data-testid="prezzi-page">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                    className="max-w-3xl"
                >
                    <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">Privati, aziende e professionisti</p>
                    <h1 className="mt-3 font-display font-black tracking-tight text-4xl sm:text-5xl text-white">
                        Piattaforma 100% gratuita
                    </h1>
                    <p className="mt-4 text-base sm:text-lg text-slate-300">
                        CasaLavoroPRO è una directory e bacheca di contatto diretto tra clienti e professionisti: niente abbonamenti,
                        niente gettoni o crediti a pagamento sui lead, niente carta di credito in registrazione e zero commissioni sui lavori.
                    </p>
                </motion.div>

                {/* Vantaggi inclusi gratis per Privati e Aziende */}
                <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="rounded-3xl border border-white/10 bg-navy-700/70 p-7 sm:p-8" data-testid="plan-privati-card">
                        <h2 className="font-display font-bold text-white text-xl">Per i Privati</h2>
                        <p className="mt-2 font-display font-black text-4xl text-white">Gratis</p>
                        <p className="mt-1 text-sm text-slate-400">Ricerca, contatto diretto e gestione richieste inclusi senza vincoli.</p>
                        <ul className="mt-6 space-y-3">
                            {PRIVATI_FEATURES.map((f) => (
                                <li key={f} className="flex items-start gap-3 text-sm text-slate-300">
                                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300">
                                        <Check className="h-3.5 w-3.5" />
                                    </span>
                                    {f}
                                </li>
                            ))}
                        </ul>
                        <Button
                            asChild
                            variant="outline"
                            data-testid="plan-privati-cta"
                            className="mt-8 w-full rounded-xl border-white/20 text-white hover:bg-white/10 font-semibold"
                        >
                            <Link to="/registrati?ruolo=privato">Registrati come privato</Link>
                        </Button>
                    </div>

                    <div
                        className="relative rounded-3xl border-2 border-brand bg-gradient-to-b from-brand/15 to-navy-700/70 p-7 sm:p-8 shadow-2xl shadow-brand/10"
                        data-testid="plan-aziende-card"
                    >
                        <h2 className="font-display font-bold text-white text-xl">Per le Aziende e Professionisti</h2>
                        <p className="mt-2 font-display font-black text-4xl text-brand">Gratis</p>
                        <p className="mt-1 text-sm text-slate-400">
                            Profilo aziendale completo, annunci e gestione cantieri senza canoni né costi per contatto.
                        </p>
                        <ul className="mt-6 space-y-3">
                            {AZIENDE_FEATURES.map((f) => (
                                <li key={f} className="flex items-start gap-3 text-sm text-slate-200">
                                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/20 text-brand">
                                        <Check className="h-3.5 w-3.5" />
                                    </span>
                                    {f}
                                </li>
                            ))}
                        </ul>
                        <Button
                            asChild
                            data-testid="plan-aziende-cta"
                            className="mt-8 w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25"
                        >
                            <Link to="/registrati?ruolo=azienda">
                                Registra la tua azienda gratis <ArrowRight className="h-4 w-4 ml-1" />
                            </Link>
                        </Button>
                    </div>
                </div>

                {/* Trasparenza */}
                <div className="mt-14 rounded-2xl border border-white/10 bg-navy-700/50 p-6 space-y-3" data-testid="prezzi-condizioni">
                    <h3 className="font-display font-semibold text-white">Chiarimenti su gratuità, verifiche e supporto</h3>
                    <p className="text-sm leading-relaxed text-slate-300">
                        CasaLavoroPRO opera come directory e bacheca per mettere in contatto diretto clienti e professionisti: non è
                        parte dei contratti conclusi tra le parti e non applica commissioni sulle opere o sulle forniture. Le aziende
                        ricevono le richieste aperte nella propria zona senza limiti mensili né crediti a pagamento; per mantenere
                        leggibile il confronto, ogni singola richiesta inviata da un privato raccoglie di norma fino a 5 proposte.
                    </p>
                    <p className="text-sm leading-relaxed text-slate-400">
                        Il badge <strong className="text-slate-200">&quot;Azienda Verificata&quot;</strong> indica il controllo formale
                        su dati anagrafici, Partita IVA / eventuale visura e coerenza del profilo; non equivale a certificazione tecnica,
                        collaudo, verifica DURC/SOA o garanzia sull&apos;esecuzione del cantiere. Il supporto riguarda l&apos;uso della
                        piattaforma, la messaggistica e la gestione delle richieste, non direzione lavori o consulenza legale/tecnica.
                        Per il dettaglio completo consulta i{" "}
                        <Link to="/termini" className="text-brand hover:underline">Termini di Servizio</Link>.
                    </p>
                </div>
            </div>
            <div className="mt-16">
                <CompanyReviewsSection variant="compact" maxItems={3} />
            </div>
        </div>
    );
}
