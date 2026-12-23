import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { brotliDecompressSync } from 'node:zlib';
import Ajv from 'ajv';
import { ApifyClient } from 'apify-client';
import { montar } from '../scripts/montar.js';
import { mesmoPreco, montarPreco, publicar } from '../scripts/publicar.js';
import { carregarRobo, listarPastas } from '../scripts/robos.js';
import { validar } from '../scripts/validar.js';

const calado = () => {};
const arquivos = montar('modelo');

function robo(publico) {
    const r = carregarRobo('modelo');
    r.loja.publico = publico;
    return r;
}

const servidores = [];
after(() => servidores.forEach((s) => s.close()));

/**
 * Uma Apify de mentira que responde por HTTP, para os testes usarem o cliente
 * oficial de verdade: ele confere nomes de opções que um dublê deixaria passar.
 */
async function apify({ execucao = 'SUCCEEDED', itens = [{ ok: 1 }], gravaPreco = true } = {}) {
    const estado = { actor: null, versao: null, builds: 0, historico: [], execucoes: [] };
    const quando = '2026-01-01T00:00:00.000Z';
    const naoAchei = Symbol('404');
    const build = (id) => ({ id, actId: 'a1', userId: 'u1', startedAt: quando, finishedAt: quando, status: 'SUCCEEDED', meta: { origin: 'API' }, buildNumber: '0.1.1' });
    const run = () => ({
        id: 'r1', actId: 'a1', userId: 'u1', startedAt: quando, finishedAt: quando, status: execucao, meta: { origin: 'API' }, stats: {}, options: { build: 'beta', timeoutSecs: 300, memoryMbytes: 256, diskMbytes: 512 },
        buildId: 'b1', defaultDatasetId: 'd1', defaultKeyValueStoreId: 'k1', defaultRequestQueueId: 'q1',
    });

    function responder(metodo, caminho, params, corpo) {
        const rota = `${metodo} ${caminho.replace(/^\/v2\/(acts|actors)/, '/actors')}`;
        if (/^GET (\/v2)?\/users\/me$/.test(rota)) return { id: 'u1', username: 'fulano' };
        if (rota === 'POST /actors') {
            return (estado.actor = { id: 'a1', userId: 'u1', username: 'fulano', createdAt: quando, modifiedAt: quando, stats: {}, versions: [], taggedBuilds: {}, pricingInfos: [], defaultRunOptions: {}, ...corpo });
        }
        if (/^GET \/actors\/[^/]+$/.test(rota)) return estado.actor ?? naoAchei;
        if (/^PUT \/actors\/[^/]+$/.test(rota)) {
            const { taggedBuilds, ...campos } = corpo;
            estado.historico.push(...Object.keys(campos).filter((c) => ['isPublic', 'pricingInfos'].includes(c)));
            if (!gravaPreco) delete campos.pricingInfos;
            Object.assign(estado.actor, campos);
            Object.assign(estado.actor.taggedBuilds, taggedBuilds);
            return estado.actor;
        }
        if (/^GET \/actors\/a1\/versions\/0\.1$/.test(rota)) return estado.versao ?? naoAchei;
        if (/^(POST \/actors\/a1\/versions|PUT \/actors\/a1\/versions\/0\.1)$/.test(rota)) return (estado.versao = { ...corpo });
        if (rota === 'POST /actors/a1/builds') {
            const id = `b${++estado.builds}`;
            estado.actor.taggedBuilds[params.get('tag')] = { buildId: id };
            return build(id);
        }
        if (/actor-builds\/b\d+$/.test(rota)) return build(rota.split('/').at(-1));
        if (rota === 'POST /actors/a1/runs') {
            estado.execucoes.push({ entrada: corpo, ...Object.fromEntries(params) });
            return run();
        }
        if (/actor-runs\/r1$/.test(rota)) return run();
        throw new Error(`rota que a Apify de mentira não conhece: ${rota}`);
    }

    const servidor = createServer(async (req, res) => {
        const url = new URL(req.url, 'http://x');
        const pedacos = [];
        for await (const p of req) pedacos.push(p);
        let bruto = Buffer.concat(pedacos);
        if (req.headers['content-encoding'] === 'br') bruto = brotliDecompressSync(bruto);
        const enviar = (status, dados, cabecalhos = {}) => {
            res.writeHead(status, { 'content-type': 'application/json', ...cabecalhos });
            res.end(JSON.stringify(dados));
        };
        if (url.pathname.endsWith('/datasets/d1/items')) {
            const total = String(itens.length);
            return enviar(200, itens, { 'x-apify-pagination-total': total, 'x-apify-pagination-offset': '0', 'x-apify-pagination-count': total, 'x-apify-pagination-limit': '100' });
        }
        try {
            const dados = responder(req.method, decodeURIComponent(url.pathname), url.searchParams, bruto.length ? JSON.parse(bruto) : undefined);
            if (dados === naoAchei) return enviar(404, { error: { type: 'record-not-found', message: 'não achei' } });
            return enviar(200, { data: dados });
        } catch (erro) {
            return enviar(400, { error: { type: 'invalid', message: erro.message } });
        }
    });
    servidores.push(servidor);
    await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
    const cliente = new ApifyClient({ token: 'x', baseUrl: `http://127.0.0.1:${servidor.address().port}`, maxRetries: 0 });
    return { cliente, estado };
}

test('robô novo vai para a loja testado, e com preço antes de ficar público', async () => {
    const { cliente, estado } = await apify();
    await publicar(cliente, robo(true), arquivos, calado);
    assert.equal(estado.actor.taggedBuilds.latest.buildId, 'b1');
    assert.equal(estado.actor.isPublic, true);
    assert.deepEqual(estado.historico, ['pricingInfos', 'isPublic']);
    assert.deepEqual(estado.execucoes, [{ entrada: { packages: ['express', '@types/node'] }, build: 'beta', memory: '256', timeout: '300' }]);
    assert.equal(estado.actor.pricingInfos[0].pricingPerEvent.actorChargeEvents.result.eventPriceUsd, 0.002);
});

test('publicar de novo sem mudança não compila nem mexe no preço', async () => {
    const { cliente, estado } = await apify();
    await publicar(cliente, robo(true), arquivos, calado);
    await publicar(cliente, robo(true), arquivos, calado);
    assert.equal(estado.builds, 1);
    assert.deepEqual(estado.historico, ['pricingInfos', 'isPublic']);
});

for (const [caso, opcoes] of [
    ['a execução falha', { execucao: 'FAILED' }],
    ['não vem resultado', { itens: [] }],
    ['só vêm falhas', { itens: [{ error: 'x' }] }],
]) {
    test(`os clientes continuam na versão antiga quando ${caso}, e a próxima vez tenta de novo`, async () => {
        const { cliente, estado } = await apify(opcoes);
        await assert.rejects(publicar(cliente, robo(true), arquivos, calado), /teste na Apify/);
        assert.equal(estado.actor.taggedBuilds.latest, undefined);
        assert.equal(estado.actor.isPublic, false);
        await assert.rejects(publicar(cliente, robo(true), arquivos, calado));
        assert.equal(estado.builds, 2);
    });
}

test('publico: false fica privado', async () => {
    const { cliente, estado } = await apify();
    await publicar(cliente, robo(false), arquivos, calado);
    assert.equal(estado.actor.isPublic, false);
});

test('sem preço gravado, não vai para a loja', async () => {
    const { cliente, estado } = await apify({ gravaPreco: false });
    await assert.rejects(publicar(cliente, robo(true), arquivos, calado), /não gravou o preço/);
    assert.equal(estado.actor.isPublic, false);
});

test('não muda sozinho um preço que já está valendo', async () => {
    const { cliente, estado } = await apify();
    await publicar(cliente, robo(true), arquivos, calado);
    const mudado = robo(true);
    mudado.loja.precos.result.usd *= 2;
    await assert.rejects(publicar(cliente, mudado, arquivos, calado), /Apify Console/);
    assert.equal(estado.actor.pricingInfos.length, 1);
});

test('compara preços por evento e valor', () => {
    const { precos } = robo(true).loja;
    assert.equal(mesmoPreco(montarPreco(precos), precos), true);
    assert.equal(mesmoPreco(montarPreco({ ...precos, outro: precos.result }), precos), false);
    assert.equal(mesmoPreco(undefined, precos), false);
});

test('o pacote leva o código comum, o do robô e nada de testes', () => {
    const nomes = arquivos.map((a) => a.name);
    for (const nome of ['.actor/actor.json', '.actor/Dockerfile', 'comum/executar.js', 'modelo/src/main.js', 'package-lock.json']) {
        assert.ok(nomes.includes(nome), nome);
    }
    assert.ok(!nomes.some((n) => n.includes('testes') || n.includes('scripts') || n.includes('node_modules')));
});

test('o que vai para a Apify segue os formatos oficiais dela, inclusive a saída que a loja exige', () => {
    const esquema = (nome) => JSON.parse(readFileSync(new URL(`../node_modules/@apify/json_schemas/schemas/${nome}`, import.meta.url), 'utf8'));
    const ajv = new Ajv({ strict: false, allErrors: true });
    for (const nome of ['input', 'output', 'dataset', 'key_value_store']) ajv.addSchema(esquema(`${nome}.schema.json`));
    const conferir = ajv.compile(esquema('actor.schema.json'));
    for (const pasta of ['modelo', ...listarPastas()]) {
        const actor = JSON.parse(montar(pasta).find((a) => a.name === '.actor/actor.json').content);
        assert.ok(conferir(actor), `${pasta}: ${JSON.stringify(conferir.errors)}`);
        assert.ok(actor.output.properties.results);
    }
});

test('a validação aponta o que a Apify recusaria', () => {
    const ruim = robo(true);
    ruim.actor.name = 'Nome Ruim';
    ruim.loja.categorias = ['INVENTADA'];
    delete ruim.entrada.properties.packages.prefill;
    const erros = validar(ruim).join('\n');
    for (const trecho of ['name deve', 'categoria', 'prefill']) assert.match(erros, new RegExp(trecho));
    assert.deepEqual(validar(robo(true)), []);
});
