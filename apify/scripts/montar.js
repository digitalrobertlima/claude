// Junta o robô com o código comum no formato que a Apify compila.
// A árvore de pastas é mantida, então os imports relativos continuam valendo.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { carregarRobo, RAIZ } from './robos.js';

// UV_THREADPOOL_SIZE: o Node resolve nomes de site em 4 filas por padrão, o que trava
// robôs que visitam muitos sites diferentes ao mesmo tempo.
const dockerfile = (pasta, imagem) => `FROM ${imagem}
COPY --chown=myuser:myuser package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --chown=myuser:myuser . ./
ENV UV_THREADPOOL_SIZE=64
CMD ["node", "${pasta}/src/main.js"]
`;

// A loja só publica robô que descreve a própria saída. Todos entregam só a tabela de resultados.
const SAIDA = {
    actorOutputSchemaVersion: 1,
    title: 'Output',
    properties: { results: { type: 'string', title: 'Results', template: '{{links.apiDefaultDatasetUrl}}/items' } },
};

function lerPasta(base, raiz) {
    return readdirSync(base, { recursive: true, withFileTypes: true })
        .filter((d) => d.isFile())
        .map((d) => join(d.parentPath, d.name))
        .map((caminho) => ({
            name: relative(raiz, caminho).replaceAll('\\', '/'),
            format: 'TEXT',
            content: readFileSync(caminho, 'utf8'),
        }));
}

export function montar(pasta, raiz = RAIZ) {
    const robo = carregarRobo(pasta, raiz);
    const texto = (name, content) => ({ name, format: 'TEXT', content });
    // Um robô que precisa de pacotes só dele traz o próprio package.json, para não pesar nos outros.
    const pacotes = existsSync(join(robo.base, 'package.json')) ? robo.base : raiz;
    const actor = { ...robo.actor, output: SAIDA, dockerfile: './Dockerfile', readme: './README.md' };
    return [
        texto('.actor/actor.json', `${JSON.stringify(actor, null, 2)}\n`),
        texto('.actor/input_schema.json', `${JSON.stringify(robo.entrada, null, 2)}\n`),
        texto('.actor/Dockerfile', dockerfile(pasta, robo.loja.imagem ?? 'apify/actor-node:24')),
        texto('.actor/README.md', robo.leiame),
        texto('package.json', readFileSync(join(pacotes, 'package.json'), 'utf8')),
        texto('package-lock.json', readFileSync(join(pacotes, 'package-lock.json'), 'utf8')),
        ...lerPasta(join(raiz, 'comum'), raiz),
        ...lerPasta(join(raiz, pasta, 'src'), raiz),
    ].sort((a, b) => (a.name < b.name ? -1 : 1));
}

export function gravar(arquivos, destino) {
    rmSync(destino, { recursive: true, force: true });
    for (const { name, content } of arquivos) {
        const caminho = join(destino, name);
        mkdirSync(dirname(caminho), { recursive: true });
        writeFileSync(caminho, content);
    }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const pasta = process.argv[2];
    if (!pasta) throw new Error('Uso: npm run montar -- robos/<nome>');
    const destino = join(RAIZ, '.montado', pasta);
    gravar(montar(pasta), destino);
    console.log(destino);
}
