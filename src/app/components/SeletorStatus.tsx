"use client";

import { useState, useTransition } from "react";
import {
  atualizarStatus,
  atualizarStatusTablet,
  reverterLocalizado,
  reverterLocalizadoTablet,
} from "@/app/escola/[id]/actions";
import Link from "next/link";
import { registrarFalhaAoSalvar } from "@/lib/falha-ao-salvar";
import { STATUS_COM_A_UTIN, STATUS_OPCOES, STATUS_OPCOES_TABLET } from "@/lib/status";

const COR: Record<string, string> = {
  localizado: "border-teal bg-teal/10 text-teal-deep",
  nao_localizado: "border-terracotta bg-terracotta/10 text-terracotta",
  recolhido: "border-amber bg-amber/20 text-ink",
  baixado: "border-ink-soft bg-ink-soft/10 text-ink-soft",
  com_bo: "border-ink bg-ink/10 text-ink",
  "": "border-line bg-white text-ink-soft",
};

const ACOES = {
  chromebook: { opcoes: STATUS_OPCOES, atualizar: atualizarStatus, reverter: reverterLocalizado },
  tablet: { opcoes: STATUS_OPCOES_TABLET, atualizar: atualizarStatusTablet, reverter: reverterLocalizadoTablet },
};

// Lista suspensa de status + checkbox de atalho para "localizado".
// Desmarcar o checkbox volta ao status anterior (o servidor consulta o histórico).
// `manutencao`: o aparelho está com a UTIN — status travado, só muda pela saída na tela Manutenção.
export default function SeletorStatus({
  tipo,
  id,
  statusInicial,
  manutencao = null,
}: {
  tipo: keyof typeof ACOES;
  id: number;
  statusInicial: string | null;
  manutencao?: string | null; // "desde 02/12/2026 · MAN-2026-0001 · aguardando tela"
}) {
  const { opcoes, atualizar, reverter } = ACOES[tipo];
  const [valor, setValor] = useState(statusInicial ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function aoMudar(novo: string) {
    const anterior = valor;
    setValor(novo);
    setErro(null);
    iniciar(async () => {
      try {
        await atualizar(id, novo);
      } catch (e) {
        setValor(anterior);
        setErro(registrarFalhaAoSalvar(e, "status", { tipo, id, de: anterior || null, para: novo }));
      }
    });
  }

  function aoDesmarcar() {
    setErro(null);
    iniciar(async () => {
      try {
        setValor((await reverter(id)) ?? "");
      } catch (e) {
        setErro(registrarFalhaAoSalvar(e, "reverter_localizado", { tipo, id }));
      }
    });
  }

  const localizado = valor === "localizado";
  const travado = pendente || manutencao !== null;

  return (
    <div>
      <div className="flex gap-2">
        <label
          title="Marcar como localizado"
          className={`flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 ${
            localizado ? "border-teal bg-teal/10" : "border-line bg-white"
          } ${travado ? "cursor-not-allowed opacity-60" : ""}`}
        >
          <input
            type="checkbox"
            checked={localizado}
            disabled={travado}
            onChange={(e) => (e.target.checked ? aoMudar("localizado") : aoDesmarcar())}
            aria-label="Localizado"
            className="h-6 w-6 cursor-pointer accent-teal disabled:cursor-not-allowed"
          />
        </label>
        <select
          value={valor}
          disabled={travado}
          onChange={(e) => aoMudar(e.target.value)}
          className={`min-h-12 w-full min-w-0 rounded-xl border-2 px-3 text-base font-semibold ${
            pendente ? "opacity-60" : ""
          } ${COR[valor]}`}
        >
          <option value="" disabled>
            — não conferido —
          </option>
          {opcoes.map((o) => (
            // "Com a UTIN" só pela entrada na tela Manutenção
            <option key={o.valor} value={o.valor} disabled={o.valor === STATUS_COM_A_UTIN && valor !== o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      </div>
      {manutencao && (
        <p className="mt-1 font-mono text-xs text-ink-soft">
          <Link href="/manutencao" className="font-semibold text-teal-deep hover:underline">
            Na manutenção
          </Link>{" "}
          {manutencao}
        </p>
      )}
      {pendente && <p className="mt-1 font-mono text-xs text-ink-soft">salvando…</p>}
      {erro && (
        <p role="alert" className="mt-1 text-xs font-semibold text-terracotta">
          {erro}
        </p>
      )}
    </div>
  );
}
