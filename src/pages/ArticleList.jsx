// Список статей блогу або новин: /blog/, /blog/page/N/, /news/, /news/page/N/ (UA і /ru/).
// Поки в розділі немає публікацій — опис розділу і noindex, follow (SEO-ТЗ blog-news, частина А).
import { useParams } from 'react-router-dom';
import { useLang } from '../i18n/LangContext';
import { Link, Navigate } from '../i18n/router';
import SEO from '../components/SEO';
import HeroSection from '../components/HeroSection';
import ArticleCard from '../components/Articles/ArticleCard';
import NotFound from './NotFound';
import { ARTICLES } from '../data/articles-data.js';
import { getSectionArticles, ARTICLES_PAGE_SIZE } from '../lib/articles.js';
import { getTotalPages } from '../lib/pagination.js';

export const SECTION_INTRO = {
    blog: {
        ua: 'Тут ми пишемо про вибір і догляд за тканинами для спецодягу, уніформи й захисного одягу: склад, щільність, властивості та практичні поради для швейних виробництв.',
        ru: 'Здесь мы пишем о выборе и уходе за тканями для спецодежды, униформы и защитной одежды: состав, плотность, свойства и практические советы для швейных производств.',
    },
    news: {
        ua: 'Новини компанії «Різнобит»: надходження тканин, нові артикули й кольори, графік роботи та зміни доставки.',
        ru: 'Новости компании «Різнобит»: поступления тканей, новые артикулы и цвета, график работы и изменения доставки.',
    },
};

export default function ArticleList({ section, page: externalPage = null }) {
    const { lang, t } = useLang();
    const { page: pageParam } = useParams();
    const all = getSectionArticles(ARTICLES, section);
    const totalPages = getTotalPages(all.length, ARTICLES_PAGE_SIZE);
    const basePath = `/${section}/`;

    let page = 1;
    if (externalPage) page = externalPage;
    else if (pageParam !== undefined) {
        if (pageParam === '1') return <Navigate to={basePath} replace />;
        const n = /^[1-9][0-9]*$/.test(pageParam) ? parseInt(pageParam, 10) : NaN;
        if (!(n >= 2 && n <= totalPages)) return <NotFound />;
        page = n;
    }

    const items = all.slice((page - 1) * ARTICLES_PAGE_SIZE, page * ARTICLES_PAGE_SIZE);
    const sectionTitle = t(`${section}.title`);
    const intro = SECTION_INTRO[section][lang] || SECTION_INTRO[section].ua;
    const pageWord = lang === 'ru' ? 'страница' : 'сторінка';

    return (
        <>
            <SEO
                title={page > 1 ? `${sectionTitle} — ${pageWord} ${page}` : sectionTitle}
                description={intro}
                noindex={all.length === 0}
            />
            <HeroSection title={sectionTitle} className="category" />

            <section className="section">
                <div className="container">
                    {page === 1 && <p className="articles-intro">{intro}</p>}

                    {items.length > 0 && (
                        <div className="blog-grid">
                            {items.map(a => (
                                <ArticleCard key={a.slug} article={a} lang={lang} readMore={t(`${section}.readMore`)} />
                            ))}
                        </div>
                    )}

                    {totalPages > 1 && (
                        <nav className="catalog-pagination" aria-label={sectionTitle}>
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                                n === page
                                    ? <span key={n} className="catalog-pagination__item active" aria-current="page">{n}</span>
                                    : <Link key={n} to={n > 1 ? `${basePath}page/${n}/` : basePath} className="catalog-pagination__item">{n}</Link>
                            ))}
                        </nav>
                    )}
                </div>
            </section>
        </>
    );
}
