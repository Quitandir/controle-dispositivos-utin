// Leva para a tela Manutenção os aparelhos que já estavam "Com a UTIN" (status `recolhido`)
// antes de a manutenção existir no sistema: os Chromebooks do antigo "Aguardando tela" e os
// tablets "Recolhido". Cada um ganha uma entrada de migração, sem assinatura nem comprovante,
// com a data e a pessoa de quando o status foi marcado. A saída deles segue o fluxo normal.
// Os Chromebooks entram com "aguardando tela" marcado. O status de conferência não muda.
//
// Uso:
//   npx tsx migrar-manutencao.ts                      → só PRÉVIA (não altera nada)
//   npx tsx migrar-manutencao.ts --aplicar <endpoint> → aplica, numa única transação
//
// <endpoint> é o id do endpoint do Neon que a prévia mostra (evita rodar no banco errado).
// Em produção: npx tsx --env-file=.env.producao migrar-manutencao.ts (a variável do ambiente
// tem prioridade sobre o .env.local). Pode rodar de novo: quem já está na manutenção é ignorado.
import { config } from "dotenv";
import { Client } from "pg";

config({ path: ".env.local", quiet: true });

// Descrição de itens específicos, combinada com o time em 03/12/2026 (patrimônio do tablet → texto)
const DESCRICOES: Record<string, string> = {
  "156276": "Não consegui identificar conta do proprietário para reset de fábrica.",
  "154900": "Averiguar antecedentes do dispositivo antes de entregar.",
};

type Candidato = {
  tipo: "chromebook" | "tablet";
  id: number;
  rotulo: string;
  escola_id: number | null;
  escola: string | null;
  categoria: string | null;
  google_status: string | null;
  em: Date | null;
  por: string | null;
  status_anterior: string | null;
};

// Aparelhos "Com a UTIN" que ainda não estão na manutenção. status_anterior: o status de antes
// da última vez que viraram recolhido, segundo o histórico (só registro).
const SQL_CANDIDATOS = `
  select 'chromebook' as tipo, c.id, coalesce(c.asset_id, 'nº de série ' || c.serial_number) as rotulo,
         c.escola_id, e.nome as escola, e.categoria, c.google_status,
         c.status_atualizado_em as em, c.status_atualizado_por as por,
         (select h.status_anterior from status_historico h
           where h.chromebook_id = c.id and h.status_novo = 'recolhido'
           order by h.alterado_em desc, h.id desc limit 1) as status_anterior
  from chromebooks c left join escolas e on e.id = c.escola_id
  where c.status = 'recolhido'
    and not exists (select 1 from manutencao_itens i where i.chromebook_id = c.id and i.saida_id is null)
  union all
  select 'tablet', t.id, t.patrimonio, t.escola_id, e.nome, e.categoria, null,
         t.status_atualizado_em, t.status_atualizado_por,
         (select h.status_anterior from tablet_status_historico h
           where h.tablet_id = t.id and h.status_novo = 'recolhido'
           order by h.alterado_em desc, h.id desc limit 1)
  from tablets t left join escolas e on e.id = t.escola_id
  where t.status = 'recolhido'
    and not exists (select 1 from manutencao_itens i where i.tablet_id = t.id and i.saida_id is null)
  order by 5, 1, 3`;

// Fora da migração: sem escola, no card dos extraviados ou desprovisionado (não aparecem em
// nenhuma lista). Continuam "Com a UTIN" e podem ter o status trocado à mão na escola.
function motivoDeFora(c: Candidato): string | null {
  if (c.escola_id === null) return "sem escola no sistema";
  if (c.categoria === "Extraviados") return "no card dos extraviados";
  if (c.google_status === "DEPROVISIONED") return "desprovisionado no Admin Console";
  return null;
}

const dia = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d) : "sem data";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida");
  const endpoint = new URL(url).hostname.split(".")[0].replace(/-pooler$/, "");
  const i = process.argv.indexOf("--aplicar");
  const aplicar = i !== -1;
  if (aplicar && process.argv[i + 1] !== endpoint) {
    throw new Error(`Para aplicar, informe o endpoint do banco: --aplicar ${endpoint}`);
  }

  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    console.log(`Banco: ${endpoint}`);
    await c.query("begin");
    await c.query("select pg_advisory_xact_lock(hashtext('manutencao'))");

    const { rows } = await c.query<Candidato>(SQL_CANDIDATOS);
    const deFora = rows.filter((r) => motivoDeFora(r));
    const migrar = rows.filter((r) => !motivoDeFora(r));

    // Uma entrada por escola + pessoa + dia em que o status foi marcado
    const grupos = new Map<string, Candidato[]>();
    for (const r of migrar) {
      const chave = `${r.escola_id}|${r.por ?? ""}|${dia(r.em)}`;
      grupos.set(chave, [...(grupos.get(chave) ?? []), r]);
    }

    console.log(`\n${migrar.length} aparelhos entram na manutenção, em ${grupos.size} entradas de migração:`);
    for (const lista of grupos.values()) {
      const r0 = lista[0];
      console.log(`\n  ${r0.escola} · ${dia(r0.em)} · ${r0.por ?? "sem registro de quem marcou"}`);
      for (const r of lista) {
        const desc = r.tipo === "tablet" ? DESCRICOES[r.rotulo] : undefined;
        console.log(
          `    - ${r.tipo === "chromebook" ? "Chromebook" : "Tablet"} ${r.rotulo}` +
            (r.tipo === "chromebook" ? " · aguardando tela" : "") +
            (desc ? ` · "${desc}"` : ""),
        );
      }
    }
    if (deFora.length) {
      console.log(`\n${deFora.length} ficam de fora (continuam "Com a UTIN", sem item na manutenção):`);
      for (const r of deFora) console.log(`  - ${r.tipo} ${r.rotulo}: ${motivoDeFora(r)}`);
    }
    const { rows: jaNaManutencao } = await c.query<{ patrimonio: string }>(
      `select t.patrimonio from tablets t join manutencao_itens i on i.tablet_id = t.id and i.saida_id is null
       where t.patrimonio = any($1)`,
      [Object.keys(DESCRICOES)],
    );
    const semUso = Object.keys(DESCRICOES).filter(
      (p) => !migrar.some((r) => r.tipo === "tablet" && r.rotulo === p) && !jaNaManutencao.some((t) => t.patrimonio === p),
    );
    if (semUso.length) {
      console.log(`\nAviso: tablet com descrição combinada que não está "Com a UTIN": ${semUso.join(", ")}`);
    }

    if (!aplicar) {
      await c.query("rollback");
      console.log(`\nPRÉVIA apenas — nada foi alterado. Para aplicar: npx tsx migrar-manutencao.ts --aplicar ${endpoint}`);
      return;
    }

    for (const lista of grupos.values()) {
      const r0 = lista[0];
      const em = lista.reduce<Date | null>((min, r) => (r.em && (!min || r.em < min) ? r.em : min), null) ?? new Date();
      const por = r0.por ?? "migracao";
      const {
        rows: [ev],
      } = await c.query<{ id: number }>(
        `insert into manutencao_eventos (tipo, origem, escola_id, registrado_por, registrado_por_nome, registrado_em)
         values ('entrada', 'migracao', $1, $2, $2, $3) returning id`,
        [r0.escola_id, por, em],
      );
      for (const r of lista) {
        const chromebook = r.tipo === "chromebook";
        await c.query(
          `insert into manutencao_itens (tipo, chromebook_id, tablet_id, entrada_id, descricao, status_anterior,
             aguardando_tela, aguardando_tela_em, aguardando_tela_por)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            r.tipo,
            chromebook ? r.id : null,
            chromebook ? null : r.id,
            ev.id,
            chromebook ? null : (DESCRICOES[r.rotulo] ?? null),
            r.status_anterior,
            chromebook,
            chromebook ? (r.em ?? em) : null,
            chromebook ? por : null,
          ],
        );
      }
    }

    // Conferência antes do commit: todo "Com a UTIN" fora da lista de exclusão tem item aberto
    const { rows: depois } = await c.query<Candidato>(SQL_CANDIDATOS);
    const sobrou = depois.filter((r) => !motivoDeFora(r));
    if (sobrou.length) {
      await c.query("rollback");
      console.error(`\nDIVERGÊNCIA — ${sobrou.length} aparelhos sem item na manutenção. Nada foi alterado (rollback).`);
      process.exitCode = 1;
      return;
    }
    await c.query("commit");
    console.log(`\nAPLICADO: ${migrar.length} aparelhos em ${grupos.size} entradas de migração.`);
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
