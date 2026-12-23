// Roda um robô aqui, contra o site de verdade, com a entrada de exemplo.
// Imita o teste diário da Apify: terminar bem, em até 5 minutos e com resultado.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import Ajv from 'ajv';
import { carregarRobo, entradaDeExemplo, listarPastas } from './robos.js';

export function provar(pasta, { entrada, ambiente = {} } = {}) {
    const robo = carregarRobo(pasta);
    const storage = mkdtempSync(join(tmpdir(), 'robo-'));
    try {
        const kv = join(storage, 'key_value_stores/default');
        mkdirSync(kv, { recursive: true });
        writeFileSync(join(kv, 'INPUT.json'), JSON.stringify(entrada ?? entradaDeExemplo(robo.entrada)));
        const { status, stdout, stderr } = spawnSync(process.execPath, [join(robo.base, 'src/main.js')], {
            env: { ...process.env, CRAWLEE_STORAGE_DIR: storage, CRAWLEE_PURGE_ON_START: '0', UV_THREADPOOL_SIZE: '64', ...ambiente },
            cwd: storage,
            encoding: 'utf8',
            timeout: 5 * 60_000,
        });
        let arquivos = [];
        try {
            arquivos = readdirSync(join(storage, 'datasets/default')).filter((a) => /^\d+\.json$/.test(a)).sort();
        } catch (erro) {
            if (erro.code !== 'ENOENT') throw erro;
        }
        const itens = arquivos.map((a) => JSON.parse(readFileSync(join(storage, 'datasets/default', a), 'utf8')));
        const conferir = new Ajv({ strict: false }).compile(robo.actor.storages.dataset.fields);
        const foraDoFormato = itens.filter((item) => !conferir(item));
        return { status, itens, foraDoFormato, registro: `${stdout}${stderr}` };
    } finally {
        rmSync(storage, { recursive: true, force: true });
    }
}

/** Além da entrada de exemplo, cada robô pode ter provas próprias em provas.json. */
function listarProvas(pasta) {
    const arquivo = join(carregarRobo(pasta).base, 'provas.json');
    return [{ nome: 'entrada de exemplo', minimo: 1 }, ...(existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : [])];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const pastas = process.argv.slice(2);
    for (const pasta of pastas.length ? pastas : ['modelo', ...listarPastas()]) {
        for (const { nome, entrada, minimo } of listarProvas(pasta)) {
            const { status, itens, foraDoFormato, registro } = provar(pasta, { entrada });
            const bons = itens.filter((i) => !i.error);
            const ok = status === 0 && bons.length >= minimo && foraDoFormato.length === 0;
            console.log(`${ok ? '✓' : '✗'} ${pasta}, ${nome}: ${bons.length} resultado(s), ${itens.length - bons.length} falha(s)`);
            console.log(registro.trim().split('\n').slice(-8).join('\n'));
            for (const item of itens.slice(0, 12)) console.log(JSON.stringify(item));
            if (foraDoFormato.length) console.log(`Fora do formato: ${JSON.stringify(foraDoFormato[0])}`);
            if (!ok) process.exitCode = 1;
        }
    }
}
