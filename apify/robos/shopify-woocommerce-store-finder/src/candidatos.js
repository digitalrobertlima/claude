// De onde saem os sites a conferir: a lista do Chrome com o milhão de sites mais visitados.

import { gunzipSync } from 'node:zlib';

const LISTA = 'https://raw.githubusercontent.com/zakird/crux-top-lists/main/data/global/current.csv.gz';
const PARECE_LOJA = /shop|store|loja|boutique|tienda|butik|negozio|sklep|magasin|winkel|wear|fashion|cosmetic|jewel|supplement|coffee/;

export const semWww = (host) => host.toLowerCase().replace(/^www\d?\./, '');

// Terminações de duas letras usadas como marca, e não como país.
const SEM_PAIS = new Set(['io', 'co', 'me', 'tv', 'ai', 'cc', 'eu', 'fm', 'gg', 'ly', 'to', 'sh', 'am', 'im', 'la', 'so', 'ws', 'nu', 'vc', 'gl', 'tk', 'ml', 'ga', 'cf', 'gq', 'st']);

export function paisDoDominio(host) {
    const fim = host.split('.').at(-1);
    // .com.co é da Colômbia; .co sozinho, não.
    const composto = /\.(com|co|net|org)\.[a-z]{2}$/.test(host);
    if (!/^[a-z]{2}$/.test(fim) || (!composto && SEM_PAIS.has(fim))) return null;
    return fim === 'uk' ? 'GB' : fim.toUpperCase();
}

/** Aceita "loja.com", "www.loja.com/x" ou "https://loja.com". */
export function origemDe(texto) {
    try {
        const url = new URL(/^https?:\/\//i.test(texto.trim()) ? texto.trim() : `https://${texto.trim()}`);
        // Sem ponto é nome de rede interna; terminando em número é endereço IP.
        return /\.[a-z][a-z0-9-]*$/i.test(url.hostname) ? url.origin : null;
    } catch {
        return null;
    }
}

/**
 * Põe na frente quem tem mais chance de servir, para o cliente esperar menos:
 * domínio do país pedido, depois nome com cara de loja, depois mais visitados.
 */
export function ordenar(csv, { paises = [], faixaMaxima = Infinity, ignorar = new Set() } = {}) {
    const vistos = new Set(ignorar);
    const candidatos = [];
    for (const linha of csv.split('\n').slice(1)) {
        const virgula = linha.lastIndexOf(',');
        if (virgula < 0) continue;
        const origem = linha.slice(0, virgula);
        const faixa = Number(linha.slice(virgula + 1));
        const host = origem.replace(/^https?:\/\//, '');
        const chave = semWww(host);
        if (faixa > faixaMaxima || vistos.has(chave)) continue;
        const pais = paisDoDominio(host);
        if (paises.length && pais && !paises.includes(pais)) continue;
        vistos.add(chave);
        const pontos = (paises.length && pais ? 2 : 0) + (PARECE_LOJA.test(chave) ? 1 : 0);
        candidatos.push({ origem, faixa, pontos });
    }
    return candidatos.sort((a, b) => b.pontos - a.pontos || a.faixa - b.faixa);
}

export async function baixarLista(buscador) {
    return buscador.abrir(LISTA, async (r) => gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8'));
}
