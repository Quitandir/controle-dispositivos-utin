"use client";

import { useMemo, useState } from "react";
import FiltroStatus from "@/app/components/FiltroStatus";
import SeletorStatus from "@/app/components/SeletorStatus";
import AvisoFoco from "@/app/components/AvisoFoco";
import { FILTRO_TODOS, passaNoFiltro, STATUS_OPCOES } from "@/lib/status";

export type ItemChromebook = {
  id: number;
  assetId: string | null;
  model: string | null;
  notes: string | null;
  status: string | null;
  atualizadoEm: string | null; // já formatada no servidor
  manutencao: string | null; // com a UTIN: "desde 02/12/2026 · MAN-2026-0001"
};

const COLUNAS = "md:grid-cols-[9rem_1fr_18rem_1fr_9rem]";

export default function ListaChromebooks({
  itens,
  focoInicial = null,
}: {
  itens: ItemChromebook[];
  focoInicial?: number | null; // id vindo da busca da home: a lista abre só com ele
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState(FILTRO_TODOS);
  const [foco, setFoco] = useState(focoInicial);
  const termo = busca.trim().toLowerCase();

  const filtrados = useMemo(
    () =>
      foco !== null
        ? itens.filter((i) => i.id === foco)
        : itens.filter((i) => (i.assetId ?? "").toLowerCase().includes(termo) && passaNoFiltro(i.status, filtro)),
    [itens, termo, filtro, foco],
  );

  return (
    <>
      {foco !== null && <AvisoFoco aoLimpar={() => setFoco(null)} />}
      <div className="sticky top-0 z-10 -mx-4 mt-6 bg-paper px-4 py-3">
        <div className="flex flex-col gap-2 md:flex-row md:gap-5">
          <input
            type="search"
            value={busca}
            onChange={(e) => {
              setFoco(null);
              setBusca(e.target.value);
            }}
            placeholder="Buscar por patrimônio"
            aria-label="Buscar por patrimônio"
            className="min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-base outline-none focus:border-teal md:max-w-sm"
          />
          <FiltroStatus
            valor={filtro}
            opcoes={STATUS_OPCOES}
            aoMudar={(v) => {
              setFoco(null);
              setFiltro(v);
            }}
          />
        </div>
        {(termo || filtro !== FILTRO_TODOS) && (
          <p className="mt-2 font-mono text-xs text-ink-soft">
            {filtrados.length} de {itens.length} encontrados
          </p>
        )}
      </div>

      <div
        className={`mt-2 hidden gap-4 px-5 font-mono text-xs uppercase tracking-widest text-ink-soft md:grid ${COLUNAS}`}
      >
        <span>Patrimônio</span>
        <span>Modelo</span>
        <span>Status</span>
        <span>Observações</span>
        <span>Última mudança</span>
      </div>

      <ul className="mt-3 flex flex-col gap-3">
        {filtrados.map((c) => (
          <li
            key={c.id}
            className={`flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 md:grid md:items-center md:gap-4 md:px-5 ${COLUNAS}`}
          >
            <div>
              <span className="font-mono text-xs uppercase text-ink-soft md:hidden">
                Patrimônio{" "}
              </span>
              <span className="font-mono text-base font-medium">
                {c.assetId || "sem patrimônio"}
              </span>
            </div>
            <div className="text-sm text-ink-soft">{c.model}</div>
            <SeletorStatus tipo="chromebook" id={c.id} statusInicial={c.status} manutencao={c.manutencao} />
            <div className="text-sm text-ink-soft">{c.notes}</div>
            <div className="font-mono text-xs text-ink-soft">
              {c.atualizadoEm ?? "—"}
            </div>
          </li>
        ))}
      </ul>

      {itens.length === 0 && (
        <p className="mt-8 text-ink-soft">Nenhum Chromebook vinculado a esta escola.</p>
      )}
      {itens.length > 0 && filtrados.length === 0 && (
        <p className="mt-8 text-ink-soft">Nenhum dispositivo encontrado com esses filtros.</p>
      )}
    </>
  );
}