import { Link } from "react-router-dom";
import { ArrowRight, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AnalisiEnergetica() {
    return (
        <div className="min-h-[70vh] max-w-2xl mx-auto px-4 sm:px-6 pt-32 pb-20 text-center" data-testid="analisi-energetica-disabled">
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-8 sm:p-10">
                <div className="mx-auto h-14 w-14 rounded-2xl bg-brand/15 flex items-center justify-center">
                    <FileText className="h-7 w-7 text-brand" />
                </div>
                <h1 className="mt-5 font-display font-black text-2xl sm:text-3xl text-white tracking-tight">
                    Richiedi una consulenza energetica diretta
                </h1>
                <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                    La valutazione automatica è stata disattivata sul portale CasaLavoroPRO. Compila manualmente una nuova richiesta per ricevere preventivi chiari da tecnici e installatori qualificati della tua zona.
                </p>
                <Button asChild className="mt-6 rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                    <Link to="/nuova-richiesta" className="inline-flex items-center gap-2">
                        Compila richiesta manuale <ArrowRight className="h-4 w-4" />
                    </Link>
                </Button>
            </div>
        </div>
    );
}
