import { useEffect, useMemo, useState } from "react";
import { ArrowRight, FileDown, FileSpreadsheet, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { isDominicanTenant } from "../utils/taxConfig";
import {
  exportSalesReportExcel,
  formatReportDate,
  groupKeyOf,
  paymentLabel,
  periodLabel,
  salesReportPath,
  exportSalesReportPdf,
  statusLabel,
  summarize,
  summarizePayments,
  typeLabel,
} from "../utils/salesReport";

/*
 * Reporte de ventas para el contador: facturas, ventas de caja y notas
 * del período separadas por tipo de comprobante (E31, E32, E34...).
 */

// En pantalla se muestra una parte; el Excel y el PDF llevan todo
const MAX_VISIBLE_ROWS = 300;

// En el resumen de Reportes solo se ven las últimas ventas
const PREVIEW_ROWS = 5;

const pesos = new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" });

// Más recientes primero
const byNewest = (a, b) =>
  String(b.date || "").localeCompare(String(a.date || "")) || (Number(b.id) || 0) - (Number(a.id) || 0);

/*
 * preview: versión corta para la página de Reportes (resumen por tipo y
 * últimas ventas, con enlace al reporte completo).
 */
export default function SalesReport({ from, to, preview = false }) {
  const { tenant } = useAuth();
  const isDO = isDominicanTenant(tenant);

  const [rows, setRows] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [typeKey, setTypeKey] = useState("all");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;

    api
      .get("/reports/sales", { params: { from, to } })
      .then(({ data }) => {
        if (!active) return;
        setRows(Array.isArray(data?.rows) ? data.rows : []);
        setTruncated(Boolean(data?.truncated));
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "No se pudo cargar el reporte de ventas.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [from, to]);

  const { groups, totals } = useMemo(() => summarize(rows, isDO), [rows, isDO]);

  const visibleRows = useMemo(
    () => (typeKey === "all" ? rows : rows.filter((row) => groupKeyOf(row, isDO) === typeKey)),
    [rows, typeKey, isDO]
  );

  const paymentSummary = useMemo(() => summarizePayments(visibleRows), [visibleRows]);

  const latestRows = useMemo(
    () => (preview ? [...rows].sort(byNewest).slice(0, PREVIEW_ROWS) : []),
    [rows, preview]
  );

  const selectedGroup = groups.find((group) => group.key === typeKey);
  const exportOptions = { rows, isDO, tenant, from, to, typeKey };

  const exportExcel = () => {
    try {
      setExporting("excel");
      exportSalesReportExcel(exportOptions);
    } finally {
      setExporting(false);
    }
  };

  // Se descarga directo (aparece en las descargas del navegador)
  const exportPdf = async () => {
    try {
      setExporting("pdf");
      await exportSalesReportPdf(exportOptions);
    } catch (err) {
      console.error("SALES REPORT PDF ERROR:", err);
      alert("No se pudo generar el PDF. Intenta de nuevo.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="reports-panel sales-report">
      <div className="reports-panel-header sales-report-header">
        <div>
          <h3>Reporte de ventas</h3>
          <span>
            {periodLabel(from, to)} · del {formatReportDate(from)} al {formatReportDate(to)}
            {isDO ? " · separado por tipo de comprobante" : ""} · montos en RD$
          </span>
        </div>

        <div className="sales-report-actions">
          <button type="button" disabled={loading || !rows.length || Boolean(exporting)} onClick={exportExcel}>
            {exporting === "excel" ? <Loader2 size={16} className="qb-spin" /> : <FileSpreadsheet size={16} />}
            Excel
          </button>
          <button type="button" disabled={loading || !rows.length || Boolean(exporting)} onClick={exportPdf}>
            {exporting === "pdf" ? <Loader2 size={16} className="qb-spin" /> : <FileDown size={16} />}
            PDF
          </button>
          {preview && (
            <Link className="sales-report-open" to={salesReportPath(from, to)}>
              Ver reporte completo <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <div className="reports-empty small">Cargando ventas...</div>
      ) : error ? (
        <div className="reports-empty small">{error}</div>
      ) : !rows.length ? (
        <div className="reports-empty small">No hay ventas en este período.</div>
      ) : preview ? (
        <>
          <div className="sales-report-preview-stats">
            {groups.map((group) => (
              <Link key={group.key} to={salesReportPath(from, to)} className="sales-report-preview-stat">
                <span>{group.label}</span>
                <b>{pesos.format(group.total)}</b>
                <small>{group.count} comprobante(s)</small>
              </Link>
            ))}
            <div className="sales-report-preview-stat is-total">
              <span>Total del período</span>
              <b>{pesos.format(totals.total)}</b>
              <small>ITBIS {pesos.format(totals.tax)}</small>
            </div>
          </div>

          <h4 className="sales-report-subtitle">Últimas {latestRows.length} ventas</h4>
          <div className="reports-table-wrap sales-report-detail">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Comprobante</th>
                  <th>Tipo</th>
                  <th>Cliente</th>
                  <th className="num">Total</th>
                  <th>Método de pago</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {latestRows.map((row) => (
                  <tr key={`${row.source}-${row.id}`} className={row.cancelled ? "is-cancelled" : ""}>
                    <td>{formatReportDate(row.date)}</td>
                    <td>
                      <strong>{row.number}</strong>
                      {row.currency === "USD" && <small className="sales-report-tag">US$</small>}
                    </td>
                    <td>{typeLabel(groupKeyOf(row, isDO))}</td>
                    <td>{row.customerName || "—"}</td>
                    <td className="num">{pesos.format(row.total)}</td>
                    <td>{paymentLabel(row)}</td>
                    <td>{statusLabel(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {rows.length > latestRows.length && (
            <Link className="sales-report-more" to={salesReportPath(from, to)}>
              Ver las {rows.length} ventas del período <ArrowRight size={15} />
            </Link>
          )}
        </>
      ) : (
        <>
          <div className="sales-report-chips" role="tablist" aria-label="Tipo de comprobante">
            <button
              type="button"
              role="tab"
              aria-selected={typeKey === "all"}
              className={typeKey === "all" ? "active" : ""}
              onClick={() => setTypeKey("all")}
            >
              Todos <b>{totals.count + totals.cancelled}</b>
            </button>
            {groups.map((group) => (
              <button
                key={group.key}
                type="button"
                role="tab"
                aria-selected={typeKey === group.key}
                className={typeKey === group.key ? "active" : ""}
                onClick={() => setTypeKey(group.key)}
              >
                {group.label} <b>{group.count + group.cancelled}</b>
              </button>
            ))}
          </div>

          {typeKey === "all" ? (
            <div className="reports-table-wrap">
              <table className="reports-table sales-report-summary">
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th className="num">Cantidad</th>
                    <th className="num">Subtotal</th>
                    <th className="num">ITBIS</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group) => (
                    <tr key={group.key}>
                      <td>
                        <button type="button" className="sales-report-link" onClick={() => setTypeKey(group.key)}>
                          {group.label}
                        </button>
                        {group.cancelled > 0 && <small> · {group.cancelled} anulada(s)</small>}
                      </td>
                      <td className="num">{group.count}</td>
                      <td className="num">{pesos.format(group.subtotal)}</td>
                      <td className="num">{pesos.format(group.tax)}</td>
                      <td className="num"><strong>{pesos.format(group.total)}</strong></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td className="num">{totals.count}</td>
                    <td className="num">{pesos.format(totals.subtotal)}</td>
                    <td className="num">{pesos.format(totals.tax)}</td>
                    <td className="num">{pesos.format(totals.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            selectedGroup && (
              <div className="sales-report-group-total">
                <span>{selectedGroup.count} comprobante(s)</span>
                <span>Subtotal <b>{pesos.format(selectedGroup.subtotal)}</b></span>
                <span>ITBIS <b>{pesos.format(selectedGroup.tax)}</b></span>
                <span>Total <b>{pesos.format(selectedGroup.total)}</b></span>
              </div>
            )
          )}

          {paymentSummary.forms.length > 0 && (
            <div className="sales-report-payments">
              <h4>
                Ventas por método de pago <small>como las pide el 607 · sin notas</small>
              </h4>
              <div className="sales-report-payment-list">
                {paymentSummary.forms.map((form) => (
                  <div key={form.key} className={`sales-report-payment is-${form.key}`}>
                    <span>{form.label}</span>
                    <b>{pesos.format(form.amount)}</b>
                    <small>
                      {paymentSummary.total > 0
                        ? `${((form.amount / paymentSummary.total) * 100).toFixed(1)}%`
                        : ""}
                    </small>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="reports-table-wrap sales-report-detail">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Comprobante</th>
                  {typeKey === "all" && <th>Tipo</th>}
                  <th>Cliente</th>
                  <th>RNC / Cédula</th>
                  <th className="num">Subtotal</th>
                  <th className="num">ITBIS</th>
                  <th className="num">Total</th>
                  <th>Método de pago</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.slice(0, MAX_VISIBLE_ROWS).map((row) => (
                  <tr key={`${row.source}-${row.id}`} className={row.cancelled ? "is-cancelled" : ""}>
                    <td>{formatReportDate(row.date)}</td>
                    <td>
                      <strong>{row.number}</strong>
                      {row.currency === "USD" && <small className="sales-report-tag">US$</small>}
                    </td>
                    {typeKey === "all" && <td>{typeLabel(groupKeyOf(row, isDO))}</td>}
                    <td>{row.customerName || "—"}</td>
                    <td>{row.customerRnc || "—"}</td>
                    <td className="num">{pesos.format(row.subtotal)}</td>
                    <td className="num">{pesos.format(row.tax)}</td>
                    <td className="num">{pesos.format(row.total)}</td>
                    <td>{paymentLabel(row)}</td>
                    <td>{statusLabel(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(visibleRows.length > MAX_VISIBLE_ROWS || truncated) && (
            <p className="sales-report-note">
              {visibleRows.length > MAX_VISIBLE_ROWS &&
                `Se muestran ${MAX_VISIBLE_ROWS} de ${visibleRows.length} ventas. El Excel y el PDF incluyen todas. `}
              {truncated && "El período es muy grande: acorta el rango de fechas para incluir todas las ventas."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
