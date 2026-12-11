import exchangeArrowsIcon from '../assets/exchange-arrows.svg';
import arrowDarkIcon from '../assets/arrow-dark.svg';
import heroGearImg from '../assets/hero-gear.png';

interface HeroSectionProps {
  onScrollToSection: (sectionId: string) => void;
}

export function HeroSection({ onScrollToSection }: HeroSectionProps) {
  return (
    <section className="hero-section">
      <div className="hero-section__inner">
        <div className="hero-message">
          <div className="hero-badge">
            <img src={exchangeArrowsIcon} alt="" width={15} height={15} />
            <span className="hero-badge__text">TECH RENTALS</span>
          </div>

          <h1 className="hero-title">
            <span className="hero-title__line">Rent the tech</span>
            <span className="hero-title__line hero-title__line--accent">you need.</span>
          </h1>

          <p className="hero-subtitle">
            A laptop for work, a camera for your next shoot, or a PS5 for game night. Get the
            gear without buying it outright.
          </p>

          <div className="hero-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => onScrollToSection('browse-rental-gear')}
            >
              <span>Browse rentals</span>
              <img src={arrowDarkIcon} alt="" width={17} height={17} />
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => onScrollToSection('how-it-works')}
            >
              <span>How it works</span>
            </button>
          </div>
        </div>

        <div className="hero-media">
          <img
            src={heroGearImg}
            alt="Laptop, mirrorless camera, and PS5 console with controller arranged on dark green podiums"
            className="hero-media__img"
          />
        </div>
      </div>
    </section>
  );
}
