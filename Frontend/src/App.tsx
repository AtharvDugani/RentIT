import { Header } from './components/Header';
import { MarketplaceNav } from './components/MarketplaceNav';
import { HeroSection } from './components/HeroSection';
import { CategoryCatalog } from './components/CategoryCatalog';
import { HowItWorks } from './components/HowItWorks';
import { ClosingCta } from './components/ClosingCta';

export default function App() {
  const handleScrollToSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="page-shell">
      <Header onScrollToSection={handleScrollToSection} />
      <MarketplaceNav />
      <main>
        <HeroSection onScrollToSection={handleScrollToSection} />
        <CategoryCatalog />
        <HowItWorks />
        <ClosingCta onScrollToSection={handleScrollToSection} />
      </main>
    </div>
  );
}
