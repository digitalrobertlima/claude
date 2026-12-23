# Balcão Pronto

Ferramentas grátis para pequeno comércio: cupom de 80 e 58 mm, QR Code Pix e cardápio com pedido no WhatsApp.

- `publico/` é o site inteiro, em HTML, CSS e JavaScript puros. Não há etapa de build.
- `publico/assets/nucleo.js` tem as regras de dinheiro, Pix, cardápio e cupom.
- `publico/assets/venda.js` guarda o link de pagamento do kit. Com ele vazio, a página do kit diz que as vendas abrem em breve.
- `testes/` roda com `node --test 'site/testes/*.test.js'`.

Para ver no seu computador: `python3 -m http.server -d site/publico` e abra http://localhost:8000.

O código da versão paga não fica neste repositório, que é público. O cardápio e a mensagem de pedido são lidos por ela, então mudanças no formato de `textoPedido` ou `codificarCardapio` precisam continuar aceitando o formato antigo.

Fontes: Lilita One, Atkinson Hyperlegible e IBM Plex Mono (SIL OFL). QR Code: qrcode-generator, de Kazuhiko Arase (MIT).
