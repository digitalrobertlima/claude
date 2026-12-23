import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processar } from '../comum/executar.js';
import { coletar } from '../modelo/src/coletar.js';

test('o modelo extrai os campos, ignora repetidos e segue após uma falha', async () => {
    const buscador = {
        json: async (url) => {
            if (url.endsWith('/sumiu')) throw new Error('HTTP 404');
            return {
                'dist-tags': { latest: '2.0.0' },
                versions: { '2.0.0': { license: 'MIT', dependencies: { a: '1', b: '1' } } },
                time: { '2.0.0': '2026-01-01T00:00:00.000Z' },
            };
        },
    };
    const salvos = [];
    const salvar = async (item) => (salvos.push(item), { eventChargeLimitReached: false });
    await processar((entrada) => coletar(entrada, { buscador }), { packages: ['x', ' x ', 'sumiu', ''] }, {
        salvarCobrando: salvar,
        salvarGratis: salvar,
        podeCobrar: () => true,
    });
    assert.deepEqual(salvos, [
        { package: 'x', latestVersion: '2.0.0', license: 'MIT', dependencies: 2, lastPublishedAt: '2026-01-01T00:00:00.000Z' },
        { package: 'sumiu', error: 'HTTP 404' },
    ]);
});
