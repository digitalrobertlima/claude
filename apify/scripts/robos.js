import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));

const lerJson = (caminho) => JSON.parse(readFileSync(caminho, 'utf8'));

/** `pasta` é relativa a apify/: `modelo` ou `robos/<nome>`. */
export function carregarRobo(pasta, raiz = RAIZ) {
    const base = join(raiz, pasta);
    return {
        pasta,
        base,
        actor: lerJson(join(base, '.actor/actor.json')),
        entrada: lerJson(join(base, '.actor/input_schema.json')),
        loja: lerJson(join(base, 'loja.json')),
        leiame: readFileSync(join(base, 'README.md'), 'utf8'),
    };
}

export function listarPastas(raiz = RAIZ) {
    if (!existsSync(join(raiz, 'robos'))) return [];
    return readdirSync(join(raiz, 'robos'), { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => `robos/${d.name}`)
        .sort();
}

/** A entrada que a Apify usa no teste diário: os `prefill`, ou os `default`. */
export function entradaDeExemplo(esquema) {
    return Object.fromEntries(
        Object.entries(esquema.properties)
            .map(([nome, campo]) => [nome, campo.prefill ?? campo.default])
            .filter(([, valor]) => valor !== undefined),
    );
}
