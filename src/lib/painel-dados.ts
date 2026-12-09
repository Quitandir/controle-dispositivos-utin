import { and, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { chromebookNaConferencia } from "@/db/filtros";
import { db } from "@/db/index";
import { chromebooks, escolas, manutencaoItens } from "@/db/schema";
import { LIMITE_DIAS_SEM_USO, dataBrasilia, diasSemUso } from "./painel";

// "Uso" = a última sincronização do aparelho com o Google (lastSync do Admin SDK, gravado pelo sync
// diário). Ela só acontece com o Chromebook ligado e conectado à internet.
// O painel vale só para os Chromebooks das EMEFs (escola atual, pela UO de hoje).
const daEmef = () => eq(escolas.categoria, "EMEF");

export type ChromebookParado = {
  id: number;
  patrimonio: string | null;
  serie: string | null;
  modelo: string | null;
  escolaId: number;
  escola: string;
  status: string | null; // status da conferência no sistema; null = não conferido
  aguardandoTela: boolean; // com a UTIN, esperando a escola comprar a tela
  ultimoUso: Date | null; // null: nunca sincronizou
  dias: number | null; // sem contar janeiro; null quando nunca sincronizou
};

// Sem uso há mais de LIMITE_DIAS_SEM_USO dias (sem contar janeiro), em qualquer status da
// conferência — o status vai numa coluna (localizado, não localizado, com a UTIN, não conferido).
export async function chromebooksParados(): Promise<ChromebookParado[]> {
  const linhas = await db
    .select({
      id: chromebooks.id,
      patrimonio: chromebooks.assetId,
      serie: chromebooks.serialNumber,
      modelo: chromebooks.model,
      escolaId: escolas.id,
      escola: escolas.nome,
      status: chromebooks.status,
      aguardandoTela: sql<boolean>`coalesce(${manutencaoItens.aguardandoTela}, false)`,
      ultimoUso: chromebooks.ultimoSyncGoogle,
    })
    .from(chromebooks)
    .innerJoin(escolas, eq(escolas.id, chromebooks.escolaId))
    // item aberto na manutenção (no máximo um por aparelho: índice único parcial)
    .leftJoin(
      manutencaoItens,
      and(eq(manutencaoItens.chromebookId, chromebooks.id), isNull(manutencaoItens.saidaId)),
    )
    .where(
      and(
        chromebookNaConferencia(),
        daEmef(),
        // pré-filtro no banco pelos dias corridos (descontar janeiro só diminui a conta);
        // a regra exata vem depois, em diasSemUso
        or(
          isNull(chromebooks.ultimoSyncGoogle),
          sql`${chromebooks.ultimoSyncGoogle} < now() - make_interval(days => ${LIMITE_DIAS_SEM_USO - 1})`,
        ),
      ),
    );

  const hoje = dataBrasilia(new Date());
  return linhas
    .map((l) => ({ ...l, dias: l.ultimoUso ? diasSemUso(dataBrasilia(l.ultimoUso), hoje) : null }))
    .filter((l) => l.dias === null || l.dias > LIMITE_DIAS_SEM_USO);
}

export type NaoLocalizadoLigado = {
  id: number;
  patrimonio: string | null;
  serie: string | null;
  modelo: string | null;
  escolaId: number;
  escola: string;
  marcadoEm: Date;
  marcadoPor: string | null;
  ultimoUso: Date;
};
// Sem o último usuário de propósito: o recentUsers do Admin SDK às vezes guarda um usuário anterior
// e o lastSync avança sem ele. Quem fez login de fato só aparece nos eventos do dispositivo no Console.

// Marcados como não localizados que sincronizaram com o Google depois da marcação: estão ligados
// em algum lugar.
export async function naoLocalizadosLigados(): Promise<NaoLocalizadoLigado[]> {
  const linhas = await db
    .select({
      id: chromebooks.id,
      patrimonio: chromebooks.assetId,
      serie: chromebooks.serialNumber,
      modelo: chromebooks.model,
      escolaId: escolas.id,
      escola: escolas.nome,
      marcadoEm: chromebooks.statusAtualizadoEm,
      marcadoPor: chromebooks.statusAtualizadoPor,
      ultimoUso: chromebooks.ultimoSyncGoogle,
    })
    .from(chromebooks)
    .innerJoin(escolas, eq(escolas.id, chromebooks.escolaId))
    .where(
      and(
        eq(chromebooks.status, "nao_localizado"),
        chromebookNaConferencia(),
        daEmef(),
        isNotNull(chromebooks.statusAtualizadoEm),
        sql`${chromebooks.ultimoSyncGoogle} > ${chromebooks.statusAtualizadoEm}`,
      ),
    );
  // as duas colunas de data são garantidas pelo filtro acima
  return linhas.map((l) => ({ ...l, marcadoEm: l.marcadoEm!, ultimoUso: l.ultimoUso! }));
}
