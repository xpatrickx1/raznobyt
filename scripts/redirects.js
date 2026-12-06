// 301-переадресації старих адрес сайту (SEO-ТЗ brief_web-developer_404-redirects, блок А, 2026-12-06).
// Генерується dist/.htaccess (Apache за nginx, BrainyCP). Кожне правило діє і для /ru/-версії,
// і для адрес без кінцевого слеша. Ціль — одразу кінцева https-адреса (без ланцюжків).
// Блок Б ТЗ (старі адреси 2021 р. без відповідника) свідомо лишається 404.
import { collectionPath } from '../src/data/collections.js';

// [стара адреса без початкового «/» і без кінцевого слеша, нова адреса (шлях UA зі слешем)]
export const REDIRECTS = [
    ['catalog/flame-resistant', collectionPath('fire-resistant')],
    ['catalog/antistatic', collectionPath('antistatic')],
    ['catalog/system-450', '/catalog/fire-safety/'],
    ['catalog/system-530', '/catalog/fire-safety/'],
    ['catalog/outer-protective', '/catalog/fire-safety/'],
    ['catalog/thermal-barrier-liner', '/catalog/fire-safety/'],
    ['catalog/thermo-moisture-barrier', '/catalog/fire-safety/'],
    ['catalog/kr-610-firefighter', '/catalog/fire-safety/'], // рішення CEO 06.12: на категорію
    ['catalog/fire', '/catalog/fire-safety/'],
    ['catalog/personal', '/catalog/sfera-poslug/'],
    ['catalog/dm-9180-army', '/catalog/workwear/'],
    ['pro-kompaniyu.html', '/about-us/'],
    ['dostavka.html', '/delivery/'],
    ['kontakti.html', '/contacts/'],
    ['tkanini-dlya-sorochok.html', '/catalog/shirts/'],
    ['sale.html', '/catalog/'],
    ['new-products.html', '/catalog/'],
    ['armiya-ta-militsiya.html', '/catalog/'],
];

const esc = (s) => s.replace(/[.+?*()[\]{}^$|\\]/g, '\\$&');

export function buildRedirectsHtaccess(domain) {
    const lines = REDIRECTS.map(([from, to]) =>
        `RewriteRule ^(ru/)?${esc(from)}/?$ ${domain}/$1${to.replace(/^\//, '')} [R=301,L]`);
    return `# Згенеровано scripts/generate.js (scripts/redirects.js). Не редагувати на сервері вручну —
# зміни перезапишуться при наступному деплої.
<IfModule mod_rewrite.c>
RewriteEngine On

# /index.html і /ru/index.html → головна. Лише прямий запит відвідувача (THE_REQUEST),
# інакше внутрішнє звернення DirectoryIndex до index.html дало б нескінченний цикл.
RewriteCond %{THE_REQUEST} ^[A-Z]+\\s/(ru/)?index\\.html/?[\\s?]
RewriteRule ^(ru/)?index\\.html/?$ ${domain}/$1 [R=301,L]

${lines.join('\n')}
</IfModule>
`;
}
