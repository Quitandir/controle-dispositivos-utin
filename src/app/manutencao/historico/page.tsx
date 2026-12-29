import { desc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db/index";
import { chromebooks, escolas, manutencaoEventos, manutencaoItens, tablets } from "@/db/schema";
import { codigoComprovante, codigoProvisorio, formatarDataHora, ROTULO_EVENTO, type TipoEvento } from "@/lib/manutencao";
import Header from "../../components/Header";
import NavManutencao from "../../components/manutencao/NavManutencao";
import BotaoReenviar from "../../components/manutencao/BotaoReenviar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LIMITE = 300;

const normalizar = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Todas as entradas e saídas, mais recentes primeiro. A busca procura na escola, no nome e na
// matrícula de quem assinou, no código do comprovante e nos patrimônios.
export default async function PaginaHistorico({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const termo = normalizar(q.trim());

  const eventos = await db
    .select({
      id: manutencaoEventos.id,
      tipo: manutencaoEventos.tipo,
      origem: manutencaoEventos.origem,
      ano: manutencaoEventos.ano,
      numero: manutencaoEventos.numero,
      escola: escolas.nome,
      pessoaNome: manutencaoEventos.pessoaNome,
      pessoaMatricula: manutencaoEventos.pessoaMatricula,
      temAssinatura: sql<boolean>`${manutencaoEventos.assinatura} is not null`, // a imagem vem pela rota, sob demanda
      registradoPor: manutencaoEventos.registradoPor,
      registradoPorNome: manutencaoEventos.registradoPorNome,
      registradoEm: manutencaoEventos.registradoEm,
      driveUrl: manutencaoEventos.driveUrl,
      enviadoPara: manutencaoEventos.enviadoPara,
      enviadoEm: manutencaoEventos.enviadoEm,
    })
    .from(manutencaoEventos)
    .innerJoin(escolas, eq(escolas.id, manutencaoEventos.escolaId))
    .orderBy(desc(manutencaoEventos.registradoEm), desc(manutencaoEventos.id));

  const ids = eventos.map((e) => e.id);
  const itens = ids.length
    ? await db
        .select({
          id: manutencaoItens.id,
          tipo: manutencaoItens.tipo,
          chromebookId: manutencaoItens.chromebookId,
          tabletId: manutencaoItens.tabletId,
          identificadoEm: manutencaoItens.identificadoEm,
          identificadoPor: manutencaoItens.identificadoPor,
          entradaId: manutencaoItens.entradaId,
          saidaId: manutencaoItens.saidaId,
          descricao: manutencaoItens.descricao,
          aguardandoTela: manutencaoItens.aguardandoTela,
          cbPatrimonio: chromebooks.assetId,
          cbSerie: chromebooks.serialNumber,
          tbPatrimonio: tablets.patrimonio,
        })
        .from(manutencaoItens)
        .leftJoin(chromebooks, eq(chromebooks.id, manutencaoItens.chromebookId))
        .leftJoin(tablets, eq(tablets.id, manutencaoItens.tabletId))
        .where(or(inArray(manutencaoItens.entradaId, ids), inArray(manutencaoItens.saidaId, ids)))
    : [];

  const linhas = eventos.map((e) => {
    const doEvento = itens
      .filter((i) => (e.tipo === "entrada" ? i.entradaId : i.saidaId) === e.id)
      .map((i) => {
        const tipo = i.tipo === "chromebook" ? "Chromebook" : "Tablet";
        const aparelho = `${tipo} ${
          (i.tipo === "chromebook" ? i.cbPatrimonio : i.tbPatrimonio) ?? `nº de série ${i.cbSerie ?? "—"}`
        }`;
        const semId = i.chromebookId === null && i.tabletId === null;
        const provisorio = semId || i.identificadoEm ? codigoProvisorio(i.id) : null;
        // na entrada, quem chegou sem identificação aparece assim (e com quem virou, se já identificado)
        const rotulo =
          e.tipo === "entrada" && provisorio
            ? `${tipo} sem identificação (${provisorio})${
                semId
                  ? ""
                  : ` → identificado como ${aparelho.replace(`${tipo} `, "")} em ${formatarDataHora(i.identificadoEm!).slice(0, 10)} por ${i.identificadoPor}`
              }`
            : aparelho;
        return {
          rotulo,
          descricao: i.descricao,
          busca: [i.cbPatrimonio, i.cbSerie, i.tbPatrimonio, provisorio].filter(Boolean).join(" "),
        };
      });
    const codigo = e.ano && e.numero ? codigoComprovante(e.ano, e.numero) : null;
    return { ...e, codigo, itens: doEvento };
  });

  const filtradas = termo
    ? linhas.filter((l) =>
        normalizar(
          [l.escola, l.pessoaNome, l.pessoaMatricula, l.codigo, l.registradoPor, ...l.itens.map((i) => i.busca)].join(" "),
        ).includes(termo),
      )
    : linhas;
  const visiveis = filtradas.slice(0, LIMITE);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <NavManutencao ativa="historico" titulo="Histórico da manutenção" />

        <form action="/manutencao/historico" method="get" className="mt-6 flex flex-col gap-2 sm:flex-row">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Escola, nome, matrícula, patrimônio ou código"
            aria-label="Buscar no histórico"
            className="min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-base outline-none focus:border-teal sm:max-w-md"
          />
          <button type="submit" className="min-h-12 rounded-xl bg-teal px-5 font-semibold text-white hover:bg-teal-deep">
            Buscar
          </button>
        </form>
        <p className="mt-2 font-mono text-xs text-ink-soft">
          {termo ? `${filtradas.length} de ${linhas.length} registros` : `${linhas.length} registros`}
          {filtradas.length > LIMITE && ` · mostrando os ${LIMITE} mais recentes`}
        </p>

        {visiveis.length === 0 && (
          <p className="mt-8 text-ink-soft">{termo ? "Nenhum registro encontrado." : "Nenhum registro ainda."}</p>
        )}

        <ul className="mt-4 flex flex-col gap-3">
          {visiveis.map((l) => {
            const entrada = l.tipo === "entrada";
            const migracao = l.origem === "migracao";
            return (
              <li key={l.id} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      entrada ? "bg-amber/30 text-ink" : "bg-teal text-white"
                    }`}
                  >
                    {ROTULO_EVENTO[l.tipo as TipoEvento]}
                  </span>
                  <span className="font-mono text-sm font-semibold">{l.codigo ?? "Sem comprovante"}</span>
                  <span className="font-mono text-xs text-ink-soft">{formatarDataHora(l.registradoEm)}</span>
                </div>
                <h2 className="mt-2 font-display text-lg font-semibold text-teal-deep">{l.escola}</h2>

                {migracao ? (
                  <p className="mt-1 text-sm text-ink-soft">
                    Aparelho que já estava com a UTIN quando a manutenção entrou no sistema (marcado por{" "}
                    {l.registradoPor}). Sem assinatura nem comprovante; a saída segue o fluxo normal.
                  </p>
                ) : (
                  <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="inline font-mono text-xs uppercase text-ink-soft">
                        {entrada ? "Entregue por " : "Retirado por "}
                      </dt>
                      <dd className="inline font-semibold">
                        {l.pessoaNome} · matrícula {l.pessoaMatricula}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline font-mono text-xs uppercase text-ink-soft">
                        {entrada ? "Recebido por " : "Entregue por "}
                      </dt>
                      <dd className="inline">{l.registradoPorNome}</dd>
                    </div>
                  </dl>
                )}

                <ul className="mt-3 flex flex-col gap-1 border-l-2 border-line pl-3 text-sm">
                  {l.itens.map((i, n) => (
                    <li key={n}>
                      <span className="font-mono">{i.rotulo}</span>
                      {i.descricao && <span className="text-ink-soft"> — {i.descricao}</span>}
                    </li>
                  ))}
                </ul>

                {!migracao && (
                  <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-2 text-sm">
                    {l.driveUrl && (
                      <a
                        href={l.driveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-11 items-center font-semibold text-teal-deep hover:underline"
                      >
                        Abrir comprovante no Drive ↗
                      </a>
                    )}
                    {l.temAssinatura && (
                      <details className="min-h-11">
                        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-teal-deep">
                          Ver assinatura
                        </summary>
                        {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada pela própria rota */}
                        <img
                          src={`/manutencao/assinatura/${l.id}`}
                          alt={`Assinatura de ${l.pessoaNome}`}
                          loading="lazy"
                          className="mt-1 h-24 rounded-lg border border-line bg-white"
                        />
                      </details>
                    )}
                    {l.enviadoEm ? (
                      <span className="flex min-h-11 items-center font-mono text-xs text-ink-soft">
                        Enviado a {l.enviadoPara} em {formatarDataHora(l.enviadoEm)}
                      </span>
                    ) : (
                      <BotaoReenviar eventoId={l.id} />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
