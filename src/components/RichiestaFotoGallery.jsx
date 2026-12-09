import { useRef, useState } from "react";
import { Camera, Eye, Image as ImageIcon, ImagePlus, Loader2, Trash2, AlertCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function getProtectedFileUrl(path) {
    if (!path || typeof path !== "string") return "";
    const trimmed = path.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("http") || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return trimmed;
    const token = localStorage.getItem("clpro_access_token");
    let url;
    if (trimmed.startsWith("/api/files/")) {
        url = trimmed;
    } else if (trimmed.startsWith("api/files/")) {
        url = `/${trimmed}`;
    } else {
        const cleanPath = trimmed.replace(/^\/+/, "");
        url = `/api/files/${cleanPath}`;
    }
    if (!token || url.includes("token=")) return url;
    return `${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`;
}

export default function RichiestaFotoGallery({
    foto = [],
    titolo = "Foto allegate",
    editable = false,
    busy = false,
    error = "",
    maxPhotos = 6,
    onUploadFiles,
    onDeletePhoto,
}) {
    const [selectedPhoto, setSelectedPhoto] = useState(null);
    const inputRef = useRef(null);
    const safeFoto = Array.isArray(foto) ? foto : [];

    if (!editable && safeFoto.length === 0) return null;

    const handleFilesChange = (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (files.length > 0 && onUploadFiles) {
            onUploadFiles(files);
        }
    };

    return (
        <div className="mt-4 pt-3 border-t border-white/5" data-testid="richiesta-foto-gallery">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Camera className="h-3.5 w-3.5 text-brand" />
                    Foto del lavoro {editable ? `(${safeFoto.length}/${maxPhotos})` : `allegate (${safeFoto.length})`}
                </p>

                {editable && safeFoto.length < maxPhotos && (
                    <>
                        <input
                            ref={inputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                            multiple
                            className="hidden"
                            onChange={handleFilesChange}
                            data-testid="richiesta-gallery-upload-input"
                        />
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => inputRef.current?.click()}
                            data-testid="richiesta-gallery-upload-button"
                            className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand/10 hover:bg-brand/20 px-3 py-1 text-xs font-semibold text-brand transition-colors disabled:opacity-60"
                        >
                            {busy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <ImagePlus className="h-3.5 w-3.5" />
                            )}
                            {busy
                                ? "Caricamento..."
                                : safeFoto.length === 0
                                  ? "Carica foto del lavoro"
                                  : "Aggiungi foto"}
                        </button>
                    </>
                )}
            </div>

            {error && (
                <div
                    data-testid="richiesta-gallery-error"
                    className="mb-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-2"
                >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                    <span>{error}</span>
                </div>
            )}

            {safeFoto.length === 0 && editable ? (
                <button
                    type="button"
                    disabled={busy}
                    onClick={() => inputRef.current?.click()}
                    className="w-full rounded-xl border border-dashed border-white/15 bg-navy/40 hover:border-brand/50 hover:bg-navy/70 px-4 py-3 text-xs text-slate-400 hover:text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                    <ImagePlus className="h-4 w-4 text-brand" />
                    <span>Nessuna foto allegata: carica fino a {maxPhotos} foto (JPG, PNG o WEBP, max 5 MB ciascuna)</span>
                </button>
            ) : (
                <div className="flex flex-wrap gap-2.5">
                    {safeFoto.map((f, i) => {
                        const src = getProtectedFileUrl(f.path);
                        return (
                            <div
                                key={f.id || i}
                                className="group relative h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden border border-white/10 hover:border-brand/60 bg-navy transition-all shrink-0"
                            >
                                <button
                                    type="button"
                                    onClick={() => setSelectedPhoto(f)}
                                    data-testid={`richiesta-foto-thumb-${f.id || i}`}
                                    className="h-full w-full block focus:outline-none focus:ring-2 focus:ring-brand"
                                >
                                    <img
                                        src={src}
                                        alt={f.filename || `Foto ${i + 1}`}
                                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                                        loading="lazy"
                                    />
                                    <div className="absolute inset-0 bg-navy/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                        <Eye className="h-4 w-4 text-white drop-shadow" />
                                    </div>
                                </button>
                                {editable && onDeletePhoto && (
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => onDeletePhoto(f.id)}
                                        title="Rimuovi foto"
                                        data-testid={`richiesta-foto-delete-${f.id || i}`}
                                        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-navy/85 text-red-400 hover:text-red-300 hover:bg-red-500/20 flex items-center justify-center transition-colors disabled:opacity-50"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Modal per visualizzare la foto a dimensione intera */}
            <Dialog open={!!selectedPhoto} onOpenChange={(open) => !open && setSelectedPhoto(null)}>
                <DialogContent className="bg-navy-750 border-white/15 text-white max-w-2xl max-h-[90vh] p-4 sm:p-6 overflow-hidden flex flex-col">
                    <DialogHeader className="mb-2">
                        <DialogTitle className="text-sm sm:text-base font-display font-bold text-white flex items-center gap-2">
                            <ImageIcon className="h-4 w-4 text-brand" />
                            {selectedPhoto?.filename || titolo}
                        </DialogTitle>
                    </DialogHeader>

                    {selectedPhoto && (
                        <div className="relative flex-1 min-h-0 flex items-center justify-center rounded-xl bg-navy/80 overflow-hidden border border-white/10 p-2">
                            <img
                                src={getProtectedFileUrl(selectedPhoto.path)}
                                alt={selectedPhoto.filename || "Foto del lavoro"}
                                className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg"
                            />
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
