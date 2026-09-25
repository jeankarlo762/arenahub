import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

// Roteador minimalista — poucas páginas fixas, não justifica adicionar
// react-router como dependência.

interface RouterContextValue {
  path: string;
  navigate: (path: string) => void;
  /** Rola suavemente até a seção com esse id na Home (navega pra Home antes, se preciso). */
  goToSection: (id: string) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function navigate(next: string) {
    if (next === window.location.pathname) return;
    window.history.pushState({}, '', next);
    setPath(next);
    window.scrollTo({ top: 0 });
  }

  function goToSection(id: string) {
    const scroll = () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (window.location.pathname === '/') {
      scroll();
      return;
    }
    window.history.pushState({}, '', '/');
    setPath('/');
    // Espera a Home montar antes de rolar até a seção.
    window.setTimeout(scroll, 80);
  }

  return <RouterContext.Provider value={{ path, navigate, goToSection }}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter deve ser usado dentro de RouterProvider');
  return ctx;
}
