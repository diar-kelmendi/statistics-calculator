// Llogaritjet (pa asnjë lidhje me pamjen e faqes)

/* ---------- Numra dhjetorë të saktë ----------
   Numrat e kompjuterit (float) nuk i ruajnë saktë numrat dhjetorë: 1.005 bëhet 1.00499999…
   Prandaj mediana, kuartilet, rangu, mesatarja dhe klasat llogariten me numra të plotë të mëdhenj (BigInt):
   vlera = v / 10^s. */

class Dec {
    constructor(v, s) {
        while (s > 0 && v % 10n === 0n) {
            v /= 10n;
            s--;
        }
        this.v = v;
        this.s = s;
    }

    // Nga teksti ("2.5", "-1e3") ose nga një numër i rregullt JavaScript.
    static of(x) {
        const m = String(x).match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
        if (!m || !(m[2] || m[3])) throw new Error('Not a number: ' + x);
        const fraction = m[3] || '';
        let scale = fraction.length - Number(m[4] || 0);
        let v = BigInt((m[2] || '0') + fraction);
        if (scale < 0) {
            v *= 10n ** BigInt(-scale);
            scale = 0;
        }
        return new Dec(m[1] === '-' ? -v : v, scale);
    }

    // Të dy numrat me të njëjtin numër shifrash pas pikës.
    static align(a, b) {
        const s = Math.max(a.s, b.s);
        return [a.v * 10n ** BigInt(s - a.s), b.v * 10n ** BigInt(s - b.s), s];
    }

    add(b) { const [x, y, s] = Dec.align(this, b); return new Dec(x + y, s); }
    sub(b) { const [x, y, s] = Dec.align(this, b); return new Dec(x - y, s); }
    mul(b) { return new Dec(this.v * b.v, this.s + b.s); }
    half() { return new Dec(this.v * 5n, this.s + 1); }
    cmp(b) { const [x, y] = Dec.align(this, b); return x < y ? -1 : x > y ? 1 : 0; }
    abs() { return new Dec(this.v < 0n ? -this.v : this.v, this.s); }
    isNegative() { return this.v < 0n; }

    // Shifrat domethënëse: nga shifra e parë jo-zero deri te e fundit jo-zero.
    significantDigits() {
        return (this.v < 0n ? -this.v : this.v).toString().replace(/0+$/, '').length;
    }

    toNumber() { return Number(this.toString()); }

    toString() {
        const digits = (this.v < 0n ? -this.v : this.v).toString().padStart(this.s + 1, '0');
        const whole = this.s ? digits.slice(0, -this.s) + '.' + digits.slice(-this.s) : digits;
        return (this.v < 0n ? '-' : '') + whole;
    }
}

// Pjesëtim me rrumbullakim poshtë (edhe për numra negativë).
function floorDiv(a, b) {
    const [x, y] = Dec.align(a, b);
    const q = x / y;
    return x % y !== 0n && (x < 0n) !== (y < 0n) ? q - 1n : q;
}

const toDec = x => x instanceof Dec ? x : Dec.of(x);
const format = x => toDec(x).toString();

/* ---------- Leximi i të dhënave ---------- */

const MAX_VALUE = Dec.of('1e15');
const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;
const SPACE_THOUSANDS = /^[+-]?\d{1,3}( \d{3})+(\.\d+)?$/;  // 1 000

const isAmbiguous = token => SPACE_THOUSANDS.test(token);

// Dy leximet e "1 000": një numër (1000) ose dy numra (1 dhe 000).
function readings(token) {
    return { thousands: token.replace(/ /g, ''), separate: token.split(' ') };
}

// Kur s'ka pikëpresje dhe s'ka presje me hapësirë, hapësirat ndajnë vlerat.
// Por "1 000" (1-3 shifra, pastaj grupe me saktë 3 shifra) mbahet bashkë, që faqja të pyesë.
function splitTokens(text) {
    // Presja gjithmonë ndan dy vlera; numrat dhjetorë shkruhen me pikë.
    const pieces = text.replace(/\u2212/g, '-').split(/;|\r?\n|,/);
    if (/;|,\s/.test(text)) return pieces.map(piece => piece.trim()).filter(Boolean);

    return pieces.flatMap(piece => {
        const tokens = [];
        piece.trim().split(/\s+/).filter(Boolean).forEach(word => {
            const last = tokens[tokens.length - 1];
            if (last !== undefined && /^\d{3}(\.\d+)?$/.test(word) && /^[+-]?\d{1,3}( \d{3})*$/.test(last)) {
                tokens[tokens.length - 1] = last + ' ' + word;
            } else {
                tokens.push(word);
            }
        });
        return tokens;
    });
}

// choice: null (pyet), 'thousands' (1 000 = 1000) ose 'separate' (1 dhe 000).
function parseNumbers(text, choice = null) {
    const result = { numbers: [], invalid: [], tooLong: [], ambiguous: [] };
    const values = [];

    splitTokens(text).forEach(token => {
        let parts = [token];
        if (isAmbiguous(token)) {
            if (!choice) {
                result.ambiguous.push(token);
                return;
            }
            const options = readings(token);
            parts = choice === 'separate' ? options.separate : [options[choice] ?? token];
        }
        parts.forEach(part => {
            if (!NUMBER.test(part)) {
                result.invalid.push(part);
                return;
            }
            const exact = Dec.of(part);
            const number = Number(part);
            // Më shumë se 15 shifra ose shumë i madh: kompjuteri nuk e ruan saktë.
            if (exact.significantDigits() > 15 || exact.abs().cmp(MAX_VALUE) > 0 ||
                !Number.isFinite(number) || Dec.of(number).cmp(exact) !== 0) {
                result.tooLong.push(part);
                return;
            }
            values.push(number);
        });
    });

    result.numbers = values.sort((a, b) => a - b);
    return result;
}

/* ---------- Statistikat (vargu duhet të jetë i renditur) ---------- */

function frequencies(sorted) {
    const map = new Map();
    sorted.forEach(x => map.set(x, (map.get(x) || 0) + 1));
    return [...map]; // [vlera, frekuenca], e renditur sipas vlerës
}

// Të gjitha vlerat të njëjta (së paku dy): ajo vlerë është moda.
// Nuk ka modë për një vlerë të vetme, ose kur vlera të ndryshme shfaqen të gjitha njëlloj herë.
function calculateMode(sorted) {
    const counts = frequencies(sorted).map(([, count]) => count);
    if (counts.length === 1) return sorted.length >= 2 ? [sorted[0]] : [];
    const max = Math.max(...counts);
    if (counts.every(count => count === max)) return [];
    return frequencies(sorted).filter(([, count]) => count === max).map(([value]) => value);
}

function calculateSum(sorted) {
    return sorted.reduce((sum, x) => sum.add(Dec.of(x)), new Dec(0n, 0));
}

// Mesatarja me deri në 4 shifra pas pikës; rounded = true kur është rrumbullakuar.
function calculateMean(sorted, places = 4) {
    const sum = calculateSum(sorted);
    const numerator = (sum.v < 0n ? -sum.v : sum.v) * 10n ** BigInt(places);
    const denominator = BigInt(sorted.length) * 10n ** BigInt(sum.s);
    // Rrumbullakim i zakonshëm: 5 e lart rritet (larg zeros).
    const q = (2n * numerator + denominator) / (2n * denominator);
    return {
        value: new Dec(sum.v < 0n ? -q : q, places),
        rounded: numerator % denominator !== 0n
    };
}

function calculateMedian(sorted) {
    if (sorted.length === 0) return null;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? Dec.of(sorted[mid]) : Dec.of(sorted[mid - 1]).add(Dec.of(sorted[mid])).half();
}

// Q1 dhe Q3 janë medianat e gjysmës së poshtme dhe të sipërme, pa vlerën e mesit kur n është tek.
function calculateQuartile(sorted, quartile) {
    const half = Math.floor(sorted.length / 2);
    return calculateMedian(quartile === 1 ? sorted.slice(0, half) : sorted.slice(sorted.length - half));
}

function calculateRange(sorted) {
    return Dec.of(sorted[sorted.length - 1]).sub(Dec.of(sorted[0]));
}

/* ---------- Klasat (të njëjtat për histogramin, diagramin rrethor dhe atë shtyllor) ---------- */

// Gjerësi "e rrumbullakët": 1, 2, 2.5, 5, 10, ...
function niceWidth(raw, integersOnly) {
    if (integersOnly && raw <= 1) return Dec.of(1);
    const power = Math.floor(Math.log10(raw));
    const steps = [1, 2, 2.5, 5, 10].filter(s => !(integersOnly && power === 0 && s === 2.5));
    return Dec.of(`${steps.find(s => s * 10 ** power >= raw * (1 - 1e-9))}e${power}`);
}

// Klasat janë [a, b); klasa e fundit është [a, b] dhe e përfshin edhe b-në.
function makeBins(sorted, maxBins = 8) {
    const values = sorted.map(x => Dec.of(x));
    const min = values[0];
    const max = values[values.length - 1];

    if (min.cmp(max) === 0) {
        const half = Dec.of('0.5');
        return [{ from: min.sub(half), to: min.add(half), count: values.length, last: true }];
    }

    const integersOnly = values.every(x => x.s === 0);
    const target = Math.min(maxBins, Math.ceil(1 + Math.log2(values.length))); // rregulla e Sturges
    let width = niceWidth((max.toNumber() - min.toNumber()) / target, integersOnly);
    let start, size;

    for (;;) {
        start = width.mul(new Dec(floorDiv(min, width), 0));
        // Te numrat e plotë, maksimumi në skaj merr klasë të vetën (p.sh. 3 dhe 4 nuk bashkohen).
        const steps = Number(floorDiv(max.sub(start), width));
        const exact = max.sub(start).cmp(width.mul(new Dec(BigInt(steps), 0))) === 0;
        size = integersOnly ? steps + 1 : Math.max(1, exact ? steps : steps + 1);
        if (size <= maxBins) break;
        width = niceWidth(width.toNumber() * 1.01, integersOnly);
    }

    const bins = Array.from({ length: size }, (_, i) => ({
        from: start.add(width.mul(new Dec(BigInt(i), 0))),
        to: start.add(width.mul(new Dec(BigInt(i + 1), 0))),
        count: 0,
        last: i === size - 1
    }));

    values.forEach(x => {
        const i = Number(floorDiv(x.sub(start), width));
        bins[Math.min(Math.max(i, 0), size - 1)].count++;
    });

    return bins;
}

const binLabel = bin => `[${format(bin.from)}, ${format(bin.to)}${bin.last ? ']' : ')'}`;

// Përqindjet me një shifër pas pikës, që mblidhen saktë në 100% (metoda e mbetjes më të madhe).
function percentages(counts) {
    const total = counts.reduce((a, b) => a + b, 0);
    const parts = counts.map((count, i) => ({ i, tenths: Math.floor(count * 1000 / total), rest: count * 1000 % total }));
    let missing = 1000 - parts.reduce((sum, p) => sum + p.tenths, 0);
    [...parts].sort((a, b) => b.rest - a.rest || a.i - b.i).forEach(p => {
        if (missing > 0 && p.rest > 0) {
            p.tenths++;
            missing--;
        }
    });
    return parts.map(p => (p.tenths / 10).toFixed(1) + '%');
}
