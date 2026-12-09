import { describe, expect, it } from "vitest";
import { mensagemFalha, tipoDaFalha } from "./falha-ao-salvar";

describe("tipoDaFalha", () => {
  it("reconhece a falha de rede de cada navegador", () => {
    expect(tipoDaFalha(new TypeError("Failed to fetch"))).toBe("conexao"); // Chrome
    expect(tipoDaFalha(new TypeError("Load failed"))).toBe("conexao"); // Safari
    expect(tipoDaFalha(new TypeError("NetworkError when attempting to fetch resource."))).toBe("conexao"); // Firefox
  });

  it("trata como erro do servidor o que não é falha de rede", () => {
    expect(tipoDaFalha(new Error("An error occurred in the Server Components render."))).toBe("servidor");
    expect(tipoDaFalha(new TypeError("Cannot read properties of undefined"))).toBe("servidor");
    expect(tipoDaFalha("qualquer coisa")).toBe("servidor");
  });
});

describe("mensagemFalha", () => {
  it("avisa da falta de conexão só quando é o caso", () => {
    expect(mensagemFalha("conexao")).toMatch(/sem conexão/i);
    expect(mensagemFalha("servidor")).toBe("Não foi possível salvar. Tente de novo.");
  });
});
