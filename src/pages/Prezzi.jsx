import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Check, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import CompanyReviewsSection from "@/components/CompanyReviewsSection";

const PRIVATI_FEATURES = [
    "Richieste di preventivo gratuite e senza impegno",
    "Contatto diretto con imprese e professionisti verificati",
    "Consultazione della mappa e ricerca per categoria o zona",
    "Noleggio attrezzature, marketplace e chat integrata",
    "Nessuna commissione sulle opere o costi nascosti",
];

const AZIENDE_FEATURES = [
    "Presenza completa nella directory e sulla mappa dell'Italia",
    "Ricezione illimitata di richieste di preventivo nella tua zona",
    "Agenda cantieri, interventi e caricamento portfolio lavori",
    "Pubblicazione annunci noleggio, usato, nuovo e offerte di lavoro",
    "Inserimento corsi di formazione e badge Azienda Verificata",
    "Nessun abbonamento, nessun costo di attivazione",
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
                    <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">Servizio gratuito</p>
                    <h1 className="mt-3 font-display font-black tracking-tight text-4xl sm:text-5xl text-white">
                        Piattaforma 100% gratuita per tutti
                    </h1>
                    <p className="mt-4 text-base sm:text-lg text-slate-300">
                        Su CasaLavoroPRO privati, aziende e professionisti accedono a tutti gli strumenti senza alcun costo,
                        senza abbonamenti e senza carta di credito.
                    </p>
                </motion.div>

                {/* Vantaggi inclusi gratis per Privati e Aziende */}
                <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="rounded-3xl border border-white/10 bg-navy-700/70 p-7 sm:p-8" data-testid="plan-privati-card">
                        <h2 className="font-display font-bold text-white text-xl">Per i Privati</h2>
                        <p className="mt-2 font-display font-black text-4xl text-white">Gratis</p>
                        <p className="mt-1 text-sm text-slate-400">Tutte le funzionalità di ricerca e preventivo sempre incluse.</p>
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
                            Profilo aziendale completo e accesso a tutte le funzioni senza canoni né abbonamenti.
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
                <div className="mt-14 rounded-2xl border border-white/10 bg-navy-700/50 p-6" data-testid="prezzi-condizioni">
                    <h3 className="font-display font-semibold text-white">Condizioni di utilizzo gratuito</h3>
                    <p className="mt-3 text-sm leading-relaxed text-slate-400">
                        L&apos;iscrizione e l&apos;utilizzo della piattaforma CasaLavoroPRO sono interamente gratuiti sia per gli utenti
                        privati sia per le aziende: non è previsto alcun abbonamento, costo di iscrizione o commissione sulle
                        richieste gestite tramite il portale. I dati, i documenti e i contenuti pubblicati dall&apos;utente devono
                        essere veritieri, aggiornati e conformi alla normativa vigente.
                    </p>
                </div>
            </div>
            <div className="mt-16">
                <CompanyReviewsSection variant="compact" maxItems={3} />
            </div>
        </div>
    );
}
