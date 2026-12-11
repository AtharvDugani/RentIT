import logoArrow from '../assets/logo-arrow.png';
import headerCtaArrow from '../assets/header-cta-arrow.svg';
import { HEADER_NAV_LINKS } from '../data/homepageData';

interface HeaderProps {
  onScrollToSection: (sectionId: string) => void;
}

export function Header({ onScrollToSection }: HeaderProps) {
  return (
    <header className="site-header" id="home">
      <div className="site-header__inner">
        <a href="#home" className="site-logo" aria-label="rentIT home">
          <span className="site-logo__icon-wrap">
            <img src={logoArrow} alt="" className="site-logo__icon" />
          </span>
          <span className="site-logo__wordmark">rentIT</span>
        </a>

        <nav className="site-header__nav" aria-label="Primary">
          {HEADER_NAV_LINKS.map((item) =>
            'targetId' in item ? (
              <button
                key={item.id}
                type="button"
                className="site-header__link"
                onClick={() => onScrollToSection(item.targetId)}
              >
                {item.label}
              </button>
            ) : (
              <a key={item.id} href={item.href} className="site-header__link">
                {item.label}
              </a>
            )
          )}
        </nav>

        <button
          type="button"
          className="header-cta"
          onClick={() => onScrollToSection('browse-rental-gear')}
        >
          <span className="header-cta__content">
            <span className="header-cta__text">Browse rentals</span>
            <span className="header-cta__arrow-box" aria-hidden="true">
              <span className="header-cta__arrow-rot">
                <img src={headerCtaArrow} alt="" width={18.491} height={13.9827} />
              </span>
            </span>
          </span>
        </button>
      </div>
    </header>
  );
}
