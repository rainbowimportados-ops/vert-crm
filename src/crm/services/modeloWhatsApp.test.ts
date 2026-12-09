import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { preencherModelo, primeiroNome } from "./sendMessage";

const corpo =
  "Olá, {{1}}! Aqui é a equipe do Instituto Vert. Estamos dando continuidade ao seu atendimento por aqui. Podemos seguir de onde paramos?";

describe("modelo de retomada", () => {
  it("preenche o nome no lugar de {{1}}", () => {
    expect(preencherModelo(corpo, ["Maria"])).toMatch(/^Olá, Maria! Aqui é a equipe/);
  });

  it("deixa a marcação visível quando o campo está vazio", () => {
    expect(preencherModelo(corpo, [""])).toMatch(/^Olá, \{\{1\}\}!/);
  });

  it("usa só o primeiro nome, com a inicial maiúscula", () => {
    expect(primeiroNome("MARIA DA SILVA")).toBe("Maria");
    expect(primeiroNome("  joão  pedro ")).toBe("João");
  });

  it("não usa número de telefone como nome", () => {
    expect(primeiroNome("5511999998888")).toBe("");
    expect(primeiroNome(null)).toBe("");
  });
});
