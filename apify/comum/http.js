// Acesso à internet compartilhado por todos os robôs: tempo limite, novas
// tentativas com espera crescente e intervalo mínimo entre pedidos.

export class ErroHttp extends Error {
    constructor(status, url) {
        super(`HTTP ${status} from ${new URL(url).host}`);
        this.name = 'ErroHttp';
        this.status = status;
    }
}

const TENTAR_DE_NOVO = new Set([408, 425, 429, 500, 502, 503, 504]);
const dormirDeVerdade = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Lê o cabeçalho Retry-After, que vem em segundos ou como data. */
export function esperaPedida(valor, agora = Date.now()) {
    if (!valor) return null;
    const segundos = Number(valor);
    const ms = Number.isFinite(segundos) ? segundos * 1000 : Date.parse(valor) - agora;
    return Number.isFinite(ms) ? Math.max(0, ms) : null;
}

export function criarBuscador({
    tentativas = 4,
    limiteMs = 30_000,
    intervaloMs = 0,
    esperaMaximaMs = 60_000,
    cabecalhos = {},
    fetch = globalThis.fetch,
    dormir = dormirDeVerdade,
} = {}) {
    let proximaVaga = 0;

    async function aguardarVaga() {
        const agora = Date.now();
        const vaga = Math.max(agora, proximaVaga);
        proximaVaga = vaga + intervaloMs;
        if (vaga > agora) await dormir(vaga - agora);
    }

    async function buscar(url, opcoes, ler) {
        for (let tentativa = 1; ; tentativa++) {
            await aguardarVaga();
            let espera = null;
            try {
                const resposta = await fetch(url, {
                    ...opcoes,
                    headers: { 'user-agent': 'Mozilla/5.0 (compatible; data-actor/1.0)', ...cabecalhos, ...opcoes?.headers },
                    signal: AbortSignal.timeout(limiteMs),
                });
                if (resposta.ok) return await ler(resposta);
                espera = esperaPedida(resposta.headers.get('retry-after'));
                await resposta.body?.cancel();
                throw new ErroHttp(resposta.status, url);
            } catch (erro) {
                const definitivo = (erro instanceof ErroHttp && !TENTAR_DE_NOVO.has(erro.status)) || erro instanceof SyntaxError;
                if (definitivo || tentativa >= tentativas) throw erro;
                // Se o site pede uma espera longa demais, insistir antes só pioraria.
                if (espera !== null && espera > esperaMaximaMs) throw erro;
                const crescente = 1000 * 2 ** (tentativa - 1) * (0.75 + Math.random() / 2);
                await dormir(espera ?? Math.min(crescente, esperaMaximaMs));
            }
        }
    }

    return {
        /** Para quem precisa dos cabeçalhos ou de ler só parte da página. */
        abrir: (url, ler, opcoes) => buscar(url, opcoes, ler),
        json: (url, opcoes) => buscar(url, opcoes, (r) => r.json()),
        texto: (url, opcoes) => buscar(url, opcoes, (r) => r.text()),
    };
}

/**
 * Lê o corpo até `maximo` letras. Depois das primeiras `amostra`, `continuar`
 * decide se vale baixar o resto, para não gastar tráfego com página inútil.
 */
export async function lerParte(resposta, { maximo, amostra = maximo, continuar = () => true }) {
    if (!resposta.body) return '';
    const decodificador = new TextDecoder();
    let texto = '';
    let decidiu = false;
    // Sair do laço cancela o resto do download.
    for await (const pedaco of resposta.body) {
        texto += decodificador.decode(pedaco, { stream: true });
        if (!decidiu && texto.length >= amostra) {
            decidiu = true;
            if (!continuar(texto)) break;
        }
        if (texto.length >= maximo) break;
    }
    return texto.slice(0, maximo);
}
