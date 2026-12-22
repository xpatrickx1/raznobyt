import fire from './fire.jsx';
import fire_ru from './fire_ru.jsx';
import army from './army.jsx';
import army_ru from './army_ru.jsx';

export const textByCategory = {
    // personal (сфера послуг): текст замінено текстом хвилі 1 (categoryText/wave1, T-20261127-02)
    // workwear, medical, industrial: тексти замінено текстами хвилі 2 (categoryText/wave2, 2026-12-22);
    // старі файли workwear*.jsx, medical*.jsx, industrial*.jsx не видалялись
    fire: {
        ua: fire,
        ru: fire_ru
    },
    army: {
        ua: army,
        ru: army_ru
    }
};

