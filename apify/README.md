# Robôs de dados na Apify

Robôs (Actors) que coletam dados públicos de empresas e produtos e são vendidos por uso na [Apify Store](https://apify.com/store).

- `robos/<nome>/`: um robô por pasta. Tudo que está aqui é publicado.
- `modelo/`: um robô pequeno que funciona, para copiar. Nunca é publicado.
- `comum/`: o que todos usam. `http.js` acessa a internet com novas tentativas; `executar.js` lê a entrada, salva e cobra.
- `scripts/`: validação, teste e publicação.
- `robos/<nome>/package.json` (opcional): para um robô que precisa de pacotes só dele, com o próprio `package-lock.json`. Os outros usam os desta pasta.
- `robos/<nome>/provas.json` (opcional): outras entradas para rodar contra sites de verdade a cada mudança.

## Criar um robô

1. Copie `modelo/` para `robos/<nome>/`. Em `src/`, os imports de `../../comum/` passam a ser `../../../comum/`.
2. Troque o nome, os textos, a entrada e os campos do resultado em `.actor/`. O nome da pasta é o nome do robô.
3. Escreva a coleta em `src/coletar.js`. Ela devolve um resultado por vez, e `falha(...)` para o que não deu certo.
4. Defina categoria e preço em `loja.json`. Se o robô precisa de um navegador, indique ali a `imagem` do Docker. Uma execução para depois de uma hora, a não ser que `tempoMaximoSegundos` diga outra coisa. O `README.md` da pasta é a página de venda, em inglês.
5. Deixe `"publico": false` até conferir o robô na Apify. Com `true`, ele vai para a loja.

O `prefill` da entrada precisa trazer resultado em poucos segundos: a Apify roda o robô com ele todos os dias e rebaixa quem falha.

## Testar

```sh
npm ci
npm run validar            # o que a Apify recusaria
npm test
npm run provar             # roda de verdade, com a entrada de exemplo
npm run provar -- modelo   # só um
```

## Publicar

Ao entrar na `main`, o GitHub Actions testa tudo e publica o que mudou. Precisa do segredo `APIFY_TOKEN` no repositório; sem ele, só testa.

Cada versão é compilada e testada na Apify antes de os clientes a receberem. O preço é definido antes de o robô aparecer na loja. Depois disso, mudança de preço é feita à mão no Apify Console, porque avisa os clientes e só pode uma vez por mês.

## Regras

- Só dados públicos de empresas e produtos. Nada de telefone, e-mail ou perfil de pessoas.
- O cliente paga por resultado entregue. Falha não é cobrada.
- O repositório é público: nada de chaves nem de faturamento.

## Aparência na loja

Cada robô tem uma pasta `imagens/` com `icone.png` (512 × 512) e `capa.png`. A capa aparece no `README.md` do robô pelo endereço dela no GitHub. A Apify não aceita o ícone pela API: ele é enviado à mão no Apify Console, em **Publishing > Display information**.
