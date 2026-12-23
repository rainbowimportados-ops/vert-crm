import { describe, expect, it } from "vitest";
import { loginComRetorno, telaDeConfiguracao } from "./tela-config";

describe("telaDeConfiguracao", () => {
  it("aceita as telas que têm link direto", () => {
    expect(telaDeConfiguracao("whatsapp")).toBe("whatsapp");
    expect(telaDeConfiguracao("automations")).toBe("automations");
    expect(telaDeConfiguracao("gastos")).toBe("gastos");
    expect(telaDeConfiguracao("integrations")).toBe("integrations");
  });

  it("ignora valor ausente, vazio ou desconhecido", () => {
    expect(telaDeConfiguracao(null)).toBeNull();
    expect(telaDeConfiguracao(undefined)).toBeNull();
    expect(telaDeConfiguracao("")).toBeNull();
    expect(telaDeConfiguracao("permissions")).toBeNull();
    expect(telaDeConfiguracao("<script>")).toBeNull();
  });
});

describe("loginComRetorno", () => {
  it("leva o link direto para depois do login", () => {
    expect(loginComRetorno("?config=gastos")).toBe("/login?next=%2F%3Fconfig%3Dgastos");
    expect(loginComRetorno("?utm=x&config=whatsapp")).toBe("/login?next=%2F%3Fconfig%3Dwhatsapp");
  });

  it("sem link direto válido, vai para o login simples", () => {
    expect(loginComRetorno("")).toBe("/login");
    expect(loginComRetorno("?config=permissions")).toBe("/login");
    expect(loginComRetorno("?next=//fora.com")).toBe("/login");
  });
});
