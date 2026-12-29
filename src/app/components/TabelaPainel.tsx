"use client";

import Link from "next/link";
import { useState } from "react";

export type CelulaPainel = { texto: string; sub?: string | null };
export type LinhaPainel = {
  chave: string;
  href: string | null; // a primeira célula vira link para o aparelho na lista da escola
  celulas: CelulaPainel[];
};

// Tabela do painel com busca por texto (patrimônio, escola, modelo...). Rola na horizontal
// em telas estreitas.
export default function TabelaPainel({
  colunas,
  linhas,
  vazio,
}: {
  colunas: { titulo: string; direita?: boolean }[];
  linhas: LinhaPainel[];
  vazio: string;
}) {
  const [busca, setBusca] = useState("");
  const termo = busca.trim().toLowerCase();
  const filtradas = termo
    ? linhas.filter((l) => l.celulas.some((c) => `${c.texto} ${c.sub ?? ""}`.toLowerCase().includes(termo)))
    : linhas;

  if (linhas.length === 0) return <p className="mt-3 text-ink-soft">{vazio}</p>;

  return (
    <>
      <input
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por patrimônio, escola ou modelo"
        aria-label="Buscar na tabela"
        className="mt-3 min-h-11 w-full rounded-xl border-2 border-line bg-white px-4 text-base outline-none focus:border-teal md:max-w-md"
      />
      {termo && (
        <p className="mt-2 font-mono text-xs text-ink-soft">
          {filtradas.length} de {linhas.length}
        </p>
      )}
      <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-paper-deep font-mono text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              {colunas.map((c) => (
                <th key={c.titulo} scope="col" className={`px-3 py-2 font-medium ${c.direita ? "text-right" : ""}`}>
                  {c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtradas.map((l) => (
              <tr key={l.chave} className="border-t border-line align-top">
                {l.celulas.map((c, i) => {
                  const conteudo = (
                    <>
                      <span className={i === 0 ? "font-mono font-medium" : ""}>{c.texto}</span>
                      {c.sub && <span className="block text-xs text-ink-soft">{c.sub}</span>}
                    </>
                  );
                  return (
                    <td key={i} className={`px-3 py-2 ${colunas[i]?.direita ? "text-right" : ""}`}>
                      {i === 0 && l.href ? (
                        <Link href={l.href} className="text-teal-deep hover:underline">
                          {conteudo}
                        </Link>
                      ) : (
                        conteudo
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {termo && filtradas.length === 0 && <p className="mt-3 text-ink-soft">Nada encontrado com essa busca.</p>}
    </>
  );
}
