import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { it } from "date-fns/locale";
import { addDays, differenceInCalendarDays, format, parseISO, startOfToday } from "date-fns";
import { CalendarDays, Loader2 } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatAnnuncioPrice } from "@/lib/serviceCategories";
import { calcolaPrezzoOpzioneIva, formatEuroValue } from "@/lib/prezzo";

export function stimaTotale(prezzo, unita, giorni, modalitaPrezzo = "") {
    if (prezzo === null || prezzo === undefined || Number(prezzo) <= 0) return null;
    if (modalitaPrezzo === "chiedi_info") return null;
    if (modalitaPrezzo === "ora" || unita === "ora") return null;
    if (unita === "settimana") return Number(prezzo) * Math.ceil(giorni / 7);
    if (unita === "mese") return Number(prezzo) * Math.ceil(giorni / 30);
    return Number(prezzo) * giorni;
}

const eur = (n) => Number(n).toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });

export function NoleggioCalendar({ annuncio, onBooked }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [occupati, setOccupati] = useState([]);
    const [range, setRange] = useState();
    const [nota, setNota] = useState("");
    const [busy, setBusy] = useState(false);
    const [applicaIva, setApplicaIva] = useState(!Boolean(annuncio?.iva_inclusa));

    useEffect(() => {
        setApplicaIva(!Boolean(annuncio?.iva_inclusa));
    }, [annuncio?.id, annuncio?.iva_inclusa]);

    const loadDisp = () => api.get(`/annunci/${annuncio.id}/disponibilita`).then(({ data }) => setOccupati(data)).catch(() => {});
    useEffect(() => { loadDisp(); }, [annuncio.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const disabled = useMemo(() => [
        { before: startOfToday() },
        ...occupati.map((o) => ({ from: parseISO(o.dal), to: parseISO(o.al) })),
    ], [occupati]);

    const priceInfo = formatAnnuncioPrice(annuncio);
    const giorni = range?.from && range?.to ? differenceInCalendarDays(range.to, range.from) + 1 : range?.from ? 1 : 0;
    const totale = giorni && !priceInfo.isChiediInfo
        ? stimaTotale(annuncio.prezzo, annuncio.unita, giorni, annuncio.modalita_prezzo)
        : null;
    const totaleCalc = totale !== null && !priceInfo.isChiediInfo
        ? calcolaPrezzoOpzioneIva(totale, applicaIva)
        : null;

    const overlapsBooked = (from, to) => occupati.some((o) => parseISO(o.dal) <= to && parseISO(o.al) >= from);

    const prenota = async () => {
        if (!user) return navigate("/login");
        if (user.role !== "privato") {
            toast.info("Solo gli account privati possono prenotare un noleggio");
            return;
        }
        const from = range.from, to = range.to || range.from;
        if (overlapsBooked(from, to)) {
            toast.error("Il periodo scelto include giorni già occupati");
            return;
        }
        setBusy(true);
        try {
            const { data } = await api.post(`/annunci/${annuncio.id}/prenotazioni`, {
                dal: format(from, "yyyy-MM-dd"), al: format(to, "yyyy-MM-dd"), nota: nota.trim() || null,
            });
            toast.success("Richiesta di noleggio inviata! L'azienda la confermerà a breve.");
            setRange(undefined);
            setNota("");
            loadDisp();
            onBooked?.(data);
        } catch (e) {
            toast.error(formatApiError(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-4 sm:p-8" data-testid="noleggio-calendar">
            <h2 className="font-display font-bold text-white text-xl flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-brand" /> Disponibilità e prenotazione
            </h2>
            <p className="mt-1 text-sm text-slate-400">Seleziona il primo e l'ultimo giorno di noleggio. I giorni in grigio sono già occupati.</p>
            <div className="mt-5 flex flex-col lg:flex-row gap-6">
                <div className="rounded-2xl border border-white/10 bg-navy/60 p-2 self-start w-full lg:w-auto max-w-full overflow-x-auto">
                    <Calendar
                        mode="range"
                        locale={it}
                        selected={range}
                        onSelect={setRange}
                        disabled={disabled}
                        numberOfMonths={1}
                        fromDate={startOfToday()}
                        toDate={addDays(startOfToday(), 365)}
                        className="text-white"
                        classNames={{
                            day_selected: "bg-brand text-white hover:bg-brand hover:text-white focus:bg-brand",
                            day_range_middle: "aria-selected:bg-brand/25 aria-selected:text-white",
                            day_today: "border border-brand/60 text-white",
                            day_disabled: "text-slate-600 line-through opacity-60",
                            head_cell: "text-slate-500 rounded-md w-8 font-normal text-[0.8rem]",
                            caption_label: "text-sm font-semibold text-white capitalize",
                            nav_button: "h-7 w-7 bg-transparent p-0 text-slate-300 hover:text-white border border-white/10 rounded-md inline-flex items-center justify-center",
                        }}
                    />
                </div>
                <div className="flex-1 flex flex-col">
                    <div className="rounded-2xl border border-white/10 bg-navy/60 p-4 text-sm" data-testid="noleggio-riepilogo">
                        {giorni === 0 ? (
                            <p className="text-slate-400">
                                {priceInfo.isChiediInfo
                                    ? "Nessuna data selezionata. Tariffa su richiesta (Chiedi info)."
                                    : `Nessuna data selezionata · Tariffa ${priceInfo.text}.`}
                            </p>
                        ) : (
                            <>
                                <p className="text-slate-300">
                                    <span className="font-semibold text-white">{format(range.from, "d MMM yyyy", { locale: it })}</span>
                                    {range.to && range.to !== range.from && <> → <span className="font-semibold text-white">{format(range.to, "d MMM yyyy", { locale: it })}</span></>}
                                </p>
                                <p className="mt-1 text-slate-400" data-testid="noleggio-giorni">
                                    {giorni} {giorni === 1 ? "giorno" : "giorni"} · {priceInfo.isChiediInfo ? "Tariffa su richiesta" : priceInfo.text}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <p className="font-display font-black text-2xl text-brand" data-testid="noleggio-totale">
                                        {priceInfo.isChiediInfo
                                            ? "Chiedi info"
                                            : totaleCalc
                                              ? formatEuroValue(totaleCalc.totale)
                                              : totale !== null
                                                ? eur(totale)
                                                : priceInfo.text}
                                    </p>
                                    {totale !== null && !priceInfo.isChiediInfo && (
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={applicaIva}
                                            onClick={() => setApplicaIva((prev) => !prev)}
                                            data-testid="noleggio-totale-iva-toggle"
                                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                                applicaIva
                                                    ? "border-[#FF5500] bg-[#FF5500]/15 text-[#FF5500]"
                                                    : "border-white/15 bg-navy/80 text-slate-300 hover:border-white/30 hover:text-white"
                                            }`}
                                        >
                                            + IVA {applicaIva ? "ON" : "OFF"}
                                        </button>
                                    )}
                                </div>
                                {totaleCalc && (
                                    <p className="mt-1 text-xs font-medium text-slate-300" data-testid="noleggio-totale-iva">
                                        {applicaIva
                                            ? `Imponibile ${formatEuroValue(totaleCalc.imponibile)} + IVA ${totaleCalc.aliquota}% (${formatEuroValue(totaleCalc.iva)}) = ${formatEuroValue(totaleCalc.totale)}`
                                            : `Prezzo invariato: ${formatEuroValue(totaleCalc.totale)} (+ IVA disattivato)`}
                                    </p>
                                )}
                                <p className="text-xs text-slate-500">
                                    {priceInfo.isChiediInfo
                                        ? "Tariffa su richiesta: l'azienda confermerà il preventivo esatto."
                                        : priceInfo.unit === "ora"
                                          ? "Tariffa oraria: il totale effettivo verrà confermato dall'azienda in base alle ore di utilizzo."
                                          : "Stima indicativa, da confermare con l'azienda."}
                                </p>
                            </>
                        )}
                    </div>
                    <Textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} data-testid="noleggio-nota-input"
                        placeholder="Nota per l'azienda (indirizzo cantiere, orario di consegna…)" className="mt-3 bg-navy/70 border-white/10 text-white placeholder:text-slate-500" />
                    <Button disabled={giorni === 0 || busy} onClick={prenota} data-testid="noleggio-prenota-button"
                        className="mt-3 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold shadow-lg shadow-brand/25">
                        {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CalendarDays className="h-4 w-4 mr-2" />}
                        {user ? (priceInfo.isChiediInfo ? "Invia richiesta info" : "Richiedi prenotazione") : "Accedi per prenotare"}
                    </Button>
                    {occupati.length > 0 && (
                        <p className="mt-3 text-xs text-slate-500" data-testid="noleggio-occupati">
                            Periodi già prenotati: {occupati.map((o) => `${format(parseISO(o.dal), "d/M")}–${format(parseISO(o.al), "d/M")}`).join(", ")}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
