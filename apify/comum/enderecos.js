/**
 * Lê um endereço digitado por um cliente: aceita "site.com", "www.site.com/x" ou
 * "https://site.com". Devolve null para o que não é um site público, como nomes
 * de rede interna (sem ponto) e endereços IP (terminam em número).
 */
export function lerEndereco(texto) {
    const limpo = texto.trim();
    try {
        const url = new URL(/^https?:\/\//i.test(limpo) ? limpo : `https://${limpo}`);
        return /\.[a-z][a-z0-9-]*$/i.test(url.hostname) ? url : null;
    } catch {
        return null;
    }
}
