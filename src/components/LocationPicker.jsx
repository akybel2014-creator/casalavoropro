import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MapPin, Navigation, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/context/LanguageContext";
import { getLocationSearchConfig } from "@/lib/i18n";

export default function LocationPicker({
    value,
    onChange,
    placeholder,
    testPrefix = "location",
    countrycodes,
}) {
    const { lang, t } = useLanguage();
    const [text, setText] = useState("");
    const [suggestions, setSuggestions] = useState([]);
    const [busy, setBusy] = useState(false);
    const reqId = useRef(0);

    const searchCfg = getLocationSearchConfig(lang, countrycodes);

    useEffect(() => {
        const queryText = text.trim();
        if (queryText.length < 3) {
            setSuggestions([]);
            return undefined;
        }
        const id = ++reqId.current;
        const timer = setTimeout(async () => {
            try {
                const backendParams = new URLSearchParams({
                    q: queryText,
                    limit: "5",
                    lang,
                    countrycodes: searchCfg.countrycodes || "all",
                });
                let data = null;
                try {
                    const backendRes = await fetch(`/api/locations/search?${backendParams.toString()}`);
                    if (backendRes.ok) {
                        const parsed = await backendRes.json();
                        if (Array.isArray(parsed)) {
                            data = parsed;
                        } else if (Array.isArray(parsed?.items)) {
                            data = parsed.items;
                        }
                    }
                } catch {
                    /* fallback diretto a Nominatim sotto */
                }

                if (!Array.isArray(data)) {
                    const nomParams = new URLSearchParams({
                        format: "jsonv2",
                        q: queryText,
                        limit: "5",
                        "accept-language": searchCfg.acceptLanguage,
                    });
                    if (searchCfg.countrycodes) {
                        nomParams.set("countrycodes", searchCfg.countrycodes);
                    }
                    const res = await fetch(`https://nominatim.openstreetmap.org/search?${nomParams.toString()}`);
                    if (!res.ok) return;
                    data = await res.json();
                }

                if (id === reqId.current) {
                    setSuggestions(Array.isArray(data) ? data : []);
                }
            } catch {
                /* suggerimenti opzionali: ignora errori di rete */
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [text, lang, searchCfg.countrycodes, searchCfg.acceptLanguage]);

    const locate = () => {
        if (!navigator.geolocation) {
            toast.error(t.locationPicker.geoUnsupportedError);
            return;
        }
        setBusy(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setBusy(false);
                onChange({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    label: t.locationPicker.myLocationLabel,
                });
            },
            () => {
                setBusy(false);
                toast.error(t.locationPicker.geoDeniedError);
            },
            { timeout: 8000 },
        );
    };

    return (
        <div className="relative w-full" data-testid={`${testPrefix}-picker`}>
            {value ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand/10 px-4 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-medium text-brand truncate" data-testid={`${testPrefix}-active-label`}>
                        <MapPin className="h-4 w-4 shrink-0" /> {value.label}
                    </span>
                    <button
                        type="button"
                        data-testid={`${testPrefix}-reset-button`}
                        onClick={() => { onChange(null); setText(""); }}
                        aria-label={t.locationPicker.removeLocationAria}
                        className="text-slate-400 hover:text-white transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                        <Input
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder={placeholder || t.locationPicker.searchPlaceholder}
                            data-testid={`${testPrefix}-search-input`}
                            className="bg-navy/80 border-white/10 text-white placeholder:text-slate-500"
                        />
                        {suggestions.length > 0 && (
                            <ul className="absolute z-20 mt-1 w-full rounded-xl border border-white/10 bg-navy-700 shadow-2xl overflow-hidden" data-testid={`${testPrefix}-suggestions`}>
                                {suggestions.map((s, i) => {
                                    const label = s.display_name || s.label || text;
                                    return (
                                        <li key={s.place_id || `${label}-${i}`}>
                                            <button
                                                type="button"
                                                className="w-full px-4 py-2.5 text-left text-sm text-slate-200 hover:bg-white/5 hover:text-white"
                                                onClick={() => {
                                                    const lat = parseFloat(s.lat);
                                                    const lng = parseFloat(s.lng ?? s.lon);
                                                    if (Number.isFinite(lat) && Number.isFinite(lng)) {
                                                        onChange({ lat, lng, label });
                                                        setText(label);
                                                    }
                                                    setSuggestions([]);
                                                }}
                                            >
                                                {label}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        data-testid={`${testPrefix}-geolocate-button`}
                        onClick={locate}
                        disabled={busy}
                        className="rounded-xl border-brand/50 text-brand hover:bg-brand hover:text-white hover:border-brand shrink-0"
                    >
                        {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Navigation className="h-4 w-4 mr-2" />}
                        {t.locationPicker.useMyLocation}
                    </Button>
                </div>
            )}
        </div>
    );
}
