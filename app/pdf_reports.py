
from io import BytesIO
from datetime import datetime

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    KeepTogether,
)


NAVY = colors.HexColor("#142B45")
TEAL = colors.HexColor("#159A9C")
LIGHT = colors.HexColor("#F1F5F9")
GREY = colors.HexColor("#64748B")
DARK = colors.HexColor("#263445")


def generate_single_scan_pdf(scan, result):
    buffer = BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        title="BuildSight AI - Single Scan Inspection Report",
        author="BuildSight AI",
    )

    styles = getSampleStyleSheet()

    styles.add(ParagraphStyle(
        name="Brand",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=23,
        textColor=NAVY,
        alignment=TA_LEFT,
        spaceAfter=3,
    ))

    styles.add(ParagraphStyle(
        name="SubtitleCustom",
        parent=styles["Normal"],
        fontSize=8,
        textColor=GREY,
        spaceAfter=15,
    ))

    styles.add(ParagraphStyle(
        name="SectionCustom",
        parent=styles["Heading2"],
        fontSize=12,
        textColor=NAVY,
        spaceBefore=13,
        spaceAfter=8,
    ))

    styles.add(ParagraphStyle(
        name="BodyCustom",
        parent=styles["BodyText"],
        fontSize=9,
        leading=14,
        textColor=DARK,
    ))

    styles.add(ParagraphStyle(
        name="SmallCustom",
        parent=styles["BodyText"],
        fontSize=8,
        leading=11,
        textColor=GREY,
    ))

    story = []

    dimensions = result["dimensions_metres"]
    deviation = result["surface_deviation_mm"]

    story.append(Paragraph("BUILDSIGHT AI", styles["Brand"]))
    story.append(Paragraph(
        "BUILDING INSPECTION & GEOMETRIC ASSESSMENT",
        styles["SubtitleCustom"],
    ))

    story.append(Paragraph(
        "SINGLE-SCAN INSPECTION REPORT",
        styles["Heading1"],
    ))

    story.append(Paragraph(
        f"Generated: {datetime.now().strftime('%d %B %Y, %I:%M %p')}",
        styles["SmallCustom"],
    ))
    story.append(Spacer(1, 12))

    metadata = [
        ["BUILDING ID", str(scan.building_id),
         "SCAN ID", str(scan.id)],
        ["PROCESSING STATUS", "SUCCESSFUL",
         "POINTS PROCESSED", f"{result['scan_points']:,}"],
        ["PLANE INLIER POINTS",
         f"{result['plane_inlier_points']:,}",
         "REPORT TYPE", "Single scan"],
    ]

    table = Table(metadata, colWidths=[32*mm, 48*mm, 35*mm, 45*mm])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), LIGHT),
        ("TEXTCOLOR", (0, 0), (-1, -1), DARK),
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.white),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
    ]))
    story.append(table)

    story.append(Paragraph(
        "01  |  GEOMETRIC DIMENSIONAL ASSESSMENT",
        styles["SectionCustom"],
    ))

    dimensions_data = [
        ["MEASUREMENT", "RESULT"],
        ["X-axis bounding-box extent", f"{dimensions['x']:.3f} m"],
        ["Y-axis bounding-box extent", f"{dimensions['y']:.3f} m"],
        ["Z-axis bounding-box extent", f"{dimensions['z']:.3f} m"],
    ]

    table = Table(dimensions_data, colWidths=[115*mm, 45*mm])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, 1), (-1, -1), LIGHT),
        ("TEXTCOLOR", (0, 1), (-1, -1), DARK),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (1, 1), (1, -1), "RIGHT"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.white),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(table)

    story.append(Spacer(1, 6))
    story.append(Paragraph(
        "<b>Deviation analysis status: COMPLETED</b>",
        styles["BodyCustom"],
    ))
    story.append(Paragraph(
        "These values represent overall point-cloud bounding-box "
        "dimensions. They are not confirmed wall width, height or "
        "thickness. Wall-specific compliance requires wall boundary "
        "identification and suitable reference measurements.",
        styles["SmallCustom"],
    ))

    story.append(Paragraph(
        "02  |  SURFACE DEVIATION ASSESSMENT",
        styles["SectionCustom"],
    ))

    deviation_data = [
        ["METRIC", "RESULT"],
        ["Mean deviation", f"{deviation['mean']:.2f} mm"],
        ["Median deviation", f"{deviation['median']:.2f} mm"],
        ["95th percentile deviation",
         f"{deviation['percentile_95']:.2f} mm"],
        ["Maximum deviation", f"{deviation['maximum']:.2f} mm"],
    ]

    table = Table(deviation_data, colWidths=[115*mm, 45*mm])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, 1), (-1, -1), LIGHT),
        ("TEXTCOLOR", (0, 1), (-1, -1), DARK),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (1, 1), (1, -1), "RIGHT"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.white),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(table)

    story.append(Spacer(1, 6))
    story.append(Paragraph(
        "<b>Assessment status: NOT YET ASSESSED</b>",
        styles["BodyCustom"],
    ))
    story.append(Paragraph(
        "Deviation values represent distances of detected plane inlier "
        "points from the fitted dominant plane. A project-defined "
        "flatness tolerance and isolated wall selection are required "
        "for a pass/fail assessment.",
        styles["SmallCustom"],
    ))

    story.append(Paragraph(
        "03  |  INSPECTION FINDINGS",
        styles["SectionCustom"],
    ))
    story.append(Paragraph(
        "The LiDAR point cloud was successfully processed. A dominant "
        "planar surface was identified and geometric deviation "
        "measurements were calculated.",
        styles["BodyCustom"],
    ))

    story.append(Paragraph(
        "04  |  OVERALL INSPECTION SUMMARY",
        styles["SectionCustom"],
    ))
    story.append(Paragraph(
        "Single-scan geometric analysis completed successfully. "
        "Single-scan geometric analysis completed successfully. "
        "Point-cloud dimensions and surface deviation measurements "
        "were successfully calculated. Wall-specific dimensional "
        "and flatness compliance require isolated wall boundaries, "
        "reference measurements and project-defined tolerances.",
        styles["BodyCustom"],
    ))

    story.append(Spacer(1, 12))
    story.append(Paragraph(
        "<b>IMPORTANT DISCLAIMER</b>",
        styles["BodyCustom"],
    ))
    story.append(Paragraph(
        "This report provides preliminary geometric screening only. "
        "Results should be reviewed by a qualified professional before "
        "making engineering or construction decisions.",
        styles["SmallCustom"],
    ))

    def add_footer(canvas, document):
        canvas.saveState()
        canvas.setStrokeColor(TEAL)
        canvas.setLineWidth(1)
        canvas.line(18*mm, 15*mm, 192*mm, 15*mm)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(GREY)
        canvas.drawString(18*mm, 10*mm, "BUILDSIGHT AI | Inspection Report")
        canvas.drawRightString(
            192*mm, 10*mm, f"Page {document.page}"
        )
        canvas.restoreState()

    doc.build(
        story,
        onFirstPage=add_footer,
        onLaterPages=add_footer,
    )

    buffer.seek(0)
    return buffer.getvalue()

def generate_wall_inspection_pdf(
    scan,
    result,
    reference_width_m,
    reference_height_m,
    tolerance_mm=10,
):
    from io import BytesIO
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    )
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm

    dimensions = result["dimensions_metres"]

    # Assumes the wall is scanned upright, with width along X
    # and height along Z. Confirm orientation before using.
    width = dimensions["x"]
    height = dimensions["z"]

    width_difference = abs(width - reference_width_m) * 1000
    height_difference = abs(height - reference_height_m) * 1000

    width_ok = width_difference <= tolerance_mm
    height_ok = height_difference <= tolerance_mm
    overall_ok = width_ok and height_ok

    status = "WITHIN PROJECT GUIDELINES" if overall_ok else "OUTSIDE PROJECT GUIDELINES"

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4,
        rightMargin=20*mm, leftMargin=20*mm,
        topMargin=20*mm, bottomMargin=20*mm
    )

    styles = getSampleStyleSheet()
    story = [
        Paragraph("<b>BUILDSIGHT AI</b>", styles["Title"]),
        Paragraph("WALL INSPECTION REPORT", styles["Heading1"]),
        Paragraph(f"Building ID: {scan.building_id} | Scan ID: {scan.id}",
                  styles["Normal"]),
        Spacer(1, 18),
        Paragraph("1. WALL DIMENSIONS", styles["Heading2"]),
    ]

    data = [
        ["Measurement", "Measured", "Reference", "Difference"],
        ["Wall width", f"{width:.3f} m",
         f"{reference_width_m:.3f} m", f"{width_difference:.1f} mm"],
        ["Wall height", f"{height:.3f} m",
         f"{reference_height_m:.3f} m", f"{height_difference:.1f} mm"],
    ]

    table = Table(data, colWidths=[43*mm, 38*mm, 38*mm, 38*mm])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#142B45")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#F1F5F9")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.white),
        ("PADDING", (0, 0), (-1, -1), 9),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
    ]))
    story.extend([table, Spacer(1, 18)])

    story.append(Paragraph("2. ARCHITECTURAL DIMENSION CHECK",
                           styles["Heading2"]))
    story.append(Paragraph(
        f"Project tolerance: ±{tolerance_mm} mm", styles["Normal"]))
    story.append(Paragraph(
        f"Width: {'WITHIN TOLERANCE' if width_ok else 'OUTSIDE TOLERANCE'}",
        styles["Normal"]))
    story.append(Paragraph(
        f"Height: {'WITHIN TOLERANCE' if height_ok else 'OUTSIDE TOLERANCE'}",
        styles["Normal"]))
    story.append(Spacer(1, 12))
    story.append(Paragraph(f"<b>OVERALL RESULT: {status}</b>",
                           styles["Heading2"]))
    story.append(Spacer(1, 18))
    story.append(Paragraph(
        "Assessment is based on the project reference dimensions and "
        "tolerance supplied for this inspection. It is not a universal "
        "architectural certification or structural safety assessment.",
        styles["Normal"]))

    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()
