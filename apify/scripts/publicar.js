// Publica na Apify: envia o código, compila, testa na plataforma e só então
// troca a versão que os clientes usam. Precisa de APIFY_TOKEN no ambiente.

import { pathToFileURL } from 'node:url';
import { ApifyClient } from 'apify-client';
import { montar } from './montar.js';
import { carregarRobo, entradaDeExemplo, listarPastas } from './robos.js';
import { validar } from './validar.js';

// Fatia da Apify, igual para todos os robôs: https://docs.apify.com/actors/monetize/pay-per-event
const FATIA_APIFY = 0.2;

export function precoAtual(actor, agora = new Date()) {
    return (actor.pricingInfos ?? [])
        .filter((p) => new Date(p.startedAt) <= agora)
        .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))[0];
}

export function montarPreco(precos, agora = new Date()) {
    return {
        pricingModel: 'PAY_PER_EVENT',
        apifyMarginPercentage: FATIA_APIFY,
        createdAt: agora,
        startedAt: agora,
        pricingPerEvent: {
            actorChargeEvents: Object.fromEntries(
                Object.entries(precos).map(([evento, { titulo, descricao, usd }], i) => [
                    evento,
                    { eventTitle: titulo, eventDescription: descricao, eventPriceUsd: usd, isPrimaryEvent: i === 0 },
                ]),
            ),
        },
    };
}

/** Compara só os valores cobrados: evento a mais, a menos ou com outro preço. */
export function mesmoPreco(atual, precos) {
    if (atual?.pricingModel !== 'PAY_PER_EVENT') return false;
    const eventos = atual.pricingPerEvent.actorChargeEvents ?? {};
    const nomes = Object.keys(precos);
    return nomes.length === Object.keys(eventos).length && nomes.every((n) => eventos[n]?.eventPriceUsd === precos[n].usd);
}

export function mesmosArquivos(a = [], b = []) {
    const emMapa = (lista) => new Map(lista.filter((f) => !f.folder).map((f) => [f.name, f.content]));
    const [x, y] = [emMapa(a), emMapa(b)];
    return x.size === y.size && [...x].every(([nome, conteudo]) => y.get(nome) === conteudo);
}

async function enviarCodigo(cliente, actor, robo, arquivos) {
    const numero = robo.actor.version;
    const versao = { versionNumber: numero, sourceType: 'SOURCE_FILES', buildTag: 'beta', sourceFiles: arquivos };
    const daApi = cliente.actor(actor.id).version(numero);
    if (await daApi.get()) await daApi.update(versao);
    else await cliente.actor(actor.id).versions().create(versao);

    const { id } = await cliente.actor(actor.id).build(numero, { tag: 'beta', useCache: true });
    const compilado = await cliente.build(id).waitForFinish({ waitSecs: 600 });
    if (compilado.status !== 'SUCCEEDED') throw new Error(`a compilação terminou em ${compilado.status} (build ${id})`);

    const execucao = await cliente.actor(actor.id).call(entradaDeExemplo(robo.entrada), {
        build: 'beta',
        memory: robo.actor.minMemoryMbytes ?? 256,
        runTimeoutSecs: 300,
        log: null,
    });
    const { items } = await cliente.dataset(execucao.defaultDatasetId).listItems({ limit: 100 });
    if (execucao.status !== 'SUCCEEDED' || !items.some((i) => !i.error)) {
        throw new Error(`o teste na Apify terminou em ${execucao.status} com ${items.length} item(ns) (run ${execucao.id})`);
    }
    await cliente.actor(actor.id).update({ taggedBuilds: { latest: { buildId: id } } });
}

export async function publicar(cliente, robo, arquivos, registrar = console.log) {
    const erros = validar(robo);
    if (erros.length) throw new Error(erros.join('; '));

    const { username } = await cliente.user('me').get();
    const nome = robo.actor.name;
    let actor = await cliente.actor(`${username}/${nome}`).get();
    if (!actor) {
        // Nasce privado. Só vai para a loja no fim, já testado e com preço.
        actor = await cliente.actors().create({ name: nome, title: robo.actor.title, isPublic: false });
        registrar(`${nome}: criado`);
    }

    const { beta, latest } = actor.taggedBuilds ?? {};
    const noAr = await cliente.actor(actor.id).version(robo.actor.version).get();
    // Se o último teste falhou, beta e latest apontam para builds diferentes e o envio se repete.
    const emDia = latest?.buildId && latest.buildId === beta?.buildId && mesmosArquivos(noAr?.sourceFiles, arquivos);
    if (emDia) registrar(`${nome}: código já está no ar`);
    else {
        await enviarCodigo(cliente, actor, robo, arquivos);
        registrar(`${nome}: nova versão testada e no ar`);
    }

    await cliente.actor(actor.id).update({
        title: robo.actor.title,
        description: robo.actor.description,
        seoTitle: robo.loja.seoTitle,
        seoDescription: robo.loja.seoDescription,
        categories: robo.loja.categorias,
        actorPermissionLevel: 'LIMITED_PERMISSIONS',
        defaultRunOptions: { build: 'latest', memoryMbytes: robo.actor.minMemoryMbytes ?? 256, timeoutSecs: robo.loja.tempoMaximoSegundos ?? 3600 },
        exampleRunInput: { body: JSON.stringify(entradaDeExemplo(robo.entrada)), contentType: 'application/json; charset=utf-8' },
    });

    if (!robo.loja.publico) {
        // Tirar da loja um robô com clientes é decisão de gente, então aqui só avisa.
        registrar(`${nome}: ${actor.isPublic ? 'AVISO: continua público na Apify, mas loja.json diz publico: false' : 'privado'}`);
        return;
    }

    if (!mesmoPreco(precoAtual(actor), robo.loja.precos)) {
        // Mudar preço de quem já paga avisa os clientes e só pode uma vez por mês: fica manual.
        if (precoAtual(actor)?.pricingModel === 'PAY_PER_EVENT') {
            throw new Error('o preço no ar é diferente do loja.json; mude no Apify Console, em Publishing > Monetization');
        }
        await cliente.actor(actor.id).update({ pricingInfos: [...(actor.pricingInfos ?? []), montarPreco(robo.loja.precos)] });
        if (!mesmoPreco(precoAtual(await cliente.actor(actor.id).get(), new Date(Date.now() + 60_000)), robo.loja.precos)) {
            throw new Error('a Apify não gravou o preço; o robô não foi para a loja, para não rodar de graça');
        }
        registrar(`${nome}: preço definido`);
    }
    if (!actor.isPublic) await cliente.actor(actor.id).update({ isPublic: true });
    registrar(`${nome}: na loja em https://apify.com/${username}/${nome}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    if (!process.env.APIFY_TOKEN) throw new Error('Falta APIFY_TOKEN');
    const cliente = new ApifyClient({ token: process.env.APIFY_TOKEN });
    const pastas = process.argv.slice(2).filter(Boolean);
    for (const pasta of pastas.length ? pastas : listarPastas()) {
        try {
            await publicar(cliente, carregarRobo(pasta), montar(pasta));
        } catch (erro) {
            console.error(`${pasta}: ${erro.message}`);
            process.exitCode = 1;
        }
    }
}
