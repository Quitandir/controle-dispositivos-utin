import * as Sentry from "@sentry/nextjs";

// Falhas ao salvar pelos seletores (status do aparelho, status da conferência da escola), no navegador.
// Antes o erro só virava "Não foi possível salvar" na tela, sem registro: uma queda do Wi-Fi da escola
// não chega ao servidor, então o onRequestError do Sentry nunca a via.

export type TipoFalha = "conexao" | "servidor";

// A chamada da server action nem chegou ao servidor? O fetch falha com TypeError, e a mensagem muda
// conforme o navegador: "Failed to fetch" (Chrome), "Load failed" (Safari), "NetworkError..." (Firefox).
export function tipoDaFalha(erro: unknown): TipoFalha {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "conexao";
  if (erro instanceof TypeError && /fetch|load failed|network/i.test(erro.message)) return "conexao";
  return "servidor";
}

export function mensagemFalha(tipo: TipoFalha): string {
  return tipo === "conexao"
    ? "Sem conexão com a internet: não foi salvo. Tente de novo."
    : "Não foi possível salvar. Tente de novo.";
}

// Envia ao Sentry (sem dados de alunos: só ids e valores de status) e devolve a mensagem para a tela.
// Falha de conexão vai como aviso; o transporte offline do Sentry no navegador guarda o evento e
// envia quando a internet voltar. Erro do servidor também já aparece pelo onRequestError, mas este
// traz o contexto da tela (qual aparelho, qual status).
export function registrarFalhaAoSalvar(
  erro: unknown,
  acao: "status" | "reverter_localizado" | "status_conferencia",
  dados: Record<string, string | number | null>,
): string {
  const tipo = tipoDaFalha(erro);
  Sentry.captureException(erro, {
    level: tipo === "conexao" ? "warning" : "error",
    // agrupa por ação e tipo de falha (as de rede não têm um stack útil para agrupar)
    fingerprint: ["falha-ao-salvar", acao, tipo],
    tags: { area: "conferencia", acao, falha: tipo },
    extra: {
      ...dados,
      online: typeof navigator !== "undefined" ? navigator.onLine : null,
      digest: (erro as { digest?: string } | null)?.digest ?? null,
    },
  });
  return mensagemFalha(tipo);
}
