import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db/index";
import { chromebooks } from "@/db/schema";
import { CATEGORIA_EXTRAVIADOS, GRUPOS_ESCOLA, grupoDaEscola, type GrupoEscola } from "@/lib/grupos-escolas";
import { LIMITE_DIAS_SEM_USO } from "@/lib/painel";
import { chromebooksParados, naoLocalizadosLigados } from "@/lib/painel-dados";
import Header from "../components/Header";
import TabelaPainel, { type LinhaPainel } from "../components/TabelaPainel";

export const dynamic = "force-dynamic";

const fmtData = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
const fmtDataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

const identificacao = (patrimonio: string | null, serie: string | null) =>
  patrimonio ?? (serie ? `SN ${serie}` : "sem patrimônio");
const porNome = (a: string, b: string) => a.localeCompare(b, "pt-BR");

const ABAS: { chave: GrupoEscola | "todas"; rotulo: string }[] = [{ chave: "todas", rotulo: "Todas" }, ...GRUPOS_ESCOLA];

export default async function PaginaPainel({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  const pedido = (await searchParams).grupo;
  const grupo = ABAS.find((a) => a.chave === pedido)?.chave ?? "todas";
  const doGrupo = (categoria: string | null) => grupo === "todas" || grupoDaEscola(categoria) === grupo;

  const [parados, ligados, [ultimaLeitura]] = await Promise.all([
    chromebooksParados(),
    naoLocalizadosLigados(),
    db.select({ em: sql<Date | null>`max(${chromebooks.lastSyncedAt})` }).from(chromebooks),
  ]);

  const linhasLigados: LinhaPainel[] = ligados
    .filter((c) => doGrupo(c.categoria))
    .sort((a, b) => b.ultimoUso.getTime() - a.ultimoUso.getTime())
    .map((c) => ({
      chave: String(c.id),
      href:
        c.escolaId === null
          ? null
          : c.categoria === CATEGORIA_EXTRAVIADOS
            ? `/escola/${c.escolaId}`
            : `/escola/${c.escolaId}?aba=chromebooks&foco=${c.id}`,
      celulas: [
        { texto: identificacao(c.patrimonio, c.serie), sub: c.modelo },
        { texto: c.escola ?? "Sem escola no sistema", sub: c.escola ? null : c.orgUnitPath },
        { texto: fmtData.format(c.marcadoEm), sub: c.marcadoPor },
        { texto: fmtDataHora.format(c.ultimoUso) },
        { texto: c.ultimoUsuario ?? "—" },
      ],
    }));

  const linhasParados: LinhaPainel[] = parados
    .filter((c) => doGrupo(c.categoria))
    // por escola; dentro dela, os parados há mais tempo primeiro (nunca sincronizou no topo)
    .sort((a, b) => porNome(a.escola, b.escola) || (b.dias ?? Infinity) - (a.dias ?? Infinity))
    .map((c) => ({
      chave: String(c.id),
      href: `/escola/${c.escolaId}?aba=chromebooks&foco=${c.id}`,
      celulas: [
        { texto: identificacao(c.patrimonio, c.serie), sub: c.modelo },
        { texto: c.escola },
        { texto: c.ultimoUso ? fmtData.format(c.ultimoUso) : "Nunca ligou" },
        { texto: c.dias === null ? "—" : String(c.dias) },
      ],
    }));

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="font-display text-2xl font-semibold text-teal-deep sm:text-4xl">Painel</h1>
        <p className="mt-2 text-ink-soft">
          Uso dos Chromebooks, segundo a última vez que cada um se conectou ao Google (só acontece com o aparelho
          ligado e na internet).
        </p>
        {ultimaLeitura?.em && (
          <p className="mt-1 font-mono text-xs text-ink-soft">
            Dados do Admin Console lidos em {fmtDataHora.format(new Date(ultimaLeitura.em))}
          </p>
        )}

        <nav className="mt-6 inline-flex flex-wrap rounded-full border border-line bg-white p-1">
          {ABAS.map((a) => (
            <Link
              key={a.chave}
              href={a.chave === "todas" ? "/painel" : `/painel?grupo=${a.chave}`}
              aria-current={a.chave === grupo ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ${
                a.chave === grupo ? "bg-teal text-white" : "text-ink-soft"
              }`}
            >
              {a.rotulo}
            </Link>
          ))}
        </nav>

        <section className="mt-8 rounded-2xl border-2 border-terracotta/40 bg-white/60 p-4 sm:p-5">
          <h2 className="font-display text-xl font-semibold text-terracotta">
            Não localizados que foram ligados depois ({linhasLigados.length})
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Marcados como não localizados na conferência, mas que se conectaram ao Google depois disso: estão em
            uso em algum lugar. O último usuário é a melhor pista para encontrá-los.
          </p>
          <TabelaPainel
            colunas={[
              { titulo: "Patrimônio" },
              { titulo: "Escola" },
              { titulo: "Marcado não localizado" },
              { titulo: "Ligado por último" },
              { titulo: "Último usuário" },
            ]}
            linhas={linhasLigados}
            vazio="Nenhum Chromebook não localizado foi ligado depois da marcação."
          />
        </section>

        <section className="mt-8">
          <h2 className="font-display text-xl font-semibold text-teal-deep">
            Localizados sem uso há mais de {LIMITE_DIAS_SEM_USO} dias ({linhasParados.length})
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Encontrados na conferência, mas sem ligar há mais de {LIMITE_DIAS_SEM_USO} dias. Os dias de janeiro
            (férias) não entram na conta.
          </p>
          <TabelaPainel
            colunas={[
              { titulo: "Patrimônio" },
              { titulo: "Escola" },
              { titulo: "Último uso" },
              { titulo: "Dias sem uso", direita: true },
            ]}
            linhas={linhasParados}
            vazio={`Nenhum Chromebook localizado está sem uso há mais de ${LIMITE_DIAS_SEM_USO} dias.`}
          />
        </section>
      </main>
    </>
  );
}
