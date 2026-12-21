import type { DocumentBlock, ImpactCategory } from '../../types';
import { DEFAULT_IMPACT_CATEGORIES, DEFAULT_TECHNICAL_SUBSECTIONS } from '../../types';

import { resolveHeaderColor, getContrastFg } from '../../components/properties/SharedColorPicker';
import { FEATURES } from '../../../../../core/config/features';

export const generateProjectGeneralHtml = (block: DocumentBlock): string => {
    const c: any = block.config || {};
    const title = c.title || block.title || '1.  IDENTIFICACIÓN DEL PROYECTO';
    const defaultHeaderBg = resolveHeaderColor(c.headerColor || '#222c57');
    const borderStyle = c.borderStyle || 'solid';
    const isNoBorder = borderStyle === 'none';

    const tableBorderStyle = isNoBorder ? 'border: none;' : 'border: 1px solid #000000;';
    const cellBorder = isNoBorder ? 'border-bottom: 1px solid #000000;' : 'border: 1px solid #000000;';

    const resolveBg = (variant?: string, defaultColor = defaultHeaderBg) => {
        if (variant === 'banner_gold') return '#c4a857';
        if (variant === 'banner_emerald') return '#065f46';
        if (variant === 'banner_navy') return '#222c57';
        if (variant && (variant.startsWith('#') || variant.startsWith('rgb') || variant.startsWith('hsl'))) return variant;
        return defaultColor;
    };

    const customFields: any[] = Array.isArray(c.customFields) ? c.customFields : [];

    interface HtmlItem {
        id: string;
        html: string;
    }

    const items: HtmlItem[] = [];

    // 1. NOMBRE DEL PROYECTO
    if (c.showTitulo !== false) {
        const bg = resolveBg(c.variant_showTitulo);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showTitulo ? `${c.customLabel_showTitulo.trim()}:` : 'NOMBRE DEL PROYECTO:';
        const sc = c.customScriban_showTitulo || 'titulo';
        const req = c.req_showTitulo || 'Es el título del proyecto; deben escribir un nombre claro, específico y relacionado con el problema o solución que se investiga.';
        items.push({
            id: 'showTitulo',
            html: `
      <!-- 1. NOMBRE DEL PROYECTO -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default ${sc} "[${req.trim()}]"}}</td>
      </tr>`
        });
    }

    // 1.1 CÓDIGO DEL PROYECTO
    if (c.showCodigo !== false) {
        const bg = resolveBg(c.variant_showCodigo);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showCodigo ? `${c.customLabel_showCodigo.trim()}:` : 'CÓDIGO DEL PROYECTO:';
        const sc = c.customScriban_showCodigo || 'codigo_proyecto';
        const req = c.req_showCodigo || 'INV-PROY-26.27-01';
        items.push({
            id: 'showCodigo',
            html: `
      <!-- 1.1 CÓDIGO DEL PROYECTO -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; font-family: monospace; color: #000000; ${cellBorder} vertical-align: middle;">{{default ${sc} "${req.trim()}"}}</td>
      </tr>`
        });
    }

    // 2. PROGRAMA
    if (c.showPrograma !== false) {
        const bg = resolveBg(c.variant_showPrograma);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showPrograma ? `${c.customLabel_showPrograma.trim()}:` : 'PROGRAMA:';
        const sc = c.customScriban_showPrograma || 'programa';
        const req = c.req_showPrograma || 'Elija un elemento.';
        items.push({
            id: 'showPrograma',
            html: `
      <!-- 2. PROGRAMA -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{default ${sc} "${req.trim()}"}}</td>
      </tr>`
        });
    }

    // 3. GRUPO DE INVESTIGACIÓN (LAYOUT OFICIAL CACES SUB-GRILLA SI/NO)
    if (c.showGrupo !== false) {
        const bg = resolveBg(c.variant_showGrupo);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showGrupo ? `${c.customLabel_showGrupo.trim()}:` : 'GRUPO DE INVESTIGACIÓN AL QUE PERTENECE EL PROYECTO:';
        const sc = c.customScriban_showGrupo || 'grupo_investigacion';
        const req = c.req_showGrupo || 'Escriba el Nombre o N/A';
        items.push({
            id: 'showGrupo',
            html: `
      <!-- 3. GRUPO DE INVESTIGACIÓN -->
      <tr style="page-break-inside: avoid;">
        <td rowspan="2" style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td style="font-weight: bold; font-size: 8pt; text-align: center; ${cellBorder} padding: 5px 4px; vertical-align: middle;">SI</td>
        <td style="text-align: center; ${cellBorder} padding: 5px 4px; font-size: 8.5pt; vertical-align: middle;">{{#if (eq ${sc}_tipo "SI")}}X{{/if}}</td>
        <td rowspan="2" colspan="4" style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{#if ${sc}}}{{${sc}}}{{else}}[${req.trim()}]{{/if}}</td>
      </tr>
      <tr style="page-break-inside: avoid;">
        <td style="font-weight: bold; font-size: 8pt; text-align: center; ${cellBorder} padding: 5px 4px; vertical-align: middle;">NO</td>
        <td style="text-align: center; ${cellBorder} padding: 5px 4px; font-size: 8.5pt; vertical-align: middle;">{{#if (eq ${sc}_tipo "NO")}}X{{else}}{{#unless ${sc}_tipo}}X{{/unless}}{{/if}}</td>
      </tr>`
        });
    }

    // 4. LÍNEA Y SUBLÍNEA DE INVESTIGACIÓN
    if (c.showLinea !== false) {
        const bg = resolveBg(c.variant_showLinea);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showLinea ? `${c.customLabel_showLinea.trim()}:` : 'LÍNEA DE INVESTIGACIÓN:';
        const sc = c.customScriban_showLinea || 'linea_investigacion';
        const reqLinea = c.req_showLinea || 'Define el área general del conocimiento del proyecto; deben escribir una línea institucional vigente.';
        const reqSublinea = c.req_showSublinea || 'Especifica el enfoque particular dentro de la línea; deben escribir la sublínea que se relacione directamente con el tema.';
        
        let dominioHtml = '';
        if (FEATURES.SHOW_ACADEMIC_DOMAINS && c.showDominio === true) {
            dominioHtml = `
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">DOMINIO:</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default dominio "[Área del conocimiento]"}}</td>
      </tr>`;
        }

        items.push({
            id: 'showLinea',
            html: `
      <!-- 4. LÍNEA Y SUBLÍNEA DE INVESTIGACIÓN -->${dominioHtml}
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{default ${sc} "[${reqLinea.trim()}]"}}</td>
      </tr>
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">SUBLÍNEA DE INVESTIGACIÓN:</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{default sublinea_investigacion "[${reqSublinea.trim()}]"}}</td>
      </tr>`
        });
    }

    // 5. TIPO DE INVESTIGACIÓN (LAYOUT OFICIAL CACES 4 CASILLAS)
    if (c.showTipo !== false) {
        const bg = resolveBg(c.variant_showTipo);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showTipo ? `${c.customLabel_showTipo.trim()}:` : 'TIPO DE INVESTIGACIÓN (X):';
        const sc = c.customScriban_showTipo || 'tipo_investigacion';
        items.push({
            id: 'showTipo',
            html: `
      <!-- 5. TIPO DE INVESTIGACIÓN (X) -->
      <tr style="page-break-inside: avoid;">
        <td rowspan="2" style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td style="font-weight: bold; font-size: 7.5pt; text-align: center; ${cellBorder} padding: 5px 2px; vertical-align: middle;">BÁSICA PURA</td>
        <td style="text-align: center; font-size: 8.5pt; ${cellBorder} padding: 5px 4px; vertical-align: middle;">{{#if (eq ${sc} "BASICA PURA")}}X{{/if}}</td>
        <td rowspan="2" style="font-weight: bold; font-size: 7.5pt; text-align: center; ${cellBorder} padding: 5px 4px; vertical-align: middle;">APLICADA</td>
        <td rowspan="2" style="text-align: center; font-size: 8.5pt; ${cellBorder} padding: 5px 4px; vertical-align: middle;">{{#if (eq ${sc} "APLICADA")}}X{{/if}}</td>
        <td rowspan="2" style="font-weight: bold; font-size: 7pt; text-align: center; ${cellBorder} padding: 5px 2px; vertical-align: middle;">DESARROLLO EXPERIMENTAL</td>
        <td rowspan="2" style="text-align: center; font-size: 8.5pt; ${cellBorder} padding: 5px 4px; vertical-align: middle;">{{#if (eq ${sc} "DESARROLLO EXPERIMENTAL")}}X{{/if}}</td>
      </tr>
      <tr style="page-break-inside: avoid;">
        <td style="font-weight: bold; font-size: 7.5pt; text-align: center; ${cellBorder} padding: 5px 2px; vertical-align: middle;">BÁSICA ORIENTADA</td>
        <td style="text-align: center; font-size: 8.5pt; ${cellBorder} padding: 5px 4px; vertical-align: middle;">{{#if (eq ${sc} "BASICA ORIENTADA")}}X{{/if}}</td>
      </tr>`
        });
    }

    // 6. CLASIFICACIÓN CACES / UNESCO (TABLA INDEPENDIENTE: ÁREA DE CONOCIMIENTO)
    let areaConocimientoHtml = '';
    if (c.showCaces === true) {
        const bg = resolveBg(c.variant_showCaces);
        const fg = getContrastFg(bg);
        const reqAnexo = 'Ver Anexo 1: Clasificación de Campos del Conocimiento (Campo amplio, específico y detallado).';
        areaConocimientoHtml = `
  <!-- SUB-BLOQUE: ÁREA DE CONOCIMIENTO -->
  <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: ${defaultHeaderBg}; margin-top: 14px; margin-bottom: 6px; margin-left: 35px; font-family: {{ theme.typography.font_family }};">ÁREA DE CONOCIMIENTO</p>
  <table style="width: 100%; border-collapse: collapse; ${tableBorderStyle} font-family: {{ theme.typography.font_family }}; table-layout: fixed;">
    <colgroup>
      <col style="width: 34%;" />
      <col style="width: 66%;" />
    </colgroup>
    <tbody>
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">CAMPO AMPLIO</td>
        <td style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default campo_amplio CampoAmplio "[${reqAnexo}]"}}</td>
      </tr>
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">CAMPO ESPECÍFICO</td>
        <td style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default campo_especifico CampoEspecifico "[${reqAnexo}]"}}</td>
      </tr>
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">CAMPO DETALLADO</td>
        <td style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default campo_detallado CampoDetallado "[${reqAnexo}]"}}</td>
      </tr>
    </tbody>
  </table>`;
    }

    // 6.1 VINCULACIÓN CON LA SOCIEDAD/COMUNIDAD (TABLA INDEPENDIENTE)
    let vinculacionHtml = '';
    if (c.showVinculacion === true) {
        const bg = resolveBg(c.variant_showVinculacion);
        const fg = getContrastFg(bg);
        vinculacionHtml = `
  <!-- SUB-BLOQUE: VINCULACIÓN CON LA SOCIEDAD/COMUNIDAD -->
  <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: ${defaultHeaderBg}; margin-top: 14px; margin-bottom: 6px; margin-left: 35px; font-family: {{ theme.typography.font_family }};">VINCULACIÓN CON LA SOCIEDAD/COMUNIDAD</p>
  <table style="width: 100%; border-collapse: collapse; ${tableBorderStyle} font-family: {{ theme.typography.font_family }}; table-layout: fixed;">
    <colgroup>
      <col style="width: 34%;" />
      <col style="width: 66%;" />
    </colgroup>
    <thead>
      <tr style="page-break-inside: avoid;">
        <th style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; text-align: center; ${cellBorder} vertical-align: middle;">CARRERA</th>
        <th style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; text-align: center; ${cellBorder} vertical-align: middle;">NOMBRE DEL PROYECTO DE VINCULACIÓN (SI APLICA)</th>
      </tr>
    </thead>
    <tbody>
      {{#if vinculacion_proyectos}}
        {{#each vinculacion_proyectos}}
        <tr style="page-break-inside: avoid;">
          <td style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default this.carrera this.Carrera ""}}</td>
          <td style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default this.nombre_proyecto this.NombreProyecto ""}}</td>
        </tr>
        {{/each}}
      {{else}}
        <tr style="page-break-inside: avoid;">
          <td style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default carrera ""}}</td>
          <td style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{default vinculacion_sociedad VinculacionSociedad "[Escriba el nombre del proyecto de vinculación al que este ligado]"}}</td>
        </tr>
      {{/if}}
    </tbody>
  </table>`;
    }

    // 7. CARRERA(S) / ÁREA
    if (c.showCarrera !== false) {
        const bg = resolveBg(c.variant_showCarrera);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showCarrera ? `${c.customLabel_showCarrera.trim()}:` : 'CARRERA(S)/ÁREA:';
        const sc = c.customScriban_showCarrera || 'carrera';
        const reqCarrera = c.req_showCarrera || 'Indica la carrera(s) o área académica involucrada; deben escribir una o varias carreras relacionadas con el proyecto.';
        items.push({
            id: 'showCarrera',
            html: `
      <!-- 7. CARRERA(S)/ÁREA -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{#if ${sc}}}{{${sc}}}{{else}}[${reqCarrera.trim()}]{{/if}}</td>
      </tr>`
        });
    }

    // 8. PERIODO ACADÉMICO DE CONVOCATORIA Y TIEMPO DE EJECUCIÓN
    if (c.showConvocatoria !== false) {
        const bg = resolveBg(c.variant_showConvocatoria);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showConvocatoria ? `${c.customLabel_showConvocatoria.trim()}:` : 'PERIODO ACADÉMICO DE CONVOCATORIA:';
        const sc = c.customScriban_showConvocatoria || 'periodo';
        const reqPeriodo = c.req_showConvocatoria || 'Señala el periodo en que se presentó o aprobó el proyecto; deben escribir el periodo académico oficial.';
        const reqTiempo = c.req_showTiempo || 'Indica la duración total del proyecto; deben escribir el número de meses o el rango de fechas.';
        items.push({
            id: 'showConvocatoria',
            html: `
      <!-- 8. PERIODO ACADÉMICO DE CONVOCATORIA -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{default ${sc} "[${reqPeriodo.trim()}]"}}</td>
      </tr>
      <!-- TIEMPO DE EJECUCIÓN -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">TIEMPO DE EJECUCIÓN:</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{default tiempo_ejecucion meses_ejecucion "[${reqTiempo.trim()}]"}}</td>
      </tr>`
        });
    }

    // 9. DIRECTOR DEL PROYECTO
    if (c.showDirector !== false) {
        const bg = resolveBg(c.variant_showDirector);
        const fg = getContrastFg(bg);
        const label = c.customLabel_showDirector ? `${c.customLabel_showDirector.trim()}:` : 'DIRECTOR DEL PROYECTO:';
        const sc = c.customScriban_showDirector || 'director_proyecto';
        const req = c.req_showDirector || 'Título abreviado, Apellidos y Nombres Completos';
        items.push({
            id: 'showDirector',
            html: `
      <!-- 9. DIRECTOR DEL PROYECTO -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${label}</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; font-style: italic; color: #475569; ${cellBorder} vertical-align: middle;">{{default ${sc} "[${req.trim()}]"}}</td>
      </tr>`
        });
    }

    // 10. FECHAS (BANNER DORADO O PERSONALIZADO)
    if (c.showFechas !== false) {
        const bg = resolveBg(c.variant_showFechas, '#c4a857');
        const fg = getContrastFg(bg);
        items.push({
            id: 'showFechas',
            html: `
      <!-- 10. BANNER DORADO DE FECHAS -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${bg} !important; color: ${fg} !important; font-weight: bold; font-size: 7.5pt; text-align: center; ${cellBorder} padding: 6px 4px; vertical-align: middle;">FECHA DE PRESENTACIÓN DEL PROYECTO</td>
        <td colspan="3" style="background-color: ${bg} !important; color: ${fg} !important; font-weight: bold; font-size: 7.5pt; text-align: center; ${cellBorder} padding: 6px 4px; vertical-align: middle;">FECHA PREVISTA DE INICIO DEL PROYECTO</td>
        <td colspan="3" style="background-color: ${bg} !important; color: ${fg} !important; font-weight: bold; font-size: 7.5pt; text-align: center; ${cellBorder} padding: 6px 4px; vertical-align: middle;">FECHA PREVISTA DE FINALIZACIÓN DEL PROYECTO</td>
      </tr>
      <tr style="page-break-inside: avoid;">
        <td style="text-align: center; font-size: 8pt; ${cellBorder} padding: 5px 4px; vertical-align: middle;">{{default fecha_presentacion "[día/mes/año]"}}</td>
        <td colspan="3" style="text-align: center; font-size: 8pt; ${cellBorder} padding: 5px 4px; vertical-align: middle;">{{default fecha_inicio "[día/mes/año]"}}</td>
        <td colspan="3" style="text-align: center; font-size: 8pt; ${cellBorder} padding: 5px 4px; vertical-align: middle;">{{default fecha_fin "[día/mes/año]"}}</td>
      </tr>`
        });
    }

    // 11. CAMPOS Y BANNERS EXTRA PERSONALIZADOS
    customFields.forEach((field, fIdx) => {
        const fieldKey = field.fieldKey || `custom_${fIdx}`;
        const isBanner = field.isGroupHeader || field.variant?.startsWith('banner');
        const fieldBg = resolveBg(field.variant, defaultHeaderBg);
        const fieldFg = getContrastFg(fieldBg);
        const scVar = field.scriptVariable || field.fieldKey || `custom_${fIdx}`;

        if (isBanner) {
            items.push({
                id: fieldKey,
                html: `
      <!-- BANNER PERSONALIZADO: ${field.label || 'SECCIÓN'} -->
      <tr style="page-break-inside: avoid;">
        <td colspan="7" style="background-color: ${fieldBg} !important; color: ${fieldFg} !important; padding: 6px 4px; font-weight: bold; font-size: 8pt; text-align: center; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${field.label || 'NUEVA SECCIÓN TEMÁTICA'}</td>
      </tr>`
            });
        } else {
            items.push({
                id: fieldKey,
                html: `
      <!-- CAMPO PERSONALIZADO: ${field.label || fieldKey} -->
      <tr style="page-break-inside: avoid;">
        <td style="background-color: ${fieldBg} !important; color: ${fieldFg} !important; padding: 5px 8px; font-weight: bold; font-size: 8pt; text-transform: uppercase; ${cellBorder} vertical-align: middle;">${field.label ? `${field.label.trim().toUpperCase()}:` : 'CAMPO:'}</td>
        <td colspan="6" style="padding: 5px 8px; font-size: 8.5pt; color: #000000; ${cellBorder} vertical-align: middle;">{{default ${scVar} ""}}</td>
      </tr>`
            });
        }
    });

    // Ordenamiento si el usuario reordenó campos
    const fieldsOrder: string[] = Array.isArray(c.fieldsOrder) ? c.fieldsOrder : [];
    if (fieldsOrder.length > 0) {
        items.sort((a, b) => {
            const idxA = fieldsOrder.indexOf(a.id);
            const idxB = fieldsOrder.indexOf(b.id);
            if (idxA === -1 && idxB === -1) return 0;
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
        });
    }

    return `
  <!-- BLOQUE: 1. IDENTIFICACIÓN DEL PROYECTO -->
  <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: ${defaultHeaderBg}; margin-top: 14px; margin-bottom: 6px; margin-left: 35px; font-family: {{ theme.typography.font_family }};">${title}</p>
  <table style="width: 100%; border-collapse: collapse; ${tableBorderStyle} font-family: {{ theme.typography.font_family }}; table-layout: fixed;">
    <colgroup>
      <col style="width: 34%;" />
      <col style="width: 13%;" />
      <col style="width: 7%;" />
      <col style="width: 14%;" />
      <col style="width: 7%;" />
      <col style="width: 18%;" />
      <col style="width: 7%;" />
    </colgroup>
    <tbody>
      ${items.map(i => i.html).join('')}
    </tbody>
  </table>${areaConocimientoHtml}${vinculacionHtml}`;
};

export const generateProjectTechnicalHtml = (block: DocumentBlock): string => {
    const c: any = block.config || {};
    const headerColorKey = c.technicalHeaderColor || 'navy';

    const resolveHeaderBg = (col: string) => {
        if (col && (col.startsWith('#') || col.startsWith('rgb') || col.startsWith('hsl'))) return col;
        switch (col) {
            case 'gold': return '#c4a857';
            case 'slate': return '#334155';
            case 'emerald': return '#065f46';
            case 'navy':
            default: return '#222c57';
        }
    };
    const headerBgCol = resolveHeaderBg(headerColorKey);
    const goldColor = '#c4a857';
    const borderStyleKey = c.technicalBorderStyle || 'solid';
    const borderColorKey = c.technicalBorderColor || '#000000';
    const borderWidthKey = c.technicalBorderWidth || 1;
    const tableBorder = borderStyleKey === 'none' ? 'border: 0;' : `border: ${borderWidthKey}px ${borderStyleKey} ${borderColorKey};`;
    const cellBorder = borderStyleKey === 'none' ? 'border-bottom: 1px solid #f1f5f9;' : `border: ${borderWidthKey}px ${borderStyleKey} ${borderColorKey};`;

    const sanitizeScribanVar = (rawVar?: string, fallbackKey?: string) => {
        let raw = (rawVar || fallbackKey || 'contenido').trim();
        let clean = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        clean = clean.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
        clean = clean.replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
        if (!clean || /^[0-9]/.test(clean)) {
            clean = `sec_${clean}`;
        }
        return clean;
    };

    const formatDisplayTitle = (prefix?: string, title?: string) => {
        const p = (prefix || '').trim();
        let t = (title || '').trim();
        if (p && t.toLowerCase().startsWith(p.toLowerCase())) {
            t = t.substring(p.length).trim();
        }
        return p ? `${p} ${t}`.trim().toUpperCase() : t.toUpperCase();
    };

    const resolveVariantStyles = (v?: string) => {
        if (v === 'banner_gold') return { bg: goldColor, fg: '#000000' };
        if (v === 'banner_navy') return { bg: headerBgCol, fg: '#ffffff' };
        if (v === 'banner_emerald') return { bg: '#065f46', fg: '#ffffff' };
        if (v === 'standard') return { bg: '#ffffff', fg: '#000000' };
        return { bg: headerBgCol, fg: '#ffffff' };
    };

    const rawSections = (c.technicalSections && Array.isArray(c.technicalSections) && c.technicalSections.length > 0)
        ? c.technicalSections
        : DEFAULT_TECHNICAL_SUBSECTIONS;

    const activeSections: any[] = rawSections.filter((s: any) => s.enabled !== false);

    if (activeSections.length === 0) return '';

    // Matriz Reticular Interactiva Institucional (table_2col con segmentación W3C de saltos)
    const tableSegments: string[][] = [[]];
    let i = 0;

    while (i < activeSections.length) {
        const sec = activeSections[i];
        const displayTitle = formatDisplayTitle(sec.numberPrefix, sec.title);
        const varName = sanitizeScribanVar(sec.scribanVariable, sec.fieldKey || sec.key);
        const pascalVar = (sec.fieldKey || sec.key || '').trim();
        const colSpan = sec.colSpan || 2;
        const variant = sec.variant || 'standard';
        const isGroup = sec.isGroupHeader || sec.hasContent === false;
        const avoidInside = sec.avoidBreakInside !== false ? 'page-break-inside: avoid;' : '';
        const { bg: color, fg: fontColor } = resolveVariantStyles(variant);

        // Si la subsección requiere salto de página y el segmento actual ya contiene filas,
        // iniciamos un nuevo segmento de tabla independiente (estándar W3C / iText 7).
        if (sec.pageBreakBefore && tableSegments[tableSegments.length - 1].length > 0) {
            tableSegments.push([]);
        }
        const currentSegment = tableSegments[tableSegments.length - 1];

        if (isGroup || variant === 'banner_gold') {
            currentSegment.push(`
      <tr style="${avoidInside}">
        <td colspan="2" style="background-color: ${color} !important; color: ${fontColor} !important; font-weight: bold; text-align: center; padding: 6px 10px; font-size: 9pt; ${cellBorder} text-transform: uppercase; font-family: {{ theme.typography.font_family }};">${displayTitle}</td>
      </tr>`);
            i++;
        } else if (colSpan === 1) {
            const nextSec = activeSections[i + 1];
            const defaultText1 = sec.placeholder || (sec.requirementText ? `[${sec.requirementText}]` : 'Sin contenido redactado.');
            const tag1 = `{{{default ${varName} ${varName.toUpperCase()} ${pascalVar} ${JSON.stringify(defaultText1)}}}}`;

            if (nextSec && nextSec.colSpan === 1 && !nextSec.isGroupHeader) {
                const nextTitle = formatDisplayTitle(nextSec.numberPrefix, nextSec.title);
                const nextVarName = sanitizeScribanVar(nextSec.scribanVariable, nextSec.fieldKey || nextSec.key);
                const nextPascalVar = (nextSec.fieldKey || nextSec.key || '').trim();
                const { bg: color2, fg: fontColor2 } = resolveVariantStyles(nextSec.variant);
                const defaultText2 = nextSec.placeholder || (nextSec.requirementText ? `[${nextSec.requirementText}]` : 'Sin contenido redactado.');
                const tag2 = `{{{default ${nextVarName} ${nextVarName.toUpperCase()} ${nextPascalVar} ${JSON.stringify(defaultText2)}}}}`;

                currentSegment.push(`
      <tr style="${avoidInside}">
        <td colspan="2" style="padding: 0; border: 0;">
          <table style="width: 100%; border-collapse: collapse; margin: 0; border: 0; table-layout: fixed;">
            <colgroup>
              <col style="width: 50%;" />
              <col style="width: 50%;" />
            </colgroup>
            <tbody>
              <tr>
                <td style="background-color: ${color} !important; color: ${fontColor} !important; text-align: center; font-weight: bold; font-size: 8.5pt; text-transform: uppercase; width: 50%; padding: 6px 10px; ${cellBorder} font-family: {{ theme.typography.font_family }};">${displayTitle}</td>
                <td style="background-color: ${color2} !important; color: ${fontColor2} !important; text-align: center; font-weight: bold; font-size: 8.5pt; text-transform: uppercase; width: 50%; padding: 6px 10px; ${cellBorder} font-family: {{ theme.typography.font_family }};">${nextTitle}</td>
              </tr>
              <tr>
                <td style="padding: 8px 10px; font-size: 8.5pt; color: #000000; vertical-align: top; ${cellBorder} font-family: {{ theme.typography.font_family }}; line-height: 1.4; width: 50%;">${tag1}</td>
                <td style="padding: 8px 10px; font-size: 8.5pt; color: #000000; vertical-align: top; ${cellBorder} font-family: {{ theme.typography.font_family }}; line-height: 1.4; width: 50%;">${tag2}</td>
              </tr>
            </tbody>
          </table>
        </td>
      </tr>`);
                i += 2;
            } else {
                currentSegment.push(`
      <tr style="${avoidInside}">
        <td colspan="2" style="padding: 0; border: 0;">
          <table style="width: 100%; border-collapse: collapse; margin: 0; border: 0; table-layout: fixed;">
            <colgroup>
              <col style="width: 50%;" />
              <col style="width: 50%;" />
            </colgroup>
            <tbody>
              <tr>
                <td style="background-color: ${color} !important; color: ${fontColor} !important; text-align: center; font-weight: bold; font-size: 8.5pt; text-transform: uppercase; width: 50%; padding: 6px 10px; ${cellBorder} font-family: {{ theme.typography.font_family }};">${displayTitle}</td>
                <td style="background-color: #fafafa; width: 50%; ${cellBorder}">&nbsp;</td>
              </tr>
              <tr>
                <td style="padding: 8px 10px; font-size: 8.5pt; color: #000000; vertical-align: top; ${cellBorder} font-family: {{ theme.typography.font_family }}; line-height: 1.4; width: 50%;">${tag1}</td>
                <td style="background-color: #fafafa; width: 50%; ${cellBorder}">&nbsp;</td>
              </tr>
            </tbody>
          </table>
        </td>
      </tr>`);
                i++;
            }
        } else {
            const defaultText1 = sec.placeholder || (sec.requirementText ? `[${sec.requirementText}]` : 'Sin contenido redactado.');
            const tag1 = `{{{default ${varName} ${varName.toUpperCase()} ${pascalVar} ${JSON.stringify(defaultText1)}}}}`;
            const textAlign = variant === 'banner_navy' ? 'center' : 'left';
            currentSegment.push(`
      <tr style="${avoidInside}">
        <td style="background-color: ${color} !important; color: ${fontColor} !important; padding: 6px 10px; font-weight: bold; font-size: 8.5pt; text-transform: uppercase; width: 26%; text-align: ${textAlign}; vertical-align: middle; ${cellBorder} font-family: {{ theme.typography.font_family }};">${displayTitle}</td>
        <td style="padding: 8px 10px; font-size: 8.5pt; color: #000000; vertical-align: top; width: 74%; ${cellBorder} font-family: {{ theme.typography.font_family }}; line-height: 1.4;">${tag1}</td>
      </tr>`);
            i++;
        }
    }

    const validSegments = tableSegments.filter(seg => seg.length > 0);
    const bodyHtml = validSegments.map((segRows) => `
    <table style="width: 100%; border-collapse: collapse; margin-top: 6px; ${tableBorder} table-layout: fixed;">
      <colgroup>
        <col style="width: 26%;" />
        <col style="width: 74%;" />
      </colgroup>
      <tbody>
        ${segRows.join('\n')}
      </tbody>
    </table>`).join('\n  <div class="page-break" style="page-break-after: always; break-after: page; height: 0;"></div>\n');

    const sectionTitle = block.title || '3. ESPECIFICACIÓN DEL PROYECTO';
    return `
  <!-- BLOQUE: ESPECIFICACIÓN DEL PROYECTO -->
  <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: #222c57; margin-top: 18px; margin-bottom: 6px; margin-left: 35px; font-family: {{ theme.typography.font_family }};">${sectionTitle}</p>
  ${bodyHtml}`;
};

export const generateExpectedProductsHtml = (block: DocumentBlock): string => {
    const c: any = block.config || {};
    const productosTitle = c.productosTitle || c.title || '5.  PRODUCTOS ESPERADOS';
    const layoutMode = c.productsLayoutMode || c.layoutMode || 'table_simple';
    const headerColor = resolveHeaderColor(c.productsHeaderColor || c.headerColor || '#222c57');
    const headerFg = getContrastFg(headerColor);
    const borderColor = c.productsBorderColor || '#000000';
    const borderStyle = c.productsBorderStyle || 'solid';
    const isNoBorder = borderStyle === 'none';
    const tableBorder = isNoBorder ? 'border: none;' : `border: 1px solid ${borderColor};`;
    const cellBorder = isNoBorder ? `border-bottom: 1px solid ${borderColor};` : `border: 1px solid ${borderColor};`;

    const titleTipo = c.titleTipo || 'TIPO';
    const titleCantidad = c.titleCantidad || 'CANTIDAD';
    const guidelineTipo = c.guidelineTipo ?? '[Indique que tipo de productos generará su proyecto Eje. Publicaciones Científicas, Desarrollo Tangible de un producto, Publicaciones Docentes]';
    const guidelineCantidad = c.guidelineCantidad ?? '[Defina cantidad de productos]';

    const cols = c.productColumns || {
        showCategory: true,
        showSubtype: true,
        showProductName: true,
        showIndicator: true,
        showVerificationMeans: true,
        showQuantity: true,
        showDeadline: false,
    };

    if (layoutMode === 'table_simple') {
        return `
  <!-- BLOQUE: PRODUCTOS ESPERADOS (SIMPLE INSTITUCIONAL) -->
  <div style="margin-top: 20px;">
    <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: ${headerColor}; margin-top: 20px; margin-bottom: 6px; margin-left: 35px; font-family: {{ theme.typography.font_family }};">${productosTitle}</p>
    <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt; font-family: {{ theme.typography.font_family }}; ${tableBorder}">
      <thead>
        <tr style="background-color: ${headerColor}; color: ${headerFg};">
          <th style="padding: 6px 10px; text-align: center; font-weight: bold; text-transform: uppercase; width: 68%; ${cellBorder}">${titleTipo}</th>
          <th style="padding: 6px 10px; text-align: center; font-weight: bold; text-transform: uppercase; width: 32%; ${cellBorder}">${titleCantidad}</th>
        </tr>
      </thead>
      <tbody>
        ${(guidelineTipo || guidelineCantidad) ? `
        <tr style="background-color: #ffffff; color: #475569;">
          <td style="padding: 6px 10px; text-align: justify; line-height: 1.35; ${cellBorder}">
            ${guidelineTipo}
          </td>
          <td style="padding: 6px 10px; text-align: center; vertical-align: middle; ${cellBorder}">
            ${guidelineCantidad}
          </td>
        </tr>` : ''}
        {{#each productos_esperados}}
        <tr style="background-color: #ffffff;">
          <td style="padding: 6px 10px; ${cellBorder}">{{#if this.tipo_producto_nombre}}{{this.tipo_producto_nombre}}{{else}}{{#if this.tipo}}{{this.tipo}}{{else}}{{this.nombre}}{{/if}}{{/if}}</td>
          <td style="padding: 6px 10px; text-align: center; font-weight: bold; ${cellBorder}">{{#if this.cantidad}}{{this.cantidad}}{{else}}1{{/if}}</td>
        </tr>
        {{/each}}
      </tbody>
    </table>
  </div>`;
    }

    // Encabezados de tabla dinámicos
    const tableHeaders: string[] = [];
    if (cols.showCategory !== false) tableHeaders.push(`<th style="background-color: ${headerColor}; color: ${headerFg}; padding: 6px 8px; ${cellBorder}">Categoría</th>`);
    if (cols.showSubtype !== false) tableHeaders.push(`<th style="background-color: ${headerColor}; color: ${headerFg}; padding: 6px 8px; ${cellBorder}">Subtipo / Entregable</th>`);
    if (cols.showProductName !== false) tableHeaders.push(`<th style="background-color: ${headerColor}; color: ${headerFg}; padding: 6px 8px; ${cellBorder}">Nombre del Producto</th>`);
    if (cols.showIndicator !== false) tableHeaders.push(`<th style="background-color: ${headerColor}; color: ${headerFg}; padding: 6px 8px; ${cellBorder}">Indicador Verificable</th>`);
    if (cols.showVerificationMeans !== false) tableHeaders.push(`<th style="background-color: ${headerColor}; color: ${headerFg}; padding: 6px 8px; ${cellBorder}">Medio de Verificación</th>`);
    if (cols.showQuantity !== false) tableHeaders.push(`<th style="background-color: ${headerColor}; color: ${headerFg}; padding: 6px 8px; width: 60px; text-align: center; ${cellBorder}">Cant.</th>`);
    if (cols.showDeadline !== false) tableHeaders.push(`<th style="background-color: ${headerColor}; color: ${headerFg}; padding: 6px 8px; width: 80px; text-align: center; ${cellBorder}">Plazo</th>`);

    // Celdas Handlebars correspondientes
    const tableCells: string[] = [];
    if (cols.showCategory !== false) tableCells.push(`<td style="padding: 6px 8px; ${cellBorder}">{{#if this.categoria}}{{this.categoria}}{{else}}{{#if this.Category}}{{this.Category}}{{else}}{{#if this.Categoria}}{{this.Categoria}}{{else}}General{{/if}}{{/if}}{{/if}}</td>`);
    if (cols.showSubtype !== false) tableCells.push(`<td style="padding: 6px 8px; ${cellBorder}">{{#if this.tipo_producto_nombre}}{{this.tipo_producto_nombre}}{{else}}{{this.tipo}}{{/if}}</td>`);
    if (cols.showProductName !== false) tableCells.push(`<td style="padding: 6px 8px; ${cellBorder}">{{#if this.titulo}}{{this.titulo}}{{else}}{{this.nombre}}{{/if}}</td>`);
    if (cols.showIndicator !== false) tableCells.push(`<td style="padding: 6px 8px; ${cellBorder}">{{#if this.indicador}}{{this.indicador}}{{else}}1 Entregable completado{{/if}}</td>`);
    if (cols.showVerificationMeans !== false) tableCells.push(`<td style="padding: 6px 8px; ${cellBorder}">{{#if this.medio_verificacion}}{{this.medio_verificacion}}{{else}}{{#if this.url_producto}}{{this.url_producto}}{{else}}Certificado / Informe{{/if}}{{/if}}</td>`);
    if (cols.showQuantity !== false) tableCells.push(`<td style="padding: 6px 8px; text-align: center; font-weight: bold; ${cellBorder}">{{#if this.cantidad}}{{this.cantidad}}{{else}}1{{/if}}</td>`);
    if (cols.showDeadline !== false) tableCells.push(`<td style="padding: 6px 8px; text-align: center; ${cellBorder}">{{#if this.plazo}}{{this.plazo}}{{else}}Final del Proyecto{{/if}}</td>`);

    if (layoutMode === 'grouped_sections') {
        return `
  <!-- BLOQUE: PRODUCTOS ESPERADOS (POR SECCIONES) -->
  <div style="margin-top: 20px;">
    <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: ${headerColor}; margin-top: 20px; margin-bottom: 6px; margin-left: 35px; font-family: {{ theme.typography.font_family }};">${productosTitle}</p>
    <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt; font-family: {{ theme.typography.font_family }}; ${tableBorder}">
      <thead>
        <tr>
          ${tableHeaders.join('\n          ')}
        </tr>
      </thead>
      <tbody>
        {{#each productos_esperados}}
        <tr>
          ${tableCells.join('\n          ')}
        </tr>
        {{/each}}
      </tbody>
    </table>
  </div>`;
    }

    return `
  <!-- BLOQUE: PRODUCTOS ESPERADOS (DETALLADO CACES) -->
  <div style="margin-top: 20px;">
    <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: ${headerColor}; margin-top: 20px; margin-bottom: 6px; margin-left: 35px; font-family: {{ theme.typography.font_family }};">${productosTitle}</p>
    <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt; font-family: {{ theme.typography.font_family }}; ${tableBorder}">
      <thead>
        <tr>
          ${tableHeaders.join('\n          ')}
        </tr>
      </thead>
      <tbody>
        {{#each productos_esperados}}
        <tr>
          ${tableCells.join('\n          ')}
        </tr>
        {{/each}}
      </tbody>
    </table>
  </div>`;
};

export const generateImpactsHtml = (block: DocumentBlock): string => {
    const c: any = block.config || {};
    const impactsTitle = c.impactsTitle || c.title || '6.  IMPACTO DEL PROYECTO';
    const layoutMode = c.impactLayoutMode || c.impactsLayoutMode || 'table';
    const headerColor = resolveHeaderColor(c.impactHeaderColor || c.headerColor || '#222c57');
    const headerFg = getContrastFg(headerColor);
    const borderColor = c.impactBorderColor || '#000000';
    const borderStyle = c.impactBorderStyle || 'solid';
    const isNoBorder = borderStyle === 'none';
    const tableBorder = isNoBorder ? 'border: none;' : `border: 1px solid ${borderColor};`;
    const cellBorder = isNoBorder ? `border-bottom: 1px solid ${borderColor};` : `border: 1px solid ${borderColor};`;

    const titleImpactoCol = c.titleImpactoCol || 'IMPACTO DEL PROYECTO';
    const titleAplicaCol = c.titleAplicaCol || 'Aplica (X)';
    const titleNoAplicaCol = c.titleNoAplicaCol || 'No aplica (x)';
    const titleDescripcionCol = c.titleDescripcionCol || 'DESCRIPCIÓN BREVE (Solamente si aplica)';

    const parts: string[] = [];

    const getImpactCategories = (): ImpactCategory[] => {
        if (c.impactCategories && Array.isArray(c.impactCategories) && c.impactCategories.length > 0) {
            return c.impactCategories;
        }
        return DEFAULT_IMPACT_CATEGORIES.map(def => {
            const legacyVal = def.legacyKey ? c[def.legacyKey] : undefined;
            return {
                ...def,
                enabled: legacyVal !== undefined ? Boolean(legacyVal) : def.enabled,
            };
        });
    };

    const activeCats = getImpactCategories().filter(cat => cat.enabled !== false);

    if (activeCats.length > 0) {
        if (layoutMode === 'cards') {
            const cardHtmlList = activeCats.map(cat => {
                const scr = cat.scribanVariable || `impacto.${cat.key}`;
                return `
      <div style="margin-bottom: 10px; border: 1px solid ${borderColor}; border-radius: 4px; overflow: hidden; page-break-inside: avoid; background-color: #ffffff;">
        <div style="background-color: ${headerColor}; color: ${headerFg}; padding: 6px 10px; font-weight: bold; font-size: 8.5pt; text-transform: uppercase; font-family: {{ theme.typography.font_family }};">
          ${cat.title}
        </div>
        <div style="padding: 8px 10px; font-size: 8.5pt; line-height: 1.4; color: #000000; font-family: {{ theme.typography.font_family }};">
          {{default ${scr} "Sin descripción."}}
        </div>
      </div>`;
            });

            parts.push(`
    <p style="font-weight: bold; font-size: 9.5pt; text-transform: uppercase; color: ${headerColor}; margin: 20px 0 8px; font-family: {{ theme.typography.font_family }};">${impactsTitle}</p>
    <div style="margin-bottom: 15px;">
      ${cardHtmlList.join('')}
    </div>`);
        } else if (layoutMode === 'sections') {
            const secHtmlList = activeCats.map(cat => {
                const scr = cat.scribanVariable || `impacto.${cat.key}`;
                return `
      <div style="margin-bottom: 12px; page-break-inside: avoid;">
        <div style="padding: 4px 8px; background-color: #f1f5f9; border-left: 3px solid ${headerColor}; margin-bottom: 4px;">
          <p style="margin: 0; font-weight: bold; font-size: 8.5pt; color: ${headerColor}; text-transform: uppercase; font-family: {{ theme.typography.font_family }};">${cat.title}</p>
        </div>
        <div style="padding-left: 4px; font-size: 8.5pt; line-height: 1.4; color: #000000; font-family: {{ theme.typography.font_family }};">
          {{default ${scr} "Sin descripción."}}
        </div>
      </div>`;
            });

            parts.push(`
    <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: ${headerColor}; margin: 20px 0 8px 35px; font-family: {{ theme.typography.font_family }};">${impactsTitle}</p>
    <div style="margin-bottom: 15px;">
      ${secHtmlList.join('')}
    </div>`);
        } else {
            // MODO TABLA OFICIAL INSTITUCIONAL (4 COLUMNAS)
            const impactRows = activeCats.map(cat => {
                const scr = cat.scribanVariable || `impacto.${cat.key}`;
                return `
        <tr style="background-color: #ffffff;">
          <td style="padding: 6px 10px; font-weight: bold; ${cellBorder}">${cat.title}</td>
          <td style="padding: 6px 4px; text-align: center; font-weight: bold; ${cellBorder}">{{#if ${scr}}}X{{/if}}</td>
          <td style="padding: 6px 4px; text-align: center; font-weight: bold; ${cellBorder}">{{#unless ${scr}}}x{{/unless}}</td>
          <td style="padding: 6px 10px; ${cellBorder}">{{default ${scr} ""}}</td>
        </tr>`;
            });

            const alcanceHtml = c.showAlcance === true ? `
    <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt; font-family: {{ theme.typography.font_family }}; ${tableBorder} margin-bottom: 10px; table-layout: fixed;">
      <thead>
        <tr style="background-color: ${headerColor}; color: ${headerFg};">
          <th colspan="6" style="padding: 6px 10px; text-align: center; font-weight: bold; text-transform: uppercase; ${cellBorder}">ALCANCE</th>
        </tr>
        <tr style="background-color: #f8fafc; color: #0f172a;">
          <th style="padding: 5px 4px; text-align: center; font-weight: bold; font-size: 8pt; ${cellBorder}">Institucional</th>
          <th style="padding: 5px 4px; text-align: center; font-weight: bold; font-size: 8pt; ${cellBorder}">Parroquial</th>
          <th style="padding: 5px 4px; text-align: center; font-weight: bold; font-size: 8pt; ${cellBorder}">Cantonal</th>
          <th style="padding: 5px 4px; text-align: center; font-weight: bold; font-size: 8pt; ${cellBorder}">Provincial</th>
          <th style="padding: 5px 4px; text-align: center; font-weight: bold; font-size: 8pt; ${cellBorder}">Nacional</th>
          <th style="padding: 5px 4px; text-align: center; font-weight: bold; font-size: 8pt; ${cellBorder}">Internacional</th>
        </tr>
      </thead>
      <tbody>
        <tr style="background-color: #ffffff;">
          <td style="padding: 6px 4px; text-align: center; font-weight: bold; ${cellBorder}">{{#if (or (eq alcance_proyecto "Institucional") (eq AlcanceProyecto "Institucional"))}}X{{/if}}</td>
          <td style="padding: 6px 4px; text-align: center; font-weight: bold; ${cellBorder}">{{#if (or (eq alcance_proyecto "Parroquial") (eq AlcanceProyecto "Parroquial"))}}X{{/if}}</td>
          <td style="padding: 6px 4px; text-align: center; font-weight: bold; ${cellBorder}">{{#if (or (eq alcance_proyecto "Cantonal") (eq AlcanceProyecto "Cantonal"))}}X{{/if}}</td>
          <td style="padding: 6px 4px; text-align: center; font-weight: bold; ${cellBorder}">{{#if (or (eq alcance_proyecto "Provincial") (eq AlcanceProyecto "Provincial"))}}X{{/if}}</td>
          <td style="padding: 6px 4px; text-align: center; font-weight: bold; ${cellBorder}">{{#if (or (eq alcance_proyecto "Nacional") (eq AlcanceProyecto "Nacional"))}}X{{/if}}</td>
          <td style="padding: 6px 4px; text-align: center; font-weight: bold; ${cellBorder}">{{#if (or (eq alcance_proyecto "Internacional") (eq AlcanceProyecto "Internacional"))}}X{{/if}}</td>
        </tr>
      </tbody>
    </table>` : '';

            parts.push(`
    <p style="font-weight: bold; font-size: 10pt; text-transform: uppercase; color: ${headerColor}; margin: 20px 0 6px 35px; font-family: {{ theme.typography.font_family }};">${impactsTitle}</p>${alcanceHtml}
    <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt; font-family: {{ theme.typography.font_family }}; ${tableBorder}">
      <thead>
        <tr style="background-color: ${headerColor}; color: ${headerFg};">
          <th style="padding: 6px 10px; text-align: left; font-weight: bold; text-transform: uppercase; width: 26%; ${cellBorder}">${titleImpactoCol}</th>
          <th style="padding: 6px 4px; text-align: center; font-weight: bold; width: 12%; ${cellBorder}">${titleAplicaCol}</th>
          <th style="padding: 6px 4px; text-align: center; font-weight: bold; width: 12%; ${cellBorder}">${titleNoAplicaCol}</th>
          <th style="padding: 6px 10px; text-align: left; font-weight: bold; text-transform: uppercase; width: 50%; ${cellBorder}">${titleDescripcionCol}</th>
        </tr>
      </thead>
      <tbody>
        ${impactRows.join('\n')}
      </tbody>
    </table>`);
        }
    }

    if (parts.length === 0) return '';

    return `
  <!-- BLOQUE: IMPACTO DEL PROYECTO (OFICIAL INSTITUCIONAL) -->
  <div style="margin-top: 20px;">
    ${parts.join('')}
  </div>`;
};


