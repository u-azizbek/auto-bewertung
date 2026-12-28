import { BackToTop } from "@/components/home/back-to-top";
import { Backdrop } from "@/components/home/backdrop";
import { CallToAction } from "@/components/home/call-to-action";
import { Faq } from "@/components/home/faq";
import { Features } from "@/components/home/features";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { Safety } from "@/components/home/safety";
import { SiteFooter } from "@/components/home/site-footer";
import { ReadingProgress } from "@/components/home/reading-progress";
import { SiteHeader } from "@/components/home/site-header";

export default function HomePage() {
  return (
    <div data-page="home" className="relative flex-1 overflow-x-clip bg-ground font-display text-ink">
      <Backdrop />
      <ReadingProgress />
      <SiteHeader />
      <main className="relative">
        <Hero />
        <HowItWorks />
        <Features />
        <Safety />
        <Faq />
        <CallToAction />
      </main>
      <SiteFooter />
      <BackToTop />
    </div>
  );
}
