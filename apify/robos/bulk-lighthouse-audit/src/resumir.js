// Transforma o relatório do Lighthouse, que tem milhares de linhas, em uma linha de tabela.

const nota = (categoria) => (categoria?.score == null ? null : Math.round(categoria.score * 100));
const inteiro = (n) => (Number.isFinite(n) ? Math.round(n) : null);
const semCrases = (titulo) => titulo.replaceAll('`', '');

/** O que mais atrasa a página, do maior ganho estimado para o menor. */
function correcoesDeVelocidade(lhr) {
    return lhr.categories.performance.auditRefs
        .map(({ id }) => lhr.audits[id])
        .filter((a) => a.score !== null && a.score < 0.9 && a.metricSavings)
        .map((a) => {
            const { CLS = 0, ...tempos } = a.metricSavings;
            return {
                fix: semCrases(a.title),
                savingsMs: inteiro(Math.max(0, ...Object.values(tempos))),
                improves: Object.entries(a.metricSavings).filter(([, ganho]) => ganho > 0).map(([metrica]) => metrica),
                detail: a.displayValue ?? null,
                estabilidade: CLS >= 0.05,
            };
        })
        // Pular de lugar enquanto carrega não custa tempo, mas derruba a nota.
        .filter((f) => f.savingsMs > 0 || f.estabilidade)
        .sort((a, b) => b.savingsMs - a.savingsMs)
        .slice(0, 5)
        .map(({ estabilidade, ...f }) => f);
}

function problemas(lhr, categoria) {
    return (lhr.categories[categoria]?.auditRefs ?? [])
        .filter(({ id, weight }) => weight > 0 && lhr.audits[id].score !== null && lhr.audits[id].score < 0.9)
        .sort((a, b) => b.weight - a.weight)
        .map(({ id }) => semCrases(lhr.audits[id].title))
        .slice(0, 10);
}

export function resumir(lhr, { url, dispositivo, relatorio }) {
    const valor = (id) => lhr.audits[id]?.numericValue;
    const cls = valor('cumulative-layout-shift');
    return {
        url,
        finalUrl: lhr.finalDisplayedUrl,
        device: dispositivo,
        performance: nota(lhr.categories.performance),
        accessibility: nota(lhr.categories.accessibility),
        bestPractices: nota(lhr.categories['best-practices']),
        seo: nota(lhr.categories.seo),
        lcpMs: inteiro(valor('largest-contentful-paint')),
        cls: Number.isFinite(cls) ? Math.round(cls * 1000) / 1000 : null,
        tbtMs: inteiro(valor('total-blocking-time')),
        fcpMs: inteiro(valor('first-contentful-paint')),
        speedIndexMs: inteiro(valor('speed-index')),
        serverResponseMs: inteiro(valor('server-response-time')),
        pageWeightKb: inteiro(valor('total-byte-weight') / 1024),
        speedFixes: correcoesDeVelocidade(lhr),
        seoIssues: problemas(lhr, 'seo'),
        accessibilityIssues: problemas(lhr, 'accessibility'),
        reportUrl: relatorio,
        lighthouseVersion: lhr.lighthouseVersion,
        auditedAt: lhr.fetchTime,
    };
}
