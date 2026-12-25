import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerEndereco } from '../comum/enderecos.js';
import { coletar } from '../robos/bulk-lighthouse-audit/src/coletar.js';
import { paginasDoSite } from '../robos/bulk-lighthouse-audit/src/paginas.js';
import { resumir } from '../robos/bulk-lighthouse-audit/src/resumir.js';

const buscadorDe = (arquivos) => ({
    texto: async (url) => {
        if (url in arquivos) return arquivos[url];
        throw new Error('HTTP 404');
    },
});

const relatorio = ({ audits = {}, performance = 0.5, ...resto } = {}) => ({
    finalDisplayedUrl: 'https://loja.com/',
    lighthouseVersion: '13',
    fetchTime: '2026-01-01T00:00:00.000Z',
    environment: { benchmarkIndex: 1 },
    categories: {
        performance: { score: performance, auditRefs: Object.keys(audits).map((id) => ({ id, weight: 1 })) },
        seo: { score: 0.914, auditRefs: [] },
    },
    audits,
    ...resto,
});

const juntar = async (gerador) => {
    const itens = [];
    for await (const item of gerador) itens.push(item);
    return itens;
};
const valores = (itens) => itens.map((i) => i.valor ?? i.item ?? i);

test('lerEndereco aceita sites públicos e recusa rede interna e IP', () => {
    assert.equal(lerEndereco(' loja.com/x ').href, 'https://loja.com/x');
    assert.equal(lerEndereco('http://loja.com').href, 'http://loja.com/');
    for (const ruim of ['', 'localhost', '127.0.0.1', '169.254.169.254', '[::1]', 'file:///etc/passwd']) assert.equal(lerEndereco(ruim), null, ruim);
});

test('paginasDoSite segue o índice do sitemap e fica no mesmo site', async () => {
    const buscador = buscadorDe({
        'https://loja.com/robots.txt': 'User-agent: *\nSitemap: https://loja.com/indice.xml',
        'https://loja.com/indice.xml': '<sitemapindex><sitemap><loc>https://loja.com/a.xml</loc></sitemap></sitemapindex>',
        'https://loja.com/a.xml':
            '<urlset><url><loc><![CDATA[https://www.loja.com/p?a=1&amp;b=2]]></loc></url><url><loc>https://outra.com/x</loc></url><url><loc>https://loja.com/2</loc></url></urlset>',
    });
    assert.deepEqual(await paginasDoSite('https://loja.com/', 10, buscador), ['https://loja.com/', 'https://www.loja.com/p?a=1&b=2', 'https://loja.com/2']);
    assert.equal((await paginasDoSite('https://loja.com/', 2, buscador)).length, 2);
    assert.deepEqual(await paginasDoSite('https://sem-sitemap.com/', 10, buscador), ['https://sem-sitemap.com/']);
});

test('resumir ordena as correções pelo tempo ganho e mantém as de estabilidade', () => {
    const linha = resumir(
        relatorio({
            audits: {
                pequena: { score: 0, title: 'Pequena', metricSavings: { LCP: 100 } },
                grande: { score: 0.5, title: 'Usa `defer`', metricSavings: { FCP: 900.4, LCP: 0 }, displayValue: '900 ms' },
                pula: { score: 0, title: 'Pula', metricSavings: { CLS: 0.2 } },
                boa: { score: 1, title: 'Boa', metricSavings: { LCP: 5000 } },
                semGanho: { score: 0, title: 'Sem ganho', metricSavings: { LCP: 0 } },
                'cumulative-layout-shift': { score: 1, title: 'CLS', numericValue: 0.12345 },
            },
        }),
        { url: 'https://loja.com/', dispositivo: 'mobile', relatorio: null },
    );
    assert.deepEqual(linha.speedFixes, [
        { fix: 'Usa defer', savingsMs: 900, improves: ['FCP'], detail: '900 ms' },
        { fix: 'Pequena', savingsMs: 100, improves: ['LCP'], detail: null },
        { fix: 'Pula', savingsMs: 0, improves: ['CLS'], detail: null },
    ]);
    assert.equal(linha.performance, 50);
    assert.equal(linha.seo, 91);
    assert.equal(linha.accessibility, null);
    assert.equal(linha.cls, 0.123);
    assert.equal(linha.lcpMs, null);
});

test('coletar não repete páginas, audita nos dois aparelhos e devolve falhas sem cobrar', async () => {
    const pedidos = [];
    const guardados = [];
    const itens = valores(
        await juntar(
            coletar(
                { urls: ['loja.com', 'https://loja.com/', '', 'localhost', 'https://caiu.com', 'https://vazia.com', 'https://quebrou.com'], device: 'both' },
                {
                    buscador: buscadorDe({}),
                    guardar: async (nome, _conteudo, tipo) => (guardados.push([nome, tipo]), `https://guardado/${nome}`),
                    auditar: async (pedido) => {
                        pedidos.push(pedido);
                        if (pedido.url.includes('caiu')) return { lhr: relatorio({ runtimeError: { code: 'CHROME_INTERSTITIAL_ERROR', message: 'x' } }) };
                        if (pedido.url.includes('vazia')) return { lhr: relatorio({ performance: null }) };
                        if (pedido.url.includes('quebrou')) throw new Error('quebrou');
                        return { lhr: relatorio(), relatorio: '<html>' };
                    },
                },
            ),
        ),
    );
    assert.equal(pedidos.length, 8);
    const texto = JSON.stringify(itens);
    for (const trecho of ['Not a valid public web address', 'does not exist or its security certificate', 'did not finish loading', 'quebrou']) assert.ok(texto.includes(trecho), trecho);
    assert.equal(guardados.length, 2);
    assert.notEqual(guardados[0][0], guardados[1][0]);
    assert.equal((texto.match(/"reportUrl":"https:\/\/guardado\/report-/g) ?? []).length, 2);
});

test('coletar só audita duas páginas ao mesmo tempo quando há 16 GB', async (t) => {
    const antes = process.env.ACTOR_MEMORY_MBYTES;
    t.after(() => (antes === undefined ? delete process.env.ACTOR_MEMORY_MBYTES : (process.env.ACTOR_MEMORY_MBYTES = antes)));
    for (const [memoria, esperado] of [['8192', 1], ['16384', 2]]) {
        process.env.ACTOR_MEMORY_MBYTES = memoria;
        let agora = 0;
        let maximo = 0;
        const auditar = async () => {
            maximo = Math.max(maximo, ++agora);
            await new Promise((r) => setTimeout(r, 5));
            agora--;
            return { lhr: relatorio() };
        };
        await juntar(coletar({ urls: ['a.com', 'b.com', 'c.com', 'd.com'] }, { buscador: buscadorDe({}), auditar }));
        assert.equal(maximo, esperado);
    }
});
