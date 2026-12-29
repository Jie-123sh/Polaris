"""Build the Polaris Final Report PDF from docs/report/*.md.

Pass 1 renders a TOC with placeholder page numbers, reads the resulting PDF to
find the page of every H1/H2 heading, then renders a second time with the real
numbers and stamps footers with reportlab.

Usage (from this directory):
    python -m pip install -r requirements.txt
    npm install
    python build_report.py

Requires Python 3.10+, Node 20/22 and a local Google Chrome (or set CHROME_PATH).
Set NODE_EXECUTABLE if ``node`` is not on PATH.
"""
from __future__ import annotations

import base64
import html
import io
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import markdown
from pypdf import PdfReader, PdfWriter
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

HERE = Path(__file__).resolve().parent
ROOT = Path(__file__).resolve().parents[3]
REPORT = ROOT / "docs" / "report"
SHOTS = ROOT / "docs" / "screenshots"
WORK = HERE / ".build"
ER_IMAGE = HERE / "assets" / "er-diagram.png"
ICON = ROOT / "client" / "assets" / "icon.png"
NODE = os.environ.get("NODE_EXECUTABLE") or shutil.which("node")
PRINT_JS = HERE / "print-pdf.mjs"
FINAL = ROOT / "03_Submission" / "CS385_Final_Report_Team14.pdf"
CHAPTERS = [
    "00-abstract.md",
    "01-introduction.md",
    "02-requirements.md",
    "03-design.md",
    "04-implementation.md",
    "05-testing.md",
    "06-evaluation.md",
    "07-ai-tools.md",
]


def data_uri(path: Path) -> str:
    mime = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".svg": "image/svg+xml",
    }.get(path.suffix.lower(), "application/octet-stream")
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("\u00a0", " ")).strip()


def roman(n: int) -> str:
    values = [(1000, "m"), (900, "cm"), (500, "d"), (400, "cd"), (100, "c"), (90, "xc"),
              (50, "l"), (40, "xl"), (10, "x"), (9, "ix"), (5, "v"), (4, "iv"), (1, "i")]
    out = ""
    for value, symbol in values:
        while n >= value:
            out += symbol
            n -= value
    return out


def strip_notes(text: str) -> str:
    lines = []
    for line in text.splitlines():
        if re.match(r"^>\s*C[123]\s*初稿", line):
            continue
        lines.append(line)
    text = "\n".join(lines)
    text = text.split("## 写作说明")[0]
    text = re.sub(r"\n---\s*$", "", text.rstrip())
    return text.strip()


def build_content(er_uri: str) -> tuple[str, str, list[dict]]:
    chunks = []
    for name in CHAPTERS:
        text = strip_notes((REPORT / name).read_text(encoding="utf-8"))
        if name == "03-design.md":
            text = re.sub(
                r"```mermaid\r?\n.*?```",
                f'<figure class="er-figure"><img src="{er_uri}" alt="Entity-relationship diagram"></figure>',
                text,
                flags=re.S,
            )
        chunks.append(text)
    source = "\n\n".join(chunks)

    # Embed screenshots as data URIs so the static HTML has no external files.
    def shot(match: re.Match[str]) -> str:
        filename = match.group(1)
        return f'src="{data_uri(SHOTS / filename)}"'

    source = re.sub(r'src="\.\./screenshots/([^"]+)"', shot, source)

    md = markdown.Markdown(
        extensions=["extra", "toc", "sane_lists"],
        extension_configs={"toc": {"toc_depth": "1-2"}},
    )
    body = md.convert(source)
    h1s = list(re.finditer(r"<h1\b", body))
    if len(h1s) < 2:
        raise RuntimeError("expected Abstract and at least one numbered section")
    abstract_html = body[: h1s[1].start()]
    rest_html = body[h1s[1].start():]

    headings: list[dict] = []

    def walk(tokens: list[dict]) -> None:
        for token in tokens:
            if token.get("level") in (1, 2):
                clean = re.sub(r"<[^>]+>", "", token.get("name", ""))
                headings.append(
                    {
                        "level": token["level"],
                        "id": token["id"],
                        "name": html.unescape(clean).strip(),
                    }
                )
            walk(token.get("children", []))

    walk(md.toc_tokens)
    return abstract_html, rest_html, headings


def toc_html(headings: list[dict], page_map: dict[str, int] | None) -> str:
    rows = []
    for heading in headings:
        page = page_map.get(heading["id"], 0) if page_map else 0
        number = str(page) if page else "00"
        rows.append(
            f'<div class="toc-entry level-{heading["level"]}">'
            f'<a href="#{heading["id"]}"><span class="toc-name">{html.escape(heading["name"])}</span>'
            f'<span class="toc-dots"></span><span class="toc-pg">{number}</span></a></div>'
        )
    return '<div class="toc-page"><div class="toc-title">Table of Contents</div>' + "".join(rows) + "</div>"


def title_html(icon_uri: str) -> str:
    return f"""
<div class="title-page">
  <img class="title-icon" src="{icon_uri}" alt="Polaris icon">
  <div class="title-name">Polaris</div>
  <div class="title-tagline">Your notes tell you what to revise today</div>
  <div class="title-rule"></div>
  <div class="title-kind">CS385FZ Mobile Application Development</div>
  <div class="title-kind2">Final Project Report</div>
  <div class="title-college">Maynooth International Engineering College<br>2026-27 Semester 1 &middot; Group 14</div>
  <div class="title-authors">Shihan Jie (832404116) &middot; Yimin Chen (832404104) &middot; Sihan Du (832404103)</div>
  <div class="title-date">29 December 2026</div>
</div>
"""


CSS = r"""
@page { size: A4; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: Georgia, "Times New Roman", "Microsoft YaHei", "SimSun", serif;
  font-size: 9pt;
  line-height: 1.3;
  color: #111827;
}
a { color: #1d4ed8; text-decoration: none; }
.title-page {
  min-height: 250mm;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; page-break-after: always;
}
.title-icon { width: 32mm; height: 32mm; margin-bottom: 9mm; }
.title-name { font-family: "Segoe UI", "Microsoft YaHei", Arial, sans-serif; font-size: 40pt; font-weight: 800; color: #0f2a6b; letter-spacing: 1px; }
.title-tagline { margin-top: 4mm; font-size: 13pt; color: #475569; font-style: italic; }
.title-rule { width: 52mm; height: 2px; background: #2f5bea; margin: 11mm 0 10mm; }
.title-kind { font-family: "Segoe UI", Arial, sans-serif; font-size: 12.5pt; font-weight: 600; color: #1e293b; }
.title-kind2 { margin-top: 2mm; font-family: "Segoe UI", Arial, sans-serif; font-size: 15pt; font-weight: 700; color: #0f2a6b; }
.title-college { margin-top: 12mm; font-size: 10pt; color: #475569; line-height: 1.7; }
.title-authors { margin-top: 11mm; font-family: "Segoe UI", Arial, sans-serif; font-size: 9.5pt; color: #334155; }
.title-date { margin-top: 5mm; font-size: 9.5pt; color: #64748b; }

.abstract-page { page-break-after: always; }
.toc-page { page-break-after: always; padding-top: 4mm; }
.toc-title { font-family: "Segoe UI", Arial, sans-serif; font-size: 22pt; font-weight: 800; color: #0f2a6b; margin: 0 0 8mm; border-bottom: 2px solid #2f5bea; padding-bottom: 3mm; }
.toc-entry { font-family: "Segoe UI", Arial, sans-serif; font-size: 8.8pt; margin: 0; line-height: 1.4; }
.toc-entry a { display: flex; align-items: baseline; color: #111827; }
.toc-entry.level-1 { font-weight: 700; margin-top: 3.4mm; font-size: 9.7pt; color: #0f2a6b; }
.toc-entry.level-2 { padding-left: 8mm; font-weight: 400; color: #334155; margin-top: 0.5mm; }
.toc-entry.level-1 a { color: #0f2a6b; }
.toc-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.toc-dots { flex: 1; border-bottom: 1px dotted #94a3b8; margin: 0 2mm 0 3mm; transform: translateY(-2px); }
.toc-pg { min-width: 9mm; text-align: right; font-variant-numeric: tabular-nums; }

h1 { font-family: "Segoe UI", "Microsoft YaHei", Arial, sans-serif; font-size: 18pt; font-weight: 800; color: #0f2a6b; margin: 7mm 0 4mm; padding-bottom: 1.5mm; border-bottom: 1.5px solid #cbd5e1; page-break-before: auto; page-break-after: avoid; }
h1:first-of-type { margin-top: 0; }
h2 { font-family: "Segoe UI", "Microsoft YaHei", Arial, sans-serif; font-size: 12pt; font-weight: 700; color: #1e3a8a; margin: 4.5mm 0 1.8mm; page-break-after: avoid; }
h3 { font-family: "Segoe UI", "Microsoft YaHei", Arial, sans-serif; font-size: 9.8pt; font-weight: 700; color: #1f2937; margin: 3.5mm 0 1mm; page-break-after: avoid; }
p { margin: 0 0 1.9mm; text-align: justify; }
ul, ol { margin: 0 0 2mm; padding-left: 6.5mm; }
li { margin: 0 0 0.9mm; }
li > p { margin-bottom: 0.9mm; }
strong { color: #0f172a; }
code { font-family: Consolas, "Microsoft YaHei", monospace; font-size: 8pt; background: #f1f5f9; padding: 0 1.5px; border-radius: 2px; }
pre { margin: 2mm 0 2.8mm; padding: 2.2mm 2.6mm; background: #f8fafc; border: 0.6px solid #dbe2ea; border-radius: 2mm; font-family: Consolas, "Microsoft YaHei", monospace; font-size: 6.4pt; line-height: 1.25; white-space: pre; overflow: hidden; page-break-inside: avoid; color: #0f172a; }
pre code { background: transparent; padding: 0; font-size: inherit; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 3mm; font-family: "Segoe UI", "Microsoft YaHei", Arial, sans-serif; font-size: 7pt; line-height: 1.28; page-break-inside: auto; }
thead { display: table-header-group; }
tr { page-break-inside: avoid; }
th, td { border: 0.5px solid #cbd5e1; padding: 1.1mm 1.5mm; vertical-align: top; text-align: left; }
th { background: #eef2f7; font-weight: 700; color: #0f2a6b; }
td code, th code { font-size: 6.6pt; }
blockquote { margin: 2mm 0 3mm; padding: 2mm 4mm; border-left: 2px solid #94a3b8; background: #f8fafc; color: #475569; }
figure { margin: 3mm 0 5mm; text-align: center; page-break-inside: avoid; }
figure img { max-width: 100%; }
.er-figure img { width: 158mm; height: auto; }
.shot-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin: 4mm 0 2mm; page-break-inside: avoid; }
.shot-grid img { width: 100%; height: auto; border: 0.6px solid #cbd5e1; border-radius: 1.5mm; display: block; }
em { color: #334155; }
hr { border: 0; border-top: 0.6px solid #cbd5e1; margin: 4mm 0; }
"""


def render_html(headings: list[dict], page_map: dict[str, int] | None, out_html: Path) -> None:
    er_uri = data_uri(ER_IMAGE)
    icon_uri = data_uri(ICON)
    abstract_html, rest_html, _ = build_content(er_uri)
    doc = (
        "<!doctype html><html lang='en'><head><meta charset='utf-8'>"
        "<title>Polaris — Final Report</title>"
        f"<style>{CSS}</style></head><body>"
        f"{title_html(icon_uri)}"
        f'<div class="abstract-page">{abstract_html}</div>'
        f"{toc_html(headings, page_map)}"
        f"{rest_html}"
        "</body></html>"
    )
    out_html.write_text(doc, encoding="utf-8")


def print_pdf(html_path: Path, pdf_path: Path) -> None:
    if NODE is None:
        raise RuntimeError("node was not found on PATH; set NODE_EXECUTABLE or install Node.js 20/22")
    subprocess.run([NODE, str(PRINT_JS), str(html_path), str(pdf_path)], check=True)


def page_texts(pdf_path: Path) -> list[str]:
    reader = PdfReader(str(pdf_path))
    return [normalize(page.extract_text() or "") for page in reader.pages]


def find_pages(texts: list[str], headings: list[dict]) -> tuple[int, dict[str, int]]:
    body_start = None
    for idx, text in enumerate(texts):
        if "Polaris is a personal outline library" in text:
            body_start = idx
            break
    if body_start is None:
        raise RuntimeError("could not locate the Abstract page")
    toc_page = None
    for idx, text in enumerate(texts):
        if "Table of Contents" in text:
            toc_page = idx
            break
    content_start = (toc_page + 1) if toc_page is not None else body_start
    pages: dict[str, int] = {}
    unmatched = []
    for order, heading in enumerate(headings):
        target = normalize(heading["name"])
        search_from = body_start if order == 0 else content_start
        search_to = (toc_page if (order == 0 and toc_page is not None) else len(texts))
        found = None
        for idx in range(search_from, search_to):
            if target and target in texts[idx]:
                found = idx
                break
        if found is None:
            unmatched.append(heading["name"])
            continue
        pages[heading["id"]] = found - body_start + 1
    if unmatched:
        print("UNMATCHED HEADINGS:", unmatched)
    return body_start, pages


def make_footer(width: float, height: float, left: str, right: str):
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(width, height))
    c.setFont("Helvetica", 8)
    c.setFillColorRGB(0.42, 0.47, 0.55)
    c.drawString(45, 24, left)
    c.drawRightString(width - 45, 24, right)
    c.showPage()
    c.save()
    buf.seek(0)
    return PdfReader(buf).pages[0]


def stamp(pdf_in: Path, pdf_out: Path, body_start: int) -> None:
    reader = PdfReader(str(pdf_in))
    writer = PdfWriter()
    total_body = len(reader.pages) - body_start
    for idx, page in enumerate(reader.pages):
        width = float(page.mediabox.width)
        height = float(page.mediabox.height)
        writer.add_page(page)
        if idx > 0:
            if idx < body_start:
                overlay = make_footer(width, height, "Polaris - Final Report", roman(idx))
            else:
                overlay = make_footer(width, height, "Polaris - Final Report", f"Page {idx - body_start + 1} of {total_body}")
            writer.pages[-1].merge_page(overlay)
    reader.close()
    writer.add_metadata(
        {
            "/Title": "Polaris — Final Report",
            "/Author": "Group 14 — Shihan Jie, Yimin Chen, Sihan Du",
            "/Subject": "CS385FZ Mobile Application Development — Final Project Report",
        }
    )
    pdf_out.parent.mkdir(parents=True, exist_ok=True)
    with pdf_out.open("wb") as handle:
        writer.write(handle)


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    er_uri = data_uri(ER_IMAGE)
    _, _, headings = build_content(er_uri)

    pass1_html = WORK / "report_pass1.html"
    pass1_pdf = WORK / "report_pass1.pdf"
    render_html(headings, None, pass1_html)
    print_pdf(pass1_html, pass1_pdf)
    body_start, page_map = find_pages(page_texts(pass1_pdf), headings)
    (WORK / "page_map.json").write_text(json.dumps(page_map, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"body starts at physical page {body_start + 1}; mapped {len(page_map)}/{len(headings)} headings")

    final_html = WORK / "report_final.html"
    raw_pdf = WORK / "report_raw.pdf"
    render_html(headings, page_map, final_html)
    print_pdf(final_html, raw_pdf)
    pass2_body_start, page_map2 = find_pages(page_texts(raw_pdf), headings)
    if pass2_body_start != body_start or page_map2 != page_map:
        print("WARNING: pagination changed on pass 2; rebuilding once more")
        page_map = page_map2
        body_start = pass2_body_start
        render_html(headings, page_map, final_html)
        print_pdf(final_html, raw_pdf)
        body_start, _ = find_pages(page_texts(raw_pdf), headings)
    stamp(raw_pdf, FINAL, body_start)
    print(f"FINAL: {FINAL} ({len(PdfReader(str(FINAL)).pages)} pages)")
    print(f"HTML: {final_html}")

    # Add top-level PDF bookmarks for the section headings without losing metadata.
    reader = PdfReader(str(FINAL))
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    for heading in headings:
        if heading["level"] == 1 and heading["id"] in page_map:
            writer.add_outline_item(heading["name"], body_start + page_map[heading["id"]] - 1)
    writer.add_metadata(
        {
            "/Title": "Polaris — Final Report",
            "/Author": "Group 14 — Shihan Jie, Yimin Chen, Sihan Du",
            "/Subject": "CS385FZ Mobile Application Development — Final Project Report",
        }
    )
    bookmarked = WORK / "report_bookmarked.pdf"
    with bookmarked.open("wb") as handle:
        writer.write(handle)
    reader.close()
    os.replace(bookmarked, FINAL)


if __name__ == "__main__":
    main()
