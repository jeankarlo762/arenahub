import { useEffect } from 'react';
import Navbar from './components/sections/Navbar';
import Hero from './components/sections/Hero';
import Problem from './components/sections/Problem';
import SocialProof from './components/sections/SocialProof';
import HowItWorks from './components/sections/HowItWorks';
import Features from './components/sections/Features';
import PublicLink from './components/sections/PublicLink';
import Benefits from './components/sections/Benefits';
import Testimonials from './components/sections/Testimonials';
import About from './components/sections/About';
import FAQ from './components/sections/FAQ';
import FinalCTA from './components/sections/FinalCTA';
import Footer from './components/sections/Footer';
import FloatingWhatsApp from './components/FloatingWhatsApp';

declare global {
  interface Window { fbq?: (...args: unknown[]) => void }
}

function App() {
  // Meta Pixel — dispara o evento "Lead" quando o visitante clica em qualquer
  // link de WhatsApp (todos os CTAs). Delegação de clique: cobre todos os botões
  // de uma vez, presentes e futuros, sem precisar tocar em cada componente.
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const link = target?.closest?.('a[href*="wa.me"], a[href*="api.whatsapp"], a[href*="whatsapp.com"]');
      if (link && typeof window.fbq === 'function') {
        window.fbq('track', 'Lead');
      }
    };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <Problem />
        <SocialProof />
        <HowItWorks />
        <Features />
        <PublicLink />
        <Benefits />
        <Testimonials />
        <About />
        <FAQ />
        <FinalCTA />
      </main>
      <Footer />
      <FloatingWhatsApp />
    </>
  );
}

export default App;
