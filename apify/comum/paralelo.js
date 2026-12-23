/**
 * Aplica `fn` a cada item, com até `limite` ao mesmo tempo, e entrega os
 * resultados na ordem em que ficam prontos. Quem consome pode parar no meio.
 * `fn` deve tratar os próprios erros: um erro que escapa encerra tudo.
 */
export async function* emParalelo(itens, limite, fn) {
    const fonte = itens[Symbol.iterator]();
    const ativos = new Map();
    let proximo = 0;
    const iniciar = () => {
        const { done, value } = fonte.next();
        if (done) return;
        const id = proximo++;
        ativos.set(id, Promise.resolve(fn(value)).then((resultado) => ({ id, resultado })));
    };
    for (let i = 0; i < limite; i++) iniciar();
    try {
        while (ativos.size) {
            const { id, resultado } = await Promise.race(ativos.values());
            ativos.delete(id);
            iniciar();
            yield resultado;
        }
    } finally {
        // Os que sobraram terminam sozinhos; um erro deles não pode derrubar o processo.
        for (const promessa of ativos.values()) promessa.catch(() => {});
    }
}
