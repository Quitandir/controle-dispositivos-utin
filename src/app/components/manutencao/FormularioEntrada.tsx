"use client";

import { useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import {
  buscarAparelho,
  registrarEntrada,
  type AparelhoEncontrado,
  type ComprovanteEmitido,
} from "@/app/manutencao/actions";
import { LIMITE_DESCRICAO, type Pessoa, type TipoAparelho } from "@/lib/manutencao";
import DadosPessoa, { PESSOA_VAZIA, pessoaCompleta } from "./DadosPessoa";
import ResultadoComprovantes from "./ResultadoComprovantes";

export type EscolaOpcao = { id: number; nome: string };

// Item da lista da entrada. `id` null: aparelho sem identificação (sem etiqueta nem nº legível),
// ligado à escola escolhida à mão (a de quem entregou).
type ItemNaLista = {
  chave: string;
  tipo: TipoAparelho;
  id: number | null;
  patrimonio: string | null;
  identificacao: string | null;
  modelo: string | null;
  escolaId: number | null;
  escolaNome: string | null;
  descricao: string;
  aguardandoTela: boolean;
};

const chave = (a: { tipo: string; id: number }) => `${a.tipo}-${a.id}`;
const rotuloTipo = (t: string) => (t === "chromebook" ? "Chromebook" : "Tablet");
const rotuloAparelho = (a: Pick<ItemNaLista, "tipo" | "id" | "patrimonio" | "identificacao">) =>
  a.id === null
    ? `${rotuloTipo(a.tipo)} sem identificação`
    : `${rotuloTipo(a.tipo)} ${
        a.patrimonio ?? `sem patrimônio · ${a.tipo === "chromebook" ? "nº de série" : "IMEI"} ${a.identificacao ?? "—"}`
      }`;

// Entrada na UTIN: os patrimônios um a um, depois quem entregou e a assinatura.
// "Registrar outra entrada" troca o `key` e recria o formulário do zero (o quadro da assinatura junto).
export default function EntradaNaUtin({ escolas }: { escolas: EscolaOpcao[] }) {
  const [n, setN] = useState(0);
  return <FormularioEntrada key={n} escolas={escolas} aoNovaEntrada={() => setN((x) => x + 1)} />;
}

function FormularioEntrada({ escolas: listaEscolas, aoNovaEntrada }: { escolas: EscolaOpcao[]; aoNovaEntrada: () => void }) {
  const [termo, setTermo] = useState("");
  const [opcoes, setOpcoes] = useState<AparelhoEncontrado[]>([]); // busca com mais de um resultado
  const [erroBusca, setErroBusca] = useState<string | null>(null);
  const [itens, setItens] = useState<ItemNaLista[]>([]);
  const [semId, setSemId] = useState<{ tipo: TipoAparelho; escolaId: string; descricao: string } | null>(null);
  const [contadorSemId, setContadorSemId] = useState(0);
  const [pessoa, setPessoa] = useState<Pessoa>(PESSOA_VAZIA);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ComprovanteEmitido[] | null>(null);
  const [buscando, iniciarBusca] = useTransition();
  const [salvando, iniciarSalvar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);

  const grupos = useMemo(() => {
    const mapa = new Map<string, ItemNaLista[]>();
    for (const i of itens) {
      const nome = i.escolaNome ?? "—";
      mapa.set(nome, [...(mapa.get(nome) ?? []), i]);
    }
    return [...mapa.entries()];
  }, [itens]);
  const faltaDescricao = itens.some((i) => i.id === null && !i.descricao.trim());

  function adicionar(a: AparelhoEncontrado) {
    if (a.problema) {
      setErroBusca(`${rotuloAparelho(a)}: ${a.problema}`);
      return;
    }
    if (itens.some((i) => i.chave === chave(a))) {
      setErroBusca(`${rotuloAparelho(a)} já está na lista.`);
      return;
    }
    setItens((l) => [...l, { ...a, chave: chave(a), descricao: "", aguardandoTela: false }]);
    setOpcoes([]);
    setErroBusca(null);
    setTermo("");
    campo.current?.focus();
  }

  function abrirSemIdentificacao() {
    // sugere a escola dos itens já na lista, se forem todos de uma só
    const escolasNaLista = [...new Set(itens.map((i) => i.escolaId))];
    setSemId({
      tipo: "chromebook",
      escolaId: escolasNaLista.length === 1 && escolasNaLista[0] !== null ? String(escolasNaLista[0]) : "",
      descricao: "",
    });
    setErroBusca(null);
  }

  function adicionarSemIdentificacao() {
    if (!semId) return;
    const escola = listaEscolas.find((e) => String(e.id) === semId.escolaId);
    if (!escola || !semId.descricao.trim()) return;
    setItens((l) => [
      ...l,
      {
        chave: `si-${contadorSemId}`,
        tipo: semId.tipo,
        id: null,
        patrimonio: null,
        identificacao: null,
        modelo: null,
        escolaId: escola.id,
        escolaNome: escola.nome,
        descricao: semId.descricao.trim(),
        aguardandoTela: false,
      },
    ]);
    setContadorSemId((c) => c + 1);
    setSemId(null);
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
    setItens((l) => l.map((i) => (i.chave === k ? { ...i, ...mudanca } : i)));
  }

  function registrar() {
    setErro(null);
    iniciarSalvar(async () => {
      const r = await registrarEntrada(
        itens.map((i) => ({
          tipo: i.tipo,
          id: i.id,
          escolaId: i.id === null ? (i.escolaId ?? undefined) : undefined,
          descricao: i.descricao,
          aguardandoTela: i.aguardandoTela,
        })),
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
            placeholder="Patrimônio, nº de série ou IMEI"
            aria-label="Patrimônio, número de série ou IMEI"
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
                    {a.tipo === "tablet" && a.identificacao && <> · IMEI {a.identificacao}</>}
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

        {/* sem etiqueta nem nº legível: registra agora e liga ao patrimônio depois do reparo */}
        {semId ? (
          <div className="mt-3 flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-3 sm:p-4">
            <p className="font-semibold">Aparelho sem identificação</p>
            <p className="-mt-2 text-sm text-ink-soft">
              Para quando não há patrimônio nem nº de série legível. O sistema dá um código provisório (SI-…) para
              escrever no aparelho; depois do reparo, use “Identificar” na lista da manutenção.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={semId.tipo}
                onChange={(e) => setSemId({ ...semId, tipo: e.target.value as TipoAparelho })}
                aria-label="Tipo de aparelho"
                className="min-h-11 rounded-xl border-2 border-line bg-white px-3 text-base font-semibold"
              >
                <option value="chromebook">Chromebook</option>
                <option value="tablet">Tablet</option>
              </select>
              <select
                value={semId.escolaId}
                onChange={(e) => setSemId({ ...semId, escolaId: e.target.value })}
                aria-label="Escola de quem está entregando"
                className="min-h-11 w-full rounded-xl border-2 border-line bg-white px-3 text-base"
              >
                <option value="">Escola de quem está entregando…</option>
                {listaEscolas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome}
                  </option>
                ))}
              </select>
            </div>
            <input
              value={semId.descricao}
              maxLength={LIMITE_DESCRICAO}
              onChange={(e) => setSemId({ ...semId, descricao: e.target.value })}
              placeholder="Descrição: marca, cor, defeito (obrigatória)"
              aria-label="Descrição do aparelho"
              className="min-h-11 w-full rounded-xl border-2 border-line px-3 text-base outline-none focus:border-teal"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={adicionarSemIdentificacao}
                disabled={!semId.escolaId || !semId.descricao.trim()}
                className="min-h-11 rounded-xl bg-teal px-4 font-semibold text-white hover:bg-teal-deep disabled:opacity-50"
              >
                Adicionar à lista
              </button>
              <button
                type="button"
                onClick={() => setSemId(null)}
                className="min-h-11 rounded-xl border border-line px-4 font-semibold text-ink-soft hover:bg-paper-deep"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={abrirSemIdentificacao}
            className="mt-3 flex min-h-11 items-center text-sm font-semibold text-teal-deep hover:underline"
          >
            + Aparelho sem identificação (sem patrimônio nem nº de série)
          </button>
        )}
      </section>

      {itens.length > 0 && (
        <section className="flex flex-col gap-4">
          {grupos.length > 1 && (
            <p className="rounded-xl bg-amber/15 p-3 text-sm">
              Os equipamentos são de {grupos.length} escolas. Uma assinatura vale para todos, e cada escola recebe o seu
              comprovante.
            </p>
          )}
          {grupos.map(([escola, lista]) => (
            <div key={escola}>
              <h2 className="font-display text-lg font-semibold text-teal-deep">
                {escola} <span className="font-mono text-xs font-normal text-ink-soft">· {lista.length}</span>
              </h2>
              <ul className="mt-2 flex flex-col gap-2">
                {lista.map((i) => (
                  <li
                    key={i.chave}
                    className={`rounded-2xl border bg-white p-3 sm:p-4 ${i.id === null ? "border-amber" : "border-line"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p>
                        <span className="font-mono text-base font-medium">{rotuloAparelho(i)}</span>
                        <span className="block text-sm text-ink-soft">
                          {i.id === null
                            ? "Recebe um código provisório ao registrar · identificar depois do reparo"
                            : [i.modelo, i.tipo === "chromebook" ? i.identificacao : i.identificacao && `IMEI ${i.identificacao}`]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setItens((l) => l.filter((x) => x.chave !== i.chave))}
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
                        onChange={(e) => alterar(i.chave, { descricao: e.target.value })}
                        placeholder={i.id === null ? "Descrição: marca, cor, defeito (obrigatória)" : "Defeito ou motivo (opcional)"}
                        aria-label={i.id === null ? "Descrição do aparelho" : "Defeito ou motivo"}
                        className={`min-h-11 w-full rounded-xl border-2 px-3 text-base outline-none focus:border-teal ${
                          i.id === null && !i.descricao.trim() ? "border-terracotta" : "border-line"
                        }`}
                      />
                      {i.tipo === "chromebook" && (
                        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border-2 border-line px-3 text-sm font-semibold">
                          <input
                            type="checkbox"
                            checked={i.aguardandoTela}
                            onChange={(e) => alterar(i.chave, { aguardandoTela: e.target.checked })}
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
            disabled={salvando || !pessoaCompleta(pessoa) || faltaDescricao}
            className="min-h-14 rounded-xl bg-teal px-6 text-lg font-semibold text-white hover:bg-teal-deep disabled:opacity-50"
          >
            {salvando ? "Registrando e enviando…" : "Registrar entrada e enviar comprovante"}
          </button>
          {(!pessoaCompleta(pessoa) || faltaDescricao) && (
            <p className="-mt-4 text-center text-xs text-ink-soft">
              {faltaDescricao
                ? "Descreva cada aparelho sem identificação."
                : "Preencha o nome, a matrícula e a assinatura."}
            </p>
          )}
        </>
      )}
    </div>
  );
}
