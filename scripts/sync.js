/**
 * Sync catalog data and media from Raznobyt CRM.
 *
 *   CRM  GET /api/v1/catalog/export
 *     -> public/products.json, src/data/products/<category>.json
 *     -> public/images/products/<path>  (only new or changed files, verified by SHA-256)
 *
 *   CRM  GET /api/v1/blog/export   (published blog articles and news)
 *     -> src/data/articles.json  (format: src/lib/articles.js)
 *     -> public/images/blog/<path>  (covers and images in the text, verified by SHA-256)
 *   CRM  GET /api/v1/documents/export   (site documents: groups → documents → files)
 *     -> src/data/documents.json  (format: src/pages/Documents.jsx)
 *     -> public/files/documents/<path>  (verified by SHA-256)
 *   JPG/PNG are referenced as .webp: scripts/optimize-images.js makes the .webp and the
 *   build removes JPG/PNG originals from dist/images.
 *
 * The output format is the same as the former Google Sheets sync, so pages,
 * sitemap and <lastmod> hashes are unaffected by the change of source.
 *
 * Env:
 *   CATALOG_API_URL      override the export URL
 *   CATALOG_EXPORT_FILE  read the export from a local JSON file (offline testing; no downloads)
 *   BLOG_API_URL         override the blog export URL
 *   BLOG_EXPORT_FILE     read the blog export from a local JSON file (offline testing);
 *                        with CATALOG_EXPORT_FILE but without this, articles are left as they are
 *   DOCUMENTS_API_URL    override the documents export URL
 *   DOCUMENTS_EXPORT_FILE  read the documents export from a local JSON file (offline testing);
 *                        with CATALOG_EXPORT_FILE but without this, documents are left as they are
 */
import fs from "fs/promises";
import { createHash } from "crypto";
import path from "path";
import { COMPOSITION_FIELDS } from "../config/composition.js";
import { validateArticle } from "../src/lib/articles.js";

const CATALOG_API_URL =
  process.env.CATALOG_API_URL || "https://crm.raznobyt.com/api/v1/catalog/export";

// Site URLs of media files, exactly as the Google Sheets sync produced them.
const IMAGE_URL_PREFIX = "http://raznobyt.com/images/products/";
const VIDEO_URL_PREFIX = "https://raznobyt.com/images/products/";
const PDF_URL_PREFIX = "http://raznobyt.com/images/products/";

const BLOG_API_URL =
  process.env.BLOG_API_URL || "https://crm.raznobyt.com/api/v1/blog/export";

const MEDIA_ROOT = path.resolve("public/images/products");
const BLOG_MEDIA_ROOT = path.resolve("public/images/blog");
const BLOG_SITE_PREFIX = "/images/blog/";
const ARTICLES_FILE = "src/data/articles.json";
const DOCUMENTS_API_URL =
  process.env.DOCUMENTS_API_URL || "https://crm.raznobyt.com/api/v1/documents/export";
const DOCUMENTS_MEDIA_ROOT = path.resolve("public/files/documents");
const DOCUMENTS_SITE_PREFIX = "/files/documents/";
const DOCUMENTS_FILE = "src/data/documents.json";
const DOWNLOAD_CONCURRENCY = 6;

// Category order on the site (same as the former sheet order).
const CATEGORYES = [
  'workwear',
  'medical',
  'industrial',
  'personal',
  'fire',
  'army',
  'shirts',
  'jackets',
  'interlinings',
  'cotton',
  'linen',
  'jeans',
  'fleece',
  'canvas',
  'cordura'
];

async function loadExport(url = CATALOG_API_URL, file = process.env.CATALOG_EXPORT_FILE, label = "catalog") {
  if (file) {
    console.log(`📄 Reading ${label} from ${file}`);
    return JSON.parse(await fs.readFile(file, "utf8"));
  }

  console.log(`🚀 Fetching ${label} from ${url}`);
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastError = err;
      console.warn(`  ⚠️ Attempt ${attempt} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }

  throw lastError;
}

/** Relative media path from the CRM; reject anything that could escape MEDIA_ROOT. */
function safeMediaPath(p) {
  if (typeof p !== "string" || p === "" || p.startsWith("/") || p.includes("\\")) return null;
  if (p.split("/").some((seg) => seg === "" || seg === "." || seg === "..")) return null;
  return p;
}

async function sha256File(file) {
  try {
    return createHash("sha256").update(await fs.readFile(file)).digest("hex");
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

function mediaUrl(baseUrl, relPath) {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return base + relPath.split("/").map(encodeURIComponent).join("/");
}

/** Downloads media that is missing locally or whose SHA-256 differs from the CRM. */
/**
 * Downloads new/changed media. Returns the paths that failed.
 * skipFailed: report failures instead of failing the build (documents: one bad file
 * must not block publishing the whole site).
 */
async function syncMedia(items, baseUrl, offline, root = MEDIA_ROOT, label = "Media", { skipFailed = false } = {}) {
  const queue = [];

  for (const { path: rel, hash } of items) {
    const local = path.join(root, rel);
    const localHash = await sha256File(local);
    if (localHash !== null && (!hash || localHash === hash)) continue;
    queue.push({ rel, hash, local });
  }

  console.log(`🖼️  ${label}: ${items.length} referenced, ${queue.length} to download`);

  if (offline) {
    if (queue.length) {
      console.warn(`  ⚠️ Offline mode: ${queue.length} files missing locally (not downloaded)`);
    }
    return;
  }

  let failed = 0;
  const failedPaths = [];

  const worker = async () => {
    while (queue.length) {
      const { rel, hash, local } = queue.shift();
      try {
        // The CRM host now and then answers 403/5xx to a burst of parallel requests:
        // retry a failed download twice before giving up. A wrong file (hash) is not retried.
        let buf;
        for (let attempt = 1; ; attempt++) {
          try {
            const res = await fetch(mediaUrl(baseUrl, rel));
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const type = res.headers.get("content-type") || "";
            if (type.includes("text/html")) throw new Error("got HTML instead of a media file");
            buf = Buffer.from(await res.arrayBuffer());
            break;
          } catch (err) {
            if (attempt >= 3) throw err;
            await new Promise((r) => setTimeout(r, 2000 * attempt));
          }
        }
        const gotHash = createHash("sha256").update(buf).digest("hex");
        if (hash && gotHash !== hash) {
          throw new Error(`SHA-256 mismatch (got ${buf.length} bytes; a text-mode FTP upload changes line endings)`);
        }

        await fs.mkdir(path.dirname(local), { recursive: true });
        const tmp = `${local}.download`;
        await fs.writeFile(tmp, buf);
        await fs.rename(tmp, local);
        console.log(`  ⬇️  ${rel}`);
      } catch (err) {
        failed++;
        failedPaths.push(rel);
        console.error(`  ❌ ${rel}: ${err.message}`);
      }
    }
  };

  await Promise.all(Array.from({ length: DOWNLOAD_CONCURRENCY }, worker));

  if (failed && skipFailed) {
    console.warn(`  ⚠️ ${label}: ${failed} file(s) skipped (not published until fixed in the CRM)`);
    return failedPaths;
  }
  if (failed) {
    throw new Error(`${failed} media file(s) failed to download`);
  }
}

function toProduct(f) {
  const colors = (f.colors || [])
    .map((c) => ({ ...c, imagePath: safeMediaPath(c.imagePath) }))
    .filter((c) => c.imagePath)
    .map((c, idx) => ({
      color: c.name,
      image: IMAGE_URL_PREFIX + c.imagePath,
      isMain: idx === 0,
      inStock: c.inStock !== false,
    }));

  const files = (f.files || [])
    .map((file) => ({ ...file, path: safeMediaPath(file.path) }))
    .filter((file) => file.path);
  const videos = files.filter((x) => x.kind === "video").map((x) => VIDEO_URL_PREFIX + x.path);
  const pdfs = files.filter((x) => x.kind === "pdf").map((x) => PDF_URL_PREFIX + x.path);

  const composition = Object.fromEntries(
    COMPOSITION_FIELDS.map(({ key }) => {
      const num = Number(f.composition?.[key]);
      return [key, Number.isFinite(num) ? num : 0];
    })
  );

  const subcat = Array.isArray(f.subcategories) && f.subcategories.length > 0
    ? f.subcategories
    : undefined;

  return {
    id: f.slug,
    category: f.category,
    ...(subcat ? { subcat } : {}),
    slug: f.slug,
    title: {
      ua: f.title,
      ru: f.title,
    },
    isNew: Boolean(f.isNew),
    images: colors.map((c) => c.image),
    ...(videos.length ? { videos } : {}),
    ...(pdfs.length ? { pdfs } : {}),
    description: {
      ua: f.descriptionUa ?? "",
      ru: f.descriptionRu ?? "",
    },
    attributes: {
      fabricType: f.fabricType ?? "",
      density: f.density ?? "",
      width: f.width || null,
      colors,
      properties: Array.isArray(f.properties) ? f.properties : [],
      composition,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Blog articles and news                                                      */
/* -------------------------------------------------------------------------- */

/** Site path of a blog image; JPG/PNG become .webp (made by optimize-images.js). */
function blogSitePath(rel) {
  return BLOG_SITE_PREFIX + rel.replace(/\.(jpe?g|png)$/i, ".webp");
}

/** In the text, the CRM inserts /images/blog/<path>.<ext>; point JPG/PNG to the .webp. */
function blogBodyToWebp(body) {
  return String(body ?? "").replace(
    /(\/images\/blog\/[A-Za-z0-9_\-\/]+)\.(jpe?g|png)\b/gi,
    "$1.webp"
  );
}

function blogTexts(t) {
  return {
    title: String(t?.title ?? ""),
    h1: String(t?.h1 ?? ""),
    description: String(t?.description ?? ""),
    excerpt: String(t?.excerpt ?? ""),
    // «Текст на обкладинці» (необов'язково; *слово* — акцент). Назва поля в експорті CRM: coverText
    coverText: String(t?.coverText ?? ""),
    body: blogBodyToWebp(t?.body),
    faq: Array.isArray(t?.faq) ? t.faq : [],
  };
}

function toArticle(a) {
  const coverPath = safeMediaPath(a.cover?.path);

  return {
    section: a.section,
    slug: a.slug,
    datePublished: a.datePublished,
    ...(a.dateModified ? { dateModified: a.dateModified } : {}),
    ...(coverPath ? { cover: blogSitePath(coverPath) } : {}),
    categories: Array.isArray(a.categories) ? a.categories : [],
    bodyFormat: "markdown",
    ua: blogTexts(a.ua),
    ru: blogTexts(a.ru),
  };
}

async function syncArticles() {
  const blogFile = process.env.BLOG_EXPORT_FILE;

  if (process.env.CATALOG_EXPORT_FILE && !blogFile) {
    console.log("📝 Offline mode without BLOG_EXPORT_FILE: articles left as they are");
    return;
  }

  const data = await loadExport(BLOG_API_URL, blogFile, "articles");

  // A broken answer must fail the build, not publish the site without articles.
  if (
    !data ||
    !Array.isArray(data.articles) ||
    !Array.isArray(data.media) ||
    typeof data.mediaBaseUrl !== "string"
  ) {
    throw new Error("Invalid blog export format");
  }
  if (data.sitePrefix && data.sitePrefix !== BLOG_SITE_PREFIX) {
    throw new Error(`Unexpected blog sitePrefix: ${data.sitePrefix}`);
  }

  const articles = [];
  for (const raw of data.articles) {
    const article = toArticle(raw);
    const errors = validateArticle(article);
    if (errors.length) {
      console.warn(`  ⚠️ Skipping article ${raw?.section}/${raw?.slug}: ${errors.join(", ")}`);
      continue;
    }
    articles.push(article);
  }

  const media = data.media
    .map((m) => ({ path: safeMediaPath(m?.path), hash: m?.hash || null }))
    .filter((m) => m.path);
  const uniqueMedia = [...new Map(media.map((m) => [m.path, m])).values()];

  await syncMedia(uniqueMedia, data.mediaBaseUrl, Boolean(blogFile), BLOG_MEDIA_ROOT, "Blog media");

  await fs.writeFile(ARTICLES_FILE, JSON.stringify(articles, null, 2) + "\n");
  const count = (s) => articles.filter((a) => a.section === s).length;
  console.log(`📝 Articles: blog ${count("blog")}, news ${count("news")} → ${ARTICLES_FILE}`);
}

/* -------------------------------------------------------------------------- */
/* Site documents (/documents/)                                                */
/* -------------------------------------------------------------------------- */

const docText = (t) => ({ ua: String(t?.ua ?? ""), ru: String(t?.ru || t?.ua || "") });

async function syncDocuments() {
  const file = process.env.DOCUMENTS_EXPORT_FILE;

  if (process.env.CATALOG_EXPORT_FILE && !file) {
    console.log("📄 Offline mode without DOCUMENTS_EXPORT_FILE: documents left as they are");
    return;
  }

  const data = await loadExport(DOCUMENTS_API_URL, file, "documents");

  // A broken answer must fail the build, not publish the page without documents.
  if (!data || !Array.isArray(data.groups) || !Array.isArray(data.media) || typeof data.mediaBaseUrl !== "string") {
    throw new Error("Invalid documents export format");
  }
  // An empty list is almost certainly a CRM/database problem: keep the current page.
  if (data.groups.length === 0 && process.env.ALLOW_EMPTY_DOCUMENTS !== "1") {
    console.warn("  ⚠️ CRM returned no documents; src/data/documents.json left as it is");
    return;
  }

  const media = data.media
    .map((m) => ({ path: safeMediaPath(m?.path), hash: m?.hash || null }))
    .filter((m) => m.path);
  const uniqueMedia = [...new Map(media.map((m) => [m.path, m])).values()];

  const failed = new Set(
    (await syncMedia(uniqueMedia, data.mediaBaseUrl, Boolean(file), DOCUMENTS_MEDIA_ROOT, "Documents", { skipFailed: true })) || [],
  );

  const groups = [];
  for (const g of data.groups) {
    const documents = [];
    for (const d of g.documents || []) {
      const files = (d.files || [])
        .map((f) => ({ path: safeMediaPath(f?.path), name: String(f?.name || "") }))
        .filter((f) => f.path && f.name && !failed.has(f.path))
        .map((f) => ({ url: DOCUMENTS_SITE_PREFIX + f.path, name: f.name }));
      if (files.length) documents.push({ id: String(d.id), title: docText(d.title), files });
    }
    if (documents.length) groups.push({ title: docText(g.title), documents });
  }



  await fs.writeFile(DOCUMENTS_FILE, JSON.stringify(groups, null, 2) + "\n");
  const count = groups.reduce((n, g) => n + g.documents.length, 0);
  console.log(`📄 Documents: ${groups.length} groups, ${count} documents → ${DOCUMENTS_FILE}`);
}

async function main() {
  const offline = Boolean(process.env.CATALOG_EXPORT_FILE);
  const data = await loadExport();

  if (!data || !Array.isArray(data.fabrics) || typeof data.mediaBaseUrl !== "string") {
    throw new Error("Invalid catalog export format");
  }

  // Never publish an empty catalog because of a CRM/database problem.
  if (data.fabrics.length === 0 && process.env.ALLOW_EMPTY_CATALOG !== "1") {
    throw new Error("CRM returned an empty catalog; refusing to overwrite products.json");
  }

  const unknown = data.fabrics.filter((f) => !CATEGORYES.includes(f.category));
  if (unknown.length) {
    console.warn(`  ⚠️ Skipping ${unknown.length} fabric(s) with unknown category`);
  }

  const products = [];
  for (const category of CATEGORYES) {
    data.fabrics
      .filter((f) => f.category === category)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug))
      .forEach((f) => products.push(toProduct(f)));
  }

  const media = [];
  for (const f of data.fabrics) {
    for (const c of f.colors || []) {
      const p = safeMediaPath(c.imagePath);
      if (p) media.push({ path: p, hash: c.imageHash || null });
    }
    for (const file of f.files || []) {
      const p = safeMediaPath(file.path);
      if (p) media.push({ path: p, hash: file.hash || null });
    }
  }
  const uniqueMedia = [...new Map(media.map((m) => [m.path, m])).values()];

  await syncMedia(uniqueMedia, data.mediaBaseUrl, offline);

  console.log(`📦 Products: ${products.length}`);

  await fs.writeFile("public/products.json", JSON.stringify(products, null, 2));

  const byCategory = {};
  for (const p of products) {
    (byCategory[p.category] ??= []).push(p);
  }

  for (const [cat, items] of Object.entries(byCategory)) {
    await fs.writeFile(`src/data/products/${cat}.json`, JSON.stringify(items, null, 2));
    console.log(`  📁 ${cat}.json (${items.length} products)`);
  }

  console.log("✅ products.json and per-category files updated");

  await syncArticles();
  await syncDocuments();
}

main().catch((err) => {
  console.error("❌ Error:", err);
  process.exit(1);
});
