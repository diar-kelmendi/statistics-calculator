// AI përmes ndihmësit lokal. Punon vetëm kur faqja hapet me FaqjaKryesore.bat.

const ai = { ready: false, history: [], mode: localStorage.getItem('aiMode') === 'best' ? 'best' : 'fast' };

// Ndihmësi hapet vetëm te localhost, në portat 8765–8775 (shih helper.ps1).
// Diku tjetër (p.sh. në Netlify) nuk bëhet asnjë kërkesë dhe përdoren përgjigjet e gatshme.
const onHelper = location.hostname === 'localhost' && Number(location.port) >= 8765 && Number(location.port) <= 8775;

async function detectAI() {
    if (!onHelper) return false;
    try {
        const response = await fetch('api/status');
        ai.ready = response.ok && (await response.json()).ai === true;
    } catch {
        ai.ready = false;
    }
    return ai.ready;
}

// Vlerat llogariten nga faqja dhe i jepen modelit, që të mos i llogarisë vetë gabim.
function dataContext() {
    if (!currentNumbers) return 'Përdoruesi ende nuk ka llogaritur asnjë të dhënë.';
    const a = currentNumbers;
    const q1 = calculateQuartile(a, 1);
    const q3 = calculateQuartile(a, 3);
    const mode = calculateMode(a);
    const show = x => x === null ? 'nuk ka' : format(x);
    return [
        `Të dhënat e renditura (n = ${a.length}): ${a.slice(0, 300).map(format).join(', ')}${a.length > 300 ? ', …' : ''}`,
        `Mesatarja: ${(calculateMean(a).rounded ? '≈ ' : '') + format(calculateMean(a).value)}`,
        `Mediana: ${format(calculateMedian(a))}`,
        `Moda: ${mode.length ? mode.slice(0, 30).map(format).join(', ') : 'nuk ka'}`,
        `Rangu: ${format(calculateRange(a))}`,
        `Q1: ${show(q1)}, Q3: ${show(q3)}, IQR: ${q1 === null ? 'nuk ka' : format(q3.sub(q1))}`,
        `Klasat e histogramit: ${makeBins(a).map(b => `${binLabel(b)}: ${b.count}`).join('; ')}`
    ].join('\n');
}

const instructions = `Je ndihmës për statistikë në një faqe që përdoret në shkollë.
Përgjigju shkurt dhe qartë, me hapa kur ka llogaritje.
Shkruaj tekst të thjeshtë, pa Markdown dhe pa LaTeX.
Mos përmend emra modelesh ose kompanish. Fillo drejt e me përgjigjen, pa e shkruar emrin tënd dhe pa përshëndetje.
Përdor vlerat e llogaritura më poshtë. Kuartilet janë medianat e gjysmës së poshtme dhe të sipërme, pa vlerën e mesit kur n është tek.
Moda: nëse të gjitha vlerat janë të njëjta (së paku dy), ajo vlerë është moda; nuk ka modë për një vlerë të vetme, ose kur vlera të ndryshme shfaqen të gjitha njëlloj herë. Klasat [a, b) nuk e përfshijnë b-në; klasa e fundit [a, b] e përfshin.`;

// Gjuha e zgjedhur në faqe vendos gjuhën e përgjigjes.
const AI_LANGUAGES = { sq: 'Albanian (shqip)', en: 'English', tr: 'Turkish (Türkçe)' };

// Gabim me mesazh të gatshëm për përdoruesin.
class AIError extends Error {}

function describeError(status) {
    if (status === 401 || status === 403) {
        return t('AI nuk është konfiguruar në këtë kompjuter. Pyetni mësimdhënësin.',
            'The AI is not set up on this computer. Ask your teacher.', 'Yapay zekâ bu bilgisayarda kurulu değil. Öğretmeninize sorun.');
    }
    if (status === 404 || status === 410) {
        return t('AI nuk është në dispozicion për momentin. Pyetni mësimdhënësin.',
            'The AI is not available right now. Ask your teacher.', 'Yapay zekâ şu anda kullanılamıyor. Öğretmeninize sorun.');
    }
    if (status === 429 || status === 503) {
        return t('AI është i zënë tani. Provoni përsëri pas një minute.',
            'The AI is busy right now. Try again in a minute.', 'Yapay zekâ şu anda meşgul. Bir dakika sonra tekrar deneyin.');
    }
    return t('⚠️ Interneti është i ngadaltë ose i shkëputur, prandaj AI nuk u përgjigj. Kontrolloni internetin dhe që dritarja FaqjaKryesore të jetë e hapur.',
        '⚠️ The internet is slow or disconnected, so the AI did not answer. Check the internet and that the FaqjaKryesore window is open.',
        '⚠️ İnternet yavaş veya bağlı değil, bu yüzden yapay zekâ cevap vermedi. İnterneti ve FaqjaKryesore penceresinin açık olduğunu kontrol edin.');
}

// Kthen përgjigjen e plotë; onText dhe onThinking thirren sa herë vjen tekst i ri.
async function askAI(question, onText, onThinking = () => {}) {
    const language = AI_LANGUAGES[lang];
    const rule = `Always write your reasoning and your answer in ${language}, even if the question is in another language.`;
    const messages = [
        { role: 'system', content: `${instructions}\n${rule}\n\n${dataContext()}` },
        ...ai.history.slice(-8),
        { role: 'user', content: `${question}\n\n(${rule})` }
    ];
    const response = await fetch('api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages, mode: ai.mode })
    });
    if (!response.ok) throw new AIError(describeError(response.status));

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    let text = '';
    let thinking = '';
    let complete = false;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
        const lines = pending.split('\n');
        pending = lines.pop(); // rreshti i fundit mund të jetë i paplotë
        for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            if (line.includes('[DONE]')) {
                complete = true;
                continue;
            }
            const delta = JSON.parse(line.slice(5)).choices?.[0]?.delta;
            const thought = delta?.reasoning_content || delta?.reasoning;
            if (thought) {
                thinking += thought;
                onThinking(thinking.replace(/\*\*/g, ''));
            }
            const piece = delta?.content;
            if (piece) {
                text += piece;
                onText(text.replace(/\*\*/g, ''));
            }
        }
    }
    // Përgjigje bosh ose e ndërprerë në mes.
    if (!text || !complete) throw new AIError(describeError(0));
    ai.history.push({ role: 'user', content: question }, { role: 'assistant', content: text });
    return text;
}
