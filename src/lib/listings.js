// Сторінка-список товарів за slug: категорія (categories.json) або добірка (src/data/collections.js).
// Спільне для CategoryPage (рендер) — scripts/generate.js рахує ті самі списки напряму.
import categories from '../data/categories.json';
import staticProducts from '../data/products.js';
import { getCollectionBySlug, getCollectionProducts } from '../data/collections.js';

export function getListingBySlug(slug) {
    const cat = categories.find(c => c.slug === slug);
    if (cat) return { ...cat, kind: 'category' };
    const col = getCollectionBySlug(slug);
    if (col) return { ...col, kind: 'collection' };
    return null;
}

export function getListingProducts(listing) {
    if (!listing) return [];
    if (listing.kind === 'collection') return getCollectionProducts(listing, staticProducts);
    return staticProducts.filter(p => p.category === listing.id);
}
