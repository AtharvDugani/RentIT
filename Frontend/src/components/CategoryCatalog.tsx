import arrowViewAllIcon from '../assets/arrow-view-all.svg';
import arrowCategoryIcon from '../assets/arrow-category.svg';
import { RENTAL_CATEGORIES } from '../data/homepageData';

export function CategoryCatalog() {
  return (
    <section className="catalog-section" id="browse-rental-gear">
      <div className="catalog-section__inner">
        <div className="catalog-header">
          <div className="catalog-header__intro">
            <p className="eyebrow">SHOP BY CATEGORY</p>
            <h2 className="catalog-header__title">Find your next rental.</h2>
          </div>

          <a href="#search-gear" className="view-all-link">
            <span>View all gear</span>
            <img src={arrowViewAllIcon} alt="" width={18} height={18} />
          </a>
        </div>

        <div className="category-track" role="list" aria-label="Rental categories">
          {RENTAL_CATEGORIES.map((category) => (
            <a
              key={category.id}
              href={category.href}
              role="listitem"
              className="category-card"
            >
              <div className="category-card__media">
                <img
                  src={category.image}
                  alt={category.imageAlt}
                  className="category-card__img"
                />
              </div>

              <div className="category-card__details">
                <div className="category-card__copy">
                  <h3 className="category-card__title">{category.title}</h3>
                  <p className="category-card__desc">{category.description}</p>
                </div>

                <span className="category-card__arrow" aria-hidden="true">
                  <img src={arrowCategoryIcon} alt="" width={17} height={17} />
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
