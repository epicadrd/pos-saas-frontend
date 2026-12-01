import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Download, FileText, Loader2, Plus, RefreshCcw, RotateCw, Search } from "lucide-react";
import { api } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import PurchaseVoucherModal from "../../components/PurchaseVoucherModal";
import { formatNoteDate } from "../../utils/fiscalNotePdf";
import { downloadPurchaseVoucherPdf, isFailedVoucher } from "../../utils/purchaseVoucherPdf";

/*
 * Comprobantes de compras (E41): compras a proveedores que no pueden dar
 * comprobante. Cada uno queda registrado también como gasto.
 */

const getStatus = (voucher) => {
  const text = String(voucher.electronicInvoiceStatus || "").trim();
  const lower = text.toLowerCase();

  if (lower.startsWith("aceptado")) return { key: "accepted", label: text, badge: "ok" };
  if (lower.startsWith("rechazado")) return { key: "rejected", label: text, badge: "danger" };
  if (isFailedVoucher(voucher)) return { key: "failed", label: "No enviado", badge: "warning" };
  // La DGII no respondió; se reintenta solo, no hay que rehacerlo
  if (lower.startsWith("reintentando")) return { key: "retrying", label: text, badge: "warning" };
  // MSeller no logró entregarlo a la DGII; el motivo se ve con "Consultar"
  if (lower.startsWith("error")) return { key: "error", label: "Error en la DGII", badge: "danger" };

  return { key: "processing", label: text || "En proceso", badge: "info" };
};

const pesos = new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" });

export default function PurchaseVouchers() {
  const navigate = useNavigate();
  const { tenant } = useAuth();

  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [retryingId, setRetryingId] = useState(null);
  const [checkingId, setCheckingId] = useState(null);

  // Sin facturación electrónica activa no se puede emitir el E41
  const canEmit = tenant?.electronicInvoicingEnabled === true;

  const fetchVouchers = () =>
    api
      .get("/purchase-vouchers")
      .then(({ data }) => {
        setVouchers(Array.isArray(data) ? data : []);
        setError("");
      })
      .catch((err) => {
        setError(err.response?.data?.message || "No se pudieron cargar los comprobantes.");
      })
      .finally(() => setLoading(false));

  const loadVouchers = () => {
    setLoading(true);
    return fetchVouchers();
  };

  useEffect(() => {
    fetchVouchers();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return vouchers;

    return vouchers.filter((voucher) =>
      [voucher.eNcf, voucher.supplierName, voucher.supplierRnc]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    );
  }, [vouchers, search]);

  const stats = useMemo(() => {
    const accepted = filtered.filter((voucher) => getStatus(voucher).key === "accepted");
    const sum = (field) => accepted.reduce((acc, voucher) => acc + Number(voucher[field] || 0), 0);

    return {
      total: sum("total"),
      itbisRetention: sum("itbisRetention"),
      isrRetention: sum("isrRetention"),
      failed: filtered.filter((voucher) => getStatus(voucher).key === "failed").length,
    };
  }, [filtered]);

  const downloadPdf = async (voucher) => {
    try {
      setDownloadingId(voucher.id);
      await downloadPurchaseVoucherPdf(voucher, tenant);
    } finally {
      setDownloadingId(null);
    }
  };

  const retry = async (voucher) => {
    try {
      setRetryingId(voucher.id);
      setNotice(null);
      const { data } = await api.post(`/purchase-vouchers/${voucher.id}/emit`);
      setNotice({ type: "success", text: `${data.message}. e-NCF ${data.voucher?.eNcf || ""}`.trim() });
    } catch (err) {
      setNotice({ type: "error", text: err.response?.data?.message || "No se pudo enviar el comprobante." });
    } finally {
      setRetryingId(null);
      loadVouchers();
    }
  };

  // Pide el estado actual a la DGII y muestra su mensaje
  const checkStatus = async (voucher) => {
    try {
      setCheckingId(voucher.id);
      setNotice(null);
      const { data } = await api.post(`/purchase-vouchers/${voucher.id}/status`);
      setNotice({
        type: /^aceptado/i.test(data.status || "") ? "success" : "error",
        text: `${voucher.eNcf}: ${data.status || "Sin estado"}${
          data.messages ? ` — ${data.messages}` : ""
        }`,
      });
    } catch (err) {
      setNotice({ type: "error", text: err.response?.data?.message || "No se pudo consultar el estado." });
    } finally {
      setCheckingId(null);
      loadVouchers();
    }
  };

  const renderStatus = (voucher) => {
    const status = getStatus(voucher);
    return (
      <>
        <span className={`badge ${status.badge}`}>{status.label}</span>
        {voucher.dgiiMessages && status.key !== "accepted" && (
          <small className="purchase-voucher-dgii-message">{voucher.dgiiMessages}</small>
        )}
      </>
    );
  };

  const renderActions = (voucher) => (
    <div className="fiscal-notes-page-actions">
      {voucher.eNcf && !isFailedVoucher(voucher) && (
        <button
          type="button"
          className="qb-secondary-btn"
          disabled={downloadingId === voucher.id}
          onClick={() => downloadPdf(voucher)}
        >
          {downloadingId === voucher.id ? <Loader2 size={15} className="qb-spin" /> : <Download size={15} />}
          PDF
        </button>
      )}

      {voucher.eNcf && !isFailedVoucher(voucher) && getStatus(voucher).key !== "accepted" && (
        <button
          type="button"
          className="qb-secondary-btn"
          disabled={checkingId === voucher.id}
          onClick={() => checkStatus(voucher)}
        >
          {checkingId === voucher.id ? <Loader2 size={15} className="qb-spin" /> : <RefreshCcw size={15} />}
          Consultar
        </button>
      )}

      {isFailedVoucher(voucher) && (
        <button
          type="button"
          className="qb-secondary-btn"
          disabled={retryingId === voucher.id}
          onClick={() => retry(voucher)}
        >
          {retryingId === voucher.id ? <Loader2 size={15} className="qb-spin" /> : <RotateCw size={15} />}
          Reintentar
        </button>
      )}
    </div>
  );

  const emptyText = loading
    ? "Cargando comprobantes..."
    : vouchers.length
      ? "Ningún comprobante coincide con la búsqueda."
      : "Todavía no tienes comprobantes de compras.";

  return (
    <div className="payment-history-page fiscal-notes-page">
      <div className="payment-history-header">
        <div>
          <button
            type="button"
            className="fiscal-notes-page-back"
            onClick={() => navigate("/dashboard/contabilidad/gastos")}
          >
            <ArrowLeft size={16} /> Gastos
          </button>
          <h1>Comprobantes de compras (E41)</h1>
          <p>
            Úsalo cuando le compras a una persona que no puede darte comprobante fiscal (por ejemplo,
            un técnico o un vendedor informal). Tu empresa emite el comprobante a nombre del proveedor,
            retiene los impuestos y el gasto queda registrado para el 606.
          </p>
        </div>

        <button
          type="button"
          className="qb-primary-btn"
          disabled={!canEmit}
          title={canEmit ? undefined : "Activa la facturación electrónica para emitir comprobantes de compras"}
          onClick={() => setModalOpen(true)}
        >
          <Plus size={16} /> Nuevo comprobante
        </button>
      </div>

      {!canEmit && (
        <div className="fiscal-notes-message is-error">
          Tu empresa no tiene la facturación electrónica activa. Para emitir comprobantes de compras
          (E41) necesitas la solicitud de facturación electrónica aceptada, el switch e-CF encendido y
          una secuencia E41 autorizada por la DGII cargada en Facturación → Numeración.
        </div>
      )}

      <div className="payment-history-filters">
        <div className="payment-search">
          <Search size={18} />
          <input
            placeholder="Buscar por e-NCF, proveedor o cédula"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="payment-stats-grid">
        <div className="payment-stat-card">
          <div className="payment-stat-icon"><FileText size={22} /></div>
          <div>
            <span>Compras (aceptadas)</span>
            <strong>{pesos.format(stats.total)}</strong>
          </div>
        </div>
        <div className="payment-stat-card">
          <div className="payment-stat-icon"><FileText size={22} /></div>
          <div>
            <span>ITBIS retenido</span>
            <strong>{pesos.format(stats.itbisRetention)}</strong>
          </div>
        </div>
        <div className="payment-stat-card">
          <div className="payment-stat-icon"><FileText size={22} /></div>
          <div>
            <span>ISR retenido</span>
            <strong>{pesos.format(stats.isrRetention)}</strong>
          </div>
        </div>
        <div className="payment-stat-card">
          <div className="payment-stat-icon"><FileText size={22} /></div>
          <div>
            <span>Sin enviar a la DGII</span>
            <strong>{stats.failed}</strong>
          </div>
        </div>
      </div>

      {error && <div className="fiscal-notes-page-error">{error}</div>}
      {notice && <div className={`fiscal-notes-message is-${notice.type}`}>{notice.text}</div>}

      <div className="payment-table-card payment-history-desktop">
        <table className="payment-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>e-NCF</th>
              <th>Proveedor</th>
              <th>Cédula</th>
              <th>Total</th>
              <th>Retenido</th>
              <th>Neto pagado</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((voucher) => (
              <tr key={voucher.id}>
                <td>{formatNoteDate(voucher.voucherDate)}</td>
                <td><strong>{voucher.eNcf || "—"}</strong></td>
                <td>{voucher.supplierName}</td>
                <td>{voucher.supplierRnc}</td>
                <td>{pesos.format(Number(voucher.total || 0))}</td>
                <td>
                  {pesos.format(Number(voucher.itbisRetention || 0) + Number(voucher.isrRetention || 0))}
                </td>
                <td><strong>{pesos.format(Number(voucher.netPayable || 0))}</strong></td>
                <td>{renderStatus(voucher)}</td>
                <td>{renderActions(voucher)}</td>
              </tr>
            ))}

            {!filtered.length && (
              <tr>
                <td colSpan="9" className="payment-empty">{emptyText}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="payment-history-mobile">
        {filtered.length ? (
          filtered.map((voucher) => (
            <div key={voucher.id} className="payment-mobile-card">
              <div className="payment-mobile-card-top">
                <div>
                  <span>Comprobante de compras</span>
                  <strong>{voucher.eNcf || "Sin e-NCF"}</strong>
                </div>
                <small>{formatNoteDate(voucher.voucherDate)}</small>
              </div>

              <div className="payment-mobile-client">
                <span>Cédula {voucher.supplierRnc}</span>
                <strong>{voucher.supplierName}</strong>
              </div>

              <div className="payment-mobile-money-grid">
                <div>
                  <span>Neto pagado</span>
                  <strong>{pesos.format(Number(voucher.netPayable || 0))}</strong>
                </div>
                <div>
                  <span>Estado</span>
                  <strong>{renderStatus(voucher)}</strong>
                </div>
              </div>

              {renderActions(voucher)}
            </div>
          ))
        ) : (
          <div className="payment-mobile-empty">{emptyText}</div>
        )}
      </div>

      {modalOpen && canEmit && (
        <PurchaseVoucherModal
          onClose={() => setModalOpen(false)}
          onCreated={(voucher, result) => {
            setModalOpen(false);
            setNotice({ type: result.ok ? "success" : "error", text: result.message });
            loadVouchers();
          }}
        />
      )}
    </div>
  );
}
