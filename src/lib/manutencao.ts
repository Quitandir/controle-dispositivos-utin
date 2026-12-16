// Manutenção na UTIN: tipos, código do comprovante, validações e textos (sem acesso a banco).

export type TipoEvento = "entrada" | "saida";
export type TipoAparelho = "chromebook" | "tablet";

export const ROTULO_EVENTO: Record<TipoEvento, string> = { entrada: "Entrada", saida: "Saída" };

export const LIMITE_DESCRICAO = 300;
export const LIMITE_NOME = 120;
export const LIMITE_MATRICULA = 30;
// PNG da assinatura em data URL. Um traço comum fica bem abaixo disso.
const LIMITE_ASSINATURA = 400_000;
const PREFIXO_ASSINATURA = "data:image/png;base64,";

export function codigoComprovante(ano: number, numero: number): string {
  return `MAN-${ano}-${String(numero).padStart(4, "0")}`;
}

// Código provisório de um aparelho que entrou sem identificação (sem etiqueta de patrimônio nem
// nº de série legível): o time escreve no aparelho para achar o item na lista. Vem do id do item.
export function codigoProvisorio(itemId: number): string {
  return `SI-${String(itemId).padStart(4, "0")}`;
}

export function nomeArquivoComprovante(tipo: TipoEvento, nomeEscola: string, codigo: string): string {
  return `${codigo} - ${ROTULO_EVENTO[tipo]} - ${nomeEscola.replace(/[\\/]/g, "-")}.pdf`;
}

export type Pessoa = { nome: string; matricula: string; assinatura: string };

// Quem entregou ou retirou: nome, matrícula e assinatura são obrigatórios.
export function validarPessoa(bruto: Pessoa): Pessoa {
  const nome = bruto.nome.trim().replace(/\s+/g, " ");
  const matricula = bruto.matricula.trim();
  if (!nome) throw new Error("Informe o nome de quem está entregando ou retirando");
  if (nome.length > LIMITE_NOME) throw new Error("Nome longo demais");
  if (!matricula) throw new Error("Informe a matrícula");
  if (matricula.length > LIMITE_MATRICULA) throw new Error("Matrícula longa demais");
  if (!bruto.assinatura.startsWith(PREFIXO_ASSINATURA)) throw new Error("Falta a assinatura");
  if (bruto.assinatura.length > LIMITE_ASSINATURA) throw new Error("Assinatura grande demais. Limpe e assine de novo.");
  return { nome, matricula, assinatura: bruto.assinatura };
}

export function limparDescricao(bruta: string | null | undefined): string | null {
  const d = (bruta ?? "").trim();
  if (d.length > LIMITE_DESCRICAO) throw new Error(`A descrição passa de ${LIMITE_DESCRICAO} caracteres`);
  return d || null;
}

// Tudo o que o PDF do comprovante precisa, já resolvido.
export type DadosComprovante = {
  tipo: TipoEvento;
  codigo: string;
  escola: string;
  registradoEm: string; // ISO
  pessoaNome: string;
  pessoaMatricula: string;
  assinatura: string;
  responsavelNome: string;
  responsavelEmail: string;
  itens: {
    tipo: TipoAparelho;
    patrimonio: string | null;
    identificacao: string | null; // nº de série (Chromebook) ou IMEI (tablet)
    modelo: string | null;
    descricao: string | null;
    aguardandoTela: boolean;
    entradaEm: string | null; // ISO, só na saída: quando o aparelho chegou à UTIN
    provisorio: string | null; // "SI-0007": entrou sem identificação (só na entrada)
  }[];
};

// "Chromebook 130866", "Chromebook sem patrimônio (nº de série X)", "Tablet sem identificação (SI-0007)"
export function rotuloItemComprovante(i: DadosComprovante["itens"][number]): string {
  const tipo = i.tipo === "chromebook" ? "Chromebook" : "Tablet";
  if (i.provisorio) return `${tipo} sem identificação (código provisório ${i.provisorio})`;
  return `${tipo} ${i.patrimonio ?? `sem patrimônio (${i.tipo === "chromebook" ? "nº de série" : "IMEI"} ${i.identificacao ?? "—"})`}`;
}

const fmtDataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export const formatarDataHora = (iso: string | Date) => fmtDataHora.format(new Date(iso));

// Dias corridos desde a entrada, pelo calendário de Brasília.
export function diasDesde(iso: string | Date, hoje: string): number {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));
  return Math.round((Date.parse(hoje) - Date.parse(dia)) / 86_400_000);
}

export function textoDeclaracao(d: DadosComprovante): string {
  const n = d.itens.length;
  const aparelhos = n === 1 ? "o equipamento relacionado acima" : `os ${n} equipamentos relacionados acima`;
  return d.tipo === "entrada"
    ? `Declaro que entreguei à UTIN ${aparelhos}, pertencente${n === 1 ? "" : "s"} à unidade ${d.escola}, para manutenção.` +
        (temSemIdentificacao(d) ? ` ${AVISO_SEM_IDENTIFICACAO}` : "")
    : `Declaro que retirei da UTIN ${aparelhos}, pertencente${n === 1 ? "" : "s"} à unidade ${d.escola}, após manutenção.`;
}

export const temSemIdentificacao = (d: DadosComprovante) => d.itens.some((i) => i.provisorio);

export const AVISO_SEM_IDENTIFICACAO =
  "Os equipamentos sem identificação serão vinculados ao patrimônio depois do reparo; se forem de outra unidade, " +
  "passam a ela.";

function linhasItens(d: DadosComprovante): string[] {
  return d.itens.map((i) => `• ${[rotuloItemComprovante(i), i.descricao].filter(Boolean).join(" — ")}`);
}

export function assuntoEmailComprovante(d: DadosComprovante): string {
  const acao = d.tipo === "entrada" ? "Entrada de equipamentos na UTIN" : "Retirada de equipamentos da UTIN";
  return `${acao} — ${d.escola} — ${d.codigo}`;
}

export function textoEmailComprovante(d: DadosComprovante): string {
  const quando = formatarDataHora(d.registradoEm);
  const acao =
    d.tipo === "entrada"
      ? `registra a entrega à UTIN, em ${quando}, dos equipamentos abaixo, para manutenção. Entregue por ${d.pessoaNome} (matrícula ${d.pessoaMatricula}).`
      : `registra a retirada da UTIN, em ${quando}, dos equipamentos abaixo, após manutenção. Retirado por ${d.pessoaNome} (matrícula ${d.pessoaMatricula}).`;
  return [
    "Prezada equipe diretiva,",
    "",
    `O comprovante ${d.codigo}, em anexo, ${acao}`,
    "",
    ...linhasItens(d),
    "",
    ...(d.tipo === "entrada" && temSemIdentificacao(d) ? [AVISO_SEM_IDENTIFICACAO, ""] : []),
    "Este é um e-mail automático do sistema de controle de dispositivos. Em caso de dúvida, responda a esta mensagem.",
    "",
    "Atenciosamente,",
    d.responsavelNome,
    "UTIN · Secretaria Municipal da Educação de Canoas",
  ].join("\n");
}

const escaparHtml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function htmlEmailComprovante(d: DadosComprovante): string {
  return textoEmailComprovante(d)
    .split("\n")
    .map((l) => (l ? escaparHtml(l) : ""))
    .join("<br>");
}

