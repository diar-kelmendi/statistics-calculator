// Diagramet. "colors" janë ngjyrat e temës; t() është përkthimi (shih i18n.js).

const charts = {};
let chartAnimation = true; // fiket gjatë ndërrimit të temës
const $ = id => document.getElementById(id);

const BAR_CHART_LIMIT = 20;    // më shumë vlera të ndryshme: diagrami shtyllor grupohet në klasa
const REAL_SPACING_RANGE = 40; // numra të plotë deri në këtë rang: shtyllat vendosen sipas vlerës

function theme() {
    const style = getComputedStyle(document.body);
    const get = name => style.getPropertyValue(name).trim();
    return {
        surface: get('--surface'),
        text: get('--muted'),
        grid: get('--grid'),
        axis: get('--axis'),
        series: [1, 2, 3, 4, 5, 6, 7, 8].map(i => get('--series-' + i))
    };
}

function axis(colors, title, extra = {}) {
    return {
        title: { display: true, text: title, color: colors.text },
        ticks: { color: colors.text },
        grid: { color: colors.grid },
        border: { color: colors.axis },
        ...extra
    };
}

function countAxis(colors) {
    const options = axis(colors, t('Frekuenca', 'Frequency', 'Frekans'), { beginAtZero: true });
    options.ticks.precision = 0;
    return options;
}

function draw(id, config) {
    charts[id]?.destroy();
    config.options = { responsive: true, maintainAspectRatio: false, animation: chartAnimation ? { duration: 300 } : false, ...config.options };
    charts[id] = new Chart($(id), config);
}

// Klasat si shtylla që preken, me numrat e boshtit te skajet e klasave.
function drawClasses(id, bins, colors) {
    const edges = [...bins.map(b => b.from.toNumber()), bins[bins.length - 1].to.toNumber()];
    const x = axis(colors, t('Vlera', 'Value', 'Değer'), {
        type: 'linear',
        offset: false,
        min: edges[0],
        max: edges[edges.length - 1],
        grid: { display: false },
        afterBuildTicks: scale => { scale.ticks = edges.map(value => ({ value })); }
    });
    x.ticks.callback = (value, i) => format(i < bins.length ? bins[i].from : bins[bins.length - 1].to);

    draw(id, {
        type: 'bar',
        data: {
            datasets: [{
                data: bins.map(b => ({ x: (b.from.toNumber() + b.to.toNumber()) / 2, y: b.count })),
                backgroundColor: colors.series[0],
                borderColor: colors.surface,
                borderWidth: { left: 1, right: 1 },
                borderSkipped: false,
                barPercentage: 1,
                categoryPercentage: 1
            }]
        },
        options: {
            scales: { x, y: countAxis(colors) },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: items => t('Klasa ', 'Class ', 'Sınıf ') + binLabel(bins[items[0].dataIndex]),
                        label: item => t('Frekuenca: ', 'Frequency: ', 'Frekans: ') + bins[item.dataIndex].count
                    }
                }
            }
        }
    });
}

function showBarChart(numbers, colors) {
    const table = frequencies(numbers);

    if (table.length > BAR_CHART_LIMIT) {
        $('barNote').textContent = t(
            `Ka më shumë se ${BAR_CHART_LIMIT} vlera të ndryshme, prandaj ato grupohen në të njëjtat klasa si te histogrami.`,
            `There are more than ${BAR_CHART_LIMIT} different values, so they are grouped into the same classes as the histogram.`, `${BAR_CHART_LIMIT} taneden fazla farklı değer var, bu yüzden histogramdaki sınıflara göre gruplandırıldı.`);
        drawClasses('bar-chart', makeBins(numbers), colors);
        return;
    }

    // Numra të plotë afër njëri-tjetrit: çdo numër i plotë merr vendin e vet (edhe me frekuencë 0),
    // që hapi 13 → 15 të duket dyfish më i madh se 12 → 13.
    const min = numbers[0];
    const max = numbers[numbers.length - 1];
    const realSpacing = numbers.every(Number.isInteger) && max - min <= REAL_SPACING_RANGE;
    const counts = new Map(table);
    const values = realSpacing ? Array.from({ length: max - min + 1 }, (_, i) => min + i) : table.map(([value]) => value);

    $('barNote').textContent = realSpacing
        ? t('Sa herë përsëritet secila vlerë.', 'How many times each value appears.', 'Her değerin kaç kez görüldüğü.')
        : t('Sa herë përsëritet secila vlerë. Shtyllat janë me radhë, por largësia mes tyre nuk tregon dallimin e vlerave.',
            'How many times each value appears. The bars are in order, but the space between them does not show how far apart the values are.', 'Her değerin kaç kez görüldüğü. Sütunlar sıralıdır, ancak aralarındaki boşluk değerlerin ne kadar farklı olduğunu göstermez.');

    draw('bar-chart', {
        type: 'bar',
        data: {
            labels: values.map(format),
            datasets: [{
                data: values.map(value => counts.get(value) || 0),
                backgroundColor: colors.series[0],
                borderRadius: 4,
                maxBarThickness: 48
            }]
        },
        options: {
            scales: {
                x: axis(colors, realSpacing ? t('Vlera', 'Value', 'Değer') : t('Vlera (si kategori)', 'Value (as categories)', 'Değer (kategori olarak)'), { grid: { display: false } }),
                y: countAxis(colors)
            },
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { title: items => t('Vlera: ', 'Value: ', 'Değer: ') + items[0].label, label: item => t('Frekuenca: ', 'Frequency: ', 'Frekans: ') + item.raw } }
            }
        }
    });
}

function showHistogram(numbers, colors) {
    const bins = makeBins(numbers);
    drawClasses('histogram-chart', bins, colors);

    const shares = percentages(bins.map(bin => bin.count));
    $('classTable').replaceChildren(...bins.map((bin, i) => {
        const row = document.createElement('tr');
        [binLabel(bin), bin.count, shares[i]].forEach(value => {
            row.insertCell().textContent = value;
        });
        return row;
    }));
}

// Deri në 8 vlera të ndryshme: një pjesë për secilën vlerë. Përndryshe: klasat e histogramit.
function pieSlices(numbers) {
    const table = frequencies(numbers);
    if (table.length <= 8) {
        return { grouped: false, slices: table.map(([value, count]) => ({ label: format(value), count })) };
    }
    return {
        grouped: true,
        slices: makeBins(numbers).filter(b => b.count).map(b => ({ label: binLabel(b), count: b.count }))
    };
}

function showPieChart(numbers, colors) {
    const { grouped, slices } = pieSlices(numbers);
    const shares = percentages(slices.map(s => s.count));

    $('pieNote').textContent = grouped
        ? t('Pjesa e secilës klasë, me të njëjtat klasa si te histogrami (klasat pa vlera nuk shfaqen).',
            'Share of each class, using the same classes as the histogram (empty classes are not shown).', 'Her sınıfın payı; sınıflar histogramdakilerle aynıdır (boş sınıflar gösterilmez).')
        : t('Pjesa e secilës vlerë.', 'Share of each value.', 'Her değerin payı.');

    draw('pie-chart', {
        type: 'pie',
        data: {
            labels: slices.map(s => s.label),
            datasets: [{
                data: slices.map(s => s.count),
                backgroundColor: colors.series.slice(0, slices.length),
                borderColor: colors.surface,
                borderWidth: 2
            }]
        },
        options: {
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: item => `${t('Frekuenca', 'Frequency', 'Frekans')}: ${item.raw} (${shares[item.dataIndex]})` } }
            }
        }
    });

    $('pieLegend').replaceChildren(...slices.map((slice, i) => {
        const item = document.createElement('li');
        const swatch = document.createElement('span');
        swatch.className = 'swatch';
        swatch.style.background = colors.series[i];
        item.append(swatch, `${slice.label}: ${slice.count} (${shares[i]})`);
        return item;
    }));
}
