import { Link } from "react-router-dom";
import { Truck, Recycle, Package, MapPin, Phone, ArrowRight, Star, MessageCircle, Heart, ShieldAlert, Building2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerifiedBadge } from "@/components/AziendaUi";
import { BlurImage } from "@/components/BlurImage";
import { optimizeRemoteImg } from "@/lib/img";

import { formatAnnuncioPrice, buildQuickWhatsAppUrl, buildQuickMailtoUrl, normalizeItalianPhoneForWhatsApp } from "@/lib/serviceCategories";
import { PrezzoIvaLine } from "@/components/PrezzoIva";

export const FILES_BASE = "/api/files/";
const PLACEHOLDER = "https://images.unsplash.com/photo-1581092160607-ee22621dd758?crop=entropy&cs=srgb&auto=format&q=70&w=700";

export function resolveFotoPath(path) {
    if (!path || typeof path !== "string") return null;
    const trimmed = path.trim();
    if (!trimmed) return null;
    if (
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://") ||
        trimmed.startsWith("data:") ||
        trimmed.startsWith("blob:")
    ) {
        return optimizeRemoteImg(trimmed, 700);
    }
    if (trimmed.startsWith("/api/files/")) return trimmed;
    if (trimmed.startsWith("api/files/")) return `/${trimmed}`;
    if (trimmed.startsWith("/casalavoripro/")) return `${FILES_BASE}${trimmed.slice(1)}`;
    if (trimmed.startsWith("/")) return trimmed;
    return `${FILES_BASE}${trimmed}`;
}

export function annuncioImg(a) {
    if (!a) return PLACEHOLDER;
    if (a.immagine_url) {
        return resolveFotoPath(a.immagine_url) || PLACEHOLDER;
    }
    const fotoLista = Array.isArray(a.foto) ? a.foto : [];
    if (fotoLista.length && fotoLista[0]?.path) {
        return resolveFotoPath(fotoLista[0].path) || PLACEHOLDER;
    }
    return PLACEHOLDER;
}

export function prezzoLabel(a) {
    return formatAnnuncioPrice(a).text;
}

// Costruisce un link WhatsApp wa.me dal numero (assume Italia se manca il prefisso internazionale).
export function waLink(phone, text) {
    const d = normalizeItalianPhoneForWhatsApp(phone);
    if (!d) return null;
    const q = text ? `?text=${encodeURIComponent(text)}` : "";
    return `https://wa.me/${d}${q}`;
}

export function AnnuncioCard({ a, index = 0, fav = null }) {
    if (!a) return null;
    const isNoleggio = !["vendita", "usato", "marketplace", "nuovo"].includes(String(a.tipo || "").toLowerCase());
    const isNuovo = !isNoleggio && (a.condizione === "nuovo" || a.tipo === "nuovo" || a.stato === "Nuovo");
    const telefono = a.telefono_whatsapp || a.contatto_telefono || a.azienda_whatsapp || a.azienda_telefono || a.telefono || "";
    const emailVenditore = a.email_contatto || a.azienda_email || a.email || "";
    const waHref = buildQuickWhatsAppUrl(telefono, a.titolo, a.azienda_nome);
    const mailHref = buildQuickMailtoUrl(emailVenditore, a.titolo, a.tipo);
    const priceInfo = formatAnnuncioPrice(a);
    const comuneRitiro = a.comune || a.zona;
    const haCauzione = a.cauzione !== undefined && a.cauzione !== null && Number(a.cauzione) > 0;
    const itemId = a.id || `item-${index}`;

    return (
        <article
            data-testid={`annuncio-card-${itemId}`}
            style={{ animationDelay: `${(index % 4) * 70}ms` }}
            className="group flex flex-col h-full overflow-hidden rounded-2xl border border-white/10 bg-navy-700/60 hover:-translate-y-1.5 hover:border-brand/50 hover:shadow-xl hover:shadow-brand/10 transition-[transform,border-color,box-shadow] duration-300 animate-in fade-in slide-in-from-bottom-4"
        >
            <Link
                to={`/annunci/${itemId}`}
                className="relative flex items-center justify-center h-48 sm:h-52 overflow-hidden bg-navy-900/95 p-2.5 sm:p-3"
                data-testid={`annuncio-img-link-${itemId}`}
            >
                <BlurImage
                    src={annuncioImg(a)}
                    alt={a.titolo}
                    loading="lazy"
                    className="h-full w-full flex items-center justify-center"
                    imgClassName="max-h-full max-w-full w-auto h-auto object-contain object-center group-hover:scale-[1.03] transition-transform duration-500"
                />
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-navy-900/85 to-transparent pointer-events-none" aria-hidden="true" />
                
                {/* Badge tipologia / condizione */}
                <span
                    className={`absolute top-3 left-3 max-w-[calc(100%-3.75rem)] truncate inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide shadow-md ${
                        isNoleggio
                            ? "bg-brand text-white"
                            : isNuovo
                              ? "bg-white text-navy"
                              : "bg-navy/90 text-slate-100 border border-white/25"
                    }`}
                >
                    {isNoleggio ? <Truck className="h-3 w-3 shrink-0" /> : isNuovo ? <Package className="h-3 w-3 shrink-0" /> : <Recycle className="h-3 w-3 shrink-0" />}
                    {isNoleggio
                        ? a.categoria || "Noleggio"
                        : isNuovo
                          ? `Nuovo${a.categoria ? ` · ${a.categoria}` : ""}`
                          : `Usato${a.categoria ? ` · ${a.categoria}` : ""}`}
                </span>

                {fav?.active && (
                    <button
                        type="button"
                        data-testid={`annuncio-fav-${a.id}`}
                        aria-pressed={fav.saved}
                        aria-label={fav.saved ? "Rimuovi dai preferiti" : "Salva nei preferiti"}
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            fav.onToggle(a);
                        }}
                        className={`absolute top-3 right-3 inline-flex items-center justify-center h-9 w-9 rounded-full border transition-colors active:scale-90 ${
                            fav.saved
                                ? "bg-brand/90 border-brand text-white"
                                : "bg-navy/70 border-white/15 text-slate-200 hover:text-brand hover:border-brand/50"
                        }`}
                    >
                        <Heart className={`h-4 w-4 ${fav.saved ? "fill-current" : ""}`} />
                    </button>
                )}

                {a.disponibile === false && (
                    <span
                        data-testid={`annuncio-non-disponibile-${a.id}`}
                        className="absolute bottom-3 left-3 inline-flex items-center rounded-full bg-navy/95 border border-brand/50 text-brand px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide shadow-lg"
                    >
                        Non disponibile
                    </span>
                )}
                {a.venduto && (
                    <span
                        data-testid={`annuncio-venduto-${a.id}`}
                        className="absolute bottom-3 left-3 inline-flex items-center rounded-full bg-navy/95 border border-brand text-brand px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide shadow-lg"
                    >
                        Venduto
                    </span>
                )}
            </Link>

            <div className="flex flex-col flex-1 p-5">
                <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold text-white leading-snug line-clamp-2 text-base">
                        {a.titolo}
                    </h3>
                </div>

                {a.recensioni > 0 && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-brand-amber" data-testid={`annuncio-rating-${a.id}`}>
                        <Star className="h-3.5 w-3.5 fill-current" />
                        <span className="font-semibold text-white">{Number(a.rating).toFixed(1)}</span>
                        <span className="text-slate-500">({a.recensioni} {a.recensioni === 1 ? "recensione" : "recensioni"})</span>
                    </p>
                )}

                {a.descrizione && (
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-400 line-clamp-2">
                        {a.descrizione}
                    </p>
                )}

                {/* Dettagli: Comune di ritiro, Categoria / Sottocategoria, Cauzione */}
                <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-400">
                    {comuneRitiro && (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-300">
                            <MapPin className="h-3.5 w-3.5 text-brand shrink-0" />
                            {comuneRitiro}
                        </span>
                    )}

                    {a.categoria && (
                        <span className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-slate-300 text-[11px]">
                            {a.categoria}
                        </span>
                    )}

                    {a.sottocategoria && (
                        <span
                            className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-slate-400 text-[11px]"
                            data-testid={`annuncio-sottocategoria-${a.id}`}
                        >
                            {a.sottocategoria}
                        </span>
                    )}

                    {haCauzione && (
                        <span
                            className="inline-flex items-center gap-1 rounded-full bg-brand/10 border border-brand/30 px-2 py-0.5 text-[11px] font-semibold text-slate-200"
                            title="Cauzione richiesta al ritiro"
                        >
                            <ShieldAlert className="h-3 w-3 text-brand" />
                            Cauzione: {Number(a.cauzione).toLocaleString("it-IT")} €
                        </span>
                    )}
                </div>

                {!a.venditore_privato && a.azienda_nome && (
                    <div className="mt-2.5 flex items-center gap-1.5 text-xs">
                        <Building2 className="h-3.5 w-3.5 text-brand shrink-0" />
                        {a.azienda_id ? (
                            <Link
                                to={`/aziende/${a.azienda_id}`}
                                onClick={(e) => e.stopPropagation()}
                                data-testid={`annuncio-seller-link-${itemId}`}
                                className="font-medium text-slate-200 hover:text-brand transition-colors truncate"
                            >
                                {a.azienda_nome}
                            </Link>
                        ) : (
                            <span className="font-medium text-slate-300 truncate">{a.azienda_nome}</span>
                        )}
                    </div>
                )}

                {/* Prezzo e Pulsanti Rapidi di Contatto */}
                <div className="mt-auto pt-4 flex flex-col gap-3 border-t border-white/5 min-w-0">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                            <span className="text-[10px] uppercase font-bold text-slate-500 block">
                                {isNoleggio ? "Tariffa" : "Prezzo"}
                            </span>
                            {priceInfo.isChiediInfo ? (
                                <span
                                    className="inline-flex items-center rounded-lg border border-brand/40 bg-brand/15 px-2.5 py-0.5 font-display font-bold text-brand text-sm whitespace-nowrap mt-0.5"
                                    data-testid={`annuncio-price-${a.id}`}
                                >
                                    {priceInfo.text}
                                </span>
                            ) : (
                                <>
                                    <span
                                        className="font-display font-black text-brand text-lg whitespace-nowrap"
                                        data-testid={`annuncio-price-${a.id}`}
                                    >
                                        {priceInfo.text}
                                    </span>
                                    <PrezzoIvaLine
                                        prezzo={a.prezzo}
                                        ivaInclusa={Boolean(a.iva_inclusa)}
                                        chiediInfo={priceInfo.isChiediInfo}
                                        unitLabel={isNoleggio ? (priceInfo.unitLabel?.replace(/^\/\s*/, "") || "giorno") : ""}
                                    />
                                </>
                            )}
                        </div>
                        <Button
                            asChild
                            size="sm"
                            className="rounded-full bg-white/5 border border-white/10 text-white hover:bg-brand hover:border-brand font-semibold text-xs px-3.5"
                        >
                            <Link to={`/annunci/${a.id}`} data-testid={`annuncio-cta-${a.id}`}>
                                {isNoleggio ? "Scheda" : "Dettagli"} <ArrowRight className="h-3.5 w-3.5 ml-1" />
                            </Link>
                        </Button>
                    </div>

                    {(waHref || mailHref || telefono || a.azienda_id) && (
                        <div className="flex flex-wrap items-center gap-2">
                            {waHref && (
                                <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-testid={`annuncio-whatsapp-${a.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label="Contatta su WhatsApp"
                                    title="Scrivi su WhatsApp"
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-brand/40 bg-brand/15 px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition-colors whitespace-nowrap"
                                >
                                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                                </a>
                            )}

                            {mailHref && (
                                <a
                                    href={mailHref}
                                    data-testid={`annuncio-email-${a.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    title={`Scrivi a ${emailVenditore}`}
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-brand/50 hover:text-brand transition-colors whitespace-nowrap"
                                >
                                    <Mail className="h-3.5 w-3.5" /> Email
                                </a>
                            )}

                            {!waHref && telefono && (
                                <a
                                    href={`tel:${telefono.replace(/\s/g, "")}`}
                                    data-testid={`annuncio-call-${a.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    title={`Chiama subito: ${telefono}`}
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-brand/40 bg-brand/15 px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition-colors whitespace-nowrap"
                                >
                                    <Phone className="h-3.5 w-3.5" /> Chiama
                                </a>
                            )}

                            {!waHref && !mailHref && !telefono && a.azienda_id && (
                                <Link
                                    to={`/aziende/${a.azienda_id}`}
                                    data-testid={`annuncio-profile-cta-${a.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-brand/40 hover:text-brand transition-colors whitespace-nowrap"
                                >
                                    <Building2 className="h-3.5 w-3.5" /> Profilo azienda
                                </Link>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </article>
    );
}

export function ContattoAzienda({ a }) {
    const telefono = a.telefono_whatsapp || a.contatto_telefono || a.azienda_whatsapp || a.azienda_telefono || a.telefono || "";
    const emailVenditore = a.email_contatto || a.azienda_email || a.email || "";
    const comuneRitiro = a.comune || a.zona;
    const privato = a.venditore_privato || (!a.azienda_id && !a.azienda_nome);

    return (
        <div className="flex flex-col gap-2 text-sm">
            {privato ? (
                <span data-testid="annuncio-venditore-nome" className="flex items-center gap-2 text-white font-semibold">
                    {a.azienda_nome || "Referente CasaLavoroPRO"}
                    <span className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                        {a.tipo === "noleggio" ? "Noleggiatore" : "Venditore"}
                    </span>
                </span>
            ) : a.azienda_id ? (
                <Link
                    to={`/aziende/${a.azienda_id}`}
                    data-testid="annuncio-azienda-link"
                    className="inline-flex items-center gap-2 text-white hover:text-brand font-semibold transition-colors"
                >
                    <Building2 className="h-4 w-4 text-brand shrink-0" />
                    <span>{a.azienda_nome}</span>
                    {a.azienda_verified && <VerifiedBadge verified={a.azienda_verified} />}
                </Link>
            ) : (
                <span
                    data-testid="annuncio-azienda-link"
                    className="flex items-center gap-2 text-white font-semibold"
                >
                    {a.azienda_nome} {a.azienda_verified && <VerifiedBadge verified={a.azienda_verified} />}
                </span>
            )}

            {comuneRitiro && (
                <span className="flex items-center gap-2 text-slate-300 text-xs">
                    <MapPin className="h-3.5 w-3.5 text-brand" /> Comune / Zona: {comuneRitiro}
                </span>
            )}

            {telefono && (
                <a
                    href={`tel:${telefono.replace(/\s/g, "")}`}
                    data-testid="annuncio-phone-link"
                    className="flex items-center gap-2 text-slate-300 hover:text-brand transition-colors text-xs font-semibold"
                >
                    <Phone className="h-3.5 w-3.5 text-brand" /> {telefono}
                </a>
            )}

            {emailVenditore && (
                <a
                    href={`mailto:${emailVenditore}`}
                    data-testid="annuncio-email-link"
                    className="flex items-center gap-2 text-slate-300 hover:text-brand transition-colors text-xs font-semibold break-all"
                >
                    <Mail className="h-3.5 w-3.5 text-brand shrink-0" /> {emailVenditore}
                </a>
            )}

            {!privato && a.azienda_id && (
                <Link
                    to={`/aziende/${a.azienda_id}`}
                    data-testid="annuncio-azienda-profile-link"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline mt-0.5"
                >
                    Vedi scheda azienda e recensioni <ArrowRight className="h-3 w-3" />
                </Link>
            )}
        </div>
    );
}
