"use client";

import { useState, useTransition, type FormEvent } from "react";
import { buscarAparelho, identificarItem, type AparelhoEncontrado } from "@/app/manutencao/actions";
import type { TipoAparelho } from "@/lib/manutencao";

const rotulo = (a: AparelhoEncontrado) =>
  `${a.tipo === "chromebook" ? "Chromebook" : "Tablet"} ${a.patrimonio ?? `sem patrimônio · ${a.identificacao ?? "—"}`}`;

// Liga um aparelho que entrou sem identificação ao patrimônio, depois do reparo: busca pelo
// patrimônio, nº de série ou IMEI que apareceu no sistema e confirma.
export default function IdentificarItem({ itemId, tipo }: { itemId: number; tipo: TipoAparelho }) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const [opcoes, setOpcoes] = useState<AparelhoEncontrado[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function buscar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setOpcoes([]);
    iniciar(async () => {
      const r = await buscarAparelho(termo);
      if (!r.ok) return setErro(r.erro);
      // só aparelhos do mesmo tipo do item; "já está com a UTIN" etc. aparecem como problema
      const doTipo = r.aparelhos.filter((a) => a.tipo === tipo);
      if (doTipo.length === 0) {
        setErro(`Nenhum ${tipo === "chromebook" ? "Chromebook" : "tablet"} com esse número (o item foi registrado como ${tipo === "chromebook" ? "Chromebook" : "tablet"}).`);
      } else setOpcoes(doTipo);
    });
  }

  function confirmar(a: AparelhoEncontrado) {
    setErro(null);
    iniciar(async () => {
      const r = await identificarItem(itemId, a.tipo, a.id);
      if (!r.ok) return setErro(r.erro);
      setFeito(`Identificado como ${r.rotulo}.${r.aviso ? ` ${r.aviso}` : ""}`);
      setOpcoes([]);
    });
  }

  if (feito) return <p className="text-sm font-semibold text-teal-deep">{feito}</p>;

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="min-h-11 shrink-0 rounded-xl border-2 border-amber bg-amber/15 px-4 text-sm font-semibold hover:bg-amber/30"
      >
        Identificar
      </button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2 sm:max-w-md">
      <form onSubmit={buscar} className="flex gap-2">
        <input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder={tipo === "chromebook" ? "Patrimônio ou nº de série" : "Patrimônio ou IMEI"}
          aria-label="Patrimônio do aparelho"
          autoComplete="off"
          autoFocus
          className="min-h-11 w-full rounded-xl border-2 border-line bg-white px-3 text-base outline-none focus:border-teal"
        />
        <button
          type="submit"
          disabled={pendente || !termo.trim()}
          className="min-h-11 shrink-0 rounded-xl bg-teal px-4 font-semibold text-white hover:bg-teal-deep disabled:opacity-50"
        >
          {pendente ? "…" : "Buscar"}
        </button>
        <button
          type="button"
          onClick={() => {
            setAberto(false);
            setOpcoes([]);
            setErro(null);
          }}
          aria-label="Cancelar"
          title="Cancelar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line text-ink-soft hover:bg-paper-deep"
        >
          ✕
        </button>
      </form>
      {opcoes.map((a) => (
        <div key={`${a.tipo}-${a.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper-deep p-3 text-sm">
          <span>
            <span className="font-semibold">{rotulo(a)}</span>
            {a.modelo && <> · {a.modelo}</>} · {a.escolaNome ?? "sem escola"}
            {a.problema && <span className="block text-terracotta">{a.problema}</span>}
          </span>
          <button
            type="button"
            disabled={pendente || !!a.problema}
            onClick={() => confirmar(a)}
            className="min-h-11 rounded-xl bg-teal px-4 font-semibold text-white hover:bg-teal-deep disabled:opacity-50"
          >
            É este
          </button>
        </div>
      ))}
      {erro && <p className="text-sm font-semibold text-terracotta">{erro}</p>}
    </div>
  );
}
