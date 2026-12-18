#!/usr/bin/env python3
"""Junta todos os .md do cérebro em dist/cerebro.md e dist/cerebro.json."""
import json
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DIST = RAIZ / "dist"
PULAR = {"dist", "ferramentas", ".git"}


def arquivos():
    for p in sorted(RAIZ.rglob("*.md")):
        rel = p.relative_to(RAIZ)
        if rel.parts[0] in PULAR or rel.name == "README.md" or "prompts" in rel.parts:
            continue
        yield rel, p.read_text(encoding="utf-8").strip()


def main():
    DIST.mkdir(exist_ok=True)
    secoes = []
    for rel, texto in arquivos():
        titulo = next((l.lstrip("# ").strip() for l in texto.splitlines() if l.startswith("#")), rel.stem)
        secoes.append({"id": str(rel.with_suffix("")), "area": rel.parts[0], "titulo": titulo, "conteudo": texto})

    gerado = datetime.now().isoformat(timespec="seconds")
    md = [f"<!-- Vert Cérebro — gerado em {gerado}. Não edite: edite as pastas e rode o gerador. -->"]
    md += [f"\n\n<!-- fonte: {s['id']} -->\n{s['conteudo']}" for s in secoes]
    (DIST / "cerebro.md").write_text("".join(md) + "\n", encoding="utf-8")
    (DIST / "cerebro.json").write_text(
        json.dumps({"clinica": "Vert Clínica Odontológica", "gerado_em": gerado, "secoes": secoes},
                   ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(secoes)} seções → dist/cerebro.md e dist/cerebro.json")

    # Painel (dist/painel.html) para achar, ler, baixar e editar tudo, com a linha do tempo.
    import gerar_painel
    gerar_painel.main()


if __name__ == "__main__":
    main()
