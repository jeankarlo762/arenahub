import HeroGroup from '../components/home/HeroGroup';
import EcosystemIntro from '../components/home/EcosystemIntro';
import ArenaSection from '../components/home/ArenaSection';
import CoreSection from '../components/home/CoreSection';
import GrowthSection from '../components/home/GrowthSection';
import SportStoreSection from '../components/home/SportStoreSection';
import ConnectedSection from '../components/home/ConnectedSection';
import Results from '../components/sections/Results';
import Testimonials from '../components/sections/Testimonials';
import AboutHome from '../components/home/AboutHome';
import FinalCTA from '../components/sections/FinalCTA';

export default function Home() {
  return (
    <>
      <HeroGroup />
      <EcosystemIntro />
      <ArenaSection />
      <CoreSection />
      <GrowthSection />
      <SportStoreSection />
      <ConnectedSection />
      <Results />
      <Testimonials />
      <AboutHome />
      <FinalCTA />
    </>
  );
}
