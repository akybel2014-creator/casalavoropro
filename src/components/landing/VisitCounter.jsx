import { useEffect, useRef, useState } from "react";
import { Eye } from "lucide-react";
import { api } from "@/lib/api";

const SESSION_KEY = "clpro_homepage_visit_tracked";

export default function VisitCounter() {
    const [visits, setVisits] = useState(null);
    const hasTrackedRef = useRef(false);

    useEffect(() => {
        let isActive = true;

        async function trackAndLoadVisits() {
            try {
                let alreadyTracked = false;
                try {
                    alreadyTracked = Boolean(sessionStorage.getItem(SESSION_KEY));
                } catch {
                    alreadyTracked = false;
                }

                if (alreadyTracked || hasTrackedRef.current) {
                    const { data } = await api.get("/stats/visits");
                    if (isActive && data && data.count !== undefined) {
                        setVisits(Number(data.count));
                    }
                    return;
                }

                hasTrackedRef.current = true;
                const { data } = await api.post("/stats/visits");
                try {
                    sessionStorage.setItem(SESSION_KEY, "1");
                } catch {
                    /* ignora */
                }
                if (isActive && data && data.count !== undefined) {
                    setVisits(Number(data.count));
                }
            } catch {
                /* silenzioso */
            }
        }

        trackAndLoadVisits();

        return () => {
            isActive = false;
        };
    }, []);

    return (
        <div
            data-testid="homepage-visit-counter"
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-navy-700/60 px-3.5 py-2 text-xs text-slate-300 backdrop-blur-md"
        >
            <Eye className="h-3.5 w-3.5 text-brand shrink-0" />
            <span>
                <strong className="font-semibold text-white tabular-nums" data-testid="homepage-visit-count">
                    {visits === null ? "—" : visits.toLocaleString("it-IT")}
                </strong>{" "}
                visite totali alla homepage
            </span>
        </div>
    );
}
