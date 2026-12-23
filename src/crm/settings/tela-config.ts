// Link direto para uma tela de Configurações: /?config=whatsapp.
// Fica fora de SettingsWorkspace para o shell validar o valor sem carregar
// o módulo de configurações inteiro (ele é carregado sob demanda).

/** Telas de Configurações que aceitam link direto. */
export const TELAS_COM_LINK = ["whatsapp", "automations", "integrations", "gastos"] as const;
export type TelaDeConfiguracao = (typeof TELAS_COM_LINK)[number];

/** Valida o valor de ?config=; devolve null para qualquer coisa fora da lista. */
export function telaDeConfiguracao(valor: string | null | undefined): TelaDeConfiguracao | null {
  return (TELAS_COM_LINK as readonly string[]).includes(valor ?? "")
    ? (valor as TelaDeConfiguracao)
    : null;
}
