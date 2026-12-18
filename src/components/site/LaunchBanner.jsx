import { Link } from "react-router-dom";
import { Sparkles, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

const HIDDEN_PREFIXES = ["/dashboard", "/area-privato"];

// Barra fissa globale: iscrizione gratuita per tutti (aziende e privati). Nascosta nelle aree private.
export default function LaunchBanner() {
    const { strippedPath, t, localizePath } = useLanguage();

    if (HIDDEN_PREFIXES.some((p) => strippedPath.startsWith(p))) return null;

    return (
        <div
            data-testid="launch-banner"
            className="w-full bg-gradient-to-r from-orange-600 via-brand to-amber-500 text-white"
        >
            <Link
                to={localizePath("/registrati")}
                data-testid="launch-banner-cta"
                className="group flex h-9 items-center justify-center gap-x-2 gap-y-0.5 px-3 text-center text-[11px] sm:text-xs font-semibold leading-none"
            >
                <Sparkles className="hidden sm:inline-block h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">{t.launch.desktop}</span>
                <span className="md:hidden">{t.launch.mobile}</span>
                <span className="inline-flex items-center gap-1 underline underline-offset-2 group-hover:no-underline">
                    {t.launch.cta}
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
            </Link>
        </div>
    );
}
