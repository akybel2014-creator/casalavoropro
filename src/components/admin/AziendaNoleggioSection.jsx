import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
    AlertTriangle,
    ChevronDown,
    ChevronUp,
    ExternalLink,
    ImagePlus,
    Layers,
    MapPin,
    PauseCircle,
    PlayCircle,
    Plus,
    Trash2,
    Truck,
    X,
} from "lucide-react";
import { annuncioImg, prezzoLabel } from "@/components/AnnuncioCard";
import { PrezzoIva, PrezzoIvaLine } from "@/components/PrezzoIva";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { convertImageUrlToWebP, prepareWorkPhotoFile } from "@/lib/img";
import { normalizeCatalogDuplicateKey } from "@/lib/smartCatalogParser";
import {
    DEFAULT_ANNUNCI_META,
    getCascadeLevelsForCategory,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";

const LEVEL_NONE_VALUE = "__none__";
const DEFAULT_NOLEGGIO_CATEGORY = "Movimentazione";
const DEFAULT_NOLEGGIO_SUBCATEGORY = "Movimento terra (miniescavatori, minipale, dumper)";

export const NOLEGGIO_UNITA_OPTIONS = [
    { value: "giorno", label: "Prezzo al giorno" },
    { value: "ora", label: "Prezzo all'ora" },
    { value: "chiedi_info", label: "Chiedi info (prezzo su richiesta)" },
];

export function createEmptyNoleggioDraft(defaultZone = "", defaultWhatsapp = "", defaultEmail = "") {
    const defaultNode = resolveProductCategoryNode(
        DEFAULT_ANNUNCI_META,
        DEFAULT_NOLEGGIO_CATEGORY,
        DEFAULT_NOLEGGIO_SUBCATEGORY
    );
    const rootCat = defaultNode?.root_nome || DEFAULT_ANNUNCI_META.categorie[0] || DEFAULT_NOLEGGIO_CATEGORY;
    const subPath = defaultNode?.sub_path || "";
    const slug = defaultNode?.slug || "";

    return {
        draftId: `nol-draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        titolo: "",
        categoria: rootCat,
        sottocategoria: subPath,
        categoria_slug: slug,
        modalita_prezzo: "giorno",
        chiedi_info: false,
        prezzo: "",
        iva_inclusa: false,
        unita_misura: "giorno",
        cauzione: "",
        comune: String(defaultZone || "").trim(),
        telefono_whatsapp: String(defaultWhatsapp || "").trim(),
        email_contatto: String(defaultEmail || "").trim(),
        descrizione: "",
        pendingFiles: [],
        urlPhotos: [],
        urlInput: "",
        error: "",
    };
}

export function revokeNoleggioDraftPreviews(drafts) {
    if (!Array.isArray(drafts)) return;
    for (const draft of drafts) {
        if (!Array.isArray(draft?.pendingFiles)) continue;
        for (const item of draft.pendingFiles) {
            if (item?.previewUrl && String(item.previewUrl).startsWith("blob:")) {
                try {
                    URL.revokeObjectURL(item.previewUrl);
                } catch {
                    // ignora
                }
            }
        }
    }
}

function formatBytesShort(bytes) {
    const n = Number(bytes || 0);
    if (!n || n <= 0) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function NoleggioDraftCard({
    draft,
    index,
    meta,
    defaultZone,
    isDuplicateTitle = false,
    onChange,
    onRemove,
}) {
    const fileInputRef = useRef(null);
    const [photoBusy, setPhotoBusy] = useState(false);

    const cascade = getCascadeLevelsForCategory(
        meta,
        draft.categoria,
        draft.sottocategoria,
        draft.categoria_slug
    );
    const resolvedNode = resolveProductCategoryNode(
        meta,
        draft.categoria,
        draft.sottocategoria,
        draft.categoria_slug
    );

    const totalPhotos = (draft.pendingFiles?.length || 0) + (draft.urlPhotos?.length || 0);

    const handleRootCategoryChange = (nextCat) => {
        const rootNode = resolveProductCategoryNode(meta, nextCat);
        onChange(draft.draftId, {
            categoria: nextCat,
            sottocategoria: "",
            categoria_slug: rootNode && rootNode.depth === 1 ? rootNode.slug : "",
            error: "",
        });
    };

    const handleCascadeLevelChange = (levelIndex, selectedSlug) => {
        if (selectedSlug === LEVEL_NONE_VALUE) {
            if (levelIndex === 0) {
                const rootNode = resolveProductCategoryNode(meta, draft.categoria);
                onChange(draft.draftId, {
                    sottocategoria: "",
                    categoria_slug: rootNode && rootNode.depth === 1 ? rootNode.slug : "",
                });
            } else {
                const prevSelected = cascade.selectedNodes[levelIndex - 1];
                onChange(draft.draftId, {
                    sottocategoria: prevSelected?.sub_path || "",
                    categoria_slug: prevSelected?.slug || "",
                });
            }
            return;
        }
        const level = cascade.levels[levelIndex];
        const chosenNode = level?.options?.find((opt) => opt.slug === selectedSlug);
        if (!chosenNode) return;
        onChange(draft.draftId, {
            sottocategoria: chosenNode.sub_path || chosenNode.nome,
            categoria_slug: chosenNode.slug,
        });
    };

    const handleFilesSelected = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (files.length === 0) return;

        const remainingSlots = Math.max(0, 10 - totalPhotos);
        if (remainingSlots <= 0) {
            toast.error("Massimo 10 foto per singolo mezzo a noleggio.");
            return;
        }

        const slice = files.slice(0, remainingSlots);
        setPhotoBusy(true);
        try {
            const preparedList = [];
            for (const f of slice) {
                const prepared = await prepareWorkPhotoFile(f, {
                    kind: "photo",
                    maxWidth: 800,
                    maxHeight: 800,
                    quality: 0.7,
                    maxBytes: 5 * 1024 * 1024,
                });
                preparedList.push({
                    id: `nol-file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    file: prepared.file,
                    previewUrl: URL.createObjectURL(prepared.file),
                    name: prepared.name,
                    size: prepared.size,
                    mime: prepared.mime,
                });
            }
            onChange(draft.draftId, {
                pendingFiles: [...(draft.pendingFiles || []), ...preparedList],
                error: "",
            });
            toast.success(
                `${preparedList.length} ${preparedList.length === 1 ? "foto pronta" : "foto pronte"} per l'upload su file_blobs.`
            );
        } catch (err) {
            toast.error(err?.message || "Errore durante la preparazione delle foto.");
        } finally {
            setPhotoBusy(false);
        }
    };

    const handleAddPhotoUrl = async () => {
        const clean = String(draft.urlInput || "").trim();
        if (!clean) return;
        if (!/^(https?:\/\/|\/api\/files\/)/i.test(clean)) {
            toast.error("Inserisci un URL valido (es. https://… oppure /api/files/…).");
            return;
        }
        if (totalPhotos >= 10) {
            toast.error("Massimo 10 foto per singolo mezzo a noleggio.");
            return;
        }
        if ((draft.urlPhotos || []).some((u) => u.path === clean)) {
            onChange(draft.draftId, { urlInput: "" });
            return;
        }
        setPhotoBusy(true);
        try {
            const converted = clean.startsWith("/api/files/")
                ? { path: clean, filename: clean.split("/").pop()?.split("?")[0] || `foto-${totalPhotos + 1}.webp`, converted: false }
                : await convertImageUrlToWebP(clean, { kind: "photo", maxWidth: 800, maxHeight: 800, quality: 0.7 });
            onChange(draft.draftId, {
                urlPhotos: [
                    ...(draft.urlPhotos || []),
                    {
                        id: `nol-url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        path: converted.path || clean,
                        filename: converted.filename || `foto-${totalPhotos + 1}.webp`,
                    },
                ],
                urlInput: "",
                error: "",
            });
            if (converted.converted) {
                toast.success("Immagine da URL convertita automaticamente in WebP.");
            }
        } finally {
            setPhotoBusy(false);
        }
    };

    const handleRemovePendingFile = (fileId) => {
        const target = (draft.pendingFiles || []).find((f) => f.id === fileId);
        if (target?.previewUrl && String(target.previewUrl).startsWith("blob:")) {
            try {
                URL.revokeObjectURL(target.previewUrl);
            } catch {
                // ignora
            }
        }
        onChange(draft.draftId, {
            pendingFiles: (draft.pendingFiles || []).filter((f) => f.id !== fileId),
        });
    };

    const handleRemoveUrlPhoto = (photoId) => {
        onChange(draft.draftId, {
            urlPhotos: (draft.urlPhotos || []).filter((u) => u.id !== photoId),
        });
    };

    const previewItems = [
        ...(draft.pendingFiles || []).map((f) => ({
            kind: "file",
            id: f.id,
            src: f.previewUrl,
            label: f.name,
            badge: formatBytesShort(f.size),
        })),
        ...(draft.urlPhotos || []).map((u) => ({
            kind: "url",
            id: u.id,
            src: u.path,
            label: u.filename,
            badge: "URL",
        })),
    ];

    const modalitaPrezzo =
        draft.modalita_prezzo ||
        (draft.chiedi_info ? "chiedi_info" : draft.unita_misura === "ora" ? "ora" : "giorno");
    const isChiediInfo = modalitaPrezzo === "chiedi_info";

    return (
        <div
            data-testid={`admin-azienda-noleggio-draft-${index}`}
            className={`rounded-2xl border p-4 space-y-3 bg-navy-800/75 ${
                draft.error ? "border-brand" : "border-white/10"
            }`}
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center h-6 px-2.5 rounded-full bg-brand/15 border border-brand/30 text-[11px] font-bold text-brand">
                        Mezzo #{index + 1}
                    </span>
                    <span className="text-xs font-medium text-slate-300 truncate max-w-[260px]">
                        {draft.titolo.trim() || "Nuovo mezzo a noleggio"}
                    </span>
                </div>
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onRemove(draft.draftId)}
                    data-testid={`admin-azienda-noleggio-remove-${index}`}
                    className="h-7 px-2 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-white/10 gap-1"
                >
                    <Trash2 className="h-3.5 w-3.5" /> Rimuovi
                </Button>
            </div>

            {draft.error && (
                <div className="rounded-xl border border-brand/40 bg-brand/10 px-3 py-2 text-xs text-slate-100 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-brand shrink-0" />
                    <span>{draft.error}</span>
                </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Titolo mezzo *</Label>
                    <Input
                        value={draft.titolo}
                        onChange={(e) => onChange(draft.draftId, { titolo: e.target.value, error: "" })}
                        placeholder="es. Miniescavatore Bobcat E19 / Piattaforma 14m"
                        data-testid={`admin-azienda-noleggio-titolo-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                    {isDuplicateTitle && (
                        <p className="rounded-lg border border-brand/40 bg-brand/15 px-2.5 py-1 text-[11px] text-slate-100 flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 text-brand shrink-0" />
                            Titolo già presente per questa azienda.
                        </p>
                    )}
                </div>
                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Comune / Zona ritiro</Label>
                    <Input
                        value={draft.comune}
                        onChange={(e) => onChange(draft.draftId, { comune: e.target.value })}
                        placeholder={defaultZone ? `Predefinito: ${defaultZone}` : "es. Bassano del Grappa, Vicenza"}
                        data-testid={`admin-azienda-noleggio-comune-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Modalità prezzo *</Label>
                    <Select
                        value={modalitaPrezzo}
                        onValueChange={(v) =>
                            onChange(draft.draftId, {
                                modalita_prezzo: v,
                                chiedi_info: v === "chiedi_info",
                                unita_misura: v === "ora" ? "ora" : "giorno",
                                error: "",
                            })
                        }
                    >
                        <SelectTrigger
                            data-testid={`admin-azienda-noleggio-unita-${index}`}
                            className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                            {NOLEGGIO_UNITA_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">
                        {isChiediInfo ? "Prezzo (€ opzionale)" : modalitaPrezzo === "ora" ? "Prezzo (€ / ora) *" : "Prezzo (€ / giorno) *"}
                    </Label>
                    <Input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={isChiediInfo}
                        value={isChiediInfo ? "" : draft.prezzo}
                        onChange={(e) => onChange(draft.draftId, { prezzo: e.target.value, error: "" })}
                        placeholder={isChiediInfo ? "Chiedi info su WhatsApp / Email" : modalitaPrezzo === "ora" ? "es. 25" : "es. 120"}
                        data-testid={`admin-azienda-noleggio-prezzo-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs disabled:opacity-60"
                    />
                </div>
                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Cauzione (€ opzionale)</Label>
                    <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={draft.cauzione}
                        onChange={(e) => onChange(draft.draftId, { cauzione: e.target.value })}
                        placeholder="es. 300"
                        data-testid={`admin-azienda-noleggio-cauzione-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                </div>
            </div>

            <PrezzoIva
                prezzo={draft.prezzo}
                ivaInclusa={Boolean(draft.iva_inclusa)}
                chiediInfo={isChiediInfo}
                onChangeIvaInclusa={(val) => onChange(draft.draftId, { iva_inclusa: val })}
                unitLabel={modalitaPrezzo === "ora" ? "ora" : "giorno"}
                compact
                testIdPrefix={`admin-azienda-noleggio-prezzo-iva-${index}`}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Cellulare / WhatsApp diretto</Label>
                    <Input
                        value={draft.telefono_whatsapp || ""}
                        onChange={(e) => onChange(draft.draftId, { telefono_whatsapp: e.target.value })}
                        placeholder="es. +39 333 1234567"
                        data-testid={`admin-azienda-noleggio-whatsapp-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                </div>
                <div className="space-y-1.5">
                    <Label className="text-slate-300 text-xs">Email contatti</Label>
                    <Input
                        type="email"
                        value={draft.email_contatto || ""}
                        onChange={(e) => onChange(draft.draftId, { email_contatto: e.target.value })}
                        placeholder="es. info@azienda.it"
                        data-testid={`admin-azienda-noleggio-email-${index}`}
                        className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                    />
                </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-navy/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-slate-200 text-xs font-semibold flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-brand" />
                        Categoria &amp; Sottocategoria Noleggio
                    </Label>
                    {resolvedNode && (
                        <span className="text-[11px] text-brand font-mono truncate max-w-full">
                            {resolvedNode.path}
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                        <Label className="text-[11px] text-slate-400">Categoria principale</Label>
                        <Select value={draft.categoria} onValueChange={handleRootCategoryChange}>
                            <SelectTrigger
                                data-testid={`admin-azienda-noleggio-categoria-${index}`}
                                className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white max-h-64">
                                {(meta?.categorie || DEFAULT_ANNUNCI_META.categorie).map((c) => (
                                    <SelectItem key={c} value={c}>
                                        {c}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {cascade.levels.map((level) => (
                        <div key={`nol-level-${draft.draftId}-${level.levelIndex}`} className="space-y-1">
                            <Label className="text-[11px] text-slate-400">
                                {level.levelIndex === 0 ? "Sottocategoria" : `Livello ${level.depth}`}
                            </Label>
                            <Select
                                value={level.selectedNode?.slug || LEVEL_NONE_VALUE}
                                onValueChange={(v) => handleCascadeLevelChange(level.levelIndex, v)}
                            >
                                <SelectTrigger
                                    data-testid={`admin-azienda-noleggio-sub-${index}-${level.levelIndex}`}
                                    className="bg-navy/80 border-white/10 text-white h-9 text-xs"
                                >
                                    <SelectValue placeholder="Seleziona…" />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white max-h-64">
                                    <SelectItem value={LEVEL_NONE_VALUE}>
                                        {level.levelIndex === 0 ? "Tutte / Generico" : "Fermati al livello precedente"}
                                    </SelectItem>
                                    {level.options.map((opt) => (
                                        <SelectItem key={opt.slug} value={opt.slug}>
                                            {opt.nome}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ))}
                </div>
            </div>

            <div className="space-y-1.5">
                <Label className="text-slate-300 text-xs">Descrizione mezzo e condizioni di noleggio</Label>
                <Textarea
                    rows={2}
                    value={draft.descrizione}
                    onChange={(e) => onChange(draft.draftId, { descrizione: e.target.value })}
                    placeholder="Specifiche tecniche, accessori inclusi, modalità di consegna o ritiro in sede…"
                    data-testid={`admin-azienda-noleggio-descrizione-${index}`}
                    className="bg-navy/80 border-white/10 text-white text-xs"
                />
            </div>

            {/* Foto mezzo (multi-upload file_blobs + URL opzionale) */}
            <div className="rounded-xl border border-white/10 bg-navy/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-slate-200 text-xs font-semibold flex items-center gap-1.5">
                        <ImagePlus className="h-3.5 w-3.5 text-brand" />
                        Foto mezzo ({totalPhotos}/10)
                    </Label>
                    <span className="text-[11px] text-slate-400">
                        JPG, PNG o WebP (max 5 MB). Prima foto = immagine principale.
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                        multiple
                        onChange={handleFilesSelected}
                        className="hidden"
                    />
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={photoBusy || totalPhotos >= 10}
                        onClick={() => fileInputRef.current?.click()}
                        data-testid={`admin-azienda-noleggio-upload-${index}`}
                        className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 h-8 text-xs font-semibold gap-1.5"
                    >
                        <ImagePlus className="h-3.5 w-3.5" />
                        {photoBusy ? "Preparazione…" : "Carica foto da file"}
                    </Button>

                    <div className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] flex items-center gap-1.5">
                        <Input
                            value={draft.urlInput}
                            onChange={(e) => onChange(draft.draftId, { urlInput: e.target.value })}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddPhotoUrl();
                                }
                            }}
                            placeholder="Oppure incolla URL immagine (https://…)"
                            data-testid={`admin-azienda-noleggio-url-input-${index}`}
                            className="bg-navy/80 border-white/10 text-white h-8 text-xs"
                        />
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!String(draft.urlInput || "").trim() || totalPhotos >= 10}
                            onClick={handleAddPhotoUrl}
                            data-testid={`admin-azienda-noleggio-url-add-${index}`}
                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 h-8 text-xs shrink-0"
                        >
                            + URL
                        </Button>
                    </div>
                </div>

                {previewItems.length > 0 && (
                    <div
                        className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1"
                        data-testid={`admin-azienda-noleggio-photos-preview-${index}`}
                    >
                        {previewItems.map((pic, picIdx) => (
                            <div
                                key={pic.id}
                                className="relative group rounded-xl overflow-hidden border border-white/10 bg-navy-900/80"
                            >
                                <div className="h-24 w-full flex items-center justify-center bg-navy-900/95 p-1">
                                    <img
                                        src={pic.src}
                                        alt={pic.label || `Foto ${picIdx + 1}`}
                                        className="max-h-full max-w-full object-contain"
                                    />
                                </div>
                                {picIdx === 0 && (
                                    <span className="absolute top-1.5 left-1.5 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white shadow">
                                        Copertina
                                    </span>
                                )}
                                <span className="absolute bottom-1 left-1 right-1 truncate rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-slate-200">
                                    {pic.label}{pic.badge ? ` · ${pic.badge}` : ""}
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        pic.kind === "file"
                                            ? handleRemovePendingFile(pic.id)
                                            : handleRemoveUrlPhoto(pic.id)
                                    }
                                    aria-label="Rimuovi foto mezzo"
                                    className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/75 hover:bg-brand text-white flex items-center justify-center transition-colors"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function AziendaNoleggioSection({
    mode = "create",
    expanded,
    onToggleExpanded,
    drafts = [],
    onDraftsChange,
    existingItems = [],
    existingLoading = false,
    onToggleExistingItem,
    onDeleteExistingItem,
    existingBusyId = null,
    meta = DEFAULT_ANNUNCI_META,
    defaultZone = "",
    defaultWhatsapp = "",
    defaultEmail = "",
}) {
    const firstZone = String(defaultZone || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)[0] || "";

    useEffect(() => {
        if (!meta?.categorie?.length) return;
    }, [meta]);

    const handleAddDraft = () => {
        const next = [...drafts, createEmptyNoleggioDraft(firstZone, defaultWhatsapp, defaultEmail)];
        onDraftsChange(next);
        if (!expanded) onToggleExpanded(true);
    };

    const handleUpdateDraft = (draftId, patch) => {
        onDraftsChange(
            drafts.map((item) => (item.draftId === draftId ? { ...item, ...patch } : item))
        );
    };

    const handleRemoveDraft = (draftId) => {
        const target = drafts.find((d) => d.draftId === draftId);
        if (target) revokeNoleggioDraftPreviews([target]);
        onDraftsChange(drafts.filter((d) => d.draftId !== draftId));
    };

    return (
        <div
            className="rounded-2xl border border-brand/25 bg-navy/50 p-4 space-y-3"
            data-testid="admin-azienda-noleggio-section"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => onToggleExpanded(!expanded)}
                    data-testid="admin-azienda-noleggio-toggle"
                    className="flex items-center gap-2 text-left group"
                >
                    <Truck className="h-4 w-4 text-brand shrink-0" />
                    <div>
                        <h3 className="font-display font-bold text-sm text-white group-hover:text-brand transition-colors inline-flex items-center gap-2">
                            Noleggio mezzi (opzionale)
                            {drafts.length > 0 && (
                                <span className="rounded-full bg-brand/20 border border-brand/40 px-2 py-0.5 text-[11px] font-semibold text-brand">
                                    {drafts.length} {drafts.length === 1 ? "nuovo da salvare" : "nuovi da salvare"}
                                </span>
                            )}
                            {mode === "edit" && existingItems.length > 0 && (
                                <span className="rounded-full bg-white/10 border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                                    {existingItems.length} pubblicati
                                </span>
                            )}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                            Pubblica mezzi o attrezzature a noleggio collegati a questa azienda su mercatino e visibili in Homepage.
                        </p>
                    </div>
                    {expanded ? (
                        <ChevronUp className="h-4 w-4 text-slate-400 ml-1" />
                    ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400 ml-1" />
                    )}
                </button>

                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAddDraft}
                    data-testid="admin-azienda-noleggio-add-button"
                    className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 h-8 text-xs font-semibold gap-1.5"
                >
                    <Plus className="h-3.5 w-3.5" /> Aggiungi mezzo
                </Button>
            </div>

            {expanded && (
                <div className="pt-2 border-t border-white/10 space-y-3">
                    {mode === "edit" && (
                        <div className="space-y-2">
                            <p className="text-xs font-semibold text-slate-300">
                                Mezzi a noleggio già pubblicati ({existingItems.length})
                            </p>
                            {existingLoading ? (
                                <p className="text-xs text-slate-400">Caricamento mezzi collegati…</p>
                            ) : existingItems.length === 0 ? (
                                <p className="text-xs text-slate-500">
                                    Nessun mezzo a noleggio ancora associato a questa azienda.
                                </p>
                            ) : (
                                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {existingItems.map((item) => {
                                        const busy = existingBusyId === item.id;
                                        const isActive = item.attivo !== false && item.disponibile !== false;
                                        return (
                                            <div
                                                key={item.id}
                                                className="rounded-xl border border-white/10 bg-navy-800/70 p-2.5 flex flex-wrap items-center justify-between gap-2.5"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <img
                                                        src={annuncioImg(item)}
                                                        alt={item.titolo}
                                                        className="h-12 w-16 rounded-lg object-contain border border-white/10 shrink-0 bg-navy-900 p-0.5"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="text-xs font-bold text-white truncate max-w-[220px]">
                                                                {item.titolo}
                                                            </span>
                                                            <span
                                                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                                    isActive
                                                                        ? "bg-brand/15 text-brand"
                                                                        : "bg-white/10 text-slate-300"
                                                                }`}
                                                            >
                                                                {isActive ? "Attivo" : "Sospeso"}
                                                            </span>
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                                            <span className="font-semibold text-brand">
                                                                {prezzoLabel(item)}
                                                            </span>
                                                            <PrezzoIvaLine
                                                                prezzo={item.prezzo}
                                                                ivaInclusa={Boolean(item.iva_inclusa)}
                                                                chiediInfo={Boolean(item.chiedi_info) || item.modalita_prezzo === "chiedi_info"}
                                                                unitLabel={item.modalita_prezzo === "ora" ? "ora" : "giorno"}
                                                                className="inline"
                                                            />
                                                            {(item.comune || item.zona) && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <MapPin className="h-3 w-3 text-brand" />
                                                                    {item.comune || item.zona}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1">
                                                    <a
                                                        href={`/annunci/${item.id}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        title="Apri scheda mezzo"
                                                        className="inline-flex items-center justify-center h-7 px-2 rounded-lg text-[11px] text-slate-300 hover:text-white hover:bg-white/10"
                                                    >
                                                        <ExternalLink className="h-3.5 w-3.5" />
                                                    </a>
                                                    {onToggleExistingItem && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            disabled={busy}
                                                            onClick={() => onToggleExistingItem(item)}
                                                            className="h-7 px-2 rounded-lg text-[11px] text-slate-300 hover:text-white hover:bg-white/10 gap-1"
                                                        >
                                                            {isActive ? (
                                                                <>
                                                                    <PauseCircle className="h-3 w-3 text-slate-300" /> Sospendi
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <PlayCircle className="h-3 w-3 text-brand" /> Attiva
                                                                </>
                                                            )}
                                                        </Button>
                                                    )}
                                                    {onDeleteExistingItem && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            disabled={busy}
                                                            onClick={() => onDeleteExistingItem(item)}
                                                            className="h-7 px-2 rounded-lg text-[11px] text-slate-300 hover:text-white hover:bg-white/10"
                                                            aria-label="Elimina mezzo a noleggio"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {drafts.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/15 bg-navy/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <p className="text-xs text-slate-400">
                                Nessun nuovo mezzo aggiunto. Clicca &ldquo;Aggiungi mezzo&rdquo; per inserire macchinari o attrezzature a noleggio insieme all&apos;azienda.
                            </p>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={handleAddDraft}
                                className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 h-8 text-xs font-semibold gap-1.5 shrink-0"
                            >
                                <Plus className="h-3.5 w-3.5" /> Aggiungi il primo mezzo
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {(() => {
                                const existingKeys = new Set(
                                    (existingItems || []).map((it) => normalizeCatalogDuplicateKey(it?.titolo)).filter(Boolean)
                                );
                                const seenDraftKeys = new Set();
                                return drafts.map((draft, idx) => {
                                    const dk = normalizeCatalogDuplicateKey(draft.titolo);
                                    const isDup = Boolean(dk && (existingKeys.has(dk) || seenDraftKeys.has(dk)));
                                    if (dk) seenDraftKeys.add(dk);
                                    return (
                                        <NoleggioDraftCard
                                            key={draft.draftId}
                                            draft={draft}
                                            index={idx}
                                            meta={meta}
                                            defaultZone={firstZone}
                                            isDuplicateTitle={isDup}
                                            onChange={handleUpdateDraft}
                                            onRemove={handleRemoveDraft}
                                        />
                                    );
                                });
                            })()}
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={handleAddDraft}
                                data-testid="admin-azienda-noleggio-add-another"
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 h-8 text-xs font-semibold gap-1.5"
                            >
                                <Plus className="h-3.5 w-3.5 text-brand" /> Aggiungi altro mezzo a noleggio
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
