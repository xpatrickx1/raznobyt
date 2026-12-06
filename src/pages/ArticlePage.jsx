// Сторінка статті блогу або новини: /blog/<slug>/, /news/<slug>/ (UA і /ru/).
// BlogPosting/NewsArticle і BreadcrumbList додає scripts/structured-data.js; FAQPage — CategoryTextAndFaq.
import { useParams } from 'react-router-dom';
import { useLang } from '../i18n/LangContext';
import SEO from '../components/SEO';
import HeroSection from '../components/HeroSection';
import { CategoryTextAndFaq } from '../components/Category/CategoryRichText';
import NotFound from './NotFound';
import { ARTICLES } from '../data/articles-data.js';
import { findArticle, getArticleText, formatDate } from '../lib/articles.js';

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

    return (
        <>
            <SEO title={text.title} description={text.description} image={article.cover || null} />
            <HeroSection
                title={text.h1}
                breadcrumbs={[
                    { label: t('nav.home'), path: '/' },
                    { label: t(`${section}.title`), path: `/${section}/` },
                    { label: text.h1 },
                ]}
                className="category"
            />
            <article className="container section-sm article-page">
                <p className="article-page__meta">
                    <time dateTime={article.datePublished}>{formatDate(article.datePublished)}</time>
                    {updated && (
                        <> · {isRu ? 'обновлено' : 'оновлено'} <time dateTime={article.dateModified}>{formatDate(article.dateModified)}</time></>
                    )}
                </p>
                {article.cover && (
                    <img className="article-page__cover" src={article.cover} alt={text.h1} />
                )}
                <div className="article-page__body">
                    <CategoryTextAndFaq
                        lang={lang}
                        entry={{ text: text.bodyHtml, faq: text.faq, faqTitle: isRu ? 'Вопросы и ответы' : 'Питання й відповіді' }}
                    />
                </div>
            </article>
        </>
    );
}
