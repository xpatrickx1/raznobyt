export const COMPOSITION_OPTIONS = [
    { id: 'cotton_100', label: 'бавовна', labelRu: 'хлопок' },
    { id: 'cotton_poly', label: 'бавовна/поліестр', labelRu: 'хлопок/полиэстер' },
    { id: 'poly_cotton', label: 'поліестр/бавовна', labelRu: 'полиэстер/хлопок' },
    { id: 'poly_100', label: 'поліестр', labelRu: 'полиэстер' },
    { id: 'cotton', label: 'бавовна', labelRu: 'хлопок' },
    { id: 'polyester', label: 'поліестр', labelRu: 'полиэстер' },
    { id: 'viscose', label: 'Віскоза', labelRu: 'Вискоза' },
    { id: 'rayon', label: 'Rayon', labelRu: 'Rayon' },
    { id: 'spandex', label: 'Спандекс/Стрейч', labelRu: 'Спандекс/Стретч' },
    { id: 'pbt', label: 'PBT', labelRu: 'PBT' },
    { id: 'lyon', label: 'Льон', labelRu: 'Лён' },
    { id: 'polyamide', label: 'Поліамід', labelRu: 'Полиамид' },
    { id: 'polyamide PA', label: 'Поліамід', labelRu: 'Полиамид' },
    { id: 'polypropylene', label: 'Поліпропілен', labelRu: 'Полипропилен' },
    { id: 'polypropylene PP', label: 'Поліпропілен', labelRu: 'Полипропилен' },
    { id: 'paraAramid', label: 'Пара-арамід', labelRu: 'Пара-арамид' },
    { id: 'para aramid', label: 'Пара-арамід', labelRu: 'Пара-арамид' },
    { id: 'antistatic', label: 'Антистатична', labelRu: 'Антистатическая' },
    { id: 'Modacrylic/Lyocell/Static-Control™', label: 'Модакрил/Ліоцел/Static-Control™', labelRu: 'Модакрил/Лиоцелл/Static-Control™' },
    { id: 'Nomex®/Kevlar®/Anti-Static', label: 'Nomex®/Kevlar®/Anti-Static', labelRu: 'Nomex®/Kevlar®/Anti-Static' },
    { id: 'Nomex®/Para-Aramid/p140', label: 'Nomex®/Para-Aramid/p140', labelRu: 'Nomex®/Para-Aramid/p140' },
    { id: 'PBI®/Kevlar®/Antistatic', label: 'PBI®/Kevlar®/Antistatic', labelRu: 'PBI®/Kevlar®/Antistatic' },
    { id: 'Lenzing FR®/Aramid', label: 'Lenzing FR®/Aramid', labelRu: 'Lenzing FR®/Aramid' },
    { id: 'Para-aramid/Solid polymer coating', label: 'Para-aramid/Solid polymer coating', labelRu: 'Para-aramid/Solid polymer coating' },
    { id: 'FR Rayon/пара-арамід/поліамід/антистатик', label: 'FR Rayon/пара-арамід/поліамід/антистатик', labelRu: 'FR Rayon/пара-арамід/поліамід/антистатик' },
    { id: 'MAC', label: 'MAC', labelRu: 'MAC' },
    { id: 'OWR', label: 'МВО', labelRu: 'МВО' },
];

export const getCompositionOption = (id) => {
    if (id === 'cotton') return COMPOSITION_OPTIONS.find(o => o.id === 'cotton_100') || COMPOSITION_OPTIONS.find(o => o.id === 'cotton');
    if (id === 'polyester') return COMPOSITION_OPTIONS.find(o => o.id === 'poly_100') || COMPOSITION_OPTIONS.find(o => o.id === 'polyester');
    if (id === 'antistatic' || id === 'Антистатична') return COMPOSITION_OPTIONS.find(o => o.id === 'antistatic');
    if (typeof id === 'string' && id.toUpperCase() === 'OWR') return COMPOSITION_OPTIONS.find(o => o.id === 'OWR');
    return COMPOSITION_OPTIONS.find(o => o.id === id);
};

/**
 * Composition keys that only mark presence (value 1), shown by name without %.
 * All other keys are percentages (e.g. "1% Антистатична", "1% Спандекс").
 * Must match CATALOG_COMPOSITION_FLAGS in the CRM API and the CRM form.
 */
export const FLAG_KEYS = new Set([
    'OWR',
    'Modacrylic/Lyocell/Static-Control™',
    'Nomex®/Kevlar®/Anti-Static',
    'Nomex®/Para-Aramid/p140',
    'PBI®/Kevlar®/Antistatic',
    'Lenzing FR®/Aramid',
    'Para-aramid/Solid polymer coating',
    'FR Rayon/пара-арамід/поліамід/антистатик',
]);

export const getCompositionParts = (compObj, lang) => {
    if (!compObj) return [];
    if (typeof compObj === 'string') return [compObj];

    return Object.entries(compObj)
        .filter(([key, value]) => Number(value) > 0)
        .map(([key, value]) => {
            const opt = COMPOSITION_OPTIONS.find(o => o.id === key || (typeof o.id === 'string' && o.id.toLowerCase() === key.toLowerCase()));
            let name = opt ? (lang === 'ua' ? opt.label : opt.labelRu) : key;

            if (key.toUpperCase() === 'OWR' || FLAG_KEYS.has(key)) return `${name}`;
            return `${value}%\u00A0${name}`;
        });
};

export const formatComposition = (compObj, lang) => {
    return getCompositionParts(compObj, lang).join(', ');
};

export const isAntistaticProduct = (product) => {
    const comp = product?.attributes?.composition;
    if (comp) {
        if (typeof comp === 'string') {
            if (/anti-?static|static-?control|antistatic|антистатик/i.test(comp)) {
                return true;
            }
        } else if (typeof comp === 'object') {
            const hasStatic = Object.entries(comp).some(([k, v]) => {
                const matchesKey = /anti-?static|static-?control|antistatic|антистатик/i.test(k);
                if (matchesKey && Number(v) > 0) return true;
                if (typeof v === 'string' && /anti-?static|static-?control|antistatic|антистатик/i.test(v)) return true;
                return false;
            });
            if (hasStatic) return true;
        }
    }

    if (Array.isArray(product?.attributes?.properties)) {
        if (product.attributes.properties.some(p => /anti-?static|static-?control|antistatic|антистатик/i.test(p))) {
            return true;
        }
    }

    return false;
};

export const isOWRProduct = (product) => {
    const comp = product?.attributes?.composition;
    if (comp) {
        if (typeof comp === 'string') {
            if (/\b(owr|мво)\b/i.test(comp)) {
                return true;
            }
        } else if (typeof comp === 'object') {
            const hasOWR = Object.entries(comp).some(([k, v]) => {
                const matchesKey = /^owr$/i.test(k.trim());
                if (matchesKey && (Number(v) === 1 || Number(v) > 0 || String(v).trim() === '1')) return true;
                return false;
            });
            if (hasOWR) return true;
        }
    }

    if (Array.isArray(product?.attributes?.properties)) {
        if (product.attributes.properties.some(p => /\b(owr|мво)\b/i.test(p))) {
            return true;
        }
    }

    return false;
};

export const getProductCompositionGroups = (product) => {
    const comp = product?.attributes?.composition;
    if (!comp && !isAntistaticProduct(product) && !isOWRProduct(product)) return [];

    let cotton = 0;
    let polyester = 0;
    const otherKeys = [];

    if (typeof comp === 'object') {
        cotton = Number(comp.cotton) || 0;
        polyester = Number(comp.polyester) || 0;
        Object.entries(comp).forEach(([k, v]) => {
            if (k !== 'cotton' && k !== 'polyester' && Number(v) > 0) {
                otherKeys.push(k);
            }
        });
    } else if (typeof comp === 'string') {
        const cMatch = comp.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:бавовн|хлопок|cotton)/i);
        const pMatch = comp.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:поліест|полиэст|polyester)/i);
        if (cMatch) {
            cotton = parseFloat(cMatch[1].replace(',', '.'));
        } else if (/100%\s*(?:бавовн|хлопок|cotton)/i.test(comp)) {
            cotton = 100;
        }

        if (pMatch) {
            polyester = parseFloat(pMatch[1].replace(',', '.'));
        } else if (/100%\s*(?:поліест|полиэст|polyester)/i.test(comp)) {
            polyester = 100;
        }

        if (cotton === 0 && polyester === 0) {
            otherKeys.push(comp);
        }
    }

    const groups = [];

    // 1. бавовна: всі з 100% бавовна
    if (cotton >= 98 && polyester === 0) {
        groups.push('cotton_100');
    }

    // 2. бавовна/поліестр: всі з бавовна > 50%
    if (cotton >= 50 && cotton < 98 && (polyester > 0 || cotton < 100)) {
        groups.push('cotton_poly');
    }

    // 3. поліестр/бавовна: всі з бавовна < 50%
    if (cotton > 0 && cotton <= 50 && polyester > 0) {
        groups.push('poly_cotton');
    }

    // 4. поліестр: всі з 100% поліестр
    if (polyester >= 98 && cotton === 0) {
        groups.push('poly_100');
    }

    // Антистатична: всі тканини що містять Anti-Static або Static-Control™ або antistatic
    if (isAntistaticProduct(product)) {
        groups.push('antistatic');
    }

    // OWR: всі тканини що містять OWR
    if (isOWRProduct(product)) {
        groups.push('OWR');
    }

    // Інші волокна (якщо присутні)
    otherKeys.forEach(k => {
        if (k !== 'antistatic' && k !== 'spandex' && k.toUpperCase() !== 'OWR') {
            groups.push(k);
        }
    });

    return [...new Set(groups)];
};
