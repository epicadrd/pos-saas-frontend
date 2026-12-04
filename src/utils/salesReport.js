import * as XLSX from "xlsx";

/*
 * Reporte de ventas para el contador: todas las ventas del período
 * (facturas, caja y notas) separadas por tipo de comprobante, con
 * exportación a Excel (una hoja por tipo) y a PDF (impresión).
 */

export const SALES_TYPE_LABELS = {
  31: "E31 · Crédito fiscal",
  32: "E32 · Consumo",
  33: "E33 · Nota de débito",
  34: "E34 · Nota de crédito",
  44: "E44 · Regímenes especiales",
  45: "E45 · Gubernamental",
  46: "E46 · Exportaciones",
  47: "E47 · Pagos al exterior",
  invoice: "Facturas",
  pos: "Ventas de caja",
};

const TYPE_ORDER = ["31", "32", "44", "45", "46", "47", "33", "34", "invoice", "pos"];

const SOURCE_LABELS = { invoice: "Factura", pos: "Caja", note: "Nota" };

// En RD se agrupa por tipo de comprobante; fuera de RD, por origen
export const groupKeyOf = (row, isDO) =>
  isDO ? String(row.type) : row.source === "pos" ? "pos" : "invoice";

export const typeLabel = (key) => SALES_TYPE_LABELS[key] || `Tipo ${key}`;

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;

export const statusLabel = (row) => {
  if (row.cancelled) return row.source === "note" ? "Rechazada" : "Anulada";
  if (row.source === "note") return row.ecfStatus || "Emitida";

  return (
    {
      issued: "Emitida",
      partial: "Pago parcial",
      paid: "Pagada",
    }[row.status] || row.status
  );
};

// Totales por tipo; las anuladas se cuentan aparte y no suman
export const summarize = (rows, isDO) => {
  const groups = new Map();

  for (const row of rows) {
    const key = groupKeyOf(row, isDO);

    if (!groups.has(key)) {
      groups.set(key, { key, label: typeLabel(key), count: 0, cancelled: 0, subtotal: 0, tax: 0, total: 0 });
    }

    const group = groups.get(key);

    if (row.cancelled) {
      group.cancelled += 1;
      continue;
    }

    group.count += 1;
    group.subtotal = round(group.subtotal + row.subtotal);
    group.tax = round(group.tax + row.tax);
    group.total = round(group.total + row.total);
  }

  const list = [...groups.values()].sort(
    (a, b) => TYPE_ORDER.indexOf(a.key) - TYPE_ORDER.indexOf(b.key)
  );

  const totals = list.reduce(
    (acc, group) => ({
      count: acc.count + group.count,
      cancelled: acc.cancelled + group.cancelled,
      subtotal: round(acc.subtotal + group.subtotal),
      tax: round(acc.tax + group.tax),
      total: round(acc.total + group.total),
    }),
    { count: 0, cancelled: 0, subtotal: 0, tax: 0, total: 0 }
  );

  return { groups: list, totals };
};

/* ------------------------------------------------------------------ */
/* Métodos de pago (agrupadas como las columnas del 607)                 */
/* ------------------------------------------------------------------ */

export const PAYMENT_FORMS = [
  { key: "cash", label: "Efectivo", short: "Efectivo" },
  { key: "bank", label: "Cheque / transferencia / depósito", short: "Cheque-transf." },
  { key: "card", label: "Tarjeta de débito / crédito", short: "Tarjeta" },
  { key: "credit", label: "Venta a crédito (por cobrar)", short: "Crédito" },
  { key: "other", label: "Otros métodos de pago", short: "Otras" },
  { key: "mixed", label: "Mixto (caja, sin desglose)", short: "Mixto" },
  { key: "unspecified", label: "Sin especificar", short: "Sin especificar" },
];

const FORM_SHORT = Object.fromEntries(PAYMENT_FORMS.map((form) => [form.key, form.short]));

// Nombre exacto del método cuando la venta se pagó de una sola forma
const METHOD_LABELS = {
  cash: "Efectivo",
  transfer: "Transferencia",
  deposit: "Depósito",
  check: "Cheque",
  card: "Tarjeta",
  payment_link: "Link de pago",
  mixed: "Mixto",
  other: "Otra",
};

const METHOD_FORM = {
  cash: "cash",
  transfer: "bank",
  deposit: "bank",
  check: "bank",
  card: "card",
  payment_link: "card",
  mixed: "mixed",
  other: "other",
};

export const paymentLabel = (row) => {
  if (row.source === "note") return "No aplica";
  if (row.cancelled) return "-";

  const forms = Object.keys(row.payments || {}).filter((key) => row.payments[key] > 0);
  if (!forms.length) return "-";

  if (forms.length === 1 && METHOD_FORM[row.paymentMethod] === forms[0]) {
    return METHOD_LABELS[row.paymentMethod];
  }

  return forms.map((key) => FORM_SHORT[key] || key).join(" + ");
};

// Total por método de pago (solo ventas; las notas no son cobros)
export const summarizePayments = (rows) => {
  const amounts = {};

  for (const row of rows) {
    if (row.cancelled || row.source === "note") continue;
    for (const [key, value] of Object.entries(row.payments || {})) {
      amounts[key] = round((amounts[key] || 0) + value);
    }
  }

  const forms = PAYMENT_FORMS.filter((form) => amounts[form.key] > 0).map((form) => ({
    ...form,
    amount: amounts[form.key],
  }));

  return { forms, total: round(forms.reduce((acc, form) => acc + form.amount, 0)) };
};

export const formatReportDate = (value) => {
  const [year, month, day] = String(value || "").split("-");
  return year && month && day ? `${day}/${month}/${year}` : value || "";
};

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const lastDayOfMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/*
 * Período en palabras: "Noviembre 2026", "1 al 15 Noviembre 2026",
 * "Octubre a Noviembre 2026", "Año 2026"...
 */
export const periodLabel = (from, to) => {
  const [fy, fm, fd] = String(from).split("-").map(Number);
  const [ty, tm, td] = String(to).split("-").map(Number);

  if (!fy || !ty) return `${from} a ${to}`;

  const startsMonth = fd === 1;
  const endsMonth = td === lastDayOfMonth(ty, tm);

  if (fy === ty && fm === 1 && tm === 12 && startsMonth && endsMonth) return `Año ${fy}`;

  if (fy === ty && fm === tm) {
    return startsMonth && endsMonth
      ? `${MONTHS[fm - 1]} ${fy}`
      : `${fd} al ${td} ${MONTHS[fm - 1]} ${fy}`;
  }

  if (startsMonth && endsMonth) {
    return fy === ty
      ? `${MONTHS[fm - 1]} a ${MONTHS[tm - 1]} ${fy}`
      : `${MONTHS[fm - 1]} ${fy} a ${MONTHS[tm - 1]} ${ty}`;
  }

  return `${formatReportDate(from)} al ${formatReportDate(to)}`;
};

// "Reporte de ventas Grupo Gaherfe SRL Noviembre 2026" (y el tipo, si hay filtro)
export const reportName = ({ tenant, from, to, typeKey = "all" }) =>
  [
    "Reporte de ventas",
    tenant?.businessName || "",
    periodLabel(from, to),
    typeKey && typeKey !== "all" ? `- ${typeLabel(typeKey).replace(" · ", " ")}` : "",
  ]
    .filter(Boolean)
    .join(" ");

// Nombre de archivo válido en Windows y Mac
const toFileName = (value) =>
  String(value)
    .replace(/\//g, "-")
    .replace(/[\\:*?"<>|]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

/* ------------------------------------------------------------------ */
/* Excel                                                                */
/* ------------------------------------------------------------------ */

const DETAIL_HEADER = [
  "Fecha",
  "Comprobante",
  "No. interno",
  "Tipo",
  "Origen",
  "Cliente",
  "RNC / Cédula",
  "Moneda",
  "Tasa",
  "Subtotal (RD$)",
  "ITBIS (RD$)",
  "Total (RD$)",
  "Método de pago",
  ...PAYMENT_FORMS.map((form) => `${form.short} (RD$)`),
  "Estado",
  "Estado DGII",
  "Modifica a",
];

const detailRow = (row, isDO) => [
  formatReportDate(row.date),
  row.number || "",
  row.internalNumber && row.internalNumber !== row.number ? row.internalNumber : "",
  typeLabel(groupKeyOf(row, isDO)),
  SOURCE_LABELS[row.source] || row.source,
  row.customerName || "",
  row.customerRnc || "",
  row.currency || "DOP",
  row.currency === "USD" ? row.exchangeRate || "" : "",
  row.cancelled ? 0 : row.subtotal,
  row.cancelled ? 0 : row.tax,
  row.cancelled ? 0 : row.total,
  paymentLabel(row),
  ...PAYMENT_FORMS.map((form) => row.payments?.[form.key] || 0),
  statusLabel(row),
  row.ecfStatus || "",
  row.reference || "",
];

const reportHeading = ({ tenant, from, to }, title) => [
  [tenant?.businessName || "Mi empresa"],
  [tenant?.rnc ? `RNC: ${tenant.rnc}` : ""],
  [`${title} · ${periodLabel(from, to)} (del ${formatReportDate(from)} al ${formatReportDate(to)})`],
  [],
];

const setWidths = (sheet, widths) => {
  sheet["!cols"] = widths.map((wch) => ({ wch }));
};

const DETAIL_WIDTHS = [
  11, 15, 12, 26, 8, 32, 14, 8, 8, 14, 13, 14, 20,
  ...PAYMENT_FORMS.map(() => 14),
  13, 18, 15,
];

// Nombre de hoja: máximo 31 caracteres y sin : \ / ? * [ ]
const sheetName = (value) => String(value).replace(/[:\\/?*[\]]/g, "-").slice(0, 31);

export const exportSalesReportExcel = ({ rows, isDO, tenant, from, to }) => {
  const { groups, totals } = summarize(rows, isDO);
  const paymentSummary = summarizePayments(rows);
  const workbook = XLSX.utils.book_new();
  const context = { tenant, from, to };

  const summarySheet = XLSX.utils.aoa_to_sheet([
    ...reportHeading(context, "Resumen de ventas por tipo de comprobante"),
    ["Tipo", "Cantidad", "Anuladas", "Subtotal (RD$)", "ITBIS (RD$)", "Total (RD$)"],
    ...groups.map((group) => [
      group.label,
      group.count,
      group.cancelled,
      group.subtotal,
      group.tax,
      group.total,
    ]),
    ["TOTAL", totals.count, totals.cancelled, totals.subtotal, totals.tax, totals.total],
    [],
    ["Las notas de crédito restan y las de débito suman. Las anuladas no suman."],
    [],
    ["Ventas por método de pago (como en el 607; sin notas de crédito/débito)"],
    ["Método de pago", "Monto (RD$)", "% de las ventas"],
    ...paymentSummary.forms.map((form) => [
      form.label,
      form.amount,
      paymentSummary.total > 0 ? Math.round((form.amount / paymentSummary.total) * 1000) / 10 : 0,
    ]),
    ["TOTAL", paymentSummary.total, paymentSummary.total > 0 ? 100 : 0],
    [],
    ["Venta a crédito = lo que falta por cobrar de cada factura. Lo cobrado se toma de los recibos de pago."],
  ]);
  setWidths(summarySheet, [30, 10, 10, 16, 14, 16]);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Resumen");

  const allSheet = XLSX.utils.aoa_to_sheet([
    ...reportHeading(context, "Todas las ventas"),
    DETAIL_HEADER,
    ...rows.map((row) => detailRow(row, isDO)),
  ]);
  setWidths(allSheet, DETAIL_WIDTHS);
  XLSX.utils.book_append_sheet(workbook, allSheet, "Todas las ventas");

  for (const group of groups) {
    const groupRows = rows.filter((row) => groupKeyOf(row, isDO) === group.key);
    const sheet = XLSX.utils.aoa_to_sheet([
      ...reportHeading(context, group.label),
      DETAIL_HEADER,
      ...groupRows.map((row) => detailRow(row, isDO)),
      [],
      [
        "", "", "", "", "", "", "", "", "TOTAL", group.subtotal, group.tax, group.total, "",
        ...PAYMENT_FORMS.map((form) =>
          round(groupRows.reduce((acc, row) => acc + (row.payments?.[form.key] || 0), 0))
        ),
      ],
    ]);
    setWidths(sheet, DETAIL_WIDTHS);
    XLSX.utils.book_append_sheet(workbook, sheet, sheetName(group.label.replace(" · ", " ")));
  }

  XLSX.writeFile(workbook, `${toFileName(reportName({ tenant, from, to }))}.xlsx`);
};

/* ------------------------------------------------------------------ */
/* PDF (se descarga directo; tablas en texto, sirve para miles de filas) */
/* ------------------------------------------------------------------ */

const pesos = new Intl.NumberFormat("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amount = (value) => pesos.format(Number(value) || 0);

// Color de cada tipo de comprobante en el reporte
const TYPE_COLORS = {
  31: "#0f766e",
  32: "#2563eb",
  33: "#b45309",
  34: "#be123c",
  44: "#7c3aed",
  45: "#475569",
  46: "#0891b2",
  47: "#4d7c0f",
  invoice: "#0f766e",
  pos: "#2563eb",
};

const colorOf = (key) => TYPE_COLORS[key] || "#334155";

// "E31 · Crédito fiscal" → código y nombre por separado
const splitLabel = (label) => {
  const [code, ...rest] = String(label).split(" · ");
  return rest.length ? { code, name: rest.join(" · ") } : { code: "", name: code };
};

const generatedAt = () =>
  new Intl.DateTimeFormat("es-DO", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Santo_Domingo",
  }).format(new Date());

const STATUS_TONES = {
  ok: { fill: "#dcfce7", text: "#166534" },
  warn: { fill: "#fef3c7", text: "#92400e" },
  neutral: { fill: "#e0f2fe", text: "#075985" },
  off: { fill: "#f1f5f9", text: "#64748b" },
};

const statusTone = (row) => {
  if (row.cancelled) return "off";

  const text = statusLabel(row);
  if (/pagad|aceptad/i.test(text)) return "ok";
  if (/parcial|reintent|pendiente|enviad|proceso/i.test(text)) return "warn";
  return "neutral";
};

const INK = "#0f172a";
const MUTED = "#64748b";
const SOFT = "#94a3b8";
const TEAL = "#0f766e";
const TEAL_DARK = "#134e4a";
const TEAL_SOFT = "#f0fdfa";
const LINE = "#e2e8f0";

export const exportSalesReportPdf = async ({ rows, isDO, tenant, from, to, typeKey = "all" }) => {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 16;

  const single = typeKey !== "all";
  const visibleRows = single ? rows.filter((row) => groupKeyOf(row, isDO) === typeKey) : rows;
  const { groups, totals } = summarize(visibleRows, isDO);
  const businessName = tenant?.businessName || "Mi empresa";
  const title = single ? `Reporte de ventas - ${typeLabel(typeKey).replace(" · ", " ")}` : "Reporte de ventas";
  const period = periodLabel(from, to);

  doc.setProperties({ title: reportName({ tenant, from, to, typeKey }), creator: "Aventra" });

  /* ---------------- Encabezado ---------------- */
  let y = margin;
  const mastHeight = 22;
  const companyWidth = contentWidth * 0.4;

  doc.setFillColor(TEAL_SOFT);
  doc.setDrawColor("#ccfbf1");
  doc.roundedRect(margin, y, contentWidth, mastHeight, 2.5, 2.5, "FD");
  doc.setFillColor(TEAL);
  doc.roundedRect(margin, y, companyWidth, mastHeight, 2.5, 2.5, "F");
  doc.rect(margin + companyWidth - 3, y, 3, mastHeight, "F");

  doc.setTextColor("#ffffff");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(doc.splitTextToSize(businessName, companyWidth - 12)[0], margin + 6, y + 9.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  if (tenant?.rnc) doc.text(`RNC ${tenant.rnc}`, margin + 6, y + 16);

  const right = margin + contentWidth - 6;
  doc.setTextColor(TEAL_DARK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(title, right, y + 8, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(MUTED);
  doc.text("Montos en pesos dominicanos (RD$)", right, y + 12.5, { align: "right" });

  const periodText = `${period}  ·  del ${formatReportDate(from)} al ${formatReportDate(to)}`;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  const pillWidth = doc.getTextWidth(periodText) + 8;
  doc.setFillColor("#ffffff");
  doc.setDrawColor("#99f6e4");
  doc.roundedRect(right - pillWidth, y + 14.5, pillWidth, 5.5, 2.75, 2.75, "FD");
  doc.setTextColor(TEAL);
  doc.text(periodText, right - pillWidth / 2, y + 18.3, { align: "center" });

  y += mastHeight + 5;

  /* ---------------- Tarjetas de totales ---------------- */
  const creditNotes = groups.find((group) => group.key === "34");
  const kpis = [
    { label: "TOTAL VENDIDO", value: `RD$ ${amount(totals.total)}`, strong: true },
    { label: "SUBTOTAL", value: `RD$ ${amount(totals.subtotal)}` },
    { label: "ITBIS", value: `RD$ ${amount(totals.tax)}` },
    {
      label: "COMPROBANTES",
      value: String(totals.count),
      hint: totals.cancelled ? `${totals.cancelled} anulado(s), no suman` : "",
    },
  ];

  if (creditNotes && !single) {
    kpis.push({
      label: "NOTAS DE CRÉDITO",
      value: `RD$ ${amount(Math.abs(creditNotes.total))}`,
      hint: `${creditNotes.count} nota(s), ya restadas`,
    });
  }

  const gap = 3;
  const cardWidth = (contentWidth - gap * (kpis.length - 1)) / kpis.length;
  const cardHeight = 16;

  kpis.forEach((kpi, index) => {
    const x = margin + index * (cardWidth + gap);

    doc.setDrawColor(kpi.strong ? TEAL : LINE);
    doc.setFillColor(kpi.strong ? TEAL : "#ffffff");
    doc.roundedRect(x, y, cardWidth, cardHeight, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(kpi.strong ? "#ccfbf1" : MUTED);
    doc.text(kpi.label, x + 4, y + 5);

    doc.setFontSize(kpi.strong ? 12.5 : 11);
    doc.setTextColor(kpi.strong ? "#ffffff" : INK);
    doc.text(kpi.value, x + 4, y + 10.8);

    if (kpi.hint) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(SOFT);
      doc.text(kpi.hint, x + 4, y + 14);
    }
  });

  y += cardHeight + 6;

  const tableBase = {
    margin: { left: margin, right: margin, bottom: 16 },
    theme: "plain",
    styles: {
      font: "helvetica",
      fontSize: 8,
      textColor: INK,
      cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 },
      lineColor: "#eef2f7",
      lineWidth: { bottom: 0.2 },
      valign: "middle",
    },
    headStyles: {
      fillColor: "#f8fafc",
      textColor: MUTED,
      fontStyle: "bold",
      fontSize: 6.8,
      lineColor: "#cbd5e1",
      lineWidth: { bottom: 0.4 },
    },
  };

  /* ---------------- Resumen por tipo ---------------- */
  if (!single) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor("#475569");
    doc.text("RESUMEN POR TIPO DE COMPROBANTE", margin, y);
    y += 2;

    const grossTotal = groups
      .filter((group) => !["33", "34"].includes(group.key))
      .reduce((acc, group) => acc + group.total, 0);

    const shareOf = (group) =>
      grossTotal > 0 && !["33", "34"].includes(group.key)
        ? Math.max(0, Math.min(100, (group.total / grossTotal) * 100))
        : null;

    autoTable(doc, {
      ...tableBase,
      startY: y,
      head: [["TIPO", "CANT.", "SUBTOTAL", "ITBIS", "TOTAL", "% DE LAS VENTAS"]],
      body: groups.map((group) => {
        const share = shareOf(group);
        return [
          `${group.label.replace(" · ", "  ")}${group.cancelled ? `   (${group.cancelled} anulada/s)` : ""}`,
          String(group.count),
          amount(group.subtotal),
          amount(group.tax),
          amount(group.total),
          share === null ? (group.total < 0 ? "Resta de las ventas" : "Suma a las ventas") : `${share.toFixed(1)}%`,
        ];
      }),
      foot: [["Total del período", String(totals.count), amount(totals.subtotal), amount(totals.tax), amount(totals.total), ""]],
      showFoot: "lastPage",
      styles: { ...tableBase.styles, fontSize: 8.8, cellPadding: { top: 2.4, bottom: 2.4, left: 2, right: 2 } },
      footStyles: {
        fillColor: TEAL_SOFT,
        textColor: TEAL_DARK,
        fontStyle: "bold",
        fontSize: 9,
        lineColor: TEAL,
        lineWidth: { top: 0.5 },
      },
      columnStyles: {
        0: { cellPadding: { top: 2.4, bottom: 2.4, left: 6, right: 2 } },
        1: { halign: "right", cellWidth: 18 },
        2: { halign: "right", cellWidth: 36 },
        3: { halign: "right", cellWidth: 32 },
        4: { halign: "right", cellWidth: 36, fontStyle: "bold" },
        5: { cellWidth: 62 },
      },
      didParseCell: (data) => {
        // Títulos y totales de los montos alineados con los números
        if (data.column.index >= 1 && data.column.index <= 4) data.cell.styles.halign = "right";
        if (data.section !== "body") return;
        if (data.column.index === 5 && shareOf(groups[data.row.index]) !== null) {
          // La barra se dibuja; el porcentaje va a la derecha
          data.cell.styles.halign = "right";
        }
        if (data.column.index === 5 && shareOf(groups[data.row.index]) === null) {
          data.cell.styles.textColor = SOFT;
          data.cell.styles.fontSize = 7.5;
        }
      },
      didDrawCell: (data) => {
        if (data.section !== "body") return;
        const group = groups[data.row.index];
        const { x, y: cellY, height } = data.cell;

        if (data.column.index === 0) {
          doc.setFillColor(colorOf(group.key));
          doc.roundedRect(x + 2, cellY + height / 2 - 1.3, 2.6, 2.6, 0.5, 0.5, "F");
        }

        const share = shareOf(group);
        if (data.column.index === 5 && share !== null) {
          const barWidth = 38;
          doc.setFillColor("#eef2f7");
          doc.roundedRect(x + 2, cellY + height / 2 - 1, barWidth, 2, 1, 1, "F");
          if (share > 0) {
            doc.setFillColor(colorOf(group.key));
            doc.roundedRect(x + 2, cellY + height / 2 - 1, Math.max(2, (barWidth * share) / 100), 2, 1, 1, "F");
          }
        }
      },
    });

    y = doc.lastAutoTable.finalY + 4;
  }

  /* ---------------- Ventas por método de pago ---------------- */
  const payments = summarizePayments(visibleRows);

  if (payments.forms.length) {
    if (y > bottomLimit - 40) {
      doc.addPage();
      y = margin + 2;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor("#475569");
    doc.text("VENTAS POR MÉTODO DE PAGO", margin, y + 2);
    const subtitleX = margin + doc.getTextWidth("VENTAS POR MÉTODO DE PAGO") + 3;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(SOFT);
    doc.text("como las pide el 607 · sin notas de crédito/débito", subtitleX, y + 2);
    y += 4;

    autoTable(doc, {
      ...tableBase,
      startY: y,
      tableWidth: 150,
      head: [["MÉTODO DE PAGO", "MONTO (RD$)", "%"]],
      body: payments.forms.map((form) => [
        form.label,
        amount(form.amount),
        payments.total > 0 ? `${((form.amount / payments.total) * 100).toFixed(1)}%` : "",
      ]),
      foot: [["Total", amount(payments.total), payments.total > 0 ? "100%" : ""]],
      showFoot: "lastPage",
      footStyles: {
        fillColor: TEAL_SOFT,
        textColor: TEAL_DARK,
        fontStyle: "bold",
        lineColor: TEAL,
        lineWidth: { top: 0.5 },
      },
      columnStyles: { 1: { cellWidth: 38 }, 2: { cellWidth: 18 } },
      didParseCell: (data) => {
        if (data.column.index >= 1) data.cell.styles.halign = "right";
      },
    });

    y = doc.lastAutoTable.finalY + 4;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(MUTED);
  doc.text(
    "Las notas de crédito restan y las de débito suman. Los comprobantes anulados aparecen tachados y no suman. Las facturas en US$ se convierten a pesos con la tasa de cada factura.",
    margin,
    y
  );
  y += 7;

  /* ---------------- Detalle por tipo ---------------- */
  for (const group of groups) {
    const groupRows = visibleRows.filter((row) => groupKeyOf(row, isDO) === group.key);
    const hasReference = groupRows.some((row) => row.source === "note");
    const accent = colorOf(group.key);
    const { code, name } = splitLabel(group.label);

    // Que el título no quede solo al final de una página
    if (y > bottomLimit - 30) {
      doc.addPage();
      y = margin + 2;
    }

    doc.setFillColor(accent);
    doc.rect(margin, y - 4, 1.2, 7.5, "F");

    let titleX = margin + 4;
    if (code) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      const badgeWidth = doc.getTextWidth(code) + 5;
      doc.roundedRect(titleX, y - 3.2, badgeWidth, 5.4, 1.2, 1.2, "F");
      doc.setTextColor("#ffffff");
      doc.text(code, titleX + badgeWidth / 2, y + 0.6, { align: "center" });
      titleX += badgeWidth + 3;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(INK);
    doc.text(name, titleX, y + 0.8);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(MUTED);
    doc.text(
      `${group.count} comprobante(s)${group.cancelled ? ` · ${group.cancelled} anulado(s)` : ""}  ·  Total RD$ ${amount(group.total)}`,
      margin + contentWidth,
      y + 0.8,
      { align: "right" }
    );

    y += 4;

    const head = ["FECHA", "COMPROBANTE", "CLIENTE", "RNC / CÉDULA"];
    if (hasReference) head.push("MODIFICA A");
    head.push("SUBTOTAL", "ITBIS", "TOTAL");
    // Las notas no son cobros: no llevan método de pago
    if (!hasReference) head.push("MÉTODO DE PAGO");
    head.push("ESTADO");

    const amountStart = hasReference ? 5 : 4;
    const paymentIndex = hasReference ? null : amountStart + 3;
    const statusIndex = amountStart + (hasReference ? 3 : 4);

    const body = groupRows.map((row) => {
      const cells = [
        formatReportDate(row.date),
        `${row.number || ""}${row.currency === "USD" ? "  US$" : ""}`,
        row.customerName || "Consumidor final",
        row.customerRnc || "-",
      ];
      if (hasReference) cells.push(row.reference || "");
      cells.push(amount(row.subtotal), amount(row.tax), amount(row.total));
      if (!hasReference) cells.push(paymentLabel(row));
      cells.push(statusLabel(row));
      return cells;
    });

    // El título del total ocupa las columnas de texto para no partirse
    const foot = [
      { content: `Total ${group.label.replace(" · ", " ")}`, colSpan: amountStart },
      amount(group.subtotal),
      amount(group.tax),
      amount(group.total),
      ...(hasReference ? [] : [""]),
      "",
    ];

    const columnStyles = {
      0: { cellWidth: 21 },
      1: { cellWidth: 33 },
      3: { cellWidth: 25 },
      [amountStart]: { halign: "right", cellWidth: 29 },
      [amountStart + 1]: { halign: "right", cellWidth: 25 },
      [amountStart + 2]: { halign: "right", cellWidth: 29, fontStyle: "bold" },
      [statusIndex]: { cellWidth: 30 },
    };
    if (hasReference) columnStyles[4] = { cellWidth: 30 };
    if (paymentIndex !== null) columnStyles[paymentIndex] = { cellWidth: 30, fontSize: 7.4 };

    autoTable(doc, {
      ...tableBase,
      startY: y,
      head: [head],
      body,
      foot: [foot],
      showHead: "everyPage",
      showFoot: "lastPage",
      rowPageBreak: "avoid",
      alternateRowStyles: { fillColor: "#fafbfc" },
      footStyles: {
        fillColor: "#f8fafc",
        textColor: INK,
        fontStyle: "bold",
        lineColor: accent,
        lineWidth: { top: 0.5 },
      },
      columnStyles,
      didParseCell: (data) => {
        const isAmount = data.column.index >= amountStart && data.column.index <= amountStart + 2;
        if (isAmount) data.cell.styles.halign = "right";
        if (data.section !== "body") return;
        const row = groupRows[data.row.index];

        if (row.cancelled) data.cell.styles.textColor = SOFT;
      },
      willDrawCell: (data) => {
        if (data.section === "body" && data.column.index === statusIndex) {
          data.cell.text = [];
        }
      },
      didDrawCell: (data) => {
        if (data.section !== "body") return;
        const row = groupRows[data.row.index];
        const { x, y: cellY, width, height } = data.cell;

        if (data.column.index === statusIndex) {
          const tone = STATUS_TONES[statusTone(row)];
          const text = statusLabel(row);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(6.6);
          const pill = Math.min(width - 3, doc.getTextWidth(text) + 5);
          doc.setFillColor(tone.fill);
          doc.roundedRect(x + 1.5, cellY + height / 2 - 2.1, pill, 4.2, 2.1, 2.1, "F");
          doc.setTextColor(tone.text);
          doc.text(text, x + 1.5 + pill / 2, cellY + height / 2 + 0.8, { align: "center" });
          return;
        }

        // Anuladas: montos, cliente y comprobante tachados
        const struck = [1, 2, amountStart, amountStart + 1, amountStart + 2];
        if (row.cancelled && struck.includes(data.column.index)) {
          const text = data.cell.text.join(" ");
          if (!text) return;
          const textWidth = Math.min(width - 4, doc.getTextWidth(text));
          const startX = data.cell.styles.halign === "right" ? x + width - 2 - textWidth : x + 2;
          doc.setDrawColor(SOFT);
          doc.setLineWidth(0.2);
          doc.line(startX, cellY + height / 2, startX + textWidth, cellY + height / 2);
        }
      },
    });

    y = doc.lastAutoTable.finalY + 9;
  }

  /* ---------------- Pie de página ---------------- */
  const pages = doc.getNumberOfPages();
  const footerLeft = `${businessName} · ${reportName({ tenant, from, to, typeKey }).replace(`${businessName} `, "")}`;
  const stamp = `Generado el ${generatedAt()} · Aventra`;

  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(LINE);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(SOFT);
    doc.text(footerLeft, margin, pageHeight - 6.5);
    doc.text(stamp, pageWidth / 2, pageHeight - 6.5, { align: "center" });
    doc.text(`Página ${page} de ${pages}`, pageWidth - margin, pageHeight - 6.5, { align: "right" });
  }

  doc.save(`${toFileName(reportName({ tenant, from, to, typeKey }))}.pdf`);
};

// Página del reporte de ventas con su rango de fechas
export const salesReportPath = (from, to) =>
  `/dashboard/contabilidad/reportes/ventas?${new URLSearchParams({ from, to })}`;
