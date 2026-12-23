import { criarBuscador } from '../../comum/http.js';
import { falha } from '../../comum/executar.js';

export async function* coletar({ packages = [] }, { buscador = criarBuscador({ intervaloMs: 100 }) } = {}) {
    for (const nome of new Set(packages.map((p) => p.trim()).filter(Boolean))) {
        try {
            const dados = await buscador.json(`https://registry.npmjs.org/${encodeURIComponent(nome)}`);
            const ultima = dados['dist-tags']?.latest ?? null;
            const versao = dados.versions?.[ultima] ?? {};
            yield {
                package: nome,
                latestVersion: ultima,
                license: typeof versao.license === 'string' ? versao.license : (versao.license?.type ?? null),
                dependencies: Object.keys(versao.dependencies ?? {}).length,
                lastPublishedAt: dados.time?.[ultima] ?? null,
            };
        } catch (erro) {
            yield falha({ package: nome }, erro);
        }
    }
}
