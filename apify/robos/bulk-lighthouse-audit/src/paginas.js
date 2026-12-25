// Descobre as páginas de um site pelo sitemap.

const MAXIMO_DE_ARQUIVOS = 20;

const enderecos = (xml) =>
    [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1].replaceAll('&amp;', '&'));

export async function paginasDoSite(inicio, maximo, buscador) {
    const { origin, hostname } = new URL(inicio);
    const robots = await buscador.texto(`${origin}/robots.txt`).catch(() => '');
    const indicados = [...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]);
    const fila = indicados.length ? indicados : [`${origin}/sitemap.xml`];
    const doSite = (url) => {
        try {
            return new URL(url).hostname.replace(/^www\./, '') === hostname.replace(/^www\./, '');
        } catch {
            return false;
        }
    };

    // A página que o cliente pediu vem sempre primeiro.
    const paginas = new Set([inicio]);
    for (let lidos = 0; fila.length && lidos < MAXIMO_DE_ARQUIVOS && paginas.size < maximo; lidos++) {
        const xml = await buscador.texto(fila.shift()).catch(() => '');
        const achados = enderecos(xml).filter(doSite);
        if (/<sitemapindex/i.test(xml)) fila.push(...achados);
        else for (const url of achados) paginas.add(url);
    }
    return [...paginas].slice(0, maximo);
}
