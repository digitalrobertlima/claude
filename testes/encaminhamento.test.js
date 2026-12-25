const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const NOVO = 'https://digitalrobertlima.github.io/balcao-pronto/';

for (const pagina of ['', 'cupom/', 'pix/', 'cardapio/', 'kit/', 'pedido/']) {
  test(`/claude/${pagina} encaminha e leva junto o que vem depois do #`, () => {
    const html = fs.readFileSync(path.join(__dirname, '../paginas', pagina, 'index.html'), 'utf8');
    const script = html.match(/<script>(.*?)<\/script>/s)[1];
    let destino;
    new Function('location', script)({ search: '?a=1', hash: '#cardapio', replace: (u) => { destino = u; } });
    assert.strictEqual(destino, `${NOVO}${pagina}?a=1#cardapio`);
  });
}
