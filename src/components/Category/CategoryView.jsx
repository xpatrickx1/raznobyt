import { useState, useMemo, useRef, useEffect } from 'react';
import { useLang } from '../../i18n/LangContext';
import SEO from '../SEO/index';
import ProductCard from '../ProductCard';
import CategorySidebar from '../CategorySidebar';
import { textByCategory } from '../categoryText/catText.js';
import HeroSection from '../HeroSection';
import { getCompositionOption, getProductCompositionGroups } from '../../data/compositions.js';
import { Link } from '../../i18n/router';
import { CATEGORY_PAGE_SIZE, getTotalPages } from '../../lib/pagination';
import { getSeoMeta } from '../../data/seoMeta.js';
import { COLLECTIONS, collectionPath } from '../../data/collections.js';
import { wave1Texts } from '../categoryText/wave1/index.js';
import { wave2Texts } from '../categoryText/wave2/index.js';
import { CategoryIntro, CategoryTextAndFaq } from './CategoryRichText';
import { ARTICLES } from '../../data/articles-data.js';
import { getArticlesForCategory, articlePath, getArticleText } from '../../lib/articles.js';

// Категорії, з яких ведуть посилання на сторінки-добірки (SEO-ТЗ T-20261127-02, розд. 2)
const CATEGORIES_LINKING_COLLECTIONS = ['industrial', 'fire'];

const COLOR_MAP = {
    navy: '#1A3B6E', white: '#F0F0F0', khaki: '#7B7B4E', blue: '#2563EB',
    orange: '#EA6C1A', black: '#1A1A1A', gray: '#9CA3AF', green: '#2E7D5C',
    multicam: '#6B7A4A', yellow: '#FACC15', beige: '#C8B99A', brown: '#5D4037',
};

const PAGE_SIZE = CATEGORY_PAGE_SIZE;

export const getProductSubcats = (product) => {
    if (!product?.subcat) return [];
    if (Array.isArray(product.subcat)) return product.subcat;
    if (typeof product.subcat === 'string') {
        return product.subcat.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    }
    return [];
};

const PREFERRED_SUBCAT_ORDER = ['solid', 'cell', 'square', 'strip', 'dot', 'print', 'linen', 'cotton100', 'cotton80', 'cotton60', 'cotton35'];

export default function CategoryView({
    cat,
    products,
    // filter state
    search,
    selectedSubcats = [], setSelectedSubcats = () => { },
    selectedTypes, setSelectedTypes,
    selectedColors, setSelectedColors,
    selectedDensities, setSelectedDensities,
    selectedWidths, setSelectedWidths,
    selectedCompositions, setSelectedCompositions,
    page, setPage,
    clearAllFilters,
    // scroll trigger: changes whenever URL search params change
    locationSearch,
}) {
    const { lang, t } = useLang();
    const targetRef = useRef(null);
    const [mobileFilters, setMobileFilters] = useState(false);
    // «Завантажити більше» дописує товари наступних сторінок без зміни URL;
    // сама сторінка задається адресою /page/N/ (посилання пагінації нижче)
    const [extraChunks, setExtraChunks] = useState(0);
    const [expandedSections, setExpandedSections] = useState(['subcat', 'type', 'color', 'composition', 'width']);
    const [mobileCols, setMobileCols] = useState(() => {
        try {
            return localStorage.getItem('fabric_catalog_cols') === '2' ? 2 : 1;
        } catch {
            return 1;
        }
    });

    const handleMobileColsChange = (cols) => {
        setMobileCols(cols);
        try {
            localStorage.setItem('fabric_catalog_cols', String(cols));
        } catch {
            // ignore
        }
    };

    // Scroll to product block when filters change or another page (/page/N/) is opened
    const skipScrollRef = useRef(false);
    const prevSearch = useRef(locationSearch);
    const prevPageRef = useRef(page);
    useEffect(() => {
        if (prevSearch.current !== locationSearch || prevPageRef.current !== page) {
            const shouldSkipScroll = skipScrollRef.current;
            skipScrollRef.current = false;

            setExtraChunks(0);

            if (!shouldSkipScroll) {
                targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }

            prevSearch.current = locationSearch;
            prevPageRef.current = page;
        }
    }, [locationSearch, page]);

    const { FABRIC_TYPES, COLORS, DENSITIES, WIDTHS, COMPOSITIONS, SUBCATS } = useMemo(() => {
        const types = new Set();
        const cols = new Set();
        const dens = new Set();
        const wids = new Set();
        const comps = new Set();
        const subcats = new Set();

        let hasCottonOrPoly = false;
        products.forEach(p => {
            getProductSubcats(p).forEach(sc => subcats.add(sc));
            if (p.attributes?.fabricType) types.add(p.attributes.fabricType);

            if (Array.isArray(p.attributes?.color)) {
                p.attributes.color.forEach(c => cols.add(c));
            } else if (p.attributes?.color) {
                cols.add(p.attributes.color);
            }

            if (p.attributes?.density) dens.add(p.attributes.density);
            if (p.attributes?.width) wids.add(p.attributes.width);

            const pGroups = getProductCompositionGroups(p);
            pGroups.forEach(g => {
                if (['cotton_100', 'cotton_poly', 'poly_cotton', 'poly_100'].includes(g)) {
                    hasCottonOrPoly = true;
                }
                comps.add(g);
            });
        });

        if (hasCottonOrPoly) {
            ['cotton_100', 'cotton_poly', 'poly_cotton', 'poly_100'].forEach(g => comps.add(g));
        }

        const sortedSubcats = [...subcats].sort((a, b) => {
            const idxA = PREFERRED_SUBCAT_ORDER.indexOf(a);
            const idxB = PREFERRED_SUBCAT_ORDER.indexOf(b);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.localeCompare(b);
        });

        const PREFERRED_COMPOSITION_ORDER = ['cotton_100', 'cotton_poly', 'poly_cotton', 'poly_100', 'antistatic', 'OWR'];
        const sortedCompositions = [...comps].sort((a, b) => {
            const idxA = PREFERRED_COMPOSITION_ORDER.indexOf(a);
            const idxB = PREFERRED_COMPOSITION_ORDER.indexOf(b);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.localeCompare(b);
        });

        return {
            FABRIC_TYPES: [...types],
            COLORS: [...cols],
            DENSITIES: [...dens].sort((a, b) => parseInt(a) - parseInt(b)),
            WIDTHS: [...wids],
            COMPOSITIONS: sortedCompositions,
            SUBCATS: sortedSubcats,
        };
    }, [products]);

    const toggleSection = (section) => {
        setExpandedSections(prev =>
            prev.includes(section) ? prev.filter(s => s !== section) : [...prev, section]
        );
    };

    const toggle = (arr, setArr, val) => {
        const nextArr = arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val];
        setArr(nextArr);
    };

    const clearAll = () => {
        if (clearAllFilters) {
            clearAllFilters();
        } else {
            setSelectedSubcats([]);
            setSelectedTypes([]);
            setSelectedColors([]);
            setSelectedDensities([]);
            setSelectedWidths([]);
            setSelectedCompositions([]);
            setPage(1);
        }
    };

    const hasFilters =
        selectedSubcats.length + selectedTypes.length + selectedColors.length +
        selectedDensities.length + selectedWidths.length + selectedCompositions.length > 0 || search;

    const filtered = useMemo(() => {
        return products.filter(p => {
            const q = (search || '').toLowerCase();
            const matchSearch = !search ||
                p.title.ua.toLowerCase().includes(q) ||
                p.title.ru.toLowerCase().includes(q);
            const pSubcats = getProductSubcats(p);
            const matchSubcat = selectedSubcats.length === 0 ||
                pSubcats.some(sc => selectedSubcats.includes(sc));
            const matchType = selectedTypes.length === 0 || selectedTypes.includes(p.attributes?.fabricType);
            const matchColor = selectedColors.length === 0 ||
                (Array.isArray(p.attributes?.color)
                    ? p.attributes.color.some(c => selectedColors.includes(c))
                    : selectedColors.includes(p.attributes?.color));
            const matchDensity = selectedDensities.length === 0 || selectedDensities.includes(p.attributes?.density);
            const matchWidth = selectedWidths.length === 0 || selectedWidths.includes(p.attributes?.width);
            const matchComposition = selectedCompositions.length === 0 || selectedCompositions.some(c => {
                const pComps = getProductCompositionGroups(p);
                return pComps.includes(c) ||
                    (c === 'cotton' && pComps.includes('cotton_100')) ||
                    (c === 'polyester' && pComps.includes('poly_100')) ||
                    ((c === 'antistatic' || c === 'Антистатична') && pComps.includes('antistatic')) ||
                    (typeof c === 'string' && c.toUpperCase() === 'OWR' && pComps.some(pc => typeof pc === 'string' && pc.toUpperCase() === 'OWR'));
            });
            return matchSearch && matchSubcat && matchType && matchColor && matchDensity && matchWidth && matchComposition;
        });
    }, [search, selectedSubcats, selectedTypes, selectedColors, selectedDensities, selectedWidths, selectedCompositions, products]);

    const totalPages = getTotalPages(filtered.length, PAGE_SIZE);
    const pageStart = (page - 1) * PAGE_SIZE;
    const visible = filtered.slice(pageStart, pageStart + (1 + extraChunks) * PAGE_SIZE);
    const visibleEnd = pageStart + visible.length;
    const hasMore = visibleEnd < filtered.length;

    // Посилання пагінації: /catalog/<slug>/ і /catalog/<slug>/page/<N>/; фільтри (query) зберігаються
    const pageLink = (n) => {
        const params = new URLSearchParams(locationSearch || '');
        params.delete('page');
        const search = params.toString();
        return {
            pathname: n > 1 ? `/catalog/${cat.slug}/page/${n}/` : `/catalog/${cat.slug}/`,
            search: search ? `?${search}` : '',
        };
    };
    const pageWord = lang === 'ru' ? 'страница' : 'сторінка';
    const seoTitleSuffix = page > 1 ? ` — ${pageWord} ${page}` : '';
    const seoDescSuffix = page > 1 ? ` ${lang === 'ru' ? 'Страница' : 'Сторінка'} ${page}.` : '';

    // Тексти хвиль 1 і 2 (INTRO/TEXT/FAQ) мають пріоритет над старими текстами категорій.
    // Хвиля 2 — лише категорії (cat.kind !== 'collection'), щоб id добірки не збігся з id категорії.
    const wave1Entry = wave1Texts[cat.id]?.[lang] || null;
    const wave2Entry = !wave1Entry && cat.kind !== 'collection' ? (wave2Texts[cat.id]?.[lang] || null) : null;
    // Хвиля 2: вступ не показуємо над товарами (рішення CEO 22.12) — він іде першим абзацом тексту під товарами.
    const richEntry = wave1Entry
        || (wave2Entry ? { ...wave2Entry, intro: null, text: (wave2Entry.intro || '') + (wave2Entry.text || '') } : null);
    const catTextEntry = richEntry ? null : textByCategory[cat.id];
    const TextComp = typeof catTextEntry === 'function' ? catTextEntry : (catTextEntry?.[lang] || catTextEntry?.ua || null);

    // SEO-метадані (title/H1/description) з ТЗ; якщо рядка немає — як раніше
    const seoMeta = getSeoMeta(cat.kind === 'collection' ? `collection:${cat.id}` : `/catalog/${cat.slug}/`, lang);
    const seoTitle = seoMeta ? seoMeta.title : `${cat.title[lang]} — ${t('catalog.title')}`;
    const seoDescription = seoMeta ? seoMeta.description : cat.description[lang];
    const h1 = seoMeta ? seoMeta.h1 : cat.title[lang];
    const collectionLinks = CATEGORIES_LINKING_COLLECTIONS.includes(cat.id) ? COLLECTIONS : [];
    // «Корисно знати»: статті блогу, у яких указано цю категорію/добірку (SEO-ТЗ blog-news, Б.6)
    const usefulArticles = getArticlesForCategory(ARTICLES, cat.id);

    return (
        <>
            <SEO
                title={`${seoTitle}${seoTitleSuffix}`}
                description={`${seoDescription}${seoDescSuffix && !/[.!?]$/.test(seoDescription) ? '.' : ''}${seoDescSuffix}`}
            />

            <HeroSection
                title={h1}
                breadcrumbs={[
                    { label: t('nav.home'), path: '/' },
                    { label: t('catalog.title'), path: '/catalog/' },
                    { label: cat.title[lang] }
                ]}
                className="category"
            />

            <div ref={targetRef} className="container section-sm">
                <div className="catalog-layout">
                    <CategorySidebar
                        mobileFilters={mobileFilters}
                        t={t}
                        hasFilters={hasFilters}
                        clearAll={clearAll}
                        SUBCATS={SUBCATS}
                        selectedSubcats={selectedSubcats}
                        setSelectedSubcats={setSelectedSubcats}
                        FABRIC_TYPES={FABRIC_TYPES}
                        toggleSection={toggleSection}
                        expandedSections={expandedSections}
                        selectedTypes={selectedTypes}
                        toggle={toggle}
                        COLORS={COLORS}
                        selectedColors={selectedColors}
                        DENSITIES={DENSITIES}
                        selectedDensities={selectedDensities}
                        lang={lang}
                        COMPOSITIONS={COMPOSITIONS}
                        selectedCompositions={selectedCompositions}
                        WIDTHS={WIDTHS}
                        selectedWidths={selectedWidths}
                        setSelectedTypes={setSelectedTypes}
                        setSelectedColors={setSelectedColors}
                        setSelectedDensities={setSelectedDensities}
                        setSelectedCompositions={setSelectedCompositions}
                        setSelectedWidths={setSelectedWidths}
                    />

                    <div>
                        {/* Вступ (лише сторінка 1) — над списком товарів */}
                        {richEntry && page === 1 && <CategoryIntro entry={richEntry} lang={lang} />}

                        {/* Subcategory Pills */}
                        {SUBCATS.length > 0 && (
                            <div className="subcat-pills-bar">
                                <button
                                    type="button"
                                    className={`subcat-pill ${selectedSubcats.length === 0 ? 'active' : ''}`}
                                    onClick={() => {
                                        if (selectedSubcats.length > 0) {
                                            skipScrollRef.current = true;
                                            setSelectedSubcats([]);
                                        }
                                    }}
                                >
                                    {t('subcategories.all')}
                                    <span className="subcat-pill__count">{products.length}</span>
                                </button>
                                {SUBCATS.map(sc => {
                                    const count = products.filter(p => getProductSubcats(p).includes(sc)).length;
                                    const isSelected = selectedSubcats.includes(sc);
                                    return (
                                        <button
                                            key={sc}
                                            type="button"
                                            className={`subcat-pill ${isSelected ? 'active' : ''}`}
                                            onClick={() => {
                                                skipScrollRef.current = true;
                                                if (isSelected && selectedSubcats.length === 1) {
                                                    setSelectedSubcats([]);
                                                } else {
                                                    setSelectedSubcats([sc]);
                                                }
                                            }}
                                        >
                                            {t(`subcategories.${sc}`) || sc}
                                            <span className="subcat-pill__count">{count}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {/* Top Bar */}
                        <div className="catalog-header">
                            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                <button
                                    type="button"
                                    className="filter-toggle-btn"
                                    onClick={() => setMobileFilters(!mobileFilters)}
                                >
                                    ☰ {t('catalog.filters')}
                                </button>
                                <span className="catalog-count">
                                    {t('catalog.showing')} {visible.length} {t('catalog.of')} {filtered.length} {t('catalog.products')}
                                </span>
                            </div>

                            <div className="catalog-view-toggle" role="group" aria-label={t('catalog.viewMode') || 'Вигляд товарів'}>
                                <button
                                    type="button"
                                    className={`catalog-view-toggle__btn ${mobileCols === 1 ? 'active' : ''}`}
                                    onClick={() => handleMobileColsChange(1)}
                                    title={t('catalog.viewOneCol') || 'В 1 колонку'}
                                    aria-label={t('catalog.viewOneCol') || 'В 1 колонку'}
                                >
                                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
                                        <rect x="2.5" y="3.5" width="15" height="13" rx="2" fill={mobileCols === 1 ? 'currentColor' : 'none'} fillOpacity={mobileCols === 1 ? '0.25' : '0'} />
                                    </svg>
                                </button>
                                <button
                                    type="button"
                                    className={`catalog-view-toggle__btn ${mobileCols === 2 ? 'active' : ''}`}
                                    onClick={() => handleMobileColsChange(mobileCols === 2 ? 1 : 2)}
                                    title={t('catalog.viewTwoCols') || 'У 2 колонки'}
                                    aria-label={t('catalog.viewTwoCols') || 'У 2 колонки'}
                                >
                                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
                                        <rect x="2.5" y="3.5" width="6.5" height="13" rx="1.5" fill={mobileCols === 2 ? 'currentColor' : 'none'} fillOpacity={mobileCols === 2 ? '0.25' : '0'} />
                                        <rect x="11" y="3.5" width="6.5" height="13" rx="1.5" fill={mobileCols === 2 ? 'currentColor' : 'none'} fillOpacity={mobileCols === 2 ? '0.25' : '0'} />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        {/* Active filter chips */}
                        {hasFilters && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                                {selectedSubcats.map(sc => (
                                    <span key={sc} className="attr-chip attr-chip--accent" style={{ cursor: 'pointer' }}
                                        onClick={() => toggle(selectedSubcats, setSelectedSubcats, sc)}>
                                        {t(`subcategories.${sc}`) || sc} ✕
                                    </span>
                                ))}
                                {selectedTypes.map(ft => (
                                    <span key={ft} className="attr-chip" style={{ cursor: 'pointer' }}
                                        onClick={() => toggle(selectedTypes, setSelectedTypes, ft)}>
                                        {t(`fabricTypes.${ft}`)} ✕
                                    </span>
                                ))}
                                {selectedColors.map(c => (
                                    <span key={c} className="attr-chip" style={{ cursor: 'pointer' }}
                                        onClick={() => toggle(selectedColors, setSelectedColors, c)}>
                                        <span className="color-swatch" style={{ background: COLOR_MAP[c], width: 10, height: 10 }} />
                                        {t(`colors.${c}`)} ✕
                                    </span>
                                ))}
                                {selectedDensities.map(d => (
                                    <span key={d} className="attr-chip" style={{ cursor: 'pointer' }}
                                        onClick={() => toggle(selectedDensities, setSelectedDensities, d)}>
                                        {d} ✕
                                    </span>
                                ))}
                                {selectedCompositions.map(c => {
                                    const opt = getCompositionOption(c);
                                    const labelText = opt ? (lang === 'ua' ? opt.label : opt.labelRu) : c;
                                    return (
                                        <span key={c} className="attr-chip" style={{ cursor: 'pointer' }}
                                            onClick={() => toggle(selectedCompositions, setSelectedCompositions, c)}>
                                            {labelText} ✕
                                        </span>
                                    );
                                })}
                                {selectedWidths.map(w => (
                                    <span key={w} className="attr-chip" style={{ cursor: 'pointer' }}
                                        onClick={() => toggle(selectedWidths, setSelectedWidths, w)}>
                                        {w} ✕
                                    </span>
                                ))}
                            </div>
                        )}

                        {/* Products */}
                        {filtered.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state__icon">🔎</div>
                                <h3>{t('catalog.noResults')}</h3>
                                <button className="btn btn-accent" onClick={clearAll} style={{ marginTop: 16 }}>
                                    {t('catalog.clearFilters')}
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className={`products-grid ${mobileCols === 2 ? 'products-grid--2col' : 'products-grid--1col'}`}>
                                    {visible.map(p => <ProductCard key={p.id} product={p} />)}
                                </div>
                                {hasMore && (
                                    <div className="load-more-wrap">
                                        <button className="btn btn-accent" onClick={() => setExtraChunks(n => n + 1)}>
                                            {t('catalog.loadMore')} ({filtered.length - visibleEnd})
                                        </button>
                                    </div>
                                )}
                                {totalPages > 1 && (
                                    <nav className="catalog-pagination" aria-label={lang === 'ru' ? 'Страницы каталога' : 'Сторінки каталогу'}>
                                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                                            n === page ? (
                                                <span key={n} className="catalog-pagination__item active" aria-current="page">{n}</span>
                                            ) : (
                                                <Link key={n} to={pageLink(n)} className="catalog-pagination__item">{n}</Link>
                                            )
                                        ))}
                                    </nav>
                                )}
                            </>
                        )}
                        {/* Посилання на сторінки-добірки (з категорій industrial і fire-safety) */}
                        {collectionLinks.length > 0 && (
                            <nav className="catalog-collections-links" aria-label={lang === 'ru' ? 'Подборки по свойствам' : 'Добірки за властивостями'}>
                                <span className="catalog-collections-links__label">{lang === 'ru' ? 'Подборки по свойствам:' : 'Добірки за властивостями:'}</span>
                                {collectionLinks.map(c => (
                                    <Link key={c.id} to={collectionPath(c.id)} className="catalog-collections-links__item">{c.title[lang]}</Link>
                                ))}
                            </nav>
                        )}
                    </div>
                </div>

                {/* Тексти хвиль 1 і 2: текст під товарами + FAQ (лише сторінка 1) */}
                {richEntry && page === 1 && (
                    <div className="seo-text-section" style={{ marginTop: '3rem', paddingTop: '2rem', borderTop: '1px solid #e5e7eb', color: '#333333', fontSize: '0.875rem' }}>
                        <CategoryTextAndFaq entry={richEntry} lang={lang} />
                    </div>
                )}

                {usefulArticles.length > 0 && page === 1 && (
                    <section className="useful-articles" aria-labelledby="useful-articles-title">
                        <h2 id="useful-articles-title">{lang === 'ru' ? 'Полезно знать' : 'Корисно знати'}</h2>
                        <ul>
                            {usefulArticles.map(a => (
                                <li key={a.slug}><Link to={articlePath(a)}>{getArticleText(a, lang).title}</Link></li>
                            ))}
                        </ul>
                    </section>
                )}

                {/* SEO Text Section */}
                {TextComp && page === 1 && (
                    <div className="seo-text-section" style={{ marginTop: '3rem', paddingTop: '2rem', borderTop: '1px solid #e5e7eb', color: '#333333', fontSize: '0.875rem' }}>
                        <TextComp />
                    </div>
                )}
            </div>
        </>
    );
}
