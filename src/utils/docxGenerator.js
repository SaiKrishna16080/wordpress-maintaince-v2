/**
 * docxGenerator.js
 * Generates a Word document (.docx) that exactly matches the client's
 * maintenance report template (The London NailLaser clinic format).
 *
 * Template structure:
 *   1. Project Name: {name}  — centered, bold, underlined, 20pt
 *   2. Month: {MONTH-YEAR}
 *   3. Section heading (14pt bold)
 *   4. Date / Hours Worked / WordPress Version (12pt bold)
 *   5. "Version update:" label
 *   6. Plugin table: Plugins Name | Old version | Current Version
 *   7. Additional tasks (optional)
 *   8. Notes (optional)
 *
 * Depends on docx.js loaded globally via CDN as window.docx
 */

async function generateDOCX(data) {
  const {
    Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
    AlignmentType, WidthType, BorderStyle, UnderlineType, LevelFormat,
  } = docx;

  // ── Table layout ──
  // Content width at 1" margins on US Letter = 9360 DXA
  // Column proportions match original: ~55% / 22.5% / 22.5%
  const COL_WIDTHS = [5124, 2118, 2118]; // sum = 9360
  const TABLE_W    = 9360;

  const bdr = { style: BorderStyle.SINGLE, size: 4, color: 'auto' };
  const BORDERS = { top: bdr, bottom: bdr, left: bdr, right: bdr };

  const headerCell = (text, w) => new TableCell({
    borders: BORDERS,
    width: { size: w, type: WidthType.DXA },
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({ children: [new TextRun({ text, bold: true, size: 24 })] })],
  });

  const dataCell = (text, w) => new TableCell({
    borders: BORDERS,
    width: { size: w, type: WidthType.DXA },
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({ children: [new TextRun({ text: text || '', size: 24 })] })],
  });

  // ── Decide which plugins go in the table ──
  // Prefer only plugins marked as updated; fall back to all named ones
  const updatedPlugins = data.plugins.filter(p => p.updated && p.name.trim());
  const tablePlugins   = updatedPlugins.length > 0
    ? updatedPlugins
    : data.plugins.filter(p => p.name.trim());

  const children = [];

  // ── 1. Title: "Project Name: {client name}" ──
  children.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 120 },
    children: [
      new TextRun({
        text: 'Project Name: ',
        bold: true,
        size: 40,
        underline: { type: UnderlineType.SINGLE },
      }),
      new TextRun({
        text: data.client.name,
        bold: true,
        size: 40,
        underline: { type: UnderlineType.SINGLE },
      }),
    ],
  }));

  // ── 2. Month ──
  children.push(new Paragraph({
    spacing: { after: 80 },
    children: [
      new TextRun({ text: 'Month',             bold: true, size: 24 }),
      new TextRun({ text: ': ',                            size: 24 }),
      new TextRun({ text: data.reportPeriod || '',         size: 24 }),
    ],
  }));

  // ── Blank spacer ──
  children.push(new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text: ' ', size: 24 })],
  }));

  // ── 3. Section heading ──
  children.push(new Paragraph({
    spacing: { after: 120 },
    children: [new TextRun({
      text: '1. Website maintenance by upgrading plugin versions and WordPress version:',
      bold: true,
      size: 28,
    })],
  }));

  // ── 4. Date ──
  children.push(new Paragraph({
    spacing: { after: 80, before: 100 },
    children: [new TextRun({ text: `Date: ${_formatDateDMY(data.maintDate)}`, bold: true, size: 24 })],
  }));

  // ── 5. Hours Worked ──
  children.push(new Paragraph({
    spacing: { after: 80, before: 100 },
    children: [new TextRun({ text: `Hours Worked: ${data.hoursWorked || ''}`, bold: true, size: 24 })],
  }));

  // ── 6. WordPress Version ──
  children.push(new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text: `WordPress Version: ${data.wpVersion || ''}`, bold: true, size: 24 })],
  }));

  // ── 7. "Version update:" ──
  children.push(new Paragraph({
    spacing: { after: 120 },
    children: [
      new TextRun({ text: 'Version update', bold: true, size: 24 }),
      new TextRun({ text: ':',                            size: 24 }),
    ],
  }));

  // ── 8. Plugin table ──
  if (tablePlugins.length > 0) {
    children.push(new Table({
      width: { size: TABLE_W, type: WidthType.DXA },
      columnWidths: COL_WIDTHS,
      rows: [
        new TableRow({
          children: [
            headerCell('Plugins Name',    COL_WIDTHS[0]),
            headerCell('Old version',     COL_WIDTHS[1]),
            headerCell('Current Version', COL_WIDTHS[2]),
          ],
        }),
        ...tablePlugins.map(p => new TableRow({
          children: [
            dataCell(p.name,                                      COL_WIDTHS[0]),
            dataCell(p.oldV ? `Version ${p.oldV}` : '',          COL_WIDTHS[1]),
            dataCell(p.newV ? `Version ${p.newV}` : '',          COL_WIDTHS[2]),
          ],
        })),
      ],
    }));
  }

  // ── 9. Additional tasks (optional section) ──
  if (data.tasks.length > 0) {
    children.push(new Paragraph({
      spacing: { before: 240, after: 100 },
      children: [new TextRun({ text: '2. Additional Maintenance Work:', bold: true, size: 28 })],
    }));
    data.tasks.forEach(task => {
      children.push(new Paragraph({
        numbering: { reference: 'task-bullets', level: 0 },
        spacing:   { after: 60 },
        children:  [new TextRun({ text: task, size: 24 })],
      }));
    });
  }

  // ── 10. Notes (optional section) ──
  if (data.notes && data.notes.trim()) {
    const sectionNum = data.tasks.length > 0 ? '3' : '2';
    children.push(new Paragraph({
      spacing: { before: 240, after: 100 },
      children: [new TextRun({ text: `${sectionNum}. Notes:`, bold: true, size: 28 })],
    }));
    data.notes.split('\n').forEach(line => {
      children.push(new Paragraph({
        spacing: { after: 60 },
        children: [new TextRun({ text: line || ' ', size: 24 })],
      }));
    });
  }

  // ── Build and download ──
  const theDoc = new Document({
    numbering: {
      config: [{
        reference: 'task-bullets',
        levels: [{
          level: 0,
          format: LevelFormat.BULLET,
          text: '●',
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720, hanging: 360 } } },
        }],
      }],
    },
    sections: [{
      properties: {
        page: {
          size:   { width: 12240, height: 15840 },
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
        },
      },
      children,
    }],
  });

  const blob = await Packer.toBlob(theDoc);
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `Maintenance-Report-${_slug(data.client.name)}-${_slug(data.reportPeriod)}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Private helpers ──

/** Format ISO date string as DD/MM/YYYY */
function _formatDateDMY(d) {
  if (!d) return '';
  try {
    const dt   = new Date(d + 'T00:00:00');
    const dd   = String(dt.getDate()).padStart(2, '0');
    const mm   = String(dt.getMonth() + 1).padStart(2, '0');
    const yyyy = dt.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  } catch { return d; }
}

function _slug(str) {
  return String(str || '').replace(/\s+/g, '-');
}
