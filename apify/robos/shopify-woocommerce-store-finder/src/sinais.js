// Reconhece a plataforma, o tema e os aplicativos de uma loja a partir da página inicial.

export const APPS = {
    Afterpay: /afterpay\.com|afterpay\.js/i,
    Attentive: /attn\.tv|attentivemobile\.com/i,
    'Boost Search': /boostcommerce|bc-sf-filter/i,
    'Google Analytics': /google-analytics\.com|gtag\/js\?id=G-/i,
    'Google Tag Manager': /googletagmanager\.com\/gtm\.js/i,
    Gorgias: /gorgias\.(chat|io|com)/i,
    Hotjar: /static\.hotjar\.com/i,
    HubSpot: /js\.hs-scripts\.com|hs-analytics\.net/i,
    Intercom: /widget\.intercom\.io/i,
    'Judge.me': /judge\.me|judgeme/i,
    Klarna: /klarna(services|cdn)?\.(com|net)/i,
    Klaviyo: /klaviyo\.com|klaviyo\.js/i,
    Loox: /loox\.io/i,
    LoyaltyLion: /loyaltylion/i,
    Mailchimp: /chimpstatic\.com|list-manage\.com/i,
    'Meta Pixel': /connect\.facebook\.net|fbevents\.js|facebook_pixel|"pixel_type":"facebook_pixel"/i,
    'Microsoft Clarity': /clarity\.ms/i,
    Nosto: /nosto\.com/i,
    Okendo: /okendo\.io/i,
    Omnisend: /omnisnippet|omnisend\.com/i,
    PageFly: /pagefly/i,
    'Pinterest Tag': /s\.pinimg\.com\/ct/i,
    Postscript: /postscript\.io/i,
    Privy: /widget\.privy\.com/i,
    'RD Station': /rdstation|d335luupugsy2\.cloudfront\.net/i,
    Rebuy: /rebuyengine\.com/i,
    Recharge: /rechargecdn\.com|rechargepayments\.com|rechargeapps\.com/i,
    Searchanise: /searchanise|searchserverapi/i,
    'Smile.io': /smile\.io|sweettooth/i,
    'Stamped.io': /stamped\.io/i,
    Tidio: /tidio(chat)?\.(co|com)/i,
    'TikTok Pixel': /analytics\.tiktok\.com/i,
    'Triple Whale': /triplewhale|triplepixel/i,
    Trustpilot: /widget\.trustpilot\.com/i,
    Yotpo: /yotpo\.com/i,
    Zendesk: /static\.zdassets\.com/i,
};

const ENTIDADES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

export function limparTexto(texto) {
    if (typeof texto !== 'string') return null;
    const limpo = texto
        .replace(/<[^>]*>/g, ' ')
        .replace(/&#(x?)([0-9a-f]+);/gi, (tudo, hex, n) => {
            const codigo = parseInt(n, hex ? 16 : 10);
            return codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : tudo;
        })
        .replace(/&([a-z]+);/gi, (tudo, nome) => ENTIDADES[nome.toLowerCase()] ?? tudo)
        .replace(/\s+/g, ' ')
        .trim();
    return limpo || null;
}

/** O robô não entrega contato de ninguém, nem o que a loja escreveu na própria descrição. */
export function semContatos(texto) {
    if (!texto) return null;
    // "2.000.000 de clientes" é quantidade, não telefone.
    const quantidade = /^\d{1,3}([ .]\d{3})+$/;
    return texto
        .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email removed]')
        .replace(/\+?\(?\d[\d\s().-]{6,}\d/g, (achado) => (quantidade.test(achado) ? achado : '[number removed]'));
}

function meta(html, nome) {
    const marca = html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${nome}["'][^>]*>`, 'i'))?.[0];
    const valor = marca?.match(/content=(?:"([^"]*)"|'([^']*)')/i);
    return limparTexto(valor?.[1] ?? valor?.[2]);
}

/** Vale para o começo da página: há chance de ser uma das duas plataformas? */
export function podeSerLoja(cabecalhos, inicio) {
    return cabecalhoShopify(cabecalhos) || /Shopify|\/wp-content\/|\/wp-json|woocommerce/.test(inicio);
}

function cabecalhoShopify(cabecalhos) {
    return /shopify/i.test(cabecalhos.get('powered-by') ?? '') || cabecalhos.has('x-shopid') || cabecalhos.has('x-shopify-stage');
}

export function plataforma(cabecalhos, html) {
    if (/Shopify\.shop\s*=/.test(html) || (cabecalhoShopify(cabecalhos) && /cdn\.shopify\.com|\/cdn\/shop\//.test(html))) return 'shopify';
    if (/\/plugins\/woocommerce\/|<meta[^>]+generator[^>]+WooCommerce|woocommerce-(js|no-js)|wc_add_to_cart_params/i.test(html)) return 'woocommerce';
    return null;
}

function tema(html, qual) {
    if (qual === 'woocommerce') return html.match(/\/wp-content\/themes\/([\w-]+)\//)?.[1] ?? null;
    const dados = html.match(/Shopify\.theme\s*=\s*(\{[^;]*?\});/)?.[1];
    if (!dados) return null;
    try {
        const { schema_name: base, name } = JSON.parse(dados);
        // O nome livre costuma ser algo interno, como "Black Friday v3"; o da base diz mais.
        return limparTexto(base ?? name);
    } catch {
        return null;
    }
}

export function lerPagina(html, qual) {
    return {
        nome: meta(html, 'og:site_name') ?? limparTexto(html.match(/<title[^>]*>([^<]*)/i)?.[1]),
        descricao: semContatos(meta(html, 'description') ?? meta(html, 'og:description')),
        idioma: html.match(/<html[^>]+lang=["']?([a-z]{2,3})\b/i)?.[1].toLowerCase() ?? null,
        tema: tema(html, qual),
        apps: Object.keys(APPS).filter((app) => APPS[app].test(html)),
        dominioShopify: html.match(/Shopify\.shop\s*=\s*["']([\w-]+\.myshopify\.com)/)?.[1] ?? null,
    };
}
