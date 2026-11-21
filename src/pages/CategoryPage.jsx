import { useState, useEffect } from 'react';
import { useParams, useLocation, useSearchParams } from 'react-router-dom';
import { Navigate, useNavigate } from '../i18n/router';
import withRouter from '../lib/withRouter';
import { getProductsByCategory } from '../lib/products';
import staticProducts from '../data/products.js';
import categories from '../data/categories.json';
import CategoryView from '../components/Category/CategoryView';
import NotFound from './NotFound';
import { CATEGORY_PAGE_SIZE, getTotalPages } from '../lib/pagination';

function CategoryPage({ slug: externalSlug = null, page: externalPage = null }) {
  const { slug: paramSlug, page: pageParam } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const slug = externalSlug ?? paramSlug;
  const cat = categories.find(c => c.slug === slug);
  // Товари доступні синхронно, щоб вони потрапили в пререндерений HTML (SEO-ТЗ, завдання 4)
  const [products, setProducts] = useState(() => (cat ? staticProducts.filter(p => p.category === cat.id) : []));

  // Redirect /catalog/:slug → /catalog/:slug/ (only relevant inside BrowserRouter)
  const expectedPath = `/catalog/${slug}/`;
  if (location.pathname !== expectedPath && location.pathname === `/catalog/${slug}`) {
    return <Navigate to={expectedPath} replace />;
  }

  if (!cat) return <Navigate to="/catalog/" replace />;

  // Сторінка пагінації: /catalog/<slug>/page/<N>/ (N ≥ 2). /page/1/ → сторінка категорії; інші — 404
  let page = 1;
  if (externalPage) {
    page = externalPage;
  } else if (pageParam !== undefined) {
    if (pageParam === '1') return <Navigate to={expectedPath} replace />;
    const n = /^[1-9][0-9]*$/.test(pageParam) ? parseInt(pageParam, 10) : NaN;
    const total = getTotalPages(staticProducts.filter(p => p.category === cat.id).length, CATEGORY_PAGE_SIZE);
    if (!(n >= 2 && n <= total)) return <NotFound />;
    page = n;
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    getProductsByCategory(cat.id)
      .then(setProducts)
      .catch((err) => console.error('Error fetching products:', err));
  }, [cat.id]);

  // ── URL-driven filter state ──────────────────────────────────────────
  const getArray = (key) => {
    const all = searchParams.getAll(key);
    if (all.length > 1) {
      return all;
    }
    if (all.length === 1) {
      const val = all[0];
      if (key === 'types') {
        if (val === 'канвас, панама') return [val];
        if (val.includes('канвас, панама')) {
          return val
            .replace('канвас, панама', '__CANVAS_PANAMA__')
            .split(',')
            .map(s => s.trim() === '__CANVAS_PANAMA__' ? 'канвас, панама' : s.trim())
            .filter(Boolean);
        }
      }
      return val ? val.split(',').map(s => s.trim()).filter(Boolean) : [];
    }
    return [];
  };

  const update = (updates) => {
    // Зміна фільтрів на сторінці N ≥ 2 повертає на першу сторінку категорії
    if (page > 1) {
      const next = new URLSearchParams(location.search);
      next.delete('page');
      Object.entries(updates).forEach(([key, value]) => {
        if (key === 'page') return;
        next.delete(key);
        if (Array.isArray(value)) value.forEach(v => next.append(key, v));
        else if (value !== undefined && value !== null && value !== '') next.set(key, String(value));
      });
      const qs = next.toString();
      navigate({ pathname: expectedPath, search: qs ? `?${qs}` : '' }, { replace: true });
      return;
    }
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      Object.entries(updates).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '' ||
          (Array.isArray(value) && value.length === 0)) {
          next.delete(key);
        } else if (Array.isArray(value)) {
          next.delete(key);
          value.forEach(v => next.append(key, v));
        } else {
          next.set(key, String(value));
        }
      });
      return next;
    }, { replace: true });
  };

  const search = searchParams.get('q') || '';
  const selectedSubcats = getArray('subcats');
  const selectedTypes = getArray('types');
  const selectedColors = getArray('colors');
  const selectedDensities = getArray('densities');
  const selectedWidths = getArray('widths');
  const selectedCompositions = getArray('compositions');

  const setSearch = (val) => update({ q: val, page: undefined });
  const setSelectedSubcats = (arr) => update({ subcats: arr, page: undefined });
  const setSelectedTypes = (arr) => update({ types: arr, page: undefined });
  const setSelectedColors = (arr) => update({ colors: arr, page: undefined });
  const setSelectedDensities = (arr) => update({ densities: arr, page: undefined });
  const setSelectedWidths = (arr) => update({ widths: arr, page: undefined });
  const setSelectedCompositions = (arr) => update({ compositions: arr, page: undefined });
  const setPage = (val) => {
    const n = typeof val === 'function' ? val(page) : val;
    navigate(n > 1 ? `${expectedPath}page/${n}/` : expectedPath);
  };

  const clearAllFilters = () => {
    update({
      q: undefined,
      subcats: [],
      types: [],
      colors: [],
      densities: [],
      widths: [],
      compositions: [],
      page: undefined
    });
  };

  return (
    <CategoryView
      clearAllFilters={clearAllFilters}
      cat={cat}
      products={products}
      search={search}
      selectedSubcats={selectedSubcats} setSelectedSubcats={setSelectedSubcats}
      selectedTypes={selectedTypes} setSelectedTypes={setSelectedTypes}
      selectedColors={selectedColors} setSelectedColors={setSelectedColors}
      selectedDensities={selectedDensities} setSelectedDensities={setSelectedDensities}
      selectedWidths={selectedWidths} setSelectedWidths={setSelectedWidths}
      selectedCompositions={selectedCompositions} setSelectedCompositions={setSelectedCompositions}
      page={page} setPage={setPage}
      locationSearch={location.search}
    />
  );
}

export default withRouter(CategoryPage);
