"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { registrarSaida, type ComprovanteEmitido } from "@/app/manutencao/actions";
import type { Pessoa } from "@/lib/manutencao";
import DadosPessoa, { PESSOA_VAZIA, pessoaCompleta } from "./DadosPessoa";
import ResultadoComprovantes from "./ResultadoComprovantes";

export type ItemSaida = {
  id: number; // id do item da manutenção
  rotulo: string; // "Chromebook 130866"
  detalhe: string; // modelo, nº de série, descrição
  desde: string; // "02/12/2026 · há 3 dias"
  aguardandoTela: boolean;
};

// Saída da UTIN: marca os equipamentos da escola que estão saindo, quem retira e a assinatura.
export default function FormularioSaida({
  escolaId,
  escolaNome,
  itens,
}: {
  escolaId: number;
  escolaNome: string;
  itens: ItemSaida[];
}) {
  const router = useRouter();
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const [pessoa, setPessoa] = useState<Pessoa>(PESSOA_VAZIA);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ n: number; comprovantes: ComprovanteEmitido[] } | null>(null);
  const [salvando, iniciar] = useTransition();

  const todos = itens.length > 0 && marcados.size === itens.length;

  function alternar(id: number) {
    setMarcados((s) => {
      const novo = new Set(s);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function registrar() {
    setErro(null);
    iniciar(async () => {
      const r = await registrarSaida(escolaId, [...marcados], pessoa);
      if (r.ok) setResultado({ n: marcados.size, comprovantes: r.comprovantes });
      else setErro(r.erro);
    });
  }

  if (resultado) {
    return (
      <ResultadoComprovantes
        titulo={`Saída registrada: ${resultado.n} ${resultado.n === 1 ? "equipamento voltou" : "equipamentos voltaram"} para ${escolaNome}`}
        comprovantes={resultado.comprovantes}
        aoContinuar={() => router.push("/manutencao/saida")}
        rotuloContinuar="Registrar outra saída"
      />
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink-soft">Marque os equipamentos que estão saindo da UTIN.</p>
          <button
            type="button"
            onClick={() => setMarcados(todos ? new Set() : new Set(itens.map((i) => i.id)))}
            className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold text-teal-deep hover:bg-paper-deep"
          >
            {todos ? "Desmarcar todos" : "Marcar todos"}
          </button>
        </div>
        <ul className="mt-2 flex flex-col gap-2">
          {itens.map((i) => (
            <li key={i.id}>
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3 sm:p-4 ${
                  marcados.has(i.id) ? "border-teal bg-teal/10" : "border-line bg-white"
                }`}
              >
                <input
                  type="checkbox"
                  checked={marcados.has(i.id)}
                  onChange={() => alternar(i.id)}
                  className="mt-0.5 h-6 w-6 shrink-0 accent-teal"
                />
                <span>
                  <span className="font-mono text-base font-medium">{i.rotulo}</span>
                  {i.aguardandoTela && (
                    <span className="ml-2 rounded-full bg-amber/30 px-2 py-0.5 text-xs font-semibold">aguardando tela</span>
                  )}
                  {i.detalhe && <span className="block text-sm text-ink-soft">{i.detalhe}</span>}
                  <span className="block font-mono text-xs text-ink-soft">Com a UTIN desde {i.desde}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      {marcados.size > 0 && (
        <>
          <DadosPessoa
            titulo="Quem está retirando"
            declaracao={`Ao assinar, declaro que retirei da UTIN ${
              marcados.size === 1 ? "o equipamento marcado acima" : `os ${marcados.size} equipamentos marcados acima`
            }, pertencente${marcados.size === 1 ? "" : "s"} à unidade ${escolaNome}.`}
            valor={pessoa}
            aoMudar={setPessoa}
          />
          {erro && <p className="text-sm font-semibold text-terracotta">{erro}</p>}
          <button
            type="button"
            onClick={registrar}
            disabled={salvando || !pessoaCompleta(pessoa)}
            className="min-h-14 rounded-xl bg-teal px-6 text-lg font-semibold text-white hover:bg-teal-deep disabled:opacity-50"
          >
            {salvando ? "Registrando e enviando…" : "Registrar saída e enviar comprovante"}
          </button>
          {!pessoaCompleta(pessoa) && (
            <p className="-mt-4 text-center text-xs text-ink-soft">Preencha o nome, a matrícula e a assinatura.</p>
          )}
        </>
      )}
    </div>
  );
}
