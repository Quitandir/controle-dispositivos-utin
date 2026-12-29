"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";

const TINTA = "#2C2620";

// Quadro para assinar com o dedo ou a caneta no tablet. Devolve a assinatura como PNG em
// data URL (ou "" quando está em branco).
export default function CampoAssinatura({ aoMudar }: { aoMudar: (png: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const [vazio, setVazio] = useState(true);

  // Resolução do quadro = tamanho na tela × densidade de pixels, para o traço sair nítido no PDF.
  // Só na montagem: redimensionar apaga o desenho (e o teclado do tablet dispara resize).
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = TINTA;
    ctx.fillStyle = TINTA;
  }, []);

  function ponto(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function inicio(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    desenhando.current = true;
    const p = ponto(e);
    ultimo.current = p;
    const ctx = e.currentTarget.getContext("2d");
    ctx?.beginPath();
    ctx?.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
    ctx?.fill();
  }

  function movimento(e: PointerEvent<HTMLCanvasElement>) {
    if (!desenhando.current || !ultimo.current) return;
    const ctx = e.currentTarget.getContext("2d");
    if (!ctx) return;
    const p = ponto(e);
    ctx.beginPath();
    ctx.moveTo(ultimo.current.x, ultimo.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ultimo.current = p;
  }

  function fim(e: PointerEvent<HTMLCanvasElement>) {
    if (!desenhando.current) return;
    desenhando.current = false;
    ultimo.current = null;
    setVazio(false);
    aoMudar(e.currentTarget.toDataURL("image/png"));
  }

  function limpar() {
    const c = canvas.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setVazio(true);
    aoMudar("");
  }

  return (
    <div>
      <div className="relative">
        <canvas
          ref={canvas}
          onPointerDown={inicio}
          onPointerMove={movimento}
          onPointerUp={fim}
          onPointerCancel={fim}
          aria-label="Quadro de assinatura"
          className="block h-48 w-full touch-none rounded-xl border-2 border-dashed border-line bg-white"
        />
        {vazio && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-ink-soft">
            Assine aqui com o dedo ou a caneta
          </span>
        )}
        <span className="pointer-events-none absolute bottom-10 left-6 right-6 border-b border-line" />
      </div>
      <button
        type="button"
        onClick={limpar}
        disabled={vazio}
        className="mt-2 min-h-11 rounded-xl border border-line px-4 text-sm font-semibold text-teal-deep hover:bg-paper-deep disabled:opacity-50"
      >
        Limpar assinatura
      </button>
    </div>
  );
}
