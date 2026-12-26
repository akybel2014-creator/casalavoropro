import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Store, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { getTranslation } from "@/lib/i18n";

const STORAGE_KEY = "clp_shop_popup_dismissed";
const OPEN_DELAY_MS = 2000;
const RETRY_WHILE_TYPING_MS = 1500;
const ALLOWED_PATHS = new Set(["/", "/marketplace"]);

export const isShopPopupEnabled =
    String(import.meta.env.VITE_ENABLE_SHOP_POPUP || "").trim().toLowerCase() === "true";

const FOCUSABLE_SELECTOR =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isPopupDismissed() {
    try {
        return window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
        return false;
    }
}

function markPopupDismissed() {
    try {
        window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
        // Ignora errori di accesso a localStorage (es. navigazione privata restrittiva)
    }
}

function isUserTypingInForm() {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return false;
    const tag = active.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    if (active.isContentEditable) return true;
    return false;
}

export default function FreeShopPopup() {
    const { user, loading } = useAuth();
    const { t, localizePath, strippedPath } = useLanguage();
    const [open, setOpen] = useState(false);

    const dialogRef = useRef(null);
    const previousFocusRef = useRef(null);

    const copy = t?.shopPopup ?? getTranslation("it").shopPopup;

    const dismiss = useCallback(() => {
        markPopupDismissed();
        setOpen(false);
    }, []);

    useEffect(() => {
        if (!isShopPopupEnabled) {
            setOpen(false);
            return;
        }
        if (loading) return;
        if (user?.role === "admin") return;

        if (!ALLOWED_PATHS.has(strippedPath)) {
            setOpen(false);
            return;
        }

        if (isPopupDismissed()) return;

        let cancelled = false;
        let timer = null;

        const scheduleAttempt = (delay) => {
            timer = window.setTimeout(() => {
                if (cancelled || isPopupDismissed()) return;
                if (isUserTypingInForm()) {
                    scheduleAttempt(RETRY_WHILE_TYPING_MS);
                    return;
                }
                previousFocusRef.current =
                    document.activeElement instanceof HTMLElement
                        ? document.activeElement
                        : null;
                setOpen(true);
            }, delay);
        };

        scheduleAttempt(OPEN_DELAY_MS);

        return () => {
            cancelled = true;
            if (timer !== null) window.clearTimeout(timer);
        };
    }, [loading, strippedPath, user?.role]);

    useEffect(() => {
        if (!open) {
            if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
                previousFocusRef.current.focus();
                previousFocusRef.current = null;
            }
            return;
        }

        dialogRef.current?.focus();

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                dismiss();
                return;
            }

            if (event.key !== "Tab" || !dialogRef.current) return;

            const focusables = Array.from(
                dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
            ).filter((el) => el instanceof HTMLElement && el.offsetParent !== null);

            if (focusables.length === 0) {
                event.preventDefault();
                dialogRef.current.focus();
                return;
            }

            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            const active = document.activeElement;

            if (event.shiftKey) {
                if (
                    active === first ||
                    active === dialogRef.current ||
                    !dialogRef.current.contains(active)
                ) {
                    event.preventDefault();
                    last.focus();
                }
            } else if (active === last || !dialogRef.current.contains(active)) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [dismiss, open]);

    if (!isShopPopupEnabled || !open) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={(event) => {
                if (event.target === event.currentTarget) dismiss();
            }}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="clp-shop-popup-title"
                aria-describedby="clp-shop-popup-desc"
                tabIndex={-1}
                className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#101726] p-6 text-[#F8FAFC] shadow-2xl outline-none sm:p-7"
            >
                <button
                    type="button"
                    onClick={dismiss}
                    aria-label={copy.closeAria}
                    className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726]"
                >
                    <X className="h-5 w-5" aria-hidden="true" />
                </button>

                <div className="mb-4 flex items-center gap-3 pr-10">
                    <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF6A00]/15 text-[#FF6A00]">
                        <Store className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="inline-flex items-center rounded-md border border-[#10B981]/30 bg-[#10B981]/15 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-[#10B981]">
                        {copy.badge}
                    </span>
                </div>

                <h2
                    id="clp-shop-popup-title"
                    className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC]"
                >
                    {copy.title}
                </h2>

                <p
                    id="clp-shop-popup-desc"
                    className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base"
                >
                    {copy.body}
                </p>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Link
                        to={localizePath("/registrati?ruolo=azienda")}
                        onClick={dismiss}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6A00] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#e55f00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726] sm:flex-1"
                    >
                        {copy.cta}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>

                    <button
                        type="button"
                        onClick={dismiss}
                        className="inline-flex items-center justify-center rounded-xl border border-white/15 px-5 py-3 text-sm font-medium text-[#F8FAFC] transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726]"
                    >
                        {copy.dismiss}
                    </button>
                </div>
            </div>
        </div>
    );
}
