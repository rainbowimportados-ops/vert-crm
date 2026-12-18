#!/usr/bin/env python3
"""Gera dist/painel.html: painel para achar, ler, baixar e editar tudo o que está no cérebro,
com a linha do tempo (registro de decisões + histórico do git).

Roda sozinho junto com gerar_contexto.py. Abra o arquivo no navegador: não precisa de internet
para ler; "Editar" e "Histórico" abrem o GitHub.
"""
import json
import re
import subprocess
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DIST = RAIZ / "dist"
PULAR = {"dist", "ferramentas", ".git"}
REPO = "https://github.com/rainbowimportados-ops/vert-cerebro"
AREAS = {
    "00-inicio": "Início", "01-clinica": "Clínica", "02-servicos": "Serviços",
    "03-atendimento": "Atendimento", "04-marketing": "Marketing", "05-financeiro": "Financeiro",
    "06-processos": "Processos", "07-automacoes": "Automações", "08-registro": "Registro",
}
PENDENCIA = re.compile(r"\[(PREENCHER|CONFIRMAR)[^\]]*\]")


def git(*args):
    try:
        return subprocess.run(["git", *args], cwd=RAIZ, capture_output=True, text=True, check=True).stdout
    except (subprocess.CalledProcessError, FileNotFoundError):
        return ""


def historico_arquivo(rel):
    linhas = git("log", "--follow", "--format=%ad\t%s", "--date=short", "--", str(rel)).splitlines()
    return [l.split("\t", 1) for l in linhas if "\t" in l]


def documentos():
    docs = []
    for p in sorted(RAIZ.rglob("*")):
        rel = p.relative_to(RAIZ)
        if not p.is_file() or rel.parts[0] in PULAR or any(x.startswith(".") or x == "__pycache__" for x in rel.parts):
            continue
        area = rel.parts[0] if len(rel.parts) > 1 else "raiz"
        hist = historico_arquivo(rel)
        doc = {
            "caminho": str(rel), "area": area, "area_nome": AREAS.get(area, "Geral"),
            "nome": p.name, "tipo": "md" if p.suffix == ".md" else "arquivo",
            "atualizado": hist[0][0] if hist else "", "criado": hist[-1][0] if hist else "",
            "alteracoes": len(hist), "historico": hist[:30],
        }
        if doc["tipo"] == "md":
            texto = p.read_text(encoding="utf-8")
            doc["titulo"] = next((l.lstrip("# ").strip() for l in texto.splitlines() if l.startswith("#")), p.stem)
            doc["conteudo"] = texto
            doc["pendencias"] = len(PENDENCIA.findall(texto))
        else:
            doc["titulo"] = p.name
            doc["tamanho"] = p.stat().st_size
        docs.append(doc)
    return docs


def decisoes():
    p = RAIZ / "08-registro" / "decisoes.md"
    if not p.exists():
        return []
    linhas = []
    for l in p.read_text(encoding="utf-8").splitlines():
        cel = [c.strip() for c in l.strip().strip("|").split("|")]
        if len(cel) >= 4 and re.match(r"\d{4}-\d{2}-\d{2}", cel[0]):
            linhas.append({"data": cel[0], "oque": cel[1], "porque": cel[2], "quem": cel[3]})
    return linhas


def commits():
    saida = git("log", "--format=@@%h\t%ad\t%an\t%s", "--date=short", "--name-only")
    lista = []
    for bloco in saida.split("@@")[1:]:
        cab, *arqs = bloco.strip().splitlines()
        h, data, autor, msg = (cab.split("\t") + ["", "", "", ""])[:4]
        lista.append({"hash": h, "data": data, "autor": autor, "msg": msg,
                      "arquivos": [a for a in arqs if a and not a.startswith("dist/")]})
    return lista


def main(web_saida=None):
    DIST.mkdir(exist_ok=True)
    dados = {"web": bool(web_saida),
        "gerado_em": datetime.now().strftime("%d/%m/%Y %H:%M"), "repo": REPO, "areas": AREAS,
        "docs": documentos(), "decisoes": decisoes(), "commits": commits(),
    }
    modelo = (Path(__file__).parent / "painel_modelo.html").read_text(encoding="utf-8")
    js = json.dumps(dados, ensure_ascii=False).replace("</", "<\\/")
    destino = Path(web_saida) if web_saida else DIST / "painel.html"
    destino.write_text(modelo.replace("/*__DADOS__*/null", js), encoding="utf-8")
    print(f"painel: {len(dados['docs'])} arquivos, {len(dados['decisoes'])} decisões → {destino}")


if __name__ == "__main__":
    import sys
    # --web ARQUIVO: versão para publicar online (baixar e imagens abrem no GitHub).
    main(sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == "--web" else None)
