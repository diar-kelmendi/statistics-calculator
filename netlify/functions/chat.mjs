// AI për faqen online: bën të njëjtën punë si ai/helper.ps1, por në Netlify.
// Çelësi lexohet vetëm nga NVIDIA_API_KEY; nuk shkruhet kurrë në log ose në përgjigje.
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getStore } from '@netlify/blobs';

export const config = { path: '/api/chat' };

const UPSTREAM = 'https://integrate.api.nvidia.com/v1/chat/completions';

// Netlify e ndërpret funksionin pas 60 sekondash, edhe gjatë transmetimit.
// Ndalojmë pak më herët; ai.js e vazhdon përgjigjen me një kërkesë të re.
const TIME_LIMIT = 50000;
const HEARTBEAT_EVERY = 10000;
const MAX_REQUEST = 5000000; // Netlify pranon deri në 6 MB

// Çdo vizitor (sipas IP-së) mund të bëjë një pyetje të re në minutë.
// Pjesët e tjera të së njëjtës përgjigje nuk numërohen: ato vijnë me shenjën (token) që jep funksioni.
const QUESTION_EVERY = 60000;
const TOKEN_LIFE = 180000;
const TOKEN_USES = 2; // një përdorim dhe një riprovim, nëse lidhja dështon
const TOKEN_HEADER = 'X-Continue-Token';

const ERRORS = {
    method: {
        sq: 'Kjo adresë pranon vetëm kërkesa POST.',
        en: 'This address only accepts POST requests.',
        tr: 'Bu adres yalnızca POST isteklerini kabul eder.'
    },
    origin: {
        sq: 'Kërkesë e palejuar.',
        en: 'This request is not allowed.',
        tr: 'Bu isteğe izin verilmiyor.'
    },
    request: {
        sq: 'Pyetja nuk u lexua dot. Rifreskoni faqen dhe provoni përsëri.',
        en: 'The question could not be read. Refresh the page and try again.',
        tr: 'Soru okunamadı. Sayfayı yenileyip tekrar deneyin.'
    },
    tooLong: {
        sq: 'Biseda është shumë e gjatë. Rifreskoni faqen dhe provoni përsëri.',
        en: 'The conversation is too long. Refresh the page and try again.',
        tr: 'Konuşma çok uzun. Sayfayı yenileyip tekrar deneyin.'
    },
    setup: {
        sq: 'AI nuk është konfiguruar ende në këtë faqe. Provoni më vonë.',
        en: 'The AI is not set up on this site yet. Try again later.',
        tr: 'Yapay zekâ bu sitede henüz kurulu değil. Daha sonra tekrar deneyin.'
    },
    unavailable: {
        sq: 'AI nuk është në dispozicion për momentin. Provoni më vonë.',
        en: 'The AI is not available right now. Try again later.',
        tr: 'Yapay zekâ şu anda kullanılamıyor. Daha sonra tekrar deneyin.'
    },
    busy: {
        sq: 'AI është i zënë tani. Provoni përsëri pas një minute.',
        en: 'The AI is busy right now. Try again in a minute.',
        tr: 'Yapay zekâ şu anda meşgul. Bir dakika sonra tekrar deneyin.'
    },
    timeout: {
        sq: 'AI po vonohet shumë. Provoni përsëri pas pak.',
        en: 'The AI is taking too long to answer. Try again shortly.',
        tr: 'Yapay zekânın cevap vermesi çok uzun sürüyor. Birazdan tekrar deneyin.'
    }
};

const waitMessages = seconds => ({
    sq: `Mund të bëni një pyetje në minutë. Provoni përsëri pas ${seconds} ${seconds === 1 ? 'sekonde' : 'sekondash'}.`,
    en: `You can ask one question per minute. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`,
    tr: `Dakikada bir soru sorabilirsiniz. ${seconds} saniye sonra tekrar deneyin.`
});

// "error" është tekst, si te ndihmësi lokal; "messages" i ka të tria gjuhët.
function fail(status, kind, headers = {}) {
    const messages = typeof kind === 'string' ? ERRORS[kind] : kind;
    return Response.json({ error: messages.sq, messages },
        { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function errorKind(status) {
    if (status === 401 || status === 403) return 'setup';
    if (status === 429 || status === 503) return 'busy';
    if (status === 504) return 'timeout';
    return 'unavailable';
}

// Skedarët vijnë me funksionin përmes included_files (shih netlify.toml).
async function readModels(name) {
    const text = await readFile(join(process.env.LAMBDA_TASK_ROOT || process.cwd(), 'ai', name), 'utf8').catch(() => '');
    return text.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'));
}

// Një lidhje IPv6 ka shumë adresa; katër grupet e para janë të njëjta për të gjitha.
function visitorAddress(ip) {
    const address = String(ip || 'unknown').replace(/^::ffff:(?=\d+\.)/i, '');
    if (!address.includes(':')) return address;
    const [left, right] = address.split('::').map(part => part ? part.split(':') : []);
    const groups = right ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
    return groups.slice(0, 4).map(group => parseInt(group, 16).toString(16)).join(':');
}

// Kthen 0 kur pyetja lejohet, përndryshe sa sekonda duhet pritur.
// Shkrimi me kusht e bën të sigurt edhe kur dy pyetje vijnë në të njëjtin çast.
async function takeTurn(store, visitor) {
    const key = `visitor/${visitor}`;
    const last = await store.getWithMetadata(key);
    const now = Date.now();
    const wait = last ? Number(last.data) + QUESTION_EVERY - now : 0;
    if (wait > 0) return Math.ceil(wait / 1000);
    const { modified } = await store.set(key, String(now), last ? { onlyIfMatch: last.etag } : { onlyIfNew: true });
    return modified ? 0 : QUESTION_EVERY / 1000;
}

// Shenja vlen vetëm për këtë vizitor, këtë pyetje dhe disa minuta.
// Çelësi i nënshkrimit nxirret nga NVIDIA_API_KEY dhe nuk e zbulon atë.
function tokens(key, visitor, question) {
    const secret = createHmac('sha256', key).update('continue-token').digest();
    const sign = data => createHmac('sha256', secret).update(`${data}|${visitor}|${question}`).digest('base64url');
    return {
        create(id, part) {
            const data = `${id}.${part}.${Date.now() + TOKEN_LIFE}`;
            return `${data}.${sign(data)}`;
        },
        read(token) {
            const [, data, id, part, expires, signature] = /^((\d+-[\w-]+)\.(\d+)\.(\d+))\.([\w-]+)$/.exec(token) || [];
            if (!data) return null;
            const expected = Buffer.from(sign(data));
            const given = Buffer.from(signature);
            if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
            return Number(expires) > Date.now() ? { id, part: Number(part) } : null;
        }
    };
}

// Shënon një përdorim të shenjës; kthen false kur nuk ka më përdorime.
async function useToken(store, { id, part }) {
    for (let use = 0; use < TOKEN_USES; use++) {
        const { modified } = await store.set(`used/${id}.${part}.${use}`, '1', { onlyIfNew: true });
        if (modified) return true;
    }
    return false;
}

// Mesazhet që e vazhdojnë një përgjigje të ndërprerë, pa e filluar nga e para.
function continueMessages(messages, { text, thinking }) {
    const notes = thinking ? `\n\nYour reasoning so far:\n${thinking.slice(-20000)}` : '';
    if (!text) {
        const last = messages[messages.length - 1];
        return [...messages.slice(0, -1), {
            role: last.role,
            content: `${last.content}\n\nYou were interrupted while reasoning. Do not start over: finish the reasoning briefly, then write the full answer.${notes}`
        }];
    }
    return [...messages, { role: 'assistant', content: text }, {
        role: 'user',
        content: `Your answer was cut off. Continue it in the same language from the exact point where it stops, even in the middle of a word. Do not repeat anything and do not comment on the interruption.${notes}`
    }];
}

// Kalon vetëm rreshta të plotë, që ndërprerja dhe sinjalet të mos bien në mes të një rreshti.
// onFinished thirret para rreshtit [DONE], kur modeli e ka mbaruar vetë përgjigjen.
function relay(body, call, timeLeft, onFinished) {
    let heartbeat;
    let limit;
    const stop = () => {
        clearInterval(heartbeat);
        clearTimeout(limit);
        call.abort();
    };
    return new ReadableStream({
        async start(controller) {
            // Koment SSE: e mban lidhjen gjallë kur modeli hesht; ai.js e anashkalon.
            heartbeat = setInterval(() => controller.enqueue(Buffer.from(': \n\n')), HEARTBEAT_EVERY);
            limit = setTimeout(() => call.abort(), timeLeft);
            let rest = Buffer.alloc(0);
            let cut = false;
            const send = async lines => {
                const text = lines.toString('utf8');
                if (/"finish_reason"\s*:\s*"length"/.test(text)) cut = true;
                if (!cut && /^data:\s*\[DONE\]/m.test(text)) await onFinished();
                controller.enqueue(lines);
            };
            try {
                for await (const chunk of body) {
                    rest = Buffer.concat([rest, chunk]);
                    const end = rest.lastIndexOf(10) + 1;
                    if (!end) continue;
                    await send(rest.subarray(0, end));
                    rest = rest.subarray(end);
                }
                if (rest.length) await send(rest);
            } catch {
                // Koha mbaroi ose lidhja u shkëput: pa [DONE], ai.js e di që duhet vazhduar.
            }
            stop();
            try { controller.close(); } catch { /* faqja u mbyll ndërkohë */ }
        },
        cancel: stop
    });
}

export default async (request, context) => {
    const deadline = Date.now() + TIME_LIMIT;

    if (request.method !== 'POST') return fail(405, 'method', { Allow: 'POST' });
    // Vetëm faqja jonë, jo faqe të tjera në shfletues.
    if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'origin');
    const key = (process.env.NVIDIA_API_KEY || '').trim();
    if (!key) return fail(401, 'setup');

    const raw = await request.text();
    if (raw.length > MAX_REQUEST) return fail(413, 'tooLong');
    let body;
    try { body = JSON.parse(raw); } catch { /* trajtohet më poshtë */ }
    if (!Array.isArray(body?.messages) || !body.messages.length) return fail(400, 'request');
    const question = body.messages.map(m => ({ role: String(m?.role ?? ''), content: String(m?.content ?? '') }));
    const partial = { text: String(body.partial?.text ?? ''), thinking: String(body.partial?.thinking ?? '') };
    const messages = partial.text || partial.thinking ? continueMessages(question, partial) : question;

    // "fast": modelet e shpejta; përndryshe modelet më të forta.
    const models = await readModels('models.txt');
    const fastModels = body.mode === 'fast' ? await readModels('models-fast.txt') : [];
    const list = fastModels.length ? fastModels : models;
    if (!list.length) {
        console.error('Mungojnë listat e modeleve.');
        return fail(500, 'unavailable');
    }
    // Vazhdimi i një përgjigjeje fillon me modelin që e nisi.
    if (list.includes(body.model)) list.unshift(...list.splice(list.indexOf(body.model), 1));

    // Shenja e vlefshme vazhdon përgjigjen; pa të, kërkesa numërohet si pyetje e re.
    const visitor = createHmac('sha256', key).update(`visitor|${visitorAddress(context?.ip)}`).digest('base64url');
    const token = tokens(key, visitor, createHash('sha256').update(JSON.stringify([question, body.mode])).digest('base64url'));
    let store;
    let answer;
    try {
        store = getStore({ name: 'ai-limit', consistency: 'strong' });
        const previous = token.read(String(body.token ?? ''));
        if (previous && await useToken(store, previous)) {
            answer = { id: previous.id, part: previous.part + 1 };
        } else {
            const seconds = await takeTurn(store, visitor);
            if (seconds) return fail(429, waitMessages(seconds), { 'Retry-After': String(seconds) });
            answer = { id: `${Date.now()}-${randomUUID()}`, part: 1 };
        }
    } catch (error) {
        console.error(`Netlify Blobs: ${error.name}`);
        return fail(503, 'unavailable');
    }
    // Kur përgjigjja mbaron, shenja e fundit nuk vlen më.
    const finish = async () => {
        try {
            for (let use = 0; use < TOKEN_USES; use++) await useToken(store, answer);
        } catch (error) {
            console.error(`Netlify Blobs: ${error.name}`);
        }
    };

    let lastStatus = 502;
    for (const [index, model] of list.entries()) {
        const timeLeft = deadline - Date.now();
        // Gjysma e kohës së mbetur për këtë model, që të mbetet kohë edhe për tjetrin.
        const wait = index === list.length - 1 ? timeLeft : timeLeft / 2;
        const call = new AbortController();
        const timer = setTimeout(() => call.abort(), wait);
        let upstream;
        try {
            upstream = await fetch(process.env.NVIDIA_API_URL || UPSTREAM, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'text/event-stream',
                    Authorization: `Bearer ${key}`
                },
                body: JSON.stringify({ model, messages, max_tokens: 16000, stream: true }),
                signal: call.signal
            });
        } catch {
            // Teksti i gabimit nuk shkruhet: mund të përmbajë vlerën e një header-i.
            lastStatus = call.signal.aborted ? 504 : 502;
        } finally {
            clearTimeout(timer);
        }

        if (upstream?.ok && upstream.body) {
            console.log(`Përgjigje nga ${model}`);
            return new Response(relay(upstream.body, call, deadline - Date.now(), finish), {
                headers: {
                    'Content-Type': 'text/event-stream; charset=utf-8',
                    'Cache-Control': 'no-store, no-transform',
                    [TOKEN_HEADER]: token.create(answer.id, answer.part)
                }
            });
        }

        if (upstream) {
            lastStatus = upstream.status >= 400 ? upstream.status : 502;
            call.abort();
        }
        console.error(`${model} -> ${lastStatus}`);
        // Çelës i gabuar ose kufiri i kërkesave: modelet e tjera nuk ndihmojnë.
        if ([401, 403, 429].includes(lastStatus)) break;
    }
    // 403 dhe 404 nuk kalohen tutje: "netlify dev" e përsërit kërkesën në adresa të tjera kur i sheh.
    return fail({ 403: 401, 404: 502 }[lastStatus] || lastStatus, errorKind(lastStatus));
};
