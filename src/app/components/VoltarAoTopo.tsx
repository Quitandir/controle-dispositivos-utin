"use client";

import { useEffect, useState } from "react";

// Botão redondo fixo no canto de baixo da tela: volta ao topo depois de rolar listas longas.
// Só aparece depois de rolar um pouco, para não cobrir nada nas telas curtas.
const APARECE_DEPOIS_DE = 400; // px rolados

export default function VoltarAoTopo() {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const conferir = () => setVisivel(window.scrollY > APARECE_DEPOIS_DE);
    conferir();
    window.addEventListener("scroll", conferir, { passive: true });
    return () => window.removeEventListener("scroll", conferir);
  }, []);

  function subir() {
    const semAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: semAnimacao ? "auto" : "smooth" });
  }

  return (
    <button
      type="button"
      onClick={subir}
      title="Voltar ao topo"
      aria-label="Voltar ao topo"
      tabIndex={visivel ? 0 : -1}
      aria-hidden={!visivel}
      className={`fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex h-11 w-11 items-center justify-center rounded-full bg-teal-deep text-white shadow-lg transition-opacity duration-200 hover:bg-teal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
        visivel ? "opacity-90" : "pointer-events-none opacity-0"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 19V5" />
        <path d="M5 12l7-7 7 7" />
      </svg>
    </button>
  );
}
