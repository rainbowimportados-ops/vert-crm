import { describe, expect, it } from "vitest";
import { fraseControle, lerTodasAsPaginas, resumirLeads, type LeadControle } from "./controle";

const AGORA = new Date(2026, 11, 22, 12); // 22 de dezembro de 2026

const lead = (dia: string, source: string, status = "em_atendimento", utm: Record<string, unknown> | null = null): LeadControle => ({
  status,
  source,
  utm,
  created_at: `${dia}T15:00:00`,
});

describe("resumo do Controle", () => {
  it("separa os três últimos meses e conta por origem", () => {
    const r = resumirLeads(
      [
        lead("2026-12-10", "anuncio:meta"),
        lead("2026-12-11", "anuncio:meta"),
        lead("2026-12-12", "site:digital_card"),
        lead("2026-11-05", "site:landing"),
        lead("2026-10-20", "site:digital_card"),
        lead("2026-08-01", "site:landing"), // fora da janela de três meses
      ],
      AGORA,
    );
    expect(r.meses.map((m) => [m.nome, m.total])).toEqual([["outubro", 1], ["novembro", 1], ["dezembro", 3]]);
    expect(r.meses[2].porOrigem).toEqual({ meta_ads: 2, digital_card: 1 });
    expect(r.origens).toEqual(["meta_ads", "digital_card", "landing"]);
    expect(r.total).toBe(6);
  });

  it("conta o funil com todos os leads, inclusive os antigos", () => {
    const r = resumirLeads(
      [lead("2026-12-10", "site:landing", "novo"), lead("2026-03-10", "site:landing", "finalizado"), lead("2026-12-01", "whatsapp", "status_desconhecido")],
      AGORA,
    );
    expect(r.funil).toEqual({ novo: 2, em_atendimento: 0, aguardando: 0, finalizado: 1, perdido: 0 });
  });

  it("reconhece anúncio do Google pelo clique, mesmo vindo pelo site", () => {
    const r = resumirLeads([lead("2026-12-10", "site:landing", "novo", { gclid: "abc" })], AGORA);
    expect(r.meses[2].porOrigem).toEqual({ google_ads: 1 });
  });

  it("vira o ano sem perder os meses anteriores", () => {
    const r = resumirLeads([lead("2026-12-30", "site:landing")], new Date(2027, 0, 5, 12));
    expect(r.meses.map((m) => m.chave)).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(r.meses[1].total).toBe(1);
  });
});

describe("frase do Controle", () => {
  it("diz o mês, quem espera atendimento e a principal origem", () => {
    const r = resumirLeads(
      [lead("2026-12-10", "anuncio:meta", "novo"), lead("2026-12-11", "anuncio:meta"), lead("2026-12-12", "site:landing"), lead("2026-11-05", "site:landing")],
      AGORA,
    );
    expect(fraseControle(r)).toEqual({
      principal: "3 leads em dezembro.",
      alerta: "1 ainda espera o primeiro atendimento.",
      apoio: "Anúncio Meta foi a principal origem do mês, com 2 de 3. Novembro fechou com 1.",
    });
  });

  it("não inventa alerta nem origem quando não há leads", () => {
    expect(fraseControle(resumirLeads([], AGORA))).toEqual({ principal: "Nenhum lead em dezembro até agora.", alerta: null, apoio: null });
  });
});

describe("leitura de todas as páginas", () => {
  const banco = Array.from({ length: 2500 }, (_, i) => i);
  const buscar = (pedidos: Array<[number, number]>) => async (de: number, ate: number) => {
    pedidos.push([de, ate]);
    return banco.slice(de, ate + 1);
  };

  it("continua pedindo até vir uma página vazia", async () => {
    const pedidos: Array<[number, number]> = [];
    const tudo = await lerTodasAsPaginas(buscar(pedidos), 1000);
    expect(tudo).toHaveLength(2500);
    expect(tudo[2499]).toBe(2499);
    expect(pedidos).toEqual([[0, 999], [1000, 1999], [2000, 2999], [2500, 3499]]);
  });

  it("lê tudo mesmo quando o servidor devolve menos linhas do que o pedido", async () => {
    const TETO_DO_SERVIDOR = 400;
    const tudo = await lerTodasAsPaginas(async (de, ate) => banco.slice(de, Math.min(ate + 1, de + TETO_DO_SERVIDOR)), 1000);
    expect(tudo).toEqual(banco);
  });

  it("devolve vazio quando não há nada", async () => {
    expect(await lerTodasAsPaginas(async () => [], 1000)).toEqual([]);
  });
});
