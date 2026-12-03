"use client";

import { useState, useTransition } from "react";
import { reenviarComprovante } from "@/app/manutencao/actions";

// Para registros cujo comprovante falhou (Drive ou e-mail): refaz só o que faltou.
export default function BotaoReenviar({ eventoId }: { eventoId: number }) {
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div>
      <button
        type="button"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await reenviarComprovante(eventoId);
            if (!r.ok) setMsg({ ok: false, texto: r.erro });
            else setMsg(r.enviado ? { ok: true, texto: "Comprovante enviado." } : { ok: false, texto: r.aviso ?? "" });
          })
        }
        className="min-h-11 rounded-xl border-2 border-terracotta px-4 text-sm font-semibold text-terracotta hover:bg-terracotta/10 disabled:opacity-60"
      >
        {pendente ? "Enviando…" : "Gerar e enviar comprovante"}
      </button>
      {msg && (
        <p className={`mt-1 text-xs font-semibold ${msg.ok ? "text-teal-deep" : "text-terracotta"}`}>{msg.texto}</p>
      )}
    </div>
  );
}
