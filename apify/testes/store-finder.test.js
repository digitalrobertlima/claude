import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ErroHttp } from '../comum/http.js';
import { mensagemFinal, processar } from '../comum/executar.js';
import { ordenar, origemDe, paisDoDominio } from '../robos/shopify-woocommerce-store-finder/src/candidatos.js';
import { coletar } from '../robos/shopify-woocommerce-store-finder/src/coletar.js';
import { APPS, lerPagina, limparTexto, plataforma, semContatos } from '../robos/shopify-woocommerce-store-finder/src/sinais.js';

const shopify = (loja) => `<html lang="en-US"><head><title>${loja} &amp; Co</title>
<script>Shopify.shop = "${loja}.myshopify.com"; Shopify.theme = {"name":"Natal v3","id":1,"schema_name":"Dawn"};</script>
<script src="https://static.klaviyo.com/onsite/js/klaviyo.js"></script></head></html>`;
const woo = `<html lang='pt-BR'><head><meta property="og:site_name" content="Loja do Zé">
<link href="https://loja.com.br/wp-content/plugins/woocommerce/assets/a.css"><link href="/wp-content/themes/flatsome/b.css"></head></html>`;

/** Internet de mentira: endereço para página, objeto (JSON) ou erro ausente (404). */
function internet(sites) {
    const pedidos = [];
    const abrir = async (url, ler) => {
        pedidos.push(url);
        const alvo = sites[url];
        if (alvo === undefined) throw new ErroHttp(404, url);
        const { corpo, headers } = alvo?.corpo !== undefined ? alvo : { corpo: alvo };
        const r = new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { headers });
        Object.defineProperty(r, 'url', { value: url });
        return ler(r);
    };
    const buscador = { abrir, json: (url) => abrir(url, (r) => r.json()) };
    return { paginas: buscador, detalhes: buscador, pedidos };
}

const metaShopify = (loja, extra) => ({ name: loja, country: 'US', city: 'Austin', currency: 'USD', published_products_count: 40, myshopify_domain: `${loja}.myshopify.com`, ...extra });
const catalogo = { products: [
    { published_at: '2026-01-01T00:00:00-05:00', variants: [{ price: '10.00' }] },
    { published_at: '2026-12-01T00:00:00-05:00', variants: [{ price: '30.00' }] },
] };

async function rodar(entrada, sites, csv = '') {
    const rede = internet(sites);
    const cobrados = [];
    const gratis = [];
    await processar((e, ctx) => coletar(e, { ...ctx, ...rede, lista: async () => csv }), entrada, {
        salvarCobrando: async (i) => (cobrados.push(i), { eventChargeLimitReached: false }),
        salvarGratis: async (i) => void gratis.push(i),
        podeCobrar: () => true,
    });
    return { cobrados, gratis, pedidos: rede.pedidos };
}

test('lê uma loja Shopify por inteiro', async () => {
    const { cobrados: [loja] } = await rodar({ domains: ['acme.com/produtos'] }, {
        'https://acme.com': shopify('acme'),
        'https://acme.com/meta.json': metaShopify('acme', { description: 'Fale com a@b.com' }),
        'https://acme.com/products.json?limit=50': catalogo,
    });
    const { checkedAt, ...resto } = loja;
    assert.ok(checkedAt);
    assert.deepEqual(resto, {
        domain: 'acme.com', url: 'https://acme.com', platform: 'shopify', storeName: 'acme', description: 'Fale com [email removed]',
        country: 'US', city: 'Austin', language: 'en', currency: 'USD', productCount: 40, medianPrice: 20,
        lastProductAddedAt: '2026-12-01T05:00:00.000Z', theme: 'Dawn', apps: ['Klaviyo'], shopifyDomain: 'acme.myshopify.com', popularityRank: null,
    });
});

test('lê uma loja WooCommerce por inteiro, com preço em centavos', async () => {
    const base = 'https://www.loja.com.br';
    const { cobrados: [loja] } = await rodar({ domains: ['www.loja.com.br'] }, {
        [base]: woo,
        [`${base}/wp-json/wc/store/v1/products?per_page=50&orderby=date&order=desc`]: {
            corpo: [{ prices: { price: '1990', currency_code: 'BRL', currency_minor_unit: 2 } }],
            headers: { 'x-wp-total': '312' },
        },
        [`${base}/wp-json/wp/v2/product?per_page=1&orderby=date&order=desc&_fields=date_gmt`]: [{ date_gmt: '2026-11-02T10:00:00' }],
    });
    assert.equal(loja.domain, 'loja.com.br');
    assert.equal(loja.storeName, 'Loja do Zé');
    assert.equal(loja.country, 'BR');
    assert.equal(loja.productCount, 312);
    assert.equal(loja.medianPrice, 19.9);
    assert.equal(loja.currency, 'BRL');
    assert.equal(loja.lastProductAddedAt, '2026-11-02T10:00:00.000Z');
    assert.equal(loja.theme, 'flatsome');
});

test('na lista do cliente, o que não é loja é grátis e explica o motivo', async () => {
    const { cobrados, gratis } = await rodar({ domains: ['blog.com', 'caiu.com', '???', 'blog.com', ' '] }, { 'https://blog.com': '<html>oi</html>' });
    assert.deepEqual(cobrados, []);
    assert.deepEqual(gratis.map((g) => g.domain).sort(), ['???', 'blog.com', 'caiu.com']);
    assert.ok(gratis.every((g) => g.error));
});

const CSV = ['origin,rank', 'https://um.com,1000', 'https://dois.com,1000', 'https://us.um.com,10000', 'https://vazia.com,10000', 'https://blog.com,10000'].join('\n');
const SITES = {
    'https://um.com': shopify('um'), 'https://um.com/meta.json': metaShopify('um'), 'https://um.com/products.json?limit=50': catalogo,
    'https://us.um.com': shopify('um'), 'https://us.um.com/meta.json': metaShopify('um'),
    'https://dois.com': shopify('dois'), 'https://dois.com/meta.json': metaShopify('dois', { country: 'CA', published_products_count: 5 }),
    'https://vazia.com': shopify('vazia'),
    'https://blog.com': 'nada',
};
const dominios = async (entrada) => (await rodar(entrada, SITES, CSV)).cobrados.map((l) => l.domain).sort();

test('a busca não repete loja nem entrega loja sem dados', async () => {
    const achadas = await dominios({});
    assert.equal(achadas.length, 2);
    assert.ok(achadas.includes('dois.com'));
});

test('os filtros deixam passar só o que foi pedido', async () => {
    assert.deepEqual(await dominios({ countries: ['ca'] }), ['dois.com']);
    assert.deepEqual(await dominios({ maxProducts: 10 }), ['dois.com']);
    assert.deepEqual(await dominios({ keywords: ['DOIS'] }), ['dois.com']);
    assert.deepEqual(await dominios({ excludeDomains: ['https://www.um.com', 'us.um.com'] }), ['dois.com']);
    assert.deepEqual(await dominios({ platforms: ['woocommerce'] }), []);
    assert.deepEqual(await dominios({ apps: ['yotpo'] }), []);
    assert.equal((await dominios({ apps: ['klaviyo'] })).length, 2);
    assert.equal((await dominios({ maxStores: 1 })).length, 1);
    // dois.com não mostra a data do último produto, então fica de fora.
    assert.ok(!(await dominios({ newProductWithinDays: 100_000 })).includes('dois.com'));
});

test('loja fora do filtro não recebe pedidos a mais', async () => {
    const { pedidos } = await rodar({ platforms: ['woocommerce'] }, SITES, CSV);
    assert.ok(pedidos.every((url) => !url.endsWith('.json')));
});

test('a ordem favorece o país pedido e nomes de loja, e descarta outros países', () => {
    const csv = ['origin,rank', 'https://a.com,1000', 'https://b.co.uk,10000', 'https://shopc.com,10000', 'https://d.de,1000'].join('\n');
    assert.deepEqual(ordenar(csv, { paises: ['GB'] }).map((c) => c.origem), ['https://b.co.uk', 'https://shopc.com', 'https://a.com']);
    assert.deepEqual(ordenar(csv, { faixaMaxima: 1000 }).map((c) => c.origem), ['https://a.com', 'https://d.de']);
});

test('entende país e endereço', () => {
    assert.equal(paisDoDominio('x.co.uk'), 'GB');
    assert.equal(paisDoDominio('x.com.co'), 'CO');
    for (const host of ['x.co', 'x.io', 'x.com', 'x.shop']) assert.equal(paisDoDominio(host), null);
    assert.equal(origemDe('Loja.com/a?b'), 'https://loja.com');
    for (const ruim of ['localhost', '127.0.0.1', '', 'http://[::1]']) assert.equal(origemDe(ruim), null);
});

test('apaga contatos sem apagar quantidades', () => {
    assert.equal(semContatos('Ligue (11) 98765-4321 ou +44 20 7946 0958'), 'Ligue [number removed] ou [number removed]');
    assert.equal(semContatos('Mais de 2.000.000 de clientes desde 1998'), 'Mais de 2.000.000 de clientes desde 1998');
    assert.equal(limparTexto(' A &amp; B&#39;s\n<b>x</b> '), "A & B's x");
});

test('não confunde quem só cita as plataformas com loja', () => {
    const semCabecalho = new Headers();
    assert.equal(plataforma(semCabecalho, 'We integrate with Shopify and WooCommerce. <img src="https://cdn.shopify.com/x.png">'), null);
    assert.equal(plataforma(new Headers({ 'powered-by': 'Shopify' }), '<img src="/cdn/shop/files/x.png">'), 'shopify');
    assert.equal(lerPagina('<html></html>', 'shopify').nome, null);
});

test('a página de venda lista todos os apps reconhecidos', () => {
    const leiame = readFileSync(new URL('../robos/shopify-woocommerce-store-finder/README.md', import.meta.url), 'utf8');
    assert.ok(leiame.includes(`${Object.keys(APPS).join(', ')}.`));
});

test('a mensagem final de uma busca vazia é clara', () => {
    assert.equal(mensagemFinal({ resultados: 0, falhas: 0 }), '0 results saved.');
});
