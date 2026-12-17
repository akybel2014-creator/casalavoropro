import { useEffect, useState } from "react";
import { calcolaPrezzoOpzioneIva, formatEuroValue, formatPrezzoIvaBreakdown } from "@/lib/prezzo";

/**
 * Controllo attivabile/disattivabile "+ IVA" + anteprima imponibile, IVA 22% e totale
 * per form inserimento/modifica e visualizzazione prezzi. Rispetta la palette navy / #FF5500.
 */
export function PrezzoIva({
    prezzo,
    ivaInclusa = false,
    onChangeIvaInclusa,
    chiediInfo = false,
    disabled = false,
    unitLabel = "",
    compact = false,
    showSelector = true,
    className = "",
    testIdPrefix = "prezzo-iva",
}) {
    const applicaIva = !Boolean(ivaInclusa);
    const breakdown = chiediInfo ? null : formatPrezzoIvaBreakdown(prezzo, Boolean(ivaInclusa), unitLabel);
    const calc = chiediInfo ? null : calcolaPrezzoOpzioneIva(prezzo, applicaIva);

    return (
        <div className={`space-y-2 ${className}`} data-testid={testIdPrefix}>
            {showSelector && typeof onChangeIvaInclusa === "function" && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Opzione + IVA">
                    <button
                        type="button"
                        role="switch"
                        aria-checked={applicaIva}
                        disabled={chiediInfo || disabled}
                        onClick={() => onChangeIvaInclusa(!applicaIva ? false : true)}
                        data-testid={`${testIdPrefix}-toggle`}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            applicaIva
                                ? "border-[#FF5500] bg-[#FF5500]/15 text-[#FF5500]"
                                : "border-white/15 bg-navy/70 text-slate-300 hover:border-white/30 hover:text-white"
                        }`}
                    >
                        <span
                            className={`inline-block h-2 w-2 rounded-full ${
                                applicaIva ? "bg-[#FF5500]" : "bg-slate-500"
                            }`}
                        />
                        {applicaIva ? "+ IVA 22% attivo" : "+ IVA (disattivato)"}
                    </button>
                    <button
                        type="button"
                        disabled={chiediInfo || disabled}
                        onClick={() => onChangeIvaInclusa(false)}
                        data-testid={`${testIdPrefix}-esclusa`}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            applicaIva
                                ? "border-[#FF5500] bg-[#FF5500]/15 text-[#FF5500]"
                                : "border-white/15 bg-navy/70 text-slate-300 hover:border-white/30 hover:text-white"
                        }`}
                    >
                        Con + IVA 22%
                    </button>
                    <button
                        type="button"
                        disabled={chiediInfo || disabled}
                        onClick={() => onChangeIvaInclusa(true)}
                        data-testid={`${testIdPrefix}-inclusa`}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            !applicaIva
                                ? "border-[#FF5500] bg-[#FF5500]/15 text-[#FF5500]"
                                : "border-white/15 bg-navy/70 text-slate-300 hover:border-white/30 hover:text-white"
                        }`}
                    >
                        Senza + IVA (prezzo invariato)
                    </button>
                </div>
            )}

            {chiediInfo ? (
                <div className="rounded-xl border border-white/10 bg-navy/60 px-3 py-2 text-[11px] text-slate-400">
                    Tariffa su richiesta (Chiedi info): l&apos;importo e l&apos;eventuale IVA verranno definiti nel preventivo.
                </div>
            ) : breakdown && calc ? (
                <div
                    className={`rounded-xl border border-white/10 bg-navy/70 ${compact ? "px-2.5 py-1.5" : "px-3 py-2"}`}
                    data-testid={`${testIdPrefix}-breakdown`}
                >
                    {applicaIva ? (
                        <>
                            <p className="text-xs font-semibold text-white">
                                {breakdown.summaryText}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                                Imponibile: <span className="text-slate-200 font-medium">{formatEuroValue(calc.imponibile)}</span>
                                {" · "}
                                IVA {calc.aliquota}%: <span className="text-slate-200 font-medium">{formatEuroValue(calc.iva)}</span>
                                {" · "}
                                Totale: <span className="text-[#FF5500] font-semibold">{formatEuroValue(calc.totale)}{unitLabel ? ` ${unitLabel.trim()}` : ""}</span>
                            </p>
                        </>
                    ) : (
                        <p className="text-xs font-semibold text-slate-200">
                            Prezzo invariato: <span className="text-[#FF5500]">{formatEuroValue(calc.totale)}{unitLabel ? ` ${unitLabel.trim()}` : ""}</span>{" "}
                            <span className="text-[11px] font-normal text-slate-400">(+ IVA disattivato)</span>
                        </p>
                    )}
                </div>
            ) : (
                <p className="text-[11px] text-slate-400">
                    {applicaIva
                        ? "Inserisci l'imponibile per calcolare automaticamente IVA 22% e totale."
                        : "Opzione + IVA disattivata: il prezzo inserito resterà invariato."}
                </p>
            )}
        </div>
    );
}

export function PrezzoIvaLine({
    prezzo,
    ivaInclusa = false,
    chiediInfo = false,
    unitLabel = "",
    interactive = true,
    className = "",
    testIdPrefix = "prezzo-iva-line",
}) {
    const [applicaIva, setApplicaIva] = useState(!Boolean(ivaInclusa));

    useEffect(() => {
        setApplicaIva(!Boolean(ivaInclusa));
    }, [ivaInclusa]);

    if (chiediInfo) return null;
    const breakdown = formatPrezzoIvaBreakdown(prezzo, !applicaIva, unitLabel);
    if (!breakdown) return null;

    return (
        <div className={`mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-400 ${className}`}>
            {interactive && (
                <button
                    type="button"
                    role="switch"
                    aria-checked={applicaIva}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setApplicaIva((prev) => !prev);
                    }}
                    data-testid={`${testIdPrefix}-toggle`}
                    title={applicaIva ? "Disattiva + IVA (mostra prezzo invariato)" : "Attiva + IVA 22%"}
                    className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                        applicaIva
                            ? "border-[#FF5500]/70 bg-[#FF5500]/15 text-[#FF5500]"
                            : "border-white/15 bg-navy/80 text-slate-400 hover:border-white/30 hover:text-white"
                    }`}
                >
                    + IVA {applicaIva ? "ON" : "OFF"}
                </button>
            )}
            {applicaIva ? (
                <span data-testid={`${testIdPrefix}-text`}>
                    Imp. {breakdown.imponibileLabel} + IVA {breakdown.aliquota}% ({breakdown.ivaLabel}) ={" "}
                    <strong className="text-slate-200 font-semibold">{breakdown.totaleLabel}{breakdown.unitSuffix}</strong>
                </span>
            ) : (
                <span data-testid={`${testIdPrefix}-text`}>
                    Prezzo invariato: {breakdown.totaleLabel}{breakdown.unitSuffix} (senza + IVA)
                </span>
            )}
        </div>
    );
}

export default PrezzoIva;

