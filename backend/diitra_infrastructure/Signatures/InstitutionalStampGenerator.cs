namespace diitra_infrastructure.Signatures;

using System;
using iText.IO.Font.Constants;
using iText.IO.Image;
using iText.Kernel.Colors;
using iText.Kernel.Font;
using iText.Kernel.Geom;
using iText.Kernel.Pdf;
using iText.Kernel.Pdf.Canvas;
using iText.Kernel.Pdf.Xobject;
using iText.Layout.Element;

/// <summary>
/// Generador de sellos circulares institucionales oficiales en gráficos vectoriales puros de PDF (PdfFormXObject).
/// Produce un sello de alta definición equivalente a los sellos oficiales del ISTPET / DIITRA:
/// - Doble aro concéntrico en azul institucional (#0A3264).
/// - Texto superior en arco: "TECNOLÓGICO TRAVERSARI".
/// - Banda central horizontal con la unidad, dirección de investigación o carrera oficial.
/// - Texto inferior en arco: "ISTPET".
/// - Superposición centrada de la rúbrica personal limpia del firmante cuando aplica.
/// </summary>
public static class InstitutionalStampGenerator
{
    private static readonly Color StampColor = new DeviceRgb(10, 50, 100); // Azul institucional oficial #0A3264

    /// <summary>
    /// Construye el Image de iText que contiene el PdfFormXObject del sello vectorial.
    /// </summary>
    public static Image CreateInstitutionalStamp(
        PdfDocument pdfDocument,
        string textoSuperior = "TECNOLÓGICO TRAVERSARI",
        string textoCentral = "INVESTIGACIÓN E",
        string? textoCentralSub = "INNOVACIÓN (DIITRA)",
        string textoInferior = "ISTPET",
        ImageData? firmaPersonalData = null,
        PdfFont? fontBold = null,
        float diameter = 84.0f)
    {
        fontBold ??= PdfFontFactory.CreateFont(StandardFonts.HELVETICA_BOLD);

        var formXObject = new PdfFormXObject(new Rectangle(diameter, diameter));
        var canvas = new PdfCanvas(formXObject, pdfDocument);

        float xc = diameter / 2.0f;
        float yc = diameter / 2.0f;
        float rOut = (diameter / 2.0f) - 1.2f;
        float rIn = rOut - 2.8f;

        // 1. Doble anillo concéntrico oficial
        canvas.SetStrokeColor(StampColor);
        canvas.SetLineWidth(1.4f);
        canvas.Circle(xc, yc, rOut);
        canvas.Stroke();

        canvas.SetLineWidth(0.75f);
        canvas.Circle(xc, yc, rIn);
        canvas.Stroke();

        // 2. Líneas horizontales delimitadoras de la banda central
        float halfBand = string.IsNullOrWhiteSpace(textoCentralSub) ? 8.0f : 10.0f;
        float y1 = yc + halfBand;
        float y2 = yc - halfBand;

        float chordHalf = (float)Math.Sqrt(Math.Max(0, (rIn * rIn) - (halfBand * halfBand)));
        float x1 = xc - chordHalf + 0.5f;
        float x2 = xc + chordHalf - 0.5f;

        canvas.SetLineWidth(0.9f);
        canvas.MoveTo(x1, y1);
        canvas.LineTo(x2, y1);
        canvas.Stroke();

        canvas.MoveTo(x1, y2);
        canvas.LineTo(x2, y2);
        canvas.Stroke();

        // 3. Texto en arco superior (TECNOLÓGICO TRAVERSARI)
        float rTopText = rIn - 6.5f;
        DrawArcTextTop(canvas, fontBold, 4.3f, textoSuperior, xc, yc, rTopText);

        // 4. Texto en arco inferior (ISTPET)
        float rBotText = rIn - 6.5f;
        DrawArcTextBottom(canvas, fontBold, 5.6f, textoInferior, xc, yc, rBotText);

        // 5. Texto central (Unidad / Dirección / Carrera)
        DrawCenterText(canvas, fontBold, textoCentral, textoCentralSub, xc, yc, x2 - x1);

        // 6. Superposición de rúbrica personal limpia (si se proporciona)
        if (firmaPersonalData != null)
        {
            float sigWidth = diameter * 0.72f;
            float sigHeight = diameter * 0.44f;
            var sigRect = new Rectangle(xc - sigWidth / 2.0f, yc - sigHeight / 2.0f, sigWidth, sigHeight);
            canvas.AddImageFittedIntoRectangle(firmaPersonalData, sigRect, false);
        }

        return new Image(formXObject);
    }

    /// <summary>
    /// Resuelve las leyendas de texto del departamento, unidad de investigación o carrera
    /// según el rol institucional en el documento, cargo y departamento del firmante.
    /// </summary>
    public static (string textoCentral, string? textoCentralSub) ResolveDepartmentLabels(
        string? rolEnDocumento,
        string? cargo,
        string? departamento)
    {
        string combined = $"{rolEnDocumento} {cargo} {departamento}".ToLowerInvariant();

        // 1. Dirección / Departamento de Investigación e Innovación (DIITRA)
        if (combined.Contains("diitra") ||
            combined.Contains("investigación") ||
            combined.Contains("investigacion") ||
            combined.Contains("innovación") ||
            combined.Contains("innovacion"))
        {
            return ("INVESTIGACIÓN E", "INNOVACIÓN (DIITRA)");
        }

        // 2. Vicerrectorado Académico
        if (combined.Contains("vicerrector") ||
            combined.Contains("vicerector") ||
            combined.Contains("vicerrectorado"))
        {
            return ("VICERRECTORADO", null);
        }

        // 3. Coordinación Académica General
        if (combined.Contains("coordinador acad") ||
            combined.Contains("coordinador académ") ||
            combined.Contains("coordinacion acad") ||
            combined.Contains("coordinación acad") ||
            combined.Contains("comisionacademica") ||
            combined.Contains("comisión académica"))
        {
            return ("COORDINACIÓN ACADÉMICA", "CARRERAS PRESENCIALES");
        }

        // 4. Catálogo Oficial de Carreras del ISTPET
        if (combined.Contains("software"))
            return ("DESARROLLO DE SOFTWARE", null);

        if (combined.Contains("redes") || combined.Contains("telecomunicaciones"))
            return ("REDES Y", "TELECOMUNICACIONES");

        if (combined.Contains("gastronomia") || combined.Contains("gastronomía"))
            return ("GASTRONOMÍA", null);

        if (combined.Contains("diseño") || combined.Contains("diseno"))
            return ("DISEÑO GRÁFICO", null);

        if (combined.Contains("mecanica") || combined.Contains("mecánica") || combined.Contains("automotriz"))
            return ("MECÁNICA AUTOMOTRIZ", null);

        if (combined.Contains("contabilidad") || combined.Contains("tributaria"))
            return ("CONTABILIDAD Y", "ASESORÍA TRIBUTARIA");

        if (combined.Contains("talento humano") || combined.Contains("talento_humano"))
            return ("ADMINISTRACIÓN DE", "TALENTO HUMANO");

        if (combined.Contains("marketing") || combined.Contains("comercio"))
            return ("MARKETING DIGITAL Y", "COMERCIO ELECTRÓNICO");

        if (combined.Contains("educacion inicial") || combined.Contains("educación inicial") || combined.Contains("inicial"))
            return ("EDUCACIÓN INICIAL", null);

        if (combined.Contains("educacion basica") || combined.Contains("educación básica") || combined.Contains("basica"))
            return ("EDUCACIÓN BÁSICA", null);

        if (combined.Contains("educacion inclusiva") || combined.Contains("educación inclusiva") || combined.Contains("inclusiva"))
            return ("EDUCACIÓN INCLUSIVA", null);

        if (combined.Contains("entrenamiento") || combined.Contains("deporte") || combined.Contains("deportiv"))
            return ("ENTRENAMIENTO", "DEPORTIVO");

        if (combined.Contains("electronica") || combined.Contains("electrónica"))
            return ("ELECTRÓNICA", null);

        // 5. Coordinación de Carrera genérica o con departamento específico
        if (combined.Contains("carrera") || combined.Contains("coordinador"))
        {
            if (!string.IsNullOrWhiteSpace(departamento) && !departamento.Equals("ISTPET", StringComparison.OrdinalIgnoreCase))
            {
                return (CleanUnitName(departamento), null);
            }
            return ("COORDINACIÓN DE CARRERA", null);
        }

        // 6. Departamento específico válido
        if (!string.IsNullOrWhiteSpace(departamento) &&
            !departamento.Trim().Equals("ISTPET", StringComparison.OrdinalIgnoreCase) &&
            !departamento.Trim().Equals("ACADEMIA", StringComparison.OrdinalIgnoreCase) &&
            !departamento.Trim().Equals("DOCENCIA", StringComparison.OrdinalIgnoreCase))
        {
            return (CleanUnitName(departamento), null);
        }

        return ("INVESTIGACIÓN E", "INNOVACIÓN (DIITRA)");
    }

    private static string CleanUnitName(string raw)
    {
        string upper = raw.Trim().ToUpperInvariant();
        if (upper.StartsWith("TECNOLOGÍA SUPERIOR EN "))
            upper = upper["TECNOLOGÍA SUPERIOR EN ".Length..].Trim();
        else if (upper.StartsWith("TECNOLOGIA SUPERIOR EN "))
            upper = upper["TECNOLOGIA SUPERIOR EN ".Length..].Trim();
        else if (upper.StartsWith("CARRERA DE "))
            upper = upper["CARRERA DE ".Length..].Trim();
        else if (upper.StartsWith("DEPARTAMENTO DE "))
            upper = upper["DEPARTAMENTO DE ".Length..].Trim();

        return upper;
    }

    private static void DrawArcTextTop(
        PdfCanvas canvas,
        PdfFont font,
        float fontSize,
        string text,
        float xc,
        float yc,
        float radius)
    {
        if (string.IsNullOrWhiteSpace(text)) return;
        text = text.Trim().ToUpperInvariant();

        float letterSpacing = 0.32f;
        float totalWidth = 0f;
        float[] charWidths = new float[text.Length];
        for (int i = 0; i < text.Length; i++)
        {
            charWidths[i] = font.GetWidth(text[i].ToString(), fontSize) + letterSpacing;
            totalWidth += charWidths[i];
        }

        float totalAngle = totalWidth / radius;
        float startAngle = (float)(Math.PI / 2.0 + totalAngle / 2.0);
        float currentAngle = startAngle;

        for (int i = 0; i < text.Length; i++)
        {
            float halfCharAngle = (charWidths[i] / 2.0f) / radius;
            float charAngle = currentAngle - halfCharAngle;

            float x = xc + radius * (float)Math.Cos(charAngle);
            float y = yc + radius * (float)Math.Sin(charAngle);

            float rot = (float)(charAngle - Math.PI / 2.0);
            float cos = (float)Math.Cos(rot);
            float sin = (float)Math.Sin(rot);

            canvas.BeginText();
            canvas.SetFontAndSize(font, fontSize);
            canvas.SetColor(StampColor, true);
            canvas.SetTextMatrix(cos, sin, -sin, cos, x, y);
            canvas.ShowText(text[i].ToString());
            canvas.EndText();

            currentAngle -= charWidths[i] / radius;
        }
    }

    private static void DrawArcTextBottom(
        PdfCanvas canvas,
        PdfFont font,
        float fontSize,
        string text,
        float xc,
        float yc,
        float radius)
    {
        if (string.IsNullOrWhiteSpace(text)) return;
        text = text.Trim().ToUpperInvariant();

        float letterSpacing = 1.2f;
        float totalWidth = 0f;
        float[] charWidths = new float[text.Length];
        for (int i = 0; i < text.Length; i++)
        {
            charWidths[i] = font.GetWidth(text[i].ToString(), fontSize) + letterSpacing;
            totalWidth += charWidths[i];
        }

        float totalAngle = totalWidth / radius;
        float startAngle = (float)(3.0 * Math.PI / 2.0 - totalAngle / 2.0);
        float currentAngle = startAngle;

        for (int i = 0; i < text.Length; i++)
        {
            float halfCharAngle = (charWidths[i] / 2.0f) / radius;
            float charAngle = currentAngle + halfCharAngle;

            float x = xc + radius * (float)Math.Cos(charAngle);
            float y = yc + radius * (float)Math.Sin(charAngle);

            float rot = (float)(charAngle - 3.0 * Math.PI / 2.0);
            float cos = (float)Math.Cos(rot);
            float sin = (float)Math.Sin(rot);

            canvas.BeginText();
            canvas.SetFontAndSize(font, fontSize);
            canvas.SetColor(StampColor, true);
            canvas.SetTextMatrix(cos, sin, -sin, cos, x, y);
            canvas.ShowText(text[i].ToString());
            canvas.EndText();

            currentAngle += charWidths[i] / radius;
        }
    }

    private static void DrawCenterText(
        PdfCanvas canvas,
        PdfFont font,
        string text1,
        string? text2,
        float xc,
        float yc,
        float maxAvailableWidth)
    {
        text1 = text1.Trim().ToUpperInvariant();
        text2 = text2?.Trim().ToUpperInvariant();

        if (string.IsNullOrWhiteSpace(text2))
        {
            float singleFontSize = 6.0f;
            float w = font.GetWidth(text1, singleFontSize);
            if (w > maxAvailableWidth - 6.0f && w > 0f)
            {
                singleFontSize *= (maxAvailableWidth - 6.0f) / w;
                w = font.GetWidth(text1, singleFontSize);
            }

            float x = xc - (w / 2.0f);
            float y = yc - (singleFontSize * 0.35f);

            canvas.BeginText();
            canvas.SetFontAndSize(font, singleFontSize);
            canvas.SetColor(StampColor, true);
            canvas.SetTextMatrix(x, y);
            canvas.ShowText(text1);
            canvas.EndText();
            return;
        }

        float lineFontSize = 5.2f;
        float w1 = font.GetWidth(text1, lineFontSize);
        float w2 = font.GetWidth(text2, lineFontSize);
        float maxLineW = Math.Max(w1, w2);
        if (maxLineW > maxAvailableWidth - 6.0f && maxLineW > 0f)
        {
            lineFontSize *= (maxAvailableWidth - 6.0f) / maxLineW;
            w1 = font.GetWidth(text1, lineFontSize);
            w2 = font.GetWidth(text2, lineFontSize);
        }

        float xLine1 = xc - (w1 / 2.0f);
        float yLine1 = yc + 1.2f;

        float xLine2 = xc - (w2 / 2.0f);
        float yLine2 = yc - 5.2f;

        canvas.BeginText();
        canvas.SetFontAndSize(font, lineFontSize);
        canvas.SetColor(StampColor, true);
        canvas.SetTextMatrix(xLine1, yLine1);
        canvas.ShowText(text1);
        canvas.EndText();

        canvas.BeginText();
        canvas.SetFontAndSize(font, lineFontSize);
        canvas.SetColor(StampColor, true);
        canvas.SetTextMatrix(xLine2, yLine2);
        canvas.ShowText(text2);
        canvas.EndText();
    }
}
