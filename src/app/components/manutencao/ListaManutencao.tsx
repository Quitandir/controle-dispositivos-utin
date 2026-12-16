"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { marcarAguardandoTela } from "@/app/manutencao/actions";
import IdentificarItem from "./IdentificarItem";

export type LinhaManutencao = {
  id: number;
  tipo: "chromebook" | "tablet";
  rotulo: string;
  patrimonio: string | null;
  identificacao: string | null;
  detalhe: string;
  desde: string;
  dias: number;
  codigoEntrada: string | null; // null = veio da migração, sem comprovante
  aguardandoTela: boolean;
  escolaId: number | null;
  escolaNome: string;
  escolaHref: string | null;
  href: string | null; // o aparelho na lista da escola
  semIdentificacao: boolean; // entrou sem patrimônio: escola = a de quem entregou; não pode sair
  codigoProvisorio: string | null; // "SI-0007"
};

const FILTROS = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "tela", rotulo: "Aguardando tela" },
  { valor: "outros", rotulo: "Outras manutenções" },
  { valor: "sem", rotulo: "Sem identificação" },
] as const;

function passaNoFiltro(l: LinhaManutencao, filtro: (typeof FILTROS)[number]["valor"]) {
  if (filtro === "todos") return true;
  if (filtro === "sem") return l.semIdentificacao;
  return (filtro === "tela") === l.aguardandoTela;
}

function MarcaTela({ id, inicial }: { id: number; inicial: boolean }) {
  const [valor, setValor] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div>
      <label
        className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 text-sm font-semibold ${
          valor ? "border-amber bg-amber/20" : "border-line bg-white text-ink-soft"
        } ${pendente ? "opacity-60" : ""}`}
      >
        <input
          type="checkbox"
          checked={valor}
          disabled={pendente}
          onChange={(e) => {
            const novo = e.target.checked;
            setValor(novo);
            setErro(null);
            iniciar(async () => {
              const r = await marcarAguardandoTela(id, novo);
              if (!r.ok) {
                setValor(!novo);
                setErro(r.erro);
              }
            });
          }}
          className="h-5 w-5 accent-teal"
        />
        Aguardando tela
      </label>
      {erro && <p className="mt-1 text-xs font-semibold text-terracotta">{erro}</p>}
    </div>
  );
}

// Equipamentos com a UTIN agora, agrupados pela escola de registro.
export default function ListaManutencao({ linhas }: { linhas: LinhaManutencao[] }) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["valor"]>("todos");
  const termo = busca.trim().toLowerCase();

  const grupos = useMemo(() => {
    const filtradas = linhas.filter(
      (l) =>
        passaNoFiltro(l, filtro) &&
        (!termo ||
          [l.patrimonio, l.identificacao, l.escolaNome, l.codigoProvisorio, l.detalhe].some((v) =>
            (v ?? "").toLowerCase().includes(termo),
          )),
    );
    const mapa = new Map<string, LinhaManutencao[]>();
    for (const l of filtradas) mapa.set(l.escolaNome, [...(mapa.get(l.escolaNome) ?? []), l]);
    return [...mapa.entries()].sort(([a], [b]) => a.localeCompare(b, "pt-BR"));
  }, [linhas, filtro, termo]);
  const total = grupos.reduce((n, [, l]) => n + l.length, 0);

  return (
    <>
      <div className="sticky top-0 z-10 -mx-4 mt-6 bg-paper px-4 py-3">
        <div className="flex flex-col gap-2 md:flex-row md:gap-5">
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por patrimônio, nº de série ou escola"
            aria-label="Buscar por patrimônio, número de série ou escola"
            className="min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-base outline-none focus:border-teal md:max-w-md"
          />
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as typeof filtro)}
            aria-label="Filtrar"
            className="min-h-12 rounded-xl border-2 border-line bg-white px-3 text-base font-semibold"
          >
            {FILTROS.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.rotulo}
              </option>
            ))}
          </select>
        </div>
        {(termo || filtro !== "todos") && (
          <p className="mt-2 font-mono text-xs text-ink-soft">
            {total} de {linhas.length} encontrados
          </p>
        )}
      </div>

      {linhas.length === 0 && <p className="mt-8 text-ink-soft">Nenhum equipamento com a UTIN no momento.</p>}
      {linhas.length > 0 && total === 0 && <p className="mt-8 text-ink-soft">Nenhum equipamento com esses filtros.</p>}

      <div className="mt-3 flex flex-col gap-6">
        {grupos.map(([escola, lista]) => (
          <section key={escola}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-teal-deep">
                {lista[0].escolaHref ? (
                  <Link href={lista[0].escolaHref} className="hover:underline">
                    {escola}
                  </Link>
                ) : (
                  escola
                )}{" "}
                <span className="font-mono text-xs font-normal text-ink-soft">· {lista.length}</span>
              </h2>
              {lista[0].escolaId !== null && lista.some((l) => !l.semIdentificacao) && (
                <Link
                  href={`/manutencao/saida?escola=${lista[0].escolaId}`}
                  className="text-sm font-semibold text-teal-deep hover:underline"
                >
                  Registrar saída →
                </Link>
              )}
            </div>
            <ul className="mt-2 flex flex-col gap-2">
              {lista.map((l) => (
                <li
                  key={l.id}
                  className={`flex flex-col gap-2 rounded-2xl border bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4 ${
                    l.semIdentificacao ? "border-amber" : "border-line"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-mono text-base font-medium">
                      {l.href ? (
                        <Link href={l.href} className="hover:underline">
                          {l.rotulo}
                        </Link>
                      ) : (
                        l.rotulo
                      )}
                    </p>
                    {l.detalhe && <p className="text-sm text-ink-soft">{l.detalhe}</p>}
                    <p className="font-mono text-xs text-ink-soft">
                      Desde {l.desde}
                      {l.dias >= 30 && <span className="font-semibold text-terracotta"> · parado há mais de 30 dias</span>}
                      {" · "}
                      {l.codigoEntrada ?? "entrada anterior ao sistema"}
                    </p>
                    {l.semIdentificacao && (
                      <p className="text-xs font-semibold text-ink">
                        Sem identificação: escola de quem entregou. Identifique para poder registrar a saída.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 sm:items-end">
                    {l.semIdentificacao && <IdentificarItem itemId={l.id} tipo={l.tipo} />}
                    {l.tipo === "chromebook" && <MarcaTela id={l.id} inicial={l.aguardandoTela} />}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
