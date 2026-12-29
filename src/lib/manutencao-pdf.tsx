import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { COR } from "./relatorio-pdf";
import { formatarDataHora, textoDeclaracao, type DadosComprovante } from "./manutencao";

const s = StyleSheet.create({
  pagina: { paddingTop: 36, paddingBottom: 48, paddingHorizontal: 36, fontFamily: "Helvetica", fontSize: 9, color: COR.ink },
  orgao: { fontSize: 7.5, color: COR.inkSoft, letterSpacing: 1, textTransform: "uppercase" },
  titulo: { fontFamily: "Helvetica-Bold", fontSize: 15, color: COR.tealDeep, marginTop: 6 },
  escola: { fontFamily: "Helvetica-Bold", fontSize: 12, marginTop: 4 },
  meta: { flexDirection: "row", flexWrap: "wrap", marginTop: 8, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: COR.line },
  metaItem: { marginRight: 18, marginBottom: 2 },
  metaRotulo: { fontSize: 7, color: COR.inkSoft, textTransform: "uppercase" },
  metaValor: { fontFamily: "Helvetica-Bold", fontSize: 9 },
  secao: { fontFamily: "Helvetica-Bold", fontSize: 11, color: COR.tealDeep, marginTop: 16, marginBottom: 6 },
  linhaCab: { flexDirection: "row", backgroundColor: COR.paperDeep, borderBottomWidth: 1, borderBottomColor: COR.line },
  linha: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: COR.line },
  celCab: { paddingVertical: 4, paddingHorizontal: 3, fontFamily: "Helvetica-Bold", fontSize: 7.5 },
  cel: { paddingVertical: 3, paddingHorizontal: 3, fontSize: 8 },
  paragrafo: { marginTop: 14 },
  assinaturas: { flexDirection: "row", marginTop: 24, justifyContent: "space-between" },
  assinatura: { width: "45%" },
  imagem: { height: 70, objectFit: "contain", objectPosition: "left bottom" },
  linhaAssinatura: { borderTopWidth: 1, borderTopColor: COR.ink, paddingTop: 4 },
  rodape: { position: "absolute", bottom: 20, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: COR.inkSoft },
});

type Item = DadosComprovante["itens"][number];

export function gerarPdfComprovante(d: DadosComprovante): Promise<Buffer> {
  const entrada = d.tipo === "entrada";
  const colunas: { titulo: string; largura: string; valor: (i: Item, n: number) => string }[] = [
    // o nº de série dos Chromebooks tem até 22 caracteres sem espaço: a coluna precisa caber inteira
    { titulo: "#", largura: "4%", valor: (_, n) => String(n + 1) },
    { titulo: "Tipo", largura: "11%", valor: (i) => (i.tipo === "chromebook" ? "Chromebook" : "Tablet") },
    {
      titulo: "Patrimônio",
      largura: "10%",
      valor: (i) => (i.provisorio ? "sem identificação" : (i.patrimonio ?? "sem patrimônio")),
    },
    {
      titulo: "Nº de série / IMEI",
      largura: "23%",
      valor: (i) => (i.provisorio ? `código provisório ${i.provisorio}` : (i.identificacao ?? "—")),
    },
    { titulo: "Modelo", largura: entrada ? "20%" : "17%", valor: (i) => i.modelo ?? "—" },
    ...(entrada ? [] : [{ titulo: "Entrada", largura: "10%", valor: (i: Item) => (i.entradaEm ? formatarDataHora(i.entradaEm).slice(0, 10) : "—") }]),
    {
      titulo: "Descrição",
      largura: entrada ? "32%" : "25%",
      valor: (i) => [i.descricao, i.aguardandoTela ? "aguardando tela" : null].filter(Boolean).join(" · ") || "—",
    },
  ];

  return renderToBuffer(
    <Document
      title={`${d.codigo} — ${entrada ? "Entrada" : "Saída"} — ${d.escola}`}
      author="UTIN · SME Canoas"
      language="pt-BR"
    >
      <Page size="A4" style={s.pagina}>
        <Text style={s.orgao}>Secretaria Municipal da Educação de Canoas · UTIN</Text>
        <Text style={s.titulo}>
          {entrada ? "Comprovante de entrada de equipamentos para manutenção" : "Comprovante de retirada de equipamentos"}
        </Text>
        <Text style={s.escola}>{d.escola}</Text>
        <View style={s.meta}>
          <View style={s.metaItem}>
            <Text style={s.metaRotulo}>Comprovante</Text>
            <Text style={s.metaValor}>{d.codigo}</Text>
          </View>
          <View style={s.metaItem}>
            <Text style={s.metaRotulo}>Data e hora</Text>
            <Text style={s.metaValor}>{formatarDataHora(d.registradoEm)}</Text>
          </View>
          <View style={s.metaItem}>
            <Text style={s.metaRotulo}>{entrada ? "Entregue por" : "Retirado por"}</Text>
            <Text style={s.metaValor}>
              {d.pessoaNome} · matrícula {d.pessoaMatricula}
            </Text>
          </View>
          <View style={s.metaItem}>
            <Text style={s.metaRotulo}>{entrada ? "Recebido por (UTIN)" : "Entregue por (UTIN)"}</Text>
            <Text style={s.metaValor}>{d.responsavelNome}</Text>
          </View>
        </View>

        <Text style={s.secao}>Equipamentos ({d.itens.length})</Text>
        <View style={s.linhaCab} wrap={false}>
          {colunas.map((c) => (
            <Text key={c.titulo} style={[s.celCab, { width: c.largura }]}>
              {c.titulo}
            </Text>
          ))}
        </View>
        {d.itens.map((item, n) => (
          <View key={n} style={s.linha} wrap={false}>
            {colunas.map((c) => (
              <Text key={c.titulo} style={[s.cel, { width: c.largura }]}>
                {c.valor(item, n)}
              </Text>
            ))}
          </View>
        ))}

        <View wrap={false}>
          <Text style={s.paragrafo}>{textoDeclaracao(d)}</Text>
          <View style={s.assinaturas}>
            <View style={s.assinatura}>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf não tem alt */}
              <Image src={d.assinatura} style={s.imagem} />
              <View style={s.linhaAssinatura}>
                <Text style={s.metaValor}>{d.pessoaNome}</Text>
                <Text style={s.metaRotulo}>
                  Matrícula {d.pessoaMatricula} · assinado no tablet em {formatarDataHora(d.registradoEm)}
                </Text>
              </View>
            </View>
            <View style={s.assinatura}>
              <View style={{ height: 70 }} />
              <View style={s.linhaAssinatura}>
                <Text style={s.metaValor}>{d.responsavelNome}</Text>
                <Text style={s.metaRotulo}>UTIN · {d.responsavelEmail}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={s.rodape} fixed>
          <Text>
            {d.codigo} · {d.escola}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}
