import Hero from '../components/sections/Hero';
import Brands from '../components/sections/Brands';
import Results from '../components/sections/Results';
import Testimonials from '../components/sections/Testimonials';
import FinalCTA from '../components/sections/FinalCTA';

export default function Home() {
  return (
    <>
      <Hero />
      <Brands />
      <Results />
      <Testimonials />
      <FinalCTA />
    </>
  );
}
