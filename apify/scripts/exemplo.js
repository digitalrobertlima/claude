// Mostra a entrada de exemplo de um robô: node scripts/exemplo.js robos/<nome>
import { carregarRobo, entradaDeExemplo } from './robos.js';

console.log(JSON.stringify(entradaDeExemplo(carregarRobo(process.argv[2]).entrada)));
