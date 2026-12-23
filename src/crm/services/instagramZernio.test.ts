import { describe, expect, it } from "vitest";
import {
  perfisDaResposta,
  publicacoesDaResposta,
} from "../../../supabase/functions/sincronizar-instagram/zernio";

// Formato real das respostas da Zernio em 23/12/2026, com valores de exemplo.
const conta = (extra: Record<string, unknown> = {}) => ({
  _id: "aaaaaaaaaaaaaaaaaaaaaaaa",
  platform: "instagram",
  username: "institutovert.br",
  displayName: "Instituto VERT",
  isActive: true,
  currentFollowers: 11423.0,
  accountStats: { followsCount: 3139.0, mediaCount: 190.0 },
  ...extra,
});
const PEDIDOS = ["institutovert.br", "dra.anitaalmeida"];

const post = (extra: Record<string, unknown> = {}) => ({
  _id: "bbbbbbbbbbbbbbbbbbbbbbbb",
  platform: "instagram",
  publishedAt: "2026-12-14T13:24:27.000Z",
  platformPostUrl: "https://www.instagram.com/p/Dg7jYtjBkUu/",
  thumbnailUrl: "https://media.zernio.com/media/external-posts/exemplo.jpg",
  mediaType: "image",
  mediaProductType: "FEED",
  platforms: [{ platform: "instagram", platformPostId: "17973014511214066" }],
  ...extra,
});

describe("perfisDaResposta", () => {
  it("lê seguidores, seguindo e posts do perfil conectado", () => {
    const perfis = perfisDaResposta({ accounts: [conta()] }, PEDIDOS);
    expect(perfis.get("institutovert.br")).toEqual({
      usuario: "institutovert.br",
      contaId: "aaaaaaaaaaaaaaaaaaaaaaaa",
      nome: "Instituto VERT",
      seguidores: 11423,
      seguindo: 3139,
      publicacoes: 190,
    });
  });

  it("perfil que não está conectado simplesmente não aparece", () => {
    const perfis = perfisDaResposta({ accounts: [conta()] }, PEDIDOS);
    expect(perfis.has("dra.anitaalmeida")).toBe(false);
    expect(perfis.size).toBe(1);
  });

  it("ignora outra rede, outro perfil e conta inativa", () => {
    const perfis = perfisDaResposta(
      {
        accounts: [
          conta({ platform: "whatsapp", username: "+55 16 99999-0000" }),
          conta({ username: "perfil.de.terceiro" }),
          conta({ isActive: false }),
        ],
      },
      PEDIDOS,
    );
    expect(perfis.size).toBe(0);
  });

  it("na dúvida não grava: números ausentes, zerados ou quebrados", () => {
    for (const ruim of [
      { currentFollowers: 0 },
      { currentFollowers: null },
      { currentFollowers: 11423.5 },
      { accountStats: { followsCount: 3139 } },
      { accountStats: null },
      { _id: "" },
    ]) {
      expect(perfisDaResposta({ accounts: [conta(ruim)] }, PEDIDOS).size).toBe(0);
    }
  });

  it("resposta de erro ou sem lista devolve vazio", () => {
    expect(perfisDaResposta({ error: "limite do plano" }, PEDIDOS).size).toBe(0);
    expect(perfisDaResposta(null, PEDIDOS).size).toBe(0);
    expect(perfisDaResposta("upgrade your plan", PEDIDOS).size).toBe(0);
  });

  it("aceita o nome de usuário com @ e em maiúsculas", () => {
    const perfis = perfisDaResposta({ accounts: [conta({ username: "@InstitutoVert.BR" })] }, PEDIDOS);
    expect(perfis.has("institutovert.br")).toBe(true);
  });
});

describe("publicacoesDaResposta", () => {
  it("deixa os stories de fora e mantém feed e reels", () => {
    const lidas = publicacoesDaResposta(
      {
        posts: [
          post({
            mediaProductType: "STORY",
            mediaType: "video",
            platformPostUrl: "https://www.instagram.com/stories/institutovert.br/4058554606067887753",
            platforms: [{ platformPostId: "17962024311277261" }],
          }),
          post({
            mediaProductType: "REELS",
            mediaType: "video",
            publishedAt: "2026-12-23T14:48:49.000Z",
            platformPostUrl: "https://www.instagram.com/reel/DhS4Lk4MfyW/",
            platforms: [{ platformPostId: "18120828764015083" }],
          }),
          post(),
        ],
      },
      6,
    );
    expect(lidas.map((p) => p.id)).toEqual(["18120828764015083", "17973014511214066"]);
    expect(lidas[0]).toEqual({
      id: "18120828764015083",
      link: "https://www.instagram.com/reel/DhS4Lk4MfyW/",
      capa: "https://media.zernio.com/media/external-posts/exemplo.jpg",
      tipo: "VIDEO",
      data: "2026-12-23T14:48:49.000Z",
    });
  });

  it("ordena da mais nova para a mais antiga e respeita o limite", () => {
    const posts = [1, 2, 3, 4, 5, 6, 7, 8].map((dia) =>
      post({ publishedAt: `2026-12-0${dia}T10:00:00.000Z`, platforms: [{ platformPostId: `100${dia}` }] }),
    );
    const lidas = publicacoesDaResposta({ posts }, 6);
    expect(lidas).toHaveLength(6);
    expect(lidas[0].id).toBe("1008");
    expect(lidas[5].id).toBe("1003");
  });

  it("descarta item sem capa https, sem link do Instagram ou com id estranho", () => {
    const lidas = publicacoesDaResposta(
      {
        posts: [
          post({ thumbnailUrl: null }),
          post({ thumbnailUrl: "http://sem-https.exemplo/capa.jpg" }),
          post({ platformPostUrl: "https://outro-site.exemplo/p/abc/" }),
          post({ platforms: [{ platformPostId: "../../fora" }] }),
          post({ platform: "facebook" }),
        ],
      },
      6,
    );
    expect(lidas).toEqual([]);
  });

  it("resposta sem lista devolve vazio", () => {
    expect(publicacoesDaResposta({ error: "x" }, 6)).toEqual([]);
    expect(publicacoesDaResposta(undefined, 6)).toEqual([]);
  });
});

// ---- Windsor: a fonte de reserva.
import {
  bioESiteDaWindsor,
  perfilDaWindsor,
  publicacoesDaWindsor,
} from "../../../supabase/functions/sincronizar-instagram/windsor";

const linhaPerfil = (extra: Record<string, unknown> = {}) => ({
  username: "dra.anitaalmeida",
  name: " Dra. Anita Almeida ",
  followers_count: 20364,
  follows_count: 960,
  media_count: 1984,
  biography: "Lentes em resina naturais",
  website: "https://institutovert.app/",
  ...extra,
});

describe("perfilDaWindsor", () => {
  it("lê o perfil pelo username exato", () => {
    expect(perfilDaWindsor([linhaPerfil()], "dra.anitaalmeida")).toEqual({
      usuario: "dra.anitaalmeida",
      nome: "Dra. Anita Almeida",
      seguidores: 20364,
      seguindo: 960,
      publicacoes: 1984,
    });
  });

  it("frase de upgrade no lugar dos dados não vira perfil", () => {
    const pausado = [{ username: "Uh-oh! These are not your real numbers", followers_count: "upgrade" }];
    expect(perfilDaWindsor(pausado, "dra.anitaalmeida")).toBeNull();
    expect(perfilDaWindsor([linhaPerfil({ followers_count: "upgrade" })], "dra.anitaalmeida")).toBeNull();
    expect(perfilDaWindsor(null, "dra.anitaalmeida")).toBeNull();
    expect(perfilDaWindsor("erro", "dra.anitaalmeida")).toBeNull();
  });
});

describe("bioESiteDaWindsor", () => {
  it("devolve bio e link quando o perfil veio", () => {
    expect(bioESiteDaWindsor([linhaPerfil()], "dra.anitaalmeida")).toEqual({
      bio: "Lentes em resina naturais",
      site: "https://institutovert.app/",
    });
  });

  it("sem o perfil, ou com campo vazio, não manda nada para não apagar o que está gravado", () => {
    expect(bioESiteDaWindsor([linhaPerfil()], "institutovert.br")).toEqual({});
    expect(bioESiteDaWindsor(null, "dra.anitaalmeida")).toEqual({});
    expect(bioESiteDaWindsor([linhaPerfil({ biography: "  ", website: null })], "dra.anitaalmeida")).toEqual({});
    expect(bioESiteDaWindsor([linhaPerfil({ website: "javascript:alert(1)" })], "dra.anitaalmeida")).toEqual({
      bio: "Lentes em resina naturais",
    });
  });
});

describe("publicacoesDaWindsor", () => {
  const midia = (extra: Record<string, unknown> = {}) => ({
    username: "dra.anitaalmeida",
    media_id: "18000000000000001",
    media_type: "IMAGE",
    timestamp: "2026-12-20T10:00:00+0000",
    media_permalink: "https://www.instagram.com/p/AbCdEf/",
    media_url: "https://cdn.exemplo/imagem.jpg",
    media_thumbnail_url: null,
    ...extra,
  });

  it("usa a miniatura do vídeo e a imagem da foto, só do perfil pedido", () => {
    const lidas = publicacoesDaWindsor(
      [
        midia(),
        midia({ media_id: "18000000000000002", media_type: "VIDEO", timestamp: "2026-12-22T10:00:00+0000", media_url: "https://cdn.exemplo/video.mp4", media_thumbnail_url: "https://cdn.exemplo/capa.jpg", media_permalink: "https://www.instagram.com/reel/XyZ/" }),
        midia({ username: "institutovert.br", media_id: "18000000000000003" }),
      ],
      "dra.anitaalmeida",
      6,
    );
    expect(lidas.map((p) => [p.id, p.capa])).toEqual([
      ["18000000000000002", "https://cdn.exemplo/capa.jpg"],
      ["18000000000000001", "https://cdn.exemplo/imagem.jpg"],
    ]);
  });

  it("vídeo sem miniatura fica de fora, assim como resposta que não é lista", () => {
    expect(publicacoesDaWindsor([midia({ media_type: "VIDEO", media_url: "https://cdn.exemplo/video.mp4" })], "dra.anitaalmeida", 6)).toEqual([]);
    expect(publicacoesDaWindsor({ erro: "x" }, "dra.anitaalmeida", 6)).toEqual([]);
  });
});
