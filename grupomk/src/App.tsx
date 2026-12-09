import { useEffect } from 'react';
import { ThemeProvider } from './theme';
import FloatingWhatsApp from './components/FloatingWhatsApp';
import { Navbar, Footer } from './components/landing/Layout';
import {
  Hero, Sports, Presentation, Problem, Features, PublicLink, Video, HowItWorks, Benefits, AboutGroup, Faq, FinalCta,
} from './components/landing/Sections';

// O site agora é uma página única. Endereços antigos (/mk-arena, /sobre, /mk-core...) continuam
// funcionando: voltam para "/" e rolam até a seção que faz mais sentido.
const LEGACY_PATHS: Record<string, string> = {
  '/mk-arena': 'apresentacao',
  '/arenahub': 'apresentacao',
  '/sobre': 'grupo-mk',
};

function useLegacyRedirect() {
  useEffect(() => {
    const { pathname, hash } = window.location;
    if (pathname === '/' || pathname === '') return;
    const target = LEGACY_PATHS[pathname.replace(/\/$/, '')];
    window.history.replaceState({}, '', target ? `/#${target}` : `/${hash}`);
    if (target) window.setTimeout(() => document.getElementById(target)?.scrollIntoView({ block: 'start' }), 60);
  }, []);
}

export default function App() {
  useLegacyRedirect();
  return (
    <ThemeProvider>
      <Navbar />
      <main>
        <Hero />
        <Sports />
        <Presentation />
        <Problem />
        <Features />
        <PublicLink />
        <Video />
        <HowItWorks />
        <Benefits />
        <AboutGroup />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
      <FloatingWhatsApp />
    </ThemeProvider>
  );
}
