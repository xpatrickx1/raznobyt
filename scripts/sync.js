/**
 * Sync catalog data and media from Raznobyt CRM.
 *
 *   CRM  GET /api/v1/catalog/export
 *     -> public/products.json, src/data/products/<category>.json
 *     -> public/images/products/<path>  (only new or changed files, verified by SHA-256)
 *
 * The output format is the same as the former Google Sheets sync, so pages,
 * sitemap and <lastmod> hashes are unaffected by the change of source.
 *
 * Env:
 *   CATALOG_API_URL      override the export URL
 *   CATALOG_EXPORT_FILE  read the export from a local JSON file (offline testing; no downloads)
 */
import fs from "fs/promises";
import { createHash } from "crypto";
import path from "path";
import { COMPOSITION_FIELDS } from "../config/composition.js";

const CATALOG_API_URL =
  process.env.CATALOG_API_URL || "https://crm.raznobyt.com/api/v1/catalog/export";

// Site URLs of media files, exactly as the Google Sheets sync produced them.
const IMAGE_URL_PREFIX = "http://raznobyt.com/images/products/";
const VIDEO_URL_PREFIX = "https://raznobyt.com/images/products/";
const PDF_URL_PREFIX = "http://raznobyt.com/images/products/";

const MEDIA_ROOT = path.resolve("public/images/products");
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

async function loadExport() {
  if (process.env.CATALOG_EXPORT_FILE) {
    console.log(`📄 Reading catalog from ${process.env.CATALOG_EXPORT_FILE}`);
    return JSON.parse(await fs.readFile(process.env.CATALOG_EXPORT_FILE, "utf8"));
  }

  console.log(`🚀 Fetching catalog from ${CATALOG_API_URL}`);
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(CATALOG_API_URL, { headers: { Accept: "application/json" } });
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
async function syncMedia(items, baseUrl, offline) {
  const queue = [];

  for (const { path: rel, hash } of items) {
    const local = path.join(MEDIA_ROOT, rel);
    const localHash = await sha256File(local);
    if (localHash !== null && (!hash || localHash === hash)) continue;
    queue.push({ rel, hash, local });
  }

  console.log(`🖼️  Media: ${items.length} referenced, ${queue.length} to download`);

  if (offline) {
    if (queue.length) {
      console.warn(`  ⚠️ Offline mode: ${queue.length} files missing locally (not downloaded)`);
    }
    return;
  }

  let failed = 0;

  const worker = async () => {
    while (queue.length) {
      const { rel, hash, local } = queue.shift();
      try {
        const res = await fetch(mediaUrl(baseUrl, rel));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const type = res.headers.get("content-type") || "";
        if (type.includes("text/html")) throw new Error("got HTML instead of a media file");

        const buf = Buffer.from(await res.arrayBuffer());
        const gotHash = createHash("sha256").update(buf).digest("hex");
        if (hash && gotHash !== hash) throw new Error("SHA-256 mismatch");

        await fs.mkdir(path.dirname(local), { recursive: true });
        const tmp = `${local}.download`;
        await fs.writeFile(tmp, buf);
        await fs.rename(tmp, local);
        console.log(`  ⬇️  ${rel}`);
      } catch (err) {
        failed++;
        console.error(`  ❌ ${rel}: ${err.message}`);
      }
    }
  };

  await Promise.all(Array.from({ length: DOWNLOAD_CONCURRENCY }, worker));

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
}

main().catch((err) => {
  console.error("❌ Error:", err);
  process.exit(1);
});
