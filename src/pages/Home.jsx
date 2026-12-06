import { useState } from 'react';
import { Link } from '../i18n/router';
import withRouter from '../lib/withRouter';
import { useLang } from '../i18n/LangContext';
import Image from '../components/Image';
import { getCategoryImage } from '../assets/utils/imageLoader.js';
import SEO from '../components/SEO';
import { getSeoMeta } from '../data/seoMeta.js';
import ProductCard from '../components/ProductCard';
import categories from '../data/categories.json';
import products from '../data/products.js';
import AnimatedStat from '../components/AnimatedStat';
import PricePopup from '../components/PricePopup';
import HeroSlider from '../components/Home/HeroSlider';
import ContactBlock from '../components/Home/ContactBlock';
import Trust from '../components/Home/Trust';
import Reviews from '../components/Reviews';
import Hww from '../components/Hww';
import FAQ from '../components/FAQ';
import ArticleCard from '../components/Articles/ArticleCard';
import { ARTICLES } from '../data/articles-data.js';
import { getSectionArticles } from '../lib/articles.js';

import canvasAll from '../assets/images/canvas.webp';

const WHY_ICONS = [
  <svg key="1" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>,
  <svg key="2" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>,
  <svg key="3" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>,
  <svg key="4" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>
];

function Home() {
  const { lang, t } = useLang();
  const featured = products.slice(0, 4);
  const latestPosts = getSectionArticles(ARTICLES, 'blog').slice(0, 3);
  const whyItems = t('home.whyUsItems');
  const [isPricePopupOpen, setIsPricePopupOpen] = useState(false);

  return (
    <>
      {/* title/description: WORKSPACE/seo-specialist/T-20261116-03_meta.csv (T-20261127-02); H1 — у слайдері, не змінювався */}
      <SEO
        title={getSeoMeta('/', lang).title}
        description={getSeoMeta('/', lang).description}
      />

      <HeroSlider onPriceClick={() => setIsPricePopupOpen(true)} />
      <Trust />
      <ContactBlock />
      <Hww />
      {/* CATEGORIES */}
      <section className="section">
        {/* <div className="container"> */}
        <div className="section__header">
          <div className="section__eyebrow">Асортимент</div>
          <h2 className="section__title">{t('home.categoriesTitle')}</h2>
          <p className="section__sub">{t('home.categoriesSubtitle')}</p>
        </div>
        <div className="categories-grid">
          {categories.slice(0, 5).map(cat => (
            <Link to={`/catalog/${cat.slug}/`} key={cat.id} className="category-card">
              <Image
                src={getCategoryImage(cat.image)}
                alt={cat.title[lang]}
                className="category-card__img"
                loading="lazy"
              />
              <div className="category-card__overlay" />
              <div className="category-card__body">
                {/* <div className="category-card__icon">{cat.icon}</div> */}
                <div className="category-card__title">{cat.title[lang]}</div>
                {/* <div className="category-card__count">
                  {products.filter(p => p.category === cat.id).length}{' '}
                  {lang === 'ua' ? 'позицій' : 'позиций'}
                </div> */}
              </div>
            </Link>
          ))}
          <Link to={`/catalog/`} className="category-card">
            <Image
              src={canvasAll}
              alt="Всі тканини"
              className="category-card__img"
              loading="lazy"
            />
            <div className="category-card__overlay" />
            <div className="category-card__body">
              {/* <div className="category-card__icon">{cat.icon}</div> */}
              <div className="category-card__title">{lang === 'ua' ? 'Всі категорії' : 'Все категории'}</div>
              {/* <div className="category-card__count">
                  {products.filter(p => p.category === cat.id).length}{' '}
                  {lang === 'ua' ? 'позицій' : 'позиций'}
                </div> */}
            </div>
          </Link>
        </div>
        {/* <div style={{ textAlign: 'center', marginTop: 36 }}>
          <Link to="/catalog/" className="btn btn-accent">
            {lang === 'ua' ? 'Всі категорії' : 'Все категории'}
          </Link>
        </div> */}
        {/* </div> */}
      </section>

      {/* STATS INTRO */}
      {/* <section className="section" style={{ background: 'var(--c-bg)', paddingBottom: 0 }}>
        <div className="container">
          <p style={{ maxWidth: '900px', margin: '0 auto', textAlign: 'center', fontSize: '1.05rem', lineHeight: '1.6', color: 'var(--c-text)' }}>
            {t('home.statsIntro')}
          </p>
        </div>
      </section> */}

      {/* STATS BLOCK */}
      <section className="section" style={{ background: 'var(--c-bg)' }}>
        <div className="container">
          <div className="stats-grid">
            {Array.isArray(t('home.statsList')) && t('home.statsList').map((s, i) => (
              <AnimatedStat key={i} value={s.value} suffix={s.suffix} label={s.label} prefix={s.prefix} />
            ))}
          </div>
        </div>
      </section>



      {/* FEATURED PRODUCTS */}
      <section className="section" style={{ background: 'var(--c-bg-alt)', marginTop: -1 }}>
        <div className="container">
          <div className="section__header">
            <div className="section__eyebrow">Топ позиції</div>
            <h2 className="section__title">{t('home.featuredTitle')}</h2>
          </div>
          <div className="products-grid">
            {featured.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
          <div style={{ textAlign: 'center', marginTop: 36 }}>
            <Link to="/catalog/" className="btn btn-accent">{t('hero.cta')}</Link>
          </div>
        </div>
      </section>

      {/* WHY US */}
      <section className="section">
        <div className="container">
          <div className="section__header">
            <div className="section__eyebrow">Наші переваги</div>
            <h2 className="section__title">{t('home.whyUs')}</h2>
          </div>
          <div className="why-grid">
            {Array.isArray(whyItems) && whyItems.map((item, i) => (
              <div key={i} className="why-card">
                <span className="why-card__icon">{WHY_ICONS[i]}</span>
                <div className="why-card__title">{item.title}</div>
                <p className="why-card__desc">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Reviews />

      {/* 3 останні статті блогу (SEO-ТЗ blog-news, Б.6); блок з'являється з першою статтею */}
      {latestPosts.length > 0 && (
        <section className="section home-articles">
          <div className="container">
            <h2 className="section-title">{lang === 'ru' ? 'Статьи' : 'Статті'}</h2>
            <div className="blog-grid">
              {latestPosts.map(a => (
                <ArticleCard key={a.slug} article={a} lang={lang} readMore={t('blog.readMore')} headingLevel="h3" />
              ))}
            </div>
            <p style={{ marginTop: 20 }}><Link to="/blog/">{lang === 'ru' ? 'Все статьи' : 'Усі статті'} →</Link></p>
          </div>
        </section>
      )}

      <FAQ />

      {/* CTA BANNER */}
      <section style={{ background: 'var(--c-accent)', padding: '56px 0' }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(24px,4vw,38px)', color: '#fff', marginBottom: 12 }}>
            {lang === 'ua' ? 'Потрібна консультація?' : 'Нужна консультация?'}
          </h2>
          <p style={{ color: 'rgba(255,255,255,0.8)', marginBottom: 28, fontSize: 15 }}>
            {lang === 'ua'
              ? 'Наші менеджери допоможуть підібрати тканину під ваші вимоги'
              : 'Наши менеджеры помогут подобрать ткань под ваши требования'}
          </p>
          <Link to="/contacts/" className="btn" style={{ background: '#fff', color: 'var(--c-accent)', fontWeight: 700 }}>
            {t('hero.cta2')} →
          </Link>
        </div>
      </section>

      <PricePopup isOpen={isPricePopupOpen} onClose={() => setIsPricePopupOpen(false)} />
    </>
  );
}

export default withRouter(Home);
