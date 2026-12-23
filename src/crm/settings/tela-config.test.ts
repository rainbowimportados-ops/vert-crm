import { describe, expect, it } from "vitest";
import { telaDeConfiguracao } from "./tela-config";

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
