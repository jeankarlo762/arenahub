import { RouterProvider, useRouter } from './router';
import Navbar from './components/sections/Navbar';
import Footer from './components/sections/Footer';
import Home from './pages/Home';
import Sobre from './pages/Sobre';

function Pages() {
  const { path } = useRouter();
  return path === '/sobre' ? <Sobre /> : <Home />;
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
