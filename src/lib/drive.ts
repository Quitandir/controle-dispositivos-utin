import { Readable } from "node:stream";
import { google } from "googleapis";

// A Service Account acessa o Drive compartilhado "Time Google" como membro dele
// (Administrador de conteúdo), sem delegação de domínio — por isso não há `subject`.
function getDrive() {
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/drive"],
  });
  return google.drive({ version: "v3", auth });
}

const PASTA_MIME = "application/vnd.google-apps.folder";

// Pastas-raiz no Drive compartilhado, por variável de ambiente (produção e prévia usam pastas
// diferentes). Os PDFs ficam numa subpasta por ano.
const PASTAS = {
  relatorios: "DRIVE_PASTA_RELATORIOS_ID", // "Relatórios de visitas"
  manutencao: "DRIVE_PASTA_MANUTENCAO_ID", // "Comprovantes de manutenção"
} as const;
export type PastaDrive = keyof typeof PASTAS;

// Pasta do ano dentro da pasta-raiz — criada se ainda não existir.
async function pastaDoAno(ano: number, qual: PastaDrive): Promise<string> {
  const raiz = process.env[PASTAS[qual]];
  if (!raiz) throw new Error(`${PASTAS[qual]} não configurada`);
  const drive = getDrive();

  // A conta de serviço não é membro do Drive compartilhado: só enxerga as pastas compartilhadas
  // com ela. Pasta fora disso dá 404 ("File not found"), que aqui vira uma mensagem que diz o que fazer.
  const busca = await drive.files
    .list({
      q: `'${raiz}' in parents and name = '${ano}' and mimeType = '${PASTA_MIME}' and trashed = false`,
      fields: "files(id)",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      corpora: "allDrives",
    })
    .catch((e: { code?: number }) => {
      if (e.code === 404) {
        throw new Error(
          `O sistema não tem acesso à pasta do Drive configurada em ${PASTAS[qual]}. Compartilhe a pasta com ` +
            `${process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL} como Administrador de conteúdo.`,
        );
      }
      throw e;
    });
  const existente = busca.data.files?.[0]?.id;
  if (existente) return existente;

  const criada = await drive.files.create({
    requestBody: { name: String(ano), mimeType: PASTA_MIME, parents: [raiz] },
    fields: "id",
    supportsAllDrives: true,
  });
  return criada.data.id!;
}

export async function salvarPdfNoDrive(nome: string, conteudo: Buffer, ano: number, qual: PastaDrive = "relatorios") {
  const drive = getDrive();
  const pasta = await pastaDoAno(ano, qual);
  const res = await drive.files.create({
    requestBody: { name: nome, parents: [pasta], mimeType: "application/pdf" },
    media: { mimeType: "application/pdf", body: Readable.from(conteudo) },
    fields: "id, webViewLink",
    supportsAllDrives: true,
  });
  return { id: res.data.id!, url: res.data.webViewLink! };
}

// Baixa a versão atual do arquivo — depois da assinatura a lápis no tablet,
// o Drive salva a anotação no mesmo arquivo.
export async function baixarArquivoDoDrive(fileId: string): Promise<Buffer> {
  const res = await getDrive().files.get(
    { fileId, alt: "media", supportsAllDrives: true },
    { responseType: "arraybuffer" },
  );
  return Buffer.from(res.data as ArrayBuffer);
}
