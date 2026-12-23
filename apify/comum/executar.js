// O caminho que todo robô percorre: lê a entrada, coleta, salva, cobra.
//
// Um robô entrega uma função `async function* coletar(entrada, { log, guardar })` que
// devolve um resultado por vez. `guardar(nome, conteudo, tipo)` salva um arquivo
// e devolve o link dele. Para um item que falhou, ela devolve
// `falha({ ... }, erro)`: o cliente vê o motivo na tabela e não paga por ele.

import { Actor, log } from 'apify';

export const EVENTO_RESULTADO = 'result';

const FALHA = Symbol('falha');

export function falha(contexto, erro) {
    return { [FALHA]: true, item: { ...contexto, error: erro instanceof Error ? erro.message : String(erro) } };
}

/** Separado do SDK para poder ser testado sem a plataforma. */
export async function processar(coletar, entrada, { salvarCobrando, salvarGratis, podeCobrar, log: registro, guardar }) {
    const total = { resultados: 0, falhas: 0, parouNoLimite: false };
    // Confere antes de começar: sem saldo nem para um resultado, não trabalha de graça.
    if (!podeCobrar()) return { ...total, parouNoLimite: true };
    for await (const saida of coletar(entrada, { log: registro, guardar })) {
        if (saida?.[FALHA]) {
            await salvarGratis(saida.item);
            total.falhas++;
            continue;
        }
        const { eventChargeLimitReached } = await salvarCobrando(saida);
        total.resultados++;
        if (eventChargeLimitReached) {
            total.parouNoLimite = true;
            break;
        }
    }
    return total;
}

export function mensagemFinal({ resultados, falhas, parouNoLimite }) {
    const partes = [`${resultados} result${resultados === 1 ? '' : 's'} saved`];
    if (falhas) partes.push(`${falhas} failed (not charged)`);
    if (parouNoLimite) partes.push('stopped at your maximum cost per run');
    return `${partes.join(', ')}.`;
}

export async function executar(coletar) {
    await Actor.init();
    try {
        const entrada = (await Actor.getInput()) ?? {};
        const cobranca = Actor.getChargingManager();
        const total = await processar(coletar, entrada, {
            salvarCobrando: (item) => Actor.pushData(item, EVENTO_RESULTADO),
            salvarGratis: (item) => Actor.pushData(item),
            podeCobrar: () => !cobranca.isEventChargeLimitReached(EVENTO_RESULTADO),
            log,
            guardar: async (nome, conteudo, contentType) => {
                const arquivos = await Actor.openKeyValueStore();
                await arquivos.setValue(nome, conteudo, { contentType });
                return arquivos.getPublicUrl(nome);
            },
        });
        const mensagem = mensagemFinal(total);
        // Tudo falhou: a execução precisa aparecer como falha para o cliente e para nós.
        if (total.falhas && !total.resultados) await Actor.fail(mensagem);
        else await Actor.exit(mensagem);
    } catch (erro) {
        log.exception(erro, 'Run failed');
        await Actor.fail(erro.message);
    }
}
