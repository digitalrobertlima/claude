import { createHash } from 'node:crypto';
import { lerEndereco } from '../../../comum/enderecos.js';
import { falha } from '../../../comum/executar.js';
import { criarBuscador } from '../../../comum/http.js';
import { emParalelo } from '../../../comum/paralelo.js';
import { auditar as auditarDeVerdade } from './auditar.js';
import { paginasDoSite } from './paginas.js';
import { resumir } from './resumir.js';

// A Apify dá um processador a cada 4 GB. Com menos de dois por auditoria, o Chrome disputa espaço
// com a própria página e o tempo de travamento medido (TBT) triplica.
const aoMesmoTempo = () => Math.max(1, Math.floor(Number(process.env.ACTOR_MEMORY_MBYTES ?? 0) / 8192));

const MENSAGENS = {
    CHROME_INTERSTITIAL_ERROR: 'The site does not exist or its security certificate is not valid',
    NOT_HTML: 'The address does not return a web page',
};

export async function* coletar(entrada, { log, guardar, auditar = auditarDeVerdade, buscador = criarBuscador({ tentativas: 2, limiteMs: 15_000 }) } = {}) {
    const dispositivos = entrada.device === 'both' ? ['mobile', 'desktop'] : [entrada.device ?? 'mobile'];
    const paginas = new Set();
    for (const texto of entrada.urls ?? []) {
        if (!texto.trim()) continue;
        const url = lerEndereco(texto)?.href;
        if (!url) yield falha({ url: texto }, 'Not a valid public web address');
        else if (entrada.wholeSite) for (const p of await paginasDoSite(url, entrada.maxPagesPerSite ?? 20, buscador)) paginas.add(p);
        else paginas.add(url);
    }

    const pedidos = [...paginas].flatMap((url) => dispositivos.map((dispositivo) => ({ url, dispositivo })));
    log?.info(`Auditing ${paginas.size} pages on ${dispositivos.join(' and ')}`);

    const auditarUm = async ({ url, dispositivo }) => {
        const contexto = { url, device: dispositivo };
        const inicio = Date.now();
        try {
            const { lhr, relatorio } = await auditar({ url, dispositivo, comRelatorio: entrada.htmlReport ?? true });
            if (lhr.runtimeError) return falha(contexto, MENSAGENS[lhr.runtimeError.code] ?? lhr.runtimeError.message);
            if (lhr.categories.performance.score === null) return falha(contexto, 'The page did not finish loading');
            const nome = `report-${dispositivo}-${createHash('sha256').update(url).digest('hex').slice(0, 16)}.html`;
            const linha = resumir(lhr, { url, dispositivo, relatorio: relatorio ? await guardar(nome, relatorio, 'text/html; charset=utf-8') : null });
            log?.info(`${url} (${dispositivo}): performance ${linha.performance}, ${Math.round((Date.now() - inicio) / 1000)} s`, { cpu: lhr.environment.benchmarkIndex });
            return linha;
        } catch (erro) {
            return falha(contexto, erro);
        }
    };
    yield* emParalelo(pedidos, aoMesmoTempo(), auditarUm);
}
