import assert from 'node:assert/strict';
import { test } from 'node:test';
import { criarBuscador, ErroHttp, esperaPedida } from '../comum/http.js';

const URL_TESTE = 'https://exemplo.com/a';
const resposta = (status, corpo = '{}', headers = {}) => new Response(corpo, { status, headers });

function preparar(respostas, opcoes = {}) {
    const esperas = [];
    let pedidos = 0;
    const buscador = criarBuscador({
        fetch: async () => {
            const proxima = respostas[pedidos++];
            if (proxima instanceof Error) throw proxima;
            return proxima;
        },
        dormir: async (ms) => void esperas.push(ms),
        ...opcoes,
    });
    return { buscador, esperas, pedidos: () => pedidos };
}

test('tenta de novo depois de erro passageiro', async () => {
    const { buscador, esperas, pedidos } = preparar([resposta(503), new TypeError('fetch failed'), resposta(200, '{"a":1}')]);
    assert.deepEqual(await buscador.json(URL_TESTE), { a: 1 });
    assert.equal(pedidos(), 3);
    assert.ok(esperas[1] > esperas[0]);
});

test('não insiste em erro definitivo', async () => {
    const { buscador, pedidos } = preparar([resposta(404)]);
    await assert.rejects(buscador.json(URL_TESTE), (e) => e instanceof ErroHttp && e.status === 404);
    assert.equal(pedidos(), 1);
});

test('desiste depois do número de tentativas', async () => {
    const { buscador, pedidos } = preparar([resposta(500), resposta(500)], { tentativas: 2 });
    await assert.rejects(buscador.json(URL_TESTE), /HTTP 500/);
    assert.equal(pedidos(), 2);
});

test('respeita a espera que o site pede', async () => {
    const { buscador, esperas } = preparar([resposta(429, '', { 'retry-after': '7' }), resposta(200)]);
    await buscador.json(URL_TESTE);
    assert.deepEqual(esperas, [7000]);
});

test('não fica preso quando a espera pedida é longa demais', async () => {
    const { buscador, pedidos } = preparar([resposta(429, '', { 'retry-after': '3600' })]);
    await assert.rejects(buscador.json(URL_TESTE), /HTTP 429/);
    assert.equal(pedidos(), 1);
});

test('espaça os pedidos', async () => {
    const { buscador, esperas } = preparar([resposta(200), resposta(200), resposta(200)], { intervaloMs: 1000 });
    await Promise.all([1, 2, 3].map(() => buscador.texto(URL_TESTE)));
    assert.equal(esperas.length, 2);
    assert.ok(esperas[0] > 900 && esperas[1] > 1900);
});

test('entende Retry-After em segundos e em data', () => {
    assert.equal(esperaPedida('2'), 2000);
    assert.equal(esperaPedida('Thu, 01 Jan 1970 00:00:05 GMT', 1000), 4000);
    assert.equal(esperaPedida(null), null);
    assert.equal(esperaPedida('sei lá'), null);
});
