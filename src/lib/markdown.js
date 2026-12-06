// Мінімальний Markdown → HTML для статей (SEO-ТЗ brief_web-developer_blog-news, 2026-12-06).
// Підтримує: ## / ### заголовки, абзаци, списки (- і 1.), таблиці, **жирний**, *курсив*,
// [посилання](url), ![alt](src). HTML у тексті екранується (для готового HTML є bodyFormat: "html").

const escapeHtml = (s) => String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const safeUrl = (u) => (/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(u) ? u : '#');

export function inlineMarkdown(text) {
    let s = escapeHtml(text);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<img src="${safeUrl(src)}" alt="${alt}" loading="lazy">`);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => {
        const url = safeUrl(href);
        const ext = /^https?:\/\//i.test(url) && !/^https?:\/\/(www\.)?raznobyt\.com/i.test(url);
        return `<a href="${url}"${ext ? ' rel="noopener" target="_blank"' : ''}>${t}</a>`;
    });
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, '$1<em>$2</em>');
    return s;
}

export function renderMarkdown(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    const isBlockStart = (l) => /^(#{2,4} |[-*] |\d+\. |\|)/.test(l);
    while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) { i++; continue; }
        let m;
        if ((m = l.match(/^(#{2,4}) (.*)$/))) {
            const n = m[1].length;
            out.push(`<h${n}>${inlineMarkdown(m[2].trim())}</h${n}>`);
            i++;
        } else if (/^\|/.test(l)) {
            const rows = [];
            while (i < lines.length && /^\|/.test(lines[i])) {
                rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
                i++;
            }
            const hasHead = rows.length > 1 && rows[1].every(c => /^:?-{2,}:?$/.test(c));
            const head = hasHead ? `<thead><tr>${rows[0].map(c => `<th>${inlineMarkdown(c)}</th>`).join('')}</tr></thead>` : '';
            const body = (hasHead ? rows.slice(2) : rows).map(r => `<tr>${r.map(c => `<td>${inlineMarkdown(c)}</td>`).join('')}</tr>`).join('');
            out.push(`<div class="seo-table-wrap"><table>${head}<tbody>${body}</tbody></table></div>`);
        } else if (/^[-*] /.test(l)) {
            const items = [];
            while (i < lines.length && /^[-*] /.test(lines[i])) { items.push(inlineMarkdown(lines[i].slice(2).trim())); i++; }
            out.push(`<ul>${items.map(x => `<li>${x}</li>`).join('')}</ul>`);
        } else if (/^\d+\. /.test(l)) {
            const items = [];
            while (i < lines.length && /^\d+\. /.test(lines[i])) { items.push(inlineMarkdown(lines[i].replace(/^\d+\. /, '').trim())); i++; }
            out.push(`<ol>${items.map(x => `<li>${x}</li>`).join('')}</ol>`);
        } else {
            const para = [];
            while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) { para.push(lines[i].trim()); i++; }
            out.push(`<p>${inlineMarkdown(para.join(' '))}</p>`);
        }
    }
    return out.join('');
}
