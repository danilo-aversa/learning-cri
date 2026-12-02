#!/usr/bin/env python3
"""Check the actual Chromium PDFs, using Poppler. Keep render evidence for review."""
from pathlib import Path
import json
import re
import subprocess
import xml.etree.ElementTree as ET

QA = Path("qa")
OUT = QA / "print"
OUT.mkdir(parents=True, exist_ok=True)
CASES = {
    "manual-a4": ["Demo handbook"],
    "lesson-complete-a4": ["Pilot theory", "Pilot checkpoint", "Review this concept",
                           "Pilot recap", "Final check", "Synthetic example"],
    "reader-components": ["Preparation", "Execution", "Evaluation"],
}

def run(*args):
    return subprocess.check_output(args, text=True)

reports = []
errors = []
for name, markers in CASES.items():
    path = QA / (name + ".pdf")
    if not path.exists():
        errors.append(name + ": missing PDF")
        continue
    info = run("pdfinfo", str(path))
    expected_pages = int(re.search(r"^Pages:\s+(\d+)", info, re.M).group(1))
    root = ET.fromstring(run("pdftotext", "-bbox", str(path), "-"))
    pages = root.findall(".//{*}page")
    report = {"document": name, "pages": len(pages), "word_counts": [], "out_of_page": []}
    if not pages or len(pages) != expected_pages:
        errors.append(name + ": inconsistent page count")
    for number, page in enumerate(pages, 1):
        width, height = float(page.attrib["width"]), float(page.attrib["height"])
        if abs(width - 595.28) > 2 or abs(height - 841.89) > 2:
            errors.append(f"{name}: page {number} is not A4 ({width} x {height})")
        words = page.findall(".//{*}word")
        report["word_counts"].append(len(words))
        if not words:
            errors.append(f"{name}: page {number} has no extractable text; inspect raster")
        for word in words:
            x0, y0, x1, y1 = (float(word.attrib[k]) for k in ("xMin", "yMin", "xMax", "yMax"))
            if x0 < -1 or y0 < -1 or x1 > width + 1 or y1 > height + 1:
                report["out_of_page"].append({"page": number, "word": word.text, "bounds": [x0,y0,x1,y1]})
    if report["out_of_page"]:
        errors.append(name + ": text extends outside the physical page")
    full_text = " ".join(run("pdftotext", str(path), "-").split())
    for marker in markers:
        if marker not in full_text:
            errors.append(name + ": missing expected content: " + marker)
    if name == "lesson-complete-a4":
        rendered_pages = [" ".join(page.split()) for page in run("pdftotext", str(path), "-").split("\f")]
        if not any("Which activity concerns coordinating resources during an emergency?" in page for page in rendered_pages):
            errors.append(name + ": assessment question fragmented across pages")
    if name == "manual-a4" and len(pages) > 1 and report["word_counts"][-1] < 20:
        errors.append(name + ": nearly empty trailing page")
    if name == "reader-components":
        rendered_pages = run("pdftotext", "-layout", str(path), "-").split("\f")
        if not any(all(marker in page for marker in ("Interactive formula", "P×V×E", "R =", "12 index")) for page in rendered_pages):
            errors.append(name + ": formula is incomplete or fragmented across pages")
    # Rasterize all pages for actual visual acceptance. Never infer visual quality
    # merely from extractable words or a successful Chromium PDF call.
    subprocess.run(["pdftoppm", "-r", "90", "-png", str(path), str(OUT / name)], check=True)
    (OUT / path.name).write_bytes(path.read_bytes())
    reports.append(report)
    print("PRINT PDF", json.dumps(report, ensure_ascii=False))
(OUT / "report.json").write_text(json.dumps({"documents": reports, "errors": errors}, indent=2), encoding="utf-8")
if errors:
    raise SystemExit("\n".join(errors))
print("PASS PDF paper size, extracted content, text bounds and page render evidence")
