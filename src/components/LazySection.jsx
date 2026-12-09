import { useEffect, useRef, useState } from "react";

/**
 * Monta i figli solo quando la sezione sta per entrare nel viewport (IntersectionObserver).
 * Alleggerisce il primo caricamento (soprattutto mobile): animazioni, immagini e chiamate API
 * delle sezioni sotto la piega partono solo quando servono. Riserva lo spazio con minHeight
 * per evitare salti di layout e per non far scattare tutti gli osservatori insieme.
 */
export default function LazySection({ children, minHeight = 420, rootMargin = "500px", anchorId = "", eager = false }) {
    const ref = useRef(null);
    const [show, setShow] = useState(() => {
        if (eager) return true;
        if (anchorId && typeof window !== "undefined") {
            return window.location.hash === `#${anchorId}`;
        }
        return false;
    });

    useEffect(() => {
        if (show) return undefined;
        if (anchorId) {
            const onAnchorEvent = (ev) => {
                if (ev?.detail?.id === anchorId) setShow(true);
            };
            const onHashChange = () => {
                if (window.location.hash === `#${anchorId}`) setShow(true);
            };
            window.addEventListener("clpro:scroll-to-section", onAnchorEvent);
            window.addEventListener("hashchange", onHashChange);
            return () => {
                window.removeEventListener("clpro:scroll-to-section", onAnchorEvent);
                window.removeEventListener("hashchange", onHashChange);
            };
        }
        return undefined;
    }, [show, anchorId]);

    useEffect(() => {
        if (show) return undefined;
        const el = ref.current;
        if (!el) return;
        if (typeof IntersectionObserver === "undefined") {
            setShow(true);
            return;
        }
        const io = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    setShow(true);
                    io.disconnect();
                }
            },
            { rootMargin }
        );
        io.observe(el);
        return () => io.disconnect();
    }, [rootMargin, show]);

    return (
        <div ref={ref} style={show ? undefined : { minHeight }}>
            {show ? children : null}
        </div>
    );
}
