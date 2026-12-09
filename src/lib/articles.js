// Статті блогу й новини (SEO-ТЗ brief_web-developer_blog-news, 2026-12-06).
// Чисті функції без імпорту даних: використовуються і в React (src/data/articles-data.js),
// і в scripts/generate.js (читає src/data/articles.json напряму).
//
// Формат запису в src/data/articles.json (одна стаття = одна пара UA/RU з тим самим slug):
// {
//   "section": "blog" | "news",
//   "slug": "flizelin-chy-dubleryn",            // латиниця, цифри, дефіс; однаковий для UA і RU
//   "datePublished": "2026-12-14",             // YYYY-MM-DD
//   "dateModified": "2026-12-14",              // необов'язково; інакше = datePublished
//   "cover": "/images/blog/flizelin.webp",     // обкладинка (шлях на сайті або https-URL), необов'язково
//   "categories": ["interlinings", "shirts"],  // id категорій (categories.json) або добірок, де показати «Корисно знати»
//   "bodyFormat": "markdown",                  // "markdown" (за замовчуванням) або "html"
//   "draft": false,                            // true — не публікувати
//   "ua": { "title": "...", "h1": "...", "description": "...", "excerpt": "...", "body": "...",
//           "coverText": "Флізелін *чи* дублерин?",   // необов'язково: текст на обкладинці, *слово* — акцент
//           "faq": [{ "q": "...", "a": "..." }] },
//   "ru": { ...те самі поля... }
// }
// title — без « | Різнобит» (бренд додає компонент SEO). Запис без обов'язкових полів пропускається.
import { renderMarkdown, inlineMarkdown } from './markdown.js';

export const ARTICLE_SECTIONS = ['blog', 'news'];
export const ARTICLES_PAGE_SIZE = 10;
const LANGS = ['ua', 'ru'];
const REQUIRED_TEXT = ['title', 'h1', 'description', 'body'];

export function validateArticle(a) {
    const errors = [];
    if (!a || typeof a !== 'object') return ['not an object'];
    if (!ARTICLE_SECTIONS.includes(a.section)) errors.push('section');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug || '')) errors.push('slug');
    if (a.slug === 'page') errors.push('slug "page" is reserved');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.datePublished || '')) errors.push('datePublished');
    if (a.dateModified && !/^\d{4}-\d{2}-\d{2}$/.test(a.dateModified)) errors.push('dateModified');
    for (const l of LANGS) {
        for (const f of REQUIRED_TEXT) if (!String(a[l]?.[f] || '').trim()) errors.push(`${l}.${f}`);
    }
    return errors;
}

export function prepareArticles(raw, { onInvalid } = {}) {
    const list = Array.isArray(raw) ? raw : [];
    const seen = new Set();
    const res = [];
    for (const a of list) {
        if (a?.draft) continue;
        const errors = validateArticle(a);
        const key = `${a?.section}/${a?.slug}`;
        if (!errors.length && seen.has(key)) errors.push('duplicate slug');
        if (errors.length) { onInvalid?.(a, errors); continue; }
        seen.add(key);
        res.push({
            ...a,
            dateModified: a.dateModified && a.dateModified >= a.datePublished ? a.dateModified : a.datePublished,
            categories: Array.isArray(a.categories) ? a.categories : [],
        });
    }
    // нові зверху; за однакової дати — стабільно за slug
    return res.sort((x, y) => (y.datePublished.localeCompare(x.datePublished)) || x.slug.localeCompare(y.slug));
}

export const articlePath = (a) => `/${a.section}/${a.slug}/`;

export const getSectionArticles = (articles, section) => articles.filter(a => a.section === section);

export const findArticle = (articles, section, slug) =>
    articles.find(a => a.section === section && a.slug === slug) || null;

export const getArticlesForCategory = (articles, catId, limit = 4) =>
    articles.filter(a => a.section === 'blog' && a.categories.includes(catId)).slice(0, limit);

// Тексти статті для мови: тіло й FAQ вже в HTML
export function getArticleText(a, lang) {
    const t = a[lang] || a.ua;
    return {
        title: t.title,
        h1: t.h1,
        description: t.description,
        excerpt: t.excerpt || t.description,
        coverText: String(t.coverText || '').trim(),
        bodyHtml: a.bodyFormat === 'html' ? String(t.body) : renderMarkdown(t.body),
        faq: (Array.isArray(t.faq) ? t.faq : [])
            .filter(f => f && String(f.q || '').trim() && String(f.a || '').trim())
            .map(f => ({ q: String(f.q).trim(), a: inlineMarkdown(String(f.a).trim()) })),
    };
}

// Дата для показу: 14.12.2026 (однаково на сервері й у браузері)
export function formatDate(iso) {
    const [y, m, d] = String(iso || '').split('-');
    return y && m && d ? `${d}.${m}.${y}` : '';
}
