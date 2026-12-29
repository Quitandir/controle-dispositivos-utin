"use server";

import * as Sentry from "@sentry/nextjs";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/index";
import {
  chromebooks,
  escolas,
  manutencaoEventos,
  manutencaoItens,
  statusHistorico,
  tablets,
  tabletStatusHistorico,
} from "@/db/schema";
import { CATEGORIA_EXTRAVIADOS } from "@/lib/grupos-escolas";
import { codigoComprovante, limparDescricao, validarPessoa, type Pessoa, type TipoAparelho } from "@/lib/manutencao";
import { emitirComprovante } from "@/lib/manutencao-dados";
import { hojeBrasilia } from "@/lib/relatorio";
import { STATUS_COM_A_UTIN } from "@/lib/status";
import { exigirUsuario, type UsuarioSessao } from "@/lib/usuario";

// Como nas actions do relatório: devolvem o erro em vez de lançar, porque em produção o Next
// esconde a mensagem das exceções.
function mensagem(e: unknown) {
  return e instanceof Error ? e.message : "Erro inesperado";
}

async function usuarioOuErro(): Promise<UsuarioSessao | { erro: string }> {
  try {
    return await exigirUsuario();
  } catch (e) {
    return { erro: mensagem(e) };
  }
}

function revalidar() {
  revalidatePath("/manutencao", "layout");
  revalidatePath("/escola/[id]", "page");
  revalidatePath("/");
}

const DEPROVISIONADO = "DEPROVISIONED";

// ---------------------------------------------------------------------------
// Busca do aparelho na entrada
// ---------------------------------------------------------------------------

export type AparelhoEncontrado = {
  tipo: TipoAparelho;
  id: number;
  patrimonio: string | null;
  identificacao: string | null; // nº de série ou IMEI
  modelo: string | null;
  escolaId: number | null;
  escolaNome: string | null;
  problema: string | null; // por que não pode entrar; null = pode
};

export type ResultadoBusca = { ok: true; aparelhos: AparelhoEncontrado[] } | { ok: false; erro: string };

const iguais = (coluna: unknown, termo: string) => sql`upper(trim(${coluna})) = upper(${termo})`;

// Busca exata, como a da home: patrimônio ou nº de série do Chromebook, patrimônio ou IMEI do
// tablet. O IMEI pode se repetir no cadastro: aí a tela mostra todos para escolher.
export async function buscarAparelho(termoBruto: string): Promise<ResultadoBusca> {
  const usuario = await usuarioOuErro();
  if ("erro" in usuario) return { ok: false, erro: usuario.erro };

  const termo = termoBruto.trim();
  if (!termo) return { ok: false, erro: "Digite o patrimônio, o número de série ou o IMEI" };

  const [cbs, tbs, abertos] = await Promise.all([
    db
      .select({
        id: chromebooks.id,
        patrimonio: chromebooks.assetId,
        serie: chromebooks.serialNumber,
        modelo: chromebooks.model,
        googleStatus: chromebooks.googleStatus,
        escolaId: chromebooks.escolaId,
        escolaNome: escolas.nome,
        categoria: escolas.categoria,
      })
      .from(chromebooks)
      .leftJoin(escolas, eq(escolas.id, chromebooks.escolaId))
      .where(sql`${iguais(chromebooks.assetId, termo)} or ${iguais(chromebooks.serialNumber, termo)}`),
    db
      .select({
        id: tablets.id,
        patrimonio: tablets.patrimonio,
        imei: tablets.imei,
        escolaId: tablets.escolaId,
        escolaNome: escolas.nome,
        categoria: escolas.categoria,
      })
      .from(tablets)
      .leftJoin(escolas, eq(escolas.id, tablets.escolaId))
      .where(sql`${iguais(tablets.patrimonio, termo)} or ${iguais(tablets.imei, termo)}`),
    db
      .select({
        chromebookId: manutencaoItens.chromebookId,
        tabletId: manutencaoItens.tabletId,
        ano: manutencaoEventos.ano,
        numero: manutencaoEventos.numero,
      })
      .from(manutencaoItens)
      .innerJoin(manutencaoEventos, eq(manutencaoEventos.id, manutencaoItens.entradaId))
      .where(isNull(manutencaoItens.saidaId)),
  ]);

  const jaNaUtin = (tipo: TipoAparelho, id: number) => {
    const a = abertos.find((x) => (tipo === "chromebook" ? x.chromebookId : x.tabletId) === id);
    if (!a) return null;
    return a.ano && a.numero ? `Já está com a UTIN (${codigoComprovante(a.ano, a.numero)}).` : "Já está com a UTIN.";
  };
  const semEscola = (escolaId: number | null, categoria: string | null) =>
    escolaId === null
      ? "Não está ligado a nenhuma escola no sistema."
      : categoria === CATEGORIA_EXTRAVIADOS
        ? "Está no card dos extraviados: mova-o para a UO da escola no Admin Console e atualize a escola antes."
        : null;

  const aparelhos: AparelhoEncontrado[] = [
    ...cbs.map((c) => ({
      tipo: "chromebook" as const,
      id: c.id,
      patrimonio: c.patrimonio,
      identificacao: c.serie,
      modelo: c.modelo,
      escolaId: c.escolaId,
      escolaNome: c.escolaNome,
      problema:
        jaNaUtin("chromebook", c.id) ??
        (c.googleStatus === DEPROVISIONADO ? "Desprovisionado no Admin Console: fica fora do sistema." : null) ??
        semEscola(c.escolaId, c.categoria),
    })),
    ...tbs.map((t) => ({
      tipo: "tablet" as const,
      id: t.id,
      patrimonio: t.patrimonio,
      identificacao: t.imei,
      modelo: null,
      escolaId: t.escolaId,
      escolaNome: t.escolaNome,
      problema: jaNaUtin("tablet", t.id) ?? semEscola(t.escolaId, t.categoria),
    })),
  ];
  if (aparelhos.length === 0) {
    return { ok: false, erro: `Nenhum Chromebook ou tablet com o patrimônio, nº de série ou IMEI ${termo}.` };
  }
  return { ok: true, aparelhos };
}

// ---------------------------------------------------------------------------
// Entrada e saída
// ---------------------------------------------------------------------------

export type ComprovanteEmitido = {
  eventoId: number;
  codigo: string;
  escola: string;
  enviado: boolean;
  aviso: string | null; // sem e-mail na escola, ou falha no Drive/e-mail (dá para reenviar no histórico)
};

export type ResultadoRegistro = { ok: true; comprovantes: ComprovanteEmitido[] } | { ok: false; erro: string };

// `id` null: aparelho sem identificação (sem etiqueta nem nº legível). Aí `escolaId` é a escola de
// quem entregou, que recebe o comprovante, e a descrição é obrigatória (é por ela que se reconhece).
export type ItemEntrada = {
  tipo: TipoAparelho;
  id: number | null;
  escolaId?: number;
  descricao: string;
  aguardandoTela: boolean;
};

type Transacao = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function proximoNumero(tx: Transacao, ano: number) {
  const [{ ultimo }] = await tx
    .select({ ultimo: sql<number>`coalesce(max(${manutencaoEventos.numero}), 0)::int` })
    .from(manutencaoEventos)
    .where(eq(manutencaoEventos.ano, ano));
  return ultimo + 1;
}

async function mudarStatus(tx: Transacao, tipo: TipoAparelho, id: number, anterior: string | null, novo: string, email: string) {
  const agora = new Date();
  if (tipo === "chromebook") {
    await tx
      .update(chromebooks)
      .set({ status: novo, statusAtualizadoEm: agora, statusAtualizadoPor: email })
      .where(eq(chromebooks.id, id));
    await tx.insert(statusHistorico).values({ chromebookId: id, statusAnterior: anterior, statusNovo: novo, alteradoPor: email });
  } else {
    await tx
      .update(tablets)
      .set({ status: novo, statusAtualizadoEm: agora, statusAtualizadoPor: email })
      .where(eq(tablets.id, id));
    await tx.insert(tabletStatusHistorico).values({ tabletId: id, statusAnterior: anterior, statusNovo: novo, alteradoPor: email });
  }
}

// Gera e manda os comprovantes depois da gravação. Uma falha aqui não desfaz o registro:
// o aviso aparece na tela e o histórico tem o botão de reenviar.
async function emitirTodos(
  eventos: { id: number; codigo: string; escola: string }[],
  usuario: UsuarioSessao,
): Promise<ComprovanteEmitido[]> {
  const resultado: ComprovanteEmitido[] = [];
  for (const ev of eventos) {
    try {
      const r = await emitirComprovante(ev.id, usuario);
      resultado.push({ eventoId: ev.id, codigo: ev.codigo, escola: ev.escola, ...r });
    } catch (e) {
      console.error("Falha ao emitir comprovante", e);
      Sentry.captureException(e, { tags: { area: "manutencao", etapa: "comprovante" }, extra: { eventoId: ev.id } });
      resultado.push({
        eventoId: ev.id,
        codigo: ev.codigo,
        escola: ev.escola,
        enviado: false,
        aviso: `O registro foi salvo, mas o comprovante não saiu: ${mensagem(e)}. Tente reenviar pelo histórico.`,
      });
    }
  }
  return resultado;
}

// Uma assinatura, um comprovante por escola: se a pessoa trouxer aparelhos de duas escolas,
// cada uma recebe o seu.
export async function registrarEntrada(itensBrutos: ItemEntrada[], pessoaBruta: Pessoa): Promise<ResultadoRegistro> {
  const usuario = await usuarioOuErro();
  if ("erro" in usuario) return { ok: false, erro: usuario.erro };

  let pessoa: Pessoa;
  let itens: (ItemEntrada & { descricaoLimpa: string | null })[];
  try {
    pessoa = validarPessoa(pessoaBruta);
    const vistos = new Set<string>();
    itens = itensBrutos
      .filter((i) => {
        if (i.tipo !== "chromebook" && i.tipo !== "tablet") return false;
        if (i.id === null) return true; // sem identificação: cada um é um aparelho
        const chave = `${i.tipo}-${i.id}`;
        if (vistos.has(chave)) return false;
        vistos.add(chave);
        return true;
      })
      .map((i) => ({ ...i, descricaoLimpa: limparDescricao(i.descricao) }));
    for (const i of itens) {
      if (i.id !== null) continue;
      if (!i.descricaoLimpa) throw new Error("Descreva cada aparelho sem identificação (marca, cor, defeito)");
      if (!Number.isInteger(i.escolaId)) throw new Error("Escolha a escola de cada aparelho sem identificação");
    }
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
  if (itens.length === 0) return { ok: false, erro: "Adicione pelo menos um equipamento" };

  const ano = Number(hojeBrasilia().slice(0, 4));
  let eventos: { id: number; codigo: string; escola: string }[];
  try {
    eventos = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('manutencao'))`);

      // aparelhos travados até o fim da transação, para ninguém mudar status ou escola no meio
      const idsCb = itens.flatMap((i) => (i.tipo === "chromebook" && i.id !== null ? [i.id] : []));
      const idsTb = itens.flatMap((i) => (i.tipo === "tablet" && i.id !== null ? [i.id] : []));
      const cbs = idsCb.length
        ? await tx
            .select({
              id: chromebooks.id,
              rotulo: sql<string>`coalesce(${chromebooks.assetId}, ${chromebooks.serialNumber})`,
              status: chromebooks.status,
              googleStatus: chromebooks.googleStatus,
              escolaId: chromebooks.escolaId,
            })
            .from(chromebooks)
            .where(inArray(chromebooks.id, idsCb))
            .for("update")
        : [];
      const tbs = idsTb.length
        ? await tx
            .select({ id: tablets.id, rotulo: tablets.patrimonio, status: tablets.status, escolaId: tablets.escolaId })
            .from(tablets)
            .where(inArray(tablets.id, idsTb))
            .for("update")
        : [];
      const abertos = await tx
        .select({ chromebookId: manutencaoItens.chromebookId, tabletId: manutencaoItens.tabletId })
        .from(manutencaoItens)
        .where(isNull(manutencaoItens.saidaId));
      const escolasValidas = new Map(
        (
          await tx
            .select({ id: escolas.id, nome: escolas.nome })
            .from(escolas)
            .where(sql`${escolas.categoria} is distinct from ${CATEGORIA_EXTRAVIADOS}`)
        ).map((e) => [e.id, e.nome]),
      );

      const porEscola = new Map<number, { item: (typeof itens)[number]; status: string | null }[]>();
      for (const item of itens) {
        if (item.id === null) {
          // sem identificação: vai para a escola escolhida, sem status (não há aparelho ligado ainda)
          if (!escolasValidas.has(item.escolaId!)) throw new Error("Escola inválida para o aparelho sem identificação.");
          porEscola.set(item.escolaId!, [...(porEscola.get(item.escolaId!) ?? []), { item, status: null }]);
          continue;
        }
        const ap = item.tipo === "chromebook" ? cbs.find((c) => c.id === item.id) : tbs.find((t) => t.id === item.id);
        if (!ap) throw new Error("Um dos equipamentos não foi encontrado. Recarregue a página.");
        const aberto = abertos.some((a) => (item.tipo === "chromebook" ? a.chromebookId : a.tabletId) === item.id);
        if (aberto) throw new Error(`${ap.rotulo} já está com a UTIN.`);
        if ("googleStatus" in ap && ap.googleStatus === DEPROVISIONADO) {
          throw new Error(`${ap.rotulo} está desprovisionado no Admin Console.`);
        }
        if (ap.escolaId === null || !escolasValidas.has(ap.escolaId)) {
          throw new Error(`${ap.rotulo} não está ligado a uma escola do sistema.`);
        }
        const lista = porEscola.get(ap.escolaId) ?? [];
        lista.push({ item, status: ap.status });
        porEscola.set(ap.escolaId, lista);
      }

      let numero = await proximoNumero(tx, ano);
      const criados: { id: number; codigo: string; escola: string }[] = [];
      for (const [escolaId, lista] of porEscola) {
        const [ev] = await tx
          .insert(manutencaoEventos)
          .values({
            tipo: "entrada",
            escolaId,
            ano,
            numero,
            pessoaNome: pessoa.nome,
            pessoaMatricula: pessoa.matricula,
            assinatura: pessoa.assinatura,
            registradoPor: usuario.email,
            registradoPorNome: usuario.nome,
          })
          .returning({ id: manutencaoEventos.id });
        const agora = new Date();
        for (const { item, status } of lista) {
          const tela = item.tipo === "chromebook" && item.aguardandoTela;
          await tx.insert(manutencaoItens).values({
            tipo: item.tipo,
            chromebookId: item.tipo === "chromebook" ? item.id : null,
            tabletId: item.tipo === "tablet" ? item.id : null,
            entradaId: ev.id,
            descricao: item.descricaoLimpa,
            statusAnterior: status,
            aguardandoTela: tela,
            aguardandoTelaEm: tela ? agora : null,
            aguardandoTelaPor: tela ? usuario.email : null,
          });
          if (item.id !== null && status !== STATUS_COM_A_UTIN) {
            await mudarStatus(tx, item.tipo, item.id, status, STATUS_COM_A_UTIN, usuario.email);
          }
        }
        criados.push({ id: ev.id, codigo: codigoComprovante(ano, numero), escola: escolasValidas.get(escolaId)! });
        numero++;
      }
      return criados;
    });
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }

  const comprovantes = await emitirTodos(eventos, usuario);
  revalidar();
  return { ok: true, comprovantes };
}

// Saída de aparelhos de uma escola: voltam a "Localizado". A escola é a de registro dos aparelhos,
// que recebe o comprovante, mesmo que quem retire seja de outra.
export async function registrarSaida(
  escolaId: number,
  itemIds: number[],
  pessoaBruta: Pessoa,
): Promise<ResultadoRegistro> {
  const usuario = await usuarioOuErro();
  if ("erro" in usuario) return { ok: false, erro: usuario.erro };

  let pessoa: Pessoa;
  try {
    pessoa = validarPessoa(pessoaBruta);
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
  const ids = [...new Set(itemIds)];
  if (ids.length === 0) return { ok: false, erro: "Marque pelo menos um equipamento" };

  const ano = Number(hojeBrasilia().slice(0, 4));
  let evento: { id: number; codigo: string; escola: string };
  try {
    evento = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('manutencao'))`);

      const [escola] = await tx.select({ nome: escolas.nome }).from(escolas).where(eq(escolas.id, escolaId));
      if (!escola) throw new Error("Escola não encontrada");

      const itens = await tx
        .select({
          id: manutencaoItens.id,
          tipo: manutencaoItens.tipo,
          chromebookId: manutencaoItens.chromebookId,
          tabletId: manutencaoItens.tabletId,
          saidaId: manutencaoItens.saidaId,
          cbEscola: chromebooks.escolaId,
          cbStatus: chromebooks.status,
          tbEscola: tablets.escolaId,
          tbStatus: tablets.status,
        })
        .from(manutencaoItens)
        .leftJoin(chromebooks, eq(chromebooks.id, manutencaoItens.chromebookId))
        .leftJoin(tablets, eq(tablets.id, manutencaoItens.tabletId))
        .where(inArray(manutencaoItens.id, ids))
        .for("update", { of: manutencaoItens });
      if (itens.length !== ids.length || itens.some((i) => i.saidaId !== null)) {
        throw new Error("Algum equipamento já saiu da UTIN enquanto isso. Recarregue a página e confira.");
      }
      // combinado com o time em 16/12/2026: sem identificação não sai (identifique antes)
      if (itens.some((i) => i.chromebookId === null && i.tabletId === null)) {
        throw new Error("Equipamento sem identificação não pode sair da UTIN: identifique-o antes, na lista da manutenção.");
      }
      if (itens.some((i) => (i.tipo === "chromebook" ? i.cbEscola : i.tbEscola) !== escolaId)) {
        throw new Error("Algum equipamento mudou de escola enquanto isso. Recarregue a página e confira.");
      }

      const numero = await proximoNumero(tx, ano);
      const [ev] = await tx
        .insert(manutencaoEventos)
        .values({
          tipo: "saida",
          escolaId,
          ano,
          numero,
          pessoaNome: pessoa.nome,
          pessoaMatricula: pessoa.matricula,
          assinatura: pessoa.assinatura,
          registradoPor: usuario.email,
          registradoPorNome: usuario.nome,
        })
        .returning({ id: manutencaoEventos.id });
      await tx.update(manutencaoItens).set({ saidaId: ev.id }).where(inArray(manutencaoItens.id, ids));
      for (const i of itens) {
        const tipo = i.tipo as TipoAparelho;
        const id = (tipo === "chromebook" ? i.chromebookId : i.tabletId)!;
        const status = tipo === "chromebook" ? i.cbStatus : i.tbStatus;
        if (status !== "localizado") await mudarStatus(tx, tipo, id, status, "localizado", usuario.email);
      }
      return { id: ev.id, codigo: codigoComprovante(ano, numero), escola: escola.nome };
    });
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }

  const comprovantes = await emitirTodos([evento], usuario);
  revalidar();
  return { ok: true, comprovantes };
}

// ---------------------------------------------------------------------------
// Lista e histórico
// ---------------------------------------------------------------------------

export type ResultadoSimples = { ok: true } | { ok: false; erro: string };

export async function marcarAguardandoTela(itemId: number, valor: boolean): Promise<ResultadoSimples> {
  const usuario = await usuarioOuErro();
  if ("erro" in usuario) return { ok: false, erro: usuario.erro };

  const atualizados = await db
    .update(manutencaoItens)
    .set({ aguardandoTela: valor, aguardandoTelaEm: new Date(), aguardandoTelaPor: usuario.email })
    .where(and(eq(manutencaoItens.id, itemId), eq(manutencaoItens.tipo, "chromebook"), isNull(manutencaoItens.saidaId)))
    .returning({ id: manutencaoItens.id });
  if (atualizados.length === 0) return { ok: false, erro: "Este equipamento já saiu da UTIN. Recarregue a página." };

  revalidar();
  return { ok: true };
}

export type ResultadoIdentificacao =
  | { ok: true; rotulo: string; aviso: string | null } // aviso: o aparelho é de outra escola
  | { ok: false; erro: string };

// Liga um item que entrou sem identificação ao aparelho, depois do reparo (o time liga o aparelho e
// vê o patrimônio). O status do aparelho vira "Com a UTIN", com histórico. Se ele for de outra
// escola, passa para ela: a saída e o comprovante seguem a escola de registro.
export async function identificarItem(itemId: number, tipo: TipoAparelho, aparelhoId: number): Promise<ResultadoIdentificacao> {
  const usuario = await usuarioOuErro();
  if ("erro" in usuario) return { ok: false, erro: usuario.erro };

  try {
    const r = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('manutencao'))`);

      const [item] = await tx
        .select({
          tipo: manutencaoItens.tipo,
          chromebookId: manutencaoItens.chromebookId,
          tabletId: manutencaoItens.tabletId,
          saidaId: manutencaoItens.saidaId,
          entradaEscolaId: manutencaoEventos.escolaId,
        })
        .from(manutencaoItens)
        .innerJoin(manutencaoEventos, eq(manutencaoEventos.id, manutencaoItens.entradaId))
        .where(eq(manutencaoItens.id, itemId))
        .for("update", { of: manutencaoItens });
      if (!item || item.saidaId !== null) throw new Error("Este equipamento não está mais com a UTIN. Recarregue a página.");
      if (item.chromebookId !== null || item.tabletId !== null) {
        throw new Error("Este equipamento já foi identificado. Recarregue a página.");
      }
      if (item.tipo !== tipo) {
        throw new Error(`O item foi registrado como ${item.tipo === "chromebook" ? "Chromebook" : "tablet"}: busque um aparelho desse tipo.`);
      }

      const ap =
        tipo === "chromebook"
          ? (
              await tx
                .select({
                  rotulo: sql<string>`coalesce(${chromebooks.assetId}, ${chromebooks.serialNumber})`,
                  status: chromebooks.status,
                  googleStatus: chromebooks.googleStatus,
                  escolaId: chromebooks.escolaId,
                })
                .from(chromebooks)
                .where(eq(chromebooks.id, aparelhoId))
                .for("update")
            )[0]
          : (
              await tx
                .select({ rotulo: tablets.patrimonio, status: tablets.status, googleStatus: sql<null>`null`, escolaId: tablets.escolaId })
                .from(tablets)
                .where(eq(tablets.id, aparelhoId))
                .for("update")
            )[0];
      if (!ap) throw new Error("Aparelho não encontrado. Busque de novo.");
      if (ap.googleStatus === DEPROVISIONADO) throw new Error(`${ap.rotulo} está desprovisionado no Admin Console.`);

      const [aberto] = await tx
        .select({ id: manutencaoItens.id })
        .from(manutencaoItens)
        .where(
          and(
            isNull(manutencaoItens.saidaId),
            tipo === "chromebook" ? eq(manutencaoItens.chromebookId, aparelhoId) : eq(manutencaoItens.tabletId, aparelhoId),
          ),
        );
      if (aberto) throw new Error(`${ap.rotulo} já está em outro item da manutenção.`);

      const [escola] =
        ap.escolaId === null
          ? []
          : await tx
              .select({ nome: escolas.nome, categoria: escolas.categoria })
              .from(escolas)
              .where(eq(escolas.id, ap.escolaId));
      if (!escola) throw new Error(`${ap.rotulo} não está ligado a nenhuma escola no sistema.`);
      if (escola.categoria === CATEGORIA_EXTRAVIADOS) {
        throw new Error(
          `${ap.rotulo} está no card dos extraviados: mova-o para a UO da escola no Admin Console e atualize a escola antes.`,
        );
      }

      await tx
        .update(manutencaoItens)
        .set({
          chromebookId: tipo === "chromebook" ? aparelhoId : null,
          tabletId: tipo === "tablet" ? aparelhoId : null,
          statusAnterior: ap.status,
          identificadoEm: new Date(),
          identificadoPor: usuario.email,
        })
        .where(eq(manutencaoItens.id, itemId));
      if (ap.status !== STATUS_COM_A_UTIN) {
        await mudarStatus(tx, tipo, aparelhoId, ap.status, STATUS_COM_A_UTIN, usuario.email);
      }

      const rotulo = `${tipo === "chromebook" ? "Chromebook" : "Tablet"} ${ap.rotulo}`;
      return {
        rotulo,
        aviso:
          ap.escolaId !== item.entradaEscolaId
            ? `${rotulo} é registrado na ${escola.nome}: passou para a lista dela, e a saída vai para ela.`
            : null,
      };
    });
    revalidar();
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

export type ResultadoReenvio ={ ok: true; enviado: boolean; aviso: string | null } | { ok: false; erro: string };

export async function reenviarComprovante(eventoId: number): Promise<ResultadoReenvio> {
  const usuario = await usuarioOuErro();
  if ("erro" in usuario) return { ok: false, erro: usuario.erro };
  try {
    const r = await emitirComprovante(eventoId, usuario);
    revalidar();
    return { ok: true, ...r };
  } catch (e) {
    console.error("Falha ao reenviar comprovante", e);
    Sentry.captureException(e, { tags: { area: "manutencao", etapa: "reenviar" }, extra: { eventoId } });
    return { ok: false, erro: mensagem(e) };
  }
}
