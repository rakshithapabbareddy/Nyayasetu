"""Administrative Report Generator (CSV & PDF via ReportLab)."""
import csv
import io
from typing import Any
from datetime import datetime, timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

NAVY = colors.HexColor("#0F2942")
TEAL = colors.HexColor("#0E7C7B")
SOFT_BLUE = colors.HexColor("#EAF2F8")
BORDER = colors.HexColor("#CBD5E1")
SLATE = colors.HexColor("#334155")


def generate_csv_bytes(headers: list[str], rows: list[list[Any]]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(["" if v is None else v for v in row])
    return buf.getvalue().encode("utf-8-sig")


def generate_pdf_bytes(title: str, subtitle: str, headers: list[str], rows: list[list[Any]]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=1.2 * cm,
        rightMargin=1.2 * cm,
        topMargin=1.6 * cm,
        bottomMargin=1.4 * cm,
        title=f"NYAYASETU — {title}",
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("H1", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=15, textColor=NAVY, spaceAfter=3)
    sub = ParagraphStyle("Sub", parent=styles["Normal"], fontName="Helvetica", fontSize=8.5, textColor=TEAL, spaceAfter=10)
    th = ParagraphStyle("TH", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=7.5, textColor=colors.white)
    td = ParagraphStyle("TD", parent=styles["Normal"], fontName="Helvetica", fontSize=7.2, leading=9.5, textColor=SLATE)
    note = ParagraphStyle("Note", parent=styles["Normal"], fontName="Helvetica-Oblique", fontSize=7.5, textColor=colors.HexColor("#64748B"))

    def _on_page(canvas, d):
        w, h = landscape(A4)
        canvas.saveState()
        canvas.setFillColor(NAVY)
        canvas.rect(0, h - 0.45 * cm, w, 0.45 * cm, fill=1, stroke=0)
        canvas.setFillColor(TEAL)
        canvas.rect(0, h - 0.58 * cm, w, 0.13 * cm, fill=1, stroke=0)
        canvas.setFont("Helvetica", 7.2)
        canvas.setFillColor(colors.HexColor("#64748B"))
        canvas.drawString(1.2 * cm, 0.7 * cm, f"NYAYASETU Welfare Governance Report | Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} | Synthetic Demonstration Data")
        canvas.drawRightString(w - 1.2 * cm, 0.7 * cm, f"Page {d.page}")
        canvas.restoreState()

    story = [
        Paragraph(f"NYAYASETU — {title}", h1),
        Paragraph(subtitle, sub),
    ]

    if not rows:
        story.append(Paragraph("No records available for the selected scope.", note))
    else:
        data = [[Paragraph(str(h), th) for h in headers]]
        for r in rows[:200]:
            data.append([Paragraph("" if v is None else str(v), td) for v in r])
        avail_w = landscape(A4)[0] - 2.4 * cm
        col_w = avail_w / max(1, len(headers))
        t = Table(data, colWidths=[col_w] * len(headers), repeatRows=1)
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), NAVY),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SOFT_BLUE]),
            ("GRID", (0, 0), (-1, -1), 0.35, BORDER),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(t)
        if len(rows) > 200:
            story.append(Spacer(1, 6))
            story.append(Paragraph(f"Showing first 200 of {len(rows)} rows in PDF. Export CSV for complete dataset.", note))

    doc.build(story, onFirstPage=_on_page, onLaterPages=_on_page)
    return buf.getvalue()
