import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// Canal falso com o mesmo comportamento do supabase-js: tirar o canal avisa
// "CLOSED" no callback dele (foi isso que virou um laço de religar por segundo).
type Canal = { nome: string; state: string; cb?: (s: string) => void; on: () => Canal; subscribe: (cb: (s: string) => void) => Canal };
const canais: Canal[] = [];

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: (nome: string) => {
      const c: Canal = {
        nome,
        state: "joining",
        on() { return c; },
        subscribe(cb) {
          c.cb = cb;
          setTimeout(() => { c.state = "joined"; cb("SUBSCRIBED"); }, 10);
          return c;
        },
      };
      canais.push(c);
      return c;
    },
    removeChannel: (c: Canal) => {
      c.state = "closed";
      c.cb?.("CLOSED");
      return Promise.resolve("ok");
    },
  },
}));
vi.mock("../provider/CrmProvider", () => ({ useCrmContext: () => ({ organizationId: "org-1" }) }));
vi.mock("./demo", () => ({ isDemoMode: () => false, DEMO_CONVERSATIONS: [], DEMO_MESSAGES: {} }));
vi.mock("./avatars", () => ({ resolverAvatares: async (x: unknown[]) => x }));

import { useCrmRealtime } from "./conversations";

describe("tempo real do CRM", () => {
  beforeEach(() => { canais.length = 0; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("religa quando o canal cai, sem entrar em laço por causa do canal antigo", async () => {
    const qc = new QueryClient();
    const invalidar = vi.spyOn(qc, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { unmount } = renderHook(() => useCrmRealtime(), { wrapper });

    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(canais).toHaveLength(1);

    // a rede cai uma vez
    await act(async () => { canais[0].state = "errored"; canais[0].cb?.("CHANNEL_ERROR"); });
    // passa bastante tempo: deve religar UMA vez e ficar quieto
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(canais).toHaveLength(2);
    expect(canais[1].state).toBe("joined");
    const recargas = invalidar.mock.calls.length;
    expect(recargas).toBeGreaterThan(0); // recarregou o que chegou enquanto estava fora

    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(canais).toHaveLength(2);
    expect(invalidar.mock.calls.length).toBe(recargas);

    unmount();
  });
});
