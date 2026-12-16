import { asc, sql } from "drizzle-orm";
import { db } from "@/db/index";
import { escolas } from "@/db/schema";
import { CATEGORIA_EXTRAVIADOS } from "@/lib/grupos-escolas";
import Header from "../../components/Header";
import NavManutencao from "../../components/manutencao/NavManutencao";
import EntradaNaUtin from "../../components/manutencao/FormularioEntrada";

export const dynamic = "force-dynamic";
// gerar o PDF, salvar no Drive e mandar o e-mail de cada escola leva alguns segundos
export const maxDuration = 60;

export default async function PaginaEntrada() {
  // para o aparelho sem identificação: a escola de quem entrega (todas, menos o card dos extraviados)
  const listaEscolas = await db
    .select({ id: escolas.id, nome: escolas.nome })
    .from(escolas)
    .where(sql`${escolas.categoria} is distinct from ${CATEGORIA_EXTRAVIADOS}`)
    .orderBy(asc(escolas.nome));

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <NavManutencao ativa="entrada" titulo="Registrar entrada" />
        <p className="mt-4 max-w-2xl text-sm text-ink-soft">
          Adicione os equipamentos pelo patrimônio, pelo nº de série (Chromebook) ou pelo IMEI (tablet). Ao registrar,
          eles ficam “Com a UTIN” na conferência, e a escola de cada um recebe o comprovante por e-mail.
        </p>
        <EntradaNaUtin escolas={listaEscolas} />
      </main>
    </>
  );
}
