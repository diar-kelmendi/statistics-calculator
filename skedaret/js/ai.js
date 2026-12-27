// AI përmes ndihmësit lokal (FaqjaKryesore.bat) ose, online, përmes funksionit netlify/functions/chat.mjs.
// Të dy kanë të njëjtën adresë (api/chat) dhe të njëjtën formë të kërkesës e të përgjigjes.

const ai = { ready: false, history: [], mode: localStorage.getItem('aiMode') === 'best' ? 'best' : 'fast' };

// Ndihmësi hapet vetëm te localhost, në portat 8765–8775 (shih helper.ps1).
const onHelper = location.hostname === 'localhost' && Number(location.port) >= 8765 && Number(location.port) <= 8775;
// Çdo faqe tjetër në internet përdor funksionin. Kur faqja hapet si skedar, mbeten përgjigjet e gatshme.
const online = location.protocol.startsWith('http') && location.hostname !== 'localhost';

async function detectAI() {
    if (online) return ai.ready = true;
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
${online ? 'Përgjigju gjatë, qartë dhe me hollësi: shpjego çdo hap dhe arsyen e tij, me shembuj kur ndihmojnë.' : 'Përgjigju shkurt dhe qartë, me hapa kur ka llogaritje.'}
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
    if (online && status === 504) {
        return t('AI po vonohet shumë. Provoni përsëri pas pak.',
            'The AI is taking too long to answer. Try again shortly.', 'Yapay zekânın cevap vermesi çok uzun sürüyor. Birazdan tekrar deneyin.');
    }
    if (status === 429 || status === 503) {
        return t('AI është i zënë tani. Provoni përsëri pas një minute.',
            'The AI is busy right now. Try again in a minute.', 'Yapay zekâ şu anda meşgul. Bir dakika sonra tekrar deneyin.');
    }
    if (online) {
        return t('⚠️ Interneti është i ngadaltë ose i shkëputur, prandaj AI nuk u përgjigj. Kontrolloni internetin dhe provoni përsëri.',
            '⚠️ The internet is slow or disconnected, so the AI did not answer. Check the internet and try again.',
            '⚠️ İnternet yavaş veya bağlı değil, bu yüzden yapay zekâ cevap vermedi. İnterneti kontrol edip tekrar deneyin.');
    }
    return t('⚠️ Interneti është i ngadaltë ose i shkëputur, prandaj AI nuk u përgjigj. Kontrolloni internetin dhe që dritarja FaqjaKryesore të jetë e hapur.',
        '⚠️ The internet is slow or disconnected, so the AI did not answer. Check the internet and that the FaqjaKryesore window is open.',
        '⚠️ İnternet yavaş veya bağlı değil, bu yüzden yapay zekâ cevap vermedi. İnterneti ve FaqjaKryesore penceresinin açık olduğunu kontrol edin.');
}

// Funksioni online e kthen gabimin në të tria gjuhët.
async function readError(response) {
    if (online) {
        const body = await response.json().catch(() => null);
        if (body?.messages?.[lang]) return body.messages[lang];
    }
    return describeError(response.status);
}

// Bën një kërkesë dhe ia shton tekstin e ri objektit "result". Kthen true kur përgjigjja mbaroi.
async function readAnswer(request, result, onText, onThinking) {
    const response = await fetch('api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request)
    });
    if (!response.ok) throw new AIError(await readError(response));
    // Vetëm online: shenja që lejon vazhdimin e kësaj përgjigjeje pa u numëruar si pyetje e re.
    result.token = response.headers.get('X-Continue-Token');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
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
            const data = JSON.parse(line.slice(5));
            const delta = data.choices?.[0]?.delta;
            result.model = data.model || result.model;
            if (data.choices?.[0]?.finish_reason === 'length') result.cut = true;
            const thought = delta?.reasoning_content || delta?.reasoning;
            if (thought) {
                result.thinking += thought;
                onThinking(result.thinking.replace(/\*\*/g, ''));
            }
            const piece = delta?.content;
            if (piece) {
                result.text += piece;
                onText(result.text.replace(/\*\*/g, ''));
            }
        }
    }
    return complete;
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
    const mode = ai.mode;
    const result = { text: '', thinking: '', model: undefined, token: null, cut: false };
    let complete = false;
    if (!online) {
        complete = await readAnswer({ messages, mode }, result, onText, onThinking);
    } else {
        // Netlify e ndal çdo kërkesë pas një minute, prandaj përgjigjet e gjata vijnë me disa kërkesa.
        let request = { messages, mode };
        let failed = false;
        while (!complete) {
            const before = result.text.length + result.thinking.length;
            let problem = null;
            result.cut = false;
            try {
                complete = await readAnswer(request, result, onText, onThinking) && !result.cut;
            } catch (error) {
                problem = error;
            }
            const received = result.text.length + result.thinking.length;
            if (!complete && received === before) {
                // Asgjë e re: provo edhe një herë vetëm nëse përgjigjja kishte filluar.
                if (!received || failed) throw problem || new AIError(describeError(504));
                failed = true;
                await new Promise(resolve => setTimeout(resolve, 2000));
            } else {
                failed = false;
            }
            const { text, thinking, model, token } = result;
            request = { messages, mode, model, token, partial: { text, thinking } };
        }
    }
    // Përgjigje bosh ose e ndërprerë në mes.
    if (!result.text || !complete) throw new AIError(describeError(0));
    ai.history.push({ role: 'user', content: question }, { role: 'assistant', content: result.text });
    return result.text;
}
