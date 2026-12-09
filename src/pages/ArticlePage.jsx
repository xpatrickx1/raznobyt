// Сторінка статті блогу або новини: /blog/<slug>/, /news/<slug>/ (UA і /ru/).
// BlogPosting/NewsArticle і BreadcrumbList додає scripts/structured-data.js; FAQPage — CategoryTextAndFaq.
// Обкладинка з текстом поверх (SEO-ТЗ brief_web-developer_article-cover-title, 2026-12-08):
// картинка одна для обох мов, текст накладається версткою мовою сторінки.
// Рівно один <h1>: без «Текст на обкладинці» H1 стоїть на обкладинці; з ним — текст обкладинки <p>, H1 під обкладинкою.
import React from 'react';
import { useParams } from 'react-router-dom';
import { useLang } from '../i18n/LangContext';
import { Link } from '../i18n/router';
import SEO from '../components/SEO';
import HeroSection from '../components/HeroSection';
import { CategoryTextAndFaq } from '../components/Category/CategoryRichText';
import NotFound from './NotFound';
import { ARTICLES } from '../data/articles-data.js';
import { findArticle, getArticleText, formatDate } from '../lib/articles.js';

const SECTION_LABEL = {
    blog: { ua: 'Блог', ru: 'Блог' },
    news: { ua: 'Новини', ru: 'Новости' },
};

// «Флізелін *чи* дублерин?» → акцентне слово жовтим
function withAccents(text) {
    return String(text).split(/(\*[^*]+\*)/g).filter(Boolean).map((part, i) => (
        /^\*[^*]+\*$/.test(part)
            ? <span key={i} className="article-cover__accent">{part.slice(1, -1)}</span>
            : <React.Fragment key={i}>{part}</React.Fragment>
    ));
}

// Анонс на обкладинці: до ~90 знаків, обрізка по слову
function shortExcerpt(text, max = 90) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    const cut = s.slice(0, max);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 40)).replace(/[\s,.;:—-]+$/, '')}…`;
}

export default function ArticlePage({ section: externalSection = null, slug: externalSlug = null }) {
    const { lang, t } = useLang();
    const params = useParams();
    const section = externalSection || params.section;
    const slug = externalSlug || params.slug;
    const article = findArticle(ARTICLES, section, slug);
    if (!article) return <NotFound />;

    const text = getArticleText(article, lang);
    const isRu = lang === 'ru';
    const updated = article.dateModified !== article.datePublished;
    const crumbs = [
        { label: t('nav.home'), path: '/' },
        { label: t(`${section}.title`), path: `/${section}/` },
        { label: text.h1 },
    ];
    const coverText = text.coverText;

    const meta = (
        <p className="article-page__meta">
            <time dateTime={article.datePublished}>{formatDate(article.datePublished)}</time>
            {updated && (
                <> · {isRu ? 'обновлено' : 'оновлено'} <time dateTime={article.dateModified}>{formatDate(article.dateModified)}</time></>
            )}
        </p>
    );
    const body = (
        <div className="article-page__body">
            <CategoryTextAndFaq
                lang={lang}
                entry={{ text: text.bodyHtml, faq: text.faq, faqTitle: isRu ? 'Вопросы и ответы' : 'Питання й відповіді' }}
            />
        </div>
    );

    return (
        <>
            <SEO title={text.title} description={text.description} image={article.cover || null} />

            {article.cover ? (
                <>
                    <div className="container article-hero">
                        <nav className="breadcrumbs breadcrumbs--light">
                            {crumbs.map((c, i) => (
                                <React.Fragment key={i}>
                                    {c.path
                                        ? <Link to={c.path} className="breadcrumbs__link">{c.label}</Link>
                                        : <span className="breadcrumbs__current">{c.label}</span>}
                                    {i < crumbs.length - 1 && <span className="breadcrumbs__sep"> › </span>}
                                </React.Fragment>
                            ))}
                        </nav>
                        <div className="article-cover">
                            <img className="article-cover__img" src={article.cover} alt={text.h1} width="1200" height="630" fetchpriority="high" />
                            <div className="article-cover__shade" aria-hidden="true" />
                            <div className="article-cover__text">
                                <span className="article-cover__label">{SECTION_LABEL[section]?.[lang] || ''}</span>
                                {coverText
                                    ? <p className="article-cover__title">{withAccents(coverText)}</p>
                                    : <h1 className="article-cover__title">{text.h1}</h1>}
                                {text.excerpt && <p className="article-cover__excerpt">{shortExcerpt(text.excerpt)}</p>}
                            </div>
                        </div>
                    </div>
                    <article className="container section-sm article-page">
                        {coverText && <h1 className="article-page__h1">{text.h1}</h1>}
                        {meta}
                        {body}
                    </article>
                </>
            ) : (
                <>
                    <HeroSection title={text.h1} breadcrumbs={crumbs} className="category" />
                    <article className="container section-sm article-page">
                        {meta}
                        {body}
                    </article>
                </>
            )}
        </>
    );
}
