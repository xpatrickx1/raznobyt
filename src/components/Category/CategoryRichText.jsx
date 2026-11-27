// Тексти хвилі 1 (T-20261127-02): вступ над товарами, текст під товарами, FAQ + JSON-LD FAQPage.
// Рендеряться на сервері (пререндер) і лише на першій сторінці категорії/добірки.
import { resolveCollectionLinks } from '../../data/collections.js';

const stripTags = (html) => String(html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

// JSON усередині <script>: екранування «<», щоб текст не міг закрити тег
const safeJson = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');

export function CategoryIntro({ entry, lang }) {
    if (!entry?.intro) return null;
    return (
        <div
            className="seo-category-intro"
            dangerouslySetInnerHTML={{ __html: resolveCollectionLinks(entry.intro, lang) }}
        />
    );
}

export function CategoryTextAndFaq({ entry, lang }) {
    if (!entry) return null;
    const faq = entry.faq || [];
    const faqSchema = faq.length > 0 ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map(item => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: stripTags(resolveCollectionLinks(item.a, lang)) },
        })),
    } : null;

    return (
        <>
            {entry.text && (
                <div
                    className="seo-category-text"
                    dangerouslySetInnerHTML={{ __html: resolveCollectionLinks(entry.text, lang) }}
                />
            )}
            {faq.length > 0 && (
                <section className="seo-category-faq">
                    {entry.faqTitle && <h2>{entry.faqTitle}</h2>}
                    {faq.map((item, i) => (
                        <div key={i} className="seo-category-faq__item">
                            <h3>{item.q}</h3>
                            <p dangerouslySetInnerHTML={{ __html: resolveCollectionLinks(item.a, lang) }} />
                        </div>
                    ))}
                    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(faqSchema) }} />
                </section>
            )}
        </>
    );
}
