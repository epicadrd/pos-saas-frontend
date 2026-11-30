import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  RefreshCcw,
  Search,
  Pencil,
  Trash2,
  X,
  WalletCards,
  Eye,
  FileSearch,
  Download,
  Inbox,
  RotateCcw,
  FileSignature,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import esJson from "../../i18n/locales/es.json";
import enJson from "../../i18n/locales/en.json";
import { getTaxLabel, isDominicanTenant } from "../../utils/taxConfig";
import { useConfirm } from "../../components/ConfirmProvider";
import DatePicker from "react-datepicker";
import { es as datePickerEs } from "date-fns/locale";
import "react-datepicker/dist/react-datepicker.css";

const getCurrentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const getMonthRange = (monthValue) => {
  if (!monthValue) return { from: "", to: "" };

  const [year, month] = monthValue.split("-").map(Number);

  if (!year || !month) return { from: "", to: "" };

  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  return { from, to };
};

const formatDateForDB = (date) => {
  if (!date) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export default function Expenses() {
  const { tenant, language } = useAuth();
  const { confirm } = useConfirm();
  const navigate = useNavigate();

  const dictionary = language === "en" ? enJson : esJson;

  const t = (path, fallback = "", vars = {}) => {
    let value = path
      .split(".")
      .reduce((acc, key) => acc?.[key], dictionary);

    value = value || fallback || path;

    Object.entries(vars).forEach(([key, val]) => {
      value = String(value).replace(`{{${key}}}`, val);
    });

    return value;
  };

  const categoryOptions = [
    { key: "operational", value: "Operativo" },
    { key: "payroll", value: "Nómina" },
    { key: "services", value: "Servicios" },
    { key: "transport", value: "Transporte" },
    { key: "materials", value: "Materiales" },
    { key: "rent", value: "Renta" },
    { key: "marketing", value: "Marketing" },
    { key: "inventory", value: "Inventario" },
    { key: "other", value: "Otros" },
  ];

  const getCategoryLabel = (category) => {
    const found = categoryOptions.find((item) => item.value === category);
    return found ? t(`expenses.categories.${found.key}`) : category;
  };

  const paymentMethods = {
    cash: t("expenses.paymentMethods.cash"),
    card: t("expenses.paymentMethods.card"),
    transfer: t("expenses.paymentMethods.transfer"),
    check: t("expenses.paymentMethods.check"),
    credit: t("expenses.paymentMethods.credit"),
    other: t("expenses.paymentMethods.other"),
  };

  const initialForm = {
    category: "Operativo",
    description: "",
    supplierId: "",
    supplierName: "",
    supplierRnc: "",
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: "cash",
    tax: "0",
    total: "",
    notes: "",
    ncf: "",
  };

  const isDO = isDominicanTenant(tenant);
  const locale = isDO ? "es-DO" : "en-US";
  const currency = isDO ? "DOP" : "USD";

  const taxLabel = getTaxLabel(tenant);

  const formatMoney = (value) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).format(Number(value || 0));

  const [expenses, setExpenses] = useState([]);
  const [receivedDocuments, setReceivedDocuments] = useState([]);
  const [showIgnored, setShowIgnored] = useState(false);
  const [detailExpense, setDetailExpense] = useState(null);
  const [dgiiUrl, setDgiiUrl] = useState("");
  const [importingDgii, setImportingDgii] = useState(false);

  const [stats, setStats] = useState({
    monthTotal: 0,
    pendingTotal: 0,
    byCategory: [],
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);

  const [filters, setFilters] = useState({
    search: "",
    category: "",
    supplierId: "",
    month: getCurrentMonth(),
  });

  const pendingDocuments = receivedDocuments.filter(
    (document) => document.status === "pending"
  );
  const ignoredDocuments = receivedDocuments.filter(
    (document) => document.status === "ignored"
  );
  const visibleDocuments = showIgnored ? ignoredDocuments : pendingDocuments;

  const totalFilteredTax = useMemo(() => {
    return Number(stats.monthTaxTotal || 0);
  }, [stats.monthTaxTotal]);

  const loadReceivedDocuments = async () => {
    if (!isDO) return;

    try {
      const { data } = await api.get("/expenses/received");
      setReceivedDocuments(data || []);
    } catch (error) {
      console.error("Error cargando comprobantes recibidos:", error);
    }
  };

  const setDocumentIgnored = async (document, ignored) => {
    try {
      await api.patch(`/expenses/received/${document.id}`, { ignored });
      await loadReceivedDocuments();
    } catch (error) {
      alert(error.response?.data?.message || t("expenses.received.updateError"));
    }
  };

  const openFromReceived = (document) => {
    setEditing(null);
    setDgiiUrl("");
    setForm({
      ...initialForm,
      receivedDocumentId: document.id,
      description: document.description || document.eNcf,
      supplierName: document.supplierName || "",
      supplierRnc: document.supplierRnc,
      ncf: document.eNcf,
      expenseDate: document.issueDate,
      tax: document.tax,
      total: document.total,
    });
    setModalOpen(true);
  };

  const loadExpenses = async () => {
    try {
      setLoading(true);

      const { from, to } = getMonthRange(filters.month);

      const params = Object.fromEntries(
        Object.entries({
          search: filters.search,
          category: filters.category,
          supplierId: filters.supplierId,
          from,
          to,
        }).filter(([, value]) => value)
      );

      const [expensesRes, statsRes] = await Promise.all([
        api.get("/expenses", { params }),
        api.get("/expenses/stats", { params }),
      ]);

      setExpenses(expensesRes.data || []);
      loadReceivedDocuments();
      setStats(
        statsRes.data || {
          monthTotal: 0,
          pendingTotal: 0,
          byCategory: [],
        }
      );
    } catch (error) {
      alert(error.response?.data?.message || t("expenses.messages.loadError"));
    } finally {
      setLoading(false);
    }
  };

  const importFromDgii = async () => {
    if (!dgiiUrl.trim()) {
      alert(t("expenses.messages.dgiiUrlRequired"));
      return;
    }

    try {
      setImportingDgii(true);

      const { data } = await api.post("/expenses/import-dgii", {
        url: dgiiUrl.trim(),
      });

      setForm((prev) => ({
        ...prev,
        ...data,
        description: "",
      }));
    } catch (error) {
      alert(error.response?.data?.message || t("expenses.messages.dgiiImportError"));
    } finally {
      setImportingDgii(false);
    }
  };

  useEffect(() => {
    loadExpenses();
  }, [
    filters.month,
    filters.category,
    filters.supplierId,
  ]);

  const openCreate = () => {
    setEditing(null);
    setForm(initialForm);
    setDgiiUrl("");
    setModalOpen(true);
  };

  const openEdit = (expense) => {
    setEditing(expense);

    setForm({
      category: expense.category || "Operativo",
      description: expense.description || "",
      supplierId: expense.supplierId ? String(expense.supplierId) : "",
      supplierName: expense.supplier?.name || expense.supplierName || "",
      supplierRnc: expense.supplier?.rnc || expense.supplierRnc || "",
      expenseDate: expense.expenseDate || new Date().toISOString().slice(0, 10),
      paymentMethod: expense.paymentMethod || "cash",
      tax: expense.tax || "0",
      total: expense.total || "",
      notes: expense.notes || "",
      ncf: expense.ncf || "",
    });

    setModalOpen(true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const saveExpense = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);

      const payload = {
        ...form,
        supplierId: form.supplierId || null,
      };

      if (editing) {
        await api.put(`/expenses/${editing.id}`, payload);
      } else {
        await api.post("/expenses", payload);
      }

      setModalOpen(false);
      await loadExpenses();
    } catch (error) {
      if (error.response?.status === 409) {
        await confirm({
          title: t("expenses.messages.duplicateTitle"),
          message:
            error.response?.data?.message ||
            t("expenses.messages.duplicateMessage"),
          confirmText: t("expenses.messages.understood"),
          cancelText: t("expenses.messages.close"),
          variant: "danger",
        });

        return;
      }

      alert(error.response?.data?.message || t("expenses.messages.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const deleteExpense = async (expense) => {
    const ok = await confirm({
      title: t("expenses.confirm.deleteTitle"),
      message: t("expenses.confirm.deleteMessage", "", {
        number: expense.expenseNumber,
      }),
      confirmText: t("expenses.confirm.deleteButton"),
      variant: "danger",
    });

    if (!ok) return;

    try {
      await api.delete(`/expenses/${expense.id}`);
      await loadExpenses();
    } catch (error) {
      alert(error.response?.data?.message || t("expenses.messages.deleteError"));
    }
  };

  const exportMonthlyExpenses = async () => {
  if (!filters.month) return;

  try {
    setExporting(true);

    const response = await api.get(
      "/expenses/export",
      {
        params: {
          month: filters.month,
        },

        responseType: "blob",
      }
    );

    const [year, month] = filters.month
      .split("-")
      .map(Number);

    const monthName =
      new Intl.DateTimeFormat(
        language === "en"
          ? "en-US"
          : "es-DO",
        {
          month: "long",
        }
      )
        .format(
          new Date(year, month - 1, 1)
        )
        .toUpperCase();

    const fileName =
      `606 GASTOS ${monthName} ${year}.xlsx`;

    const url =
      window.URL.createObjectURL(
        response.data
      );

    const link =
      document.createElement("a");

    link.href = url;
    link.download = fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.URL.revokeObjectURL(url);
  } catch (error) {
    console.error(
      "Error exportando gastos:",
      error
    );

    alert(
      t("expenses.messages.exportError")
    );
  } finally {
    setExporting(false);
  }
};

  return (
    <div className="expenses-page">
      <section className="expenses-hero">
        <div>
          <span>{t("expenses.header.eyebrow")}</span>
          <h2>{t("expenses.header.title")}</h2>
        </div>

        <div className="expenses-actions">
           
           <button
              className="secondary"
              onClick={exportMonthlyExpenses}
              disabled={exporting || loading}
            >
              <Download size={18} />

              {exporting
                ? t("expenses.header.exporting")
                : t("expenses.header.exportExcel")}
            </button>
            
          <button className="secondary" onClick={loadExpenses}>
            <RefreshCcw size={18} />
            {t("expenses.header.refresh")}
          </button>

          {/* Comprobante de compras (E41): empresas de RD; para emitir se
              necesita el e-CF activo (la pantalla lo avisa) */}
          {isDO && (
            <button
              className="secondary"
              onClick={() => navigate("/dashboard/contabilidad/gastos/compras")}
            >
              <FileSignature size={18} />
              Comprobante de compras (E41)
            </button>
          )}

          <button onClick={openCreate}>
            <Plus size={18} />
            {t("expenses.header.new")}
          </button>
        </div>
      </section>

      <section className="expenses-stats-grid">
        <div className="expense-stat main">
          <WalletCards />
          <span>{t("expenses.stats.monthTotal")}</span>
          <strong>{formatMoney(stats.monthTotal)}</strong>
        </div>

        <div className="expense-stat">
          <span>{t("expenses.stats.pending")}</span>
          <strong>{formatMoney(stats.pendingTotal)}</strong>
        </div>

        <div className="expense-stat">
          <span>{t("expenses.stats.accumulatedTax", "", { taxLabel })}</span>
          <strong>{formatMoney(totalFilteredTax)}</strong>
        </div>
      </section>

      {receivedDocuments.length > 0 && (
        <section className="expenses-panel expenses-received">
          <div className="expenses-received-header">
            <div>
              <h3>
                <Inbox size={18} />
                {t("expenses.received.title")} ({pendingDocuments.length})
              </h3>
              <p>{t("expenses.received.description")}</p>
            </div>

            {ignoredDocuments.length > 0 && (
              <button
                type="button"
                className="secondary"
                onClick={() => setShowIgnored(!showIgnored)}
              >
                {showIgnored
                  ? t("expenses.received.showPending")
                  : `${t("expenses.received.showIgnored")} (${ignoredDocuments.length})`}
              </button>
            )}
          </div>

          {visibleDocuments.length === 0 ? (
            <div className="expenses-empty">{t("expenses.received.empty")}</div>
          ) : (
            <div className="expenses-table-wrap">
              <table className="expenses-table">
                <thead>
                  <tr>
                    <th>{t("expenses.table.date")}</th>
                    <th>{t("expenses.table.ncf")}</th>
                    <th>{t("expenses.table.issuerName")}</th>
                    <th>{taxLabel}</th>
                    <th>{t("expenses.table.total")}</th>
                    <th></th>
                  </tr>
                </thead>

                <tbody>
                  {visibleDocuments.map((document) => (
                    <tr key={document.id}>
                      <td>
                        {new Date(
                          `${document.issueDate}T00:00:00`
                        ).toLocaleDateString(locale)}
                      </td>
                      <td>{document.eNcf}</td>
                      <td>{document.supplierName || document.supplierRnc}</td>
                      <td>{formatMoney(document.tax)}</td>
                      <td>
                        <strong>{formatMoney(document.total)}</strong>
                      </td>
                      <td className="expenses-received-actions">
                        {showIgnored ? (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => setDocumentIgnored(document, false)}
                          >
                            <RotateCcw size={15} />
                            {t("expenses.received.restore")}
                          </button>
                        ) : (
                          <>
                            {document.tipoECF === "34" ? (
                              <span className="expense-chip">
                                {t("expenses.received.creditNote")}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openFromReceived(document)}
                              >
                                <Plus size={15} />
                                {t("expenses.received.register")}
                              </button>
                            )}

                            <button
                              type="button"
                              className="secondary"
                              onClick={() => setDocumentIgnored(document, true)}
                            >
                              {t("expenses.received.ignore")}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="expenses-panel">
        <div className="expenses-filters">
          <div className="expense-search">
            <Search size={17} />
            <input
              placeholder={t("expenses.filters.search")}
              value={filters.search}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  search: e.target.value,
                })
              }
            />
          </div>

          <input
            type="month"
            value={filters.month}
            onChange={(e) =>
              setFilters({
                ...filters,
                month: e.target.value,
              })
            }
          />

          <button className="secondary" onClick={loadExpenses}>
            {t("expenses.filters.filter")}
          </button>
        </div>

        {loading ? (
          <div className="expenses-empty">{t("expenses.messages.loading")}</div>
        ) : expenses.length === 0 ? (
          <div className="expenses-empty">{t("expenses.messages.empty")}</div>
        ) : (
          <div className="expenses-table-wrap expenses-desktop-list">
            <table className="expenses-table">
              <thead>
                <tr>
                  <th>{t("expenses.table.number")}</th>
                  <th>{t("expenses.table.date")}</th>
                  <th>{t("expenses.table.ncf")}</th>
                  <th>{t("expenses.table.category")}</th>
                  <th>{t("expenses.table.description")}</th>
                  <th>{t("expenses.table.issuerName")}</th>
                  {isDO && <th>{taxLabel}</th>}
                  <th>{t("expenses.table.total")}</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{expense.expenseNumber}</td>

                    <td>
                      {new Date(
                        `${expense.expenseDate}T00:00:00`
                      ).toLocaleDateString(locale)}
                    </td>

                    <td>{expense.ncf || "—"}</td>

                    <td>
                      <span className="expense-chip">
                        {getCategoryLabel(expense.category)}
                      </span>
                    </td>

                    <td>{expense.description}</td>

                    <td>
                      {expense.supplier?.name || expense.supplierName || "—"}
                    </td>

                    {isDO && (
                      <td>
                        <strong>{formatMoney(expense.tax)}</strong>
                      </td>
                    )}

                    <td>
                      <strong>{formatMoney(expense.total)}</strong>
                    </td>

                    <td className="expense-row-actions">
                      <button
                        title={t("expenses.table.view")}
                        onClick={() => setDetailExpense(expense)}
                      >
                        <Eye size={16} />
                      </button>

                      <button
                        title={t("expenses.table.edit")}
                        onClick={() => openEdit(expense)}
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        title={t("expenses.table.delete")}
                        className="danger"
                        onClick={() => deleteExpense(expense)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
            <div className="expenses-mobile-list">
  {!loading &&
    expenses.map((expense) => (
      <button
        type="button"
        key={expense.id}
        className="expense-mobile-card"
        onClick={() => setDetailExpense(expense)}
      >
        <div className="expense-mobile-top">
          <div>
            <span>{t("expenses.table.number")}</span>
            <strong>{expense.expenseNumber}</strong>
          </div>

          <span className="expense-chip">
            {getCategoryLabel(expense.category)}
          </span>
        </div>

        <div className="expense-mobile-description">
          <strong>{expense.description}</strong>
        </div>

        <div className="expense-mobile-grid">
          <div>
            <span>{t("expenses.table.issuerName")}</span>
            <strong>
              {expense.supplier?.name ||
                expense.supplierName ||
                "—"}
            </strong>
          </div>

          <div>
            <span>{t("expenses.table.total")}</span>
            <strong>{formatMoney(expense.total)}</strong>
          </div>
        </div>

        <div className="expense-mobile-footer">
          <span>
            {new Date(
              `${expense.expenseDate}T00:00:00`
            ).toLocaleDateString(locale)}
          </span>

          <strong>{t("common.viewDetails", "Ver detalle")}</strong>
        </div>
      </button>
    ))}
</div>
      </section>

      {detailExpense && (
        <div className="expense-modal-backdrop">
          <div className="expense-modal expense-detail-modal">
            <div className="expense-modal-header">
              <div>
                <span className="expense-detail-kicker">
                  {t("expenses.detail.title")}
                </span>

                <h3>{detailExpense.expenseNumber}</h3>
              </div>

              <button type="button" onClick={() => setDetailExpense(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="expense-detail-summary">
              <div>
                <span>{t("expenses.detail.total")}</span>
                <strong>{formatMoney(detailExpense.total)}</strong>
              </div>

              <div>
                <span>{t("expenses.detail.date")}</span>
                <strong>
                  {new Date(
                    `${detailExpense.expenseDate}T00:00:00`
                  ).toLocaleDateString(locale)}
                </strong>
              </div>

              <div>
                <span>{t("expenses.detail.category")}</span>
                <strong>{getCategoryLabel(detailExpense.category)}</strong>
              </div>
            </div>

            <div className="expense-detail-grid">
              <div>
                <span>{t("expenses.detail.description")}</span>
                <strong>{detailExpense.description || "—"}</strong>
              </div>

              <div>
                <span>{t("expenses.detail.ncf")}</span>
                <strong>{detailExpense.ncf || "—"}</strong>
              </div>

              <div>
                <span>{t("expenses.detail.issuerName")}</span>
                <strong>
                  {detailExpense.supplier?.name ||
                    detailExpense.supplierName ||
                    "—"}
                </strong>
              </div>

              <div>
                <span>{t("expenses.detail.issuerRnc")}</span>
                <strong>
                  {detailExpense.supplier?.rnc ||
                    detailExpense.supplierRnc ||
                    "—"}
                </strong>
              </div>

              <div>
                <span>
                  {t("expenses.detail.taxTotal", "", {
                    taxLabel,
                  })}
                </span>
                <strong>{formatMoney(detailExpense.tax)}</strong>
              </div>

              <div>
                <span>{t("expenses.detail.notes")}</span>
                <strong>{detailExpense.notes || "—"}</strong>
              </div>
            </div>

            <div className="expense-modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setDetailExpense(null)}
              >
                {t("expenses.detail.close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="expense-modal-backdrop">
          <form className="expense-modal" onSubmit={saveExpense}>
            <div className="expense-modal-header">
              <h3>
                {editing ? t("expenses.form.editTitle") : t("expenses.form.newTitle")}
              </h3>

              <button type="button" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="expense-form-grid">
              <label>
                {t("expenses.form.category")}
                <select
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                >
                  {categoryOptions.map((category) => (
                    <option key={category.value} value={category.value}>
                      {t(`expenses.categories.${category.key}`)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                {t("expenses.form.issueDate")}

                <DatePicker
                  selected={
                    form.expenseDate
                      ? new Date(`${form.expenseDate}T00:00:00`)
                      : null
                  }
                  onChange={(date) => {
                    setForm((prev) => ({
                      ...prev,
                      expenseDate: formatDateForDB(date),
                    }));
                  }}
                  dateFormat="d/M/yyyy"
                  locale={isDO ? datePickerEs : undefined}
                  className="expense-datepicker"
                  required
                />
              </label>

              <label>
                {t("expenses.form.description")}
                <input
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                {t("expenses.form.ncf")}
                <input
                  name="ncf"
                  value={form.ncf}
                  onChange={handleChange}
                  placeholder=""
                />
              </label>

              <label>
                {t("expenses.form.issuerName")}
                <input
                  name="supplierName"
                  value={form.supplierName}
                  onChange={handleChange}
                  placeholder={t("expenses.form.issuerNamePlaceholder")}
                />
              </label>

              <label>
                {t("expenses.form.issuerRnc")}
                <input
                  name="supplierRnc"
                  value={form.supplierRnc}
                  onChange={handleChange}
                />
              </label>

              <label>
                {t("expenses.form.paymentMethod")}
                <select
                  name="paymentMethod"
                  value={form.paymentMethod}
                  onChange={handleChange}
                >
                  {Object.entries(paymentMethods).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                {t("expenses.form.taxTotal", "", {
                  taxLabel,
                })}
                <input
                  type="number"
                  step="0.01"
                  name="tax"
                  value={form.tax}
                  onChange={handleChange}
                />
              </label>

              <label>
                {t("expenses.form.totalAmount")}
                <input
                  type="number"
                  step="0.01"
                  name="total"
                  value={form.total}
                  onChange={handleChange}
                  required
                />
              </label>

              <label className="full">
                {t("expenses.form.notes")}
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={handleChange}
                  rows="3"
                />
              </label>
            </div>

            {!editing && !form.receivedDocumentId && (
              <div className="expense-dgii-import">
                <div className="expense-dgii-header">
                  <div className="expense-dgii-icon">
                    <FileSearch size={22} />
                  </div>

                  <div>
                    <h3>{t("expenses.dgii.title")}</h3>
                    <p>{t("expenses.dgii.description")}</p>
                  </div>
                </div>

                <div className="expense-dgii-field">
                  <label htmlFor="dgii-url">{t("expenses.dgii.label")}</label>

                  <div className="expense-dgii-row">
                    <input
                      id="dgii-url"
                      type="url"
                      value={dgiiUrl}
                      onChange={(e) => setDgiiUrl(e.target.value)}
                      placeholder={t("expenses.dgii.placeholder")}
                    />

                    <button
                      type="button"
                      className="secondary expense-dgii-button"
                      onClick={importFromDgii}
                      disabled={importingDgii || !dgiiUrl.trim()}
                    >
                      {importingDgii
                        ? t("expenses.dgii.importing")
                        : t("expenses.dgii.import")}
                    </button>
                  </div>
                </div>

                <div className="expense-dgii-info">
                  <strong>{t("expenses.dgii.autoData")}</strong>

                  <div className="expense-dgii-tags">
                    <span>{t("expenses.dgii.issuerRnc")}</span>
                    <span>{t("expenses.dgii.ncf")}</span>
                    <span>{t("expenses.dgii.date")}</span>
                    <span>{taxLabel}</span>
                    <span>{t("expenses.dgii.total")}</span>
                  </div>
                </div>

                <small>{t("expenses.dgii.help")}</small>
              </div>
            )}

            <div className="expense-modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setModalOpen(false)}
              >
                {t("expenses.form.cancel")}
              </button>

              <button disabled={saving}>
                {saving ? t("expenses.form.saving") : t("expenses.form.save")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}