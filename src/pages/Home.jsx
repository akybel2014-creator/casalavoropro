import { useEffect, lazy, Suspense } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Hero from "@/components/landing/Hero";
import LazySection from "@/components/LazySection";
import { scrollToSection } from "@/components/site/Header";

// Sezioni sotto la piega: caricate in chunk separati e montate solo quando servono (mobile-friendly).
const ValueBadges = lazy(() => import("@/components/landing/ValueBadges"));
const CategoryGrid = lazy(() => import("@/components/landing/CategoryGrid"));
const FeaturedAziende = lazy(() => import("@/components/landing/FeaturedAziende"));
const NoleggioUsato = lazy(() => import("@/components/landing/NoleggioUsato"));
const HowItWorks = lazy(() => import("@/components/landing/HowItWorks"));
const Emergenze = lazy(() => import("@/components/landing/Emergenze"));
const CompanyReviewsSection = lazy(() => import("@/components/CompanyReviewsSection"));
const CtaBoxes = lazy(() => import("@/components/landing/CtaBoxes"));
const FaqSection = lazy(() => import("@/components/landing/FaqSection"));

export default function Home() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    useEffect(() => {
        if (searchParams.get("recensione") === "1") {
            const azId =
                searchParams.get("aziendaId") ||
                searchParams.get("azienda") ||
                searchParams.get("azienda_id") ||
                "";
            navigate(azId ? `/recensione?azienda=${encodeURIComponent(azId)}` : "/recensione", {
                replace: true,
            });
            return;
        }
        if (window.location.hash) {
            setTimeout(() => scrollToSection(window.location.hash), 400);
        }
    }, [searchParams, navigate]);

    return (
        <>
            <Hero />
            <LazySection minHeight={160}>
                <Suspense fallback={null}><ValueBadges /></Suspense>
            </LazySection>
            <LazySection minHeight={520} anchorId="categorie">
                <Suspense fallback={null}><CategoryGrid /></Suspense>
            </LazySection>
            <LazySection minHeight={420} anchorId="aziende-home">
                <Suspense fallback={null}><FeaturedAziende /></Suspense>
            </LazySection>
            <LazySection minHeight={600}>
                <Suspense fallback={null}><NoleggioUsato /></Suspense>
            </LazySection>
            <LazySection minHeight={500} anchorId="come-funziona">
                <Suspense fallback={null}><HowItWorks /></Suspense>
            </LazySection>
            <LazySection minHeight={400}>
                <Suspense fallback={null}><Emergenze /></Suspense>
            </LazySection>
            <LazySection minHeight={420}>
                <Suspense fallback={null}><CompanyReviewsSection maxItems={6} scrollableReviews /></Suspense>
            </LazySection>
            <LazySection minHeight={500} anchorId="per-le-aziende">
                <Suspense fallback={null}><CtaBoxes /></Suspense>
            </LazySection>
            <LazySection minHeight={500} anchorId="faq">
                <Suspense fallback={null}><FaqSection /></Suspense>
            </LazySection>
        </>
    );
}
