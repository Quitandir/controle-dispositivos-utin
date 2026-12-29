import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { auth, signOut } from "@/auth";
import IdentificarUsuarioSentry from "./IdentificarUsuarioSentry";

export default async function header() {
  const session = await auth();
  // erros do servidor nesta requisição ficam associados a quem está usando
  Sentry.setUser(session?.user?.email ? { email: session.user.email } : null);

  return (
    <header className="border-b border-line bg-paper">
      <IdentificarUsuarioSentry email={session?.user?.email} />
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-ink-soft">
            <span className="h-2 w-2 rounded-full bg-terracotta" />
            UTIN · Secretaria Municipal da Educação de Canoas
          </div>
          {/* as áreas do sistema: conferência anual nas escolas, manutenção na UTIN e painel de uso */}
          <nav className="flex gap-1 text-sm font-semibold">
            <Link href="/" className="flex min-h-11 items-center rounded-full px-3 text-teal-deep hover:bg-paper-deep">
              Conferência
            </Link>
            <Link
              href="/manutencao"
              className="flex min-h-11 items-center rounded-full px-3 text-teal-deep hover:bg-paper-deep"
            >
              Manutenção
            </Link>
            <Link href="/painel" className="flex min-h-11 items-center rounded-full px-3 text-teal-deep hover:bg-paper-deep">
              Painel
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm text-ink-soft">
          <span className="truncate">{session?.user?.email}</span>
          <form
            action={async () => {
              "use server";
              await signOut();
            }}
          >
            <button className="min-h-11 rounded-full border border-line px-4 font-semibold text-teal-deep hover:bg-paper-deep">
              Sair
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}