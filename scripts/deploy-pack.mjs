// Пакує зміни сайту для швидкого деплою (крок «Deploy via archive» у .github/workflows/deploy.yml).
//
// Порівнює dist/ зі станом сервера (.ftp-deploy-sync-state.json, який веде FTP-Deploy-Action)
// і кладе змінені файли в один або кілька zip-архівів. На сервері їх розпаковує _deploy/unpack.php.
// Новий стан пишеться у тому ж форматі, що й у FTP-Deploy-Action, тож стара FTP-заливка
// лишається робочим запасним варіантом.
//
// Використання:
//   node scripts/deploy-pack.mjs --dist dist --server-state <файл> --out <тека> --run <id>
// Результат у теці --out:
//   site-<run>-<n>.zip   архіви у порядку розпакування (ресурси → HTML → .htaccess)
//   state.json           новий стан сервера (заливається лише після успішного розпакування)
//   archives.txt         імена архівів і їхні SHA-256, по рядку: "<ім'я> <sha256>"
// Без файлу стану сервера скрипт зупиняється: повна заливка 400+ МБ одним архівом
// ризикована, тож спершу потрібна звичайна FTP-публікація.

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const SYNC_DESCRIPTION = 'DO NOT DELETE THIS FILE. This file is used to keep track of which files have been synced in the most recent deployment. If you delete this file a resync will need to be done (which can take a while) - read more: https://github.com/SamKirkland/FTP-Deploy-Action';
const SYNC_VERSION = '1.0.0';
const STATE_NAME = '.ftp-deploy-sync-state.json';
const MANIFEST_NAME = '__deploy.json';
const PART_LIMIT = 40 * 1024 * 1024; // байтів файлів в одному архіві: щоб розпакування не впиралося в ліміт часу PHP

function arg(name) {
    const i = process.argv.indexOf(`--${name}`);
    return i === -1 ? undefined : process.argv[i + 1];
}

const distDir = path.resolve(arg('dist') ?? 'dist');
const serverStatePath = arg('server-state');
const outDir = path.resolve(arg('out') ?? 'deploy-out');
const runId = (arg('run') ?? String(Date.now())).replace(/[^0-9]/g, '') || String(Date.now());

function sha256File(file) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        fs.createReadStream(file).on('data', (d) => hash.update(d)).on('error', reject)
            .on('end', () => resolve(hash.digest('hex')));
    });
}

// Ті самі виключення, що й типові у FTP-Deploy-Action
function isExcluded(rel) {
    return rel.split('/').some((seg) => seg.startsWith('.git') || seg === 'node_modules') || rel === STATE_NAME;
}

async function listLocal(dir, prefix = '') {
    const records = [];
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
        const rel = prefix ? `${prefix}/${e.name}` : e.name;
        if (isExcluded(rel)) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
            records.push({ type: 'folder', name: rel });
            records.push(...await listLocal(full, rel));
        } else if (e.isFile()) {
            const size = (await fsp.stat(full)).size;
            records.push({ type: 'file', name: rel, size, hash: await sha256File(full) });
        }
    }
    return records;
}

// Порядок розпакування: спершу все, на що посилаються сторінки, потім HTML, наприкінці .htaccess
function order(rel) {
    if (rel === '.htaccess') return 2;
    return rel.endsWith('.html') ? 1 : 0;
}

async function main() {
    if (!serverStatePath || !fs.existsSync(serverStatePath)) {
        console.error(`❌ Немає стану сервера (${STATE_NAME}). Спершу запустіть публікацію з deploy_method=ftp.`);
        process.exit(1);
    }

    const serverState = JSON.parse(await fsp.readFile(serverStatePath, 'utf8'));
    const serverFiles = new Map();
    const serverFolders = new Set();
    for (const r of serverState.data ?? []) {
        if (r.type === 'file') serverFiles.set(r.name, r.hash);
        else if (r.type === 'folder') serverFolders.add(r.name);
    }

    const local = await listLocal(distDir);
    const localNames = new Set(local.map((r) => r.name));

    const changed = local
        .filter((r) => r.type === 'file' && serverFiles.get(r.name) !== r.hash)
        .sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name));

    const deleted = [
        ...[...serverFiles.keys()].filter((n) => !localNames.has(n)).map((name) => ({ type: 'file', name })),
        ...[...serverFolders].filter((n) => !localNames.has(n)).map((name) => ({ type: 'folder', name })),
    ];

    await fsp.rm(outDir, { recursive: true, force: true });
    await fsp.mkdir(outDir, { recursive: true });

    // Розбиваємо на частини, зберігаючи порядок
    const parts = [];
    let current = [], currentSize = 0;
    for (const f of changed) {
        if (current.length > 0 && currentSize + f.size > PART_LIMIT) {
            parts.push(current);
            current = [];
            currentSize = 0;
        }
        current.push(f);
        currentSize += f.size;
    }
    if (current.length > 0 || deleted.length > 0) parts.push(current);

    const lines = [];
    for (let i = 0; i < parts.length; i++) {
        const isLast = i === parts.length - 1;
        const name = `site-${runId}-${i + 1}.zip`;
        const zipPath = path.join(outDir, name);
        const files = parts[i].map((f) => f.name);

        const manifest = { files, delete: isLast ? deleted : [] };
        const manifestDir = path.join(outDir, `manifest-${i + 1}`);
        await fsp.mkdir(manifestDir);
        await fsp.writeFile(path.join(manifestDir, MANIFEST_NAME), JSON.stringify(manifest));

        if (files.length > 0) {
            const z = spawnSync('zip', ['-q', '-X', '-@', zipPath], { cwd: distDir, input: files.join('\n') + '\n' });
            if (z.status !== 0) throw new Error(`zip failed: ${z.stderr}`);
        }
        const m = spawnSync('zip', ['-q', '-X', zipPath, MANIFEST_NAME], { cwd: manifestDir });
        if (m.status !== 0) throw new Error(`zip (manifest) failed: ${m.stderr}`);

        lines.push(`${name} ${await sha256File(zipPath)}`);
        const sizeMb = (fs.statSync(zipPath).size / 1024 / 1024).toFixed(1);
        console.log(`📦 ${name}: ${files.length} файлів, ${sizeMb} МБ${isLast ? `, до видалення: ${deleted.length}` : ''}`);
    }

    await fsp.writeFile(path.join(outDir, 'archives.txt'), lines.join('\n') + (lines.length ? '\n' : ''));
    await fsp.writeFile(path.join(outDir, 'state.json'), JSON.stringify({
        description: SYNC_DESCRIPTION,
        version: SYNC_VERSION,
        generatedTime: Date.now(),
        data: local,
    }, undefined, 4));

    console.log(`✅ Змінено файлів: ${changed.length}, видалено: ${deleted.length}, архівів: ${parts.length}`);
}

main().catch((err) => {
    console.error('❌ deploy-pack:', err);
    process.exit(1);
});
