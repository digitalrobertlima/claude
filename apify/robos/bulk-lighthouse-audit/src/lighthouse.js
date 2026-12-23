// Uma auditoria por processo: o Lighthouse guarda estado global e não aceita duas ao mesmo tempo.
// Recebe um pedido em JSON pelo argumento e devolve o resultado pelo canal do processo pai.

import lighthouse, { desktopConfig } from 'lighthouse';

const { url, dispositivo, porta, comRelatorio } = JSON.parse(process.argv[2]);

const { lhr, report } = await lighthouse(
    url,
    {
        port: porta,
        output: comRelatorio ? 'html' : 'json',
        logLevel: 'silent',
        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
        // As capturas de tela pesam e só servem ao relatório.
        disableFullPageScreenshot: !comRelatorio,
        maxWaitForLoad: 45_000,
    },
    dispositivo === 'desktop' ? desktopConfig : undefined,
);

process.send({ lhr, relatorio: comRelatorio ? report : null }, () => process.exit(0));
