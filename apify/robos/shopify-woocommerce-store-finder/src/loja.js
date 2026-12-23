// Confere um site agora: é loja? de qual plataforma? o que ela vende e está ativa?

import { ErroHttp, lerParte } from '../../../comum/http.js';
import { paisDoDominio, semWww } from './candidatos.js';
import { lerPagina, limparTexto, plataforma, podeSerLoja, semContatos } from './sinais.js';

const AMOSTRA = 60_000;
const PAGINA_MAXIMA = 1_500_000;

function mediana(numeros) {
    const ordem = numeros.filter((n) => n > 0).sort((a, b) => a - b);
    if (!ordem.length) return null;
    const meio = ordem.length >> 1;
    const valor = ordem.length % 2 ? ordem[meio] : (ordem[meio - 1] + ordem[meio]) / 2;
    return Math.round(valor * 100) / 100;
}

const maisRecente = (datas) => {
    const tempos = datas.map((d) => Date.parse(d)).filter(Number.isFinite);
    return tempos.length ? new Date(Math.max(...tempos)).toISOString() : null;
};

/** As lojas podem fechar esses endereços; sem eles, o campo fica vazio. */
const ouNada = (promessa) => promessa.catch(() => null);

async function detalhesShopify(buscador, origem) {
    const [dados, catalogo] = await Promise.all([
        ouNada(buscador.json(`${origem}/meta.json`)),
        ouNada(buscador.json(`${origem}/products.json?limit=50`)),
    ]);
    const produtos = catalogo?.products ?? [];
    return {
        nome: limparTexto(dados?.name),
        descricao: semContatos(limparTexto(dados?.description)),
        pais: dados?.country ?? null,
        cidade: limparTexto(dados?.city),
        moeda: dados?.currency ?? null,
        produtos: dados?.published_products_count ?? null,
        precoMediano: mediana(produtos.map((p) => Number(p.variants?.[0]?.price))),
        ultimoProduto: maisRecente(produtos.map((p) => p.published_at)),
        dominioShopify: dados?.myshopify_domain ?? null,
    };
}

async function detalhesWoo(buscador, origem) {
    const [catalogo, ultimo] = await Promise.all([
        ouNada(
            buscador.abrir(`${origem}/wp-json/wc/store/v1/products?per_page=50&orderby=date&order=desc`, async (r) => ({
                total: Number(r.headers.get('x-wp-total') ?? NaN),
                itens: await r.json(),
            })),
        ),
        ouNada(buscador.json(`${origem}/wp-json/wp/v2/product?per_page=1&orderby=date&order=desc&_fields=date_gmt`)),
    ]);
    const itens = Array.isArray(catalogo?.itens) ? catalogo.itens : [];
    const data = Array.isArray(ultimo) ? ultimo[0]?.date_gmt : null;
    return {
        moeda: itens[0]?.prices?.currency_code ?? null,
        produtos: Number.isFinite(catalogo?.total) ? catalogo.total : null,
        precoMediano: mediana(itens.map(({ prices: p }) => Number(p?.price) / 10 ** (p?.currency_minor_unit ?? 2))),
        ultimoProduto: data ? maisRecente([`${data}Z`]) : null,
    };
}

/**
 * Devolve `{ loja }`, ou `{ motivo }` quando não é loja ou não respondeu.
 * `quer` recebe a loja só com o que a página inicial mostrou e pode dispensá-la
 * antes dos pedidos seguintes.
 */
export async function conferir({ origem, faixa = null }, { paginas, detalhes, quer = () => true, agora = () => new Date() }) {
    let pagina;
    try {
        pagina = await paginas.abrir(origem, async (r) => ({
            origem: new URL(r.url || origem).origin,
            cabecalhos: r.headers,
            html: await lerParte(r, {
                maximo: PAGINA_MAXIMA,
                amostra: AMOSTRA,
                continuar: (inicio) => podeSerLoja(r.headers, inicio),
            }),
        }));
    } catch (erro) {
        return { motivo: 'sem resposta', erro: erro instanceof ErroHttp ? erro.message : 'Site did not respond' };
    }

    const qual = plataforma(pagina.cabecalhos, pagina.html);
    if (!qual) return { motivo: 'não é loja', erro: 'No Shopify or WooCommerce store found on the home page' };

    const vista = lerPagina(pagina.html, qual);
    if (!quer({ plataforma: qual, apps: vista.apps })) return { motivo: 'fora do filtro', erro: 'Does not match your filters' };

    const extra = await (qual === 'shopify' ? detalhesShopify : detalhesWoo)(detalhes, pagina.origem);
    const host = new URL(pagina.origem).hostname;
    return {
        loja: {
            domain: semWww(host),
            url: pagina.origem,
            platform: qual,
            storeName: extra.nome ?? vista.nome,
            description: (extra.descricao ?? vista.descricao)?.slice(0, 500) ?? null,
            country: extra.pais ?? paisDoDominio(host),
            city: extra.cidade ?? null,
            language: vista.idioma,
            currency: extra.moeda,
            productCount: extra.produtos,
            medianPrice: extra.precoMediano,
            lastProductAddedAt: extra.ultimoProduto,
            theme: vista.tema,
            apps: vista.apps,
            shopifyDomain: extra.dominioShopify ?? vista.dominioShopify,
            popularityRank: faixa,
            checkedAt: agora().toISOString(),
        },
    };
}
