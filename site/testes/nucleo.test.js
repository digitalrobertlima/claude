const test = require('node:test');
const assert = require('node:assert');
const BP = require('../publico/assets/nucleo.js');

test('dinheiro', () => {
  const casos = { '8': 800, '8,5': 850, '8.50': 850, '1.500': 150000, '1.234,56': 123456, 'R$ 12,90': 1290, '': 0, abc: 0, '0,1': 10 };
  for (const k in casos) assert.equal(BP.centavos(k), casos[k], k);
  assert.equal(BP.reais(123456789), 'R$ 1.234.567,89');
  assert.equal(BP.reais(-550, true), '-5,50');
});
test('crc16 bate com o valor de referência CCITT-FALSE', () => assert.equal(BP.crc16('123456789'), '29B1'));
test('Pix igual ao exemplo do manual do Banco Central', () => {
  assert.equal(
    BP.pix({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'BRASILIA' }),
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D');
});
test('Pix respeita limites de tamanho e tira acento', () => {
  const s = BP.pix({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Pão de Açúcar da Conceição Ltda', cidade: 'São José dos Campos', centavos: 1005, descricao: 'x'.repeat(200) });
  assert.match(s, /540510\.05/);
  assert.match(s, /5925Pao de Acucar da Conceica6/);
  assert.match(s, /6015Sao Jose dos Ca/);
  assert.match(s, /^0002012699/);
});
test('chaves Pix', () => {
  assert.equal(BP.chavePix('celular', '(31) 91234-5678').chave, '+5531912345678');
  assert.equal(BP.chavePix('celular', '+55 31 91234-5678').chave, '+5531912345678');
  assert.ok(BP.chavePix('celular', '1234').erro);
  assert.ok(BP.chavePix('cpf', '111.111.111-11').erro);
  assert.equal(BP.chavePix('cnpj', '11.222.333/0001-81').chave, '11222333000181');
  assert.equal(BP.chavePix('cnpj', '12.ABC.345/01DE-35').chave, '12ABC34501DE35'); // exemplo da Receita, CNPJ com letras
  assert.equal(BP.chavePix('email', ' Loja@Ex.com ').chave, 'loja@ex.com');
  assert.ok(BP.chavePix('aleatoria', 'abc').erro);
});
test('cardápio vai e volta pelo link', async () => {
  const c = { nome: 'Pastelaria do Zé', whats: '5531912345678', validade: '2026-12-31', entrega: 500, aviso: 'Até 22h',
    secoes: [{ nome: 'Pastéis 🥟', itens: [{ nome: '<b>Carne</b>', preco: 800, desc: '' }, { nome: 'Queijo', preco: 750, desc: 'com orégano' }] }] };
  assert.deepEqual(await BP.decodificarCardapio('#' + await BP.codificarCardapio(c)), c);
  c.entrega = null;
  assert.equal((await BP.decodificarCardapio(await BP.codificarCardapio(c))).entrega, null);
  await assert.rejects(BP.decodificarCardapio('zlixo'));
  await assert.rejects(BP.decodificarCardapio(''));
});
test('link que infla demais é recusado', async () => {
  const c = { nome: 'a'.repeat(3e6), whats: '5531912345678', secoes: [] };
  await assert.rejects(BP.decodificarCardapio(await BP.codificarCardapio(c)));
});
test('lista de itens', () => {
  const r = BP.lerListaDeItens('Água | 4\n# Pastéis\nCarne | 8,00 | massa fina\nSem preço\n# Vazia');
  assert.equal(r.secoes.length, 2);
  assert.deepEqual(r.secoes[1].itens[0], { nome: 'Carne', preco: 800, desc: 'massa fina' });
  assert.deepEqual(r.erros, [4]);
});
test('texto do pedido', () => {
  const t = BP.textoPedido({ loja: 'Zé', itens: [{ qtd: 2, nome: 'Carne', preco: 800 }], entrega: true, taxa: 500, nome: 'Ana', endereco: 'Rua A, 1\nfundos', pagamento: 'Dinheiro', troco: 5000, obs: '' });
  assert.match(t, /2x Carne = R\$ 16,00/);
  assert.match(t, /\*Total: R\$ 21,00\*/);
  assert.match(t, /Endereço: Rua A, 1 fundos/);
  assert.match(t, /troco para R\$ 50,00/);
});
