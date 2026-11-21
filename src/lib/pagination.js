// Пагінація категорій (SEO-ТЗ T-20261119-01, завдання 4).
// Спільна для CategoryView/CategoryPage (рендер) і scripts/generate.js (пререндер /catalog/<slug>/page/<N>/).
export const CATEGORY_PAGE_SIZE = 9;

export function getTotalPages(count, pageSize = CATEGORY_PAGE_SIZE) {
    return Math.max(1, Math.ceil(count / pageSize));
}

