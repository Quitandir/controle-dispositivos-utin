// Painel: regras puras (sem banco) das tabelas de uso dos Chromebooks.

// Localizado e sem uso há mais que isto entra na tabela "Localizados sem uso".
export const LIMITE_DIAS_SEM_USO = 90;

const DIA_MS = 86_400_000;
const diaUTC = (data: string) => {
  const [a, m, d] = data.split("-").map(Number);
  return Date.UTC(a, m - 1, d) / DIA_MS;
};

// Dias entre o último uso e hoje (datas AAAA-MM-DD, no fuso de Brasília), sem contar os dias de
// janeiro: as aulas vão até 20/12 e voltam no começo de fevereiro, e janeiro inteiro de férias
// faria todo aparelho parecer abandonado em março. Dezembro e fevereiro contam normalmente.
export function diasSemUso(ultimoUso: string, hoje: string): number {
  const inicio = diaUTC(ultimoUso);
  const fim = diaUTC(hoje);
  if (fim <= inicio) return 0;

  let janeiro = 0;
  for (let ano = Number(ultimoUso.slice(0, 4)); ano <= Number(hoje.slice(0, 4)); ano++) {
    // dias de janeiro dentro de (último uso, hoje]
    const de = Math.max(inicio + 1, Date.UTC(ano, 0, 1) / DIA_MS);
    const ate = Math.min(fim, Date.UTC(ano, 0, 31) / DIA_MS);
    if (ate >= de) janeiro += ate - de + 1;
  }
  return fim - inicio - janeiro;
}

// Data AAAA-MM-DD de um instante, no fuso de Brasília
export function dataBrasilia(instante: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(instante);
}
