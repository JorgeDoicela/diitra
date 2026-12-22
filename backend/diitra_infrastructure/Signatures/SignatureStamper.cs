using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using iText.Barcodes;
using iText.IO.Font.Constants;
using iText.IO.Image;
using iText.Kernel.Colors;
using iText.Kernel.Font;
using iText.Kernel.Pdf;
using iText.Layout;
using iText.Layout.Element;
using iText.Layout.Properties;

namespace diitra_infrastructure.Signatures;

/// <summary>
/// Estampa el bloque visual profesional de la firma DIITRA en el PDF.
/// Soporta los cuatro estilos institucionales oficiales:
/// - 'completo': bloque institucional DIITRA con cabecera azul, rúbrica, metadatos y código QR de verificación.
/// - 'solo_firma': trazo manuscrito digital limpio sin bordes ni QR.
/// - 'solo_sello': sello circular vectorial oficial del ISTPET / DIITRA (solo autoridades/administración).
/// - 'sello_y_firma' (alias 'sello_institucional'): sello circular vectorial con rúbrica manuscrita superpuesta.
///
/// Detecta automáticamente la geometría de la última página para posicionar cada firma
/// sobre la celda o línea correspondiente (matriz multi-nivel o bloque de 2 firmas).
/// </summary>
public class SignatureStamper
{
    private static readonly Color PrimaryColor = new DeviceRgb(10, 50, 100);   // Azul institucional (#0A3264)
    private static readonly Color AccentColor  = new DeviceRgb(0, 112, 243);   // Azul eléctrico (#0070F3)
    private static readonly Color LightGray    = new DeviceRgb(248, 250, 252); // Slate-50 (#F8FAFC)
    private static readonly Color BorderColor  = new DeviceRgb(203, 213, 225); // Slate-300 (#CBD5E1)
    private static readonly Color TextDark     = new DeviceRgb(30, 41, 59);    // Slate-800 (#1E293B)
    private static readonly Color TextGray     = new DeviceRgb(100, 116, 139); // Slate-500 (#64748B)
    private static readonly float[] BodyTableWithImageWidths = { 1.9f, 5.2f, 2.3f };
    private static readonly float[] BodyTableNoImageWidths = { 2.6f, 6.8f };

    /// <summary>
    /// Determina si un estilo corresponde a un sello circular oficial del ISTPET.
    /// </summary>
    public static bool IsOfficialStampStyle(string? estiloSello)
    {
        if (string.IsNullOrWhiteSpace(estiloSello)) return false;
        var s = estiloSello.Trim().ToLowerInvariant();
        return s is "solo_sello" or "sello_sin_firma"
            or "sello_y_firma" or "sello_institucional" or "sello_vectorial" or "sello_oficial";
    }

    /// <summary>
    /// Determina si el rol con el que se firma el documento corresponde a rol investigador/docente
    /// (elaboración de proyecto o informe) y no a aval de autoridad.
    /// </summary>
    public static bool IsResearcherRole(string? rolEnDocumento)
    {
        if (string.IsNullOrWhiteSpace(rolEnDocumento)) return false;
        var r = rolEnDocumento.Trim().ToLowerInvariant();
        return r is "docente" or "diitra_docente" or "investigador" or "docente investigador"
            or "director" or "director de proyecto" or "director del proyecto"
            or "co-investigador" or "coinvestigador" or "elaborado" or "estudiante";
    }

    /// <summary>
    /// Resuelve el estilo efectivo de estampado según el rol en el documento.
    /// Si una autoridad firma en calidad de investigador/director de su propio proyecto,
    /// se omite el sello circular institucional y se degrada a firma personal o bloque QR.
    /// </summary>
    public static string ResolveEffectiveStampStyle(string? estiloSello, string? rolEnDocumento, bool hasSignatureImage)
    {
        var baseStyle = string.IsNullOrWhiteSpace(estiloSello) ? "completo" : estiloSello.Trim();
        if (IsResearcherRole(rolEnDocumento) && IsOfficialStampStyle(baseStyle))
        {
            return hasSignatureImage ? "solo_firma" : "completo";
        }
        return baseStyle;
    }

    /// <summary>
    /// Añade el bloque o sello de firma al PDF y retorna los bytes del PDF firmado.
    /// </summary>
    public byte[] StampSignatureBlock(
        byte[]   pdfBytes,
        string   nombreFirmante,
        string?  cedula,
        string?  cargo,
        string?  departamento,
        string?  rolEnDocumento,
        string   firmaCode,
        string?  firmaImagenB64,
        string   verificationUrl,
        DateTime firmadoEn,
        string   estiloSello = "completo")
    {
        using var outputStream = new MemoryStream();

        // iText7 finaliza y vuelca el PDF en outputStream al disponer PdfDocument/PdfWriter/PdfReader.
        using (var reader = new PdfReader(new MemoryStream(pdfBytes)))
        using (var writer = new PdfWriter(outputStream))
        using (var pdf    = new PdfDocument(reader, writer))
        {
            var fonts = LoadFonts();
            int totalPages = pdf.GetNumberOfPages();
            var page = pdf.GetPage(totalPages);

            bool esDirector = string.IsNullOrWhiteSpace(rolEnDocumento) ||
                              rolEnDocumento.Contains("Director", StringComparison.OrdinalIgnoreCase) ||
                              rolEnDocumento.Contains("Elaborado", StringComparison.OrdinalIgnoreCase) ||
                              rolEnDocumento.Contains("Investigador", StringComparison.OrdinalIgnoreCase);

            var layoutLocator = new DocumentSignatureLayoutLocator(nombreFirmante, esDirector);
            try
            {
                var processor = new iText.Kernel.Pdf.Canvas.Parser.PdfCanvasProcessor(layoutLocator);
                processor.ProcessPageContent(page);
            }
            catch (Exception)
            {
                // Si el contenido de página tiene operadores no estándar, se utilizan coordenadas fallback deterministas.
            }

            string estiloEfectivo = ResolveEffectiveStampStyle(
                estiloSello,
                rolEnDocumento,
                !string.IsNullOrWhiteSpace(firmaImagenB64));

            bool esSoloSello = estiloEfectivo.Equals("solo_sello", StringComparison.OrdinalIgnoreCase) ||
                               estiloEfectivo.Equals("sello_sin_firma", StringComparison.OrdinalIgnoreCase);

            bool esSelloYFirma = estiloEfectivo.Equals("sello_y_firma", StringComparison.OrdinalIgnoreCase) ||
                                 estiloEfectivo.Equals("sello_institucional", StringComparison.OrdinalIgnoreCase) ||
                                 estiloEfectivo.Equals("sello_vectorial", StringComparison.OrdinalIgnoreCase) ||
                                 estiloEfectivo.Equals("sello_oficial", StringComparison.OrdinalIgnoreCase);

            bool esSelloInstitucional = esSoloSello || esSelloYFirma;

            bool esSoloFirma = esSelloInstitucional ||
                               estiloEfectivo.Equals("solo_firma", StringComparison.OrdinalIgnoreCase) ||
                               estiloEfectivo.Equals("firma", StringComparison.OrdinalIgnoreCase) ||
                               estiloEfectivo.Equals("trazo", StringComparison.OrdinalIgnoreCase) ||
                               estiloEfectivo.Equals("sello_personal", StringComparison.OrdinalIgnoreCase) ||
                               estiloEfectivo.Equals("sello", StringComparison.OrdinalIgnoreCase) ||
                               estiloEfectivo.Equals("sello_redondo", StringComparison.OrdinalIgnoreCase);

            var imgBytes = ResolveImageBytes(firmaImagenB64);
            ImageData? imgData = TryCreateImageData(imgBytes);
            float imgRatio = (imgData != null && imgData.GetHeight() > 0)
                ? imgData.GetWidth() / imgData.GetHeight()
                : 2.0f;

            if (layoutLocator.HasStructuredSignatureTable)
            {
                StampStructuredTable(
                    page, pdf, fonts, layoutLocator,
                    nombreFirmante, cargo, departamento, rolEnDocumento,
                    firmaCode, imgData, imgRatio,
                    verificationUrl, firmadoEn,
                    esSoloSello, esSelloInstitucional, esSoloFirma);
            }
            else
            {
                StampGeneralLayout(
                    page, pdf, fonts, layoutLocator, esDirector,
                    nombreFirmante, cedula, cargo, departamento, rolEnDocumento,
                    firmaCode, imgData, imgRatio,
                    verificationUrl, firmadoEn,
                    esSoloSello, esSelloInstitucional, esSoloFirma);
            }
        }

        return outputStream.ToArray();
    }

    private static void StampStructuredTable(
        PdfPage page,
        PdfDocument pdf,
        FontSet fonts,
        DocumentSignatureLayoutLocator layoutLocator,
        string nombreFirmante,
        string? cargo,
        string? departamento,
        string? rolEnDocumento,
        string firmaCode,
        ImageData? imgData,
        float imgRatio,
        string verificationUrl,
        DateTime firmadoEn,
        bool esSoloSello,
        bool esSelloInstitucional,
        bool esSoloFirma)
    {
        // Calcular el ancho real de la columna a partir de los centros de encabezado detectados en el PDF
        float detectedColWidth = layoutLocator.EstimateColumnWidth() ?? 126.0f;
        float maxCellHeight = layoutLocator.EstimateFirmaRowHeight() ?? 38.0f;

        bool esSelloCuadrado = esSelloInstitucional || (esSoloFirma && imgRatio >= 0.70f && imgRatio <= 1.45f);
        float stampHeight = Math.Clamp(maxCellHeight - 4.0f, 28.0f, esSelloCuadrado ? 64.0f : 44.0f);
        float stampWidth = esSelloCuadrado
            ? Math.Min(detectedColWidth - 8.0f, Math.Max(stampHeight + 4.0f, 52.0f))
            : Math.Clamp(detectedColWidth - 10.0f, 82.0f, 128.0f);

        // Resolver centro X exacto de la columna correspondiente al rol
        float? targetCenterX = layoutLocator.ResolveColumnCenterX(rolEnDocumento, cargo);
        float canvasX;
        if (targetCenterX.HasValue)
        {
            canvasX = targetCenterX.Value - (stampWidth / 2.0f);
        }
        else
        {
            int colIndex = ResolveMatrixColumnIndex(rolEnDocumento, cargo, layoutLocator.FirmanteCenterX);
            float marginX = 51.02f;
            float colWidth = 98.65f;
            canvasX = marginX + colIndex * colWidth + (colWidth - stampWidth) / 2.0f;
        }

        // Resolver centro Y exacto de la fila "Firma:" (baseline + 3pt para centrar verticalmente sobre texto de 8pt)
        float canvasY;
        if (layoutLocator.FirmaY.HasValue)
        {
            float firmaMidY = layoutLocator.FirmaY.Value + 3.0f;
            canvasY = firmaMidY - (stampHeight / 2.0f);
        }
        else if (layoutLocator.NombreY.HasValue)
        {
            canvasY = layoutLocator.NombreY.Value + 14.0f;
        }
        else if (layoutLocator.ResponsabilidadY.HasValue)
        {
            canvasY = layoutLocator.ResponsabilidadY.Value - 85.0f;
        }
        else
        {
            canvasY = 110.0f;
        }

        // Clamping defensivo dentro de los límites de la página
        var pageSize = page.GetPageSize();
        canvasX = Math.Clamp(canvasX, 18.0f, Math.Max(18.0f, pageSize.GetWidth() - stampWidth - 18.0f));
        canvasY = Math.Clamp(canvasY, 18.0f, Math.Max(18.0f, pageSize.GetHeight() - stampHeight - 18.0f));

        Table stampTable;
        if (esSelloInstitucional)
        {
            stampTable = BuildInstitutionalCircleTable(
                pdf, fonts, rolEnDocumento, cargo, departamento,
                esSoloSello ? null : imgData,
                stampWidth, stampHeight, diameter: Math.Min(stampWidth, stampHeight) - 2.0f);
        }
        else if (esSoloFirma)
        {
            stampTable = BuildSoloFirmaTable(imgData, nombreFirmante, fonts, stampWidth, stampHeight, fontSizeFallback: 6.5f);
        }
        else
        {
            stampTable = BuildCompactStamp(
                nombreFirmante, cargo, rolEnDocumento, firmaCode,
                imgData, verificationUrl, firmadoEn, pdf, fonts, stampWidth);
        }

        var canvasArea = new iText.Kernel.Geom.Rectangle(canvasX, canvasY, stampWidth, stampHeight);
        using var canvas = new Canvas(page, canvasArea);
        canvas.Add(stampTable);
    }

    private static void StampGeneralLayout(
        PdfPage page,
        PdfDocument pdf,
        FontSet fonts,
        DocumentSignatureLayoutLocator layoutLocator,
        bool esDirector,
        string nombreFirmante,
        string? cedula,
        string? cargo,
        string? departamento,
        string? rolEnDocumento,
        string firmaCode,
        ImageData? imgData,
        float imgRatio,
        string verificationUrl,
        DateTime firmadoEn,
        bool esSoloSello,
        bool esSelloInstitucional,
        bool esSoloFirma)
    {
        bool esSelloCuadrado = esSelloInstitucional || (esSoloFirma && imgRatio >= 0.70f && imgRatio <= 1.45f);
        float canvasWidth = esSelloCuadrado ? 96.0f : 180.0f;
        float canvasHeight = esSelloCuadrado ? 72.0f : 56.0f;

        float? targetCenterX = layoutLocator.RoleCenterX ?? layoutLocator.FirmanteCenterX;
        float? targetY = layoutLocator.RoleY ?? layoutLocator.FirmanteY;

        float canvasY = targetY.HasValue ? targetY.Value + 16.0f : 160.0f;
        float canvasX = targetCenterX.HasValue
            ? targetCenterX.Value - (canvasWidth / 2.0f)
            : (esDirector ? 70.0f : 315.0f);

        var pageSize = page.GetPageSize();
        canvasX = Math.Clamp(canvasX, 20.0f, Math.Max(20.0f, pageSize.GetWidth() - canvasWidth - 20.0f));
        canvasY = Math.Clamp(canvasY, 20.0f, Math.Max(20.0f, pageSize.GetHeight() - canvasHeight - 20.0f));

        var canvasArea = new iText.Kernel.Geom.Rectangle(canvasX, canvasY, canvasWidth, canvasHeight);
        using var canvas = new Canvas(page, canvasArea);

        if (esSelloInstitucional)
        {
            var stampTable = BuildInstitutionalCircleTable(
                pdf, fonts, rolEnDocumento, cargo, departamento,
                esSoloSello ? null : imgData,
                canvasWidth, canvasHeight, diameter: 70.0f);
            canvas.Add(stampTable);
        }
        else if (esSoloFirma)
        {
            var soloFirmaTable = BuildSoloFirmaTable(imgData, nombreFirmante, fonts, canvasWidth, canvasHeight, fontSizeFallback: 8.0f);
            canvas.Add(soloFirmaTable);
        }
        else
        {
            var (headerTable, bodyTable, footerTable) = BuildGeneralStamp(
                nombreFirmante, cedula, cargo, departamento, rolEnDocumento,
                firmaCode, imgData, verificationUrl, firmadoEn, pdf, fonts);
            canvas.Add(headerTable);
            canvas.Add(bodyTable);
            canvas.Add(footerTable);
        }
    }

    // ── CONSTRUCTORES DE BLOQUES VISUALES ──────────────────────────────

    private static Table BuildInstitutionalCircleTable(
        PdfDocument pdf,
        FontSet fonts,
        string? rolEnDocumento,
        string? cargo,
        string? departamento,
        ImageData? firmaData,
        float width,
        float height,
        float diameter)
    {
        var (central, sub) = InstitutionalStampGenerator.ResolveDepartmentLabels(rolEnDocumento, cargo, departamento);
        var stampImage = InstitutionalStampGenerator.CreateInstitutionalStamp(
            pdfDocument: pdf,
            textoSuperior: "TECNOLÓGICO TRAVERSARI",
            textoCentral: central,
            textoCentralSub: sub,
            textoInferior: "ISTPET",
            firmaPersonalData: firmaData,
            fontBold: fonts.bold,
            diameter: diameter);

        var table = new Table(1)
            .SetWidth(width)
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER);

        var cell = new Cell()
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetPadding(0)
            .SetHeight(height)
            .SetVerticalAlignment(VerticalAlignment.MIDDLE)
            .SetHorizontalAlignment(HorizontalAlignment.CENTER)
            .SetTextAlignment(TextAlignment.CENTER);

        stampImage.ScaleToFit(width - 4.0f, height - 4.0f)
            .SetHorizontalAlignment(HorizontalAlignment.CENTER);
        cell.Add(stampImage);
        table.AddCell(cell);
        return table;
    }

    private static Table BuildSoloFirmaTable(
        ImageData? imgData,
        string nombreFirmante,
        FontSet fonts,
        float width,
        float height,
        float fontSizeFallback)
    {
        var table = new Table(1)
            .SetWidth(width)
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER);

        var cell = new Cell()
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetPadding(0)
            .SetHeight(height)
            .SetVerticalAlignment(VerticalAlignment.MIDDLE)
            .SetHorizontalAlignment(HorizontalAlignment.CENTER)
            .SetTextAlignment(TextAlignment.CENTER);

        if (imgData != null)
        {
            var img = new Image(imgData)
                .ScaleToFit(width - 8.0f, height - 4.0f)
                .SetHorizontalAlignment(HorizontalAlignment.CENTER);
            cell.Add(img);
        }
        else
        {
            cell.Add(new Paragraph(nombreFirmante)
                .SetFont(fonts.bold)
                .SetFontSize(fontSizeFallback)
                .SetFontColor(PrimaryColor)
                .SetTextAlignment(TextAlignment.CENTER));
        }

        table.AddCell(cell);
        return table;
    }

    private static Table BuildCompactStamp(
        string nombreFirmante,
        string? cargo,
        string? rolEnDocumento,
        string firmaCode,
        ImageData? imgData,
        string verificationUrl,
        DateTime firmadoEn,
        PdfDocument pdf,
        FontSet fonts,
        float stampWidth)
    {
        var mainTable = new Table(1)
            .SetWidth(stampWidth)
            .SetBorder(new iText.Layout.Borders.SolidBorder(BorderColor, 0.5f))
            .SetBackgroundColor(LightGray);

        mainTable.AddCell(new Cell()
            .SetBackgroundColor(PrimaryColor)
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetPadding(1.0f)
            .Add(new Paragraph("FIRMA INSTITUCIONAL DIITRA")
                .SetFont(fonts.bold)
                .SetFontSize(3.8f)
                .SetFontColor(ColorConstants.WHITE)
                .SetTextAlignment(TextAlignment.CENTER)
                .SetMultipliedLeading(0.80f)));

        var qrImg = GenerateQrImage(verificationUrl, pdf);
        var bodyTable = new Table(imgData != null ? BodyTableWithImageWidths : BodyTableNoImageWidths)
            .UseAllAvailableWidth()
            .SetMarginTop(0)
            .SetBackgroundColor(LightGray);

        if (imgData != null)
        {
            var sigCell = new Cell()
                .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
                .SetPadding(0.6f)
                .SetVerticalAlignment(VerticalAlignment.MIDDLE)
                .SetHorizontalAlignment(HorizontalAlignment.CENTER);
            sigCell.Add(new Image(imgData)
                .ScaleToFit(18, 16)
                .SetHorizontalAlignment(HorizontalAlignment.CENTER));
            bodyTable.AddCell(sigCell);
        }
        else
        {
            var qrLeftCell = new Cell()
                .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
                .SetPadding(0.8f)
                .SetVerticalAlignment(VerticalAlignment.MIDDLE)
                .SetHorizontalAlignment(HorizontalAlignment.CENTER);

            if (qrImg != null)
            {
                qrImg.ScaleToFit(22, 22).SetHorizontalAlignment(HorizontalAlignment.CENTER);
                qrLeftCell.Add(qrImg);
                qrLeftCell.Add(new Paragraph("Verificar")
                    .SetFont(fonts.regular)
                    .SetFontSize(2.8f)
                    .SetFontColor(TextGray)
                    .SetTextAlignment(TextAlignment.CENTER)
                    .SetMultipliedLeading(0.8f));
            }
            else
            {
                qrLeftCell.Add(BuildInitialsPlaceholderCompact(nombreFirmante, fonts));
            }
            bodyTable.AddCell(qrLeftCell);
        }

        var dataCell = new Cell()
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetBorderLeft(new iText.Layout.Borders.SolidBorder(BorderColor, 0.5f))
            .SetPadding(0.8f)
            .SetPaddingLeft(1.5f)
            .SetVerticalAlignment(VerticalAlignment.MIDDLE);

        dataCell.Add(new Paragraph(FormatNombreMultiLine(nombreFirmante))
            .SetFont(fonts.bold)
            .SetFontSize(4.4f)
            .SetFontColor(PrimaryColor)
            .SetMultipliedLeading(0.80f)
            .SetMarginBottom(0.4f));

        string cargoText = !string.IsNullOrWhiteSpace(cargo)
            ? cargo
            : (!string.IsNullOrWhiteSpace(rolEnDocumento) ? rolEnDocumento : "Docente Investigador");
        if (cargoText.Length > 24) cargoText = cargoText[..22] + "…";

        dataCell.Add(new Paragraph(cargoText)
            .SetFont(fonts.regular)
            .SetFontSize(3.5f)
            .SetFontColor(TextDark)
            .SetMultipliedLeading(0.80f));

        dataCell.Add(new Paragraph()
            .SetMarginBottom(0)
            .SetMultipliedLeading(0.80f)
            .Add(new Text("Código: ").SetFont(fonts.bold).SetFontSize(3.5f).SetFontColor(TextGray))
            .Add(new Text(firmaCode).SetFont(fonts.bold).SetFontSize(3.5f).SetFontColor(AccentColor)));

        dataCell.Add(new Paragraph(firmadoEn.ToString("dd/MM/yyyy HH:mm") + " UTC")
            .SetFont(fonts.regular)
            .SetFontSize(3.2f)
            .SetFontColor(TextGray)
            .SetMultipliedLeading(0.80f));

        bodyTable.AddCell(dataCell);

        if (imgData != null)
        {
            var qrRightCell = new Cell()
                .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
                .SetBorderLeft(new iText.Layout.Borders.SolidBorder(BorderColor, 0.5f))
                .SetPadding(0.6f)
                .SetVerticalAlignment(VerticalAlignment.MIDDLE)
                .SetHorizontalAlignment(HorizontalAlignment.CENTER);

            if (qrImg != null)
            {
                qrImg.ScaleToFit(20, 20).SetHorizontalAlignment(HorizontalAlignment.CENTER);
                qrRightCell.Add(qrImg);
                qrRightCell.Add(new Paragraph("Verificar")
                    .SetFont(fonts.regular)
                    .SetFontSize(2.6f)
                    .SetFontColor(TextGray)
                    .SetTextAlignment(TextAlignment.CENTER)
                    .SetMultipliedLeading(0.8f));
            }
            else
            {
                qrRightCell.Add(BuildInitialsPlaceholderCompact(nombreFirmante, fonts));
            }
            bodyTable.AddCell(qrRightCell);
        }

        mainTable.AddCell(new Cell()
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetPadding(0)
            .Add(bodyTable));

        mainTable.AddCell(new Cell()
            .SetBackgroundColor(BorderColor)
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetPadding(0.6f)
            .Add(new Paragraph("Certificado Digital DIITRA · CACES / LOPDP")
                .SetFont(fonts.regular)
                .SetFontSize(2.8f)
                .SetFontColor(TextDark)
                .SetTextAlignment(TextAlignment.CENTER)
                .SetMultipliedLeading(0.80f)));

        return mainTable;
    }

    private static (Table header, Table body, Table footer) BuildGeneralStamp(
        string nombreFirmante,
        string? cedula,
        string? cargo,
        string? departamento,
        string? rolEnDocumento,
        string firmaCode,
        ImageData? imgData,
        string verificationUrl,
        DateTime firmadoEn,
        PdfDocument pdf,
        FontSet fonts)
    {
        var headerTable = new Table(1)
            .UseAllAvailableWidth()
            .SetBackgroundColor(PrimaryColor);

        headerTable.AddCell(new Cell()
            .Add(new Paragraph("FIRMA INSTITUCIONAL DIITRA")
                .SetFont(fonts.bold)
                .SetFontSize(5.2f)
                .SetFontColor(ColorConstants.WHITE)
                .SetTextAlignment(TextAlignment.CENTER)
                .SetMultipliedLeading(0.85f))
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetPadding(1.0f));

        var bodyTable = new Table(new float[] { 3.0f, 4.8f, 2.2f })
            .UseAllAvailableWidth()
            .SetMarginTop(0.4f)
            .SetBackgroundColor(LightGray);

        var firmaCell = new Cell()
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetPadding(1.2f)
            .SetVerticalAlignment(VerticalAlignment.MIDDLE)
            .SetHorizontalAlignment(HorizontalAlignment.CENTER);

        if (imgData != null)
        {
            var img = new Image(imgData)
                .ScaleToFit(50, 16)
                .SetHorizontalAlignment(HorizontalAlignment.CENTER)
                .SetMarginTop(1.5f)
                .SetMarginBottom(1.5f);
            firmaCell.Add(img);
        }
        else
        {
            firmaCell.Add(BuildInitialsPlaceholder(nombreFirmante, fonts));
        }
        bodyTable.AddCell(firmaCell);

        var datosCell = new Cell()
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetBorderLeft(new iText.Layout.Borders.SolidBorder(BorderColor, 0.75f))
            .SetPadding(1.2f)
            .SetVerticalAlignment(VerticalAlignment.MIDDLE);

        datosCell.Add(new Paragraph(FormatNombreMultiLine(nombreFirmante))
            .SetFont(fonts.bold)
            .SetFontSize(5.8f)
            .SetFontColor(PrimaryColor)
            .SetMarginBottom(0.5f)
            .SetMultipliedLeading(0.85f));

        if (!string.IsNullOrWhiteSpace(rolEnDocumento))
            datosCell.Add(DataRow("Rol:", rolEnDocumento, fonts));

        if (!string.IsNullOrWhiteSpace(cargo))
            datosCell.Add(DataRow("Cargo:", cargo, fonts));

        if (!string.IsNullOrWhiteSpace(departamento))
            datosCell.Add(DataRow("Departamento:", departamento, fonts));

        if (!string.IsNullOrWhiteSpace(cedula))
            datosCell.Add(DataRow("C.I.:", cedula, fonts));

        datosCell.Add(DataRow("Firmado:", firmadoEn.ToString("dd/MM/yyyy HH:mm") + " UTC", fonts));

        datosCell.Add(new Paragraph()
            .SetMarginBottom(0)
            .SetMultipliedLeading(0.85f)
            .Add(new Text("Código: ").SetFont(fonts.bold).SetFontSize(4.8f).SetFontColor(TextGray))
            .Add(new Text(firmaCode).SetFont(fonts.bold).SetFontSize(4.8f).SetFontColor(AccentColor)));

        bodyTable.AddCell(datosCell);

        var qrCell = new Cell()
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetBorderLeft(new iText.Layout.Borders.SolidBorder(BorderColor, 0.75f))
            .SetPadding(1.2f)
            .SetVerticalAlignment(VerticalAlignment.MIDDLE)
            .SetHorizontalAlignment(HorizontalAlignment.CENTER);

        var qrBytes = GenerateQrImage(verificationUrl, pdf);
        if (qrBytes != null)
        {
            qrBytes.ScaleToFit(24, 24)
                .SetHorizontalAlignment(HorizontalAlignment.CENTER)
                .SetMarginTop(1.5f)
                .SetMarginBottom(0);
            qrCell.Add(qrBytes);

            qrCell.Add(new Paragraph("Verificar")
                .SetFont(fonts.regular)
                .SetFontSize(3.8f)
                .SetFontColor(TextGray)
                .SetTextAlignment(TextAlignment.CENTER)
                .SetMarginTop(0)
                .SetMarginBottom(1.5f));
        }
        bodyTable.AddCell(qrCell);

        var footerTable = new Table(1)
            .UseAllAvailableWidth()
            .SetMarginTop(0);

        footerTable.AddCell(new Cell()
            .Add(new Paragraph(
                $"Firma institucional DIITRA · Departamento de Investigación e Innovación Traversari · Verificar en: {verificationUrl}")
                .SetFont(fonts.regular)
                .SetFontSize(3.2f)
                .SetFontColor(TextGray)
                .SetTextAlignment(TextAlignment.CENTER)
                .SetMultipliedLeading(0.85f))
            .SetBackgroundColor(BorderColor)
            .SetBorder(iText.Layout.Borders.Border.NO_BORDER)
            .SetPadding(1.0f));

        return (headerTable, bodyTable, footerTable);
    }

    // ── HELPERS DE RESOLUCIÓN Y GEOMETRÍA ──────────────────────────────

    private static byte[]? ResolveImageBytes(string? rawImage)
    {
        if (string.IsNullOrWhiteSpace(rawImage)) return null;
        try
        {
            if (File.Exists(rawImage))
                return File.ReadAllBytes(rawImage);

            var possiblePaths = new[]
            {
                Path.Combine(AppContext.BaseDirectory, rawImage),
                Path.Combine(Directory.GetCurrentDirectory(), rawImage),
                Path.Combine(Directory.GetCurrentDirectory(), "uploads", rawImage),
                Path.Combine(AppContext.BaseDirectory, "uploads", rawImage)
            };

            foreach (var p in possiblePaths)
            {
                if (File.Exists(p))
                    return File.ReadAllBytes(p);
            }

            string cleanB64 = rawImage.Contains(',') ? rawImage.Split(',')[1] : rawImage;
            return Convert.FromBase64String(cleanB64.Trim());
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static ImageData? TryCreateImageData(byte[]? imgBytes)
    {
        if (imgBytes == null || imgBytes.Length == 0) return null;
        try
        {
            return ImageDataFactory.Create(imgBytes);
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static int ResolveMatrixColumnIndex(string? rolEnDocumento, string? cargo, float? matchX)
    {
        string combined = $"{rolEnDocumento} {cargo}".ToLowerInvariant();

        if (combined.Contains("director") ||
            combined.Contains("docente") ||
            combined.Contains("elaborad") ||
            combined.Contains("investigador") ||
            combined.Contains("autor") ||
            combined.Contains("diitra_docente"))
            return 1;

        if (combined.Contains("carrera") ||
            combined.Contains("revisado 1") ||
            combined.Contains("revisadocoord") ||
            (combined.Contains("coordinador") && !combined.Contains("acad") && !combined.Contains("investig")))
            return 2;

        if (combined.Contains("acad") ||
            combined.Contains("diitra_admin") ||
            combined.Contains("revisado 2") ||
            combined.Contains("investig"))
            return 3;

        if (combined.Contains("vicerrector") ||
            combined.Contains("vicerector") ||
            combined.Contains("aprobado"))
            return 4;

        if (matchX.HasValue)
        {
            float marginX = 51.02f;
            float colWidth = 98.65f;
            for (int i = 1; i <= 4; i++)
            {
                float left = marginX + i * colWidth;
                float right = left + colWidth;
                if (matchX.Value >= left - 15.0f && matchX.Value <= right + 15.0f)
                    return i;
            }
        }

        return 1;
    }

    private static Paragraph DataRow(string label, string value, FontSet fonts, Color? valueColor = null)
    {
        return new Paragraph()
            .SetMarginBottom(0)
            .SetMultipliedLeading(0.85f)
            .Add(new Text($"{label} ").SetFont(fonts.bold).SetFontSize(4.8f).SetFontColor(TextGray))
            .Add(new Text(value).SetFont(fonts.regular).SetFontSize(4.8f)
                .SetFontColor(valueColor ?? TextDark));
    }

    private static Div BuildInitialsPlaceholder(string nombre, FontSet fonts)
    {
        var initials = string.Concat(nombre.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Take(2).Select(w => char.ToUpper(w[0])));

        var div = new Div()
            .SetWidth(38).SetHeight(22)
            .SetBackgroundColor(new DeviceRgb(220, 230, 245))
            .SetBorderRadius(new BorderRadius(3));

        div.Add(new Paragraph(initials)
            .SetFont(fonts.bold)
            .SetFontSize(9.5f)
            .SetFontColor(PrimaryColor)
            .SetTextAlignment(TextAlignment.CENTER)
            .SetMarginTop(2));

        return div;
    }

    private static Div BuildInitialsPlaceholderCompact(string nombre, FontSet fonts)
    {
        var initials = string.Concat(nombre.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Take(2).Select(w => char.ToUpper(w[0])));

        var div = new Div()
            .SetWidth(26).SetHeight(18)
            .SetBackgroundColor(new DeviceRgb(220, 230, 245))
            .SetBorderRadius(new BorderRadius(2));

        div.Add(new Paragraph(initials)
            .SetFont(fonts.bold)
            .SetFontSize(8.0f)
            .SetFontColor(PrimaryColor)
            .SetTextAlignment(TextAlignment.CENTER)
            .SetMarginTop(1.5f));

        return div;
    }

    private static Image? GenerateQrImage(string url, PdfDocument pdf)
    {
        try
        {
            var barcode = new BarcodeQRCode(url);
            return new Image(barcode.CreateFormXObject(pdf))
                .ScaleToFit(24, 24)
                .SetHorizontalAlignment(HorizontalAlignment.CENTER);
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static FontSet LoadFonts()
    {
        var localFontsDir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Resources", "Fonts");
        var localBoldPath = Path.Combine(localFontsDir, "OpenSans-Bold.ttf");
        var localRegularPath = Path.Combine(localFontsDir, "OpenSans-Regular.ttf");

        var candidatesBold = new[]
        {
            localBoldPath,
            @"C:\Windows\Fonts\NotoSans-Bold.ttf",
            @"C:\Windows\Fonts\segoeui.ttf",
            @"/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
            @"/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        };
        var candidatesRegular = new[]
        {
            localRegularPath,
            @"C:\Windows\Fonts\NotoSans-Regular.ttf",
            @"C:\Windows\Fonts\segoeui.ttf",
            @"/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
            @"/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        };

        var boldPath = candidatesBold.FirstOrDefault(File.Exists);
        var regularPath = candidatesRegular.FirstOrDefault(File.Exists);

        PdfFont boldFont;
        try { boldFont = boldPath != null ? PdfFontFactory.CreateFont(boldPath, PdfFontFactory.EmbeddingStrategy.PREFER_EMBEDDED) : PdfFontFactory.CreateFont(StandardFonts.HELVETICA_BOLD); }
        catch (Exception) { boldFont = PdfFontFactory.CreateFont(StandardFonts.HELVETICA_BOLD); }

        PdfFont regularFont;
        try { regularFont = regularPath != null ? PdfFontFactory.CreateFont(regularPath, PdfFontFactory.EmbeddingStrategy.PREFER_EMBEDDED) : PdfFontFactory.CreateFont(StandardFonts.HELVETICA); }
        catch (Exception) { regularFont = PdfFontFactory.CreateFont(StandardFonts.HELVETICA); }

        return new FontSet(boldFont, regularFont);
    }

    private static string FormatNombreMultiLine(string nombreCompleto)
    {
        if (string.IsNullOrWhiteSpace(nombreCompleto)) return string.Empty;
        var parts = nombreCompleto.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length <= 2) return nombreCompleto;

        int half = parts.Length == 3 ? 1 : parts.Length / 2;
        var firstLine = string.Join(" ", parts.Take(half));
        var secondLine = string.Join(" ", parts.Skip(half));
        return $"{firstLine}\n{secondLine}";
    }

    private sealed record FontSet(PdfFont bold, PdfFont regular);
}

/// <summary>
/// Analizador de coordenadas y estructura de la sección de firmas en la última página del PDF.
/// Detecta tablas estructuradas de firmas de DIITRA (con fila "Firma:" / "FIRMA" y encabezados
/// "Elaborado por:", "Revisado por:", "Aprobado por:", "Estudiante") midiendo el centro exacto
/// de cada columna y la altura disponible de la fila de firma.
/// </summary>
public class DocumentSignatureLayoutLocator : iText.Kernel.Pdf.Canvas.Parser.Listener.IEventListener
{
    private readonly string? _nombreFirmante;
    private readonly string[] _roleTargets;

    public bool HasStructuredSignatureTable { get; private set; }
    public float? FirmaY { get; private set; }
    public float? HeaderY { get; private set; }
    public float? NombreY { get; private set; }
    public float? ResponsabilidadY { get; private set; }
    public float? FirmanteCenterX { get; private set; }
    public float? FirmanteY { get; private set; }
    public float? RoleCenterX { get; private set; }
    public float? RoleY { get; private set; }

    public float? ElaboradoCenterX { get; private set; }
    public float? RevisadoCenterX { get; private set; }
    public float? AprobadoCenterX { get; private set; }
    public float? EstudianteCenterX { get; private set; }

    public DocumentSignatureLayoutLocator(string? nombreFirmante, bool esDirector)
    {
        _nombreFirmante = nombreFirmante;
        _roleTargets = esDirector
            ? new[] { "Director del Proyecto", "Director de Proyecto", "Elaborado por:" }
            : new[]
            {
                "Coordinador de Investigación",
                "Coordinación de Investigación",
                "Unidad de Investigación",
                "Coordinador de Carrera",
                "Administrador DIITRA",
                "Coordinador",
                "Revisado por:",
                "Aprobado por:",
                "Vicerrectorado"
            };
    }

    public float? EstimateColumnWidth()
    {
        var centers = new[] { EstudianteCenterX, ElaboradoCenterX, RevisadoCenterX, AprobadoCenterX }
            .Where(c => c.HasValue)
            .Select(c => c!.Value)
            .OrderBy(c => c)
            .ToList();

        if (centers.Count >= 2)
        {
            float minGap = float.MaxValue;
            for (int i = 1; i < centers.Count; i++)
            {
                float gap = centers[i] - centers[i - 1];
                if (gap > 40.0f && gap < minGap)
                    minGap = gap;
            }
            if (minGap < float.MaxValue)
                return minGap;
        }
        return null;
    }

    public float? EstimateFirmaRowHeight()
    {
        if (HeaderY.HasValue && NombreY.HasValue && HeaderY.Value > NombreY.Value)
        {
            // Distancia entre encabezado y "Apellidos y Nombres:", descontando el alto de los textos de borde (~24pt)
            float available = (HeaderY.Value - NombreY.Value) - 24.0f;
            if (available >= 26.0f && available <= 85.0f)
                return available;
        }
        return null;
    }

    public float? ResolveColumnCenterX(string? rolEnDocumento, string? cargo)
    {
        string combined = $"{rolEnDocumento} {cargo}".ToLowerInvariant();

        if (combined.Contains("estudiante") && EstudianteCenterX.HasValue)
            return EstudianteCenterX;

        if ((combined.Contains("vicerrector") || combined.Contains("vicerector") || combined.Contains("aprobado"))
            && AprobadoCenterX.HasValue)
            return AprobadoCenterX;

        if ((combined.Contains("revisad") || combined.Contains("coordinador") || combined.Contains("investigación") || combined.Contains("investigacion") || combined.Contains("diitra_admin"))
            && !combined.Contains("director")
            && RevisadoCenterX.HasValue)
            return RevisadoCenterX;

        if ((combined.Contains("director") || combined.Contains("elaborad") || combined.Contains("docente") || combined.Contains("investigador"))
            && ElaboradoCenterX.HasValue)
            return ElaboradoCenterX;

        return RoleCenterX ?? FirmanteCenterX ?? ElaboradoCenterX;
    }

    public void EventOccurred(iText.Kernel.Pdf.Canvas.Parser.Data.IEventData data, iText.Kernel.Pdf.Canvas.Parser.EventType type)
    {
        if (type != iText.Kernel.Pdf.Canvas.Parser.EventType.RENDER_TEXT) return;

        var tri = (iText.Kernel.Pdf.Canvas.Parser.Data.TextRenderInfo)data;
        var text = tri.GetText();
        if (string.IsNullOrWhiteSpace(text)) return;

        var baseline = tri.GetBaseline();
        var startPt = baseline.GetStartPoint();
        var endPt = baseline.GetEndPoint();
        float centerX = (startPt.Get(0) + endPt.Get(0)) / 2.0f;
        float y = startPt.Get(1);
        string trimmed = text.Trim();

        if (trimmed.Contains("RESPONSABILIDAD", StringComparison.OrdinalIgnoreCase))
        {
            ResponsabilidadY = y;
        }

        // Encabezados de columna de la tabla de firmas DIITRA
        if (trimmed.StartsWith("Elaborado", StringComparison.OrdinalIgnoreCase))
        {
            ElaboradoCenterX = centerX;
            HeaderY = y;
        }
        else if (trimmed.StartsWith("Revisado", StringComparison.OrdinalIgnoreCase))
        {
            RevisadoCenterX = centerX;
            HeaderY = y;
        }
        else if (trimmed.StartsWith("Aprobado", StringComparison.OrdinalIgnoreCase))
        {
            AprobadoCenterX = centerX;
            HeaderY = y;
        }
        else if (trimmed.Equals("Estudiante", StringComparison.OrdinalIgnoreCase) && HeaderY.HasValue && Math.Abs(y - HeaderY.Value) < 12.0f)
        {
            EstudianteCenterX = centerX;
        }

        // Fila "Firma:" o "FIRMA"
        if (trimmed.Equals("Firma:", StringComparison.OrdinalIgnoreCase) ||
            trimmed.Equals("FIRMA", StringComparison.OrdinalIgnoreCase))
        {
            FirmaY = y;
            HasStructuredSignatureTable = true;
        }

        // Fila "Apellidos y Nombres:" o "NOMBRE"
        if (trimmed.Contains("Apellidos y Nombres", StringComparison.OrdinalIgnoreCase) ||
            trimmed.Equals("NOMBRE", StringComparison.OrdinalIgnoreCase))
        {
            NombreY = y;
            if (FirmaY.HasValue)
                HasStructuredSignatureTable = true;
        }

        foreach (var target in _roleTargets)
        {
            if (trimmed.Contains(target, StringComparison.OrdinalIgnoreCase))
            {
                RoleCenterX = centerX;
                RoleY = y;
                break;
            }
        }

        if (!string.IsNullOrWhiteSpace(_nombreFirmante) &&
            trimmed.Contains(_nombreFirmante, StringComparison.OrdinalIgnoreCase))
        {
            FirmanteCenterX = centerX;
            FirmanteY = y;
        }
    }

    public ICollection<iText.Kernel.Pdf.Canvas.Parser.EventType> GetSupportedEvents()
    {
        return new[] { iText.Kernel.Pdf.Canvas.Parser.EventType.RENDER_TEXT };
    }
}
