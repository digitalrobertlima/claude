import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as esperar } from 'node:timers/promises';
import { launch } from 'chrome-launcher';

const TRABALHADOR = fileURLToPath(new URL('./lighthouse.js', import.meta.url));
const LIMITE_MS = 120_000;

const FLAGS = ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'];

function rodar(pedido, limiteMs) {
    return new Promise((ok, falhou) => {
        const filho = fork(TRABALHADOR, [JSON.stringify(pedido)], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], serialization: 'advanced' });
        let erros = '';
        filho.stderr.on('data', (d) => (erros = (erros + d).slice(-2000)));
        const relogio = setTimeout(() => {
            filho.kill('SIGKILL');
            falhou(new Error(`The page took more than ${limiteMs / 1000} s to audit`));
        }, limiteMs);
        filho.once('message', (resposta) => {
            clearTimeout(relogio);
            ok(resposta);
        });
        filho.once('error', falhou);
        filho.once('exit', () => {
            clearTimeout(relogio);
            falhou(new Error(erros.match(/^\w*Error: .*/m)?.[0] ?? 'The audit stopped unexpectedly'));
        });
    });
}

const abrirChrome = (chromePath) => launch({ chromePath, chromeFlags: FLAGS, logLevel: 'silent' });

// O Chrome ainda ocupa o processador logo depois de abrir, e isso derrubaria a nota da página.
const DESCANSO_MS = 1_500;

// A primeira abertura na máquina é a mais lenta de todas, então ela não conta para ninguém.
let aquecimento;
async function aquecer(chromePath) {
    const chrome = await abrirChrome(chromePath);
    await esperar(DESCANSO_MS * 2);
    chrome.kill();
}

/** Cada auditoria abre um Chrome limpo, sem cache nem cookies da anterior. */
export async function auditar(pedido, { limiteMs = LIMITE_MS, chromePath = process.env.APIFY_CHROME_EXECUTABLE_PATH || process.env.CHROME_PATH } = {}) {
    await (aquecimento ??= aquecer(chromePath));
    const chrome = await abrirChrome(chromePath);
    try {
        await esperar(DESCANSO_MS);
        return await rodar({ ...pedido, porta: chrome.port }, limiteMs);
    } finally {
        chrome.kill();
    }
}
