"use client";

import { useMemo, useState } from "react";
import FiltroStatus from "./FiltroStatus";
import SeletorStatus from "./SeletorStatus";
import CampoObservacoes from "./CampoObservacoes";
import ReceberTablet from "./ReceberTablet";
import AvisoFoco from "./AvisoFoco";
import PainelTransferencia, { BotaoTransferir, type EscolaDestino } from "./TransferirTablet";

// Colunas da lista: 4 em telas médias (status e observações juntos), 6 em telas grandes
// (o botão de transferir na última)
const COLUNAS = "md:grid-cols-[8rem_10rem_1fr_8rem] lg:grid-cols-[8rem_10rem_16rem_1fr_8rem_2.75rem]";
import { FILTRO_TODOS, passaNoFiltro, STATUS_OPCOES_TABLET } from "@/lib/status";

export type ItemTablet = {
  id: number;
  patrimonio: string;
  imei: string | null;
  status: string | null;
  observacoes: string | null;
  atualizadoEm: string | null;
  manutencao: string | null; // com a UTIN: "desde 02/12/2026 · MAN-2026-0001"
};

export default function ListaTablets({
  escolaId,
  itens,
  imeisDuplicados,
  escolasDestino,
  focoInicial = null,
}: {
  escolaId: number;
  itens: ItemTablet[];
  imeisDuplicados: string[];
  escolasDestino: EscolaDestino[];
  focoInicial?: number | null; // id vindo da busca da home: a lista abre só com ele
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState(FILTRO_TODOS);
  const [foco, setFoco] = useState(focoInicial);
  const [transferindo, setTransferindo] = useState<number | null>(null); // tablet com o painel aberto
  const termo = busca.trim().toLowerCase();
  const duplicados = useMemo(() => new Set(imeisDuplicados), [imeisDuplicados]);

  const filtrados = useMemo(
    () =>
      foco !== null
        ? itens.filter((i) => i.id === foco)
        : itens.filter((i) => i.patrimonio.toLowerCase().includes(termo) && passaNoFiltro(i.status, filtro)),
    [itens, termo, filtro, foco],
  );

  return (
    <>
      {foco !== null && <AvisoFoco aoLimpar={() => setFoco(null)} />}
      <ReceberTablet escolaId={escolaId} />
      <div className="sticky top-0 z-10 -mx-4 mt-3 bg-paper px-4 py-3">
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
            opcoes={STATUS_OPCOES_TABLET}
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
      <div className={`mt-2 hidden gap-4 px-5 font-mono text-xs uppercase tracking-widest text-ink-soft md:grid ${COLUNAS}`}>
        <span>Patrimônio</span>
        <span>IMEI</span>
        <span className="lg:hidden">Status e observações</span>
        <span className="hidden lg:block">Status</span>
        <span className="hidden lg:block">Observações</span>
        <span>Última mudança</span>
        <span className="hidden lg:block" />
      </div>
      <ul className="mt-3 flex flex-col gap-3">
        {filtrados.map((t) => {
          const imeiDuplicado = t.imei ? duplicados.has(t.imei) : false;
          const transferindoEste = transferindo === t.id;
          return (
            <li
              key={t.id}
              className={`flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 md:grid md:items-start md:gap-4 md:px-5 ${COLUNAS}`}
            >
              <div>
                <span className="font-mono text-xs uppercase text-ink-soft md:hidden">Patrimônio </span>
                <span className="font-mono text-base font-medium">{t.patrimonio}</span>
              </div>
              <div>
                <span className="font-mono text-xs uppercase text-ink-soft md:hidden">IMEI </span>
                <span
                  className={`font-mono text-sm ${imeiDuplicado ? "rounded bg-terracotta/15 px-1.5 py-0.5 font-semibold text-terracotta" : "text-ink-soft"
                    }`}
                >
                  {t.imei || "—"}
                  {imeiDuplicado && " ⚠"}
                </span>
                {imeiDuplicado && (
                  <p className="mt-0.5 text-xs text-terracotta">IMEI repetido em outro tablet</p>
                )}
              </div>
              {/* Até telas médias: status e, embaixo, observações + botão de transferir lado a lado.
                  Em telas grandes (lg:contents), cada um vira uma coluna, e o botão vai para a última. */}
              <div className="flex flex-col gap-2 lg:contents">
                <SeletorStatus tipo="tablet" id={t.id} statusInicial={t.status} manutencao={t.manutencao} />
                <div className="flex items-start gap-2 lg:contents">
                  <div className="min-w-0 flex-1 pt-2.5 lg:pt-0">
                    <CampoObservacoes tabletId={t.id} historico={t.observacoes} />
                  </div>
                  <BotaoTransferir
                    aberto={transferindoEste}
                    aoClicar={() => setTransferindo(transferindoEste ? null : t.id)}
                    className="lg:order-last"
                  />
                </div>
              </div>
              <div className="font-mono text-xs text-ink-soft">{t.atualizadoEm ?? "—"}</div>
              {transferindoEste && (
                <PainelTransferencia
                  tabletId={t.id}
                  patrimonio={t.patrimonio}
                  escolaAtualId={escolaId}
                  escolas={escolasDestino}
                  aoFechar={() => setTransferindo(null)}
                  className="md:col-span-full lg:order-last"
                />
              )}
            </li>
          );
        })}
      </ul>

      {itens.length === 0 && <p className="mt-8 text-ink-soft">Nenhum tablet vinculado a esta escola.</p>}
      {itens.length > 0 && filtrados.length === 0 && (
        <p className="mt-8 text-ink-soft">Nenhum dispositivo encontrado com esses filtros.</p>
      )}
    </>
  );
}