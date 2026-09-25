import { RouterProvider, useRouter } from './router';
import { ThemeProvider } from './theme';
import Navbar from './components/sections/Navbar';
import Footer from './components/sections/Footer';
import FloatingWhatsApp from './components/FloatingWhatsApp';
import Home from './pages/Home';
import Sobre from './pages/Sobre';
import ArenaHub from './pages/ArenaHub';
import MkCore from './pages/MkCore';
import MkScale from './pages/MkScale';
import MkSportStore from './pages/MkSportStore';

function Pages() {
  const { path } = useRouter();
  switch (path) {
    case '/sobre':
      return <Sobre />;
    case '/mk-arena':
    case '/arenahub':
      return <ArenaHub />;
    case '/mk-core':
      return <MkCore />;
    case '/mk-growth':
    case '/mk-scale':
      return <MkScale />;
    case '/mk-sport-store':
      return <MkSportStore />;
    default:
      return <Home />;
  }
}

export default function App() {
  return (
    <ThemeProvider>
      <RouterProvider>
        <Navbar />
        <Pages />
        <Footer />
        <FloatingWhatsApp />
      </RouterProvider>
    </ThemeProvider>
  );
}
