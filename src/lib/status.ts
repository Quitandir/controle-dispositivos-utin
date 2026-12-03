export const FILTRO_TODOS = "todos";
export const FILTRO_NAO_CONFERIDO = "nao_conferido";

export function passaNoFiltro(status: string | null, filtro: string) {
  if (filtro === FILTRO_TODOS) return true;
  if (filtro === FILTRO_NAO_CONFERIDO) return status === null;
  return status === filtro;
}

// "Com a UTIN" (valor `recolhido` no banco): marcado pela entrada na tela Manutenção e desfeito
// pela saída, nunca pela lista da escola. Desde 03/12/2026 junta o antigo "Aguardando tela" dos
// Chromebooks (agora uma marcação no item da manutenção) e o "Recolhido" dos tablets.
export const STATUS_COM_A_UTIN = "recolhido";

export const STATUS_OPCOES = [
  { valor: "localizado", rotulo: "Localizado" },
  { valor: "nao_localizado", rotulo: "Não localizado" },
  { valor: "recolhido", rotulo: "Com a UTIN" },
] as const;

export type StatusValor = (typeof STATUS_OPCOES)[number]["valor"];

export function statusValido(v: string): v is StatusValor {
  return STATUS_OPCOES.some((o) => o.valor === v);
}

export const STATUS_OPCOES_TABLET = [
  { valor: "localizado", rotulo: "Localizado" },
  { valor: "nao_localizado", rotulo: "Não localizado" },
  { valor: "recolhido", rotulo: "Com a UTIN" },
  { valor: "baixado", rotulo: "Baixado" },
  // extravio já informado à polícia: entra no relatório e no e-mail para a direção saber
  { valor: "com_bo", rotulo: "Dispositivo com Boletim de Ocorrência" },
] as const;

export type StatusValorTablet = (typeof STATUS_OPCOES_TABLET)[number]["valor"];

export function statusValidoTablet(v: string): v is StatusValorTablet {
  return STATUS_OPCOES_TABLET.some((o) => o.valor === v);
}