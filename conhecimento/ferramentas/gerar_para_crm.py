#!/usr/bin/env python3
"""Gera supabase/functions/_shared/conhecimento-clinica.ts a partir do cérebro.

É o conhecimento que o copiloto comercial do CRM (crm-ativacao) recebe junto com a
skill VERT Closer. O copiloto fala com a recepção, que revisa antes de enviar, então
entram também os textos marcados como "uso interno": o modelo é avisado de que eles
orientam a equipe e não vão para o paciente.

Ficam de fora: 08-registro (histórico de decisões), prompts de outros bots e as
notas de fotos do marketing.

Uso: python3 conhecimento/ferramentas/gerar_para_crm.py
"""
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ.parent / "supabase" / "functions" / "_shared" / "conhecimento-clinica.ts"
PULAR_PASTAS = {"dist", "ferramentas", ".git", "08-registro"}
PULAR_PARTES = {"prompts", "fotos"}


def arquivos():
    for p in sorted(RAIZ.rglob("*.md")):
        rel = p.relative_to(RAIZ)
        if rel.parts[0] in PULAR_PASTAS or rel.name == "README.md" or PULAR_PARTES & set(rel.parts):
            continue
        yield rel, p.read_text(encoding="utf-8").strip()


def main():
    partes = [
        "# CONHECIMENTO DA CLÍNICA (Vert Cérebro)",
        "Fonte oficial e atual sobre a clínica: endereços, horários, equipe, procedimentos, cursos,"
        " pagamento, tom de voz, objeções e processos. Trechos marcados como uso interno orientam a"
        " recepção e nunca entram na mensagem ao paciente.",
    ]
    total = 0
    for rel, texto in arquivos():
        partes.append(f"\n<!-- fonte: conhecimento/{rel.as_posix()} -->\n{texto}")
        total += 1
    conteudo = "\n".join(partes) + "\n"
    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    SAIDA.write_text(
        "// Gerado por conhecimento/ferramentas/gerar_para_crm.py. Não edite aqui:\n"
        "// edite os .md de conhecimento/ e rode o gerador de novo.\n"
        f"export const CONHECIMENTO_CLINICA: string = {json.dumps(conteudo, ensure_ascii=False)};\n",
        encoding="utf-8",
    )
    print(f"{total} arquivos, {len(conteudo)} caracteres → {SAIDA.relative_to(RAIZ.parent)}")


if __name__ == "__main__":
    main()
