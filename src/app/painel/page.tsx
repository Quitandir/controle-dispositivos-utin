import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db/index";
import { chromebooks } from "@/db/schema";
import { LIMITE_DIAS_SEM_USO } from "@/lib/painel";
import { rotuloStatus } from "@/lib/relatorio";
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
const linkAparelho = (escolaId: number, id: number) => `/escola/${escolaId}?aba=chromebooks&foco=${id}`;

// Uma aba por caso, cada uma com a sua tabela (sem rolar a primeira para chegar à segunda).
// A aba fica no endereço: /painel?aba=parados
const ABAS = ["ligados", "parados"] as const;
type Aba = (typeof ABAS)[number];

export default async function PaginaPainel({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const pedida = (await searchParams).aba;
  const aba: Aba = ABAS.find((a) => a === pedida) ?? "ligados";

  // as duas consultas sempre: as abas mostram a contagem de cada caso
  const [ligados, parados, [ultimaLeitura]] = await Promise.all([
    naoLocalizadosLigados(),
    chromebooksParados(),
    db.select({ em: sql<Date | null>`max(${chromebooks.lastSyncedAt})` }).from(chromebooks),
  ]);

  const rotulos: Record<Aba, string> = {
    ligados: `Não localizados ligados (${ligados.length})`,
    parados: `Sem uso há mais de ${LIMITE_DIAS_SEM_USO} dias (${parados.length})`,
  };

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="font-display text-2xl font-semibold text-teal-deep sm:text-4xl">Painel</h1>
        <p className="mt-2 text-ink-soft">
          Uso dos Chromebooks das EMEFs, segundo a última vez que cada um se conectou ao Google (só acontece com o
          aparelho ligado e na internet).
        </p>
        {ultimaLeitura?.em && (
          <p className="mt-1 font-mono text-xs text-ink-soft">
            Dados do Admin Console lidos em {fmtDataHora.format(new Date(ultimaLeitura.em))}
          </p>
        )}

        <nav className="mt-6 inline-flex flex-wrap rounded-full border border-line bg-white p-1">
          {ABAS.map((a) => (
            <Link
              key={a}
              href={a === "ligados" ? "/painel" : `/painel?aba=${a}`}
              aria-current={a === aba ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ${
                a === aba ? "bg-teal text-white" : "text-ink-soft"
              }`}
            >
              {rotulos[a]}
            </Link>
          ))}
        </nav>

        {aba === "ligados" ? (
          <section className="mt-6">
            <p className="text-sm text-ink-soft">
              Marcados como não localizados na conferência, mas que se conectaram ao Google depois disso: estão em
              uso em algum lugar. Para saber quem fez login, veja os eventos do dispositivo no Admin Console.
            </p>
            <TabelaPainel
              colunas={[
                { titulo: "Patrimônio" },
                { titulo: "Escola" },
                { titulo: "Marcado não localizado" },
                { titulo: "Ligado por último" },
              ]}
              linhas={[...ligados]
                .sort((a, b) => b.ultimoUso.getTime() - a.ultimoUso.getTime())
                .map(
                  (c): LinhaPainel => ({
                    chave: String(c.id),
                    href: linkAparelho(c.escolaId, c.id),
                    celulas: [
                      { texto: identificacao(c.patrimonio, c.serie), sub: c.modelo },
                      { texto: c.escola },
                      { texto: fmtData.format(c.marcadoEm), sub: c.marcadoPor },
                      { texto: fmtDataHora.format(c.ultimoUso) },
                    ],
                  }),
                )}
              vazio="Nenhum Chromebook não localizado foi ligado depois da marcação."
            />
          </section>
        ) : (
          <section className="mt-6">
            <p className="text-sm text-ink-soft">
              Chromebooks sem ligar há mais de {LIMITE_DIAS_SEM_USO} dias, com o status registrado na conferência.
              Os dias de janeiro (férias) não entram na conta. Para ver um status só, digite-o na busca (ex.: “Com a
              UTIN”).
            </p>
            <TabelaPainel
              colunas={[
                { titulo: "Patrimônio" },
                { titulo: "Escola" },
                { titulo: "Status" },
                { titulo: "Último uso" },
                { titulo: "Dias sem uso", direita: true },
              ]}
              linhas={[...parados]
                // por escola; dentro dela, os parados há mais tempo primeiro (nunca sincronizou no topo)
                .sort((a, b) => porNome(a.escola, b.escola) || (b.dias ?? Infinity) - (a.dias ?? Infinity))
                .map(
                  (c): LinhaPainel => ({
                    chave: String(c.id),
                    href: linkAparelho(c.escolaId, c.id),
                    celulas: [
                      { texto: identificacao(c.patrimonio, c.serie), sub: c.modelo },
                      { texto: c.escola },
                      {
                        texto: c.status ? rotuloStatus("chromebook", c.status) : "Não conferido",
                        sub: c.aguardandoTela ? "aguardando tela" : null,
                      },
                      { texto: c.ultimoUso ? fmtData.format(c.ultimoUso) : "Nunca ligou" },
                      { texto: c.dias === null ? "—" : String(c.dias) },
                    ],
                  }),
                )}
              vazio={`Nenhum Chromebook está sem uso há mais de ${LIMITE_DIAS_SEM_USO} dias.`}
            />
          </section>
        )}
      </main>
    </>
  );
}
