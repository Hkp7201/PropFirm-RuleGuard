#!/usr/bin/env python3
"""Build a self-contained dashboard that also works without a local web server."""
from __future__ import annotations
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def one(text, marker, replacement):
    if text.count(marker) != 1:
        raise ValueError(f"Template marker must occur exactly once: {marker}")
    return text.replace(marker, replacement)

def script_json(value):
    # Never allow a scraped string to create an HTML/script closing tag.
    return (json.dumps(value, ensure_ascii=False, separators=(",", ":"))
            .replace("<", "\\u003c").replace(">", "\\u003e")
            .replace("&", "\\u0026").replace("\u2028", "\\u2028")
            .replace("\u2029", "\\u2029"))

def build():
    template=(ROOT/"dashboard.template.html").read_text()
    css=(ROOT/"style.css").read_text()
    engine=(ROOT/"engine.mjs").read_text()
    app=(ROOT/"app.mjs").read_text()
    engine=re.sub(r"^export (?=function )", "", engine, flags=re.M)
    app=one(app,'import {calculate, consistency} from "./engine.mjs";',"")
    embedded={name:json.loads((ROOT/f"data/{name}.json").read_text()) for name in ("catalog","monitor")}
    js="globalThis.RULEGUARD_DATA="+script_json(embedded)+";\n"+engine+"\n"+app
    if re.search(r"</script", js, re.I) or re.search(r"</style", css, re.I):
        raise ValueError("Inline asset contains an unsafe closing tag")
    html=one(template,'<link rel="stylesheet" href="./style.css">',"<style>\n"+css+"\n</style>")
    html=one(html,'<script type="module" src="./app.mjs"></script>',"<script>\n"+js+"\n</script>")
    return html

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    html=build()
    path=ROOT/"index.html"
    if args.check:
        if not path.exists() or path.read_text()!=html:
            raise SystemExit("index.html is stale; run python scripts/build_dashboard.py")
        print("Standalone dashboard is up to date.")
    else:
        path.write_text(html)
        print("Built index.html (all assets and catalog embedded).")

if __name__=="__main__":
    main()
