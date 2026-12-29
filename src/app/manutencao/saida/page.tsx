import Link from "next/link";
import { asc, inArray } from "drizzle-orm";
import { db } from "@/db/index";
import { escolas } from "@/db/schema";
import { apresentarItem, itensAbertos } from "@/lib/manutencao-dados";
import { hojeBrasilia } from "@/lib/relatorio";
import Header from "../../components/Header";
import NavManutencao from "../../components/manutencao/NavManutencao";
import FormularioSaida from "../../components/manutencao/FormularioSaida";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Saída: primeiro a escola (só as que têm equipamentos com a UTIN), depois os equipamentos.
export default async function PaginaSaida({ searchParams }: { searchParams: Promise<{ escola?: string }> }) {
  const { escola } = await searchParams;
  const escolaId = escola && /^\d+$/.test(escola) ? Number(escola) : null;

  // sem identificação não sai (combinado em 16/12/2026): fica fora da saída até ser identificado
  const todosAbertos = await itensAbertos();
  const abertos = todosAbertos.filter((i) => !i.semIdentificacao);
  const semIdentificacao = todosAbertos.length - abertos.length;
  const contagem = new Map<number, number>();
  for (const i of abertos) if (i.escolaId !== null) contagem.set(i.escolaId, (contagem.get(i.escolaId) ?? 0) + 1);
  const listaEscolas = contagem.size
    ? await db
        .select({ id: escolas.id, nome: escolas.nome })
        .from(escolas)
        .where(inArray(escolas.id, [...contagem.keys()]))
        .orderBy(asc(escolas.nome))
    : [];
  const escolhida = listaEscolas.find((e) => e.id === escolaId) ?? null;
  const hoje = hojeBrasilia();

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <NavManutencao ativa="saida" titulo="Registrar saída" />

        {escolhida ? (
          <>
            <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-teal-deep">{escolhida.nome}</h2>
              <Link href="/manutencao/saida" className="text-sm font-semibold text-teal-deep hover:underline">
                ← Trocar de escola
              </Link>
            </div>
            <FormularioSaida
              escolaId={escolhida.id}
              escolaNome={escolhida.nome}
              itens={abertos
                .filter((i) => i.escolaId === escolhida.id)
                .map((i) => {
                  const a = apresentarItem(i, hoje);
                  return { id: i.id, rotulo: a.rotulo, detalhe: a.detalhe, desde: a.desde, aguardandoTela: i.aguardandoTela };
                })}
            />
          </>
        ) : (
          <>
            <p className="mt-4 max-w-2xl text-sm text-ink-soft">
              Escolha a escola em que os equipamentos estão registrados. É ela que recebe o comprovante, mesmo que quem
              retire seja de outra unidade.
            </p>
            {semIdentificacao > 0 && (
              <p className="mt-2 max-w-2xl text-sm text-ink-soft">
                {semIdentificacao === 1
                  ? "1 equipamento sem identificação não aparece aqui"
                  : `${semIdentificacao} equipamentos sem identificação não aparecem aqui`}
                : identifique-os antes, na{" "}
                <Link href="/manutencao" className="font-semibold text-teal-deep hover:underline">
                  lista da manutenção
                </Link>
                .
              </p>
            )}
            {escolaId !== null && (
              <p className="mt-3 text-sm font-semibold text-terracotta">Essa escola não tem equipamentos com a UTIN.</p>
            )}
            {listaEscolas.length === 0 ? (
              <p className="mt-8 text-ink-soft">Nenhum equipamento com a UTIN no momento.</p>
            ) : (
              <ul className="mt-6 flex flex-col gap-2">
                {listaEscolas.map((e) => (
                  <li key={e.id}>
                    <Link
                      href={`/manutencao/saida?escola=${e.id}`}
                      className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border-2 border-line bg-white px-4 font-semibold text-teal-deep hover:border-teal"
                    >
                      <span>{e.nome}</span>
                      <span className="shrink-0 font-mono text-sm font-normal text-ink-soft">
                        {contagem.get(e.id)} {contagem.get(e.id) === 1 ? "equipamento" : "equipamentos"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </>
  );
}
