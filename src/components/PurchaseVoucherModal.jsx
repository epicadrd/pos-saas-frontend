import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { api } from "../api/axios";
import "../styles/fiscal-notes.css";

/*
 * Formulario del comprobante de compras (E41): la empresa le compra a un
 * proveedor que no puede darle comprobante y emite el e-CF a nombre de él,
 * reteniendo ITBIS y, en los servicios, ISR.
 */

const ITBIS_OPTIONS = [18, 16, 0];

const ITBIS_RETENTION_OPTIONS = [
  { value: 100, label: "100% del ITBIS" },
  { value: 30, label: "30% del ITBIS" },
  { value: 0, label: "No retener" },
];

const ISR_RETENTION_OPTIONS = [
  { value: 10, label: "10% de los servicios" },
  { value: 3, label: "3% de los servicios" },
  { value: 15, label: "15% de los servicios" },
  { value: 0, label: "No retener" },
];

const money = new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" });

const round = (value) => Math.round(Number(value || 0) * 100) / 100;
const digitsOnly = (value) => String(value || "").replace(/\D/g, "");

const todayInDR = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santo_Domingo" }).format(new Date());

const emptyLine = () => ({ productName: "", kind: "service", quantity: 1, unitPrice: "", taxRate: 18 });

// Mismo cálculo que el backend, para ver el neto antes de emitir
const calculate = (lines, itbisRetentionRate, isrRetentionRate) =>
  lines.reduce(
    (acc, line) => {
      const subtotal = round(Number(line.quantity || 0) * round(line.unitPrice));
      const tax = round((subtotal * Number(line.taxRate || 0)) / 100);
      const itbisRetention = round((tax * itbisRetentionRate) / 100);
      const isrRetention = line.kind === "service" ? round((subtotal * isrRetentionRate) / 100) : 0;

      return {
        subtotal: round(acc.subtotal + subtotal),
        tax: round(acc.tax + tax),
        total: round(acc.total + subtotal + tax),
        itbisRetention: round(acc.itbisRetention + itbisRetention),
        isrRetention: round(acc.isrRetention + isrRetention),
      };
    },
    { subtotal: 0, tax: 0, total: 0, itbisRetention: 0, isrRetention: 0 }
  );

export default function PurchaseVoucherModal({ onClose, onCreated }) {
  const [suppliers, setSuppliers] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [supplierRnc, setSupplierRnc] = useState("");
  const [voucherDate, setVoucherDate] = useState(todayInDR());
  const [paymentStatus, setPaymentStatus] = useState("paid");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [dueDate, setDueDate] = useState("");
  const [itbisRetentionRate, setItbisRetentionRate] = useState(100);
  const [isrRetentionRate, setIsrRetentionRate] = useState(10);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState([emptyLine()]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    api
      .get("/suppliers")
      .then(({ data }) => setSuppliers(Array.isArray(data) ? data.filter((s) => s.isActive !== false) : []))
      .catch(() => setSuppliers([]));
  }, []);

  const totals = useMemo(
    () => calculate(lines, itbisRetentionRate, isrRetentionRate),
    [lines, itbisRetentionRate, isrRetentionRate]
  );
  const netPayable = round(totals.total - totals.itbisRetention - totals.isrRetention);
  const hasServices = lines.some((line) => line.kind === "service");

  const pickSupplier = (id) => {
    setSupplierId(id);
    const supplier = suppliers.find((item) => String(item.id) === String(id));
    if (supplier) {
      setSupplierName(supplier.name || "");
      setSupplierRnc(digitsOnly(supplier.rnc));
    }
  };

  const updateLine = (index, field, value) => {
    setLines((current) =>
      current.map((line, lineIndex) => (lineIndex === index ? { ...line, [field]: value } : line))
    );
  };

  const submit = async () => {
    setMessage(null);

    if (!supplierName.trim()) {
      setMessage({ type: "error", text: "Escribe el nombre del proveedor." });
      return;
    }

    if (![9, 11].includes(digitsOnly(supplierRnc).length)) {
      setMessage({ type: "error", text: "La cédula del proveedor debe tener 11 dígitos (o 9 si es un RNC)." });
      return;
    }

    const cleanLines = lines.filter(
      (line) => line.productName.trim() && Number(line.quantity) > 0 && Number(line.unitPrice) > 0
    );

    if (!cleanLines.length) {
      setMessage({ type: "error", text: "Agrega al menos una línea con descripción, cantidad y precio." });
      return;
    }

    try {
      setSaving(true);
      const { data } = await api.post("/purchase-vouchers", {
        supplierId: supplierId || null,
        supplierName: supplierName.trim(),
        supplierRnc: digitsOnly(supplierRnc),
        voucherDate,
        paymentStatus,
        paymentMethod: paymentStatus === "pending" ? "credit" : paymentMethod,
        dueDate: paymentStatus === "pending" ? dueDate || null : null,
        itbisRetentionRate,
        isrRetentionRate,
        notes: notes.trim() || null,
        items: cleanLines,
      });

      onCreated?.(data.voucher, { ok: true, message: `${data.message}. e-NCF ${data.voucher?.eNcf || ""}`.trim() });
    } catch (error) {
      const voucher = error.response?.data?.voucher;
      const text = error.response?.data?.message || "No se pudo crear el comprobante.";

      // Se guardó pero no se envió: se cierra y se reintenta desde la lista
      if (voucher) {
        onCreated?.(voucher, { ok: false, message: text });
        return;
      }

      setMessage({ type: "error", text });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="qb-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="qb-quick-product-modal fiscal-notes-modal purchase-voucher-modal" role="dialog" aria-modal="true">
        <div className="qb-modal-head">
          <div>
            <span>Comprobante de compras (E41)</span>
            <h3>Nueva compra a proveedor informal</h3>
            <p>Para compras a personas que no pueden darte comprobante fiscal. Se registra también como gasto.</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="fiscal-notes-body">
          {message && <div className={`fiscal-notes-message is-${message.type}`}>{message.text}</div>}

          <h4>Proveedor</h4>
          <div className="purchase-voucher-grid">
            {suppliers.length > 0 && (
              <label className="fiscal-notes-field">
                Elegir de mis proveedores (opcional)
                <select value={supplierId} onChange={(event) => pickSupplier(event.target.value)}>
                  <option value="">Escribir los datos a mano</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                      {supplier.rnc ? ` · ${supplier.rnc}` : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="fiscal-notes-field">
              Nombre completo
              <input
                value={supplierName}
                maxLength={150}
                placeholder="Ej.: Juan Pérez"
                onChange={(event) => setSupplierName(event.target.value)}
              />
            </label>

            <label className="fiscal-notes-field">
              Cédula
              <input
                value={supplierRnc}
                maxLength={13}
                inputMode="numeric"
                placeholder="001-0000000-0"
                onChange={(event) => setSupplierRnc(event.target.value)}
              />
            </label>

            <label className="fiscal-notes-field">
              Fecha
              <input
                type="date"
                value={voucherDate}
                max={todayInDR()}
                onChange={(event) => setVoucherDate(event.target.value)}
              />
            </label>

            <label className="fiscal-notes-field">
              Pago
              <select value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value)}>
                <option value="paid">Pagado (contado)</option>
                <option value="pending">A crédito (pendiente)</option>
              </select>
            </label>

            {paymentStatus === "paid" ? (
              <label className="fiscal-notes-field">
                Método de pago
                <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                  <option value="cash">Efectivo</option>
                  <option value="transfer">Transferencia</option>
                  <option value="check">Cheque</option>
                  <option value="card">Tarjeta</option>
                  <option value="other">Otro</option>
                </select>
              </label>
            ) : (
              <label className="fiscal-notes-field">
                Fecha límite de pago
                <input
                  type="date"
                  value={dueDate}
                  min={voucherDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </label>
            )}
          </div>

          <h4>Detalle</h4>
          <div className="fiscal-notes-lines">
            <div className="fiscal-notes-line purchase-voucher-line is-head">
              <span>Descripción</span>
              <span>Tipo</span>
              <span>Cant.</span>
              <span>Precio (sin ITBIS)</span>
              <span>ITBIS</span>
              <span />
            </div>

            {lines.map((line, index) => (
              <div key={index} className="fiscal-notes-line purchase-voucher-line">
                <input
                  value={line.productName}
                  maxLength={80}
                  placeholder="Descripción"
                  onChange={(event) => updateLine(index, "productName", event.target.value)}
                />
                <select value={line.kind} onChange={(event) => updateLine(index, "kind", event.target.value)}>
                  <option value="service">Servicio</option>
                  <option value="good">Bien</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={line.quantity}
                  onChange={(event) => updateLine(index, "quantity", event.target.value)}
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={line.unitPrice}
                  onChange={(event) => updateLine(index, "unitPrice", event.target.value)}
                />
                <select
                  value={line.taxRate}
                  onChange={(event) => updateLine(index, "taxRate", Number(event.target.value))}
                >
                  {ITBIS_OPTIONS.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate ? `${rate}%` : "Exento"}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="fiscal-notes-remove"
                  aria-label="Quitar línea"
                  disabled={lines.length === 1}
                  onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}

            <button type="button" className="qb-secondary-btn" onClick={() => setLines((current) => [...current, emptyLine()])}>
              <Plus size={15} /> Agregar línea
            </button>
          </div>

          <h4>Retenciones</h4>
          <div className="purchase-voucher-grid">
            <label className="fiscal-notes-field">
              ITBIS retenido
              <select value={itbisRetentionRate} onChange={(event) => setItbisRetentionRate(Number(event.target.value))}>
                {ITBIS_RETENTION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="fiscal-notes-field">
              ISR retenido
              <select
                value={isrRetentionRate}
                disabled={!hasServices}
                onChange={(event) => setIsrRetentionRate(Number(event.target.value))}
              >
                {ISR_RETENTION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!hasServices && (
            <p className="fiscal-notes-muted">La DGII solo permite retener ISR en servicios.</p>
          )}

          <label className="fiscal-notes-field">
            Nota (opcional)
            <input value={notes} maxLength={255} onChange={(event) => setNotes(event.target.value)} />
          </label>

          <div className="fiscal-notes-totals purchase-voucher-totals">
            <span>Subtotal {money.format(totals.subtotal)}</span>
            <span>ITBIS {money.format(totals.tax)}</span>
            <span>Total {money.format(totals.total)}</span>
            <span>ITBIS retenido -{money.format(totals.itbisRetention)}</span>
            <span>ISR retenido -{money.format(totals.isrRetention)}</span>
            <strong>Neto a pagar al proveedor {money.format(netPayable)}</strong>
          </div>
        </div>

        <div className="qb-modal-actions">
          <button type="button" className="qb-secondary-btn" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="button" className="qb-primary-btn" onClick={submit} disabled={saving}>
            {saving ? <Loader2 size={16} className="qb-spin" /> : null}
            {saving ? "Enviando a la DGII..." : "Emitir comprobante"}
          </button>
        </div>
      </div>
    </div>
  );
}
