// Сторінки-добірки за властивостями (SEO-ТЗ brief_web-developer_wave1-texts-new-pages, завдання T-20261127-02).
// Добірка поводиться як категорія (/catalog/<slug>/, /catalog/<slug>/page/<N>/), але товари — посилання
// на НАЯВНІ картки (канонічна адреса картки — у її власній категорії). Нових адрес карток не створюється.
//
// ЄДИНЕ МІСЦЕ адрес: щоб змінити адресу добірки, змініть `slug` тут. Посилання в текстах, на /catalog/,
// у категоріях і sitemap беруться звідси.
//
// Перелік товарів — slug наявних карток; порядок = порядок на сторінці. Затверджує CEO перед деплоєм.

// Defender® M CQ 760 і Ara-Shield KR 9610: показати після погодження CEO — замінити false на true.
export const SHOW_PENDING_FR_PRODUCTS = false;

export const COLLECTIONS = [
    {
        id: 'fire-resistant',
        slug: 'vohnestiiki-tkanyny',
        title: { ua: 'Вогнестійкі тканини', ru: 'Огнестойкие ткани' },
        description: {
            ua: 'Вогнестійкі (FR) тканини для захисного одягу',
            ru: 'Огнестойкие (FR) ткани для защитной одежды',
        },
        productSlugs: [
            'tkan-jackets-259',
            'tkan-industrial-9129',
            'tkan-industrial-av-9400',
            'tkan-industrial-bd-011',
            'tkan-industrial-bd-9311',
            'tkan-industrial-bg-9030',
            'tkan-industrial-bg-9035',
            'tkan-industrial-bg-9045',
            'tkan-industrial-bg-9500',
            'tkan-industrial-bg-9600',
            'tkan-industrial-bv-9120',
            'tkan-industrial-eg-9600',
            'tkan-industrial-ks-52', // KS 52 і KS52 (fire) — один товар: опис, щільність і колір 47240 збігаються
            'tkan-industrial-na-9350',
            'tkan-fire-pbi-peak5',
            'tkan-industrial-xa-9001',
            'tkan-industrial-xb-9340',
            'tkan-industrial-xc-9001',
            'tkan-industrial-xl-9300',
            'tkan-industrial-xl-9325',
        ],
        pendingProductSlugs: [
            'tkan-fire-defender-m-cq-760',
            'tkan-fire-ara-shield-kr-9610',
        ],
        showPending: SHOW_PENDING_FR_PRODUCTS,
    },
    {
        id: 'antistatic',
        slug: 'antystatychni-tkanyny',
        title: { ua: 'Антистатичні тканини', ru: 'Антистатические ткани' },
        description: {
            ua: 'Тканини з антистатичною ниткою для спецодягу',
            ru: 'Ткани с антистатической нитью для спецодежды',
        },
        productSlugs: [
            'tkan-jackets-3188',
            'tkan-workwear-3585',
            'tkan-industrial-av-9400',
            'tkan-industrial-bd-9311',
            'tkan-industrial-bg-9030',
            'tkan-industrial-bg-9035',
            'tkan-industrial-bg-9045',
            'tkan-industrial-bg-9500',
            'tkan-industrial-bg-9600',
            'tkan-industrial-bv-9120',
            'tkan-industrial-ks-52',
            'tkan-industrial-mk-9014',
            'tkan-industrial-nnt-1152',
            'tkan-fire-pbi-peak5',
            'tkan-industrial-vvt-2164',
            'tkan-industrial-xa-9001',
            'tkan-industrial-xb-9340',
            'tkan-industrial-xc-9001',
            'tkan-industrial-xl-9300',
            'tkan-industrial-xl-9325',
        ],
        pendingProductSlugs: [],
        showPending: false,
    },
];

export const getCollectionBySlug = (slug) => COLLECTIONS.find(c => c.slug === slug) || null;

export const getCollectionById = (id) => COLLECTIONS.find(c => c.id === id) || null;

// Шлях добірки без мовного префікса: /catalog/<slug>/
export const collectionPath = (id) => {
    const c = getCollectionById(id);
    return c ? `/catalog/${c.slug}/` : '/catalog/';
};

// Slug карток добірки в порядку показу (з урахуванням погоджених CEO позицій)
export const getCollectionProductSlugs = (collection) =>
    collection.showPending
        ? [...collection.productSlugs, ...collection.pendingProductSlugs]
        : collection.productSlugs;

// Товари добірки з переданого масиву товарів (порядок — як у productSlugs; відсутні пропускаються)
export const getCollectionProducts = (collection, allProducts) => {
    const bySlug = new Map(allProducts.map(p => [p.slug, p]));
    return getCollectionProductSlugs(collection).map(s => bySlug.get(s)).filter(Boolean);
};

// Підставляє адреси добірок замість маркерів {{collection:<id>}} у HTML текстів (з мовним префіксом)
export const resolveCollectionLinks = (html, lang) =>
    String(html || '').replace(/\{\{collection:([a-z0-9-]+)\}\}/g, (_, id) =>
        `${lang === 'ru' ? '/ru' : ''}${collectionPath(id)}`);
