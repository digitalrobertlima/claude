/* Núcleo do Balcão Pronto: dinheiro, Pix, cardápio em link e cupom.
   Funciona no navegador (window.BP) e no Node (testes). Não envia nada para servidor. */
(function (raiz) {
  'use strict';
  const BP = {};

  /* ---------- Dinheiro (sempre em centavos inteiros) ---------- */
  BP.centavos = function (texto) {
    let s = String(texto == null ? '' : texto).replace(/[^\d.,]/g, '');
    if (!s) return 0;
    const virgula = s.lastIndexOf(',');
    if (virgula >= 0) {
      s = s.slice(0, virgula).replace(/[.,]/g, '') + '.' + s.slice(virgula + 1);
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, ''); // 1.500 é mil e quinhentos
    }
    const n = Math.round(parseFloat(s) * 100);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  BP.reais = function (centavos, semCifrao) {
    const sinal = centavos < 0 ? '-' : '';
    const abs = Math.abs(Math.round(centavos));
    const inteiro = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
    return sinal + (semCifrao ? '' : 'R$ ') + inteiro + ',' + String(abs % 100).padStart(2, '0');
  };

  /* ---------- Pix (BR Code estático, padrão do Banco Central) ---------- */
  BP.semAcento = function (texto) {
    return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();
  };
  function digitoOk(base, pesos, digito) {
    // Vale para CPF e para CNPJ, inclusive o CNPJ com letras (valor = código ASCII - 48).
    let soma = 0;
    for (let i = 0; i < pesos.length; i++) soma += (base.charCodeAt(i) - 48) * pesos[i];
    const resto = soma % 11;
    return Number(digito) === (resto < 2 ? 0 : 11 - resto);
  }
  BP.cpfValido = function (d) {
    return /^\d{11}$/.test(d) && !/^(\d)\1+$/.test(d) &&
      digitoOk(d, [10, 9, 8, 7, 6, 5, 4, 3, 2], d[9]) &&
      digitoOk(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2], d[10]);
  };
  BP.cnpjValido = function (d) {
    return /^[0-9A-Z]{12}\d{2}$/.test(d) && !/^(\d)\1+$/.test(d) &&
      digitoOk(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], d[12]) &&
      digitoOk(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], d[13]);
  };
  const DDD = /^[1-9][1-9]/;
  /* Devolve { chave } pronta para o QR Code ou { erro } em português. */
  BP.chavePix = function (tipo, valor) {
    const v = String(valor || '').trim();
    if (!v) return { erro: 'Digite a sua chave Pix.' };
    if (tipo === 'aleatoria') {
      const k = v.toLowerCase();
      return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(k) ? { chave: k }
        : { erro: 'A chave aleatória tem 36 letras e números com traços. Copie do app do banco.' };
    }
    if (tipo === 'celular') {
      let d = v.replace(/\D/g, '');
      if (d.length === 13 && d.startsWith('55')) d = d.slice(2);
      return d.length === 11 && DDD.test(d) && d[2] === '9' ? { chave: '+55' + d }
        : { erro: 'Digite o celular com DDD, por exemplo 31 91234-5678.' };
    }
    if (tipo === 'email') {
      const e = v.toLowerCase();
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 77 ? { chave: e }
        : { erro: 'Esse e-mail parece incompleto.' };
    }
    if (tipo === 'cnpj') {
      const c = v.toUpperCase().replace(/[^0-9A-Z]/g, '');
      return BP.cnpjValido(c) ? { chave: c } : { erro: 'Esse CNPJ não confere. Veja se falta algum número.' };
    }
    if (tipo === 'cpf') {
      const c = v.replace(/\D/g, '');
      return BP.cpfValido(c) ? { chave: c } : { erro: 'Esse CPF não confere. Veja se falta algum número.' };
    }
    return { erro: 'Escolha o tipo da chave.' };
  };
  BP.crc16 = function (texto) {
    let crc = 0xffff;
    for (let i = 0; i < texto.length; i++) {
      crc ^= texto.charCodeAt(i) << 8;
      for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  };
  const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
  /* { chave, nome, cidade, centavos?, descricao?, txid? } -> texto do Pix Copia e Cola */
  BP.pix = function (p) {
    const nome = BP.semAcento(p.nome).slice(0, 25).trim();
    const cidade = BP.semAcento(p.cidade).slice(0, 15).trim();
    if (!p.chave || !nome || !cidade) throw new Error('Pix precisa de chave, nome e cidade.');
    const txid = String(p.txid || '').replace(/[^0-9A-Za-z]/g, '').slice(0, 25) || '***';
    let conta = tlv('00', 'br.gov.bcb.pix') + tlv('01', p.chave);
    const espaco = 99 - conta.length - 4;
    const desc = BP.semAcento(p.descricao).slice(0, Math.max(0, espaco)).trim();
    if (desc) conta += tlv('02', desc);
    let s = tlv('00', '01') + tlv('26', conta) + tlv('52', '0000') + tlv('53', '986');
    if (p.centavos > 0) s += tlv('54', Math.floor(p.centavos / 100) + '.' + String(p.centavos % 100).padStart(2, '0'));
    s += tlv('58', 'BR') + tlv('59', nome) + tlv('60', cidade) + tlv('62', tlv('05', txid)) + '6304';
    return s + BP.crc16(s);
  };

  /* ---------- WhatsApp ---------- */
  BP.whats = function (valor) {
    let d = String(valor || '').replace(/\D/g, '');
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
    return (d.length === 10 || d.length === 11) && DDD.test(d) ? '55' + d : '';
  };
  BP.linkWhats = (numero, texto) =>
    'https://wa.me/' + (numero || '') + '?text=' + encodeURIComponent(texto);

  /* ---------- Cardápio dentro do link ----------
     { nome, whats, validade 'AAAA-MM-DD'|'' , entrega centavos|null, aviso, secoes:[{nome,itens:[{nome,preco,desc}]}] }
     O cardápio vai depois do #, parte do endereço que o navegador não manda ao servidor. */
  const paraB64 = (bytes) => {
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const deB64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const LIMITE = 200000;
  async function passar(bytes, fluxo) {
    const leitor = new Blob([bytes]).stream().pipeThrough(fluxo).getReader();
    const partes = [];
    let total = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.length;
      if (total > LIMITE) { leitor.cancel().catch(() => {}); throw new Error('Cardápio grande demais.'); }
      partes.push(value);
    }
    const tudo = new Uint8Array(total);
    let i = 0;
    for (const p of partes) { tudo.set(p, i); i += p.length; }
    return tudo;
  }
  BP.codificarCardapio = async function (c) {
    const curto = [c.nome, c.whats, c.validade || '', c.entrega == null ? -1 : c.entrega, c.aviso || '',
      c.secoes.map((s) => [s.nome, s.itens.map((i) => (i.desc ? [i.nome, i.preco, i.desc] : [i.nome, i.preco]))])];
    const bytes = new TextEncoder().encode(JSON.stringify(curto));
    if (typeof CompressionStream !== 'undefined') {
      try { return 'z' + paraB64(await passar(bytes, new CompressionStream('deflate-raw'))); } catch (e) { /* usa o simples */ }
    }
    return 'j' + paraB64(bytes);
  };
  BP.decodificarCardapio = async function (codigo) {
    const t = String(codigo || '').replace(/^#/, '');
    let bytes = deB64(t.slice(1));
    if (t[0] === 'z') bytes = await passar(bytes, new DecompressionStream('deflate-raw'));
    else if (t[0] !== 'j') throw new Error('Link desconhecido.');
    const a = JSON.parse(new TextDecoder().decode(bytes));
    const txt = (v, n) => String(v == null ? '' : v).slice(0, n);
    const num = (v) => (Number.isInteger(v) && v >= 0 && v < 1e9 ? v : 0);
    const c = {
      nome: txt(a[0], 60), whats: BP.whats(a[1]), validade: /^\d{4}-\d{2}-\d{2}$/.test(a[2]) ? a[2] : '',
      entrega: a[3] === -1 ? null : num(a[3]), aviso: txt(a[4], 200),
      secoes: a[5].map((s) => ({
        nome: txt(s[0], 60),
        itens: s[1].map((i) => ({ nome: txt(i[0], 80), preco: num(i[1]), desc: txt(i[2], 160) })),
      })),
    };
    if (!c.nome || !c.whats || !c.secoes.length) throw new Error('Cardápio incompleto.');
    return c;
  };
  /* Texto simples -> seções. "# Pastéis" abre seção; "Pastel de carne | 8,00 | massa fina" é item. */
  BP.lerListaDeItens = function (texto) {
    const secoes = [], erros = [];
    let atual = null;
    String(texto || '').split('\n').forEach((bruta, n) => {
      const linha = bruta.trim();
      if (!linha) return;
      if (linha[0] === '#') {
        atual = { nome: linha.replace(/^#+\s*/, '').slice(0, 60), itens: [] };
        secoes.push(atual);
        return;
      }
      const p = linha.split('|').map((x) => x.trim());
      const preco = BP.centavos(p[1]);
      if (!p[0] || !preco) { erros.push(n + 1); return; }
      if (!atual) { atual = { nome: 'Cardápio', itens: [] }; secoes.push(atual); }
      atual.itens.push({ nome: p[0].slice(0, 80), preco, desc: (p[2] || '').slice(0, 160) });
    });
    return { secoes: secoes.filter((s) => s.itens.length), erros };
  };
  BP.hojeISO = function (d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  /* ---------- Pedido em texto de WhatsApp ---------- */
  BP.PAGAMENTOS = ['Pix', 'Dinheiro', 'Cartão'];
  BP.textoPedido = function (o) {
    const umaLinha = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const subtotal = o.itens.reduce((s, i) => s + i.qtd * i.preco, 0);
    const taxa = o.entrega ? o.taxa || 0 : 0;
    const l = ['*Pedido - ' + umaLinha(o.loja) + '*', ''];
    o.itens.forEach((i) => l.push(i.qtd + 'x ' + umaLinha(i.nome) + ' = ' + BP.reais(i.qtd * i.preco)));
    l.push('');
    if (taxa) l.push('Entrega: ' + BP.reais(taxa));
    l.push('*Total: ' + BP.reais(subtotal + taxa) + '*', '', 'Nome: ' + umaLinha(o.nome));
    l.push(o.entrega ? 'Endereço: ' + umaLinha(o.endereco) : 'Retirada no balcão');
    l.push('Pagamento: ' + o.pagamento + (o.pagamento === 'Dinheiro' && o.troco ? ' (troco para ' + BP.reais(o.troco) + ')' : ''));
    if (umaLinha(o.obs)) l.push('Obs: ' + umaLinha(o.obs));
    return l.join('\n');
  };

  /* ---------- Tela ---------- */
  /* Cria elementos sem innerHTML, então nome de produto nunca vira código. */
  BP.el = function (tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k in e && typeof v !== 'string') e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...filhos.flat().filter((f) => f != null && f !== false));
    return e;
  };
  BP.qrSvg = function (texto) {
    const q = raiz.qrcode(0, 'M');
    q.addData(texto, 'Byte');
    q.make();
    const n = q.getModuleCount(), NS = 'http://www.w3.org/2000/svg';
    let d = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!q.isDark(y, x)) continue;
        let w = 1;
        while (x + w < n && q.isDark(y, x + w)) w++;
        d += 'M' + (x + 4) + ' ' + (y + 4) + 'h' + w + 'v1h-' + w + 'z';
        x += w - 1;
      }
    }
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + (n + 8) + ' ' + (n + 8));
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'QR Code Pix');
    const fundo = document.createElementNS(NS, 'path');
    fundo.setAttribute('fill', '#fff');
    fundo.setAttribute('d', 'M0 0h' + (n + 8) + 'v' + (n + 8) + 'H0z');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('fill', '#000');
    path.setAttribute('d', d);
    svg.append(fundo, path);
    return svg;
  };
  /* Cupom. c: { largura 80|58, logo, loja, linhasLoja[], titulo, data, info[], itens[], semPrecos,
     taxa, desconto, pagamento, recebido, pix, obs, rodape, credito } */
  BP.cupom = function (c) {
    const el = BP.el;
    const par = (a, b, cls) => el('div', { class: 'c-par ' + (cls || '') }, el('span', {}, a), el('span', {}, b));
    const corte = () => el('div', { class: 'c-corte' });
    const subtotal = c.itens.reduce((s, i) => s + i.qtd * i.preco, 0);
    const total = Math.max(0, subtotal + (c.taxa || 0) - (c.desconto || 0));
    const r = el('div', { class: 'cupom' + (c.largura === 58 ? ' c58' : '') });
    if (c.logo) r.append(el('img', { class: 'c-logo', src: c.logo, alt: '' }));
    r.append(el('div', { class: 'c-loja' }, c.loja || 'Sua loja'));
    (c.linhasLoja || []).filter(Boolean).forEach((t) => r.append(el('div', { class: 'c-meio' }, t)));
    r.append(corte());
    if (c.titulo) r.append(el('div', { class: 'c-titulo' }, c.titulo));
    if (c.data) r.append(el('div', {}, c.data));
    (c.info || []).filter(Boolean).forEach((t) => r.append(el('div', {}, t)));
    r.append(corte());
    c.itens.forEach((i) => {
      if (c.semPrecos) r.append(el('div', { class: 'c-cozinha' }, i.qtd + 'x ' + i.nome));
      else r.append(par(i.qtd + 'x ' + i.nome, BP.reais(i.qtd * i.preco, true)));
    });
    r.append(corte());
    if (!c.semPrecos) {
      if (c.taxa || c.desconto) r.append(par('Subtotal', BP.reais(subtotal, true)));
      if (c.taxa) r.append(par('Entrega', BP.reais(c.taxa, true)));
      if (c.desconto) r.append(par('Desconto', '-' + BP.reais(c.desconto, true)));
      r.append(par('TOTAL', BP.reais(total), 'c-total'));
      if (c.pagamento) r.append(par('Pagamento', c.pagamento));
      if (c.recebido > total) {
        r.append(par('Recebido', BP.reais(c.recebido, true)), par('Troco', BP.reais(c.recebido - total, true)));
      }
    }
    if (c.obs) r.append(el('div', { class: 'c-obs' }, 'Obs: ' + c.obs));
    if (c.pix && !c.semPrecos) {
      r.append(corte(), el('div', { class: 'c-meio' }, 'Pague com Pix'), el('div', { class: 'c-qr' }, BP.qrSvg(c.pix)));
    }
    if (!c.semPrecos) {
      if (c.rodape) r.append(el('div', { class: 'c-meio c-rodape' }, c.rodape));
      r.append(el('div', { class: 'c-meio c-mini' }, 'NÃO É DOCUMENTO FISCAL'));
    }
    if (c.credito) r.append(el('div', { class: 'c-meio c-mini' }, c.credito));
    return r;
  };
  /* Imprime só os nós passados, um por folha. */
  BP.imprimir = function (...nos) {
    const velho = document.getElementById('papel');
    if (velho) velho.remove();
    const papel = BP.el('div', { id: 'papel' }, nos);
    document.body.append(papel);
    return Promise.all([...papel.querySelectorAll('img')].map((i) => i.decode().catch(() => {})))
      .then(() => raiz.print());
  };
  BP.copiar = async function (texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch (e) { /* tenta do jeito antigo */ }
    const t = BP.el('textarea', { class: 'fora' });
    t.value = texto;
    document.body.append(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    t.remove();
    return ok;
  };
  BP.guardar = function (chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; } catch (e) { return false; }
  };
  BP.pegar = function (chave, padrao) {
    try { return JSON.parse(localStorage.getItem(chave)) || padrao; } catch (e) { return padrao; }
  };
  BP.avisar = function (texto) {
    let a = document.getElementById('aviso');
    if (!a) { a = BP.el('div', { id: 'aviso', role: 'status' }); document.body.append(a); }
    a.textContent = texto;
    a.classList.add('ver');
    clearTimeout(BP._t);
    BP._t = setTimeout(() => a.classList.remove('ver'), 3500);
  };

  raiz.BP = BP;
  if (typeof module !== 'undefined' && module.exports) module.exports = BP;
})(typeof window !== 'undefined' ? window : globalThis);
