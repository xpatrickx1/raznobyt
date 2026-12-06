// Структурована розмітка JSON-LD при пререндері (SEO-ТЗ brief_web-developer_structured-data, 2026-12-06).
// Organization + WebSite — лише на головній (UA/RU); BreadcrumbList — на сторінках з видимими крихтами
// (беруться з уже відрендереного HTML, тож збігаються з тим, що бачить людина); Product — на картках товарів.
// offers (ціна/наявність) НЕ виводиться: рішення CEO 06.12 — ціни на сайті не показуємо.
// FAQPage на категоріях генерує React-компонент (CategoryRichText) — тут не чіпається.
import { formatComposition } from '../src/data/compositions.js';
import { getArticleText } from '../src/lib/articles.js';

export const LOGO_PATH = '/logo.png'; // копіюється з src/assets/images/logo.png у dist при збірці

// Контакти — ті самі, що виводяться на сайті (шапка, футер, «Контакти»)
const CONTACT = {
    telephone: '+380445070680',
    email: 'raznooffice@ukr.net',
    streetAddress: { ua: 'вул. Лугова, 9С', ru: 'вул. Лугова, 9С' },
};

const decode = (s) => String(s || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const script = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

// Абсолютний https-URL файлу сайту (дані товарів містять http://raznobyt.com/... і пробіли в іменах)
const absUrl = (domain, src) => {
    const p = String(src || '').replace(/^https?:\/\/(www\.)?raznobyt\.com/i, '');
    if (/^https?:\/\//i.test(p)) return null; // сторонні зображення не виводимо
    return domain + encodeURI(p.startsWith('/') ? p : `/${p}`);
};

// Видимі хлібні крихти з HTML сторінки: <nav class="breadcrumbs ...">…</nav>
export function parseBreadcrumbs(appHtml) {
    const m = String(appHtml).match(/<nav class="breadcrumbs[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
    if (!m) return null;
    const items = [];
    const re = /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>|<span class="breadcrumbs__current"[^>]*>([\s\S]*?)<\/span>/g;
    let x;
    while ((x = re.exec(m[1]))) {
        if (x[1] !== undefined) items.push({ name: decode(x[2]), path: x[1] });
        else items.push({ name: decode(x[3]), path: null });
    }
    // Зламані крихти (напр. товари без категорії: /catalog/undefined/, порожня назва) — розмітку не виводимо
    if (items.some(it => !it.name || (it.path && /undefined|null/.test(it.path)))) return null;
    return items.length >= 2 ? items : null;
}

function breadcrumbList(items, domain, pageUrl) {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((it, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: it.name,
            item: domain + (it.path || pageUrl),
        })),
    };
}

function organization(domain, lang) {
    return {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': `${domain}/#organization`,
        name: 'Різнобит',
        legalName: 'ПрАТ Разнобитпродукт',
        url: `${domain}/`,
        logo: domain + LOGO_PATH,
        contactPoint: [{
            '@type': 'ContactPoint',
            contactType: 'sales',
            telephone: CONTACT.telephone,
            email: CONTACT.email,
            areaServed: 'UA',
            availableLanguage: ['uk', 'ru'],
        }],
        address: {
            '@type': 'PostalAddress',
            streetAddress: CONTACT.streetAddress[lang] || CONTACT.streetAddress.ua,
            addressLocality: 'Київ',
            addressCountry: 'UA',
        },
    };
}

function website(domain, lang) {
    return {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        '@id': `${domain}${lang === 'ru' ? '/ru/' : '/'}#website`,
        url: `${domain}${lang === 'ru' ? '/ru/' : '/'}`,
        name: 'Різнобит',
        inLanguage: lang === 'ru' ? 'ru' : 'uk',
        publisher: { '@id': `${domain}/#organization` },
    };
}

function product(prod, appHtml, domain, pageUrl, lang) {
    const h1 = String(appHtml).match(/<h1 class="product-title-main"[^>]*>([\s\S]*?)<\/h1>/);
    const name = h1 ? decode(h1[1]) : '';
    if (!name) return null;
    const descM = String(appHtml).match(/<p class="product-desc"[^>]*>([\s\S]*?)<\/p>/);
    const description = descM ? decode(descM[1]) : '';
    const images = (prod.images || []).map(src => absUrl(domain, src)).filter(Boolean);
    const sku = name.replace(/^(Тканина|Ткань)\s+/i, '').trim();
    const material = formatComposition(prod.attributes?.composition, lang);
    const density = parseFloat(String(prod.attributes?.density ?? '').replace(',', '.'));

    const data = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        '@id': `${domain}${pageUrl}#product`,
        name,
        url: domain + pageUrl,
        sku,
    };
    if (images.length) data.image = images;
    if (description) data.description = description;
    if (material) data.material = material;
    if (Number.isFinite(density) && density > 0) {
        data.weight = { '@type': 'QuantitativeValue', value: density, unitText: 'г/м²' };
    }
    // brand: у даних товарів поля бренду немає → не виводиться (ТЗ: «інакше не виводити»)
    return data;
}

// BlogPosting (блог) / NewsArticle (новини) — SEO-ТЗ blog-news, Б.4
function article(a, appHtml, domain, pageUrl, lang) {
    const text = getArticleText(a, lang);
    const h1 = String(appHtml).match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
    const data = {
        '@context': 'https://schema.org',
        '@type': a.section === 'news' ? 'NewsArticle' : 'BlogPosting',
        '@id': `${domain}${pageUrl}#article`,
        headline: h1 ? decode(h1[1]) : text.h1,
        description: text.description,
        datePublished: a.datePublished,
        dateModified: a.dateModified,
        inLanguage: lang === 'ru' ? 'ru' : 'uk',
        author: { '@id': `${domain}/#organization` },
        publisher: { '@id': `${domain}/#organization` },
        mainEntityOfPage: { '@type': 'WebPage', '@id': domain + pageUrl },
    };
    const img = a.cover ? (/^https?:\/\//i.test(a.cover) ? a.cover : absUrl(domain, a.cover)) : null;
    if (img) data.image = [img];
    return data;
}

// Повертає рядок із <script type="application/ld+json"> для сторінки (або '')
export function buildStructuredData({ page, appHtml, domain }) {
    const { url, component, props = {}, lang } = page;
    const blocks = [];
    if (component === 'NotFound') return '';
    if (component === 'Home') {
        blocks.push(organization(domain, lang), website(domain, lang));
    } else {
        const crumbs = parseBreadcrumbs(appHtml);
        if (crumbs) blocks.push(breadcrumbList(crumbs, domain, url));
    }
    if (component === 'ArticlePage' && props.article) {
        blocks.push(article(props.article, appHtml, domain, url, lang));
    }
    if (component === 'ProductPage' && props.initialProduct) {
        const p = product(props.initialProduct, appHtml, domain, url, lang);
        if (p) blocks.push(p);
    }
    return blocks.map(script).join('\n    ');
}
