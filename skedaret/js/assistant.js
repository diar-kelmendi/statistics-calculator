// Ndihmësi: paneli dhe përgjigjet e gatshme (punojnë pa internet).
// Kur AI është i lidhur (shih ai.js), pyetjet i shkojnë atij; përgjigjet e gatshme mbeten rezervë.

// Pa shkronja të mëdha dhe pa ë/ç, që "Mediana" dhe "mediana", "çka" dhe "cka" të njihen njësoj.
const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

const shortList = values => values.length <= 30
    ? values.map(format).join(', ')
    : values.slice(0, 30).map(format).join(', ') + ', …';

const inBrackets = x => toDec(x).isNegative() ? `(${format(x)})` : format(x);

// Shton shembullin me të dhënat e përdoruesit, nëse janë llogaritur.
function withData(definition, example) {
    if (!currentNumbers) {
        return definition + t('\n\nShënoni të dhënat dhe shtypni "Llogarit" që t\'jua tregoj me numrat tuaj.',
            '\n\nEnter your data and press "Calculate" so I can show you with your numbers.', '\n\nKendi sayılarınızla göstermem için verilerinizi girip "Hesapla" düğmesine basın.');
    }
    return definition + '\n\n' + example(currentNumbers);
}

function explainQuartile(which) {
    const name = which === 1 ? t('Kuartili i parë (Q1)', 'The first quartile (Q1)', 'Alt çeyrek (Q1)') : t('Kuartili i tretë (Q3)', 'The third quartile (Q3)', 'Üst çeyrek (Q3)');
    const halfName = which === 1 ? t('poshtme', 'lower', 'alt') : t('sipërme', 'upper', 'üst');
    return withData(
        t(`${name} është mediana e gjysmës së ${halfName} të të dhënave të renditura. Kur numri i vlerave është tek, vlera e mesit nuk hyn në asnjërën gjysmë.`, `${name} is the median of the ${halfName} half of the sorted data. When the number of values is odd, the middle value is left out of both halves.`, `${name}, sıralı verilerin ${halfName} yarısının medyanıdır. Değer sayısı tek olduğunda ortadaki değer iki yarıya da katılmaz.`),
        a => {
            const half = Math.floor(a.length / 2);
            if (!half) return t('Duhen së paku 2 vlera për të gjetur kuartilet.', 'At least 2 values are needed to find quartiles.', 'Çeyrekleri bulmak için en az 2 değer gerekir.');
            const part = which === 1 ? a.slice(0, half) : a.slice(a.length - half);
            return t(`Gjysma e ${halfName}: ${shortList(part)}\nQ${which} = ${format(calculateMedian(part))}`, `The ${halfName} half: ${shortList(part)}\nQ${which} = ${format(calculateMedian(part))}`, `${halfName === 'alt' ? 'Alt' : 'Üst'} yarı: ${shortList(part)}\nQ${which} = ${format(calculateMedian(part))}`);
        }
    );
}

// Renditja ka rëndësi: temat më specifike vijnë para atyre të përgjithshme.
const topics = [
    {
        pattern: /nderkuartil|\biqr\b|interquartile|ceyrek\w* aciklig\w*|ceyrekler arasi/g,
        reply: () => withData(
            t('Diferenca ndërkuartilore (IQR) = Q3 − Q1. Tregon sa është e përhapur gjysma e mesit e të dhënave.', 'Interquartile range (IQR) = Q3 − Q1. It shows how spread out the middle half of the data is.', 'Çeyrekler açıklığı (IQR) = Q3 − Q1. Verilerin ortadaki yarısının ne kadar yayıldığını gösterir.'),
            a => a.length < 2
                ? t('Duhen së paku 2 vlera.', 'At least 2 values are needed.', 'En az 2 değer gerekir.')
                : `IQR = ${format(calculateQuartile(a, 3))} − ${inBrackets(calculateQuartile(a, 1))} = ${format(calculateQuartile(a, 3).sub(calculateQuartile(a, 1)))}`
        )
    },
    { pattern: /\bq1\b|kuartili\w* (i )?(pare|1)|first quartile|(birinci|alt|1\.) ceyre\w*/g, reply: () => explainQuartile(1) },
    { pattern: /\bq3\b|kuartili\w* (i )?(trete|3)|third quartile|(ucuncu|ust|3\.) ceyre\w*/g, reply: () => explainQuartile(3) },
    { pattern: /kuartil\w*|quartile\w*|ceyre[kg]\w*/g, reply: () => explainQuartile(1) + '\n\n' + explainQuartile(3) },
    {
        pattern: /histogram\w*|\bklas\w*|\bclass(es)?\b|\bsinif\w*/g,
        reply: () => withData(
            t('Histogrami i grupon vlerat në klasa (intervale). Lartësia e çdo shtylle tregon sa vlera bien në atë klasë, dhe shtyllat preken mes vete. [10, 15) do të thotë: nga 10 deri në 15, pa e përfshirë 15.', 'A histogram groups values into classes (intervals). The height of each bar shows how many values fall in that class, and the bars touch. [10, 15) means from 10 up to 15, not including 15.', 'Histogram değerleri sınıflara (aralıklara) ayırır. Her sütunun yüksekliği o sınıfa kaç değer düştüğünü gösterir ve sütunlar birbirine değer. [10, 15): 10\'dan 15\'e kadar, 15 dahil değil.'),
            a => t('Klasat tuaja:', 'Your classes:', 'Sınıflarınız:') + '\n' + makeBins(a).map(b => `${binLabel(b)}: ${b.count}`).join('\n')
        )
    },
    {
        pattern: /shtyllor\w*|bar chart|sutun grafi\w*/g,
        reply: () => t('Diagrami shtyllor ka nga një shtyllë për secilën vlerë. Lartësia e shtyllës tregon sa herë përsëritet ajo vlerë.', 'A bar chart has one bar for each value. The height of the bar shows how many times that value appears.', 'Sütun grafiğinde her değer için bir sütun vardır. Sütunun yüksekliği o değerin kaç kez görüldüğünü gösterir.')
    },
    {
        pattern: /rrethor\w*|pie chart|(daire|pasta) grafi\w*/g,
        reply: () => t('Diagrami rrethor tregon pjesën që zë secila vlerë (ose klasë). Këndi i pjesës = frekuenca ÷ numri i vlerave × 360°.', 'A pie chart shows the share of each value (or class). Slice angle = frequency ÷ number of values × 360°.', 'Daire grafiği her değerin (veya sınıfın) payını gösterir. Dilimin açısı = frekans ÷ değer sayısı × 360°.')
    },
    {
        pattern: /skajshm\w*|outlier\w*|te jashtezakonshme|aykiri\w*/g,
        reply: () => withData(
            t('Një vlerë quhet e skajshme (outlier) kur është më e vogël se Q1 − 1.5 × IQR ose më e madhe se Q3 + 1.5 × IQR.', 'A value is an outlier when it is smaller than Q1 − 1.5 × IQR or larger than Q3 + 1.5 × IQR.', 'Bir değer Q1 − 1.5 × IQR\'den küçük veya Q3 + 1.5 × IQR\'den büyükse aykırı değerdir.'),
            a => {
                if (a.length < 2) return t('Duhen së paku 2 vlera.', 'At least 2 values are needed.', 'En az 2 değer gerekir.');
                const q1 = calculateQuartile(a, 1);
                const q3 = calculateQuartile(a, 3);
                const step = q3.sub(q1).mul(Dec.of('1.5'));
                const low = q1.sub(step);
                const high = q3.add(step);
                const found = a.filter(x => Dec.of(x).cmp(low) < 0 || Dec.of(x).cmp(high) > 0);
                return t(`Kufijtë: ${format(low)} dhe ${format(high)}.`, `Limits: ${format(low)} and ${format(high)}.`, `Sınırlar: ${format(low)} ve ${format(high)}.`) + '\n' +
                    (found.length ? t('Vlera të skajshme: ', 'Outliers: ', 'Aykırı değerler: ') + shortList(found) : t('Nuk ka vlera të skajshme.', 'There are no outliers.', 'Aykırı değer yok.'));
            }
        )
    },
    {
        pattern: /mesatar\w*|\bmean\b|average|ortalama\w*/g,
        reply: () => withData(
            t('Mesatarja është shuma e të gjitha vlerave, pjesëtuar me numrin e tyre.', 'The mean is the sum of all values divided by how many there are.', 'Ortalama, tüm değerlerin toplamının değer sayısına bölümüdür.'),
            a => {
                const mean = calculateMean(a);
                return `${format(calculateSum(a))} ÷ ${a.length} ${mean.rounded ? '≈' : '='} ${format(mean.value)}`;
            }
        )
    },
    {
        pattern: /median\w*|\bq2\b|medyan\w*|ortanca\w*/g,
        reply: () => withData(
            t('Mediana (Q2) është vlera në mes, pasi të dhënat të renditen. Nëse numri i vlerave është çift, merret mesatarja e dy vlerave në mes.', 'The median (Q2) is the middle value once the data is sorted. If the number of values is even, take the mean of the two middle values.', 'Medyan (Q2), veriler sıralandıktan sonra ortadaki değerdir. Değer sayısı çiftse ortadaki iki değerin ortalaması alınır.'),
            a => {
                const mid = Math.floor(a.length / 2);
                const calculation = a.length % 2
                    ? t(`Vlera në mes (e ${mid + 1}-ta nga ${a.length}) është ${format(a[mid])}.`, `The middle value (number ${mid + 1} of ${a.length}) is ${format(a[mid])}.`, `Ortadaki değer (${a.length} değerden ${mid + 1}. sıradaki): ${format(a[mid])}.`)
                    : t('Dy vlerat në mes', 'The two middle values', 'Ortadaki iki değer') + `: (${format(a[mid - 1])} + ${inBrackets(a[mid])}) ÷ 2 = ${format(calculateMedian(a))}`;
                return t('Të renditura: ', 'Sorted: ', 'Sıralı: ') + `${shortList(a)}\n${calculation}`;
            }
        )
    },
    {
        pattern: /\bmod(a|e|en|es|u|un)?\b|tepe deger\w*/g,
        reply: () => withData(
            t('Moda është vlera që përsëritet më shpesh. Mund të ketë më shumë se një modë. Nëse të gjitha vlerat janë të njëjta (së paku dy), ajo vlerë është moda. Nuk ka modë për një vlerë të vetme, ose kur vlera të ndryshme shfaqen të gjitha njëlloj herë.', 'The mode is the value that appears most often. There can be more than one mode. If all values are the same (at least two), that value is the mode. There is no mode for a single value, or when different values all appear the same number of times.', 'Mod, en sık görülen değerdir. Birden fazla mod olabilir. Tüm değerler aynıysa (en az iki tane), o değer moddur. Tek bir değer varsa ya da farklı değerlerin hepsi eşit sayıda görülüyorsa mod yoktur.'),
            a => {
                const mode = calculateMode(a);
                if (a.length === 1) return t('Keni vetëm një vlerë, prandaj nuk ka modë.', 'There is only one value, so there is no mode.', 'Yalnızca bir değer var, bu yüzden mod yok.');
                if (!mode.length) return t('Te të dhënat tuaja vlerat e ndryshme shfaqen të gjitha njëlloj herë, prandaj nuk ka modë.', 'The different values in your data all appear the same number of times, so there is no mode.', 'Verilerinizdeki farklı değerlerin hepsi eşit sayıda görülüyor, bu yüzden mod yok.');
                const times = a.filter(x => x === mode[0]).length;
                return mode.length > 1
                    ? t(`Moda: ${shortList(mode)} (secila nga ${times} herë)`, `Mode: ${shortList(mode)} (${times} times each)`, `Mod: ${shortList(mode)} (her biri ${times} kez)`)
                    : t(`Moda: ${shortList(mode)} (${times} herë)`, `Mode: ${shortList(mode)} (${times} times)`, `Mod: ${shortList(mode)} (${times} kez)`);
            }
        )
    },
    {
        pattern: /\brang\w*|\brange\b|amplitud\w*|\bacikli[kg]\w*|\branj\w*/g,
        reply: () => withData(
            t('Rangu është dallimi mes vlerës më të madhe dhe asaj më të vogël.', 'The range is the difference between the largest and smallest value.', 'Açıklık, en büyük değer ile en küçük değer arasındaki farktır.'),
            a => `${format(a[a.length - 1])} − ${inBrackets(a[0])} = ${format(calculateRange(a))}`
        )
    },
    {
        pattern: /frekuenc\w*|frequen\w*|dendur\w*|sa here|how many times|frekans\w*|sikli[kg]\w*|kac (kez|defa)/g,
        reply: () => withData(
            t('Frekuenca tregon sa herë shfaqet një vlerë.', 'Frequency is how many times a value appears.', 'Frekans, bir değerin kaç kez görüldüğüdür.'),
            a => frequencies(a).slice(0, 30).map(([value, count]) => `${format(value)}: ${count}`).join('\n')
        )
    },
    {
        pattern: /maksim\w*|maximum|\bmax\b|largest|biggest|me e madhe|me e madhja|en buyuk|maksimum/g,
        reply: () => withData(t('Maksimumi është vlera më e madhe.', 'The maximum is the largest value.', 'Maksimum en büyük değerdir.'), a => t('Maksimumi: ', 'Maximum: ', 'En büyük: ') + format(a[a.length - 1]))
    },
    {
        pattern: /minim\w*|\bmin\b|smallest|me e vogel|me e vogla|en kucuk/g,
        reply: () => withData(t('Minimumi është vlera më e vogël.', 'The minimum is the smallest value.', 'Minimum en küçük değerdir.'), a => t('Minimumi: ', 'Minimum: ', 'En küçük: ') + format(a[0]))
    },
    {
        pattern: /\bshum(a|en|es)\b|\bsum\b|\btoplam\w*/g,
        reply: () => withData(t('Shuma është mbledhja e të gjitha vlerave.', 'The sum is all values added together.', 'Toplam, tüm değerlerin toplanmasıdır.'), a => t('Shuma: ', 'Sum: ', 'Toplam: ') + format(calculateSum(a)))
    },
    {
        pattern: /sa vlera|sa numra|numri i vlerave|how many (values|numbers)|\bcount\b|kac (deger|sayi)\w*/g,
        reply: () => withData(t('Numri i vlerave shënohet me n.', 'The number of values is written as n.', 'Değer sayısı n ile gösterilir.'), a => `n = ${a.length}`)
    },
    {
        pattern: /si (te |t')?(shkruaj|shenoj|fus)\w*|how (do|to|can) (i )?(enter|type|write)|decimal\w*|dhjetor\w*|presje|comma|nasil (yaz|gir)\w*|ondalik\w*|virgul\w*/g,
        reply: () => t('Shkruani numrat te "Të dhënat", të ndarë me presje (mund edhe pikëpresje, rresht të ri ose hapësirë). Për numra dhjetorë përdorni pikë: 2.5, sepse 2,5 lexohet si dy vlera. Pastaj shtypni "Llogarit".', 'Type the numbers in "Data", separated by commas (semicolons, new lines and spaces work too). Use a dot for decimals: 2.5, because 2,5 is read as two values. Then press "Calculate".', 'Sayıları "Veriler" kutusuna virgülle ayırarak yazın (noktalı virgül, yeni satır ve boşluk da olur). Ondalık için nokta kullanın: 2.5, çünkü 2,5 iki değer olarak okunur. Sonra "Hesapla" düğmesine basın.')
    }
];

const help = () => t('Mund të më pyesni për: mesataren, modën, medianën, rangun, Q1, Q3, IQR, frekuencën, vlerat e skajshme dhe diagramet.',
    'You can ask me about: mean, mode, median, range, Q1, Q3, IQR, frequency, outliers and the charts.', 'Bana şunları sorabilirsiniz: ortalama, mod, medyan, açıklık, Q1, Q3, IQR, frekans, aykırı değerler ve grafikler.');

function answer(question) {
    let rest = normalize(question);

    // p.sh. "sa herë përsëritet 15?"
    const asked = rest.match(/(?:sa here|how many times|frekuenc|frequency)\D*?(-?\d+(?:\.\d+)?)/)
        // turqisht numri vjen para: "15 kaç kez"
        || rest.match(/(-?\d+(?:\.\d+)?)\D*?kac (?:kez|defa)/);
    if (asked && currentNumbers) {
        const value = Number(asked[1]);
        const times = currentNumbers.filter(x => x === value).length;
        return t(`Vlera ${format(value)} shfaqet ${times} herë.`, `The value ${format(value)} appears ${times} times.`, `${format(value)} değeri ${times} kez görülüyor.`);
    }

    const replies = [];
    topics.forEach(({ pattern, reply }) => {
        if (rest.search(pattern) === -1) return;
        rest = rest.replace(pattern, ' ');
        replies.push(reply());
    });

    if (replies.length) return replies.join('\n\n');
    if (/pershendetje|\btung\b|\bhello\b|\bhi\b|merhaba|\bselam\b/.test(rest)) return t('Përshëndetje! ', 'Hello! ', 'Merhaba! ') + help();
    if (/faleminderit|\bflm\b|\bthank|tesekkur|sagol/.test(rest)) return t('Me kënaqësi!', 'You\'re welcome!', 'Rica ederim!');
    return t('Këtë pyetje nuk e kuptova. ', 'I did not understand that question. ', 'Bu soruyu anlayamadım. ') + help();
}

/* ---------- Paneli ---------- */

function addMessage(text, sender) {
    const message = document.createElement('div');
    message.className = 'message ' + sender;
    message.textContent = text;
    $('messages').append(message);
    // Trego fillimin e përgjigjes së re
    $('messages').scrollTop = message.offsetTop - $('messages').offsetTop - 60;
    return message;
}

let waiting = false;

async function ask(question) {
    if (waiting) return;
    $('suggestions').hidden = true; // pas pyetjes së parë ka më shumë vend për bisedën
    addMessage(question, 'user');
    if (!ai.ready) {
        addMessage(answer(question), 'bot');
        return;
    }

    waiting = true;
    const message = addMessage(t('Duke menduar…', 'Thinking…', 'Düşünüyor…'), 'bot');
    // Mendimi i modelit shfaqet derisa vjen përgjigjja, pastaj mbyllet (mund të hapet prapë).
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    const thoughts = document.createElement('div');
    const reply = document.createElement('div');
    details.className = 'thinking';
    details.append(summary, thoughts);
    // Nëse përdoruesi është në fund të bisedës, ndiq tekstin e ri; nëse ka shkuar lart, mos e lëviz.
    const follow = update => {
        const box = $('messages');
        const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
        update();
        if (atEnd) box.scrollTop = box.scrollHeight;
    };
    const showThinking = text => follow(() => {
        if (!details.isConnected) {
            summary.textContent = t('Mendimi', 'Thinking', 'Düşünce');
            details.open = true;
            message.replaceChildren(details, reply);
        }
        thoughts.textContent = text;
        thoughts.scrollTop = thoughts.scrollHeight;
    });
    const showText = text => follow(() => {
        if (!details.isConnected) {
            message.textContent = text;
            return;
        }
        if (!reply.textContent) details.open = false;
        reply.textContent = text.trim();
    });

    // Nëse për 10 sekonda nuk vjen asgjë, paralajmëro (pritja vazhdon).
    const slow = setTimeout(() => follow(() => {
        message.textContent = t('⚠️ Interneti është i ngadaltë ose AI është i zënë. Ju lutem prisni…',
            '⚠️ The internet is slow or the AI is busy. Please wait…',
            '⚠️ İnternet yavaş veya yapay zekâ meşgul. Lütfen bekleyin…');
    }), 10000);
    const arrived = show => text => {
        clearTimeout(slow);
        show(text);
    };

    try {
        await askAI(question, arrived(showText), arrived(showThinking));
    } catch (error) {
        // Gabimet e tjera (lidhja, dritarja e mbyllur) nuk i tregohen përdoruesit me tekst teknik.
        const reason = error instanceof AIError ? error.message : describeError(0);
        message.textContent = `${reason}\n\n${t('Përgjigje e gatshme', 'Ready-made answer', 'Hazır cevap')}:\n${answer(question)}`;
    } finally {
        clearTimeout(slow);
        waiting = false;
    }
}

function setAssistant(open) {
    $('assistant').hidden = !open;
    $('assistantToggle').setAttribute('aria-expanded', String(open));
    if (open) $('question').focus();
}

function resetAssistant() {
    ai.history = [];
    $('messages').replaceChildren();
    $('suggestions').hidden = false;
    addMessage(t('Përshëndetje! ', 'Hello! ', 'Merhaba! ') + help(), 'bot');

    $('suggestions').replaceChildren(...[
        t('Si llogaritet mediana?', 'How is the median found?', 'Medyan nasıl bulunur?'),
        t('Shpjego Q1 dhe Q3', 'Explain Q1 and Q3', 'Q1 ve Q3\'ü açıkla'),
        t('Çka është histogrami?', 'What is a histogram?', 'Histogram nedir?'),
        t('A ka vlera të skajshme?', 'Are there any outliers?', 'Aykırı değer var mı?')
    ].map(text => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.addEventListener('click', () => ask(text));
        return button;
    }));
}

document.addEventListener('DOMContentLoaded', () => {
    resetAssistant();
    detectAI().then(() => { $('aiMode').hidden = !ai.ready; });

    document.querySelectorAll('input[name="aiMode"]').forEach(input => {
        input.checked = input.value === ai.mode;
        input.addEventListener('change', () => {
            ai.mode = input.value;
            localStorage.setItem('aiMode', ai.mode);
        });
    });

    $('assistantToggle').addEventListener('click', () => setAssistant($('assistant').hidden));
    $('assistantClose').addEventListener('click', () => setAssistant(false));
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') setAssistant(false);
    });

    $('assistantForm').addEventListener('submit', event => {
        event.preventDefault();
        const question = $('question').value.trim();
        if (!question || waiting) return;
        $('question').value = '';
        ask(question);
    });
});
