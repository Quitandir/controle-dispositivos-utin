import Header from "../../components/Header";
import NavManutencao from "../../components/manutencao/NavManutencao";
import EntradaNaUtin from "../../components/manutencao/FormularioEntrada";

export const dynamic = "force-dynamic";
// gerar o PDF, salvar no Drive e mandar o e-mail de cada escola leva alguns segundos
export const maxDuration = 60;

export default function PaginaEntrada() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <NavManutencao ativa="entrada" titulo="Registrar entrada" />
        <p className="mt-4 max-w-2xl text-sm text-ink-soft">
          Adicione os equipamentos pelo patrimônio (ou nº de série do Chromebook). Ao registrar, eles ficam “Com a
          UTIN” na conferência, e a escola de cada um recebe o comprovante por e-mail.
        </p>
        <EntradaNaUtin />
      </main>
    </>
  );
}
