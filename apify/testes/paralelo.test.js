import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerParte } from '../comum/http.js';
import { emParalelo } from '../comum/paralelo.js';

test('processa tudo sem passar do limite ao mesmo tempo', async () => {
    let agora = 0;
    let pico = 0;
    const saida = [];
    for await (const n of emParalelo([5, 1, 3, 2, 4], 2, async (n) => {
        pico = Math.max(pico, ++agora);
        await new Promise((ok) => setTimeout(ok, n));
        agora--;
        return n;
    })) saida.push(n);
    assert.equal(pico, 2);
    assert.deepEqual(saida.sort(), [1, 2, 3, 4, 5]);
});

test('parar no meio não inicia mais nada', async () => {
    let iniciados = 0;
    for await (const _ of emParalelo(Array(100).fill(0), 3, async () => ++iniciados)) break;
    await new Promise((ok) => setTimeout(ok, 5));
    assert.equal(iniciados, 4);
});

test('lê só a amostra quando a página não interessa, e respeita o máximo', async () => {
    const corpo = () => new Response(new ReadableStream({
        start(c) {
            for (let i = 0; i < 10; i++) c.enqueue(new TextEncoder().encode('x'.repeat(10)));
            c.close();
        },
    }));
    assert.equal((await lerParte(corpo(), { maximo: 95, amostra: 20, continuar: () => false })).length, 20);
    assert.equal((await lerParte(corpo(), { maximo: 95, amostra: 20 })).length, 95);
    assert.equal((await lerParte(corpo(), { maximo: 500 })).length, 100);
});
