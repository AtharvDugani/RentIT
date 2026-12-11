import arrowLightIcon from '../assets/arrow-light.svg';

interface ClosingCtaProps {
  onScrollToSection: (sectionId: string) => void;
}

export function ClosingCta({ onScrollToSection }: ClosingCtaProps) {
  return (
    <section className="closing-section">
      <div className="closing-section__inner">
        <div className="closing-banner">
          <div className="closing-banner__copy">
            <h2 className="closing-banner__title">What do you need next?</h2>
            <p className="closing-banner__subtitle">
              Find gear for your next project, trip, or game night.
            </p>
          </div>

          <button
            type="button"
            className="btn-dark"
            onClick={() => onScrollToSection('browse-rental-gear')}
          >
            <span>Browse rentals</span>
            <img src={arrowLightIcon} alt="" width={17} height={17} />
          </button>
        </div>
      </div>
    </section>
  );
}
