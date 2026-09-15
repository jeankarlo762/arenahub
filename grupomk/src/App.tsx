import { RouterProvider, useRouter } from './router';
import Navbar from './components/sections/Navbar';
import Footer from './components/sections/Footer';
import Home from './pages/Home';
import Sobre from './pages/Sobre';
import MkCore from './pages/MkCore';
import MkScale from './pages/MkScale';
import MkSportStore from './pages/MkSportStore';

function Pages() {
  const { path } = useRouter();
  switch (path) {
    case '/sobre':
      return <Sobre />;
    case '/mk-core':
      return <MkCore />;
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
    <RouterProvider>
      <Navbar />
      <Pages />
      <Footer />
    </RouterProvider>
  );
}
