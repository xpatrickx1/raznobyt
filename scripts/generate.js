import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname } from 'path';
import { build } from 'vite';
import crypto from 'crypto';
import { injectCriticalCss } from './inject-critical-css.mjs';
import { CATEGORY_PAGE_SIZE, getTotalPages } from '../src/lib/pagination.js';
import { COLLECTIONS, getCollectionProducts } from '../src/data/collections.js';
import { buildStructuredData, LOGO_PATH } from './structured-data.js';
import { buildRedirectsHtaccess } from './redirects.js';
import { prepareArticles, getSectionArticles, ARTICLES_PAGE_SIZE, ARTICLE_SECTIONS } from '../src/lib/articles.js';

const DOMAIN = 'https://raznobyt.com';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

async function generate() {
    console.log('Building client...');
    await build({
        build: {
            outDir: path.resolve(root, 'dist'),
            emptyOutDir: true,
        }
    });

    console.log('Building SSR bundle...');
    await build({
        build: {
            ssr: 'src/entry-server.jsx',
            outDir: path.resolve(root, 'dist-server'),
            emptyOutDir: true,
            rollupOptions: {
                output: {
                    entryFileNames: 'entry-server.js'
                }
            }
        },
        ssr: {
            noExternal: ['react-helmet-async']
        }
    });

    const template = fs.readFileSync(path.resolve(root, 'dist/index.html'), 'utf-8');

    const { render } = await import(pathToFileURL(path.resolve(root, 'dist-server/entry-server.js')).href);

    const categories = JSON.parse(fs.readFileSync(path.resolve(root, 'src/data/categories.json'), 'utf-8'));

    const products = [];
    try {
        const productsJson = fs.readFileSync(path.resolve(root, 'public/products.json'), 'utf-8');
        products.push(...JSON.parse(productsJson));
    } catch (e) {
        console.log('No public/products.json found, skipping product pages');
    }

    const pages = [
        { url: '/', component: 'Home' },
        { url: '/catalog/', component: 'Catalog' },
        { url: '/about-us/', component: 'AboutUs' },
        { url: '/contacts/', component: 'Contacts' },
        { url: '/documents/', component: 'Documents' },
        { url: '/delivery/', component: 'Delivery' },
        { url: '/blog/', component: 'Blog' },
        { url: '/news/', component: 'News' },
        { url: '/404/', component: 'NotFound' },
    ];

    for (const cat of categories) {
        pages.push({ url: `/catalog/${cat.slug}/`, component: 'CategoryPage', props: { slug: cat.slug } });
    }

    // Сторінки-добірки (T-20261127-02): /catalog/<slug>/ з посиланнями на наявні картки; адреси — src/data/collections.js
    for (const col of COLLECTIONS) {
        if (categories.some(c => c.slug === col.slug)) throw new Error(`Collection slug clashes with category: ${col.slug}`);
        pages.push({ url: `/catalog/${col.slug}/`, component: 'CategoryPage', props: { slug: col.slug } });
    }

    // Сторінки пагінації категорій /catalog/<slug>/page/<N>/ (N ≥ 2) — окремі статичні файли
    // catalog/<slug>/page/<N>/index.html (SEO-ТЗ brief_web-developer_pagination-static). У sitemap не потрапляють.
    for (const cat of categories) {
        const count = products.filter(p => p.category === cat.id).length;
        const totalPages = getTotalPages(count, CATEGORY_PAGE_SIZE);
        for (let n = 2; n <= totalPages; n++) {
            pages.push({
                url: `/catalog/${cat.slug}/page/${n}/`,
                component: 'CategoryPage',
                props: { slug: cat.slug, page: n },
                paginated: true,
            });
        }
    }
    for (const col of COLLECTIONS) {
        const totalPages = getTotalPages(getCollectionProducts(col, products).length, CATEGORY_PAGE_SIZE);
        for (let n = 2; n <= totalPages; n++) {
            pages.push({
                url: `/catalog/${col.slug}/page/${n}/`,
                component: 'CategoryPage',
                props: { slug: col.slug, page: n },
                paginated: true,
            });
        }
    }

    // Блог і новини (SEO-ТЗ blog-news): дані — src/data/articles.json
    const articles = prepareArticles(
        JSON.parse(fs.readFileSync(path.resolve(root, 'src/data/articles.json'), 'utf-8')),
        { onInvalid: (a, errors) => console.warn(`⚠ Article skipped (${a?.section}/${a?.slug}): ${errors.join(', ')}`) },
    );
    for (const section of ARTICLE_SECTIONS) {
        const list = getSectionArticles(articles, section);
        // Порожній розділ — noindex, follow і поза sitemap; з першою публікацією — у sitemap
        const listPage = pages.find(p => p.url === `/${section}/`);
        if (list.length === 0) listPage.noindex = true;
        const totalPages = getTotalPages(list.length, ARTICLES_PAGE_SIZE);
        for (let n = 2; n <= totalPages; n++) {
            pages.push({ url: `/${section}/page/${n}/`, component: listPage.component, props: { page: n }, paginated: true });
        }
        for (const a of list) {
            pages.push({
                url: `/${section}/${a.slug}/`,
                component: 'ArticlePage',
                props: { section, slug: a.slug, article: a },
                lastmodDate: a.dateModified,
            });
        }
    }
    console.log(`Articles: ${articles.length}`);

    for (const prod of products) {
        const cat = categories.find(c => c.id === prod.category);
        const catSlug = cat ? cat.slug : 'unknown';
        pages.push({ url: `/catalog/${catSlug}/${prod.slug}/`, component: 'ProductPage', props: { slug: prod.slug, initialProduct: prod } });
    }

    // RU-версія кожної сторінки під /ru/... (404 лишається одна — UA)
    const ruPages = pages
        .filter(p => p.url !== '/404/')
        .map(p => ({
            ...p,
            url: p.url === '/' ? '/ru/' : `/ru${p.url}`,
            lang: 'ru',
            baseUrl: p.url,
        }));
    pages.forEach(p => { p.lang = 'ua'; p.baseUrl = p.url; });
    pages.push(...ruPages);

    console.log(`Pre-rendering ${pages.length} pages...`);

    // Хеш значущого вмісту сторінки для <lastmod> (SEO-ТЗ brief_web-developer_sitemap-lastmod)
    const contentHashes = new Map();

    for (const page of pages) {
        const { url, component, props = {} } = page;

        try {
            const { appHtml, helmet } = await render(url, component, props);

            contentHashes.set(url, hashSignificantContent(appHtml, helmet));

            let html = template.replace('<!--app-html-->', appHtml);

            if (helmet) {
                const htmlAttrs = helmet.htmlAttributes.toString();
                if (htmlAttrs) {
                    html = html.replace(/<html[^>]*>/, `<html ${htmlAttrs}>`);
                }
                const helmetTitle = helmet.title.toString();
                const helmetMeta = helmet.meta.toString();
                const helmetLink = helmet.link.toString();
                const hasValidTitle = helmetTitle && !helmetTitle.includes('><');
                const titleToInsert = hasValidTitle ? helmetTitle : '<title>Різнобит Textile Group</title>';

                html = html.replace(
                    '<title>Різнобит Textile Group</title>',
                    `${titleToInsert}
            ${helmetMeta}
            ${helmetLink}`
                );
            }

            // JSON-LD: Organization/WebSite (головна), BreadcrumbList, Product (SEO-ТЗ structured-data)
            const ldJson = buildStructuredData({ page, appHtml, domain: DOMAIN });
            if (ldJson) html = html.replace('</head>', `    ${ldJson}\n</head>`);

            let targetDir = path.join(root, 'dist');
            if (url !== '/') {
                targetDir = path.join(root, 'dist', url.endsWith('/') ? url.slice(0, -1) : url);
            }

            if (!fs.existsSync(targetDir)) {
                fs.mkdirSync(targetDir, { recursive: true });
            }

            fs.writeFileSync(path.join(targetDir, 'index.html'), html);
            console.log(`✓ Rendered ${url}`);
        } catch (e) {
            console.error(`X Error rendering ${url}:`, e.message);
            if (e.stack) console.error(e.stack);
        }
    }

    // Inject LCP preload for hero image into home page only
    try {
        const imagesDir = path.resolve(root, 'dist/assets/images');
        const imageFiles = fs.readdirSync(imagesDir);
        const heroImage = imageFiles.find(f => f.startsWith('slide1-') && f.endsWith('.webp'));
        if (heroImage) for (const homeFile of ['dist/index.html', 'dist/ru/index.html']) {
            const homeHtmlPath = path.join(root, homeFile);
            let homeHtml = fs.readFileSync(homeHtmlPath, 'utf-8');
            const preloadTag = `<link rel="preload" as="image" href="/assets/images/${heroImage}" fetchpriority="high">`;
            if (!homeHtml.includes('rel="preload" as="image" href="/assets/images/slide1')) {
                homeHtml = homeHtml.replace('</head>', `  ${preloadTag}\n</head>`);
                fs.writeFileSync(homeHtmlPath, homeHtml);
                console.log(`✓ LCP preload injected: ${heroImage} → ${homeFile}`);
            }
        }
        if (!heroImage) {
            console.warn('⚠ Hero image not found in dist/assets/images, skipping LCP preload');
        }
    } catch (e) {
        console.error('X Error injecting LCP preload:', e.message);
    }

    console.log('Injecting critical CSS into all pages...');
    await injectCriticalCss();

    // Сторінки sitemap: без 404, пагінації /page/N/ і карток без категорії (/catalog/unknown/)
    const sitemapPages = pages
        .filter(page => page.url !== '/404/' && !page.paginated && !page.noindex && !page.url.includes('/catalog/unknown/'));

    // <lastmod>: дата лишається, доки хеш значущого вмісту сторінки не змінився.
    // Реєстр lastmod-manifest.json лежить у корені проєкту (не в dist/, на сайт не потрапляє);
    // у GitHub Actions зберігається між збірками через actions/cache (див. deploy.yml).
    const buildTime = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    const manifestPath = path.join(root, 'lastmod-manifest.json');
    let prevManifest = {};
    try {
        prevManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) || {};
    } catch {
        console.log('No lastmod-manifest.json found, all pages get the build time');
    }
    const lastmodManifest = {};
    for (const page of sitemapPages) {
        const hash = contentHashes.get(page.url);
        if (!hash) continue;
        const prev = prevManifest[page.url];
        const keepPrev = prev && prev.hash === hash
            && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+00:00$/.test(prev.lastmod)
            && prev.lastmod <= buildTime;
        // Статті: lastmod = dateModified із даних статті
        const lastmod = page.lastmodDate ? `${page.lastmodDate}T00:00:00+00:00` : (keepPrev ? prev.lastmod : buildTime);
        lastmodManifest[page.url] = { hash, lastmod };
    }
    fs.writeFileSync(manifestPath, JSON.stringify(lastmodManifest, null, 1));
    console.log('✓ Updated lastmod-manifest.json');

    // Generate sitemap.xml (з hreflang-альтернативами UA/RU)
    const ruBaseUrls = new Set(ruPages.map(p => p.baseUrl));
    const urlsXml = sitemapPages
        .map(page => {
            const isHome = page.baseUrl === '/';
            const alternates = ruBaseUrls.has(page.baseUrl) ? `
    <xhtml:link rel="alternate" hreflang="uk" href="${DOMAIN}${page.baseUrl}"/>
    <xhtml:link rel="alternate" hreflang="ru" href="${DOMAIN}${page.baseUrl === '/' ? '/ru/' : `/ru${page.baseUrl}`}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${DOMAIN}${page.baseUrl}"/>` : '';
            return `
  <url>
    <loc>${DOMAIN}${page.url}</loc>
    <lastmod>${lastmodManifest[page.url]?.lastmod || buildTime}</lastmod>${alternates}
    <changefreq>${isHome ? 'daily' : 'weekly'}</changefreq>
    <priority>${isHome ? '1.0' : '0.8'}</priority>
  </url>`;
        }).join('');

    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlsXml}
</urlset>`;

    fs.writeFileSync(path.join(root, 'dist', 'sitemap.xml'), sitemap);
    console.log('✓ Generated sitemap.xml');

    // Generate robots.txt
    const robots = `User-agent: *
Allow: /
Disallow: /404/

Sitemap: ${DOMAIN}/sitemap.xml
`;
    fs.writeFileSync(path.join(root, 'dist', 'robots.txt'), robots);
    console.log('✓ Generated robots.txt');

    // Логотип для розмітки Organization (стабільна адреса без хешу)
    fs.copyFileSync(path.resolve(root, 'src/assets/images/logo.png'), path.join(root, 'dist', LOGO_PATH.slice(1)));
    console.log(`✓ Copied logo → ${LOGO_PATH}`);

    // 301-переадресації старих адрес (SEO-ТЗ brief_web-developer_404-redirects): dist/.htaccess
    fs.writeFileSync(path.join(root, 'dist', '.htaccess'), buildRedirectsHtaccess(DOMAIN));
    console.log('✓ Generated .htaccess (301 redirects)');

    fs.rmSync(path.resolve(root, 'dist-server'), { recursive: true, force: true });
    console.log('SSG complete!');
}

// Прибирає з HTML елемент, що починається з позиції start, разом із вкладеними однойменними тегами
function removeElementAt(html, start) {
    const tag = html.slice(start + 1).match(/^[a-zA-Z0-9]+/)[0];
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g');
    re.lastIndex = start;
    let depth = 0;
    let m;
    while ((m = re.exec(html))) {
        if (m[1]) depth--;
        else if (!m[0].endsWith('/>')) depth++;
        if (depth === 0) return html.slice(0, start) + html.slice(re.lastIndex);
    }
    return html.slice(0, start);
}

// Значущий вміст: title, description і <main> без шапки, меню, футера, <script>/<style>
// та блоків із data-lastmod-ignore («Схожі товари»); нормалізація пробілів, хешів збірки й ?v=
function hashSignificantContent(appHtml, helmet) {
    let main = String(appHtml || '');
    const mainStart = main.indexOf('<main');
    const mainEnd = main.lastIndexOf('</main>');
    if (mainStart !== -1 && mainEnd !== -1) main = main.slice(mainStart, mainEnd);

    let idx;
    while ((idx = main.indexOf('data-lastmod-ignore')) !== -1) {
        const start = main.lastIndexOf('<', idx);
        main = removeElementAt(main, start);
    }

    main = main
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/([?&])v=\d+/g, '$1')
        .replace(/-[A-Za-z0-9_-]{8}(\.(?:js|css|webp|png|jpe?g|svg|gif|avif|woff2?|pdf|p7s|docx?|xml))/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();

    const title = helmet ? helmet.title.toString() : '';
    const descMatch = helmet ? helmet.meta.toString().match(/<meta[^>]*name="description"[^>]*>/) : null;

    return crypto.createHash('sha256')
        .update(title.replace(/\s+/g, ' ').trim())
        .update('\n')
        .update(descMatch ? descMatch[0] : '')
        .update('\n')
        .update(main)
        .digest('hex');
}

generate().catch(console.error);
