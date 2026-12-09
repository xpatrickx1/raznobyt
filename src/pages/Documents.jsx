import { useLang } from '../i18n/LangContext';
import SEO from '../components/SEO';
// Документи керуються з CRM (розділ «Документи»): scripts/sync.js пише src/data/documents.json
// і завантажує файли в public/files/documents/. Формат: [{ title: {ua, ru}, documents: [{ id, title: {ua, ru}, files: [{ url, name }] }] }]
import documentsData from '../data/documents.json';

// «Протокол 2026.pdf.p7s.p7s» → «.pdf.p7s.p7s»
function fileLabel(name) {
    const lower = String(name || '').toLowerCase();
    const chain = lower.match(/((?:\.(?:pdf|docx?|xlsx?|xml))(?:\.p7s)*)$/);
    if (chain) return chain[1];
    const ext = lower.match(/\.[a-z0-9]+$/);
    return ext ? ext[0] : 'Файл';
}

export default function Documents() {
    const { lang, t } = useLang();

    // Отримання локалізованого тексту (переклад або просто рядок)
    const getText = (field) => {
        if (!field) return '';
        if (typeof field === 'object') return field[lang] || field.ua;
        return field;
    };

    return (
        <>
            <SEO
                title={t('nav.documents')}
                description={lang === 'ua' ? 'Документи та файли для завантаження' : 'Документы и файлы для скачивания'}
            />

            <section className="hero">
                <div className="hero__bg" />
                <div className="hero__pattern" />
                <div className="container">
                    <div className="hero__content fade-up fade-up-1">
                        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(32px, 5vw, 48px)', marginBottom: 24 }}>
                            {t('nav.documents')}
                        </h1>
                        <p style={{ color: 'var(--c-white)', marginBottom: 40, fontSize: 16, maxWidth: 600 }}>
                            {lang === 'ua'
                                ? 'Тут ви можете завантажити необхідні документи, щорічні звіти та повідомлення пр збори ПрАТ "Разнобитпродукт".'
                                : 'Здесь вы можете скачать необходимые документы, годовые отчеты и сообщения о собраниях ЗАО "Разнобитпродукт".'}
                        </p>
                    </div>
                </div>
            </section>
            <div className="container" style={{ padding: '60px 0', minHeight: '60vh' }}>
                {/* <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(32px, 5vw, 48px)', marginBottom: 24 }}>
                    {t('nav.documents')}
                </h1>
                <p style={{ color: 'var(--c-text-muted)', marginBottom: 40, fontSize: 16, maxWidth: 600 }}>
                    {lang === 'ua'
                        ? 'Тут ви можете завантажити необхідні документи, щорічні звіти та повідомлення пр збори ПрАТ "Разнобитпродукт".'
                        : 'Здесь вы можете скачать необходимые документы, годовые отчеты и сообщения о собраниях ЗАО "Разнобитпродукт".'}
                </p> */}

                {documentsData.map((group, groupIndex) => (
                    <div key={groupIndex} style={{ marginBottom: 48 }}>
                        {group.title && (
                            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 28, borderBottom: '2px solid var(--c-border)', paddingBottom: 12, marginBottom: 24, color: 'var(--c-text)' }}>
                                {getText(group.title)}
                            </h2>
                        )}
                        <div style={{ display: 'grid', gap: 12 }}>
                            {group.documents && group.documents.map((doc) => (
                                <div key={doc.id} className="document-card">
                                    <div className="document-card__title">
                                        {getText(doc.title)}
                                    </div>
                                    <div className='document-card__files'>
                                        {(doc.files || []).map((file, idx) => {
                                            const label = fileLabel(file.name);

                                            return (
                                                <a
                                                    key={idx}
                                                    href={file.url}
                                                    download={/\.pdf$/i.test(file.name) ? undefined : file.name}
                                                    title={file.name}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 6,
                                                        padding: '6px 12px',
                                                        background: 'var(--c-bg-alt)',
                                                        color: 'var(--c-accent)',
                                                        borderRadius: 'var(--radius-sm)',
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        textDecoration: 'none',
                                                        transition: 'all 0.2s'
                                                    }}
                                                    className="doc-mini-link"
                                                >
                                                    {label}
                                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
                                                </a>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            <style>{`
                .document-card:hover {
                    border-color: var(--c-accent) !important;
                    transform: translateY(-4px);
                    box-shadow: 0 12px 24px rgba(0,0,0,0.06);
                }
                .doc-mini-link:hover {
                    background: var(--c-accent) !important;
                    color: #fff !important;
                }
            `}</style>
        </>
    );
}
