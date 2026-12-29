import { eq } from "drizzle-orm";
import { db } from "@/db/index";
import { manutencaoEventos } from "@/db/schema";
import { exigirUsuario } from "@/lib/usuario";

// Imagem da assinatura de um registro de manutenção, para o histórico carregar só quando a
// pessoa abrir (as assinaturas não vão no HTML da lista). O proxy já exige login; confere de novo.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuario();
  } catch {
    return new Response("Não autorizado", { status: 401 });
  }
  const { id } = await params;
  if (!/^\d+$/.test(id)) return new Response("Não encontrado", { status: 404 });

  const [ev] = await db
    .select({ assinatura: manutencaoEventos.assinatura })
    .from(manutencaoEventos)
    .where(eq(manutencaoEventos.id, Number(id)));
  const base64 = ev?.assinatura?.replace(/^data:image\/png;base64,/, "");
  if (!base64) return new Response("Não encontrado", { status: 404 });

  return new Response(Buffer.from(base64, "base64"), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=86400" },
  });
}
