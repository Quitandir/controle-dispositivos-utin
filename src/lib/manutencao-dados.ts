// Manutenção: consultas e emissão do comprovante (PDF no Drive + e-mail à escola).
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db/index";
import { chromebooks, escolas, manutencaoEventos, manutencaoItens, tablets } from "@/db/schema";
import { salvarPdfNoDrive } from "./drive";
import { enviarEmail } from "./gmail";
import {
  assuntoEmailComprovante,
  codigoComprovante,
  codigoProvisorio,
  diasDesde,
  formatarDataHora,
  htmlEmailComprovante,
  nomeArquivoComprovante,
  textoEmailComprovante,
  type DadosComprovante,
  type TipoAparelho,
  type TipoEvento,
} from "./manutencao";
import { gerarPdfComprovante } from "./manutencao-pdf";
import type { UsuarioSessao } from "./usuario";

export const EMAIL_TIME = "time.google@canoasedu.rs.gov.br";

const entrada = alias(manutencaoEventos, "entrada");

// Item sem Chromebook nem tablet ligado: entrou sem identificação e ainda não foi identificado.
export const semAparelho = (i: { chromebookId: number | null; tabletId: number | null }) =>
  i.chromebookId === null && i.tabletId === null;

async function carregarComprovante(eventoId: number) {
  const [linha] = await db
    .select({ evento: manutencaoEventos, escolaNome: escolas.nome, emailEscola: escolas.email })
    .from(manutencaoEventos)
    .innerJoin(escolas, eq(escolas.id, manutencaoEventos.escolaId))
    .where(eq(manutencaoEventos.id, eventoId));
  if (!linha) throw new Error("Registro não encontrado");
  const { evento } = linha;
  if (evento.origem !== "app" || !evento.ano || !evento.numero || !evento.pessoaNome || !evento.assinatura) {
    throw new Error("Este registro não tem comprovante (veio da migração dos aparelhos que já estavam com a UTIN).");
  }

  const itens = await db
    .select({
      item: manutencaoItens,
      entradaEm: entrada.registradoEm,
      cbPatrimonio: chromebooks.assetId,
      cbSerie: chromebooks.serialNumber,
      cbModelo: chromebooks.model,
      tbPatrimonio: tablets.patrimonio,
      tbImei: tablets.imei,
    })
    .from(manutencaoItens)
    .innerJoin(entrada, eq(entrada.id, manutencaoItens.entradaId))
    .leftJoin(chromebooks, eq(chromebooks.id, manutencaoItens.chromebookId))
    .leftJoin(tablets, eq(tablets.id, manutencaoItens.tabletId))
    .where(evento.tipo === "entrada" ? eq(manutencaoItens.entradaId, eventoId) : eq(manutencaoItens.saidaId, eventoId))
    .orderBy(asc(manutencaoItens.tipo), asc(manutencaoItens.id));

  const dados: DadosComprovante = {
    tipo: evento.tipo as TipoEvento,
    codigo: codigoComprovante(evento.ano, evento.numero),
    escola: linha.escolaNome,
    registradoEm: evento.registradoEm.toISOString(),
    pessoaNome: evento.pessoaNome,
    pessoaMatricula: evento.pessoaMatricula ?? "",
    assinatura: evento.assinatura,
    responsavelNome: evento.registradoPorNome,
    responsavelEmail: evento.registradoPor,
    itens: itens.map((i) => {
      const chromebook = i.item.tipo === "chromebook";
      // Na entrada, o aparelho que chegou sem identificação continua assim no comprovante, mesmo
      // que já tenha sido identificado depois (um reenvio sai igual ao PDF do Drive).
      const provisorio =
        evento.tipo === "entrada" && (i.item.identificadoEm !== null || semAparelho(i.item))
          ? codigoProvisorio(i.item.id)
          : null;
      return {
        tipo: i.item.tipo as TipoAparelho,
        patrimonio: provisorio ? null : chromebook ? i.cbPatrimonio : i.tbPatrimonio,
        identificacao: provisorio ? null : chromebook ? i.cbSerie : i.tbImei,
        modelo: provisorio ? null : chromebook ? i.cbModelo : null,
        descricao: i.item.descricao,
        aguardandoTela: i.item.aguardandoTela,
        entradaEm: evento.tipo === "saida" ? i.entradaEm.toISOString() : null,
        provisorio,
      };
    }),
  };
  return { evento, dados, emailEscola: linha.emailEscola };
}

export type ResultadoComprovante = { enviado: boolean; aviso: string | null };

// Gera o PDF (se ainda não estiver no Drive) e manda à escola (se ainda não foi). Pode ser
// chamada de novo depois de uma falha: refaz só o que faltou.
export async function emitirComprovante(eventoId: number, usuario: UsuarioSessao): Promise<ResultadoComprovante> {
  const { evento, dados, emailEscola } = await carregarComprovante(eventoId);
  const nomeArquivo = nomeArquivoComprovante(dados.tipo, dados.escola, dados.codigo);
  let pdf: Buffer | null = null;

  if (!evento.driveFileId) {
    pdf = await gerarPdfComprovante(dados);
    const arquivo = await salvarPdfNoDrive(nomeArquivo, pdf, evento.ano!, "manutencao");
    await db
      .update(manutencaoEventos)
      .set({ driveFileId: arquivo.id, driveUrl: arquivo.url })
      .where(eq(manutencaoEventos.id, eventoId));
  }

  if (evento.enviadoEm) return { enviado: true, aviso: null };
  if (!emailEscola) {
    return { enviado: false, aviso: `${dados.escola} não tem e-mail cadastrado: o comprovante ficou só no Drive.` };
  }

  // o PDF não muda depois de gerado (a assinatura já está nele): gerar de novo sai igual
  pdf ??= await gerarPdfComprovante(dados);
  await enviarEmail({
    remetente: usuario.email,
    para: emailEscola,
    cc: usuario.email,
    cco: EMAIL_TIME,
    responderPara: EMAIL_TIME,
    assunto: assuntoEmailComprovante(dados),
    texto: textoEmailComprovante(dados),
    html: htmlEmailComprovante(dados),
    anexo: { nome: nomeArquivo, conteudo: pdf },
  });
  await db
    .update(manutencaoEventos)
    .set({ enviadoPara: emailEscola, enviadoEm: new Date() })
    .where(eq(manutencaoEventos.id, eventoId));
  return { enviado: true, aviso: null };
}

// Itens ainda com a UTIN (sem saída), com o aparelho e a escola em que ele está registrado agora.
export async function itensAbertos(filtro?: { escolaId?: number }) {
  const linhas = await db
    .select({
      id: manutencaoItens.id,
      tipo: manutencaoItens.tipo,
      chromebookId: manutencaoItens.chromebookId,
      tabletId: manutencaoItens.tabletId,
      descricao: manutencaoItens.descricao,
      aguardandoTela: manutencaoItens.aguardandoTela,
      entradaId: entrada.id,
      entradaEm: entrada.registradoEm,
      entradaAno: entrada.ano,
      entradaNumero: entrada.numero,
      entradaOrigem: entrada.origem,
      entradaEscolaId: entrada.escolaId,
      identificadoEm: manutencaoItens.identificadoEm,
      cbPatrimonio: chromebooks.assetId,
      cbSerie: chromebooks.serialNumber,
      cbModelo: chromebooks.model,
      cbEscolaId: chromebooks.escolaId,
      tbPatrimonio: tablets.patrimonio,
      tbImei: tablets.imei,
      tbEscolaId: tablets.escolaId,
    })
    .from(manutencaoItens)
    .innerJoin(entrada, eq(entrada.id, manutencaoItens.entradaId))
    .leftJoin(chromebooks, eq(chromebooks.id, manutencaoItens.chromebookId))
    .leftJoin(tablets, eq(tablets.id, manutencaoItens.tabletId))
    .where(
      and(
        isNull(manutencaoItens.saidaId),
        filtro?.escolaId !== undefined
          ? or(eq(chromebooks.escolaId, filtro.escolaId), eq(tablets.escolaId, filtro.escolaId))
          : undefined,
      ),
    )
    .orderBy(asc(entrada.registradoEm), asc(manutencaoItens.id));

  return linhas.map((l) => {
      const chromebook = l.tipo === "chromebook";
      const semIdentificacao = semAparelho(l);
      return {
        id: l.id,
        tipo: l.tipo as TipoAparelho,
        aparelhoId: chromebook ? l.chromebookId : l.tabletId, // null: ainda sem identificação
        semIdentificacao,
        // "SI-0007" enquanto não é identificado; depois, só como registro de como entrou
        codigoProvisorio: semIdentificacao || l.identificadoEm ? codigoProvisorio(l.id) : null,
        patrimonio: chromebook ? l.cbPatrimonio : l.tbPatrimonio,
        identificacao: chromebook ? l.cbSerie : l.tbImei,
        modelo: chromebook ? l.cbModelo : null,
        // escola de registro do aparelho; sem identificação, a escola de quem entregou
        escolaId: semIdentificacao ? l.entradaEscolaId : chromebook ? l.cbEscolaId : l.tbEscolaId,
        descricao: l.descricao,
        aguardandoTela: l.aguardandoTela,
        entradaEm: l.entradaEm,
        codigoEntrada:
          l.entradaOrigem === "app" && l.entradaAno && l.entradaNumero
            ? codigoComprovante(l.entradaAno, l.entradaNumero)
            : null,
      };
    });
}

export type ItemAberto = Awaited<ReturnType<typeof itensAbertos>>[number];

// Textos de um item com a UTIN para as listas: "Chromebook 130866", modelo e descrição, desde quando.
export function apresentarItem(i: ItemAberto, hoje: string) {
  const tipo = i.tipo === "chromebook" ? "Chromebook" : "Tablet";
  const dias = diasDesde(i.entradaEm, hoje);
  return {
    rotulo: i.semIdentificacao ? `${tipo} sem identificação · ${i.codigoProvisorio}` : `${tipo} ${i.patrimonio ?? "sem patrimônio"}`,
    detalhe: [
      i.modelo,
      i.tipo === "chromebook" ? i.identificacao && `nº de série ${i.identificacao}` : i.identificacao && `IMEI ${i.identificacao}`,
      i.descricao,
      !i.semIdentificacao && i.codigoProvisorio && `entrou sem identificação (${i.codigoProvisorio})`,
    ]
      .filter(Boolean)
      .join(" · "),
    desde: `${formatarDataHora(i.entradaEm).slice(0, 10)} · ${dias === 0 ? "hoje" : dias === 1 ? "há 1 dia" : `há ${dias} dias`}`,
    dias,
  };
}
