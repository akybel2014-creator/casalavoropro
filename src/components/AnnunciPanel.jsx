import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    Plus,
    Truck,
    Recycle,
    Trash2,
    ImagePlus,
    Loader2,
    Lock,
    Eye,
    EyeOff,
    MapPin,
    Pencil,
    CalendarDays,
    Sparkles,
    CheckCircle2,
    RotateCcw,
    Camera,
    Upload,
    Package,
    FileSpreadsheet,
    AlertCircle,
    Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, formatApiError } from "@/lib/api";
import { compressImageWithMeta } from "@/lib/img";
import { buildBulkCsvTemplate, parseCsvBulkCatalog } from "@/lib/csvCatalog";
import { annuncioImg, prezzoLabel, FILES_BASE } from "@/components/AnnuncioCard";
import { PrenotazioniList } from "@/components/PrenotazioniList";

const inputCls = "bg-navy/70 border-white/10 text-white placeholder:text-slate-500";
const CUSTOM_SUB_VALUE = "__custom__";
const EMPTY = {
    tipo: "noleggio",
    titolo: "",
    descrizione: "",
    categoria: "",
    sottocategoria: "",
    zona: "",
    prezzo: "",
    unita: "giorno",
    stato: "Buono",
};

function resolveInitialTipo(a) {
    if (!a) return "noleggio";
    if (a.tipo === "noleggio") return "noleggio";
    if (a.tipo === "nuovo" || a.condizione === "nuovo" || (a.tipo === "marketplace" && a.stato === "Nuovo")) {
        return "nuovo";
    }
    return "usato";
}

function toForm(a, zoneDefault) {
    if (!a) return { ...EMPTY, zona: zoneDefault || "" };
    const resolvedTipo = resolveInitialTipo(a);
    return {
        tipo: resolvedTipo,
        titolo: a.titolo || "",
        descrizione: a.descrizione || "",
        categoria: a.categoria || "",
        sottocategoria: a.sottocategoria || "",
        zona: a.zona || "",
        prezzo: a.prezzo !== undefined && a.prezzo !== null ? String(a.prezzo) : "",
        unita: a.unita || "giorno",
        stato: resolvedTipo === "nuovo" ? "Nuovo" : a.stato || "Buono",
    };
}

async function prepareAiImageBlob(file) {
    try {
        const meta = await compressImageWithMeta(file, { maxWidth: 1400, maxHeight: 1400, quality: 0.85 });
        const res = await fetch(meta.dataUrl);
        const blob = await res.blob();
        if (blob && blob.size > 0) {
            const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
            return new File([blob], `ai-foto.${ext}`, { type: blob.type || "image/jpeg" });
        }
    } catch {
        // Fallback al file originale se la compressione canvas non è supportata
    }
    return file;
}

function AnnuncioDialog({ meta, zoneDefault, annuncio, onCreated, onUpdated, onOpenBulkCsv }) {
    const editing = !!annuncio;
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState(() => toForm(annuncio, zoneDefault));
    const [customSubMode, setCustomSubMode] = useState(false);
    const [busy, setBusy] = useState(false);
    const [aiBusy, setAiBusy] = useState(false);
    const [aiPreviewUrl, setAiPreviewUrl] = useState("");
    const [priceHighlighted, setPriceHighlighted] = useState(false);
    const aiCameraRef = useRef(null);
    const aiFileRef = useRef(null);
    const prezzoRef = useRef(null);
    const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
    const isNoleggio = form.tipo === "noleggio";
    const isNuovo = form.tipo === "nuovo";
    const isUsato = form.tipo === "usato";

    const presetSubs = useMemo(
        () => (Array.isArray(meta?.sottocategorie?.[form.categoria]) ? meta.sottocategorie[form.categoria] : []),
        [meta, form.categoria]
    );
    const statiUsato = useMemo(
        () => (Array.isArray(meta?.stati_usato) ? meta.stati_usato.filter((s) => s !== "Nuovo") : ["Ottimo", "Buono", "Revisionato", "Da sistemare"]),
        [meta]
    );

    useEffect(() => {
        return () => {
            if (aiPreviewUrl) URL.revokeObjectURL(aiPreviewUrl);
        };
    }, [aiPreviewUrl]);

    const matchCategoria = (aiCat) => {
        const cats = Array.isArray(meta?.categorie) ? meta.categorie : [];
        if (!aiCat || cats.length === 0) return "";
        const norm = (s) => String(s).toLowerCase().trim();
        const exact = cats.find((c) => norm(c) === norm(aiCat));
        if (exact) return exact;
        return cats.find((c) => norm(c).includes(norm(aiCat)) || norm(aiCat).includes(norm(c))) || "";
    };

    const aiFill = async (file) => {
        if (!file) return;
        const preview = URL.createObjectURL(file);
        setAiPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return preview;
        });
        setAiBusy(true);
        try {
            const uploadable = await prepareAiImageBlob(file);
            const fd = new FormData();
            fd.append("file", uploadable);
            const { data } = await api.post("/annunci/ai-compila-foto", fd, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            const cat = matchCategoria(data?.categoria) || (meta?.categorie?.includes("Altro") ? "Altro" : "");
            setCustomSubMode(false);
            setForm((f) => ({
                ...f,
                titolo: String(data?.titolo || "").trim() || f.titolo,
                categoria: cat || f.categoria,
                sottocategoria: "",
                descrizione: String(data?.descrizione || "").trim() || f.descrizione,
            }));
            setPriceHighlighted(true);
            toast.success("Campi compilati con AI. Inserisci solo il prezzo per pubblicare.");
            setTimeout(() => {
                prezzoRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                prezzoRef.current?.focus();
                prezzoRef.current?.select?.();
            }, 180);
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setAiBusy(false);
            if (aiCameraRef.current) aiCameraRef.current.value = "";
            if (aiFileRef.current) aiFileRef.current.value = "";
        }
    };

    const openChange = (v) => {
        setOpen(v);
        if (v) {
            const nextForm = toForm(annuncio, zoneDefault);
            setForm(nextForm);
            const list = Array.isArray(meta?.sottocategorie?.[nextForm.categoria])
                ? meta.sottocategorie[nextForm.categoria]
                : [];
            setCustomSubMode(Boolean(nextForm.sottocategoria) && !list.includes(nextForm.sottocategoria));
            setPriceHighlighted(false);
            setAiPreviewUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return "";
            });
        }
    };

    const handleTipoChange = (nextTipo) => {
        if (editing) return;
        setForm((f) => ({
            ...f,
            tipo: nextTipo,
            stato: nextTipo === "nuovo" ? "Nuovo" : f.stato === "Nuovo" ? "Buono" : f.stato || "Buono",
        }));
    };

    const handleCategoryChange = (nextCat) => {
        setCustomSubMode(false);
        setForm((f) => ({ ...f, categoria: nextCat, sottocategoria: "" }));
    };

    const handleSubcategorySelect = (val) => {
        if (val === CUSTOM_SUB_VALUE) {
            setCustomSubMode(true);
            setForm((f) => ({ ...f, sottocategoria: presetSubs.includes(f.sottocategoria) ? "" : f.sottocategoria }));
        } else {
            setCustomSubMode(false);
            set("sottocategoria")(val);
        }
    };

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const condizione = isNoleggio ? null : isNuovo ? "nuovo" : "usato";
            const body = {
                ...form,
                sottocategoria: String(form.sottocategoria || "").trim() || null,
                prezzo: parseFloat(form.prezzo),
                unita: isNoleggio ? form.unita : "fisso",
                stato: isNoleggio ? null : isNuovo ? "Nuovo" : form.stato || "Buono",
                condizione,
            };
            if (editing) {
                const { tipo, ...updates } = body;
                const { data } = await api.put(`/annunci/${annuncio.id}`, updates);
                toast.success("Annuncio aggiornato.");
                setOpen(false);
                onUpdated(data);
                return;
            }
            const { data } = await api.post("/annunci", body);
            toast.success("Annuncio pubblicato.");
            setOpen(false);
            setPriceHighlighted(false);
            setCustomSubMode(false);
            setForm({ ...EMPTY, zona: zoneDefault || "" });
            onCreated(data);
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setBusy(false);
        }
    };

    const selectSubValue = customSubMode ? CUSTOM_SUB_VALUE : presetSubs.includes(form.sottocategoria) ? form.sottocategoria : undefined;

    return (
        <Dialog open={open} onOpenChange={openChange}>
            <DialogTrigger asChild>
                {editing ? (
                    <Button size="icon" variant="ghost" data-testid={`my-annuncio-edit-${annuncio.id}`} aria-label="Modifica annuncio" className="text-slate-400 hover:text-white hover:bg-white/5">
                        <Pencil className="h-4 w-4" />
                    </Button>
                ) : (
                    <Button data-testid="annuncio-new-button" className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                        <Plus className="h-4 w-4 mr-1.5" /> Nuovo annuncio
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="bg-navy-700 border-white/10 text-white max-h-[90vh] overflow-y-auto" data-testid={editing ? `annuncio-edit-dialog-${annuncio.id}` : "annuncio-dialog"}>
                <DialogHeader><DialogTitle className="font-display">{editing ? "Modifica annuncio" : "Pubblica un annuncio"}</DialogTitle></DialogHeader>
                <form onSubmit={submit} className="space-y-4" data-testid="annuncio-form">
                    {!editing && onOpenBulkCsv && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-navy/60 px-3.5 py-2.5 text-xs">
                            <span className="text-slate-300">Devi caricare un catalogo completo?</span>
                            <button
                                type="button"
                                onClick={() => {
                                    setOpen(false);
                                    onOpenBulkCsv();
                                }}
                                data-testid="annuncio-switch-bulk-csv"
                                className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline"
                            >
                                <FileSpreadsheet className="h-3.5 w-3.5" />
                                Importazione massiva CSV
                            </button>
                        </div>
                    )}

                    {!editing && (
                        <div className="rounded-2xl border border-brand/40 bg-brand/5 p-3.5 space-y-2.5" data-testid="annuncio-ai-assist">
                            <input
                                ref={aiCameraRef}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                data-testid="annuncio-ai-camera-input"
                                onChange={(e) => aiFill(e.target.files?.[0])}
                            />
                            <input
                                ref={aiFileRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/*"
                                className="hidden"
                                data-testid="annuncio-ai-photo-input"
                                onChange={(e) => aiFill(e.target.files?.[0])}
                            />

                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-sm font-display font-bold text-white">
                                    <Sparkles className="h-4 w-4 text-brand" />
                                    Compila con una foto (AI)
                                </span>
                                {aiBusy && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        Elaborazione…
                                    </span>
                                )}
                            </div>

                            {aiBusy ? (
                                <div
                                    data-testid="annuncio-ai-loading"
                                    className="flex items-center gap-3 rounded-xl border border-brand/30 bg-navy/80 px-3.5 py-3"
                                >
                                    {aiPreviewUrl ? (
                                        <img
                                            src={aiPreviewUrl}
                                            alt="Anteprima foto in analisi"
                                            className="h-12 w-12 rounded-lg object-cover border border-white/15 shrink-0"
                                        />
                                    ) : (
                                        <div className="h-12 w-12 rounded-lg bg-brand/15 flex items-center justify-center shrink-0">
                                            <Loader2 className="h-5 w-5 text-brand animate-spin" />
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                                            <Loader2 className="h-3.5 w-3.5 text-brand animate-spin shrink-0" />
                                            Analisi dell&apos;immagine in corso…
                                        </p>
                                        <p className="mt-0.5 text-[11px] text-slate-400">
                                            Riconoscimento in corso per compilare Titolo, Categoria e Descrizione.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <Button
                                            type="button"
                                            onClick={() => aiCameraRef.current?.click()}
                                            disabled={aiBusy}
                                            data-testid="annuncio-ai-camera-button"
                                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold"
                                        >
                                            <Camera className="h-4 w-4 mr-2" />
                                            Scatta foto
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => aiFileRef.current?.click()}
                                            disabled={aiBusy}
                                            data-testid="annuncio-ai-photo-button"
                                            className="rounded-xl border-brand/50 bg-navy/60 text-white hover:bg-brand/15 font-semibold"
                                        >
                                            <Upload className="h-4 w-4 mr-2 text-brand" />
                                            Carica immagine
                                        </Button>
                                    </div>
                                    <p className="text-xs text-slate-400 text-center">
                                        Scatta o carica una foto dell&apos;attrezzo o del mezzo: l&apos;AI compila Titolo, Categoria e Descrizione. Ti resta solo il prezzo.
                                    </p>
                                </>
                            )}
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Modalità annuncio</Label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" data-testid="annuncio-tipo-toggle">
                            {[
                                { v: "noleggio", l: "Noleggio", I: Truck },
                                { v: "nuovo", l: "Marketplace Nuovo", I: Package },
                                { v: "usato", l: "Marketplace Usato", I: Recycle },
                            ].map((o) => (
                                <button
                                    key={o.v}
                                    type="button"
                                    disabled={editing}
                                    onClick={() => handleTipoChange(o.v)}
                                    data-testid={`annuncio-tipo-${o.v}`}
                                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-semibold transition-colors disabled:cursor-not-allowed ${
                                        form.tipo === o.v
                                            ? "border-brand bg-brand/15 text-brand"
                                            : "border-white/10 text-slate-400 hover:text-white"
                                    }`}
                                >
                                    <o.I className="h-4 w-4 shrink-0" /> {o.l}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-slate-300">Titolo</Label>
                        <Input
                            required
                            minLength={3}
                            value={form.titolo}
                            onChange={(e) => set("titolo")(e.target.value)}
                            data-testid="annuncio-titolo-input"
                            placeholder={
                                isNuovo
                                    ? "Es. Idropittura lavabile bianca 14L"
                                    : isUsato
                                      ? "Es. Smerigliatrice angolare 125 mm"
                                      : "Es. Miniescavatore 1,8 t"
                            }
                            className={inputCls}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-2">
                            <Label className="text-slate-300">Categoria</Label>
                            <Select value={form.categoria || undefined} onValueChange={handleCategoryChange}>
                                <SelectTrigger data-testid="annuncio-categoria-select" className={inputCls}>
                                    <SelectValue placeholder="Scegli categoria…" />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                    {(meta.categorie || []).map((c) => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-slate-300">Sottocategoria</Label>
                            <Select
                                value={selectSubValue}
                                onValueChange={handleSubcategorySelect}
                                disabled={!form.categoria}
                            >
                                <SelectTrigger data-testid="annuncio-sottocategoria-select" className={inputCls}>
                                    <SelectValue placeholder={form.categoria ? "Scegli sottocategoria…" : "Scegli prima la categoria"} />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                    {presetSubs.map((s) => (
                                        <SelectItem key={s} value={s}>{s}</SelectItem>
                                    ))}
                                    <SelectItem value={CUSTOM_SUB_VALUE}>Altra / Personalizzata…</SelectItem>
                                </SelectContent>
                            </Select>
                            {customSubMode && (
                                <Input
                                    value={form.sottocategoria}
                                    onChange={(e) => set("sottocategoria")(e.target.value)}
                                    data-testid="annuncio-sottocategoria-custom-input"
                                    placeholder="Inserisci sottocategoria specifica"
                                    className={`${inputCls} mt-2`}
                                />
                            )}
                        </div>

                        <div className="space-y-2">
                            <Label className="text-slate-300">Zona</Label>
                            <Input
                                value={form.zona}
                                onChange={(e) => set("zona")(e.target.value)}
                                data-testid="annuncio-zona-input"
                                placeholder="Città o provincia"
                                className={inputCls}
                            />
                        </div>

                        <div
                            className={`space-y-2 rounded-xl transition-all ${
                                priceHighlighted
                                    ? "p-2.5 -m-1 border border-brand/60 bg-brand/10 ring-2 ring-brand/40"
                                    : ""
                            }`}
                            data-testid="annuncio-prezzo-wrapper"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <Label className={priceHighlighted ? "text-brand font-bold" : "text-slate-300"}>
                                    Prezzo (€)
                                </Label>
                                {priceHighlighted && (
                                    <span className="text-[11px] font-semibold text-brand">
                                        Da compilare
                                    </span>
                                )}
                            </div>
                            <Input
                                required
                                type="number"
                                step="0.01"
                                min="0.01"
                                ref={prezzoRef}
                                value={form.prezzo}
                                onChange={(e) => {
                                    set("prezzo")(e.target.value);
                                    if (e.target.value) setPriceHighlighted(false);
                                }}
                                placeholder="Es. 50"
                                data-testid="annuncio-prezzo-input"
                                className={`${inputCls} ${priceHighlighted ? "border-brand focus-visible:ring-brand" : ""}`}
                            />
                        </div>

                        {isNoleggio ? (
                            <div className="space-y-2">
                                <Label className="text-slate-300">Prezzo per</Label>
                                <Select value={form.unita} onValueChange={set("unita")}>
                                    <SelectTrigger data-testid="annuncio-unita-select" className={inputCls}><SelectValue /></SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white">
                                        {(meta.unita || []).filter((u) => u !== "fisso").map((u) => (
                                            <SelectItem key={u} value={u}>{u}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        ) : isNuovo ? (
                            <div className="space-y-2">
                                <Label className="text-slate-300">Condizione</Label>
                                <Input
                                    readOnly
                                    value="Nuovo (Marketplace Nuovo)"
                                    data-testid="annuncio-condizione-nuovo"
                                    className={`${inputCls} opacity-80 cursor-default`}
                                />
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <Label className="text-slate-300">Stato usato</Label>
                                <Select value={form.stato || "Buono"} onValueChange={set("stato")}>
                                    <SelectTrigger data-testid="annuncio-stato-select" className={inputCls}><SelectValue /></SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white">
                                        {statiUsato.map((s) => (
                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>

                    <div className="space-y-2">
                        <Label className="text-slate-300">Descrizione</Label>
                        <Textarea
                            required
                            minLength={10}
                            rows={5}
                            value={form.descrizione}
                            onChange={(e) => set("descrizione")(e.target.value)}
                            data-testid="annuncio-descrizione-input"
                            placeholder="Caratteristiche, condizioni, cosa è incluso, modalità di consegna o ritiro…"
                            className={inputCls}
                        />
                    </div>
                    <Button
                        type="submit"
                        disabled={busy || aiBusy || !form.categoria}
                        data-testid="annuncio-submit-button"
                        className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold"
                    >
                        {busy ? "Salvataggio…" : editing ? "Salva modifiche" : "Pubblica annuncio"}
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function BulkCsvDialog({ meta, azienda, open, onOpenChange, onImported }) {
    const [defaultCondizione, setDefaultCondizione] = useState("nuovo");
    const [dittaNome, setDittaNome] = useState("");
    const [dittaEmail, setDittaEmail] = useState("");
    const [defaultCategoria, setDefaultCategoria] = useState("Colori e Vernici");
    const [defaultSottocategoria, setDefaultSottocategoria] = useState("");
    const [customSubMode, setCustomSubMode] = useState(false);
    const [fileName, setFileName] = useState("");
    const [csvText, setCsvText] = useState("");
    const [parseResult, setParseResult] = useState(null);
    const [parseFatal, setParseFatal] = useState("");
    const [busy, setBusy] = useState(false);
    const fileRef = useRef(null);

    const presetSubs = useMemo(
        () => (Array.isArray(meta?.sottocategorie?.[defaultCategoria]) ? meta.sottocategorie[defaultCategoria] : []),
        [meta, defaultCategoria]
    );

    useEffect(() => {
        if (open) {
            setDittaNome(azienda?.nome || "");
            setDittaEmail(azienda?.email || "");
            if (Array.isArray(meta?.categorie) && meta.categorie.length > 0 && !meta.categorie.includes(defaultCategoria)) {
                setDefaultCategoria(meta.categorie[0]);
            }
        }
    }, [open, azienda, meta, defaultCategoria]);

    const runParse = useCallback((text, cat, sub, cond) => {
        if (!text.trim()) {
            setParseResult(null);
            setParseFatal("");
            return;
        }
        try {
            const res = parseCsvBulkCatalog(text, {
                categoria: cat,
                sottocategoria: sub,
                condizione: cond,
            });
            setParseResult(res);
            setParseFatal("");
        } catch (err) {
            setParseResult(null);
            setParseFatal(err?.message || "Errore nella lettura del file CSV.");
        }
    }, []);

    useEffect(() => {
        if (csvText) {
            runParse(csvText, defaultCategoria, defaultSottocategoria, defaultCondizione);
        }
    }, [csvText, defaultCategoria, defaultSottocategoria, defaultCondizione, runParse]);

    const onFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setFileName(file.name);
        const reader = new FileReader();
        reader.onload = () => {
            const text = String(reader.result || "");
            setCsvText(text);
        };
        reader.onerror = () => {
            setParseFatal("Impossibile leggere il file selezionato.");
        };
        reader.readAsText(file, "utf-8");
    };

    const downloadTemplate = () => {
        const blob = new Blob([buildBulkCsvTemplate()], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "modello-catalogo-casalavoropro.csv";
        a.click();
        URL.revokeObjectURL(url);
    };

    const submitBulk = async (e) => {
        e.preventDefault();
        if (!parseResult || parseResult.validProducts.length === 0) {
            toast.error("Carica un file CSV con almeno un prodotto valido.");
            return;
        }
        setBusy(true);
        try {
            const { data } = await api.post("/annunci/bulk-csv", {
                rows: parseResult.validProducts,
                default_condizione: defaultCondizione,
                default_categoria: defaultCategoria,
                default_sottocategoria: String(defaultSottocategoria || "").trim() || null,
                ditta_nome: dittaNome.trim() || azienda?.nome || "",
                ditta_email: dittaEmail.trim() || azienda?.email || "",
                ditta_citta: azienda?.zone?.[0] || azienda?.citta || "",
                azienda_id: azienda?.id || undefined,
            });
            toast.success(`Importati ${data?.imported || parseResult.validProducts.length} prodotti nel Marketplace.`);
            setCsvText("");
            setFileName("");
            setParseResult(null);
            if (fileRef.current) fileRef.current.value = "";
            onOpenChange(false);
            onImported?.();
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setBusy(false);
        }
    };

    const subSelectVal = customSubMode
        ? CUSTOM_SUB_VALUE
        : presetSubs.includes(defaultSottocategoria)
          ? defaultSottocategoria
          : undefined;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="bg-navy-700 border-white/10 text-white max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="bulk-csv-dialog">
                <DialogHeader>
                    <DialogTitle className="font-display flex items-center gap-2">
                        <FileSpreadsheet className="h-5 w-5 text-brand" />
                        Importazione massiva CSV per Marketplace
                    </DialogTitle>
                </DialogHeader>

                <form onSubmit={submitBulk} className="space-y-4">
                    <p className="text-xs text-slate-300 leading-relaxed">
                        Carica un file CSV separato da virgola, punto e virgola o tabulazione con il catalogo dei tuoi prodotti (colonne supportate:{" "}
                        <code className="text-brand">titolo, prezzo, categoria, sottocategoria, condizione, descrizione, disponibilita, immagine_url</code>).
                    </p>

                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Modalità predefinita (se non specificata nel CSV)</Label>
                        <div className="grid grid-cols-2 gap-2" data-testid="bulk-csv-modalita-toggle">
                            {[
                                { v: "nuovo", l: "Marketplace Nuovo", I: Package },
                                { v: "usato", l: "Marketplace Usato", I: Recycle },
                            ].map((o) => (
                                <button
                                    key={o.v}
                                    type="button"
                                    onClick={() => setDefaultCondizione(o.v)}
                                    data-testid={`bulk-csv-modalita-${o.v}`}
                                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                                        defaultCondizione === o.v
                                            ? "border-brand bg-brand/15 text-brand"
                                            : "border-white/10 text-slate-400 hover:text-white"
                                    }`}
                                >
                                    <o.I className="h-4 w-4 shrink-0" /> {o.l}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Ditta / Artigiano associato</Label>
                            <Input
                                value={dittaNome}
                                onChange={(e) => setDittaNome(e.target.value)}
                                placeholder="Nome attività o negozio"
                                data-testid="bulk-csv-ditta-input"
                                className={inputCls}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Email ditta associata</Label>
                            <Input
                                type="email"
                                value={dittaEmail}
                                onChange={(e) => setDittaEmail(e.target.value)}
                                placeholder="info@azienda.it"
                                data-testid="bulk-csv-email-input"
                                className={inputCls}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Categoria predefinita</Label>
                            <Select
                                value={defaultCategoria}
                                onValueChange={(v) => {
                                    setCustomSubMode(false);
                                    setDefaultCategoria(v);
                                    setDefaultSottocategoria("");
                                }}
                            >
                                <SelectTrigger data-testid="bulk-csv-categoria-select" className={inputCls}>
                                    <SelectValue placeholder="Scegli categoria…" />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                    {(meta.categorie || []).map((c) => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Sottocategoria predefinita</Label>
                            <Select
                                value={subSelectVal}
                                onValueChange={(val) => {
                                    if (val === CUSTOM_SUB_VALUE) {
                                        setCustomSubMode(true);
                                        setDefaultSottocategoria("");
                                    } else {
                                        setCustomSubMode(false);
                                        setDefaultSottocategoria(val);
                                    }
                                }}
                            >
                                <SelectTrigger data-testid="bulk-csv-sottocategoria-select" className={inputCls}>
                                    <SelectValue placeholder="Opzionale…" />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                    {presetSubs.map((s) => (
                                        <SelectItem key={s} value={s}>{s}</SelectItem>
                                    ))}
                                    <SelectItem value={CUSTOM_SUB_VALUE}>Altra / Personalizzata…</SelectItem>
                                </SelectContent>
                            </Select>
                            {customSubMode && (
                                <Input
                                    value={defaultSottocategoria}
                                    onChange={(e) => setDefaultSottocategoria(e.target.value)}
                                    data-testid="bulk-csv-sottocategoria-custom-input"
                                    placeholder="Sottocategoria specifica"
                                    className={`${inputCls} mt-2`}
                                />
                            )}
                        </div>
                    </div>

                    <div className="rounded-2xl border border-dashed border-white/20 bg-navy/60 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <input
                                ref={fileRef}
                                type="file"
                                accept=".csv,text/csv"
                                onChange={onFileChange}
                                data-testid="bulk-csv-file-input"
                                className="text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-brand-dark cursor-pointer"
                            />
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={downloadTemplate}
                                data-testid="bulk-csv-template-button"
                                className="rounded-lg border-white/15 bg-white/5 text-slate-200 hover:bg-white/10 text-xs"
                            >
                                <Download className="h-3.5 w-3.5 mr-1.5" /> Scarica modello CSV
                            </Button>
                        </div>
                        {fileName && (
                            <p className="text-xs text-slate-400">
                                File caricato: <strong className="text-white">{fileName}</strong>
                            </p>
                        )}
                    </div>

                    {parseFatal && (
                        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300 flex items-start gap-2" data-testid="bulk-csv-fatal-error">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                            <span>{parseFatal}</span>
                        </div>
                    )}

                    {parseResult && (
                        <div className="space-y-3" data-testid="bulk-csv-preview">
                            <div className="flex flex-wrap items-center gap-3 text-xs">
                                <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 font-semibold text-emerald-300" data-testid="bulk-csv-valid-count">
                                    Prodotti pronti: {parseResult.validProducts.length}
                                </span>
                                <span className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-1 text-slate-300">
                                    Righe totali nel CSV: {parseResult.totalRows}
                                </span>
                                {parseResult.errors.length > 0 && (
                                    <span className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 font-semibold text-amber-300" data-testid="bulk-csv-error-count">
                                        Righe con errori: {parseResult.errors.length}
                                    </span>
                                )}
                            </div>

                            {parseResult.errors.length > 0 && (
                                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1 max-h-32 overflow-y-auto text-xs text-amber-200" data-testid="bulk-csv-errors-list">
                                    <p className="font-semibold text-amber-300">Errori di formattazione rilevati (queste righe verranno ignorate):</p>
                                    {parseResult.errors.slice(0, 15).map((err, idx) => (
                                        <p key={idx}>Riga {err.line}: {err.message}</p>
                                    ))}
                                    {parseResult.errors.length > 15 && (
                                        <p className="text-amber-300/80">Altri {parseResult.errors.length - 15} errori non mostrati.</p>
                                    )}
                                </div>
                            )}

                            {parseResult.validProducts.length > 0 && (
                                <div className="rounded-xl border border-white/10 overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-navy/90 text-slate-400">
                                            <tr>
                                                <th className="px-3 py-2 font-semibold">Titolo</th>
                                                <th className="px-3 py-2 font-semibold">Categoria</th>
                                                <th className="px-3 py-2 font-semibold">Sottocategoria</th>
                                                <th className="px-3 py-2 font-semibold">Condizione</th>
                                                <th className="px-3 py-2 font-semibold text-right">Prezzo</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/10">
                                            {parseResult.validProducts.slice(0, 5).map((p, i) => (
                                                <tr key={i} className="text-slate-200">
                                                    <td className="px-3 py-2 font-medium max-w-[180px] truncate">{p.titolo}</td>
                                                    <td className="px-3 py-2">{p.categoria}</td>
                                                    <td className="px-3 py-2 text-slate-400">{p.sottocategoria || "-"}</td>
                                                    <td className="px-3 py-2 capitalize">{p.condizione}</td>
                                                    <td className="px-3 py-2 text-right font-semibold text-brand">
                                                        {Number(p.prezzo).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10"
                        >
                            Annulla
                        </Button>
                        <Button
                            type="submit"
                            disabled={busy || !parseResult || parseResult.validProducts.length === 0}
                            data-testid="bulk-csv-submit-button"
                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold"
                        >
                            {busy
                                ? "Importazione su Neon in corso…"
                                : parseResult?.validProducts?.length
                                  ? `Importa ${parseResult.validProducts.length} prodotti nel Marketplace`
                                  : "Importa prodotti"}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function AnnuncioRow({ a, meta, onChange, onDelete }) {
    const fileRef = useRef(null);
    const [uploading, setUploading] = useState(false);
    const noleggio = a.tipo === "noleggio";
    const isPmProduct = a.source_table === "prodotti_marketplace" || String(a.id || "").startsWith("pm-");
    const isNuovo = !noleggio && (a.condizione === "nuovo" || a.tipo === "nuovo" || a.stato === "Nuovo");

    const upload = async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        setUploading(true);
        try {
            const fd = new FormData();
            files.forEach((f) => fd.append("files", f));
            const { data } = await api.post(`/annunci/${a.id}/foto`, fd, { headers: { "Content-Type": "multipart/form-data" } });
            onChange(data);
            toast.success("Foto caricate!");
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = "";
        }
    };

    const removeFoto = async (fotoId) => {
        try {
            const { data } = await api.delete(`/annunci/${a.id}/foto/${fotoId}`);
            onChange(data);
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    const toggleAttivo = async (v) => {
        try {
            const { data } = await api.put(`/annunci/${a.id}`, { attivo: v });
            onChange(data);
            toast.success(v ? "Annuncio visibile online" : "Annuncio nascosto");
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    const toggleVenduto = async () => {
        try {
            const { data } = await api.put(`/annunci/${a.id}`, { venduto: !a.venduto });
            onChange(data);
            toast.success(data.venduto ? "Segnato come venduto: non appare più nel Marketplace" : "Rimesso in vendita");
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    return (
        <div className={`rounded-3xl border p-5 sm:p-6 ${a.attivo ? "border-white/10 bg-navy-700/70" : "border-white/5 bg-navy-700/40 opacity-80"}`} data-testid={`my-annuncio-${a.id}`}>
            <div className="flex flex-col sm:flex-row gap-5">
                <img src={annuncioImg(a)} alt={a.titolo} className="h-32 w-full sm:w-44 rounded-2xl object-cover border border-white/10 shrink-0" />
                <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                                    noleggio
                                        ? "bg-brand/15 text-brand"
                                        : isNuovo
                                          ? "bg-sky-500/15 text-sky-300"
                                          : "bg-emerald-500/15 text-emerald-400"
                                }`}
                            >
                                {noleggio ? <Truck className="h-3 w-3" /> : isNuovo ? <Package className="h-3 w-3" /> : <Recycle className="h-3 w-3" />}
                                {noleggio ? "Noleggio" : isNuovo ? "Marketplace Nuovo" : `Marketplace Usato · ${a.stato || "Buono"}`}
                            </span>
                            {a.venduto && (
                                <span data-testid={`my-annuncio-venduto-badge-${a.id}`} className="ml-2 inline-flex items-center rounded-full bg-red-500/20 text-red-400 border border-red-500/40 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">Venduto</span>
                            )}
                            <h3 className="mt-1.5 font-display font-bold text-white truncate">{a.titolo}</h3>
                            <p className="mt-1 text-xs text-slate-400 flex flex-wrap gap-x-3">
                                {a.zona && <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-brand" /> {a.zona}</span>}
                                <span>{a.categoria}{a.sottocategoria ? ` / ${a.sottocategoria}` : ""}</span>
                                <span className="font-semibold text-brand">{prezzoLabel(a)}</span>
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <AnnuncioDialog meta={meta} annuncio={a} onUpdated={onChange} />
                            {!noleggio && !isPmProduct && (
                                <Button size="sm" variant="outline" onClick={toggleVenduto} data-testid={`my-annuncio-venduto-${a.id}`}
                                    className={`rounded-full h-8 ${a.venduto ? "border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10" : "border-white/15 text-slate-300 hover:bg-white/10"}`}>
                                    {a.venduto ? <><RotateCcw className="h-3.5 w-3.5 mr-1" /> Rimetti</> : <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Venduto</>}
                                </Button>
                            )}
                            <label className="flex items-center gap-2 text-xs text-slate-300">
                                {a.attivo ? <Eye className="h-3.5 w-3.5 text-emerald-400" /> : <EyeOff className="h-3.5 w-3.5 text-slate-500" />}
                                <Switch checked={!!a.attivo} onCheckedChange={toggleAttivo} data-testid={`my-annuncio-attivo-${a.id}`} className="data-[state=checked]:bg-brand" />
                            </label>
                            <Button size="icon" variant="ghost" onClick={() => onDelete(a)} data-testid={`my-annuncio-delete-${a.id}`} aria-label="Elimina annuncio" className="text-slate-400 hover:text-red-400 hover:bg-white/5">
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                    {!isPmProduct && (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                            {a.foto?.map((f) => (
                                <div key={f.id} className="relative group h-14 w-14 rounded-lg overflow-hidden border border-white/10" data-testid={`my-annuncio-foto-${f.id}`}>
                                    <img src={`${FILES_BASE}${f.path}`} alt="" className="h-full w-full object-cover" />
                                    <button type="button" onClick={() => removeFoto(f.id)} aria-label="Elimina foto" data-testid={`my-annuncio-foto-delete-${f.id}`}
                                        className="absolute inset-0 flex items-center justify-center bg-navy/80 text-red-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </div>
                            ))}
                            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={upload} data-testid={`my-annuncio-upload-input-${a.id}`} />
                            <Button type="button" size="sm" variant="outline" disabled={uploading || (a.foto?.length || 0) >= 10} onClick={() => fileRef.current?.click()} data-testid={`my-annuncio-upload-button-${a.id}`}
                                className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white">
                                {uploading ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5 mr-1.5" />}
                                {uploading ? "Caricamento…" : `Foto (${a.foto?.length || 0}/10)`}
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export function AnnunciPanel({ azienda, onGoToAbbonamento }) {
    const [items, setItems] = useState(null);
    const [prenotazioni, setPrenotazioni] = useState(null);
    const [meta, setMeta] = useState({ categorie: [], sottocategorie: {}, unita: [], stati_usato: [] });
    const [bulkOpen, setBulkOpen] = useState(false);
    const isPro = !azienda?.suspended;

    const load = useCallback(async () => {
        try {
            const [m, a, p] = await Promise.all([api.get("/annunci/meta"), api.get("/annunci/mine"), api.get("/prenotazioni/azienda")]);
            setMeta(m.data);
            setItems(a.data);
            setPrenotazioni(p.data);
        } catch (e) {
            toast.error(formatApiError(e));
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const replace = (fresh) => setItems((list) => list.map((x) => (x.id === fresh.id ? fresh : x)));
    const cambiaStato = async (id, stato) => {
        try {
            const { data } = await api.post(`/prenotazioni/${id}/stato`, { stato });
            setPrenotazioni((list) => list.map((x) => (x.id === id ? data : x)));
            toast.success(stato === "confermata" ? "Noleggio confermato: il cliente è stato avvisato" : "Richiesta rifiutata");
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };
    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelMotivo, setCancelMotivo] = useState("");
    const [cancelling, setCancelling] = useState(false);

    const annullaAzienda = (id) => {
        const p = prenotazioni?.find((x) => x.id === id);
        if (!p) return;
        setCancelMotivo("");
        setCancelTarget(p);
    };

    const confirmAnnullaAzienda = async () => {
        if (!cancelTarget) return;
        setCancelling(true);
        try {
            const { data } = await api.post(`/prenotazioni/${cancelTarget.id}/annulla-azienda`, { motivo: cancelMotivo });
            setPrenotazioni((list) => list.map((x) => (x.id === cancelTarget.id ? data : x)));
            toast.success(data.caparra_stato === "rimborsata" ? "Noleggio annullato e caparra rimborsata al cliente" : "Noleggio annullato");
            setCancelTarget(null);
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setCancelling(false);
        }
    };
    const inAttesa = prenotazioni?.filter((p) => p.stato === "richiesta").length || 0;
    const remove = async (a) => {
        try {
            await api.delete(`/annunci/${a.id}`);
            setItems((list) => list.filter((x) => x.id !== a.id));
            toast.success("Annuncio eliminato");
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    if (!isPro) {
        return (
            <div className="rounded-3xl border-2 border-brand/40 bg-gradient-to-b from-brand/10 to-navy-700/70 p-8 text-center" data-testid="annunci-locked">
                <Lock className="h-10 w-10 text-brand mx-auto" />
                <h3 className="mt-4 font-display font-bold text-white text-xl">Annunci riservati alle aziende PRO</h3>
                <p className="mt-2 text-sm text-slate-300 max-w-xl mx-auto">
                    Con l'abbonamento PRO pubblichi annunci illimitati per noleggiare macchinari e vendere prodotti nuovi o usati sul Marketplace.
                </p>
                <Button onClick={onGoToAbbonamento} data-testid="annunci-upgrade-button" className="mt-6 rounded-full bg-brand hover:bg-brand-dark text-white font-semibold">
                    Passa a PRO
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-5" data-testid="annunci-panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-display font-bold text-white text-xl">I tuoi annunci</h3>
                    <p className="mt-1 text-sm text-slate-400">Mezzi a noleggio e prodotti nuovi o usati visibili su /noleggio e /marketplace.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setBulkOpen(true)}
                        data-testid="annuncio-bulk-csv-button"
                        className="rounded-xl border-white/15 bg-navy/70 text-white hover:bg-white/10 font-semibold"
                    >
                        <FileSpreadsheet className="h-4 w-4 mr-1.5 text-brand" />
                        Importazione massiva CSV
                    </Button>
                    <AnnuncioDialog
                        meta={meta}
                        zoneDefault={azienda?.zone?.[0] || azienda?.citta || azienda?.indirizzo || ""}
                        onCreated={(a) => setItems((list) => [a, ...(list || [])])}
                        onOpenBulkCsv={() => setBulkOpen(true)}
                    />
                </div>
            </div>

            <BulkCsvDialog
                meta={meta}
                azienda={azienda}
                open={bulkOpen}
                onOpenChange={setBulkOpen}
                onImported={load}
            />

            {items && items.length === 0 && (
                <div className="rounded-3xl border border-dashed border-white/15 p-10 text-center" data-testid="annunci-mine-empty">
                    <Truck className="h-10 w-10 text-slate-500 mx-auto" />
                    <p className="mt-3 text-sm text-slate-400">Nessun annuncio ancora. Pubblica il primo o importa il tuo catalogo prodotti tramite CSV.</p>
                </div>
            )}
            {items && items.map((a) => <AnnuncioRow key={a.id} a={a} meta={meta} onChange={replace} onDelete={remove} />)}

            <div className="pt-6 border-t border-white/10" data-testid="prenotazioni-azienda">
                <h3 className="font-display font-bold text-white text-xl flex items-center gap-2">
                    <CalendarDays className="h-5 w-5 text-brand" /> Richieste di noleggio
                    {inAttesa > 0 && <span className="rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold px-2 py-0.5" data-testid="prenotazioni-in-attesa">{inAttesa} da gestire</span>}
                </h3>
                <p className="mt-1 mb-4 text-sm text-slate-400">Conferma o rifiuta le date richieste dai privati: i giorni confermati o in attesa risultano occupati nel calendario.</p>
                <PrenotazioniList items={prenotazioni} ruolo="azienda" onStato={cambiaStato} onAnnullaAzienda={annullaAzienda} />
            </div>

            <Dialog open={!!cancelTarget} onOpenChange={(v) => !v && setCancelTarget(null)}>
                <DialogContent className="bg-navy-700 border-white/10 text-white">
                    <DialogHeader>
                        <DialogTitle className="font-display">Annulla noleggio</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-slate-300">
                        {cancelTarget?.caparra_stato === "pagata"
                            ? `Annullare il noleggio di ${cancelTarget.client_name}? La caparra di ${Number(cancelTarget.caparra_importo).toLocaleString("it-IT", { style: "currency", currency: "EUR" })} verrà rimborsata automaticamente.`
                            : `Annullare il noleggio confermato di ${cancelTarget?.client_name}? Il cliente riceverà un avviso.`}
                    </p>
                    <div className="space-y-2 mt-2">
                        <Label className="text-slate-300 text-xs">Motivo dell'annullamento (facoltativo, visibile al cliente)</Label>
                        <Input value={cancelMotivo} onChange={(e) => setCancelMotivo(e.target.value)} placeholder="Es. Mezzo in manutenzione straordinaria" className={inputCls} />
                    </div>
                    <div className="flex justify-end gap-2 mt-4">
                        <Button type="button" variant="outline" onClick={() => setCancelTarget(null)} className="rounded-full border-white/20 text-white hover:bg-white/10">Indietro</Button>
                        <Button type="button" disabled={cancelling} onClick={confirmAnnullaAzienda} className="rounded-full bg-red-600 hover:bg-red-500 text-white font-semibold">
                            {cancelling ? "Annullamento…" : "Conferma annullamento"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
