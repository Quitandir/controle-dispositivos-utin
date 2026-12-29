"use client";

import Link from "next/link";
import type { ComprovanteEmitido } from "@/app/manutencao/actions";

// Tela depois de registrar: um comprovante por escola, com o que aconteceu com o e-mail.
export default function ResultadoComprovantes({
  titulo,
  comprovantes,
  aoContinuar,
  rotuloContinuar,
}: {
  titulo: string;
  comprovantes: ComprovanteEmitido[];
  aoContinuar: () => void;
  rotuloContinuar: string;
}) {
  return (
    <section className="mt-6 rounded-2xl border-2 border-teal bg-teal/10 p-4 sm:p-5">
      <h2 className="font-display text-xl font-semibold text-teal-deep">{titulo}</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {comprovantes.map((c) => (
          <li key={c.eventoId} className="rounded-xl bg-white p-3 text-sm">
            <p>
              <span className="font-mono font-semibold">{c.codigo}</span> · {c.escola}
            </p>
            {c.enviado ? (
              <p className="mt-1 text-teal-deep">Comprovante enviado por e-mail à escola.</p>
            ) : (
              <p className="mt-1 font-semibold text-terracotta">{c.aviso}</p>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={aoContinuar}
          className="min-h-12 rounded-xl bg-teal px-5 font-semibold text-white hover:bg-teal-deep"
        >
          {rotuloContinuar}
        </button>
        <Link
          href="/manutencao"
          className="flex min-h-12 items-center rounded-xl border border-line bg-white px-5 font-semibold text-teal-deep hover:bg-paper-deep"
        >
          Ver equipamentos com a UTIN
        </Link>
        <Link
          href="/manutencao/historico"
          className="flex min-h-12 items-center rounded-xl border border-line bg-white px-5 font-semibold text-teal-deep hover:bg-paper-deep"
        >
          Histórico
        </Link>
      </div>
    </section>
  );
}
