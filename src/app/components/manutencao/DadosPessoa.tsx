"use client";

import CampoAssinatura from "./CampoAssinatura";
import { LIMITE_MATRICULA, LIMITE_NOME, type Pessoa } from "@/lib/manutencao";

export const PESSOA_VAZIA: Pessoa = { nome: "", matricula: "", assinatura: "" };

export const pessoaCompleta = (p: Pessoa) => !!(p.nome.trim() && p.matricula.trim() && p.assinatura);

// Quem entrega ou retira os equipamentos: nome, matrícula e assinatura no tablet.
export default function DadosPessoa({
  titulo,
  declaracao,
  valor,
  aoMudar,
}: {
  titulo: string; // "Quem está entregando"
  declaracao: string; // o que a pessoa declara ao assinar
  valor: Pessoa;
  aoMudar: (p: Pessoa) => void;
}) {
  const campo =
    "min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-base outline-none focus:border-teal";
  return (
    <fieldset className="rounded-2xl border-2 border-line bg-white p-4 sm:p-5">
      <legend className="px-1 font-display text-lg font-semibold text-teal-deep">{titulo}</legend>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <label className="block">
          <span className="font-mono text-xs uppercase tracking-widest text-ink-soft">Nome completo</span>
          <input
            value={valor.nome}
            maxLength={LIMITE_NOME}
            autoComplete="off"
            onChange={(e) => aoMudar({ ...valor, nome: e.target.value })}
            className={`mt-1 ${campo}`}
          />
        </label>
        <label className="block">
          <span className="font-mono text-xs uppercase tracking-widest text-ink-soft">Matrícula</span>
          <input
            value={valor.matricula}
            maxLength={LIMITE_MATRICULA}
            autoComplete="off"
            inputMode="numeric"
            onChange={(e) => aoMudar({ ...valor, matricula: e.target.value })}
            className={`mt-1 ${campo}`}
          />
        </label>
      </div>
      <p className="mt-4 text-sm">{declaracao}</p>
      <div className="mt-2">
        <CampoAssinatura aoMudar={(assinatura) => aoMudar({ ...valor, assinatura })} />
      </div>
    </fieldset>
  );
}
