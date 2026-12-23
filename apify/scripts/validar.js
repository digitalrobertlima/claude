// Pega antes da publicação o que a Apify recusaria, ou o que faria um robô
// falhar no teste diário dela e perder destaque na loja.

import { pathToFileURL } from 'node:url';
import { ACTOR_CATEGORIES } from '@apify/consts';
import { validateInputSchema } from '@apify/input_schema';
import Ajv from 'ajv/dist/2019.js';
import { EVENTO_RESULTADO } from '../comum/executar.js';
import { carregarRobo, entradaDeExemplo, listarPastas } from './robos.js';

export function validar({ pasta, actor, entrada, loja, leiame }) {
    const erros = [];
    const exigir = (ok, mensagem) => ok || erros.push(mensagem);

    exigir(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(actor.name ?? ''), 'actor.json: name deve ter só minúsculas, números e hífens');
    if (pasta.startsWith('robos/')) exigir(pasta === `robos/${actor.name}`, 'a pasta deve ter o mesmo nome do robô');
    exigir(/^\d+\.\d+$/.test(actor.version ?? ''), 'actor.json: version deve ser MAIOR.MENOR');
    exigir(actor.title?.length > 0 && actor.title.length <= 60, 'actor.json: title deve ter de 1 a 60 letras');
    exigir(actor.description?.length > 0 && actor.description.length <= 300, 'actor.json: description deve ter de 1 a 300 letras');
    exigir(actor.maxMemoryMbytes <= 32768, 'actor.json: defina maxMemoryMbytes, para um robô não gastar mais do que cobra');
    exigir(actor.storages?.dataset?.fields?.properties, 'actor.json: descreva os campos do resultado');

    try {
        validateInputSchema(new Ajv({ strict: false }), entrada);
    } catch (erro) {
        erros.push(`input_schema.json: ${erro.message}`);
    }
    const exemplo = entradaDeExemplo(entrada);
    for (const campo of entrada.required ?? []) {
        exigir(campo in exemplo, `input_schema.json: ${campo} é obrigatório e precisa de prefill para o teste diário`);
    }

    exigir(typeof loja.publico === 'boolean', 'loja.json: publico deve ser true ou false');
    exigir(loja.categorias?.length > 0 && loja.categorias.every((c) => c in ACTOR_CATEGORIES), 'loja.json: categoria que a Apify não conhece');
    exigir(loja.seoTitle?.length > 0 && loja.seoTitle.length <= 60, 'loja.json: seoTitle deve ter de 1 a 60 letras');
    exigir(loja.seoDescription?.length > 0 && loja.seoDescription.length <= 160, 'loja.json: seoDescription deve ter de 1 a 160 letras');
    exigir(loja.precos?.[EVENTO_RESULTADO], `loja.json: falta o preço do evento ${EVENTO_RESULTADO}`);
    for (const [evento, preco] of Object.entries(loja.precos ?? {})) {
        exigir(preco.titulo && preco.descricao && preco.usd > 0, `loja.json: o evento ${evento} precisa de titulo, descricao e usd`);
    }

    exigir(leiame.trim().length > 300, 'README.md: é a página de venda do robô, escreva mais');
    return erros;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    let falhou = false;
    for (const pasta of ['modelo', ...listarPastas()]) {
        const erros = validar(carregarRobo(pasta));
        console.log(erros.length ? `✗ ${pasta}` : `✓ ${pasta}`);
        for (const erro of erros) console.log(`    ${erro}`);
        falhou ||= erros.length > 0;
    }
    process.exitCode = falhou ? 1 : 0;
}
