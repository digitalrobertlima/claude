import { falha } from '../../../comum/executar.js';
import { criarBuscador } from '../../../comum/http.js';
import { emParalelo } from '../../../comum/paralelo.js';
import { baixarLista, ordenar, origemDe, semWww } from './candidatos.js';
import { conferir } from './loja.js';

const AO_MESMO_TEMPO = 100;
const DIA = 86_400_000;

const minusculas = (lista = []) => lista.map((t) => t.trim().toLowerCase()).filter(Boolean);

export function criarFiltros(entrada, agora = Date.now()) {
    const plataformas = entrada.platforms?.length ? entrada.platforms : ['shopify', 'woocommerce'];
    const paises = (entrada.countries ?? []).map((p) => p.trim().toUpperCase()).filter(Boolean).map((p) => (p === 'UK' ? 'GB' : p));
    const palavras = minusculas(entrada.keywords);
    const apps = minusculas(entrada.apps);
    const { minProducts, maxProducts, newProductWithinDays } = entrada;
    const temDados = (loja) => loja.productCount !== null || loja.lastProductAddedAt !== null;
    return {
        paises,
        /** O que já dá para decidir só com a página inicial. */
        antes: ({ plataforma, apps: usados }) =>
            plataformas.includes(plataforma) && (!apps.length || usados.some((a) => apps.includes(a.toLowerCase()))),
        // Um filtro pedido e um dado que a loja não mostra: fica de fora, para o cliente não pagar por dúvida.
        depois: (loja) =>
            temDados(loja) &&
            (!paises.length || paises.includes(loja.country)) &&
            (!palavras.length || palavras.some((p) => `${loja.domain} ${loja.storeName} ${loja.description}`.toLowerCase().includes(p))) &&
            (minProducts == null || (loja.productCount !== null && loja.productCount >= minProducts)) &&
            (maxProducts == null || (loja.productCount !== null && loja.productCount <= maxProducts)) &&
            (newProductWithinDays == null ||
                (loja.lastProductAddedAt !== null && agora - Date.parse(loja.lastProductAddedAt) <= newProductWithinDays * DIA)),
    };
}

/** Confere só os endereços que o cliente mandou, sem filtrar. */
async function* conferirLista(dominios, ferramentas) {
    const unicos = new Map();
    for (const texto of dominios.filter((d) => d.trim())) {
        const origem = origemDe(texto);
        unicos.set(origem ? semWww(new URL(origem).hostname) : texto, { texto, origem });
    }
    const conferirUm = async ({ texto, origem }) =>
        origem ? { texto, ...(await conferir({ origem }, ferramentas)) } : { texto, erro: 'Not a valid domain' };
    for await (const { texto, loja, erro } of emParalelo(unicos.values(), AO_MESMO_TEMPO, conferirUm)) {
        yield loja ?? falha({ domain: texto }, erro);
    }
}

export async function* coletar(entrada, { log, paginas, detalhes, lista } = {}) {
    // Milhares de sites diferentes: um pedido por site, sem insistir em quem não responde.
    paginas ??= criarBuscador({ tentativas: 1, limiteMs: 12_000 });
    detalhes ??= criarBuscador({ tentativas: 2, limiteMs: 15_000, esperaMaximaMs: 5_000 });

    if (entrada.domains?.some((d) => d.trim())) {
        yield* conferirLista(entrada.domains, { paginas, detalhes });
        return;
    }

    const filtros = criarFiltros(entrada);
    const maximo = entrada.maxStores ?? 100;
    const candidatos = ordenar(await (lista ?? baixarLista)(criarBuscador()), {
        paises: filtros.paises,
        faixaMaxima: entrada.maxPopularityRank ? Number(entrada.maxPopularityRank) : undefined,
        ignorar: new Set((entrada.excludeDomains ?? []).map(origemDe).filter(Boolean).map((o) => semWww(new URL(o).hostname))),
    }).slice(0, entrada.maxSitesToCheck ?? 20_000);

    const conta = {};
    const entregues = new Set();
    let conferidos = 0;
    const inicio = Date.now();
    const resumo = () =>
        log?.info(`Checked ${conferidos} of ${candidatos.length} sites in ${Math.round((Date.now() - inicio) / 1000)} s, delivered ${entregues.size} stores`, conta);

    for await (const { loja, motivo } of emParalelo(candidatos, AO_MESMO_TEMPO, (c) => conferir(c, { paginas, detalhes, quer: filtros.antes }))) {
        if (++conferidos % 1000 === 0) resumo();
        // A mesma loja aparece com vários endereços, como us.loja.com e loja.com.
        const chave = loja?.shopifyDomain ?? loja?.domain;
        const situacao = motivo ?? (entregues.has(chave) ? 'repetida' : filtros.depois(loja) ? loja.platform : 'fora do filtro');
        conta[situacao] = (conta[situacao] ?? 0) + 1;
        if (situacao !== loja?.platform) continue;
        entregues.add(chave);
        yield loja;
        if (entregues.size >= maximo) break;
    }
    resumo();
}
