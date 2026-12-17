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
    CheckCircle2,
    RotateCcw,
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
import { useAuth } from "@/context/AuthContext";
import { buildBulkCsvTemplate, parseCsvBulkCatalog } from "@/lib/csvCatalog";
import {
    DEFAULT_ANNUNCI_META,
    getAnnunciSubcategoriesFor,
    getCascadeLevelsForCategory,
    mergeAnnunciMeta,
    resolveAnnuncioCategory,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";
import { annuncioImg, prezzoLabel, resolveFotoPath } from "@/components/AnnuncioCard";
import { prepareWorkPhotoFile } from "@/lib/img";
import { PrenotazioniList } from "@/components/PrenotazioniList";
import { PrezzoIva, PrezzoIvaLine } from "@/components/PrezzoIva";

const inputCls = "bg-navy/70 border-white/10 text-white placeholder:text-slate-500";
const CUSTOM_SUB_VALUE = "__custom__";
const LEVEL_NONE_VALUE = "__none__";
const EMPTY = {
    tipo: "noleggio",
    titolo: "",
    descrizione: "",
    categoria: "",
    sottocategoria: "",
    categoria_slug: "",
    zona: "",
    modalita_prezzo: "giorno",
    chiedi_info: false,
    prezzo: "",
    iva_inclusa: false,
    unita: "giorno",
    stato: "Buono",
    telefono_whatsapp: "",
    email_contatto: "",
};

function resolveInitialTipo(a) {
    if (!a) return "noleggio";
    if (a.tipo === "noleggio") return "noleggio";
    if (a.tipo === "nuovo" || a.condizione === "nuovo" || (a.tipo === "marketplace" && a.stato === "Nuovo")) {
        return "nuovo";
    }
    return "usato";
}

function resolveInitialModalita(a, resolvedTipo) {
    if (resolvedTipo !== "noleggio") return "fisso";
    if (a?.chiedi_info === true || a?.modalita_prezzo === "chiedi_info" || a?.prezzo === null || a?.prezzo === undefined || a?.prezzo === "") {
        return "chiedi_info";
    }
    if (a?.modalita_prezzo === "ora" || a?.unita === "ora" || a?.unita_misura === "ora") {
        return "ora";
    }
    return "giorno";
}

function toForm(a, zoneDefault, azienda) {
    const defaultWa = String(azienda?.whatsapp || azienda?.telefono || "").trim();
    const defaultEm = String(azienda?.email || "").trim();
    if (!a) {
        return {
            ...EMPTY,
            zona: zoneDefault || "",
            telefono_whatsapp: defaultWa,
            email_contatto: defaultEm,
        };
    }
    const resolvedTipo = resolveInitialTipo(a);
    const resolvedCat = resolveAnnuncioCategory(a.categoria || "");
    const resolvedNode = resolveProductCategoryNode(null, resolvedCat, a.sottocategoria || "", a.categoria_slug || "");
    const modalita = resolveInitialModalita(a, resolvedTipo);
    return {
        tipo: resolvedTipo,
        titolo: a.titolo || "",
        descrizione: a.descrizione || "",
        categoria: resolvedNode ? resolvedNode.root_nome : resolvedCat,
        sottocategoria: resolvedNode && resolvedNode.sub_path ? resolvedNode.sub_path : (a.sottocategoria || ""),
        categoria_slug: resolvedNode ? resolvedNode.slug : (a.categoria_slug || ""),
        zona: a.zona || "",
        modalita_prezzo: modalita,
        chiedi_info: modalita === "chiedi_info",
        prezzo: a.prezzo !== undefined && a.prezzo !== null ? String(a.prezzo) : "",
        iva_inclusa: Boolean(a.iva_inclusa),
        unita: modalita === "ora" ? "ora" : a.unita || a.unita_misura || "giorno",
        stato: resolvedTipo === "nuovo" ? "Nuovo" : a.stato || "Buono",
        telefono_whatsapp: a.telefono_whatsapp || a.contatto_telefono || a.azienda_whatsapp || a.azienda_telefono || defaultWa,
        email_contatto: a.email_contatto || a.azienda_email || defaultEm,
    };
}

function AnnuncioDialog({ meta, azienda, zoneDefault, annuncio, onCreated, onUpdated, onOpenBulkCsv }) {
    const editing = !!annuncio;
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState(() => toForm(annuncio, zoneDefault, azienda));
    const [customSubMode, setCustomSubMode] = useState(false);
    const [pendingPhotos, setPendingPhotos] = useState([]);
    const [photoBusy, setPhotoBusy] = useState(false);
    const photoInputRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
    const isNoleggio = form.tipo === "noleggio";
    const isNuovo = form.tipo === "nuovo";
    const isUsato = form.tipo === "usato";
    const isChiediInfo = isNoleggio && (form.modalita_prezzo === "chiedi_info" || form.chiedi_info);

    const availableCategories = useMemo(() => {
        const base = Array.isArray(meta?.categorie) && meta.categorie.length > 0
            ? meta.categorie
            : DEFAULT_ANNUNCI_META.categorie;
        if (form.categoria && !base.includes(form.categoria)) {
            return [...base, form.categoria];
        }
        return base;
    }, [meta, form.categoria]);

    const presetSubs = useMemo(
        () => getAnnunciSubcategoriesFor(form.categoria, meta?.sottocategorie),
        [meta, form.categoria]
    );
    const cascade = useMemo(
        () => getCascadeLevelsForCategory(meta, form.categoria, form.sottocategoria, form.categoria_slug),
        [meta, form.categoria, form.sottocategoria, form.categoria_slug]
    );
    const statiUsato = useMemo(
        () => (Array.isArray(meta?.stati_usato) && meta.stati_usato.length > 0
            ? meta.stati_usato.filter((s) => s !== "Nuovo")
            : ["Ottimo", "Buono", "Revisionato", "Da sistemare"]),
        [meta]
    );
    const unitaList = useMemo(
        () => (Array.isArray(meta?.unita) && meta.unita.length > 0
            ? meta.unita.filter((u) => u !== "fisso")
            : ["giorno", "settimana", "mese"]),
        [meta]
    );

    const clearPendingPhotos = useCallback((items) => {
        items.forEach((p) => {
            if (p?.preview) URL.revokeObjectURL(p.preview);
        });
    }, []);

    const openChange = (v) => {
        setOpen(v);
        if (v) {
            const nextForm = toForm(annuncio, zoneDefault, azienda);
            setForm(nextForm);
            const list = getAnnunciSubcategoriesFor(nextForm.categoria, meta?.sottocategorie);
            setCustomSubMode(Boolean(nextForm.sottocategoria) && !list.includes(nextForm.sottocategoria));
            setPendingPhotos((prev) => {
                clearPendingPhotos(prev);
                return [];
            });
        } else {
            setPendingPhotos((prev) => {
                clearPendingPhotos(prev);
                return [];
            });
        }
    };

    const handlePendingPhotos = async (e) => {
        const rawFiles = Array.from(e.target.files || []);
        e.target.value = "";
        if (!rawFiles.length) return;
        if (pendingPhotos.length + rawFiles.length > 10) {
            toast.error(`Puoi allegare al massimo 10 foto (ne hai già selezionate ${pendingPhotos.length}).`);
            return;
        }
        setPhotoBusy(true);
        try {
            const added = [];
            for (const rawFile of rawFiles) {
                const prepared = await prepareWorkPhotoFile(rawFile);
                added.push({
                    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    file: prepared.file,
                    name: prepared.name,
                    preview: URL.createObjectURL(prepared.file),
                });
            }
            setPendingPhotos((prev) => [...prev, ...added]);
        } catch (err) {
            toast.error(err?.message || "Formato foto non supportato (usa JPG, PNG o WEBP).");
        } finally {
            setPhotoBusy(false);
        }
    };

    const removePendingPhoto = (id) => {
        setPendingPhotos((prev) => {
            const target = prev.find((x) => x.id === id);
            if (target?.preview) URL.revokeObjectURL(target.preview);
            return prev.filter((x) => x.id !== id);
        });
    };

    const handleTipoChange = (nextTipo) => {
        if (editing) return;
        setForm((f) => ({
            ...f,
            tipo: nextTipo,
            modalita_prezzo: nextTipo === "noleggio" ? (f.modalita_prezzo === "fisso" ? "giorno" : f.modalita_prezzo) : "fisso",
            chiedi_info: nextTipo === "noleggio" ? Boolean(f.chiedi_info) : false,
            unita: nextTipo === "noleggio" ? (f.unita === "ora" ? "ora" : "giorno") : "fisso",
            stato: nextTipo === "nuovo" ? "Nuovo" : f.stato === "Nuovo" ? "Buono" : f.stato || "Buono",
        }));
    };

    const handleCategoryChange = (nextCat) => {
        setCustomSubMode(false);
        const rootNode = resolveProductCategoryNode(meta, nextCat);
        const nextSlug = rootNode && rootNode.depth === 1 ? rootNode.slug : "";
        setForm((f) => {
            if (rootNode && rootNode.depth === 1) {
                return { ...f, categoria: nextCat, sottocategoria: "", categoria_slug: nextSlug };
            }
            const nextSubs = getAnnunciSubcategoriesFor(nextCat, meta?.sottocategorie);
            const keepSub = nextSubs.includes(f.sottocategoria) ? f.sottocategoria : "";
            return { ...f, categoria: nextCat, sottocategoria: keepSub, categoria_slug: "" };
        });
    };

    const handleSubcategorySelect = (val) => {
        if (val === CUSTOM_SUB_VALUE) {
            setCustomSubMode(true);
            setForm((f) => ({
                ...f,
                sottocategoria: presetSubs.includes(f.sottocategoria) ? "" : f.sottocategoria,
                categoria_slug: "",
            }));
        } else {
            setCustomSubMode(false);
            const node = resolveProductCategoryNode(meta, form.categoria, val);
            setForm((f) => ({
                ...f,
                sottocategoria: val,
                categoria_slug: node?.slug || "",
            }));
        }
    };

    const handleCascadeLevelSelect = (levelIdx, val) => {
        if (val === CUSTOM_SUB_VALUE) {
            setCustomSubMode(true);
            setForm((f) => ({ ...f, sottocategoria: "", categoria_slug: "" }));
            return;
        }
        setCustomSubMode(false);
        if (val === LEVEL_NONE_VALUE) {
            const parentNode = levelIdx > 0 ? cascade.selectedNodes[levelIdx - 1] : cascade.rootNode;
            setForm((f) => ({
                ...f,
                sottocategoria: parentNode?.sub_path || "",
                categoria_slug: parentNode?.slug || "",
            }));
            return;
        }
        const level = cascade.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === val);
        if (!chosen) return;
        setForm((f) => ({
            ...f,
            sottocategoria: chosen.sub_path || chosen.nome,
            categoria_slug: chosen.slug,
        }));
    };

    const submit = async (e) => {
        e.preventDefault();
        const categoriaClean = String(form.categoria || "").trim();
        if (!categoriaClean) {
            toast.error("Seleziona una categoria per l'annuncio.");
            return;
        }
        const parsedPrice = form.prezzo !== "" && form.prezzo !== null ? parseFloat(form.prezzo) : NaN;
        if (!isChiediInfo && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
            toast.error("Inserisci un prezzo valido maggiore di zero oppure seleziona Chiedi info.");
            return;
        }
        setBusy(true);
        try {
            const condizione = isNoleggio ? null : isNuovo ? "nuovo" : "usato";
            const modalita = isNoleggio ? (form.modalita_prezzo || "giorno") : "fisso";
            const waClean = String(form.telefono_whatsapp || "").trim();
            const emailClean = String(form.email_contatto || "").trim();
            const body = {
                ...form,
                categoria: categoriaClean,
                sottocategoria: String(form.sottocategoria || "").trim() || null,
                categoria_slug: String(form.categoria_slug || "").trim() || null,
                modalita_prezzo: modalita,
                chiedi_info: isChiediInfo,
                prezzo: isChiediInfo ? null : parsedPrice,
                iva_inclusa: Boolean(form.iva_inclusa),
                unita: isNoleggio ? (modalita === "ora" ? "ora" : "giorno") : "fisso",
                unita_misura: isNoleggio ? (modalita === "ora" ? "ora" : "giorno") : "fisso",
                stato: isNoleggio ? null : isNuovo ? "Nuovo" : form.stato || "Buono",
                condizione,
                telefono_whatsapp: waClean || null,
                contatto_telefono: waClean || null,
                email_contatto: emailClean || null,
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
            let finalAnnuncio = data;
            if (pendingPhotos.length > 0 && data?.id) {
                try {
                    const fd = new FormData();
                    pendingPhotos.forEach((p) => fd.append("files", p.file, p.name));
                    const photoRes = await api.post(`/annunci/${data.id}/foto`, fd);
                    if (photoRes?.data) finalAnnuncio = photoRes.data;
                } catch (photoErr) {
                    toast.error(`Annuncio creato, ma errore nel caricamento foto: ${formatApiError(photoErr)}`);
                }
            }
            toast.success("Annuncio pubblicato.");
            setOpen(false);
            setCustomSubMode(false);
            setPendingPhotos((prev) => {
                clearPendingPhotos(prev);
                return [];
            });
            setForm(toForm(null, zoneDefault, azienda));
            onCreated(finalAnnuncio);
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setBusy(false);
        }
    };

    const selectSubValue = customSubMode ? CUSTOM_SUB_VALUE : presetSubs.includes(form.sottocategoria) ? form.sottocategoria : "";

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
                                <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                    {availableCategories.map((c) => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-slate-300">Sottocategoria</Label>
                            {cascade.isTreeRoot && cascade.levels[0] && !customSubMode ? (
                                <Select
                                    key={form.categoria || "tree-none"}
                                    value={cascade.selectedNodes[0]?.slug || undefined}
                                    onValueChange={(val) => handleCascadeLevelSelect(0, val)}
                                    disabled={!form.categoria}
                                >
                                    <SelectTrigger data-testid="annuncio-sottocategoria-select" className={inputCls}>
                                        <SelectValue placeholder="Scegli sottocategoria…" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                        {cascade.levels[0].options.map((opt) => (
                                            <SelectItem key={opt.slug} value={opt.slug}>{opt.nome}</SelectItem>
                                        ))}
                                        <SelectItem value={CUSTOM_SUB_VALUE}>Altra / Personalizzata…</SelectItem>
                                    </SelectContent>
                                </Select>
                            ) : (
                                <Select
                                    key={form.categoria || "none"}
                                    value={selectSubValue || undefined}
                                    onValueChange={handleSubcategorySelect}
                                    disabled={!form.categoria}
                                >
                                    <SelectTrigger data-testid="annuncio-sottocategoria-select" className={inputCls}>
                                        <SelectValue placeholder={form.categoria ? "Scegli sottocategoria…" : "Scegli prima la categoria"} />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                        {presetSubs.map((s) => (
                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                        ))}
                                        <SelectItem value={CUSTOM_SUB_VALUE}>Altra / Personalizzata…</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                            {customSubMode && (
                                <Input
                                    value={form.sottocategoria}
                                    onChange={(e) => setForm((f) => ({ ...f, sottocategoria: e.target.value, categoria_slug: "" }))}
                                    data-testid="annuncio-sottocategoria-custom-input"
                                    placeholder="Inserisci sottocategoria specifica"
                                    className={`${inputCls} mt-2`}
                                />
                            )}
                        </div>

                        {cascade.isTreeRoot && !customSubMode && cascade.levels.slice(1).map((lvl) => (
                            <div key={`dialog-lvl-${lvl.levelIndex}`} className="space-y-2">
                                <Label className="text-slate-300">
                                    {lvl.depth === 3 ? "Tipologia / Dettaglio" : "Specificazione prodotto"}
                                </Label>
                                <Select
                                    key={`${cascade.selectedNodes[lvl.levelIndex - 1]?.slug || "sub"}-${lvl.levelIndex}`}
                                    value={lvl.selectedNode?.slug || undefined}
                                    onValueChange={(val) => handleCascadeLevelSelect(lvl.levelIndex, val)}
                                >
                                    <SelectTrigger
                                        data-testid={`annuncio-sottocategoria-level-${lvl.depth}`}
                                        className={inputCls}
                                    >
                                        <SelectValue placeholder={`Scegli in ${cascade.selectedNodes[lvl.levelIndex - 1]?.nome || ""}…`} />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                        {lvl.options.map((opt) => (
                                            <SelectItem key={opt.slug} value={opt.slug}>{opt.nome}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        ))}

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

                        {isNoleggio ? (
                            <>
                                <div className="space-y-2">
                                    <Label className="text-slate-300">Modalità prezzo noleggio</Label>
                                    <Select
                                        value={form.modalita_prezzo || "giorno"}
                                        onValueChange={(v) =>
                                            setForm((f) => ({
                                                ...f,
                                                modalita_prezzo: v,
                                                chiedi_info: v === "chiedi_info",
                                                unita: v === "ora" ? "ora" : "giorno",
                                            }))
                                        }
                                    >
                                        <SelectTrigger data-testid="annuncio-unita-select" className={inputCls}><SelectValue /></SelectTrigger>
                                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                                            <SelectItem value="giorno">Prezzo al giorno</SelectItem>
                                            <SelectItem value="ora">Prezzo all&apos;ora</SelectItem>
                                            <SelectItem value="chiedi_info">Chiedi info (prezzo facoltativo)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-2" data-testid="annuncio-prezzo-wrapper">
                                    <Label className="text-slate-300">
                                        {isChiediInfo ? "Prezzo (€ opzionale)" : form.modalita_prezzo === "ora" ? "Prezzo (€ / ora)" : "Prezzo (€ / giorno)"}
                                    </Label>
                                    <Input
                                        required={!isChiediInfo}
                                        disabled={isChiediInfo}
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        value={isChiediInfo ? "" : form.prezzo}
                                        onChange={(e) => set("prezzo")(e.target.value)}
                                        placeholder={isChiediInfo ? "Chiedi info via WhatsApp / Email" : form.modalita_prezzo === "ora" ? "Es. 25" : "Es. 80"}
                                        data-testid="annuncio-prezzo-input"
                                        className={`${inputCls} disabled:opacity-60`}
                                    />
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="space-y-2" data-testid="annuncio-prezzo-wrapper">
                                    <Label className="text-slate-300">Prezzo (€)</Label>
                                    <Input
                                        required
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        value={form.prezzo}
                                        onChange={(e) => set("prezzo")(e.target.value)}
                                        placeholder="Es. 50"
                                        data-testid="annuncio-prezzo-input"
                                        className={inputCls}
                                    />
                                </div>

                                {isNuovo ? (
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
                            </>
                        )}

                        <div className="sm:col-span-2">
                            <PrezzoIva
                                prezzo={form.prezzo}
                                ivaInclusa={Boolean(form.iva_inclusa)}
                                chiediInfo={isChiediInfo}
                                onChangeIvaInclusa={(v) => set("iva_inclusa")(v)}
                                unitLabel={isNoleggio ? (form.modalita_prezzo === "ora" ? "ora" : "giorno") : ""}
                                testIdPrefix="annuncio-prezzo-iva"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-slate-300">Cellulare / WhatsApp contatti</Label>
                            <Input
                                value={form.telefono_whatsapp || ""}
                                onChange={(e) => set("telefono_whatsapp")(e.target.value)}
                                data-testid="annuncio-whatsapp-input"
                                placeholder="Es. +39 333 1234567"
                                className={inputCls}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-slate-300">Email contatti</Label>
                            <Input
                                type="email"
                                value={form.email_contatto || ""}
                                onChange={(e) => set("email_contatto")(e.target.value)}
                                data-testid="annuncio-email-input"
                                placeholder="Es. info@azienda.it"
                                className={inputCls}
                            />
                        </div>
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
                    {!editing && (
                        <div className="space-y-2 rounded-2xl border border-white/10 bg-navy/50 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <Label className="text-slate-300 text-xs">
                                    Foto annuncio ({pendingPhotos.length}/10 · opzionale)
                                </Label>
                                <input
                                    ref={photoInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                    multiple
                                    className="hidden"
                                    onChange={handlePendingPhotos}
                                    data-testid="annuncio-dialog-photo-input"
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={photoBusy || busy || pendingPhotos.length >= 10}
                                    onClick={() => photoInputRef.current?.click()}
                                    data-testid="annuncio-dialog-photo-button"
                                    className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 text-xs h-8"
                                >
                                    {photoBusy ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5 mr-1.5 text-brand" />}
                                    {photoBusy ? "Elaborazione…" : pendingPhotos.length === 0 ? "Carica foto" : "Aggiungi foto"}
                                </Button>
                            </div>
                            {pendingPhotos.length > 0 && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                    {pendingPhotos.map((p) => (
                                        <div key={p.id} className="relative group h-14 w-14 rounded-lg overflow-hidden border border-white/15 bg-navy-900/95 p-0.5 flex items-center justify-center">
                                            <img src={p.preview} alt={p.name} className="max-h-full max-w-full object-contain" />
                                            <button
                                                type="button"
                                                onClick={() => removePendingPhoto(p.id)}
                                                aria-label="Rimuovi foto"
                                                className="absolute inset-0 flex items-center justify-center bg-navy/80 text-brand opacity-0 group-hover:opacity-100 transition-opacity"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <p className="text-[11px] text-slate-400">JPG, PNG o WEBP, max 5 MB ciascuna.</p>
                        </div>
                    )}

                    <Button
                        type="submit"
                        disabled={busy || photoBusy}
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
    const [defaultCategoria, setDefaultCategoria] = useState("Vendita & Usato");
    const [defaultSottocategoria, setDefaultSottocategoria] = useState("");
    const [defaultCategoriaSlug, setDefaultCategoriaSlug] = useState("vendita-usato");
    const [customSubMode, setCustomSubMode] = useState(false);
    const [fileName, setFileName] = useState("");
    const [csvText, setCsvText] = useState("");
    const [parseResult, setParseResult] = useState(null);
    const [parseFatal, setParseFatal] = useState("");
    const [busy, setBusy] = useState(false);
    const fileRef = useRef(null);

    const availableBulkCategories = useMemo(
        () => (Array.isArray(meta?.categorie) && meta.categorie.length > 0 ? meta.categorie : DEFAULT_ANNUNCI_META.categorie),
        [meta]
    );

    const presetSubs = useMemo(
        () => getAnnunciSubcategoriesFor(defaultCategoria, meta?.sottocategorie),
        [meta, defaultCategoria]
    );

    const bulkCascade = useMemo(
        () => getCascadeLevelsForCategory(meta, defaultCategoria, defaultSottocategoria, defaultCategoriaSlug),
        [meta, defaultCategoria, defaultSottocategoria, defaultCategoriaSlug]
    );

    useEffect(() => {
        if (open) {
            setDittaNome(azienda?.nome || "");
            setDittaEmail(azienda?.email || "");
            if (availableBulkCategories.length > 0 && !availableBulkCategories.includes(defaultCategoria)) {
                const firstCat = availableBulkCategories[0];
                const firstNode = resolveProductCategoryNode(meta, firstCat);
                setDefaultCategoria(firstCat);
                setDefaultCategoriaSlug(firstNode?.depth === 1 ? firstNode.slug : "");
            }
        }
    }, [open, azienda, availableBulkCategories, defaultCategoria, meta]);

    const runParse = useCallback((text, cat, sub, slug, cond, tree) => {
        if (!text.trim()) {
            setParseResult(null);
            setParseFatal("");
            return;
        }
        try {
            const res = parseCsvBulkCatalog(text, {
                categoria: cat,
                sottocategoria: sub,
                categoria_slug: slug,
                condizione: cond,
                albero_categorie_prodotti: tree,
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
            runParse(
                csvText,
                defaultCategoria,
                defaultSottocategoria,
                defaultCategoriaSlug,
                defaultCondizione,
                meta?.albero_categorie_prodotti
            );
        }
    }, [csvText, defaultCategoria, defaultSottocategoria, defaultCategoriaSlug, defaultCondizione, meta, runParse]);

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

    const handleBulkCascadeSelect = (levelIdx, val) => {
        if (val === CUSTOM_SUB_VALUE) {
            setCustomSubMode(true);
            setDefaultSottocategoria("");
            setDefaultCategoriaSlug("");
            return;
        }
        setCustomSubMode(false);
        if (val === LEVEL_NONE_VALUE) {
            const parentNode = levelIdx > 0 ? bulkCascade.selectedNodes[levelIdx - 1] : bulkCascade.rootNode;
            setDefaultSottocategoria(parentNode?.sub_path || "");
            setDefaultCategoriaSlug(parentNode?.slug || "");
            return;
        }
        const level = bulkCascade.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === val);
        if (!chosen) return;
        setDefaultSottocategoria(chosen.sub_path || chosen.nome);
        setDefaultCategoriaSlug(chosen.slug);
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
                default_categoria_slug: String(defaultCategoriaSlug || "").trim() || null,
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
                                    const rootNode = resolveProductCategoryNode(meta, v);
                                    setDefaultCategoriaSlug(rootNode?.depth === 1 ? rootNode.slug : "");
                                }}
                            >
                                <SelectTrigger data-testid="bulk-csv-categoria-select" className={inputCls}>
                                    <SelectValue placeholder="Scegli categoria…" />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                    {availableBulkCategories.map((c) => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Sottocategoria predefinita</Label>
                            {bulkCascade.isTreeRoot && bulkCascade.levels[0] && !customSubMode ? (
                                <Select
                                    key={defaultCategoria || "bulk-tree-none"}
                                    value={bulkCascade.selectedNodes[0]?.slug || undefined}
                                    onValueChange={(val) => handleBulkCascadeSelect(0, val)}
                                    disabled={!defaultCategoria}
                                >
                                    <SelectTrigger data-testid="bulk-csv-sottocategoria-select" className={inputCls}>
                                        <SelectValue placeholder="Opzionale…" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                        {bulkCascade.levels[0].options.map((opt) => (
                                            <SelectItem key={opt.slug} value={opt.slug}>{opt.nome}</SelectItem>
                                        ))}
                                        <SelectItem value={CUSTOM_SUB_VALUE}>Altra / Personalizzata…</SelectItem>
                                    </SelectContent>
                                </Select>
                            ) : (
                                <Select
                                    key={defaultCategoria || "bulk-none"}
                                    value={subSelectVal || undefined}
                                    onValueChange={(val) => {
                                        if (val === CUSTOM_SUB_VALUE) {
                                            setCustomSubMode(true);
                                            setDefaultSottocategoria("");
                                            setDefaultCategoriaSlug("");
                                        } else {
                                            setCustomSubMode(false);
                                            setDefaultSottocategoria(val);
                                            const node = resolveProductCategoryNode(meta, defaultCategoria, val);
                                            setDefaultCategoriaSlug(node?.slug || "");
                                        }
                                    }}
                                    disabled={!defaultCategoria}
                                >
                                    <SelectTrigger data-testid="bulk-csv-sottocategoria-select" className={inputCls}>
                                        <SelectValue placeholder={defaultCategoria ? "Opzionale…" : "Scegli prima la categoria"} />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                        {presetSubs.map((s) => (
                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                        ))}
                                        <SelectItem value={CUSTOM_SUB_VALUE}>Altra / Personalizzata…</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                            {customSubMode && (
                                <Input
                                    value={defaultSottocategoria}
                                    onChange={(e) => {
                                        setDefaultSottocategoria(e.target.value);
                                        setDefaultCategoriaSlug("");
                                    }}
                                    data-testid="bulk-csv-sottocategoria-custom-input"
                                    placeholder="Sottocategoria specifica"
                                    className={`${inputCls} mt-2`}
                                />
                            )}
                        </div>

                        {bulkCascade.isTreeRoot && !customSubMode && bulkCascade.levels.slice(1).map((lvl) => (
                            <div key={`bulk-lvl-${lvl.levelIndex}`} className="space-y-1.5">
                                <Label className="text-slate-300 text-xs">
                                    {lvl.depth === 3 ? "Tipologia / Dettaglio" : "Specificazione prodotto"}
                                </Label>
                                <Select
                                    key={`${bulkCascade.selectedNodes[lvl.levelIndex - 1]?.slug || "bulk-sub"}-${lvl.levelIndex}`}
                                    value={lvl.selectedNode?.slug || undefined}
                                    onValueChange={(val) => handleBulkCascadeSelect(lvl.levelIndex, val)}
                                >
                                    <SelectTrigger
                                        data-testid={`bulk-csv-sottocategoria-level-${lvl.depth}`}
                                        className={inputCls}
                                    >
                                        <SelectValue placeholder={`Opzionale in ${bulkCascade.selectedNodes[lvl.levelIndex - 1]?.nome || ""}…`} />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                        {lvl.options.map((opt) => (
                                            <SelectItem key={opt.slug} value={opt.slug}>{opt.nome}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        ))}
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
                        <div className="rounded-xl border border-brand/40 bg-brand/10 p-3 text-xs text-slate-200 flex items-start gap-2" data-testid="bulk-csv-fatal-error">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-brand" />
                            <span>{parseFatal}</span>
                        </div>
                    )}

                    {parseResult && (
                        <div className="space-y-3" data-testid="bulk-csv-preview">
                            <div className="flex flex-wrap items-center gap-3 text-xs">
                                <span className="rounded-lg bg-brand/15 border border-brand/30 px-2.5 py-1 font-semibold text-brand" data-testid="bulk-csv-valid-count">
                                    Prodotti pronti: {parseResult.validProducts.length}
                                </span>
                                <span className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-1 text-slate-300">
                                    Righe totali nel CSV: {parseResult.totalRows}
                                </span>
                                {parseResult.errors.length > 0 && (
                                    <span className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-1 font-semibold text-slate-200" data-testid="bulk-csv-error-count">
                                        Righe con errori: {parseResult.errors.length}
                                    </span>
                                )}
                            </div>

                            {parseResult.errors.length > 0 && (
                                <div className="rounded-xl border border-brand/30 bg-brand/10 p-3 space-y-1 max-h-32 overflow-y-auto text-xs text-slate-200" data-testid="bulk-csv-errors-list">
                                    <p className="font-semibold text-brand">Errori di formattazione rilevati (queste righe verranno ignorate):</p>
                                    {parseResult.errors.slice(0, 15).map((err, idx) => (
                                        <p key={idx}>Riga {err.line}: {err.message}</p>
                                    ))}
                                    {parseResult.errors.length > 15 && (
                                        <p className="text-slate-300">Altri {parseResult.errors.length - 15} errori non mostrati.</p>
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

function AnnuncioRow({ a, meta, azienda, onChange, onDelete }) {
    const fileRef = useRef(null);
    const [uploading, setUploading] = useState(false);
    const noleggio = a.tipo === "noleggio";
    const isPmProduct = a.source_table === "prodotti_marketplace" || String(a.id || "").startsWith("pm-");
    const isNuovo = !noleggio && (a.condizione === "nuovo" || a.tipo === "nuovo" || a.stato === "Nuovo");

    const upload = async (e) => {
        const rawFiles = Array.from(e.target.files || []);
        if (!rawFiles.length) return;
        setUploading(true);
        try {
            const fd = new FormData();
            for (const rawFile of rawFiles) {
                const prepared = await prepareWorkPhotoFile(rawFile);
                fd.append("files", prepared.file, prepared.name);
            }
            const { data } = await api.post(`/annunci/${a.id}/foto`, fd);
            onChange(data);
            toast.success("Foto caricate!");
        } catch (err) {
            toast.error(err?.response ? formatApiError(err) : (err?.message || "Errore caricamento foto."));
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
                <div className="h-32 w-full sm:w-44 rounded-2xl border border-white/10 shrink-0 bg-navy-900/95 p-1.5 flex items-center justify-center overflow-hidden">
                    <img src={annuncioImg(a)} alt={a.titolo} className="max-h-full max-w-full object-contain" />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                            <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                                    noleggio
                                        ? "bg-brand/15 text-brand"
                                        : "bg-white/10 text-slate-200"
                                }`}
                            >
                                {noleggio ? <Truck className="h-3 w-3" /> : isNuovo ? <Package className="h-3 w-3" /> : <Recycle className="h-3 w-3" />}
                                {noleggio ? "Noleggio" : isNuovo ? "Marketplace Nuovo" : `Marketplace Usato · ${a.stato || "Buono"}`}
                            </span>
                            {a.venduto ? (
                                <span data-testid={`my-annuncio-venduto-badge-${a.id}`} className="ml-2 inline-flex items-center rounded-full bg-white/10 text-slate-200 border border-white/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">Venduto</span>
                            ) : a.attivo === false || a.disponibile === false ? (
                                <span data-testid={`my-annuncio-nascosto-badge-${a.id}`} className="ml-2 inline-flex items-center gap-1 rounded-full bg-white/5 text-slate-400 border border-white/15 px-2 py-0.5 text-[11px] font-semibold">
                                    <EyeOff className="h-3 w-3" /> Nascosto
                                </span>
                            ) : (
                                <span data-testid={`my-annuncio-pubblicato-badge-${a.id}`} className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand/15 text-brand border border-brand/30 px-2 py-0.5 text-[11px] font-semibold">
                                    <Eye className="h-3 w-3" /> Pubblicato
                                </span>
                            )}
                            {a.azienda_verified === false && !a.venditore_privato && (
                                <span className="ml-2 inline-flex items-center rounded-full bg-white/5 text-slate-300 border border-white/10 px-2 py-0.5 text-[11px]">
                                    Azienda in attesa di verifica
                                </span>
                            )}
                            <h3 className="mt-1.5 font-display font-bold text-white truncate">{a.titolo}</h3>
                            <p className="mt-1 text-xs text-slate-400 flex flex-wrap gap-x-3">
                                {a.zona && <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-brand" /> {a.zona}</span>}
                                <span>{a.categoria}{a.sottocategoria ? ` / ${a.sottocategoria}` : ""}</span>
                                <span className="font-semibold text-brand">{prezzoLabel(a)}</span>
                            </p>
                            <PrezzoIvaLine
                                prezzo={a.prezzo}
                                ivaInclusa={Boolean(a.iva_inclusa)}
                                chiediInfo={Boolean(a.chiedi_info || a.modalita_prezzo === "chiedi_info")}
                                unitLabel={noleggio ? (a.modalita_prezzo === "ora" ? "ora" : "giorno") : ""}
                                className="mt-0.5"
                            />
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <AnnuncioDialog meta={meta} azienda={azienda} annuncio={a} onUpdated={onChange} />
                            {!noleggio && !isPmProduct && (
                                <Button size="sm" variant="outline" onClick={toggleVenduto} data-testid={`my-annuncio-venduto-${a.id}`}
                                    className={`rounded-full h-8 ${a.venduto ? "border-brand/40 text-brand hover:bg-brand/10" : "border-white/15 text-slate-300 hover:bg-white/10"}`}>
                                    {a.venduto ? <><RotateCcw className="h-3.5 w-3.5 mr-1" /> Rimetti</> : <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Venduto</>}
                                </Button>
                            )}
                            <label className="flex items-center gap-2 text-xs text-slate-300">
                                {a.attivo ? <Eye className="h-3.5 w-3.5 text-brand" /> : <EyeOff className="h-3.5 w-3.5 text-slate-500" />}
                                <Switch checked={!!a.attivo} onCheckedChange={toggleAttivo} data-testid={`my-annuncio-attivo-${a.id}`} className="data-[state=checked]:bg-brand" />
                            </label>
                            <Button size="icon" variant="ghost" onClick={() => onDelete(a)} data-testid={`my-annuncio-delete-${a.id}`} aria-label="Elimina annuncio" className="text-slate-400 hover:text-white hover:bg-white/5">
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                    {(() => {
                        const maxFoto = isPmProduct ? 1 : 10;
                        const rowFoto = Array.isArray(a.foto) && a.foto.length > 0
                            ? a.foto
                            : a.immagine_url
                              ? [{ id: "main", path: a.immagine_url }]
                              : [];
                        return (
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                                {rowFoto.map((f) => (
                                    <div key={f.id} className="relative group h-14 w-14 rounded-lg overflow-hidden border border-white/10 bg-navy-900/95 p-0.5 flex items-center justify-center" data-testid={`my-annuncio-foto-${f.id}`}>
                                        <img src={resolveFotoPath(f.path)} alt="" className="max-h-full max-w-full object-contain" />
                                        <button type="button" onClick={() => removeFoto(f.id)} aria-label="Elimina foto" data-testid={`my-annuncio-foto-delete-${f.id}`}
                                            className="absolute inset-0 flex items-center justify-center bg-navy/80 text-brand opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                ))}
                                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple={!isPmProduct} className="hidden" onChange={upload} data-testid={`my-annuncio-upload-input-${a.id}`} />
                                <Button type="button" size="sm" variant="outline" disabled={uploading || rowFoto.length >= maxFoto} onClick={() => fileRef.current?.click()} data-testid={`my-annuncio-upload-button-${a.id}`}
                                    className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white">
                                    {uploading ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5 mr-1.5" />}
                                    {uploading ? "Caricamento…" : `Foto (${rowFoto.length}/${maxFoto})`}
                                </Button>
                            </div>
                        );
                    })()}
                </div>
            </div>
        </div>
    );
}

export function AnnunciPanel({ azienda, onGoToAbbonamento }) {
    const { user, loading: authLoading } = useAuth();
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [prenotazioni, setPrenotazioni] = useState(null);
    const [meta, setMeta] = useState(DEFAULT_ANNUNCI_META);
    const [bulkOpen, setBulkOpen] = useState(false);
    const isPro = !azienda?.suspended;

    const load = useCallback(async () => {
        if (authLoading) return;
        if (!user?.id || user.role !== "azienda") {
            try {
                const mRes = await api.get("/annunci/meta");
                setMeta(mRes?.data ? mergeAnnunciMeta(mRes.data) : DEFAULT_ANNUNCI_META);
            } catch {
                setMeta(DEFAULT_ANNUNCI_META);
            }
            setItems([]);
            setLoadError("");
            setLoading(false);
            setPrenotazioni([]);
            return;
        }

        setLoading(true);
        setLoadError("");
        const [mRes, aRes, pRes] = await Promise.allSettled([
            api.get("/annunci/meta"),
            api.get("/annunci/mine", { params: { _t: Date.now() } }),
            api.get("/prenotazioni/azienda"),
        ]);

        if (mRes.status === "fulfilled" && mRes.value?.data) {
            setMeta(mergeAnnunciMeta(mRes.value.data));
        } else {
            setMeta(DEFAULT_ANNUNCI_META);
        }

        if (aRes.status === "fulfilled") {
            const payload = aRes.value?.data;
            const list = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : null;
            if (list) {
                setItems(list);
                setLoadError("");
            } else {
                setLoadError("Risposta non valida dal server nel caricamento dei tuoi annunci.");
            }
        } else {
            const msg = formatApiError(aRes.reason);
            setLoadError(msg);
            if (aRes.reason?.response?.status !== 401) {
                toast.error(msg);
            }
        }

        if (pRes.status === "fulfilled" && Array.isArray(pRes.value?.data)) {
            setPrenotazioni(pRes.value.data);
        } else {
            setPrenotazioni((prev) => prev ?? []);
        }
        setLoading(false);
    }, [authLoading, user?.id, user?.role]);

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
                <h3 className="mt-4 font-display font-bold text-white text-xl">Gestione annunci momentaneamente sospesa</h3>
                <p className="mt-2 text-sm text-slate-300 max-w-xl mx-auto">
                    Verifica lo stato del tuo profilo aziendale per pubblicare annunci di noleggio, usato e nuovo sul Marketplace.
                </p>
                <Button onClick={onGoToAbbonamento} data-testid="annunci-upgrade-button" className="mt-6 rounded-full bg-brand hover:bg-brand-dark text-white font-semibold">
                    Vai al profilo azienda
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
                        azienda={azienda}
                        zoneDefault={azienda?.zone?.[0] || azienda?.citta || azienda?.indirizzo || ""}
                        onCreated={(a) => {
                            if (a?.id) {
                                setItems((list) => [a, ...(list || []).filter((x) => x.id !== a.id)]);
                            }
                            load();
                        }}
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

            {loadError && (
                <div className="rounded-2xl border border-brand/40 bg-brand/10 p-4 flex flex-wrap items-center justify-between gap-3" data-testid="annunci-mine-error">
                    <div className="flex items-start gap-2.5 text-sm text-slate-200">
                        <AlertCircle className="h-5 w-5 text-brand shrink-0 mt-0.5" />
                        <div>
                            <p className="font-semibold text-white">Impossibile caricare i tuoi annunci</p>
                            <p className="text-xs text-slate-300 mt-0.5">{loadError}</p>
                        </div>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={load} className="rounded-full border-brand/40 text-white hover:bg-brand/20">
                        Riprova
                    </Button>
                </div>
            )}

            {loading && items === null && !loadError && (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-10 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-brand" /> Caricamento dei tuoi annunci…
                </div>
            )}

            {!loading && !loadError && items && items.length === 0 && (
                <div className="rounded-3xl border border-dashed border-white/15 p-10 text-center" data-testid="annunci-mine-empty">
                    <Truck className="h-10 w-10 text-slate-500 mx-auto" />
                    <p className="mt-3 text-sm text-slate-400">Nessun annuncio ancora. Pubblica il primo o importa il tuo catalogo prodotti tramite CSV.</p>
                </div>
            )}
            {items && items.map((a) => <AnnuncioRow key={a.id} a={a} meta={meta} azienda={azienda} onChange={replace} onDelete={remove} />)}

            <div className="pt-6 border-t border-white/10" data-testid="prenotazioni-azienda">
                <h3 className="font-display font-bold text-white text-xl flex items-center gap-2">
                    <CalendarDays className="h-5 w-5 text-brand" /> Richieste di noleggio
                    {inAttesa > 0 && <span className="rounded-full bg-brand/20 text-brand text-xs font-bold px-2 py-0.5" data-testid="prenotazioni-in-attesa">{inAttesa} da gestire</span>}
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
                        <Button type="button" disabled={cancelling} onClick={confirmAnnullaAzienda} className="rounded-full bg-brand hover:bg-brand-dark text-white font-semibold">
                            {cancelling ? "Annullamento…" : "Conferma annullamento"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
