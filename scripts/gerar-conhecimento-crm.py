#!/usr/bin/env python3
"""Gera supabase/functions/_shared/conhecimento-clinica.ts a partir do Vert Cérebro.

O cérebro oficial da clínica é o repositório `vert-cerebro` (é lá que se edita e onde a
Base Vert grava). Este script lê uma cópia local dele e gera o conhecimento que o
copiloto comercial do CRM (crm-ativacao) recebe junto com a skill VERT Closer.

O copiloto fala com a recepção, que revisa antes de enviar, então entram também os
textos marcados como "uso interno": o modelo é avisado de que eles orientam a equipe e
não vão para o paciente.

Ficam de fora: 08-registro (histórico de decisões), 09-acervo, 10-projetos, os prompts de
outros bots, as notas de fotos do marketing e os arquivos internos de PULAR_ARQUIVOS
(o vert-crm é público).

Uso (com o vert-cerebro atualizado por `git pull`):
    python3 scripts/gerar-conhecimento-crm.py [caminho do vert-cerebro]

Sem caminho, usa a variável CEREBRO_DIR ou, se não houver, ../vert-cerebro ao lado deste
repositório.
"""
import json
import os
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SAIDA = REPO / "supabase" / "functions" / "_shared" / "conhecimento-clinica.ts"
PULAR_PASTAS = {"dist", "ferramentas", ".git", ".github", ".claude", "08-registro", "09-acervo", "10-projetos"}
PULAR_PARTES = {"prompts", "fotos"}
# Internos e sem uso para vendas. O vert-crm é público e este conhecimento vai para o código.
PULAR_ARQUIVOS = {
    "01-clinica/contratos-equipe.md",
    "06-processos/rotina-recepcao.md",
    "07-automacoes/mapa-sistemas.md",
}


def pasta_do_cerebro() -> Path:
    if len(sys.argv) > 1:
        return Path(sys.argv[1]).resolve()
    if os.environ.get("CEREBRO_DIR"):
        return Path(os.environ["CEREBRO_DIR"]).resolve()
    return (REPO.parent / "vert-cerebro").resolve()


def arquivos(raiz: Path):
    for p in sorted(raiz.rglob("*.md")):
        rel = p.relative_to(raiz)
        if (
            rel.parts[0] in PULAR_PASTAS
            or rel.name == "README.md"
            or PULAR_PARTES & set(rel.parts)
            or rel.as_posix() in PULAR_ARQUIVOS
        ):
            continue
        yield rel, p.read_text(encoding="utf-8").strip()


def main():
    raiz = pasta_do_cerebro()
    if not (raiz / "00-inicio").is_dir():
        sys.exit(f"Não achei o vert-cerebro em {raiz}. Clone-o ou passe o caminho como argumento.")
    partes = [
        "# CONHECIMENTO DA CLÍNICA (Vert Cérebro)",
        "Fonte oficial e atual sobre a clínica: endereços, horários, equipe, procedimentos, cursos,"
        " pagamento, tom de voz, objeções e processos. Trechos marcados como uso interno orientam a"
        " recepção e nunca entram na mensagem ao paciente.",
    ]
    total = 0
    for rel, texto in arquivos(raiz):
        partes.append(f"\n<!-- fonte: vert-cerebro/{rel.as_posix()} -->\n{texto}")
        total += 1
    conteudo = "\n".join(partes) + "\n"
    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    SAIDA.write_text(
        "// Gerado por scripts/gerar-conhecimento-crm.py a partir do repositório vert-cerebro.\n"
        "// Não edite aqui: edite o vert-cerebro e rode o gerador de novo.\n"
        f"export const CONHECIMENTO_CLINICA: string = {json.dumps(conteudo, ensure_ascii=False)};\n",
        encoding="utf-8",
    )
    print(f"{total} arquivos, {len(conteudo)} caracteres → {SAIDA.relative_to(REPO)}")


if __name__ == "__main__":
    main()
