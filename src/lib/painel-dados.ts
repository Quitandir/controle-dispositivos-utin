import { and, eq, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { chromebookNaConferencia } from "@/db/filtros";
import { db } from "@/db/index";
import { chromebooks, escolas } from "@/db/schema";
import { CATEGORIA_EXTRAVIADOS } from "./grupos-escolas";
import { LIMITE_DIAS_SEM_USO, dataBrasilia, diasSemUso } from "./painel";

// "Uso" = a última sincronização do aparelho com o Google (lastSync do Admin SDK, gravado pelo sync
// diário). Ela só acontece com o Chromebook ligado e conectado à internet.

export type ChromebookParado = {
  id: number;
  patrimonio: string | null;
  serie: string | null;
  modelo: string | null;
  escolaId: number;
  escola: string;
  categoria: string | null;
  ultimoUso: Date | null; // null: nunca sincronizou
  dias: number | null; // sem contar janeiro; null quando nunca sincronizou
};

// Localizados na conferência e sem uso há mais de LIMITE_DIAS_SEM_USO dias (sem contar janeiro).
export async function chromebooksParados(): Promise<ChromebookParado[]> {
  const linhas = await db
    .select({
      id: chromebooks.id,
      patrimonio: chromebooks.assetId,
      serie: chromebooks.serialNumber,
      modelo: chromebooks.model,
      escolaId: escolas.id,
      escola: escolas.nome,
      categoria: escolas.categoria,
      ultimoUso: chromebooks.ultimoSyncGoogle,
    })
    .from(chromebooks)
    .innerJoin(escolas, eq(escolas.id, chromebooks.escolaId))
    .where(
      and(
        eq(chromebooks.status, "localizado"),
        chromebookNaConferencia(),
        ne(escolas.categoria, CATEGORIA_EXTRAVIADOS),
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
  escolaId: number | null; // escola atual (pela UO de hoje)
  escola: string | null;
  categoria: string | null;
  orgUnitPath: string | null;
  marcadoEm: Date;
  marcadoPor: string | null;
  ultimoUso: Date;
  ultimoUsuario: string | null; // e-mail do último usuário (o PDF do relatório já leva à escola)
};

// Marcados como não localizados que sincronizaram com o Google depois da marcação: estão ligados
// em algum lugar. A escola é a de hoje (o aparelho pode ter mudado de UO depois da visita).
export async function naoLocalizadosLigados(): Promise<NaoLocalizadoLigado[]> {
  const linhas = await db
    .select({
      id: chromebooks.id,
      patrimonio: chromebooks.assetId,
      serie: chromebooks.serialNumber,
      modelo: chromebooks.model,
      escolaId: chromebooks.escolaId,
      escola: escolas.nome,
      categoria: escolas.categoria,
      orgUnitPath: chromebooks.orgUnitPath,
      marcadoEm: chromebooks.statusAtualizadoEm,
      marcadoPor: chromebooks.statusAtualizadoPor,
      ultimoUso: chromebooks.ultimoSyncGoogle,
      ultimoUsuario: chromebooks.ultimoUsuario,
    })
    .from(chromebooks)
    .leftJoin(escolas, eq(escolas.id, chromebooks.escolaId))
    .where(
      and(
        eq(chromebooks.status, "nao_localizado"),
        chromebookNaConferencia(),
        isNotNull(chromebooks.statusAtualizadoEm),
        sql`${chromebooks.ultimoSyncGoogle} > ${chromebooks.statusAtualizadoEm}`,
      ),
    );
  // as duas colunas de data são garantidas pelo filtro acima
  return linhas.map((l) => ({ ...l, marcadoEm: l.marcadoEm!, ultimoUso: l.ultimoUso! }));
}
