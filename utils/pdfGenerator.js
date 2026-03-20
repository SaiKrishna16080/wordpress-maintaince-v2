/**
 * pdfGenerator.js
 * Generates a styled PDF maintenance report using jsPDF + jsPDF-AutoTable.
 * Depends on jsPDF and jsPDF-AutoTable loaded globally via CDN.
 */

/**
 * Generate and download a PDF report.
 * @param {Object} data — collected form data from collectData()
 */
async function generatePDF(data) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  // ── Header band ──
  doc.setFillColor(13, 15, 20);
  doc.rect(0, 0, W, 44, 'F');
  doc.setFillColor(79, 142, 247);
  doc.rect(0, 0, 4, 44, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(232, 234, 240);
  doc.text('WordPress Maintenance Report', 14, 18);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(157, 163, 180);
  doc.text(`Period: ${data.reportPeriod}   |   By: ${data.handledBy}`, 14, 28);
  doc.text(`Generated: ${data.generatedAt}`, 14, 36);

  let y = 54;

  // ── Helpers ──
  const section = (title, num) => {
    if (y > H - 44) { doc.addPage(); y = 20; }
    doc.setFillColor(26, 30, 42);
    doc.roundedRect(12, y - 5, W - 24, 12, 2, 2, 'F');
    doc.setFillColor(79, 142, 247);
    doc.roundedRect(12, y - 5, 2.5, 12, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(232, 234, 240);
    doc.text(`${num}. ${title}`, 18, y + 3);
    y += 14;
  };

  const labelVal = (label, val, x1, x2, lineY) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(157, 163, 180);
    doc.text(label, x1, lineY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(232, 234, 240);
    doc.text(val || '—', x2, lineY);
  };

  // ── §1 Client Details ──
  section('Client Details', 1);
  doc.setFillColor(19, 22, 30);
  doc.roundedRect(12, y - 2, W - 24, 44, 3, 3, 'F');
  labelVal('Client Name:',       data.client.name,              18, 54, y + 6);
  labelVal('Website URL:',       data.client.url || '—',        18, 54, y + 14);
  labelVal('Maintenance Date:',  _fmtDate(data.maintDate),      18, 54, y + 22);
  labelVal('Hours Worked:',      data.hoursWorked || '—',       18, 54, y + 30);
  labelVal('WordPress Version:', data.wpVersion || '—',         18, 54, y + 38);
  labelVal('Report Period:',     data.reportPeriod,             110, 148, y + 6);
  labelVal('Handled By:',        data.handledBy,                110, 148, y + 14);
  y += 52;

  // ── §2 Plugin Updates ──
  section('Plugin Updates', 2);

  if (data.plugins.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(92, 98, 120);
    doc.text('No plugin updates recorded.', 18, y + 4);
    y += 14;
  } else {
    doc.autoTable({
      startY: y,
      margin: { left: 12, right: 12 },
      head: [['Plugin Name', 'Category', 'Old Version', 'New Version', 'Status']],
      body: data.plugins.map(p => [
        p.name,
        p.category || '—',
        p.oldV || '—',
        p.newV || '—',
        p.updated ? '✓ Updated' : '⏸ Pending',
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 10,
        textColor: [232, 234, 240],
        fillColor: [19, 22, 30],
        cellPadding: 4,
        lineColor: [42, 47, 63],
        lineWidth: 0.3,
      },
      headStyles: {
        fillColor: [26, 30, 42],
        textColor: [157, 163, 180],
        fontStyle: 'bold',
        fontSize: 9,
      },
      alternateRowStyles: { fillColor: [26, 30, 42] },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 22 },
        2: { cellWidth: 26, font: 'courier', fontSize: 9 },
        3: { cellWidth: 26, font: 'courier', fontSize: 9 },
        4: { cellWidth: 24 },
      },
      didParseCell: (d) => {
        if (d.column.index === 4 && d.section === 'body') {
          d.cell.styles.textColor = d.cell.raw.startsWith('✓')
            ? [34, 211, 160]
            : [245, 158, 11];
        }
      },
    });
    y = doc.lastAutoTable.finalY + 10;
  }

  // ── §3 Additional Work ──
  if (y > H - 50) { doc.addPage(); y = 20; }
  section('Additional Maintenance Work', 3);

  if (data.tasks.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(92, 98, 120);
    doc.text('No additional tasks recorded.', 18, y + 4);
    y += 14;
  } else {
    doc.setFillColor(19, 22, 30);
    doc.roundedRect(12, y - 2, W - 24, data.tasks.length * 9 + 6, 3, 3, 'F');
    data.tasks.forEach((task, i) => {
      doc.setFillColor(34, 211, 160);
      doc.circle(21, y + i * 9 + 4, 1.5, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(232, 234, 240);
      doc.text(task, 26, y + i * 9 + 5.5);
    });
    y += data.tasks.length * 9 + 12;
  }

  // ── §4 Notes ──
  if (y > H - 40) { doc.addPage(); y = 20; }
  section('Notes & Observations', 4);

  if (!data.notes.trim()) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(92, 98, 120);
    doc.text('No notes recorded.', 18, y + 4);
    y += 14;
  } else {
    const lines = doc.splitTextToSize(data.notes, W - 36);
    const noteH = lines.length * 5.5 + 10;
    if (y + noteH > H - 20) { doc.addPage(); y = 20; }
    doc.setFillColor(19, 22, 30);
    doc.roundedRect(12, y - 2, W - 24, noteH, 3, 3, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(232, 234, 240);
    doc.text(lines, 18, y + 6);
    y += noteH + 8;
  }

  // ── Footer on every page ──
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFillColor(13, 15, 20);
    doc.rect(0, H - 12, W, 12, 'F');
    doc.setFillColor(79, 142, 247);
    doc.rect(0, H - 12, 4, 12, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(92, 98, 120);
    doc.text(`WP Maintenance — ${data.client.name} — ${data.reportPeriod}`, 14, H - 4);
    doc.text(`Page ${i} of ${pageCount}`, W - 14, H - 4, { align: 'right' });
  }

  const fileName = `WP-Maintenance-${_slug(data.client.name)}-${_slug(data.reportPeriod)}.pdf`;
  doc.save(fileName);
}

// ── Private helpers ──
function _fmtDate(d) {
  if (!d) return 'Not set';
  try {
    return new Date(d + 'T00:00:00').toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric',
    });
  } catch { return d; }
}

function _slug(str) {
  return String(str || '').replace(/\s+/g, '-');
}
