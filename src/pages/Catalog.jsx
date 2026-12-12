import { Link } from '../i18n/router';
import { useLang } from '../i18n/LangContext';
import Image from '../components/Image';
import { getCategoryImage } from '../assets/utils/imageLoader.js';
import SEO from '../components/SEO';
import categories from '../data/categories.json';
import products from '../data/products.js';
import HeroSection from '../components/HeroSection';
import { getSeoMeta } from '../data/seoMeta.js';
import { COLLECTIONS, collectionPath } from '../data/collections.js';

export default function Catalog() {
  const { lang, t } = useLang();

  // title/H1/description: WORKSPACE/seo-specialist/T-20261116-03_meta.csv (T-20261127-02)
  const seoMeta = getSeoMeta('/catalog/', lang);

  const getCategoryProductCount = (catId) =>
    products.filter(p => p.category === catId).length;

  return (
    <>
      <SEO title={seoMeta.title} description={seoMeta.description} />

      <HeroSection
        title={seoMeta.h1}
        breadcrumbs={[
          { label: t('nav.home'), path: '/' },
          { label: t('catalog.title') }
        ]}
        className="category"
      // subtitle={lang === 'ua' ? 'Весь асортимент в одному місце' : 'Весь ассортимент в одном месте'}
      />

      {/* <div className="page-header">
        <div className="container">
          <div className="page-header__content">
            <div className="page-header__eyebrow">Текстиль</div>
            <h1>{t('catalog.title')}</h1>
            <p>{lang === 'ua' ? 'Весь асортимент в одному місце' : 'Весь ассортимент в одном месте'}</p>
          </div>
        </div>
      </div> */}

      <div className="container section-sm catalog-page-body">
        <div className="catalog-categories-grid fade-up fade-up-1">
          {categories.map(cat => {
            const count = getCategoryProductCount(cat.id);
            return (
              <Link
                key={cat.id}
                to={`/catalog/${cat.slug}/`}
                className="category-card"
              >
                <div className="category-card__image-wrap">
                  <Image
                    src={getCategoryImage(cat.image)}
                    alt={cat.title[lang]}
                    className="category-card__image"
                    loading="lazy"
                  />
                  <div className="category-card__overlay" />
                </div>
                <div className="category-card__body">
                  {/* {cat.icon && (
                    <img
                      src={cat.icon}
                      alt=""
                      className="category-card__icon"
                      width="32"
                      height="32"
                    />
                  )} */}
                  <h3 className="category-card__title">{cat.title[lang]}</h3>
                  <p className="category-card__desc">{cat.description[lang]}</p>
                  {/* <span className="category-card__count">
                    {count} {lang === 'ua' ? (count === 1 ? 'товар' : count < 5 ? 'товари' : 'товарів') : (count === 1 ? 'товар' : count < 5 ? 'товара' : 'товаров')}
                  </span> */}
                </div>
              </Link >
            );
          })}
        </div >

        {/* Добірки за властивостями (сторінки-добірки, T-20261127-02) */}
        <section className="catalog-collections" aria-labelledby="catalog-collections-title">
          <h2 id="catalog-collections-title" className="catalog-collections__title">
            {lang === 'ru' ? 'Подборки по свойствам' : 'Добірки за властивостями'}
          </h2>
          <ul className="catalog-collections__list">
            {COLLECTIONS.map(c => (
              <li key={c.id}>
                <Link to={collectionPath(c.id)} className="catalog-collections__link">
                  <span className="catalog-collections__name">{c.title[lang]}</span>
                  <span className="catalog-collections__desc">{c.description[lang]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div >
    </>
  );
}
