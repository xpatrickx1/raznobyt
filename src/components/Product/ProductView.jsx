import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from '../../i18n/router';
import { useLang } from '../../i18n/LangContext';
import SEO from '../SEO/index';
import ProductCard from '../ProductCard';
import categories from '../../data/categories.json';
import { formatComposition } from '../../data/compositions.js';
import { getProductImage } from '../../assets/utils/imageLoader.js';
import placeholder from '../../assets/images/placeholder.svg';
import phoneIcon from '@/assets/images/icons/phone.svg';
import pdfIcon from '@/assets/images/icons/pdficon.svg';
import { getProductImageVariant } from '@/utils/productImageVariants';
import { formatPhone, isValidPhone, setCursorPosition } from '../../assets/utils/phone-mask.js';
import useContactForm from '../../hooks/useContactForm';

export default function ProductView({ product, related = [] }) {
    const { lang, t } = useLang();
    const [activeImg, setActiveImg] = useState(0);
    const [phone, setPhone] = useState('');
    const [sent, setSent] = useState(false);
    const [imageUrls, setImageUrls] = useState([]);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    const {
        submitForm,
        status,
        sending
    } = useContactForm();

    const viewportRef = useRef(null);
    const thumbEls = useRef([]);

    useEffect(() => {
        setActiveImg(0);
        const loadImages = async () => {
            const urls = (product.images?.length > 0 ? product.images : [])
                .map(img => getProductImage(img));
            setImageUrls(await Promise.all(urls));
        };
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        loadImages();
    }, [product]);

    const checkScroll = useCallback(() => {
        const v = viewportRef.current;
        if (!v) return;
        setCanScrollLeft(v.scrollLeft > 1);
        setCanScrollRight(v.scrollLeft < v.scrollWidth - v.clientWidth - 1);
    }, []);

    useEffect(() => {
        // Перевіряємо стрілки після завантаження зображень
        const timer = setTimeout(checkScroll, 50);
        return () => clearTimeout(timer);
    }, [imageUrls, checkScroll]);

    const cat = categories.find(c => c.id === product.category);

    const handleSend = async (e) => {
        e.preventDefault();

        if (!isValidPhone(phone)) return;

        const success = await submitForm({
            phone,
            name: 'Заявка з картки товару',
            message: 'Клієнт хоче замовити товар',
            product: product.title
        });

        if (success) {
            setSent(true);
            setPhone('');
        }
    };

    const THUMB_STEP = 82;

    const scrollThumbIntoView = useCallback((idx) => {
        const v = viewportRef.current;
        const el = thumbEls.current[idx];
        if (!v || !el) return;
        const thumbLeft = el.offsetLeft;
        const thumbRight = thumbLeft + el.offsetWidth;
        const vLeft = v.scrollLeft;
        const vRight = vLeft + v.clientWidth;
        if (thumbLeft < vLeft) {
            v.scrollTo({ left: thumbLeft, behavior: 'smooth' });
        } else if (thumbRight > vRight) {
            v.scrollTo({ left: thumbRight - v.clientWidth, behavior: 'smooth' });
        }
        setTimeout(checkScroll, 320);
    }, [checkScroll]);

    const prevThumbs = () => {
        viewportRef.current?.scrollBy({ left: -THUMB_STEP, behavior: 'smooth' });
        setTimeout(checkScroll, 320);
    };
    const nextThumbs = () => {
        viewportRef.current?.scrollBy({ left: THUMB_STEP, behavior: 'smooth' });
        setTimeout(checkScroll, 320);
    };

    const handleColorClick = (colorImage) => {
        const idx = (product.images || []).indexOf(colorImage);
        if (idx === -1) return;
        setActiveImg(idx);
        scrollThumbIntoView(idx);
    };

    const colors = product?.attributes?.colors || [];
    const colorName = (c) => typeof c === 'string' ? c : (c.color ?? '');
    // Колір, якого немає в наявності (з CRM): показуємо, але з позначкою.
    const isOutOfStock = (c) => typeof c === 'object' && c?.inStock === false;
    const outOfStockLabel = lang === 'ru' ? 'нет в наличии' : 'немає в наявності';

    const productTitle = (typeof product?.title === 'object'
        ? (product.title?.[lang] || product.title?.ua || product.title?.ru)
        : product?.title) || '';

    const fabricArticle = productTitle
        ? productTitle.replace(/^(Тканина|Ткань)\s+/i, '')
        : '';

    const activeImagePath = (product?.images || [])[activeImg] || '';
    // Назва кольору — з даних каталогу; ім'я файлу фото лише як запасний варіант.
    const activeColor = colors.find((c) => typeof c === 'object' && c.image === activeImagePath);
    const colorCode = activeColor
        ? colorName(activeColor)
        : (activeImagePath ? activeImagePath.split('/').pop().replace(/\.[^.]+$/, '') : '');

    const densityVal = product?.attributes?.density
        ? (String(product.attributes.density).includes('г/м')
            ? String(product.attributes.density)
            : `${product.attributes.density} г/м.кв`)
        : '';

    const widthVal = product?.attributes?.width
        ? (String(product.attributes.width).includes('см')
            ? String(product.attributes.width)
            : `${product.attributes.width} см`)
        : '';

    const rawDesc = (typeof product?.description === 'object'
        ? (product.description?.[lang] || product.description?.ua || product.description?.ru)
        : product?.description) || '';

    const catName = cat?.title?.[lang] || cat?.title?.ua || '';
    const compStr = formatComposition(product?.attributes?.composition, lang);
    // SEO-ТЗ T-20261119-01, завдання 3: title і description карток за шаблоном (H1 не змінюється)
    const isRu = lang === 'ru';
    const seoComp = compStr.replace(/ /g, ' ');
    const seoDensity = String(product?.attributes?.density ?? '').replace(/\s*г\/м.*$/i, '').trim();
    const seoWidth = String(product?.attributes?.width ?? '').replace(/\s*см\.?$/i, '').trim();
    const fabricWord = isRu ? 'Ткань' : 'Тканина';
    const seoArticle = fabricArticle.replace(/\s+/g, ' ').trim();
    const densityPart = seoDensity ? `${seoDensity} г/м²` : '';

    let seoTitle = `${fabricWord} ${seoArticle}`;
    if (seoComp && densityPart) seoTitle += ` — ${seoComp}, ${densityPart}`;
    else if (seoComp) seoTitle += ` — ${seoComp}`;
    else if (densityPart) seoTitle += `, ${densityPart}`;
    // 70 символів разом із « | Різнобит» — інакше варіант без складу (з категорією);
    // якщо й він задовгий (довгий артикул) — без категорії
    const fitsTitle = (str) => `${str} | Різнобит`.length <= 70;
    if (!fitsTitle(seoTitle)) {
        const shortTitle = [`${fabricWord} ${seoArticle}`, densityPart].filter(Boolean).join(', ');
        seoTitle = catName && fitsTitle(`${shortTitle} — ${catName}`) ? `${shortTitle} — ${catName}` : shortTitle;
    }

    const truncateWords = (text, max) => {
        if (text.length <= max) return text;
        const cut = text.slice(0, max + 1);
        const lastSpace = cut.lastIndexOf(' ');
        return cut.slice(0, lastSpace > 0 ? lastSpace : max).replace(/[\s,;:—–-]+$/, '');
    };

    const baseDesc = rawDesc.trim();
    let seoDescription = baseDesc;
    if (baseDesc.length < 70) {
        const lead = (baseDesc || `${fabricWord} ${seoArticle}`).replace(/[.\s]+$/, '');
        const specs = [
            seoComp && `${isRu ? 'Состав' : 'Склад'}: ${seoComp}`,
            densityPart && `${isRu ? 'плотность' : 'щільність'} ${densityPart}`,
            seoWidth && `ширина ${seoWidth} см`,
        ].filter(Boolean);
        const specsStr = specs.length
            ? `${specs[0].charAt(0).toUpperCase()}${specs[0].slice(1)}${specs.length > 1 ? `, ${specs.slice(1).join(', ')}` : ''}. `
            : '';
        const usp = isRu
            ? 'Склад в Киеве, от 1 м, образцы, доставка по Украине.'
            : 'Склад у Києві, від 1 м, зразки, доставка по Україні.';
        seoDescription = `${lead}. ${specsStr}${usp}`;
    }
    seoDescription = truncateWords(seoDescription, 160);

    const productSubcats = Array.isArray(product.subcat)
        ? product.subcat
        : (typeof product.subcat === 'string'
            ? product.subcat.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
            : []);

    const subcatValue = productSubcats
        .map(sc => t(`subcategories.${sc}`) || sc)
        .join(', ');

    const subcatLabel = productSubcats.length > 1
        ? (t('catalog.subcategories') || 'Підкатегорії')
        : (t('catalog.subcategory') || 'Підкатегорія');

    const attrs = [
        ...(productSubcats.length > 0 ? [{ label: subcatLabel, value: subcatValue }] : []),
        { label: t('product.composition'), value: formatComposition(product.attributes.composition, lang) },
        densityVal.length > 0 && { label: t('product.density'), value: densityVal },
        widthVal.length > 0 && { label: t('product.width'), value: widthVal },
        ...(colors.length > 0 ? [{
            label: t('product.color'), value: (
                <span className="color-thumbs-row">
                    {colors.map((c, idx) => (
                        c.image ? (
                            <span
                                key={idx}
                                className={`color-thumb-wrap${c.image === activeImagePath ? ' active' : ''}${isOutOfStock(c) ? ' color-thumb-wrap--out' : ''}`}
                                data-tooltip={isOutOfStock(c) ? `${colorName(c)} — ${outOfStockLabel}` : colorName(c)}
                            >
                                <img
                                    src={getProductImage(c.image)}
                                    alt={colorName(c)}
                                    className="color-thumb-img"
                                    loading="lazy"
                                    style={{ cursor: 'pointer' }}
                                    onClick={() => handleColorClick(c.image)}
                                    onError={(e) => {
                                        const img = e.currentTarget;
                                        img.onerror = null;
                                        img.src = placeholder;
                                    }}
                                />
                            </span>
                        ) : (
                            <span key={idx} className="color-text-wrap" style={{ marginRight: '6px' }}>
                                {colorName(c)}{isOutOfStock(c) ? ` (${outOfStockLabel})` : ''}{idx < colors.length - 1 ? ',' : ''}
                            </span>
                        )
                    ))}

                </span>
            )
        }] : []),
        product.attributes.fabricType && { label: t('product.fabricType'), value: t(`fabricTypes.${product.attributes.fabricType}`) },
    ];

    const handlePhoneChange = (e) => {
        const input = e.target;
        const formatted = formatPhone(input.value);
        setPhone(formatted);
        input.setCustomValidity('');
        setCursorPosition(input, formatted.length);
    };

    const handlePhoneBlur = (e) => {
        const input = e.target;
        if (phone && !isValidPhone(phone)) {
            input.setCustomValidity(phoneErrorMessage);
        } else {
            input.setCustomValidity('');
        }
    };

    return (
        <>
            <SEO
                title={seoTitle}
                description={seoDescription}
            />

            <div className="product-page">
                <div className="container">

                    <div className="product-header">
                        <nav className="breadcrumbs fade-up fade-up-1">
                            <Link to='/' className="breadcrumbs__link">{t('nav.home')}</Link>
                            <span className="breadcrumbs__sep"> › </span>
                            <Link to='/catalog/' className="breadcrumbs__link">{t('catalog.title')}</Link>
                            <span className="breadcrumbs__sep"> › </span>
                            <Link to={`/catalog/${cat?.slug}/`} className="breadcrumbs__link">{catName}</Link>
                            <span className="breadcrumbs__sep"> › </span>
                            <span className="breadcrumbs__current">{productTitle}</span>
                        </nav>
                    </div>

                    <div className="product-grid">
                        {/* Images */}
                        <div className="product-images fade-up fade-up-1">

                            {imageUrls.length > 0 ? (
                                <picture key={`${product.id || ''}-${activeImg}`}>
                                    <source
                                        media="(min-width: 768px)"
                                        srcSet={imageUrls[activeImg]}
                                    />

                                    <img
                                        src={
                                            getProductImageVariant(
                                                imageUrls[activeImg],
                                                'mobile'
                                            ) || imageUrls[activeImg]
                                        }
                                        alt={product.title[lang]}
                                        className="product-main-img"
                                        loading="lazy"
                                        onError={(e) => {
                                            const img = e.currentTarget;
                                            const originalUrl = imageUrls[activeImg];
                                            if (!originalUrl) return;

                                            const originalAbsoluteUrl = new URL(
                                                originalUrl,
                                                window.location.href
                                            ).href;

                                            const picture = img.closest('picture');
                                            const source = picture?.querySelector('source');
                                            const isDesktop = typeof window !== 'undefined' && window.matchMedia
                                                ? window.matchMedia('(min-width: 768px)').matches
                                                : false;

                                            // Якщо це мобільна версія і оригінал ще не пробували — пробуємо оригінал
                                            if (
                                                !isDesktop
                                                && img.dataset.fallback !== 'original'
                                                && img.src !== originalAbsoluteUrl
                                            ) {
                                                img.dataset.fallback = 'original';
                                                img.src = originalUrl;
                                            } else {
                                                // Якщо оригінал зламався або ми на десктопі (де source вже був оригіналом) — показуємо placeholder
                                                img.onerror = null;
                                                if (source) {
                                                    source.srcset = placeholder;
                                                }
                                                img.src = placeholder;
                                            }
                                        }}
                                    />
                                </picture>
                            ) : (
                                <div className="product-main-img image-fallback">
                                    <img
                                        src={placeholder}
                                        alt="Placeholder"
                                        className="image-fallback__inner"
                                        loading="lazy"
                                    />
                                </div>
                            )}

                            {imageUrls.length > 1 && (
                                <div
                                    className="product-thumbs-slider"
                                    style={{ gap: canScrollLeft ? '' : '0px' }}
                                >
                                    <button
                                        className="thumbs-arrow thumbs-arrow--prev"
                                        onClick={prevThumbs}
                                        aria-label="Попередні"
                                        style={{
                                            visibility: canScrollLeft ? 'visible' : 'hidden',
                                            width: canScrollLeft ? '' : '0px',
                                        }}
                                    >
                                        ‹
                                    </button>

                                    <div
                                        className="product-thumbs-viewport"
                                        ref={viewportRef}
                                        onScroll={checkScroll}
                                    >
                                        <div className="product-thumbs">
                                            {imageUrls.map((img, i) => (
                                                <img
                                                    key={i}
                                                    ref={(el) => {
                                                        thumbEls.current[i] = el;
                                                    }}
                                                    src={
                                                        getProductImageVariant(img, 'thumb')
                                                        || img
                                                    }
                                                    alt=""
                                                    className={`product-thumb ${activeImg === i ? 'active' : ''
                                                        }`}
                                                    onClick={() => {
                                                        setActiveImg(i);
                                                        scrollThumbIntoView(i);
                                                    }}
                                                    loading="lazy"
                                                    onError={(e) => {
                                                        const image = e.currentTarget;

                                                        if (
                                                            image.dataset.fallback !== 'original'
                                                            && image.src !== new URL(img, window.location.href).href
                                                        ) {
                                                            image.dataset.fallback = 'original';
                                                            image.src = img;
                                                        } else {
                                                            image.onerror = null;
                                                            image.src = placeholder;
                                                        }
                                                    }}
                                                />
                                            ))}
                                        </div>
                                    </div>

                                    <button
                                        className="thumbs-arrow thumbs-arrow--next"
                                        onClick={nextThumbs}
                                        aria-label="Наступні"
                                        style={{
                                            visibility: canScrollRight ? 'visible' : 'hidden',
                                        }}
                                    >
                                        ›
                                    </button>
                                </div>
                            )}

                        </div>

                        {/* Info */}
                        <div className="product-info">
                            <div className="product-title-wrap hero__content fade-up fade-up-2">
                                <h1 className="product-title-main">{productTitle}</h1>
                            </div>

                            <div className="product-details-wrap">
                                {fabricArticle && (
                                    <p style={{ fontSize: 13, color: 'var(--c-text-muted)', marginBottom: 4 }}>
                                        {lang === 'ua' ? 'Артикул' : 'Артикул'}:{' '}
                                        <strong style={{ color: 'var(--c-text)', letterSpacing: '0.04em' }}>{fabricArticle}</strong>
                                    </p>
                                )}
                                {colorCode && (
                                    <p style={{ fontSize: 13, color: 'var(--c-text-muted)', marginBottom: 14 }}>
                                        {lang === 'ua' ? 'Колір' : 'Цвет'}:{' '}
                                        <strong style={{ color: 'var(--c-text)', letterSpacing: '0.04em' }}>{colorCode}</strong>
                                        {activeColor && isOutOfStock(activeColor) && (
                                            <span className="color-out-note"> — {outOfStockLabel}</span>
                                        )}
                                    </p>
                                )}

                                <p style={{ fontSize: 12, color: 'var(--c-text-muted)', lineHeight: 1.6, margin: '16px 0' }}>
                                    {lang === 'ua'
                                        ? 'Наявність та кількість уточнюйте у менеджера.'
                                        : 'Наличие и количество уточняйте у менеджера.'}
                                </p>

                                <p className="product-desc">{rawDesc || seoDescription}</p>


                                <h3 style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--c-text-muted)', marginBottom: 12 }}>
                                    {t('product.characteristics')}
                                </h3>
                                <table className="product-attrs-table">
                                    <tbody>
                                        {attrs.map((a, i) => (
                                            a.label ? <tr key={i}>
                                                <th>{a.label}</th>
                                                <td>{a.value}</td>
                                            </tr> : null
                                        ))}
                                    </tbody>
                                </table>

                                <p style={{ fontSize: 14, color: 'var(--c-text)', lineHeight: 1.6, margin: '24px 0' }}>
                                    {lang === 'ua'
                                        ? 'Будь ласка, зверніть увагу: відтінок тканини на екрані може відрізнятися від реального кольору через індивідуальні налаштування вашого монітора чи смартфона. Колір на фото є ознайомлювальним.'
                                        : 'Пожалуйста, обратите внимание: оттенок ткани на экране может отличаться от реального цвета из-за индивидуальных настроек вашего монитора или смартфона. Цвет на фото является ознакомительным.'}
                                </p>

                                {/* Inquiry */}
                                <div className="inquiry-box">
                                    <p>
                                        {lang === 'ua'
                                            ? 'Залиште ваш номер телефону і менеджер звʼяжеться з вами для уточнення ціни та наявності'
                                            : 'Оставьте ваш номер телефона и менеджер свяжется с вами для уточнения цены и наличия'}
                                    </p>
                                    {sent ? (
                                        <div className="success-banner">✓ {t('contacts.sent')}</div>
                                    ) : (
                                        <form className="inquiry-form" onSubmit={handleSend}>
                                            <input
                                                id="contact"
                                                type="tel"
                                                name="contact"
                                                className="form-input"
                                                placeholder="+38 (0__) ___-__-__"
                                                value={phone}
                                                onChange={handlePhoneChange}
                                                onBlur={handlePhoneBlur}
                                                pattern="^\+38\s\(0\d{2}\)\s\d{3}-\d{2}-\d{2}$"
                                                title="+38 (0XX) XXX-XX-XX"
                                                autoComplete="tel"
                                                required
                                            />
                                            <input
                                                type="hidden"
                                                name="page_url"
                                                value={typeof window !== 'undefined' ? window.location.href : ''}
                                            />
                                            <input
                                                type="hidden"
                                                name="referrer"
                                                value={typeof document !== 'undefined' ? document.referrer : ''}
                                            />
                                            <button disabled={sending} type="submit" className="btn btn-accent">{sending ? t('home.formSending') : t('product.addToCart')}</button>
                                        </form>
                                    )}
                                </div>

                                <Link to="/contacts/" className="btn btn-outline" style={{ color: 'var(--c-accent)', border: '1.5px solid var(--c-accent)', width: '100%', justifyContent: 'center' }}>
                                    <img src={phoneIcon} alt="Phone" width="18" height="18" loading="lazy" />
                                    {lang === 'ua' ? 'Зателефонувати' : 'Позвонить'}
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Videos */}
                    {product.videos?.length > 0 && (
                        <div className="product-videos fade-up fade-up-3">
                            <div className="product-videos__header">
                                <span className="product-videos__eyebrow">
                                    {lang === 'ua' ? 'Відео про товар' : 'Видео о товаре'}
                                </span>
                            </div>
                            <div className="product-videos__grid">
                                {product.videos.map((url, i) => (
                                    <video
                                        key={i}
                                        className="product-video-item"
                                        controls
                                        preload="metadata"
                                        playsInline
                                        onError={(e) => { e.target.closest('.product-video-item-wrap')?.remove(); }}
                                    >
                                        <source src={String(url).replace(/^http:\/\/(www\.)?raznobyt\.com\//i, '/')} />
                                    </video>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Pdf */}
                    {product.pdfs?.length > 0 && (
                        <div className="product-pdfs fade-up fade-up-3">
                            <div className="product-pdfs__header">
                                <span className="product-pdfs__eyebrow">
                                    {lang === 'ua' ? 'PDF про товар' : 'PDF о товаре'}
                                </span>
                            </div>
                            <div className="product-pdfs__grid">
                                {product.pdfs.map((url, i) => (
                                    <a
                                        key={i}
                                        className="product-pdf-item"
                                        href={url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        <img src={pdfIcon} alt="PDF" width="48" height="48" loading="lazy" />
                                        <span className="product-pdf-item__title">
                                            {lang === 'ua' ? 'Переглянути' : 'Посмотреть'}
                                        </span>
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}

                    {related.length > 0 && (
                        // data-lastmod-ignore: блок «Схожі товари» не впливає на <lastmod> у sitemap
                        <div data-lastmod-ignore="true">
                            <div className="section__header" style={{ textAlign: 'left', marginBottom: 28 }}>
                                <div className="section__eyebrow">{lang === 'ru' ? 'Также интересно' : 'Також цікаво'}</div>
                                <h2 className="section__title" style={{ fontSize: 28 }}>{t('product.relatedProducts')}</h2>
                            </div>
                            <div className="products-grid">
                                {related.map(p => <ProductCard key={p.id} product={p} />)}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
