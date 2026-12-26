// Faqja: rezultatet, butonat dhe tema

let currentNumbers = null;

function renderStats(numbers) {
    const n = numbers.length;
    const q1 = calculateQuartile(numbers, 1);
    const q3 = calculateQuartile(numbers, 3);
    const mode = calculateMode(numbers);
    const mean = calculateMean(numbers);
    const show = x => x === null ? '—' : format(x);

    const stats = {
        mean: [t('Mesatarja', 'Mean', 'Ortalama'), (mean.rounded ? '≈ ' : '') + format(mean.value)],
        mode: [t('Moda', 'Mode', 'Mod (tepe değer)'), mode.length ? mode.map(format).join(', ') : t('Nuk ka modë', 'No mode', 'Mod yok')],
        range: [t('Rangu', 'Range', 'Açıklık'), format(calculateRange(numbers))],
        median: [t('Mediana (Q2)', 'Median (Q2)', 'Medyan (Q2)'), format(calculateMedian(numbers))],
        q1: [t('Kuartili i parë (Q1)', 'First quartile (Q1)', 'Alt çeyrek (Q1)'), show(q1)],
        q3: [t('Kuartili i tretë (Q3)', 'Third quartile (Q3)', 'Üst çeyrek (Q3)'), show(q3)],
        iqr: [t('Diferenca ndërkuartilore (Q3 − Q1)', 'Interquartile range (Q3 − Q1)', 'Çeyrekler açıklığı (Q3 − Q1)'), q1 === null ? '—' : format(q3.sub(q1))]
    };

    $('stats').replaceChildren(...[...document.querySelectorAll('[data-stat]:checked')].map(box => {
        const [name, value] = stats[box.dataset.stat];
        const tile = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = name;
        dd.textContent = value;
        tile.append(dt, dd);
        return tile;
    }));

    $('summary').textContent =
        t(`${n} vlera · minimumi ${format(numbers[0])} · maksimumi ${format(numbers[n - 1])}`,
            `${n} values · minimum ${format(numbers[0])} · maximum ${format(numbers[n - 1])}`, `${n} değer · en küçük ${format(numbers[0])} · en büyük ${format(numbers[n - 1])}`);
    $('sorted').textContent = t('Të renditura: ', 'Sorted: ', 'Sıralı: ') + numbers.map(format).join(', ');
}

function render() {
    if (!currentNumbers) return;

    $('empty').hidden = true;
    $('results').hidden = false;
    renderStats(currentNumbers);

    const sections = [
        ['barChartCheckbox', 'barCard', showBarChart],
        ['histogramCheckbox', 'histogramCard', showHistogram],
        ['pieChartCheckbox', 'pieCard', showPieChart]
    ];

    const colors = theme();
    sections.forEach(([checkbox, card, show]) => {
        const wanted = $(checkbox).checked;
        $(card).hidden = !wanted;
        if (!wanted) return;

        if (window.Chart) {
            show(currentNumbers, colors);
        } else {
            $(card).querySelector('.chart').textContent =
                t('Diagrami nuk u ngarkua. Kopjoni tërë dosjen, jo vetëm skedarin HTML.',
                    'The chart did not load. Copy the whole folder, not only the HTML file.', 'Grafik yüklenemedi. Yalnızca HTML dosyasını değil, klasörün tamamını kopyalayın.');
        }
    });
}

// Zgjedhja e përdoruesit për "2,5" ose "1 000", vetëm për tekstin për të cilin u zgjodh.
let readingChoice = null;

function showMessage(message) {
    $('error').textContent = message;
    $('error').hidden = !message;
}

const READING_BUTTONS = { thousands: 'readAsThousands', separate: 'readAsSeparate' };

function showAmbiguity(tokens) {
    $('ambiguity').hidden = !tokens.length;
    if (!tokens.length) return;
    const shown = tokens.slice(0, 3).join(t(' dhe ', ' and ', ' ve '));
    const example = readings(tokens[0]);

    $('ambiguityText').textContent = t(`Të dhënat përmbajnë ${shown}. Si duhet të lexohet?`,
        `Your data contains ${shown}. How should this be read?`, `Verilerinizde ${shown} var. Nasıl okunsun?`);
    $('readAsThousands').textContent = t(`Lexoje si ${format(example.thousands)}`, `Read as ${format(example.thousands)}`, `${format(example.thousands)} olarak oku`);
    $('readAsSeparate').textContent = t(`Lexoje si numra të veçantë (${example.separate.join(' dhe ')})`,
        `Read as separate numbers (${example.separate.join(' and ')})`, `Ayrı sayılar olarak oku (${example.separate.join(' ve ')})`);
}

function calculateStatistics() {
    const text = $('numbers').value;
    const choice = readingChoice && readingChoice.text === text ? readingChoice.mode : null;
    const { numbers, invalid, tooLong, ambiguous } = parseNumbers(text, choice);
    let message = '';

    if (invalid.length) {
        message = t('Këto nuk janë numra: ', 'These are not numbers: ', 'Bunlar sayı değil: ') + invalid.slice(0, 5).join('; ') +
            t('. Ndani vlerat me presje, pikëpresje, rresht të ri ose hapësira.',
                '. Separate values with commas, semicolons, new lines or spaces.', '. Değerleri virgül, noktalı virgül, yeni satır veya boşlukla ayırın.');
    } else if (tooLong.length) {
        message = t('Këta numra janë shumë të gjatë ose shumë të mëdhenj: ', 'These numbers are too long or too large: ', 'Bu sayılar çok uzun veya çok büyük: ') +
            tooLong.slice(0, 5).join('; ') +
            t('. Përdorni së shumti 15 shifra domethënëse dhe vlera mes −10¹⁵ dhe 10¹⁵.',
                '. Use at most 15 significant digits and values between −10¹⁵ and 10¹⁵.', '. En fazla 15 anlamlı basamak ve −10¹⁵ ile 10¹⁵ arasında değerler kullanın.');
    } else if (!ambiguous.length && !numbers.length) {
        message = t('Shënoni së paku një numër.', 'Enter at least one number.', 'En az bir sayı girin.');
    }

    showMessage(message);
    showAmbiguity(message ? [] : ambiguous);

    // Pa llogaritur derisa përdoruesi të zgjedhë si lexohen numrat.
    const ok = !message && !ambiguous.length;
    currentNumbers = ok ? numbers : null;
    $('empty').hidden = ok;
    $('results').hidden = !ok;
    render();
}

function clearAll() {
    currentNumbers = null;
    $('numbers').value = '';
    readingChoice = null;
    $('error').hidden = true;
    $('ambiguity').hidden = true;
    $('results').hidden = true;
    $('empty').hidden = false;
    $('numbers').focus();
}

/* ---------- Tema e errët ---------- */

function setTheme(dark) {
    document.body.classList.toggle('dark-mode', dark);
    $('darkModeToggle').textContent = dark ? '🌞' : '🌙';
}

// Tema e re hapet si rreth nga butoni. Shfletuesit e vjetër e ndërrojnë menjëherë.
function toggleTheme() {
    const dark = !document.body.classList.contains('dark-mode');
    localStorage.setItem('darkMode', dark ? 'enabled' : 'disabled');

    const apply = () => {
        setTheme(dark);
        chartAnimation = false;
        render();
        chartAnimation = true;
    };

    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        apply();
        return;
    }

    const box = $('darkModeToggle').getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    document.startViewTransition(apply).ready.then(() => {
        document.documentElement.animate(
            { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: 600, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {}); // klikim i ri para se të mbarojë animacioni
}

function showLanguage() {
    translatePage();
    document.querySelectorAll('#langSwitch button').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    });
}

document.addEventListener('DOMContentLoaded', () => {
    showLanguage();

    document.querySelectorAll('#langSwitch button').forEach(button => {
        button.addEventListener('click', () => {
            if (button.dataset.lang === lang) return;
            lang = button.dataset.lang;
            localStorage.setItem('lang', lang);
            showLanguage();
            resetAssistant();
            if (!$('error').hidden || !$('ambiguity').hidden) calculateStatistics();
            render();
        });
    });

    const saved = localStorage.getItem('darkMode');
    setTheme(saved ? saved === 'enabled' : matchMedia('(prefers-color-scheme: dark)').matches);

    $('darkModeToggle').addEventListener('click', toggleTheme);

    $('form').addEventListener('submit', event => {
        event.preventDefault();
        calculateStatistics();
    });

    $('form').addEventListener('change', event => {
        if (event.target.type === 'checkbox') render();
    });

    $('numbers').addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            calculateStatistics();
        }
    });

    $('exampleButton').addEventListener('click', () => {
        // 15 deri në 20 numra të rastit nga 1 deri në 50
        const count = 15 + Math.floor(Math.random() * 6);
        $('numbers').value = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 50)).join(', ');
        calculateStatistics();
    });

    $('clearButton').addEventListener('click', clearAll);

    Object.entries(READING_BUTTONS).forEach(([mode, id]) => {
        $(id).addEventListener('click', () => {
            readingChoice = { text: $('numbers').value, mode };
            calculateStatistics();
        });
    });
});
