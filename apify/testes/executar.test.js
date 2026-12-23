import assert from 'node:assert/strict';
import { test } from 'node:test';
import { falha, mensagemFinal, processar } from '../comum/executar.js';
import { provar } from '../scripts/provar.js';

function caixa(limite = Infinity) {
    const cobrados = [];
    const gratis = [];
    return {
        cobrados,
        gratis,
        salvarCobrando: async (item) => {
            cobrados.push(item);
            return { eventChargeLimitReached: cobrados.length >= limite };
        },
        salvarGratis: async (item) => void gratis.push(item),
        podeCobrar: () => limite > 0,
    };
}

test('cobra resultados e não cobra falhas', async () => {
    const c = caixa();
    const total = await processar(async function* () {
        yield { a: 1 };
        yield falha({ a: 2 }, new Error('not found'));
    }, {}, c);
    assert.deepEqual(total, { resultados: 1, falhas: 1, parouNoLimite: false });
    assert.deepEqual(c.cobrados, [{ a: 1 }]);
    assert.deepEqual(c.gratis, [{ a: 2, error: 'not found' }]);
});

test('para de coletar quando o limite de gasto acaba', async () => {
    let gerados = 0;
    const total = await processar(async function* () {
        for (;;) yield { n: ++gerados };
    }, {}, caixa(3));
    assert.equal(gerados, 3);
    assert.deepEqual(total, { resultados: 3, falhas: 0, parouNoLimite: true });
});

test('sem saldo nem para um resultado, nem começa', async () => {
    let comecou = false;
    await processar(async function* () {
        comecou = true;
        yield {};
    }, {}, caixa(0));
    assert.equal(comecou, false);
});

test('a mensagem final conta o que aconteceu', () => {
    assert.equal(mensagemFinal({ resultados: 1, falhas: 0 }), '1 result saved.');
    assert.equal(
        mensagemFinal({ resultados: 2, falhas: 1, parouNoLimite: true }),
        '2 results saved, 1 failed (not charged), stopped at your maximum cost per run.',
    );
});

// Usa o SDK de verdade no modo de cobrança simulada, em que cada evento custa US$ 1.
// Lista vazia de pacotes não acessa a internet.
test('com o SDK real, lista vazia termina bem e sem cobrança', () => {
    const { status, itens, registro } = provar('modelo', { entrada: { packages: [] }, ambiente: { ACTOR_TEST_PAY_PER_EVENT: '1' } });
    assert.equal(status, 0, registro);
    assert.deepEqual(itens, []);
});
