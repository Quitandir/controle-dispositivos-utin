import Link from "next/link";
import { db } from "@/db/index";
import { escolas } from "@/db/schema";
import { apresentarItem, itensAbertos } from "@/lib/manutencao-dados";
import { hojeBrasilia } from "@/lib/relatorio";
import Header from "../components/Header";
import NavManutencao from "../components/manutencao/NavManutencao";
import ListaManutencao from "../components/manutencao/ListaManutencao";

export const dynamic = "force-dynamic";

export default async function PaginaManutencao() {
  const [abertos, todasEscolas] = await Promise.all([
    itensAbertos(),
    db.select({ id: escolas.id, nome: escolas.nome }).from(escolas),
  ]);
  const nomeEscola = new Map(todasEscolas.map((e) => [e.id, e.nome]));
  const hoje = hojeBrasilia();
  const aguardandoTela = abertos.filter((i) => i.aguardandoTela).length;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <NavManutencao ativa="lista" titulo="Equipamentos com a UTIN" />
        <p className="mt-4 font-mono text-xs text-ink-soft">
          {abertos.length} {abertos.length === 1 ? "equipamento" : "equipamentos"} com a UTIN
          {aguardandoTela > 0 && <> · {aguardandoTela} aguardando tela</>}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/manutencao/entrada"
            className="flex min-h-12 items-center rounded-xl bg-teal px-5 font-semibold text-white hover:bg-teal-deep"
          >
            + Registrar entrada
          </Link>
          <Link
            href="/manutencao/saida"
            className="flex min-h-12 items-center rounded-xl border-2 border-line bg-white px-5 font-semibold text-teal-deep hover:border-teal"
          >
            Registrar saída
          </Link>
        </div>
        <ListaManutencao
          linhas={abertos.map((i) => {
            const a = apresentarItem(i, hoje);
            return {
              id: i.id,
              tipo: i.tipo,
              rotulo: a.rotulo,
              patrimonio: i.patrimonio,
              identificacao: i.identificacao,
              detalhe: a.detalhe,
              desde: a.desde,
              dias: a.dias,
              codigoEntrada: i.codigoEntrada,
              aguardandoTela: i.aguardandoTela,
              escolaId: i.escolaId,
              escolaNome: (i.escolaId !== null && nomeEscola.get(i.escolaId)) || "Sem escola",
              escolaHref: i.escolaId !== null ? `/escola/${i.escolaId}` : null,
              // abre a lista da escola só com este aparelho, como a busca da home
              href:
                i.escolaId !== null && i.aparelhoId !== null
                  ? `/escola/${i.escolaId}?aba=${i.tipo}s&foco=${i.aparelhoId}`
                  : null,
              semIdentificacao: i.semIdentificacao,
              codigoProvisorio: i.codigoProvisorio,
            };
          })}
        />
      </main>
    </>
  );
}
