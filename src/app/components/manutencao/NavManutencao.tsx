import Link from "next/link";

const ABAS = [
  { href: "/manutencao", chave: "lista", rotulo: "Com a UTIN" },
  { href: "/manutencao/entrada", chave: "entrada", rotulo: "Registrar entrada" },
  { href: "/manutencao/saida", chave: "saida", rotulo: "Registrar saída" },
  { href: "/manutencao/historico", chave: "historico", rotulo: "Histórico" },
] as const;

export type AbaManutencao = (typeof ABAS)[number]["chave"];

// Cabeçalho comum das páginas da manutenção
export default function NavManutencao({ ativa, titulo }: { ativa: AbaManutencao; titulo: string }) {
  return (
    <>
      <span className="font-mono text-xs uppercase tracking-widest text-terracotta">Manutenção na UTIN</span>
      <h1 className="mt-2 font-display text-3xl font-semibold text-teal-deep sm:text-4xl">{titulo}</h1>
      <nav className="mt-6 inline-flex flex-wrap rounded-full border border-line bg-white p-1">
        {ABAS.map((a) => (
          <Link
            key={a.chave}
            href={a.href}
            aria-current={a.chave === ativa ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ${
              a.chave === ativa ? "bg-teal text-white" : "text-ink-soft"
            }`}
          >
            {a.rotulo}
          </Link>
        ))}
      </nav>
    </>
  );
}
