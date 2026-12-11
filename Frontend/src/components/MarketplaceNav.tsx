import searchIcon from '../assets/search-icon.svg';
import { MARKETPLACE_NAV_ITEMS } from '../data/homepageData';

export function MarketplaceNav() {
  return (
    <nav className="marketplace-nav" aria-label="Marketplace">
      <div className="marketplace-nav__inner">
        {MARKETPLACE_NAV_ITEMS.map((item) => {
          const isHome = item.variant === 'active';
          const isSearch = item.variant === 'search';

          if (isHome) {
            return (
              <a
                key={item.id}
                href={item.href}
                aria-current="page"
                className="marketplace-nav__item marketplace-nav__item--active"
              >
                {item.label}
              </a>
            );
          }

          if (isSearch) {
            return (
              <a
                key={item.id}
                href={item.href}
                className="marketplace-nav__item marketplace-nav__item--search"
              >
                <span className="marketplace-nav__search-icon" aria-hidden="true">
                  <img src={searchIcon} alt="" width={13.4} height={13.4} />
                </span>
                <span>{item.label}</span>
              </a>
            );
          }

          return (
            <a key={item.id} href={item.href} className="marketplace-nav__item">
              {item.label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
