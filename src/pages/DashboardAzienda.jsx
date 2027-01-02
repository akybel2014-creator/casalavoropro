import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useNavigate, Navigate } from "react-router-dom";
import { toast } from "sonner";
import { Briefcase, Building2, ShieldCheck, MapPin, Mail, Phone, Send, Check, Loader2, Siren, ImagePlus, Trash2, Camera, Truck, Megaphone, Plus, Heart, Bell, Link2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, formatApiError, getCanonicalOrigin } from "@/lib/api";
import { validateAndNormalizePhone } from "@/lib/phone";
import { useAuth } from "@/context/AuthContext";
import {
    filterSubcategoriesOnCategoryToggle,
    getSubcategoriesForList,
    hasCorsiCategorySelected,
    isCorsiCategory,
} from "@/lib/serviceCategories";
import { useServiceCategoryMeta } from "@/lib/useCategories";
import CorsiFormazioneSelector from "@/components/CorsiFormazioneSelector";
import RegisterCategorySelector from "@/components/RegisterCategorySelector";
import { prepareWorkPhotoFile } from "@/lib/img";
import { compressLogoToWebpFile } from "@/lib/media";
import LocationPicker from "@/components/LocationPicker";
import ChatDialog from "@/components/ChatDialog";
import { AnnunciPanel } from "@/components/AnnunciPanel";
import { AnnuncioCard, resolveFotoPath } from "@/components/AnnuncioCard";
import { OfferteLavoroPanel } from "@/components/OfferteLavoroPanel";
import { InterventiPanel } from "@/components/InterventiPanel";
import RichiestaFotoGallery from "@/components/RichiestaFotoGallery";

const inputCls = "bg-navy/70 border-white/10 text-white placeholder:text-slate-500";

function RispondiDialog({ richiesta, onDone }) {
    const [open, setOpen] = useState(false);
    const [prezzo, setPrezzo] = useState("");
    const [durata, setDurata] = useState("3");
    const [messaggio, setMessaggio] = useState("");
    const [busy, setBusy] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            await api.post(`/richieste/${richiesta.id}/risposte`, {
                prezzo: parseFloat(prezzo), messaggio, durata_giorni: parseInt(durata, 10),
            });
            toast.success("Preventivo inviato al cliente!");
            setOpen(false);
            setPrezzo(""); setDurata("3"); setMessaggio("");
            onDone();
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="sm" data-testid={`respond-button-${richiesta.id}`}
                    className="rounded-full bg-brand hover:bg-brand-dark text-white font-semibold">
                    <Send className="h-3.5 w-3.5 mr-1.5" /> Invia preventivo
                </Button>
            </DialogTrigger>
            <DialogContent className="bg-navy-700 border-white/10 text-white max-h-[90vh] overflow-y-auto" data-testid={`respond-dialog-${richiesta.id}`}>
                <DialogHeader>
                    <DialogTitle className="font-display">Preventivo per: {richiesta.titolo}</DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4" data-testid="respond-form">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                            <Label className="text-slate-300">Prezzo (EUR)</Label>
                            <Input required type="number" step="0.01" min="1" data-testid="respond-price-input" value={prezzo} onChange={(e) => setPrezzo(e.target.value)} placeholder="2450" className={inputCls} />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-slate-300">Durata (giorni)</Label>
                            <Input required type="number" min="1" max="365" data-testid="respond-duration-input" value={durata} onChange={(e) => setDurata(e.target.value)} className={inputCls} />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label className="text-slate-300">Messaggio per il cliente</Label>
                        <Textarea required minLength={10} rows={4} data-testid="respond-message-input" value={messaggio} onChange={(e) => setMessaggio(e.target.value)}
                            placeholder="Descrivi cosa include il tuo preventivo: materiali, tempi, garanzie…" className={inputCls} />
                    </div>
                    <Button type="submit" disabled={busy} data-testid="respond-submit-button"
                        className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold">
                        {busy ? "Invio…" : "Invia preventivo"}
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export default function DashboardAzienda() {
    const { user, azienda, refreshMe } = useAuth();
    const { macroGroups: liveMacroGroups } = useServiceCategoryMeta();
    const [mine, setMine] = useState(azienda);
    const [feed, setFeed] = useState(null);
    const [preferiti, setPreferiti] = useState(null);
    const [notifiche, setNotifiche] = useState([]);
    const [unreadChat, setUnreadChat] = useState({});
    const [busy, setBusy] = useState(false);
    const [geoBusy, setGeoBusy] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [logoBusy, setLogoBusy] = useState(false);
    const fileRef = useRef(null);
    const logoRef = useRef(null);
    const { section } = useParams();
    const navigate = useNavigate();

    useEffect(() => {
        if (azienda) setMine((prev) => prev || azienda);
    }, [azienda]);

    const load = useCallback(async () => {
        if (!user?.id || user.role !== "azienda") return;
        const [mRes, fRes, uRes, nRes] = await Promise.allSettled([
            api.get("/aziende/mine"),
            api.get("/aziende/me/richieste"),
            api.get("/chat/unread-count"),
            api.get("/notifiche"),
        ]);

        if (mRes.status === "fulfilled" && mRes.value?.data) {
            setMine(mRes.value.data);
        } else if (azienda) {
            setMine(azienda);
        }

        if (fRes.status === "fulfilled" && Array.isArray(fRes.value?.data)) {
            setFeed(fRes.value.data);
        } else {
            setFeed([]);
        }

        if (uRes.status === "fulfilled" && uRes.value?.data) {
            setUnreadChat(uRes.value.data.per_risposta || {});
        } else {
            setUnreadChat({});
        }

        setNotifiche(nRes.status === "fulfilled" && Array.isArray(nRes.value?.data) ? nRes.value.data : []);
    }, [azienda, user?.id, user?.role]);

    useEffect(() => { load(); }, [load]);

    const segnaLetta = async (id) => {
        await api.post(`/notifiche/${id}/letta`).catch(() => {});
        setNotifiche((prev) => (Array.isArray(prev) ? prev.map((n) => (n.id === id ? { ...n, letto: true } : n)) : []));
    };

    const segnaTutteLette = async () => {
        await api.post("/notifiche/leggi-tutte").catch(() => {});
        setNotifiche((prev) => (Array.isArray(prev) ? prev.map((n) => ({ ...n, letto: true })) : []));
    };

    const loadPreferiti = useCallback(async () => {
        if (!user?.id || user.role !== "azienda") {
            setPreferiti([]);
            return;
        }
        try {
            const { data } = await api.get("/preferiti-annunci");
            setPreferiti(Array.isArray(data) ? data : []);
        } catch {
            setPreferiti([]);
        }
    }, [user?.id, user?.role]);

    useEffect(() => { if (section === "preferiti") loadPreferiti(); }, [section, loadPreferiti]);

    const rimuoviPreferito = async (a) => {
        try {
            await api.delete(`/preferiti-annunci/${a.id}`);
            setPreferiti((prev) => (prev || []).filter((x) => x.id !== a.id));
            toast.success("Rimosso dai preferiti.");
        } catch (e) { toast.error(formatApiError(e)); }
    };

    const saveProfile = async (e) => {
        e.preventDefault();
        const rawPhone = String(mine.telefono || "").trim();
        let normalizedPhone = "";
        if (rawPhone) {
            const check = validateAndNormalizePhone(rawPhone);
            if (!check.valid) {
                toast.error(check.error);
                return;
            }
            normalizedPhone = check.normalized;
        }
        setBusy(true);
        try {
            const body = {
                nome: mine.nome, descrizione: mine.descrizione, telefono: normalizedPhone,
                email: (mine.email || "").trim().toLowerCase(),
                pec: (mine.pec || "").trim().toLowerCase(),
                sito: mine.sito || "", piva: mine.piva || "",
                categorie: mine.categorie || [],
                sottocategorie: mine.sottocategorie || [],
                zone: mine.zone || [],
            };
            const { data } = await api.put("/aziende/mine", body);
            setMine(data);
            toast.success("Profilo aggiornato!");
            refreshMe();
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setBusy(false);
        }
    };

    const richiediVerifica = async () => {
        try {
            await api.post("/aziende/mine/verifica");
            toast.success("Richiesta di verifica inviata: il nostro staff controllera i documenti.");
            load();
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    const saveEmergenze = async () => {
        try {
            const { data } = await api.put("/aziende/mine", {
                emergenze: !!mine.emergenze,
                emergenze_weekend: !!mine.emergenze_weekend,
                emergenze_notturno: !!mine.emergenze_notturno,
                emergenze_telefono: mine.emergenze_telefono || "",
            });
            setMine(data);
            toast.success("Disponibilità emergenze aggiornata!");
            refreshMe();
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    const salvaPosizione = async (pos) => {
        setGeoBusy(true);
        try {
            const { data } = await api.put("/aziende/mine", { lat: pos.lat, lng: pos.lng });
            setMine(data);
            toast.success("Posizione aggiornata: ora i privati ti trovano con 'più vicine a me'.");
            refreshMe();
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setGeoBusy(false);
        }
    };

    const uploadFoto = async (e) => {
        const rawFiles = Array.from(e.target.files || []);
        if (rawFiles.length === 0) return;
        const currentCount = Array.isArray(mine?.foto) ? mine.foto.length : 0;
        if (currentCount + rawFiles.length > 6) {
            toast.error(`Puoi caricare al massimo 6 foto (ne hai già ${currentCount}).`);
            if (fileRef.current) fileRef.current.value = "";
            return;
        }
        setUploading(true);
        try {
            const fd = new FormData();
            for (const rawFile of rawFiles) {
                const prepared = await prepareWorkPhotoFile(rawFile);
                fd.append("files", prepared.file, prepared.name);
            }
            const { data } = await api.post("/aziende/mine/foto", fd);
            setMine((m) => ({ ...(m || {}), foto: data.foto }));
            toast.success("Foto caricate nel portfolio!");
            Promise.resolve(refreshMe()).catch(() => {});
        } catch (err) {
            toast.error(err?.response ? formatApiError(err) : (err?.message || "Errore caricamento foto."));
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = "";
        }
    };

    const eliminaFoto = async (fotoId) => {
        try {
            const { data } = await api.delete(`/aziende/mine/foto/${fotoId}`);
            setMine((m) => ({ ...(m || {}), foto: data.foto }));
            toast.success("Foto rimossa dal portfolio.");
            Promise.resolve(refreshMe()).catch(() => {});
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    const uploadLogo = async (e) => {
        const file = (e.target.files || [])[0];
        if (!file) return;
        setLogoBusy(true);
        try {
            const prepared = await compressLogoToWebpFile(file);
            const fd = new FormData();
            fd.append("file", prepared.file, prepared.name);
            const { data } = await api.post("/aziende/mine/logo", fd);
            setMine((m) => ({ ...(m || {}), logo: data.logo }));
            toast.success("Logo aggiornato!");
            Promise.resolve(refreshMe()).catch(() => {});
        } catch (err) {
            toast.error(err?.response ? formatApiError(err) : (err?.message || "Errore caricamento logo."));
        } finally {
            setLogoBusy(false);
            if (logoRef.current) logoRef.current.value = "";
        }
    };

    const eliminaLogo = async () => {
        setLogoBusy(true);
        try {
            await api.delete("/aziende/mine/logo");
            setMine((m) => ({ ...(m || {}), logo: null }));
            toast.success("Logo rimosso");
            Promise.resolve(refreshMe()).catch(() => {});
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setLogoBusy(false);
        }
    };

    const addCat = (c) => {
        const clean = String(c || "").trim();
        if (!clean) return;
        setMine((m) => {
            const cur = m?.categorie || [];
            if (cur.some((x) => x.toLowerCase() === clean.toLowerCase())) return m;
            return { ...m, categorie: [...cur, clean] };
        });
    };

    const removeCat = (c) =>
        setMine((m) => {
            const targetLow = String(c || "").trim().toLowerCase();
            const nextCats = (m?.categorie || []).filter((x) => x !== c);
            let nextSubs = m?.sottocategorie || [];
            const removedGroup = liveMacroGroups.find((g) => g.label.toLowerCase() === targetLow);
            if (removedGroup) {
                const stillSelectedSubs = new Set();
                for (const remainingCat of nextCats) {
                    const remLow = String(remainingCat || "").trim().toLowerCase();
                    const grp = liveMacroGroups.find((g) => g.label.toLowerCase() === remLow);
                    if (grp) {
                        for (const item of grp.items || []) {
                            stillSelectedSubs.add(String(item || "").trim().toLowerCase());
                        }
                    }
                }
                const removedSubSet = new Set(
                    (removedGroup.items || []).map((item) => String(item || "").trim().toLowerCase())
                );
                nextSubs = nextSubs.filter((s) => {
                    const sLow = String(s || "").trim().toLowerCase();
                    return !removedSubSet.has(sLow) || stillSelectedSubs.has(sLow);
                });
            } else {
                nextSubs = filterSubcategoriesOnCategoryToggle(nextCats, c, nextSubs);
            }
            return { ...m, categorie: nextCats, sottocategorie: nextSubs };
        });

    const addSub = (s) => {
        const clean = String(s || "").trim();
        if (!clean) return;
        setMine((m) => {
            const cur = m?.sottocategorie || [];
            if (cur.some((x) => x.toLowerCase() === clean.toLowerCase())) return m;
            return { ...m, sottocategorie: [...cur, clean] };
        });
    };

    const removeSub = (s) => {
        const target = String(s || "").trim().toLowerCase();
        setMine((m) => ({
            ...m,
            sottocategorie: (m?.sottocategorie || []).filter((x) => String(x || "").trim().toLowerCase() !== target),
        }));
    };

    const toggleSub = (s) =>
        setMine((m) => ({
            ...m,
            sottocategorie: m.sottocategorie?.includes(s)
                ? m.sottocategorie.filter((x) => x !== s)
                : [...(m.sottocategorie || []), s],
        }));

    const addCourse = (course) => {
        const clean = String(course || "").trim();
        if (!clean) return;
        setMine((m) => {
            const cur = m?.sottocategorie || [];
            if (cur.some((s) => s.toLowerCase() === clean.toLowerCase())) return m;
            return { ...m, sottocategorie: [...cur, clean] };
        });
    };

    const removeCourse = (course) => {
        const target = String(course || "").trim().toLowerCase();
        setMine((m) => ({
            ...m,
            sottocategorie: (m?.sottocategorie || []).filter((s) => s.toLowerCase() !== target),
        }));
    };

    const profileHasCorsi = hasCorsiCategorySelected(mine?.categorie || []);
    const availableSubcategories = [];

    const VER_STYLES = {
        none: ["border border-white/10 bg-white/5 text-slate-400", "Non richiesta"],
        pending: ["border border-white/15 bg-white/5 text-slate-300", "In attesa di verifica"],
        in_attesa: ["border border-white/15 bg-white/5 text-slate-300", "In attesa di revisione"],
        verificata: ["border border-brand/40 bg-brand/10 text-brand", "Verificata"],
        rifiutata: ["border border-white/15 bg-white/5 text-slate-300", "Non superata"],
    };

    const foto = mine?.foto || [];
    const isActive = !mine?.suspended;
    const isVerified = Boolean(mine?.is_verified ?? mine?.verificato ?? mine?.verificata ?? mine?.verified);
    const verStyle =
        VER_STYLES[mine?.verification_status] ||
        (isVerified ? VER_STYLES.verificata : VER_STYLES.pending);
    const KNOWN_SECTIONS = ["nuovo-intervento", "cerca-operai", "profilo", "annunci", "richieste", "preferiti", "notifiche"];
    if (section && !KNOWN_SECTIONS.includes(section)) return <Navigate to="/dashboard" replace />;
    const activeSection = section || "richieste";
    const openLeadsCount = Array.isArray(feed) ? feed.filter((r) => !r.risposto && r.stato !== "chiusa").length : 0;
    const unreadNotifCount = Array.isArray(notifiche) ? notifiche.filter((n) => !n.letto).length : 0;

    return (
        <div className="min-h-screen bg-navy grid-pattern px-4 pt-32 pb-24" data-testid="dashboard-azienda">
            <div className="max-w-5xl mx-auto">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 max-w-full">
                        <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">Area aziende</p>
                        <h1 className="mt-1 font-display font-black text-2xl sm:text-3xl text-white tracking-tight break-words">{mine?.nome}</h1>
                        {(mine?.email || mine?.pec) && (
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-300 max-w-full">
                                {mine?.email && (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-navy-700/70 px-2.5 py-1 max-w-full min-w-0">
                                        <Mail className="h-3.5 w-3.5 text-brand shrink-0" />
                                        <span className="text-slate-400 shrink-0">Email:</span>
                                        <span className="text-slate-100 break-all">{mine.email}</span>
                                    </span>
                                )}
                                {mine?.pec && (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-brand/30 bg-brand/10 px-2.5 py-1 max-w-full min-w-0">
                                        <span className="font-bold uppercase tracking-wider text-brand text-[10px] shrink-0">PEC</span>
                                        <span className="text-slate-100 break-all">{mine.pec}</span>
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            data-testid="dashboard-copy-platform-review-link"
                            onClick={async () => {
                                const url = `${getCanonicalOrigin()}/recensione-piattaforma?ruolo=azienda`;
                                try {
                                    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                                        await navigator.clipboard.writeText(url);
                                    } else if (typeof document !== "undefined") {
                                        const ta = document.createElement("textarea");
                                        ta.value = url;
                                        ta.setAttribute("readonly", "");
                                        ta.style.position = "fixed";
                                        ta.style.opacity = "0";
                                        document.body.appendChild(ta);
                                        ta.select();
                                        document.execCommand("copy");
                                        document.body.removeChild(ta);
                                    }
                                    toast.success("Link recensione piattaforma copiato.");
                                } catch {
                                    toast.error("Impossibile copiarlo automaticamente. URL: " + url);
                                }
                            }}
                            className="rounded-full border-brand/40 bg-brand/10 text-brand hover:bg-brand/20 hover:text-brand text-xs font-semibold"
                        >
                            <Link2 className="h-3.5 w-3.5 mr-1.5" />
                            Copia link recensione piattaforma
                        </Button>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${verStyle[0]}`}>
                            {verStyle[1]}
                        </span>
                    </div>
                </div>

                {mine && !String(mine?.telefono || user?.telefono || "").trim() && section !== "profilo" && (
                    <div
                        data-testid="azienda-missing-phone-banner"
                        className="mt-6 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                        <div className="flex items-start gap-3">
                            <Phone className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-sm font-semibold text-white">
                                    Aggiungi il numero di telefono / WhatsApp
                                </p>
                                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                                    Serve esclusivamente per inviare il messaggio di verifica del profilo e le richieste di recensione su WhatsApp. Non viene rivenduto a terzi.
                                </p>
                            </div>
                        </div>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => navigate("/dashboard/profilo")}
                            data-testid="azienda-missing-phone-cta"
                            className="shrink-0 rounded-full bg-brand hover:bg-brand-dark text-white font-semibold"
                        >
                            Aggiungi numero
                        </Button>
                    </div>
                )}

                <Tabs
                    value={activeSection}
                    onValueChange={(val) => navigate(`/dashboard/${val}`)}
                    className="mt-8"
                >
                    <TabsList
                        data-testid="azienda-quick-actions"
                        className="bg-navy-700 border border-white/10 max-w-full overflow-x-auto justify-start"
                    >
                        <TabsTrigger value="richieste" data-testid="box-richieste-preventivo" className="shrink-0 data-[state=active]:text-white">
                            <Briefcase className="h-4 w-4 mr-1.5" /> Richieste
                            {openLeadsCount > 0 && (
                                <span
                                    data-testid="box-richieste-preventivo-badge"
                                    className="ml-1.5 rounded-full bg-brand/20 text-brand text-[11px] font-bold px-1.5"
                                >
                                    {openLeadsCount}
                                </span>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="nuovo-intervento" data-testid="box-nuovo-intervento" className="shrink-0 data-[state=active]:text-white">
                            <Plus className="h-4 w-4 mr-1.5" /> Interventi
                        </TabsTrigger>
                        <TabsTrigger value="cerca-operai" data-testid="box-cerca-operai" className="shrink-0 data-[state=active]:text-white">
                            <Megaphone className="h-4 w-4 mr-1.5" /> Cerca operai
                        </TabsTrigger>
                        <TabsTrigger value="annunci" data-testid="box-annunci" className="shrink-0 data-[state=active]:text-white">
                            <Truck className="h-4 w-4 mr-1.5" /> Annunci
                        </TabsTrigger>
                        <TabsTrigger value="preferiti" data-testid="box-preferiti" className="shrink-0 data-[state=active]:text-white">
                            <Heart className="h-4 w-4 mr-1.5" /> Preferiti
                            {Array.isArray(preferiti) && preferiti.length > 0 && (
                                <span className="ml-1.5 rounded-full bg-brand/20 text-brand text-[11px] font-bold px-1.5">
                                    {preferiti.length}
                                </span>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="profilo" data-testid="box-profilo" className="shrink-0 data-[state=active]:text-white">
                            <Building2 className="h-4 w-4 mr-1.5" /> Profilo
                        </TabsTrigger>
                        <TabsTrigger value="notifiche" data-testid="box-notifiche" className="shrink-0 data-[state=active]:text-white">
                            <Bell className="h-4 w-4 mr-1.5" /> Notifiche
                            {unreadNotifCount > 0 && (
                                <span
                                    data-testid="box-notifiche-dot"
                                    className="ml-1.5 h-2 w-2 rounded-full bg-brand inline-block"
                                />
                            )}
                        </TabsTrigger>
                    </TabsList>
                </Tabs>

                <div className="pb-2">
                    {activeSection === "nuovo-intervento" && (
                        <div className="mt-6 space-y-5" data-testid="nuovo-intervento-panel">
                            <InterventiPanel isActive={isActive} onGoToProfilo={() => navigate("/dashboard/profilo")} />
                        </div>
                    )}

                    {activeSection === "richieste" && (<div className="mt-6 space-y-4" data-testid="azienda-leads-list">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                            <div>
                                <h2 className="font-display text-xl font-bold text-white">Richieste di Preventivo</h2>
                                <p className="text-xs sm:text-sm text-slate-400">
                                    Richieste aperte compatibili con categorie e zone della tua azienda.
                                </p>
                            </div>
                            {Array.isArray(feed) && (
                                <span className="rounded-md border border-brand/40 bg-brand/10 px-2.5 py-1 text-xs font-semibold text-brand">
                                    {feed.filter((r) => !r.risposto && r.stato !== "chiusa").length} aperte
                                </span>
                            )}
                        </div>
                        {feed === null && (
                            <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-slate-300">
                                <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-brand" />
                                <span className="text-sm">Caricamento richieste…</span>
                            </div>
                        )}
                        {feed && feed.length === 0 && (
                            <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-center">
                                <Briefcase className="h-9 w-9 text-slate-500 mx-auto" />
                                <h3 className="mt-4 font-display font-bold text-white text-lg">Nessuna richiesta aperta nella tua zona</h3>
                                <p className="mt-1 text-sm text-slate-400">Le richieste compatibili con categorie e zone della tua azienda appariranno qui.</p>
                            </div>
                        )}
                        {feed && feed.map((r) => {
                            const formattedDate = r.created_at
                                ? new Date(r.created_at).toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" })
                                : "";
                            const statusLabel = r.risposto
                                ? "Preventivo inviato"
                                : r.stato === "chiusa"
                                  ? "Chiusa"
                                  : r.stato === "in_lavorazione"
                                    ? "In lavorazione"
                                    : "Aperta";
                            const zonaLabel = r.zona || [r.comune, r.provincia].filter(Boolean).join(" ");
                            return (
                            <div key={r.id} className="rounded-2xl border border-white/10 bg-navy-700/60 p-6" data-testid={`lead-card-${r.id}`}>
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="font-display font-bold text-white text-lg">
                                                {r.titolo}
                                            </h3>
                                            {r.urgente && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-brand px-2 py-0.5 text-[11px] font-bold text-white">
                                                    <Siren className="h-3 w-3 inline" /> URGENTE
                                                </span>
                                            )}
                                            <span
                                                data-testid={`lead-status-${r.id}`}
                                                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                                    r.risposto
                                                        ? "border-brand/40 bg-brand/15 text-brand"
                                                        : r.stato === "chiusa"
                                                          ? "border-white/15 bg-white/5 text-slate-300"
                                                          : "border-white/15 bg-navy/70 text-slate-200"
                                                }`}
                                            >
                                                {statusLabel}
                                            </span>
                                        </div>
                                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400">
                                            {zonaLabel && (
                                                <span className="flex items-center gap-1 text-slate-300">
                                                    <MapPin className="h-3.5 w-3.5 text-brand" /> {zonaLabel}
                                                </span>
                                            )}
                                            <span className="rounded-md bg-navy/70 border border-white/10 px-2 py-0.5 text-slate-300">{r.categoria}</span>
                                            {r.sottocategoria && (
                                                <span className="rounded-md bg-brand/10 border border-brand/30 px-2 py-0.5 text-brand">{r.sottocategoria}</span>
                                            )}
                                            {formattedDate && <span>{formattedDate}</span>}
                                            {r.budget && <span>Budget: {r.budget}</span>}
                                            <span>Cliente: {r.client_name}</span>
                                            {r.client_verified && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-white/5 border border-white/15 px-2 py-0.5 text-[11px] font-medium text-slate-200">
                                                    <ShieldCheck className="h-3 w-3 text-brand" /> Verificato
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        {r.risposto && r.risposta_id && (
                                            <>
                                                <ChatDialog rispostaId={r.risposta_id} titolo={r.titolo} counterpart={r.client_name} senderRole="azienda" />
                                                {unreadChat[r.risposta_id] > 0 && (
                                                    <span data-testid={`unread-badge-card-${r.risposta_id}`} className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-brand text-white text-[11px] font-bold">
                                                        {unreadChat[r.risposta_id]}
                                                    </span>
                                                )}
                                            </>
                                        )}
                                        {r.risposto ? (
                                            <span className="inline-flex items-center rounded-lg border border-brand/40 bg-brand/15 text-brand text-xs font-semibold px-3 py-1.5" data-testid={`lead-responded-${r.id}`}>
                                                <Check className="h-3.5 w-3.5 mr-1" /> Preventivo inviato
                                            </span>
                                        ) : (
                                            <RispondiDialog richiesta={r} onDone={load} />
                                        )}
                                    </div>
                                </div>
                                <p className="mt-3 text-sm text-slate-300 leading-relaxed">{r.descrizione}</p>
                                <RichiestaFotoGallery foto={r.foto} titolo={r.titolo} />
                            </div>
                            );
                        })}
                    </div>)}

                    {section === "profilo" && (<div className="mt-6 space-y-6">
                        {mine && (
                            <>
                                <form onSubmit={saveProfile} data-testid="azienda-profile-form" className="rounded-3xl border border-white/10 bg-navy-700/70 p-6 sm:p-8 space-y-5">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label className="text-slate-300">Nome azienda</Label>
                                            <Input required value={mine.nome || ""} onChange={(e) => setMine((m) => ({ ...m, nome: e.target.value }))} data-testid="profile-name-input" className={inputCls} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-300">Telefono / WhatsApp</Label>
                                            <Input
                                                type="tel"
                                                value={mine.telefono || ""}
                                                onChange={(e) => setMine((m) => ({ ...m, telefono: e.target.value }))}
                                                data-testid="profile-phone-input"
                                                placeholder="+39 340 123 4567"
                                                className={`${inputCls} ${!String(mine.telefono || "").trim() ? "border-amber-500/50" : ""}`}
                                            />
                                            <p className={`text-[11px] leading-relaxed ${!String(mine.telefono || "").trim() ? "text-amber-300" : "text-slate-400"}`}>
                                                {!String(mine.telefono || "").trim()
                                                    ? "Aggiungi il numero per ricevere verifica profilo e richieste di recensione su WhatsApp. Non viene rivenduto a terzi."
                                                    : "Usato esclusivamente per verifica profilo e recensioni su WhatsApp."}
                                            </p>
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-300">Sito web</Label>
                                            <Input value={mine.sito || ""} onChange={(e) => setMine((m) => ({ ...m, sito: e.target.value }))} data-testid="profile-website-input" placeholder="https://…" className={inputCls} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-300">Email (ordinaria)</Label>
                                            <Input type="email" value={mine.email || ""} onChange={(e) => setMine((m) => ({ ...m, email: e.target.value }))} data-testid="profile-email-input" placeholder="info@azienda.it" className={inputCls} />
                                            <p className="text-[11px] text-slate-400">Recapito pubblico visibile sulla scheda azienda (facoltativo).</p>
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-slate-300 flex items-center gap-1.5">
                                                <span>Email PEC</span>
                                                <span className="rounded border border-brand/35 bg-brand/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand">
                                                    PEC
                                                </span>
                                            </Label>
                                            <Input type="email" value={mine.pec || ""} onChange={(e) => setMine((m) => ({ ...m, pec: e.target.value }))} data-testid="profile-pec-input" placeholder="azienda@pec.it" className={inputCls} />
                                            <p className="text-[11px] text-slate-400">Posta Elettronica Certificata aziendale (facoltativa).</p>
                                        </div>
                                        <div className="space-y-2 sm:col-span-2">
                                            <Label className="text-slate-300">Zone di servizio (separate da virgola)</Label>
                                            <Input value={(mine.zone || []).join(", ")} onChange={(e) => setMine((m) => ({ ...m, zone: e.target.value.split(",").map((z) => z.trim()).filter(Boolean) }))} data-testid="profile-zone-input" className={inputCls} />
                                        </div>
                                    </div>
                                    <RegisterCategorySelector
                                        label="Categorie"
                                        macroGroupsOverride={liveMacroGroups}
                                        multiMacroMode
                                        selectedCategories={mine.categorie || []}
                                        selectedSubcategories={mine.sottocategorie || []}
                                        onAddCategory={addCat}
                                        onRemoveCategory={removeCat}
                                        onAddSubcategory={addSub}
                                        onRemoveSubcategory={removeSub}
                                        testIdPrefix="profile"
                                    />
                                    {availableSubcategories.length > 0 && (
                                        <div className="space-y-2">
                                            <Label className="text-slate-300">Sottocategorie / Specializzazioni</Label>
                                            <div className="flex flex-wrap gap-1.5" data-testid="profile-subcategories">
                                                {availableSubcategories.map((sub) => (
                                                    <button key={sub} type="button" onClick={() => toggleSub(sub)}
                                                        className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                                                            mine.sottocategorie?.includes(sub)
                                                                ? "border-brand bg-brand/20 text-white"
                                                                : "border-white/15 text-slate-400 hover:text-white"
                                                        }`}>
                                                        {sub}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    {profileHasCorsi && (
                                        <CorsiFormazioneSelector
                                            selectedSubcategories={mine.sottocategorie || []}
                                            onAddCourse={addCourse}
                                            onRemoveCourse={removeCourse}
                                            testIdPrefix="profile-corsi"
                                            allowCustom
                                        />
                                    )}
                                    <div className="space-y-2">
                                        <Label className="text-slate-300">Descrizione</Label>
                                        <Textarea rows={4} value={mine.descrizione || ""} onChange={(e) => setMine((m) => ({ ...m, descrizione: e.target.value }))} data-testid="profile-description-input" className={inputCls} />
                                    </div>
                                    <Button type="submit" disabled={busy} data-testid="profile-save-button"
                                        className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold">
                                        {busy ? "Salvataggio…" : "Salva profilo"}
                                    </Button>
                                </form>

                                <div className="rounded-3xl border border-white/10 bg-navy-700/70 p-6 sm:p-8" data-testid="position-panel">
                                    <h3 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                        <MapPin className="h-5 w-5 text-brand" /> Posizione di riferimento
                                    </h3>
                                    <p className="mt-2 text-sm text-slate-400 max-w-2xl">
                                        Imposta il punto di partenza dei tuoi interventi: quando un privato cerca "le più vicine a me",
                                        la tua azienda viene ordinata per distanza reale.
                                    </p>
                                    <div className="mt-4 max-w-xl">
                                        <LocationPicker
                                            value={mine.location ? { lat: mine.location.coordinates[1], lng: mine.location.coordinates[0], label: `Posizione salvata (${mine.location.coordinates[1].toFixed(3)}, ${mine.location.coordinates[0].toFixed(3)})` } : null}
                                            onChange={(pos) => { if (pos) salvaPosizione(pos); }}
                                            testPrefix="profile-position"
                                        />
                                    </div>
                                    {geoBusy && <p className="mt-3 text-xs text-brand flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Aggiornamento posizione…</p>}
                                </div>
                            </>
                        )}
                    </div>)}

                    {section === "profilo" && (<div className="mt-6" data-testid="logo-panel">
                        <div className="rounded-3xl border border-white/10 bg-navy-700/70 p-6 sm:p-8">
                            <h3 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                <Building2 className="h-5 w-5 text-brand" /> Logo azienda
                            </h3>
                            <p className="mt-1 text-sm text-slate-400">Il tuo logo appare come avatar nelle ricerche e in homepage. Se non lo carichi, mostriamo l'iniziale del nome.</p>

                            <div className="mt-5 flex items-center gap-5">
                                {mine?.logo ? (
                                    <img src={resolveFotoPath(mine.logo)}
                                        alt="Logo azienda" data-testid="logo-preview"
                                        className="h-20 w-20 rounded-2xl object-cover border border-white/15 bg-navy" />
                                ) : (
                                    <div data-testid="logo-placeholder"
                                        className="h-20 w-20 rounded-2xl border border-white/15 bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white text-2xl font-bold">
                                        {(mine?.nome || "?").trim().charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <div className="flex flex-wrap gap-2">
                                    <input ref={logoRef} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                        className="hidden" data-testid="logo-upload-input" onChange={uploadLogo} />
                                    <Button type="button" disabled={logoBusy} data-testid="logo-upload-button"
                                        onClick={() => logoRef.current?.click()}
                                        className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                                        {logoBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-2" />}
                                        {mine?.logo ? "Cambia logo" : "Carica logo"}
                                    </Button>
                                    {mine?.logo && (
                                        <Button type="button" variant="outline" disabled={logoBusy} data-testid="logo-delete-button"
                                            onClick={eliminaLogo}
                                            className="rounded-xl border-white/20 text-white hover:bg-white/10 font-semibold">
                                            <Trash2 className="h-4 w-4 mr-2" /> Rimuovi
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <p className="mt-4 text-xs text-slate-500">JPG, PNG o WEBP · max 5 MB · consigliato quadrato.</p>
                        </div>
                    </div>)}

                    {section === "profilo" && (<div className="mt-6" data-testid="gallery-panel">
                        <div className="rounded-3xl border border-white/10 bg-navy-700/70 p-6 sm:p-8">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h3 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                        <Camera className="h-5 w-5 text-brand" /> Portfolio lavori
                                    </h3>
                                    <p className="mt-1 text-sm text-slate-400">Mostra i tuoi lavori migliori: le foto compaiono sul tuo profilo pubblico.</p>
                                </div>
                                <span className="rounded-full bg-white/5 border border-white/10 px-3 py-1 text-xs font-semibold text-slate-300" data-testid="gallery-count">
                                    {foto.length}/6 foto
                                </span>
                            </div>

                            <input
                                ref={fileRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                multiple
                                data-testid="gallery-upload-input"
                                className="hidden"
                                onChange={uploadFoto}
                            />
                            <Button type="button" disabled={uploading || foto.length >= 6} data-testid="gallery-add-button"
                                onClick={() => fileRef.current?.click()}
                                className="mt-5 rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                                {uploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-2" />}
                                {uploading ? "Caricamento…" : foto.length === 0 ? "Carica le prime foto" : "Aggiungi foto"}
                            </Button>

                            {foto.length === 0 ? (
                                <div className="mt-6 rounded-2xl border border-dashed border-white/15 p-10 text-center">
                                    <ImagePlus className="h-10 w-10 text-slate-500 mx-auto" />
                                    <p className="mt-3 text-sm text-slate-400">Nessuna foto ancora: carica da 1 a 6 immagini (JPG, PNG o WEBP, max 5 MB) dei tuoi lavori.</p>
                                </div>
                            ) : (
                                <div className="mt-6 grid grid-cols-2 md:grid-cols-3 gap-4" data-testid="gallery-grid">
                                    {foto.map((f) => (
                                        <div key={f.id} className="relative group rounded-2xl overflow-hidden border border-white/10" data-testid={`gallery-item-${f.id}`}>
                                            <img src={resolveFotoPath(f.path)} alt={f.filename || "Lavoro"} className="w-full h-40 object-cover" />
                                            <button
                                                type="button"
                                                data-testid={`gallery-delete-${f.id}`}
                                                onClick={() => eliminaFoto(f.id)}
                                                aria-label="Elimina foto"
                                                className="absolute top-2 right-2 p-2 rounded-full bg-navy/80 text-red-400 opacity-0 group-hover:opacity-100 hover:text-red-300 transition-all"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>)}

                    {section === "annunci" && (<div className="mt-6">
                        <AnnunciPanel azienda={mine} onGoToProfilo={() => navigate("/dashboard/profilo")} />
                    </div>)}

                    {section === "cerca-operai" && (<div className="mt-6">
                        <OfferteLavoroPanel azienda={mine} isActive={isActive} onGoToProfilo={() => navigate("/dashboard/profilo")} />
                    </div>)}

                    {section === "profilo" && (<div className="mt-6">
                        {mine && (
                            <div className="rounded-3xl border border-white/10 bg-navy-700/70 p-6 sm:p-8" data-testid="verification-panel">
                                <h3 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                    <ShieldCheck className="h-5 w-5 text-brand" /> Verifica Azienda
                                </h3>
                                <p className="mt-2 text-sm text-slate-400">
                                    Inserisci la Partita IVA: controlliamo formalmente dati anagrafici, P.IVA / eventuale visura e coerenza del profilo per attivare il badge &quot;Azienda Verificata&quot;. Il badge non equivale a certificazione tecnica, collaudo, verifica DURC/SOA né a garanzia sull&apos;esecuzione del cantiere.
                                </p>
                                <div className="mt-5 max-w-md space-y-2">
                                    <Label className="text-slate-300">Partita IVA</Label>
                                    <Input value={mine.piva || ""} onChange={(e) => setMine((m) => ({ ...m, piva: e.target.value }))} data-testid="verification-piva-input" placeholder="IT01234567890" className={inputCls} />
                                </div>
                                <div className="mt-5 flex flex-wrap items-center gap-3">
                                    <Button type="button" onClick={richiediVerifica} data-testid="verification-submit-button"
                                        className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold">
                                        Invia richiesta di verifica
                                    </Button>
                                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${verStyle[0]}`}>
                                        {verStyle[1]}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>)}

                    {section === "profilo" && (<div className="mt-6" data-testid="emergency-panel">
                        {mine && (
                            <div className="rounded-3xl border border-white/10 bg-navy-700/70 p-6 sm:p-8">
                                <h3 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                    <Siren className="h-5 w-5 text-brand" /> Disponibilità emergenze 24/7
                                </h3>
                                <p className="mt-2 text-sm text-slate-400 max-w-2xl">
                                    Dichiara se intervieni in emergenza, nel weekend e in orario notturno: comparirai nella ricerca
                                    "Emergenze 24/7" e sul tuo profilo pubblico con il numero dedicato. Se un cliente segna una richiesta
                                    urgente della tua categoria riceverai un avviso WhatsApp (se configurato dalla piattaforma).
                                </p>

                                <div className="mt-6 space-y-4" data-testid="emergency-toggles">
                                    {[
                                        { key: "emergenze", label: "Interventi d'emergenza", desc: "Accetti guasti urgenti fuori orario", t: "emergency-toggle-main" },
                                        { key: "emergenze_weekend", label: "Disponibilità nel weekend", desc: "Sabato e domenica", t: "emergency-toggle-weekend" },
                                        { key: "emergenze_notturno", label: "Disponibilità notturna", desc: "Interventi nelle ore 22:00 – 6:00", t: "emergency-toggle-night" },
                                    ].map((row) => (
                                        <div key={row.key} className="flex items-center justify-between gap-4 rounded-2xl border border-white/5 bg-navy/60 p-4">
                                            <div>
                                                <p className="text-sm font-semibold text-white">{row.label}</p>
                                                <p className="text-xs text-slate-400 mt-0.5">{row.desc}</p>
                                            </div>
                                            <Switch
                                                data-testid={row.t}
                                                checked={!!mine[row.key]}
                                                onCheckedChange={(v) => setMine((m) => ({ ...m, [row.key]: v }))}
                                                className="data-[state=checked]:bg-brand"
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div className="mt-5 max-w-sm space-y-2">
                                    <Label className="text-slate-300">Telefono dedicato emergenze</Label>
                                    <Input
                                        value={mine.emergenze_telefono || ""}
                                        onChange={(e) => setMine((m) => ({ ...m, emergenze_telefono: e.target.value }))}
                                        data-testid="emergency-phone-input"
                                        placeholder="+39 335 000 0000"
                                        className={inputCls}
                                    />
                                    <p className="text-xs text-slate-500">Visibile sul profilo pubblico solo se attivi gli interventi d'emergenza.</p>
                                </div>

                                <div className="mt-6 flex flex-wrap items-center gap-3">
                                    <Button type="button" onClick={saveEmergenze} data-testid="emergency-save-button"
                                        className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                                        Salva disponibilità
                                    </Button>
                                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${mine.emergenze ? "border border-brand/40 bg-brand/15 text-brand" : "bg-white/5 text-slate-400"}`} data-testid="emergency-status-badge">
                                        {mine.emergenze ? "Emergenze 24/7 attive sul profilo" : "Emergenze non dichiarate"}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>)}

                    {section === "preferiti" && (<div className="mt-6" data-testid="azienda-preferiti">
                        {!preferiti && <p className="text-slate-400" data-testid="preferiti-loading">Caricamento preferiti…</p>}
                        {preferiti && preferiti.length === 0 && (
                            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-10 text-center" data-testid="preferiti-empty">
                                <Heart className="h-10 w-10 text-slate-500 mx-auto" />
                                <h3 className="mt-4 font-display font-bold text-white text-lg">Nessun annuncio salvato</h3>
                                <p className="mt-1 text-sm text-slate-400">Nel Noleggio e nel Marketplace tocca il cuore su un annuncio per salvarlo qui.</p>
                                <div className="mt-5 flex flex-wrap justify-center gap-2">
                                    <Button asChild className="rounded-full bg-brand hover:bg-brand-dark text-white font-semibold"><Link to="/noleggio">Vai al Noleggio</Link></Button>
                                    <Button asChild variant="outline" className="rounded-full border-white/20 text-white hover:bg-white/10"><Link to="/marketplace">Vai al Marketplace</Link></Button>
                                </div>
                            </div>
                        )}
                        {preferiti && preferiti.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6" data-testid="preferiti-grid">
                                {preferiti.map((a, i) => <AnnuncioCard key={a.id} a={a} index={i} fav={{ active: true, saved: true, onToggle: rimuoviPreferito }} />)}
                            </div>
                        )}
                    </div>)}

                    {section === "notifiche" && (
                        <div className="mt-6 space-y-3" data-testid="dashboard-azienda-notifiche-list">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                                <div>
                                    <h2 className="font-display text-xl font-bold text-white">Notifiche</h2>
                                    <p className="text-xs sm:text-sm text-slate-400">Aggiornamenti su richieste di preventivo e messaggi ricevuti.</p>
                                </div>
                                {unreadNotifCount > 0 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={segnaTutteLette}
                                        data-testid="azienda-notifiche-read-all"
                                        className="text-brand hover:text-white"
                                    >
                                        Segna tutte lette
                                    </Button>
                                )}
                            </div>
                            {(!Array.isArray(notifiche) || notifiche.length === 0) && (
                                <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-center">
                                    <Bell className="h-9 w-9 text-slate-500 mx-auto" />
                                    <p className="mt-3 text-sm text-slate-400">Nessuna notifica per ora.</p>
                                </div>
                            )}
                            {(Array.isArray(notifiche) ? notifiche : []).map((n) => (
                                <div
                                    key={n.id}
                                    className={`rounded-2xl border p-5 flex flex-wrap items-start justify-between gap-4 ${
                                        n.letto ? "border-white/5 bg-navy-700/40" : "border-brand/30 bg-brand/5"
                                    }`}
                                    data-testid={`notifica-card-${n.id}`}
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-white text-sm">{n.titolo}</p>
                                        <p className="mt-1 text-sm text-slate-400">{n.testo}</p>
                                        {n.created_at && (
                                            <p className="mt-1.5 text-[11px] text-slate-500">
                                                {new Date(n.created_at).toLocaleString("it-IT", {
                                                    day: "2-digit",
                                                    month: "short",
                                                    hour: "2-digit",
                                                    minute: "2-digit",
                                                })}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        {typeof n.link === "string" && n.link.startsWith("/") && (
                                            <Button
                                                asChild
                                                size="sm"
                                                variant="outline"
                                                className="rounded-full border-white/15 bg-navy/70 text-slate-200 hover:border-brand/50 hover:text-brand"
                                            >
                                                <Link to={n.link} onClick={() => !n.letto && segnaLetta(n.id)}>
                                                    Apri
                                                </Link>
                                            </Button>
                                        )}
                                        {!n.letto && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                data-testid={`notifica-read-${n.id}`}
                                                onClick={() => segnaLetta(n.id)}
                                                className="text-brand hover:text-white shrink-0"
                                            >
                                                Segna letta
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
