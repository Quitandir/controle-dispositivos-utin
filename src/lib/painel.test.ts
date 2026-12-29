import { describe, expect, it } from "vitest";
import { dataBrasilia, diasSemUso } from "./painel";

describe("diasSemUso", () => {
  it("conta os dias corridos quando o intervalo não passa por janeiro", () => {
    expect(diasSemUso("2026-09-01", "2026-12-08")).toBe(98);
  });

  it("devolve zero no mesmo dia e com data futura", () => {
    expect(diasSemUso("2026-12-08", "2026-12-08")).toBe(0);
    expect(diasSemUso("2026-12-09", "2026-12-08")).toBe(0);
  });

  it("não conta os 31 dias de janeiro quando o intervalo passa por ele inteiro", () => {
    // 20/12 → 10/03: 80 dias corridos, 49 sem janeiro
    expect(diasSemUso("2026-12-20", "2027-03-10")).toBe(49);
  });

  it("não conta só a parte de janeiro que está dentro do intervalo", () => {
    expect(diasSemUso("2027-01-10", "2027-02-05")).toBe(5); // 11 a 31/01 ficam fora
    expect(diasSemUso("2026-12-25", "2027-01-15")).toBe(6); // 26 a 31/12
    expect(diasSemUso("2027-01-05", "2027-01-20")).toBe(0);
  });

  it("desconta um janeiro por ano quando o intervalo atravessa vários anos", () => {
    // 01/12/2025 → 01/03/2027: 455 dias corridos, menos jan/2026 e jan/2027
    expect(diasSemUso("2025-12-01", "2027-03-01")).toBe(455 - 62);
  });

  it("considera 29 de fevereiro nos anos bissextos", () => {
    expect(diasSemUso("2028-02-01", "2028-03-01")).toBe(29);
  });
});

describe("dataBrasilia", () => {
  it("usa o fuso de Brasília, não o UTC", () => {
    // 02h UTC de 09/12 ainda é 08/12 em Brasília (UTC−3)
    expect(dataBrasilia(new Date("2026-12-09T02:00:00Z"))).toBe("2026-12-08");
  });
});
