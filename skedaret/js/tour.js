// Mirëseardhja dhe turneu: errëson faqen, ndriçon një pjesë dhe e shpjegon.

// target: null = ekrani i mirëseardhjes
const TOUR = [
    {
        target: null,
        title: () => t('Mirë se vini! 👋', 'Welcome! 👋', 'Hoş geldiniz! 👋'),
        text: () => t('Ky kalkulator gjen mesataren, medianën, modën dhe kuartilet, dhe vizaton diagrame. Dëshironi një udhëzim të shkurtër?',
            'This calculator finds the mean, median, mode and quartiles, and draws charts. Would you like a quick tour?',
            'Bu hesaplayıcı ortalama, medyan, mod ve çeyrekleri bulur, grafik çizer. Kısa bir tur ister misiniz?')
    },
    {
        target: '#numbers',
        title: () => t('Këtu shkruani të dhënat', 'Put your data here', 'Verilerinizi buraya yazın'),
        text: () => t('Shkruani numrat të ndarë me presje, p.sh. 4, 8, 15. Për numra dhjetorë përdorni pikë: 2.5.',
            'Type your numbers separated by commas, for example 4, 8, 15. Use a dot for decimals: 2.5.',
            'Sayıları virgülle ayırarak yazın, örneğin 4, 8, 15. Ondalık sayılar için nokta kullanın: 2.5.')
    },
    {
        target: '.actions',
        title: () => t('Butonat', 'The buttons', 'Düğmeler'),
        text: () => t('"Llogarit" i tregon rezultatet. "Shembull" shkruan numra të rastit. "Pastro" fshin gjithçka.',
            '"Calculate" shows the results. "Example" fills in random numbers. "Clear" removes everything.',
            '"Hesapla" sonuçları gösterir. "Örnek" rastgele sayılar yazar. "Temizle" her şeyi siler.')
    },
    {
        target: '#form fieldset:nth-of-type(1)',
        title: () => t('Zgjidhni vlerat', 'Choose the values', 'Değerleri seçin'),
        text: () => t('Shënoni vetëm vlerat që ju duhen.', 'Tick only the values you need.', 'Yalnızca ihtiyacınız olan değerleri işaretleyin.')
    },
    {
        target: '#form fieldset:nth-of-type(2)',
        title: () => t('Zgjidhni diagramet', 'Choose the charts', 'Grafikleri seçin'),
        text: () => t('Diagrami shtyllor, histogrami dhe diagrami rrethor.', 'Bar chart, histogram and pie chart.', 'Sütun grafiği, histogram ve daire grafiği.')
    },
    {
        target: '#output',
        title: () => t('Rezultatet', 'Results', 'Sonuçlar'),
        text: () => t('Vlerat dhe diagramet shfaqen këtu pasi të shtypni "Llogarit".',
            'The values and charts appear here after you press "Calculate".',
            '"Hesapla" düğmesine bastıktan sonra değerler ve grafikler burada görünür.')
    },
    {
        target: '.header-buttons',
        title: () => t('Gjuha dhe pamja', 'Language and theme', 'Dil ve görünüm'),
        text: () => t('Ndërroni gjuhën, kaloni në pamje të errët ose të çelët, ose shtypni "?" për ta parë prapë këtë udhëzim.',
            'Change the language, switch between light and dark, or press "?" to see this tour again.',
            'Dili değiştirin, açık ve koyu görünüm arasında geçiş yapın veya turu yeniden görmek için "?" düğmesine basın.')
    },
    {
        target: '#assistantToggle',
        title: () => t('Ndihmësi', 'The assistant', 'Yardımcı'),
        text: () => t('Keni pyetje? Hapeni ndihmësin dhe pyeteni.', 'Have a question? Open the assistant and ask.', 'Sorunuz mu var? Yardımcıyı açıp sorun.')
    }
];

let tourStep = 0;
let typing = null;

// Te hapi i parë numrat "shkruhen vetë" si shembull (vetëm te placeholder, jo te të dhënat).
function typeDemo(on) {
    const box = $('numbers');
    if (typing) {
        clearInterval(typing.timer);
        box.placeholder = typing.original;
        typing = null;
    }
    if (!on || box.value) return;

    const sample = '4, 8, 15, 16, 23, 42';
    let length = 0;
    typing = { original: box.placeholder };
    typing.timer = setInterval(() => {
        length = (length + 1) % (sample.length + 8); // pak pauzë në fund
        box.placeholder = sample.slice(0, length) + '|';
    }, 140);
}

// Vendos kutinë e ndriçuar mbi pjesën e faqes dhe kartën pranë saj.
function placeTour() {
    const spot = $('tourSpot');
    const card = $('tourCard');
    const target = TOUR[tourStep].target && document.querySelector(TOUR[tourStep].target);
    const width = document.documentElement.clientWidth;
    const height = innerHeight;
    const gap = 12;
    const cardWidth = card.offsetWidth;
    const cardHeight = card.offsetHeight;
    const clamp = (value, max) => Math.max(gap, Math.min(value, max - gap));
    const put = (element, left, top) => Object.assign(element.style, { left: left + 'px', top: top + 'px' });

    spot.classList.toggle('none', !target);
    $('tourHand').hidden = !target;
    if (!target) {
        put(spot, width / 2, height / 2);
        Object.assign(spot.style, { width: '0px', height: '0px' });
        put(card, (width - cardWidth) / 2, clamp((height - cardHeight) / 2, height - cardHeight));
        return;
    }

    // Lëviz faqen që pjesa të duket (përveç butonit që rri gjithmonë në ekran).
    let box = target.getBoundingClientRect();
    let top = box.top;
    if (getComputedStyle(target).position !== 'fixed') {
        const room = Math.max(16, Math.min((height - box.height) / 2, 120));
        const max = document.documentElement.scrollHeight - height;
        const goal = Math.max(0, Math.min(scrollY + box.top - room, max));
        top -= goal - scrollY;
        scrollTo({ top: goal, behavior: 'smooth' });
    }

    const pad = 6;
    const area = { left: Math.max(4, box.left - pad), top: Math.max(4, top - pad) };
    area.right = Math.min(width - 4, box.right + pad);
    area.bottom = Math.min(height - 4, top + box.height + pad);

    let left;
    let cardTop;
    if (height - area.bottom >= cardHeight + 2 * gap) {          // poshtë
        left = clamp(area.left, width - cardWidth);
        cardTop = area.bottom + gap;
    } else if (area.top >= cardHeight + 2 * gap) {               // sipër
        left = clamp(area.left, width - cardWidth);
        cardTop = area.top - cardHeight - gap;
    } else if (width - area.right >= cardWidth + 2 * gap) {      // djathtas
        left = area.right + gap;
        cardTop = clamp(area.top, height - cardHeight);
    } else if (area.left >= cardWidth + 2 * gap) {               // majtas
        left = area.left - cardWidth - gap;
        cardTop = clamp(area.top, height - cardHeight);
    } else if (height < 520 && width >= cardWidth + 260) {       // telefon i shtrirë: karta anash
        left = width - cardWidth - gap;
        cardTop = (height - cardHeight) / 2;
        area.right = Math.min(area.right, left - gap);
    } else {                                                     // ekran i vogël: karta poshtë
        left = (width - cardWidth) / 2;
        cardTop = height - cardHeight - gap;
        area.bottom = Math.min(area.bottom, cardTop - gap);
    }

    put(spot, area.left, area.top);
    Object.assign(spot.style, { width: area.right - area.left + 'px', height: Math.max(0, area.bottom - area.top) + 'px' });
    put($('tourHand'), area.right - 34, area.bottom - 30);
    put(card, left, cardTop);
}

function showStep(step) {
    tourStep = step;
    const welcome = step === 0;
    const last = step === TOUR.length - 1;

    $('tourTitle').textContent = TOUR[step].title();
    $('tourText').textContent = TOUR[step].text();
    $('tourCount').textContent = welcome ? '' : `${step} / ${TOUR.length - 1}`;
    $('tourSkip').textContent = t('Anashkalo', 'Skip', 'Atla');
    $('tourSkip').hidden = last;
    $('tourBack').textContent = t('Mbrapa', 'Back', 'Geri');
    $('tourBack').hidden = welcome;
    $('tourNext').textContent = welcome ? t('Fillo', 'Start', 'Başla') : last ? t('Përfundo', 'Finish', 'Bitir') : t('Tjetra', 'Next', 'İleri');
    $('tourLangs').hidden = !welcome;
    $('tourLangs').querySelectorAll('button').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    });

    // Rifillo animacionin e kartës
    const card = $('tourCard');
    card.classList.remove('pop');
    void card.offsetWidth;
    card.classList.add('pop');

    typeDemo(TOUR[step].target === '#numbers');
    placeTour();
    $('tourNext').focus({ preventScroll: true });
}

function startTour() {
    setAssistant(false);
    document.documentElement.classList.add('tour-open');
    $('tour').showModal();
    showStep(0);
}

function endTour() {
    localStorage.setItem('tourSeen', '1');
    typeDemo(false);
    $('tour').close();
    document.documentElement.classList.remove('tour-open');
    scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('DOMContentLoaded', () => {
    $('tourNext').addEventListener('click', () => tourStep === TOUR.length - 1 ? endTour() : showStep(tourStep + 1));
    $('tourBack').addEventListener('click', () => showStep(tourStep - 1));
    $('tourSkip').addEventListener('click', endTour);
    $('tour').addEventListener('cancel', event => { // tasti Esc
        event.preventDefault();
        endTour();
    });
    $('tourButton').addEventListener('click', startTour);
    $('tourLangs').querySelectorAll('button').forEach(button => {
        button.addEventListener('click', () => {
            document.querySelector(`#langSwitch [data-lang="${button.dataset.lang}"]`).click();
            showStep(0);
        });
    });
    addEventListener('resize', () => {
        if ($('tour').open) placeTour();
    });

    if (!localStorage.getItem('tourSeen')) startTour();
});
