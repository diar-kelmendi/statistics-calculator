// Gjuha e faqes: shqip, anglisht ose turqisht.
let lang = ['en', 'tr'].includes(localStorage.getItem('lang')) ? localStorage.getItem('lang') : 'sq';

const t = (sq, en, tr) => ({ sq, en, tr })[lang];

// Tekstet e HTML: shqipja është në faqe, të tjerat te atributet data-en* dhe data-tr*.
function translatePage() {
    document.documentElement.lang = lang;
    document.title = t('Kalkulatori i Statistikave', 'Statistics Calculator', 'İstatistik Hesaplayıcı');

    document.querySelectorAll('[data-en]').forEach(element => {
        element.dataset.sq ??= element.textContent;
        element.textContent = t(element.dataset.sq, element.dataset.en, element.dataset.tr);
    });

    ['placeholder', 'aria-label'].forEach(attribute => {
        document.querySelectorAll(`[data-en-${attribute}]`).forEach(element => {
            const original = 'data-sq-' + attribute;
            if (!element.hasAttribute(original)) element.setAttribute(original, element.getAttribute(attribute));
            element.setAttribute(attribute, t(element.getAttribute(original), element.getAttribute('data-en-' + attribute),
                element.getAttribute('data-tr-' + attribute)));
        });
    });
}
