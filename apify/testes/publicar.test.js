import assert from 'node:assert/strict';
import { test } from 'node:test';
import { montar } from '../scripts/montar.js';
import { mesmoPreco, montarPreco, publicar } from '../scripts/publicar.js';
import { carregarRobo } from '../scripts/robos.js';
import { validar } from '../scripts/validar.js';

const calado = () => {};
const arquivos = montar('modelo');

function robo(publico) {
    const r = carregarRobo('modelo');
    r.loja.publico = publico;
    return r;
}

/** Uma Apify de mentira, com só o que a publicação usa. */
function apify({ execucao = 'SUCCEEDED', itens = [{ ok: 1 }], gravaPreco = true, actor = null } = {}) {
    const estado = { actor, versao: null, builds: 0, historico: [] };
    const cliente = {
        user: () => ({ get: async () => ({ username: 'fulano' }) }),
        actors: () => ({
            create: async (dados) => (estado.actor = { id: 'a1', taggedBuilds: {}, pricingInfos: [], ...dados }),
        }),
        actor: () => ({
            get: async () => estado.actor && structuredClone(estado.actor),
            update: async ({ taggedBuilds, ...campos }) => {
                estado.historico.push(...Object.keys(campos).filter((c) => ['isPublic', 'pricingInfos'].includes(c)));
                if (!gravaPreco) delete campos.pricingInfos;
                Object.assign(estado.actor, campos);
                Object.assign(estado.actor.taggedBuilds, taggedBuilds);
            },
            version: () => ({
                get: async () => estado.versao,
                update: async (v) => void (estado.versao = v),
            }),
            versions: () => ({ create: async (v) => void (estado.versao = v) }),
            build: async () => {
                const id = `b${++estado.builds}`;
                estado.actor.taggedBuilds.beta = { buildId: id };
                return { id };
            },
            call: async () => ({ id: 'r1', status: execucao, defaultDatasetId: 'd1' }),
        }),
        build: () => ({ waitForFinish: async () => ({ status: 'SUCCEEDED' }) }),
        dataset: () => ({ listItems: async () => ({ items: itens }) }),
    };
    return { cliente, estado };
}

test('robô novo vai para a loja testado, e com preço antes de ficar público', async () => {
    const { cliente, estado } = apify();
    await publicar(cliente, robo(true), arquivos, calado);
    assert.equal(estado.actor.taggedBuilds.latest.buildId, 'b1');
    assert.equal(estado.actor.isPublic, true);
    assert.deepEqual(estado.historico, ['pricingInfos', 'isPublic']);
});

test('publicar de novo sem mudança não compila nem mexe no preço', async () => {
    const { cliente, estado } = apify();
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
        const { cliente, estado } = apify(opcoes);
        await assert.rejects(publicar(cliente, robo(true), arquivos, calado), /teste na Apify/);
        assert.equal(estado.actor.taggedBuilds.latest, undefined);
        assert.equal(estado.actor.isPublic, false);
        await assert.rejects(publicar(cliente, robo(true), arquivos, calado));
        assert.equal(estado.builds, 2);
    });
}

test('publico: false fica privado', async () => {
    const { cliente, estado } = apify();
    await publicar(cliente, robo(false), arquivos, calado);
    assert.equal(estado.actor.isPublic, false);
});

test('sem preço gravado, não vai para a loja', async () => {
    const { cliente, estado } = apify({ gravaPreco: false });
    await assert.rejects(publicar(cliente, robo(true), arquivos, calado), /não gravou o preço/);
    assert.equal(estado.actor.isPublic, false);
});

test('não muda sozinho um preço que já está valendo', async () => {
    const { cliente, estado } = apify();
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

test('a validação aponta o que a Apify recusaria', () => {
    const ruim = robo(true);
    ruim.actor.name = 'Nome Ruim';
    ruim.loja.categorias = ['INVENTADA'];
    delete ruim.entrada.properties.packages.prefill;
    const erros = validar(ruim).join('\n');
    for (const trecho of ['name deve', 'categoria', 'prefill']) assert.match(erros, new RegExp(trecho));
    assert.deepEqual(validar(robo(true)), []);
});
