"""Generate professionally formatted PDF documents from Markdown sources.

Produces:
- research/research_analyst_report.pdf
- documentation/PRD.pdf
- documentation/SRS.pdf
"""
from pathlib import Path
import re
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    HRFlowable,
    ListFlowable,
    ListItem,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

NAVY = colors.HexColor("#0F2942")
TEAL = colors.HexColor("#0E7C7B")
SOFT_BLUE = colors.HexColor("#EAF2F8")
SLATE = colors.HexColor("#334155")
MUTED = colors.HexColor("#64748B")
BORDER = colors.HexColor("#CBD5E1")


def _inline_md(text: str) -> str:
    text = escape(text.strip())
    # Strip basic LaTeX delimiters to readable plain notation for PDF safety
    text = text.replace("$$", "")
    text = re.sub(r"\$([^$]+)\$", r"<i>\1</i>", text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
    text = re.sub(r"\*(.+?)\*", r"<i>\1</i>", text)
    text = re.sub(r"`([^`]+)`", r'<font name="Courier" size="8.5" color="#0F2942">\1</font>', text)
    return text


def _build_styles():
    base = getSampleStyleSheet()
    return {
        "h1": ParagraphStyle("H1", parent=base["Heading1"], fontName="Helvetica-Bold", fontSize=18, textColor=NAVY, spaceAfter=6, spaceBefore=6),
        "h2": ParagraphStyle("H2", parent=base["Heading2"], fontName="Helvetica-Bold", fontSize=13, textColor=NAVY, spaceBefore=14, spaceAfter=5),
        "h3": ParagraphStyle("H3", parent=base["Heading3"], fontName="Helvetica-Bold", fontSize=10.5, textColor=TEAL, spaceBefore=9, spaceAfter=3),
        "body": ParagraphStyle("Body", parent=base["Normal"], fontName="Helvetica", fontSize=9.5, leading=13.5, textColor=SLATE, spaceAfter=5),
        "bullet": ParagraphStyle("Bullet", parent=base["Normal"], fontName="Helvetica", fontSize=9.3, leading=13, textColor=SLATE),
        "quote": ParagraphStyle("Quote", parent=base["Normal"], fontName="Helvetica-Oblique", fontSize=9, leading=12.5, textColor=NAVY, leftIndent=12, backColor=SOFT_BLUE, borderPadding=6, spaceBefore=4, spaceAfter=6),
        "code": ParagraphStyle("Code", parent=base["Normal"], fontName="Courier", fontSize=8, leading=10.5, textColor=NAVY, backColor=colors.HexColor("#F1F5F9"), borderPadding=6, spaceBefore=4, spaceAfter=6),
        "th": ParagraphStyle("TH", parent=base["Normal"], fontName="Helvetica-Bold", fontSize=8.5, textColor=colors.white),
        "td": ParagraphStyle("TD", parent=base["Normal"], fontName="Helvetica", fontSize=8.3, leading=11, textColor=SLATE),
    }


def _header_footer(canvas, doc, doc_title: str):
    canvas.saveState()
    w, h = A4
    # Top subtle accent bar
    canvas.setFillColor(NAVY)
    canvas.rect(0, h - 0.55 * cm, w, 0.55 * cm, fill=1, stroke=0)
    canvas.setFillColor(TEAL)
    canvas.rect(0, h - 0.7 * cm, w, 0.15 * cm, fill=1, stroke=0)
    # Footer
    canvas.setStrokeColor(BORDER)
    canvas.line(1.8 * cm, 1.35 * cm, w - 1.8 * cm, 1.35 * cm)
    canvas.setFont("Helvetica", 7.8)
    canvas.setFillColor(MUTED)
    canvas.drawString(1.8 * cm, 0.9 * cm, f"NYAYASETU — {doc_title}")
    canvas.drawRightString(w - 1.8 * cm, 0.9 * cm, f"Page {doc.page}")
    canvas.restoreState()


def convert_md_to_pdf(md_path: Path, pdf_path: Path, doc_title: str):
    styles = _build_styles()
    lines = md_path.read_text(encoding="utf-8").splitlines()
    story = []
    i = 0
    in_code = False
    code_buf = []
    bullets = []

    def flush_bullets():
        nonlocal bullets
        if bullets:
            story.append(ListFlowable(
                [ListItem(Paragraph(_inline_md(b), styles["bullet"]), leftIndent=12) for b in bullets],
                bulletType="bullet", start="•", leftIndent=14, spaceAfter=5
            ))
            bullets = []

    while i < len(lines):
        raw = lines[i]
        stripped = raw.strip()

        if stripped.startswith("```"):
            flush_bullets()
            if not in_code:
                in_code = True
                code_buf = []
            else:
                in_code = False
                story.append(Paragraph(escape("\n".join(code_buf)).replace("\n", "<br/>"), styles["code"]))
            i += 1
            continue

        if in_code:
            code_buf.append(raw)
            i += 1
            continue

        if not stripped:
            flush_bullets()
            i += 1
            continue

        if stripped in ("---", "***"):
            flush_bullets()
            story.append(HRFlowable(width="100%", thickness=0.7, color=BORDER, spaceBefore=6, spaceAfter=8))
            i += 1
            continue

        # Markdown table
        if stripped.startswith("|") and stripped.endswith("|"):
            flush_bullets()
            tbl_lines = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                tbl_lines.append(lines[i].strip())
                i += 1
            rows = []
            for idx, tl in enumerate(tbl_lines):
                cells = [c.strip() for c in tl.strip("|").split("|")]
                if all(re.fullmatch(r"[:\- ]+", c) for c in cells):
                    continue
                style_key = "th" if len(rows) == 0 else "td"
                rows.append([Paragraph(_inline_md(c), styles[style_key]) for c in cells])
            if rows:
                ncols = max(len(r) for r in rows)
                for r in rows:
                    while len(r) < ncols:
                        r.append(Paragraph("", styles["td"]))
                col_w = (A4[0] - 3.6 * cm) / ncols
                t = Table(rows, colWidths=[col_w] * ncols, repeatRows=1)
                t.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SOFT_BLUE]),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]))
                story.append(Spacer(1, 3))
                story.append(t)
                story.append(Spacer(1, 7))
            continue

        if stripped.startswith("### "):
            flush_bullets()
            story.append(Paragraph(_inline_md(stripped[4:]), styles["h3"]))
        elif stripped.startswith("## "):
            flush_bullets()
            story.append(Paragraph(_inline_md(stripped[3:]), styles["h2"]))
        elif stripped.startswith("# "):
            flush_bullets()
            story.append(Paragraph(_inline_md(stripped[2:]), styles["h1"]))
        elif stripped.startswith("> "):
            flush_bullets()
            story.append(Paragraph(_inline_md(stripped[2:]), styles["quote"]))
        elif stripped.startswith("$$"):
            flush_bullets()
            eq = stripped.strip("$").strip()
            story.append(Paragraph(escape(eq), styles["code"]))
        elif re.match(r"^[-*]\s+", stripped):
            bullets.append(re.sub(r"^[-*]\s+", "", stripped))
        elif re.match(r"^\d+\.\s+", stripped):
            bullets.append(re.sub(r"^\d+\.\s+", "", stripped))
        else:
            flush_bullets()
            story.append(Paragraph(_inline_md(stripped), styles["body"]))
        i += 1

    flush_bullets()
    pdf_path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(pdf_path), pagesize=A4,
        leftMargin=1.8 * cm, rightMargin=1.8 * cm,
        topMargin=2.0 * cm, bottomMargin=2.0 * cm,
        title=f"NYAYASETU — {doc_title}",
        author="NYAYASETU Research & Architecture Team",
    )
    doc.build(
        story,
        onFirstPage=lambda c, d: _header_footer(c, d, doc_title),
        onLaterPages=lambda c, d: _header_footer(c, d, doc_title),
    )


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    targets = [
        (root / "research" / "research_analyst_report.md", root / "research" / "research_analyst_report.pdf", "Research Analyst Report"),
        (root / "documentation" / "PRD.md", root / "documentation" / "PRD.pdf", "Product Requirements Document (PRD)"),
        (root / "documentation" / "SRS.md", root / "documentation" / "SRS.pdf", "Software Requirements Specification (SRS)"),
    ]
    for src, dst, title in targets:
        if src.exists():
            convert_md_to_pdf(src, dst, title)
            print(f"Generated: {dst}")
