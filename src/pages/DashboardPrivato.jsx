import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Plus, Bell, FileText, Clock, MapPin, Check, Handshake, MessageSquareHeart, Heart, CalendarDays, Tag, ShieldCheck, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, formatApiError, getCanonicalOrigin } from "@/lib/api";
import { validateAndNormalizePhone } from "@/lib/phone";
import { prepareWorkPhotoFile } from "@/lib/img";
import { useAuth } from "@/context/AuthContext";
import { AziendaAvatar, VerifiedBadge } from "@/components/AziendaUi";
import { Stars, StarInput } from "@/components/StarRating";
import ChatDialog from "@/components/ChatDialog";
import { PreferiteList } from "@/components/PreferiteList";
import { PrenotazioniList } from "@/components/PrenotazioniList";
import { VenditePrivato } from "@/components/VenditePrivato";
import RichiestaFotoGallery from "@/components/RichiestaFotoGallery";

const STATO_STYLES = {
    aperta: "bg-blue-500/15 text-blue-400",
    in_lavorazione: "bg-amber-500/15 text-amber-400",
    chiusa: "border border-white/15 bg-white/5 text-slate-300",
};

const STATO_LABELS = { aperta: "Aperta", in_lavorazione: "In lavorazione", chiusa: "Chiusa" };

function RecensioneBox({ richiesta, accettata, onDone }) {
    const [voto, setVoto] = useState(5);
    const [commento, setCommento] = useState("");
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        if (commento.trim().length < 5) {
            toast.error("Scrivi un commento di almeno 5 caratteri");
            return;
        }
        setBusy(true);
        try {
            await api.post(`/risposte/${accettata.id}/recensione`, { voto, commento: commento.trim() });
            toast.success("Grazie! La tua recensione è stata pubblicata.");
            onDone();
        } catch (e) {
            toast.error(formatApiError(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="rounded-2xl border border-brand/40 bg-brand/5 p-5" data-testid={`review-box-${richiesta.id}`}>
            <p className="font-display font-bold text-white text-sm flex items-center gap-2">
                <MessageSquareHeart className="h-4 w-4 text-brand" /> Lavoro completato? Lascia una recensione
            </p>
            <p className="text-xs text-slate-400 mt-1">La tua opinione aiuta altri privati a scegliere con fiducia.</p>
            <div className="mt-3">
                <StarInput value={voto} onChange={setVoto} testPrefix={`review-${richiesta.id}`} />
            </div>
            <Textarea
                rows={2}
                value={commento}
                onChange={(e) => setCommento(e.target.value)}
                data-testid={`review-comment-input-${richiesta.id}`}
                placeholder="Com'è andata l'intervento? Tempi, qualità, prezzo…"
                className="mt-3 bg-navy/70 border-white/10 text-white placeholder:text-slate-500"
            />
            <Button size="sm" disabled={busy} onClick={submit} data-testid={`review-submit-${richiesta.id}`}
                className="mt-3 rounded-full bg-brand hover:bg-brand-dark text-white font-semibold">
                {busy ? "Pubblicazione…" : "Pubblica recensione"}
            </Button>
        </div>
    );
}

export default function DashboardPrivato() {
    const { user, refreshMe } = useAuth();
    const [searchParams] = useSearchParams();
    const initialTabParam = searchParams.get("tab") || "";
    const validTabs = ["richieste", "preferite", "noleggi", "vendo", "notifiche"];
    const initialTab = validTabs.includes(initialTabParam) ? initialTabParam : "richieste";
    const [activeTab, setActiveTab] = useState(initialTab);

    useEffect(() => {
        if (validTabs.includes(initialTabParam)) {
            setActiveTab(initialTabParam);
        }
    }, [initialTabParam]);
    const [richieste, setRichieste] = useState(null);
    const [notifiche, setNotifiche] = useState([]);
    const [unreadChat, setUnreadChat] = useState({});
    const [preferite, setPreferite] = useState(null);
    const [prenotazioni, setPrenotazioni] = useState(null);
    const [photoBusyId, setPhotoBusyId] = useState(null);
    const [photoErrorByReq, setPhotoErrorByReq] = useState({});
    const [phoneInput, setPhoneInput] = useState("");
    const [phoneBusy, setPhoneBusy] = useState(false);
    const [phoneError, setPhoneError] = useState("");

    const saveMissingPhone = async (e) => {
        e.preventDefault();
        setPhoneError("");
        const check = validateAndNormalizePhone(phoneInput);
        if (!check.valid) {
            setPhoneError(check.error);
            return;
        }
        setPhoneBusy(true);
        try {
            await api.patch("/auth/me/telefono", { telefono: check.normalized });
            toast.success("Numero di telefono salvato.");
            setPhoneInput("");
            await refreshMe();
        } catch (err) {
            const msg = formatApiError(err);
            setPhoneError(msg);
            toast.error(msg);
        } finally {
            setPhoneBusy(false);
        }
    };

    const load = useCallback(async () => {
        if (!user?.id) return;
        const [rRes, nRes, uRes, pRes, bRes] = await Promise.allSettled([
            api.get("/richieste/mine"),
            api.get("/notifiche"),
            api.get("/chat/unread-count"),
            api.get("/preferiti"),
            api.get("/prenotazioni/mine"),
        ]);
        setRichieste(rRes.status === "fulfilled" && Array.isArray(rRes.value?.data) ? rRes.value.data : []);
        setNotifiche(nRes.status === "fulfilled" && Array.isArray(nRes.value?.data) ? nRes.value.data : []);
        setUnreadChat(uRes.status === "fulfilled" && uRes.value?.data?.per_risposta ? uRes.value.data.per_risposta : {});
        setPreferite(pRes.status === "fulfilled" && Array.isArray(pRes.value?.data) ? pRes.value.data : []);
        setPrenotazioni(bRes.status === "fulfilled" && Array.isArray(bRes.value?.data) ? bRes.value.data : []);
    }, [user?.id]);

    useEffect(() => { load(); }, [load]);

    const [payingId, setPayingId] = useState(null);
    const pagaCaparra = async (id) => {
        setPayingId(id);
        try {
            const { data } = await api.post(`/prenotazioni/${id}/caparra/checkout`, { origin_url: getCanonicalOrigin() });
            window.location.href = data.checkout_url;
        } catch (e) {
            toast.error(formatApiError(e));
            setPayingId(null);
        }
    };

    const annullaPrenotazione = async (id) => {
        try {
            const { data } = await api.post(`/prenotazioni/${id}/annulla`);
            setPrenotazioni((prev) => (Array.isArray(prev) ? prev : []).map((x) => (x.id === id ? data : x)));
            toast.success("Prenotazione annullata");
        } catch (e) {
            toast.error(formatApiError(e));
        }
    };

    const rimuoviPreferita = async (id, nome) => {
        try {
            await api.delete(`/preferiti/${id}`);
            setPreferite((prev) => (Array.isArray(prev) ? prev : []).filter((a) => a.id !== id));
            toast.success(`${nome} rimossa dalle preferite`);
        } catch (e) {
            toast.error(formatApiError(e));
        }
    };

    const accetta = async (rispostaId) => {
        try {
            await api.post(`/risposte/${rispostaId}/accetta`);
            toast.success("Preventivo accettato! L'azienda ti contatterà a breve.");
            load();
        } catch (e) {
            toast.error(formatApiError(e));
        }
    };

    const segnaLetta = async (id) => {
        await api.post(`/notifiche/${id}/letta`).catch(() => {});
        load();
    };

    const handleAddRequestPhotos = async (richiestaId, files, existingCount = 0) => {
        setPhotoErrorByReq((prev) => ({ ...prev, [richiestaId]: "" }));
        const remaining = 6 - existingCount;
        if (remaining <= 0) {
            const msg = "Massimo 6 foto per richiesta.";
            setPhotoErrorByReq((prev) => ({ ...prev, [richiestaId]: msg }));
            toast.error(msg);
            return;
        }
        setPhotoBusyId(richiestaId);
        try {
            const fd = new FormData();
            let validCount = 0;
            for (const rawFile of files.slice(0, remaining)) {
                try {
                    const prepared = await prepareWorkPhotoFile(rawFile);
                    fd.append("files", prepared.file, prepared.name || prepared.file.name || "foto.jpg");
                    validCount++;
                } catch (err) {
                    const msg = err?.message || `File "${rawFile.name}" non valido.`;
                    setPhotoErrorByReq((prev) => ({ ...prev, [richiestaId]: msg }));
                    toast.error(msg);
                }
            }
            if (validCount === 0) return;

            const { data } = await api.post(`/richieste/${richiestaId}/foto`, fd);
            setRichieste((prev) =>
                (Array.isArray(prev) ? prev : []).map((item) =>
                    item.id === richiestaId ? { ...item, foto: Array.isArray(data?.foto) ? data.foto : item.foto } : item
                )
            );
            toast.success(`${validCount} ${validCount === 1 ? "foto caricata" : "foto caricate"} con successo.`);
        } catch (err) {
            const msg = formatApiError(err);
            setPhotoErrorByReq((prev) => ({ ...prev, [richiestaId]: msg }));
            toast.error(msg);
        } finally {
            setPhotoBusyId(null);
        }
    };

    const handleDeleteRequestPhoto = async (richiestaId, fotoId) => {
        setPhotoErrorByReq((prev) => ({ ...prev, [richiestaId]: "" }));
        setPhotoBusyId(richiestaId);
        try {
            const { data } = await api.delete(`/richieste/${richiestaId}/foto/${fotoId}`);
            setRichieste((prev) =>
                (Array.isArray(prev) ? prev : []).map((item) =>
                    item.id === richiestaId ? { ...item, foto: Array.isArray(data?.foto) ? data.foto : [] } : item
                )
            );
            toast.success("Foto rimossa.");
        } catch (err) {
            const msg = formatApiError(err);
            setPhotoErrorByReq((prev) => ({ ...prev, [richiestaId]: msg }));
            toast.error(msg);
        } finally {
            setPhotoBusyId(null);
        }
    };

    return (
        <div className="min-h-screen bg-navy grid-pattern px-4 pt-32 pb-24" data-testid="dashboard-privato">
            <div className="max-w-5xl mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">Area privati</p>
                        <div className="mt-1 flex flex-wrap items-center gap-3">
                            <h1 className="font-display font-black text-3xl text-white tracking-tight">Ciao {user?.name}</h1>
                            {user?.verified || user?.verificato ? (
                                <span
                                    data-testid="privato-verified-badge"
                                    className="inline-flex items-center gap-1 rounded-full bg-brand/10 border border-brand/40 px-2.5 py-0.5 text-xs font-semibold text-brand"
                                >
                                    <ShieldCheck className="h-3.5 w-3.5" /> Privato verificato
                                </span>
                            ) : (
                                <span
                                    data-testid="privato-pending-badge"
                                    className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-xs font-medium text-slate-400"
                                >
                                    <Clock className="h-3.5 w-3.5" /> In attesa di verifica
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button asChild data-testid="dashboard-new-request-button"
                            className="rounded-full bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                            <Link to="/nuova-richiesta"><Plus className="h-4 w-4 mr-1.5" /> Nuova richiesta</Link>
                        </Button>
                    </div>
                </div>

                {user && !String(user?.telefono || "").trim() && (
                    <form
                        onSubmit={saveMissingPhone}
                        data-testid="privato-missing-phone-banner"
                        className="mt-6 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                    >
                        <div className="flex items-start gap-3">
                            <Phone className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-sm font-semibold text-white">
                                    Aggiungi il tuo numero di telefono / WhatsApp
                                </p>
                                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                                    Serve esclusivamente per inviare il messaggio di verifica del profilo e le richieste di recensione su WhatsApp. Non viene rivenduto a terzi.
                                </p>
                                {phoneError && (
                                    <p className="text-xs text-red-400 mt-1.5" data-testid="privato-missing-phone-error">
                                        {phoneError}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 md:w-auto w-full">
                            <Input
                                type="tel"
                                autoComplete="tel"
                                inputMode="tel"
                                value={phoneInput}
                                onChange={(e) => {
                                    setPhoneInput(e.target.value);
                                    if (phoneError) setPhoneError("");
                                }}
                                placeholder="+39 340 123 4567"
                                data-testid="privato-missing-phone-input"
                                aria-invalid={Boolean(phoneError)}
                                className="bg-navy/80 border-white/15 text-white placeholder:text-slate-500 sm:w-48"
                            />
                            <Button
                                type="submit"
                                size="sm"
                                disabled={phoneBusy}
                                data-testid="privato-missing-phone-save"
                                className="rounded-full bg-brand hover:bg-brand-dark text-white font-semibold px-5"
                            >
                                {phoneBusy ? "Salvataggio…" : "Salva"}
                            </Button>
                        </div>
                    </form>
                )}

                <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-8">
                    <TabsList className="bg-navy-700 border border-white/10 max-w-full overflow-x-auto justify-start">
                        <TabsTrigger value="richieste" data-testid="dashboard-privato-tab-requests" className="shrink-0 data-[state=active]:text-white">
                            <FileText className="h-4 w-4 mr-1.5" /> Le mie richieste
                        </TabsTrigger>
                        <TabsTrigger value="preferite" data-testid="dashboard-privato-tab-preferite" className="shrink-0 data-[state=active]:text-white">
                            <Heart className="h-4 w-4 mr-1.5" /> Preferite
                            {Array.isArray(preferite) && preferite.length > 0 && <span className="ml-1.5 rounded-full bg-brand/20 text-brand text-[11px] font-bold px-1.5">{preferite.length}</span>}
                        </TabsTrigger>
                        <TabsTrigger value="noleggi" data-testid="dashboard-privato-tab-noleggi" className="shrink-0 data-[state=active]:text-white">
                            <CalendarDays className="h-4 w-4 mr-1.5" /> Noleggi
                            {Array.isArray(prenotazioni) && prenotazioni.some((p) => p.stato === "richiesta") && <span className="ml-1.5 h-2 w-2 rounded-full bg-amber-400 inline-block" />}
                        </TabsTrigger>
                        <TabsTrigger value="vendo" data-testid="dashboard-privato-tab-vendo" className="shrink-0 data-[state=active]:text-white">
                            <Tag className="h-4 w-4 mr-1.5" /> Vendo
                        </TabsTrigger>
                        <TabsTrigger value="notifiche" data-testid="dashboard-privato-tab-notifications" className="shrink-0 data-[state=active]:text-white">
                            <Bell className="h-4 w-4 mr-1.5" /> Notifiche
                            {Array.isArray(notifiche) && notifiche.some((n) => !n.letto) && <span className="ml-1.5 h-2 w-2 rounded-full bg-brand inline-block" />}
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="richieste" className="mt-6 space-y-6">
                        {Array.isArray(richieste) && richieste.length === 0 && (
                            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-10 text-center" data-testid="dashboard-privato-empty">
                                <Handshake className="h-10 w-10 text-slate-500 mx-auto" />
                                <h3 className="mt-4 font-display font-bold text-white text-lg">Nessuna richiesta ancora</h3>
                                <p className="mt-1 text-sm text-slate-400">Crea la prima richiesta: è gratuito e senza impegno.</p>
                                <Button asChild className="mt-5 rounded-full bg-brand hover:bg-brand-dark text-white font-semibold">
                                    <Link to="/nuova-richiesta">Richiedi un preventivo</Link>
                                </Button>
                            </div>
                        )}
                        {(Array.isArray(richieste) ? richieste : []).map((r) => {
                            const risposte = Array.isArray(r?.risposte) ? r.risposte : [];
                            const accettata = risposte.find((x) => x.stato === "accettata");
                            return (
                                <div key={r.id} className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-7" data-testid={`richiesta-card-${r.id}`}>
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <h3 className="font-display font-bold text-white text-lg">
                                                {r.titolo}
                                                {r.urgente && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white align-middle"><SirenDot /> URGENTE</span>}
                                            </h3>
                                            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                                                <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-brand" /> {r.zona}</span>
                                                <span className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5">{r.categoria}</span>
                                                {r.sottocategoria && (
                                                    <span className="rounded-full bg-brand/10 border border-brand/30 text-brand px-2 py-0.5">{r.sottocategoria}</span>
                                                )}
                                                {r.budget && <span className="flex items-center gap-1">Budget: {r.budget}</span>}
                                            </div>
                                        </div>
                                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATO_STYLES[r.stato]}`}>
                                            {STATO_LABELS[r.stato]}
                                        </span>
                                    </div>
                                    <p className="mt-3 text-sm text-slate-300 leading-relaxed">{r.descrizione}</p>
                                    <RichiestaFotoGallery
                                        foto={r.foto}
                                        titolo={r.titolo}
                                        editable
                                        maxPhotos={6}
                                        busy={photoBusyId === r.id}
                                        error={photoErrorByReq[r.id] || ""}
                                        onUploadFiles={(files) => handleAddRequestPhotos(r.id, files, (r.foto || []).length)}
                                        onDeletePhoto={(fotoId) => handleDeleteRequestPhoto(r.id, fotoId)}
                                    />

                                    <div className="mt-5 space-y-3" data-testid={`risposte-list-${r.id}`}>
                                        {risposte.map((ris) => (
                                            <div key={ris.id} className="rounded-2xl border border-white/10 bg-navy/60 p-5" data-testid={`risposta-card-${ris.id}`}>
                                                <div className="flex flex-wrap items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3">
                                                        <AziendaAvatar nome={ris.azienda_nome} size="h-10 w-10 text-sm" />
                                                        <div>
                                                            <p className="font-semibold text-white text-sm flex items-center gap-2">
                                                                {ris.azienda_nome} <VerifiedBadge verified={ris.azienda_verified} />
                                                            </p>
                                                            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                                                <Clock className="h-3 w-3" /> Esecuzione in {ris.durata_giorni} giorni
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="font-display font-black text-xl text-brand" data-testid={`risposta-price-${ris.id}`}>
                                                            € {ris.prezzo.toLocaleString("it-IT", { minimumFractionDigits: 0 })}
                                                        </p>
                                                    </div>
                                                </div>
                                                <p className="mt-3 text-sm text-slate-300">{ris.messaggio}</p>
                                                <div className="mt-4 flex items-center gap-2">
                                                    <ChatDialog rispostaId={ris.id} titolo={r.titolo} counterpart={ris.azienda_nome} senderRole="privato" />
                                                    {unreadChat[ris.id] > 0 && (
                                                        <span data-testid={`unread-badge-card-${ris.id}`} className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-brand text-white text-[11px] font-bold">
                                                            {unreadChat[ris.id]}
                                                        </span>
                                                    )}
                                                </div>
                                                {ris.stato === "inviata" && r.stato !== "chiusa" && (
                                                    <Button size="sm" data-testid={`accetta-button-${ris.id}`} onClick={() => accetta(ris.id)}
                                                        className="mt-4 rounded-full bg-brand hover:bg-brand-dark text-white font-semibold">
                                                        <Check className="h-4 w-4 mr-1" /> Accetta preventivo
                                                    </Button>
                                                )}
                                                {ris.stato === "accettata" && <span className="mt-3 inline-block rounded-full border border-brand/40 bg-brand/15 text-brand text-xs font-semibold px-3 py-1">Accettato</span>}
                                                {ris.stato === "rifiutata" && <span className="mt-3 inline-block rounded-full bg-white/5 text-slate-500 text-xs font-semibold px-3 py-1">Non accettato</span>}
                                            </div>
                                        ))}
                                        {risposte.length === 0 && (
                                            <p className="text-sm text-slate-500 border border-dashed border-white/10 rounded-2xl p-5 text-center">
                                                Le aziende della zona stanno valutando la tua richiesta… i preventivi appariranno qui.
                                            </p>
                                        )}
                                    </div>

                                    {r.stato === "chiusa" && accettata && !r.recensione && (
                                        <div className="mt-5">
                                            <RecensioneBox richiesta={r} accettata={accettata} onDone={load} />
                                        </div>
                                    )}
                                    {r.recensione && (
                                        <div className="mt-5 rounded-2xl border border-white/10 bg-navy/60 p-5" data-testid={`review-given-${r.id}`}>
                                            <p className="text-sm font-semibold text-white flex items-center gap-2">
                                                <MessageSquareHeart className="h-4 w-4 text-brand" /> La tua recensione
                                            </p>
                                            <div className="mt-2"><Stars value={r.recensione.voto} /></div>
                                            <p className="mt-2 text-sm text-slate-300">{r.recensione.commento}</p>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </TabsContent>

                    <TabsContent value="preferite" className="mt-6" data-testid="dashboard-preferite">
                        <PreferiteList items={preferite} onRemove={rimuoviPreferita} />
                    </TabsContent>

                    <TabsContent value="noleggi" className="mt-6" data-testid="dashboard-noleggi">
                        <PrenotazioniList items={prenotazioni} ruolo="privato" onAnnulla={annullaPrenotazione} onPagaCaparra={pagaCaparra} payingId={payingId}
                            onRecensita={(id, rec) => setPrenotazioni((prev) => (Array.isArray(prev) ? prev : []).map((x) => (x.id === id ? { ...x, recensione: rec } : x)))} />
                    </TabsContent>

                    <TabsContent value="vendo" className="mt-6" data-testid="dashboard-vendo">
                        <VenditePrivato />
                    </TabsContent>

                    <TabsContent value="notifiche" className="mt-6 space-y-3" data-testid="dashboard-notifiche-list">
                        {(!Array.isArray(notifiche) || notifiche.length === 0) && <p className="text-sm text-slate-500">Nessuna notifica per ora.</p>}
                        {(Array.isArray(notifiche) ? notifiche : []).map((n) => (
                            <div key={n.id} className={`rounded-2xl border p-5 flex items-start justify-between gap-4 ${n.letto ? "border-white/5 bg-navy-700/40" : "border-brand/30 bg-brand/5"}`} data-testid={`notifica-card-${n.id}`}>
                                <div>
                                    <p className="font-semibold text-white text-sm">{n.titolo}</p>
                                    <p className="mt-1 text-sm text-slate-400">{n.testo}</p>
                                </div>
                                {!n.letto && (
                                    <Button size="sm" variant="ghost" data-testid={`notifica-read-${n.id}`} onClick={() => segnaLetta(n.id)} className="text-brand hover:text-white shrink-0">
                                        Segna letta
                                    </Button>
                                )}
                            </div>
                        ))}
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    );
}

function SirenDot() {
    return <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current"><path d="M12 2a1 1 0 011 1v2a1 1 0 11-2 0V3a1 1 0 011-1zm7 9a1 1 0 011 1 8 8 0 01-16 0 1 1 0 112 0 6 6 0 0012 0 1 1 0 011-1z" /></svg>;
}
