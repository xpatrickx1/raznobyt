import { Link } from '../../i18n/router';
import { articlePath, getArticleText, formatDate } from '../../lib/articles.js';

// Картка статті/новини у списках: заголовок, дата, анонс, посилання
export default function ArticleCard({ article, lang, readMore, headingLevel = 'h2' }) {
    const text = getArticleText(article, lang);
    const H = headingLevel;
    const path = articlePath(article);
    return (
        <article className="blog-card">
            {article.cover && (
                <Link to={path} className="blog-card__img-wrap" tabIndex={-1} aria-hidden="true">
                    <img src={article.cover} alt={text.h1} className="blog-card__img" loading="lazy" />
                </Link>
            )}
            <div className="blog-card__body">
                <div className="blog-card__meta">
                    <time className="blog-card__date" dateTime={article.datePublished}>{formatDate(article.datePublished)}</time>
                </div>
                <H className="blog-card__title">
                    <Link to={path}>{text.title}</Link>
                </H>
                <p className="blog-card__excerpt">{text.excerpt}</p>
                <Link to={path} className="blog-card__link">{readMore} →</Link>
            </div>
        </article>
    );
}
