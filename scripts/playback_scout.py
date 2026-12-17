"""Aquisição de playbacks com trava de licença. Toda ação fica em library/metadata/actions.log.

  pesquisar [termos]  busca no Internet Archive itens CC0/BY/BY-SA e grava em candidates-archive.json
  baixar              baixa os candidatos aprovados (licença permitida + evidência + link direto)
  verificar           confere licença e arquivo de cada item do catálogo
  duplicados          aponta arquivos idênticos
  catalogo            lista o catálogo

Candidatos da busca automática NÃO são baixados sozinhos: precisam de "approved": true
(revisão do license-auditor ou sua), porque a licença declarada por quem enviou pode estar errada.
"""
import datetime
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
LIB = ROOT / "library"
META = LIB / "metadata"
CATALOG = META / "catalog.json"
ALLOWED = [
    (r"creativecommons\.org/publicdomain/zero/", "CC0"),
    (r"creativecommons\.org/publicdomain/mark/", "Domínio público"),
    (r"creativecommons\.org/licenses/by/(\d\.\d)", "CC BY"),
    (r"creativecommons\.org/licenses/by-sa/(\d\.\d)", "CC BY-SA"),
]
UA = {"User-Agent": "groove-lab/0.1 (estudo pessoal)"}
MAX_BYTES = 80_000_000


def log(msg):
    META.mkdir(parents=True, exist_ok=True)
    line = f"{datetime.datetime.now().isoformat(timespec='seconds')} {msg}"
    print(line, flush=True)
    with open(META / "actions.log", "a", encoding="utf-8") as f:
        f.write(line + "\n")


def classify(url: str):
    """Nome da licença se permitida (baixar + editar + mudar andamento); senão None."""
    for pattern, name in ALLOWED:
        m = re.search(pattern, url or "")
        if m:
            return f"{name} {m[1]}" if m.groups() else name
    return None


def load(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90)


def search(terms):
    terms = terms or ["jazz backing track no bass", "funk backing track", "soul backing track instrumental", "bassless backing track"]
    found = []
    for t in terms:
        q = f'({t}) AND mediatype:audio AND licenseurl:(*publicdomain* OR *licenses\\/by\\/* OR *licenses\\/by-sa\\/*)'
        url = "https://archive.org/advancedsearch.php?" + urllib.parse.urlencode(
            [("q", q), ("fl[]", "identifier"), ("fl[]", "title"), ("fl[]", "creator"), ("fl[]", "licenseurl"), ("rows", 15), ("output", "json")])
        docs = json.load(fetch(url))["response"]["docs"]
        log(f"pesquisa '{t}': {len(docs)} resultados")
        for d in docs:
            if classify(d.get("licenseurl", "")):
                found.append({"title": d.get("title"), "author": str(d.get("creator", "desconhecido")), "genre": "a-classificar",
                              "pageUrl": f"https://archive.org/details/{d['identifier']}", "fileUrl": None,
                              "licenseUrl": d["licenseurl"], "license": classify(d["licenseurl"]),
                              "licenseEvidence": "campo licenseurl da API do Internet Archive", "bassPresent": "unknown", "approved": False})
    save(META / "candidates-archive.json", {"checkedAt": datetime.date.today().isoformat(), "candidates": found})
    log(f"{len(found)} candidatos gravados em candidates-archive.json (nenhum baixado)")


def candidates():
    out = list(load(META / "research-candidates.json", {}).get("candidates", []))
    out += [c for c in load(META / "candidates-archive.json", {}).get("candidates", []) if c.get("approved")]
    return out


def mix_without_bass(c, dest):
    """Baixa os stems (menos o baixo) e mixa com FFmpeg. Só para licenças que permitem editar."""
    with tempfile.TemporaryDirectory() as tmp:
        paths = []
        for i, url in enumerate(c["stemsSemBaixo"]):
            p = Path(tmp) / f"s{i}.flac"
            with urllib.request.urlopen(urllib.request.Request(url, headers={**UA, "Referer": c["pageUrl"]}), timeout=300) as r:
                p.write_bytes(r.read(MAX_BYTES))
            paths.append(p)
        inputs = [x for p in paths for x in ("-i", str(p))]
        graph = f"amix=inputs={len(paths)}:duration=longest:normalize=0,alimiter=limit=0.95"
        subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", graph, "-b:a", "192k", str(dest)], check=True)
    log(f"MIXADO sem baixo: {dest.name} ({len(paths)} stems)")


def download():
    catalog = load(CATALOG, {"items": []})
    have = {i["sourceUrl"] for i in catalog["items"]}
    for c in candidates():
        name, lic = c.get("title", "?"), classify(c.get("licenseUrl", ""))
        if c.get("approved") is False:
            continue
        if not lic:
            log(f"RECUSADO (licença não permitida: {c.get('licenseUrl')}): {name}"); continue
        if not (c.get("fileUrl") and c.get("licenseEvidence") and c.get("author") and c.get("pageUrl")):
            log(f"PENDENTE (falta link direto, autor ou evidência): {name}"); continue
        if not c["fileUrl"].startswith("https://"):
            log(f"RECUSADO (link sem https): {name}"); continue
        if c["fileUrl"] in have:
            continue
        referer = {**UA, "Referer": c["pageUrl"]}
        ext = Path(urllib.parse.urlparse(c["fileUrl"]).path).suffix.lower()
        if ext not in {".mp3", ".ogg", ".flac", ".wav", ".m4a", ".oga", ".opus"}:
            log(f"RECUSADO (não é áudio: {ext}): {name}"); continue
        genre = c.get("genre") if c.get("genre") in {"jazz", "funk", "soul-rnb"} else "others"
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:50] or "faixa"
        slug += "-" + hashlib.sha1(c["fileUrl"].encode()).hexdigest()[:6]
        dest = LIB / "playbacks" / genre / (slug + ext)
        try:
            with urllib.request.urlopen(urllib.request.Request(c["fileUrl"], headers=referer), timeout=300) as r:
                data = r.read(MAX_BYTES + 1)
                ctype = r.headers.get("Content-Type", "")
            if len(data) > MAX_BYTES or "text/html" in ctype:
                log(f"RECUSADO (grande demais ou não é áudio): {name}"); continue
        except Exception as e:
            log(f"FALHA ao baixar {name}: {e}"); continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        catalog["items"].append({
            "id": slug, "title": name, "author": c["author"], "genre": genre, "pageUrl": c["pageUrl"], "sourceUrl": c["fileUrl"],
            "license": lic, "licenseUrl": c["licenseUrl"], "licenseEvidence": c["licenseEvidence"],
            "attribution": f"{name} — {c['author']} — {lic} — {c['pageUrl']}",
            "bassPresent": {"no": "não (segundo a fonte)", "yes": "sim"}.get(c.get("bassPresent"), "não confirmado"),
            "bassEvidence": c.get("bassEvidence"), "notes": c.get("notes"), "checkedAt": datetime.date.today().isoformat(),
            "file": dest.relative_to(LIB).as_posix(), "sha256": hashlib.sha256(data).hexdigest(), "analysis": None,
        })
        if c.get("stemsSemBaixo"):
            try:
                minus = dest.with_name(dest.stem + "-sem-baixo.mp3")
                mix_without_bass(c, minus)
                item = catalog["items"][-1]
                item.update(originalFile=item["file"], file=minus.relative_to(LIB).as_posix(), bassPresent="não (mixado sem o stem de baixo)",
                            sha256=hashlib.sha256(minus.read_bytes()).hexdigest())
            except Exception as e:
                log(f"FALHA ao mixar stems de {name} (fica a mixagem completa): {e}")
        save(CATALOG, catalog)
        log(f"BAIXADO {name} [{lic}] -> {dest.relative_to(ROOT).as_posix()} ({len(data)//1024} kB)")
    save(CATALOG, catalog)
    save(META / "licenses.json", [{k: i[k] for k in ("id", "author", "license", "licenseUrl", "licenseEvidence", "attribution", "checkedAt")} for i in catalog["items"]])
    log(f"catálogo: {len(catalog['items'])} gravações")


def verify():
    for it in load(CATALOG, {"items": []})["items"]:
        problems = []
        if not classify(it["licenseUrl"]):
            problems.append("licença não permitida")
        if not (LIB / it["file"]).exists():
            problems.append("arquivo ausente")
        m = re.search(r"archive\.org/details/([^/?#]+)", it["pageUrl"])
        if m:
            now = json.load(fetch(f"https://archive.org/metadata/{m[1]}")).get("metadata", {}).get("licenseurl")
            if classify(now) != it["license"]:
                problems.append(f"licença na fonte mudou: {now}")
        log(f"verificação {it['id']}: {'; '.join(problems) or 'ok'}")


def duplicates():
    seen = {}
    for f in (LIB / "playbacks").rglob("*"):
        if f.is_file():
            seen.setdefault(hashlib.sha256(f.read_bytes()).hexdigest(), []).append(f.name)
    dups = [v for v in seen.values() if len(v) > 1]
    print("Duplicados:", dups or "nenhum")


if __name__ == "__main__":
    cmd, rest = (sys.argv[1] if len(sys.argv) > 1 else "catalogo"), sys.argv[2:]
    if cmd == "pesquisar":
        search(rest)
    elif cmd == "baixar":
        download()
    elif cmd == "verificar":
        verify()
    elif cmd == "duplicados":
        duplicates()
    else:
        for i in load(CATALOG, {"items": []})["items"]:
            print(f"{i['genre']:9} {i['license']:12} {i['title']} — {i['author']}")
