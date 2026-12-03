"use client";

import { useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import {
  buscarAparelho,
  registrarEntrada,
  type AparelhoEncontrado,
  type ComprovanteEmitido,
} from "@/app/manutencao/actions";
import { LIMITE_DESCRICAO, type Pessoa } from "@/lib/manutencao";
import DadosPessoa, { PESSOA_VAZIA, pessoaCompleta } from "./DadosPessoa";
import ResultadoComprovantes from "./ResultadoComprovantes";

type ItemNaLista = AparelhoEncontrado & { descricao: string; aguardandoTela: boolean };

const chave = (a: { tipo: string; id: number }) => `${a.tipo}-${a.id}`;
const rotuloTipo = (t: string) => (t === "chromebook" ? "Chromebook" : "Tablet");
const rotuloAparelho = (a: AparelhoEncontrado) =>
  `${rotuloTipo(a.tipo)} ${a.patrimonio ?? `sem patrimônio · nº de série ${a.identificacao ?? "—"}`}`;

// Entrada na UTIN: os patrimônios um a um, depois quem entregou e a assinatura.
// "Registrar outra entrada" troca o `key` e recria o formulário do zero (o quadro da assinatura junto).
export default function EntradaNaUtin() {
  const [n, setN] = useState(0);
  return <FormularioEntrada key={n} aoNovaEntrada={() => setN((x) => x + 1)} />;
}

function FormularioEntrada({ aoNovaEntrada }: { aoNovaEntrada: () => void }) {
  const [termo, setTermo] = useState("");
  const [opcoes, setOpcoes] = useState<AparelhoEncontrado[]>([]); // busca com mais de um resultado
  const [erroBusca, setErroBusca] = useState<string | null>(null);
  const [itens, setItens] = useState<ItemNaLista[]>([]);
  const [pessoa, setPessoa] = useState<Pessoa>(PESSOA_VAZIA);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ComprovanteEmitido[] | null>(null);
  const [buscando, iniciarBusca] = useTransition();
  const [salvando, iniciarSalvar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);

  const escolas = useMemo(() => {
    const grupos = new Map<string, ItemNaLista[]>();
    for (const i of itens) {
      const nome = i.escolaNome ?? "—";
      grupos.set(nome, [...(grupos.get(nome) ?? []), i]);
    }
    return [...grupos.entries()];
  }, [itens]);

  function adicionar(a: AparelhoEncontrado) {
    if (a.problema) {
      setErroBusca(`${rotuloAparelho(a)}: ${a.problema}`);
      return;
    }
    if (itens.some((i) => chave(i) === chave(a))) {
      setErroBusca(`${rotuloAparelho(a)} já está na lista.`);
      return;
    }
    setItens((l) => [...l, { ...a, descricao: "", aguardandoTela: false }]);
    setOpcoes([]);
    setErroBusca(null);
    setTermo("");
    campo.current?.focus();
  }

  function buscar(e: FormEvent) {
    e.preventDefault();
    setErroBusca(null);
    setOpcoes([]);
    iniciarBusca(async () => {
      const r = await buscarAparelho(termo);
      if (!r.ok) setErroBusca(r.erro);
      else if (r.aparelhos.length === 1) adicionar(r.aparelhos[0]);
      else setOpcoes(r.aparelhos);
    });
  }

  function alterar(k: string, mudanca: Partial<ItemNaLista>) {
    setItens((l) => l.map((i) => (chave(i) === k ? { ...i, ...mudanca } : i)));
  }

  function registrar() {
    setErro(null);
    iniciarSalvar(async () => {
      const r = await registrarEntrada(
        itens.map((i) => ({ tipo: i.tipo, id: i.id, descricao: i.descricao, aguardandoTela: i.aguardandoTela })),
        pessoa,
      );
      if (r.ok) setResultado(r.comprovantes);
      else setErro(r.erro);
    });
  }

  if (resultado) {
    return (
      <ResultadoComprovantes
        titulo={`Entrada registrada: ${itens.length} ${itens.length === 1 ? "equipamento" : "equipamentos"} com a UTIN`}
        comprovantes={resultado}
        aoContinuar={aoNovaEntrada}
        rotuloContinuar="Registrar outra entrada"
      />
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      <section>
        <form onSubmit={buscar} className="flex flex-col gap-2 sm:flex-row">
          <input
            ref={campo}
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Patrimônio ou nº de série"
            aria-label="Patrimônio ou número de série"
            autoComplete="off"
            className="min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-base outline-none focus:border-teal sm:max-w-sm"
          />
          <button
            type="submit"
            disabled={buscando || !termo.trim()}
            className="min-h-12 rounded-xl bg-teal px-5 font-semibold text-white hover:bg-teal-deep disabled:opacity-50"
          >
            {buscando ? "Buscando…" : "Adicionar"}
          </button>
        </form>
        {erroBusca && <p className="mt-2 text-sm font-semibold text-terracotta">{erroBusca}</p>}
        {opcoes.length > 0 && (
          <div className="mt-3 rounded-2xl border-2 border-amber bg-amber/10 p-3">
            <p className="text-sm font-semibold">Mais de um equipamento com esse número. Escolha:</p>
            <ul className="mt-2 flex flex-col gap-2">
              {opcoes.map((a) => (
                <li key={chave(a)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 text-sm">
                  <span>
                    <span className="font-semibold">{rotuloAparelho(a)}</span>
                    {a.modelo && <> · {a.modelo}</>} · {a.escolaNome ?? "sem escola"}
                    {a.problema && <span className="block text-terracotta">{a.problema}</span>}
                  </span>
                  <button
                    type="button"
                    disabled={!!a.problema}
                    onClick={() => adicionar(a)}
                    className="min-h-11 rounded-xl border border-line px-4 font-semibold text-teal-deep hover:bg-paper-deep disabled:opacity-50"
                  >
                    Adicionar
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {itens.length > 0 && (
        <section className="flex flex-col gap-4">
          {escolas.length > 1 && (
            <p className="rounded-xl bg-amber/15 p-3 text-sm">
              Os equipamentos são de {escolas.length} escolas. Uma assinatura vale para todos, e cada escola recebe o seu
              comprovante.
            </p>
          )}
          {escolas.map(([escola, lista]) => (
            <div key={escola}>
              <h2 className="font-display text-lg font-semibold text-teal-deep">
                {escola} <span className="font-mono text-xs font-normal text-ink-soft">· {lista.length}</span>
              </h2>
              <ul className="mt-2 flex flex-col gap-2">
                {lista.map((i) => (
                  <li key={chave(i)} className="rounded-2xl border border-line bg-white p-3 sm:p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p>
                        <span className="font-mono text-base font-medium">{rotuloAparelho(i)}</span>
                        <span className="block text-sm text-ink-soft">
                          {[i.modelo, i.tipo === "chromebook" ? i.identificacao : i.identificacao && `IMEI ${i.identificacao}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setItens((l) => l.filter((x) => chave(x) !== chave(i)))}
                        aria-label={`Tirar ${rotuloAparelho(i)} da lista`}
                        title="Tirar da lista"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line text-lg text-ink-soft hover:bg-paper-deep"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        value={i.descricao}
                        maxLength={LIMITE_DESCRICAO}
                        onChange={(e) => alterar(chave(i), { descricao: e.target.value })}
                        placeholder="Defeito ou motivo (opcional)"
                        aria-label="Defeito ou motivo"
                        className="min-h-11 w-full rounded-xl border-2 border-line px-3 text-base outline-none focus:border-teal"
                      />
                      {i.tipo === "chromebook" && (
                        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border-2 border-line px-3 text-sm font-semibold">
                          <input
                            type="checkbox"
                            checked={i.aguardandoTela}
                            onChange={(e) => alterar(chave(i), { aguardandoTela: e.target.checked })}
                            className="h-5 w-5 accent-teal"
                          />
                          Aguardando tela
                        </label>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {itens.length > 0 && (
        <>
          <DadosPessoa
            titulo="Quem está entregando"
            declaracao={`Ao assinar, declaro que entreguei à UTIN ${
              itens.length === 1 ? "o equipamento listado acima" : `os ${itens.length} equipamentos listados acima`
            }, para manutenção.`}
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
            {salvando ? "Registrando e enviando…" : "Registrar entrada e enviar comprovante"}
          </button>
          {!pessoaCompleta(pessoa) && (
            <p className="-mt-4 text-center text-xs text-ink-soft">Preencha o nome, a matrícula e a assinatura.</p>
          )}
        </>
      )}
    </div>
  );
}
