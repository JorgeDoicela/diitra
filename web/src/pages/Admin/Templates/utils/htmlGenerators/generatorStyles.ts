import type { TableSection } from '../../types';
import { resolveHeaderColor, getContrastFg } from '../../components/properties/SharedColorPicker';

export const COLORS = {
    blue: '{{ theme.colors.primary }}',
    gold: '{{ theme.colors.secondary }}',
    gray: '{{ theme.colors.text }}',
    lightBlue: '#f0f3f9',
    lightGold: '#fdf8ef',
    lightGray: '#f8fafc',
};

export const headerBg = (style?: string) => {
    if (!style) {
        return `background: {{default theme.colors.table_header_bg "#222c57"}}; color: {{default theme.colors.table_header_color "#ffffff"}} !important;`;
    }
    const clean = style.trim().toLowerCase();
    if (clean === 'blue' || clean === 'default' || clean === 'navy') {
        return `background: {{default theme.colors.table_header_bg "#222c57"}}; color: {{default theme.colors.table_header_color "#ffffff"}} !important;`;
    }
    if (clean === 'gold') {
        return `background: {{default theme.colors.secondary "#c4a857"}}; color: #ffffff !important;`;
    }
    if (clean === 'gray' || clean === 'slate') {
        return `background: #f1f5f9; color: {{default theme.colors.text "#1a1a1a"}};`;
    }
    if (clean === 'none' || clean === 'transparent') {
        return `background: transparent; color: {{default theme.colors.text "#1a1a1a"}};`;
    }

    // Color independiente configurado en el bloque (HEX, RGB, etc.)
    const resolvedBg = resolveHeaderColor(style);
    const fg = getContrastFg(resolvedBg);
    return `background: ${resolvedBg}; color: ${fg} !important;`;
};

export const BASE_STYLES = `
<style>
  * { box-sizing: border-box; }
  
  @page {
      margin-top: {{default theme.layout.margin_top "2.5cm"}};
      margin-bottom: {{default theme.layout.margin_bottom "1.5cm"}};
      margin-left: {{default theme.layout.margin_left "2cm"}};
      margin-right: {{default theme.layout.margin_right "2cm"}};
      size: A4 {{default theme.layout.page_orientation "portrait"}};
  }

  @page landscape-page {
      size: A4 landscape;
  }

  .landscape-section {
      page: landscape-page;
      width: 100%;
      position: relative;
  }

  @page portrait-page {
      size: A4 portrait;
  }

  .portrait-section {
      page: portrait-page;
      width: 100%;
      position: relative;
  }

  /* Reset y Core del Documento con Tematización Dinámica */
  .doc-container { 
      font-family: {{ theme.typography.font_family }}; 
      font-size: {{default theme.typography.base_size "10pt"}};
      color: {{ theme.colors.text }}; 
      line-height: {{ theme.typography.line_height }};
      padding: 0; 
      background: transparent; 
      position: relative;
  }
  
  /* Marca de Agua / Imagen de Fondo de Hojas Paginadas (PDF Paged Media) */
  .doc-watermark {
      position: fixed;
      top: 0;
      left: 0;
      width: 210mm;
      height: 0;
      line-height: 0;
      font-size: 0;
      z-index: -1;
      pointer-events: none;
      {{#if theme.brand.background_image}}
      background-image: url('{{ theme.brand.background_image }}');
      background-size: {{default theme.brand.background_fit "contain"}};
      background-position: center center;
      background-repeat: no-repeat;
      opacity: {{default theme.brand.background_opacity "0.12"}};
      {{/if}}
  }
  
  /* Portada (Cover Page) Full Bleed con Imagen de Fondo y Z-Index */
  .cover-page {
      font-family: {{ theme.typography.font_family }};
      position: relative;
      width: 210mm;
      height: 296.5mm;
      min-height: 296.5mm;
      max-height: 296.5mm;
      box-sizing: border-box;
      padding: 0;
      margin: 0;
      {{#if portada_base64}}
      background-image: url('data:{{default portada_mime "image/jpeg"}};base64,{{portada_base64}}');
      background-size: 100% 100%;
      background-repeat: no-repeat;
      {{/if}}
      color: {{ theme.colors.primary }};
      z-index: 1000;
      overflow: hidden;
      page-break-inside: avoid;
      page-break-after: always;
  }

  .cover-overlay {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      padding: 3cm 2cm;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      justify-content: space-around;
  }

  .main-label {
      font-family: {{ theme.typography.font_family }};
      font-size: 24pt;
      font-weight: bold;
      color: {{ theme.colors.secondary }};
      text-transform: uppercase;
      letter-spacing: 1px;
      margin: 0;
      width: 100%;
  }

  .project-theme {
      font-family: {{ theme.typography.font_family }};
      font-size: 16pt;
      font-weight: bold;
      color: {{ theme.colors.primary }};
      text-transform: uppercase;
      margin: 1.5cm 0;
      line-height: 1.3;
      width: 100%;
      word-wrap: break-word;
  }

  .career-container {
      margin: 1cm 0;
      text-align: center;
      width: 100%;
  }

  .career-label {
      font-family: {{ theme.typography.font_family }};
      font-size: 12pt;
      font-weight: bold;
      color: {{ theme.colors.primary }};
      text-transform: uppercase;
  }

  .career-value {
      font-family: {{ theme.typography.font_family }};
      font-size: 12pt;
      font-weight: normal;
      color: {{ theme.colors.primary }};
      text-transform: uppercase;
      margin-top: 4px;
  }

  .period-container {
      width: 100%;
      margin-top: 1cm;
      text-align: center;
  }

  .period-label {
      font-family: {{ theme.typography.font_family }};
      font-size: 11pt;
      font-weight: bold;
      text-transform: uppercase;
      color: {{ theme.colors.primary }};
  }

  .period-value {
      font-family: {{ theme.typography.font_family }};
      font-size: 11pt;
      font-weight: normal;
      text-transform: uppercase;
      color: {{ theme.colors.primary }};
      margin-top: 2px;
  }
  
  /* Código normativo del formato (esquina superior derecha) */
  .doc-normative-code {
      width: 100%;
      text-align: right;
      font-size: 8.5pt;
      font-weight: bold;
      color: #64748b;
      margin-bottom: 10px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
  }

  /* Títulos de sección con prevención estricta de encabezados huérfanos */
  .title-h1 { 
      font-size: 16pt; 
      font-weight: bold; 
      color: {{default theme.colors.primary "#222c57"}}; 
      margin-top: 35px; 
      text-transform: uppercase; 
      break-after: avoid;
      page-break-after: avoid;
  }
  .title-h2 { 
      font-size: 10pt; 
      font-weight: 800; 
      background: {{default theme.colors.table_header_bg "#222c57"}}; 
      color: {{default theme.colors.table_header_color "#ffffff"}} !important; 
      padding: 6px 12px; 
      margin-top: 25px; 
      text-transform: uppercase; 
      break-after: avoid;
      page-break-after: avoid;
  }
  .title-h3 { 
      font-size: 9.5pt; 
      font-weight: bold; 
      color: {{default theme.colors.secondary "#c4a857"}}; 
      margin-top: 15px; 
      text-transform: uppercase; 
      break-after: avoid;
      page-break-after: avoid;
  }
  .doc-section-header, p.section-title-p {
      break-after: avoid;
      page-break-after: avoid;
  }
  
  /* Tablas generales compactas con bordes negros (formato premium original) */
  .info-table, .data-table, table { 
      width: 100%; 
      border-collapse: collapse; 
      margin-bottom: 12px; 
      font-size: 9pt; 
      background: #ffffff; 
  }
  thead {
      display: table-header-group !important;
      break-inside: avoid;
      page-break-inside: avoid;
  }
  tfoot {
      display: table-footer-group !important;
  }
  tr {
      break-inside: avoid !important;
      page-break-inside: avoid !important;
  }
  .info-table td, .info-table th, .data-table td, .data-table th { 
      border: 1px solid #000000; 
      padding: 0 8px; 
      height: 0.6cm;
      vertical-align: middle; 
      color: #000000;
  }
  .info-table th, .data-table th { 
      font-weight: bold; 
      text-transform: uppercase; 
      font-size: 8.5pt; 
      background: {{ theme.colors.table_header_bg }};
      color: {{ theme.colors.table_header_color }};
      text-align: center;
  }
  .label-cell { 
      font-weight: bold; 
      background: {{ theme.colors.table_header_bg }}; 
      color: {{ theme.colors.table_header_color }};
      width: 35%; 
      text-transform: uppercase; 
      font-size: 8.5pt; 
  }
  
  /* Texto enriquecido con control de líneas huérfanas y viudas */
  .rich-content { 
      font-size: 9.5pt; 
      text-align: justify; 
      color: #000000; 
      margin-top: 10px; 
      line-height: 1.4; 
      orphans: 3;
      widows: 3;
  }
  .rich-content p { margin: 6px 0; orphans: 3; widows: 3; }
  .rich-content ul, .rich-content ol { padding-left: 20px; margin: 6px 0; break-inside: avoid; page-break-inside: avoid; }
  .rich-content table { width: 100%; border-collapse: collapse; margin: 10px 0; }
  .rich-content table td, .rich-content table th { border: 1px solid #000000; padding: 6px 8px; font-size: 9pt; }
  .rich-content table th { background: {{ theme.colors.table_header_bg }}; color: {{ theme.colors.table_header_color }}; font-weight: bold; }
  
  /* Dos columnas */
  .two-col-wrapper { display: table; width: 100%; border-collapse: collapse; margin-top: 15px; break-inside: avoid; page-break-inside: avoid; }
  .two-col-cell    { display: table-cell; width: 50%; border: 1px solid #000000; vertical-align: top; }
  .col-header      { padding: 8px 12px; font-weight: bold; text-transform: uppercase; font-size: 9pt; break-after: avoid; page-break-after: avoid; }
  .col-body        { padding: 10px 12px; font-size: 9pt; line-height: 1.4; }
  
  /* Salto de página canónico W3C / iText */
  .page-break { 
      break-after: page !important; 
      page-break-after: always !important; 
      height: 0 !important; 
      line-height: 0 !important; 
      font-size: 0 !important; 
      clear: both; 
  }
  .keep-together { 
      break-inside: avoid !important; 
      page-break-inside: avoid !important; 
  }
  
  /* Firmas y Trazabilidad */
  .signatures-row { display: flex; justify-content: space-around; margin-top: 80px; flex-wrap: wrap; gap: 20px; break-inside: avoid; page-break-inside: avoid; }
  .sig-box        { text-align: center; min-width: 180px; padding-top: 12px; border-top: 1px solid #000000; font-size: 9pt; line-height: 1.5; break-inside: avoid; page-break-inside: avoid; }
  .sig-label      { font-weight: bold; font-size: 8pt; color: #475569; text-transform: uppercase; margin-bottom: 6px; }
  .sig-footer     { text-align: center; font-size: 8pt; color: #94a3b8; margin-top: 20px; border-top: 1px dashed #e2e8f0; padding-top: 8px; }
</style>
`;

export const renderSection = (section: TableSection): string => {
    const thStyle = headerBg(section.headerStyle);
    const headers = section.headers?.map((h, i) =>
        `<th style="${thStyle}${section.colWidths?.[i] ? ` width: ${section.colWidths[i]};` : ''}">${h}</th>`
    ).join('') ?? '';

    const rows = (section.rows ?? []).map(row =>
        `<tr>${row.cells.map(c => `<td>${c}</td>`).join('')}</tr>`
    ).join('');

    return `
  <p style="font-weight: bold; font-size: 9pt; text-transform: uppercase; color: ${COLORS.blue}; margin: 14px 0 4px;">${section.title}</p>
  <table class="info-table">
    <thead><tr>${headers}</tr></thead>
    <tbody>${rows}</tbody>
  </table>
`;
};
