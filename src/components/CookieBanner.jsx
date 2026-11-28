import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "cookie_consent";

function hasStoredConsent() {
    try {
        return Boolean(localStorage.getItem(STORAGE_KEY));
    } catch {
        return false;
    }
}

export default function CookieBanner() {
    const [mounted, setMounted] = useState(false);
    const [closing, setClosing] = useState(false);

    useEffect(() => {
        if (!hasStoredConsent()) {
            const timer = setTimeout(() => setMounted(true), 250);
            return () => clearTimeout(timer);
        }
        return undefined;
    }, []);

    const saveConsent = (choice) => {
        try {
            localStorage.setItem(STORAGE_KEY, choice);
        } catch {
            // Ignora errori localStorage in ambienti restrittivi
        }
        setClosing(true);
        setTimeout(() => {
            setMounted(false);
        }, 300);
    };

    if (!mounted) return null;

    return (
        <aside
            role="dialog"
            aria-label="Informativa sui cookie"
            data-testid="cookie-banner"
            className={`fixed bottom-4 inset-x-4 sm:bottom-6 sm:inset-x-6 z-[60] flex justify-center pointer-events-none transition-all duration-300 ease-out ${
                closing ? "opacity-0 translate-y-4" : "opacity-100 translate-y-0"
            }`}
        >
            <div className="pointer-events-auto w-full max-w-5xl rounded-2xl border border-white/10 bg-navy-700/95 backdrop-blur-xl shadow-2xl px-5 py-4 sm:px-7 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-6">
                <div className="min-w-0 max-w-2xl">
                    <p className="text-[11px] uppercase tracking-[0.22em] font-semibold text-brand">
                        Informativa cookie
                    </p>
                    <h2 className="mt-1 font-display font-bold text-white text-base sm:text-lg tracking-tight">
                        Gestione dei cookie
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Utilizziamo cookie tecnici necessari al funzionamento della piattaforma e cookie di terze parti per migliorare i servizi offerti. Consulta la{" "}
                        <Link
                            to="/privacy-policy"
                            data-testid="cookie-banner-privacy-link"
                            className="text-brand font-medium hover:underline"
                        >
                            Privacy Policy
                        </Link>{" "}
                        e la{" "}
                        <Link
                            to="/cookie-policy"
                            data-testid="cookie-banner-policy-link"
                            className="text-slate-200 underline underline-offset-2 decoration-white/30 hover:text-brand transition-colors"
                        >
                            Cookie Policy
                        </Link>
                        .
                    </p>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-2.5 shrink-0">
                    <Button
                        type="button"
                        variant="ghost"
                        asChild
                        data-testid="cookie-banner-manage-button"
                        className="rounded-full text-slate-300 hover:text-white hover:bg-white/10 text-xs sm:text-sm px-4"
                    >
                        <Link to="/cookie-policy">Gestisci</Link>
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        data-testid="cookie-banner-necessary-button"
                        onClick={() => saveConsent("necessary")}
                        className="rounded-full border-white/20 bg-navy/60 text-slate-200 hover:bg-white/10 hover:text-white hover:border-white/30 text-xs sm:text-sm font-semibold px-5"
                    >
                        Rifiuta non necessari
                    </Button>
                    <Button
                        type="button"
                        data-testid="cookie-banner-accept-button"
                        onClick={() => saveConsent("accepted")}
                        className="rounded-full bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25 text-xs sm:text-sm px-6"
                    >
                        Accetta tutti
                    </Button>
                </div>
            </div>
        </aside>
    );
}
