import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Ban,
  ChevronDown,
  CircleCheck,
  FileMinus,
  FileText,
  Loader2,
  Mail,
  MoreVertical,
  Phone,
  Plus,
  Printer,
  Download,
  RotateCw,
  Save,
  Settings,
  Trash2,
  X,
  BarChart,
} from "lucide-react";
import { api } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useSearchParams } from "react-router-dom";
import { useConfirm } from "../../components/ConfirmProvider";
import { useTranslation } from "react-i18next";
import QRCode from "qrcode";
import { getFiscalNumber } from "../../utils/fiscalNumber";
import { INVOICE_ECF_TYPES, ECF_INVOICE_TITLES } from "../../utils/ecfTypes";
import FiscalNotesModal from "../../components/FiscalNotesModal";
import CustomerEmailsField from "../../components/CustomerEmailsField";
import { buildEmailState, toEmailPayload } from "../../utils/customerEmails";
import {
  getTaxRate,
  getTaxLabel,
  isDominicanTenant,
} from "../../utils/taxConfig";
import { downloadHtmlAsPdf } from "../../utils/downloadPdf";
import { createMoneyFormatter } from "../../utils/currency";


// Plazos de pago: "immediate_payment" o "payment_N_days"
// "2026-11-03" -> "03/11/2026"
const formatRateDate = (value) =>
  String(value || "").split("-").reverse().join("/");

const TERM_DAY_OPTIONS = [0, 7, 15, 30, 45, 60, 90];

// Porcentajes de retención de una factura guardada. Las anteriores a los
// porcentajes guardan 0: si tenían retención eran ITBIS 100% e ISR 15%
const retentionRatesOf = (invoice) => {
  const legacy = invoice?.applyRetentions === true &&
    !Number(invoice.itbisRetentionRate) && !Number(invoice.isrRetentionRate);

  return {
    itbisRetentionRate: legacy ? 100 : Number(invoice?.itbisRetentionRate || 0),
    isrRetentionRate: legacy ? 15 : Number(invoice?.isrRetentionRate || 0),
  };
};

// Cómo pagó el cliente (opcional); se imprime en la factura
const PAYMENT_METHOD_LABELS = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  payment_link: "Link de pago",
};

const getTermDays = (terms) => {
  if (terms === "immediate_payment") return 0;
  const match = /^payment_(\d+)_days$/.exec(String(terms || ""));
  return match ? Number(match[1]) : null;
};

const termsForDays = (days) =>
  days === 0 ? "immediate_payment" : `payment_${days}_days`;

const addDaysToDate = (isoDate, days) => {
  if (!isoDate || days === null) return "";
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const emptyForm = {
  customerName: "",
  customerRnc: "",
  customerPhone: "",
  customerEmail: "",
  invoiceType: "consumer_final",
  electronicInvoicingEnabled: false,
  status: "draft",
  amountPaid: "",
  terms: "payment_30_days",
  paymentMethod: "",
  currency: "DOP",
  exchangeRate: "",
  // Base del ITBIS: 100 (18% normal) o 10 (18% sobre el 10%, Norma 07-2007)
  taxBasePercent: 100,
  invoiceDate: new Date().toISOString().slice(0, 10),
  dueDate: "",
  notes: "",
  applyRetentions: false,
  // Al encender las retenciones: ITBIS 100% e ISR 15% (se pueden cambiar)
  itbisRetentionRate: 100,
  isrRetentionRate: 15,
};

const emptyQuickProductForm = {
  productType: "product",
  name: "",
  description: "",
  category: "",
  unit: "unidad",
  costPrice: "",
  salePrice: "",
  trackStock: true,
  stock: "",
  minStock: "",
  showInCatalog: true,
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Celdas de producto + descripción para la factura impresa.
// En líneas manuales la descripción hace de nombre: no se repite.
const renderPrintItemCells = (name, description) => {
  const cleanDescription = String(description || "").trim();
  const itemName = String(name || "").trim() || cleanDescription || "-";
  const showDescription = cleanDescription && cleanDescription !== itemName;

  return `
    <td><div class="item-name">${escapeHtml(itemName)}</div></td>
    <td>${
      showDescription
        ? `<div class="item-desc">${escapeHtml(cleanDescription)}</div>`
        : `<span class="item-desc-empty">—</span>`
    }</td>
  `;
};

export default function Invoices() {
  const { t } = useTranslation();
  
  const { confirm } = useConfirm();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, tenant, setTenant } = useAuth();

  // Solo el usuario principal enciende o apaga el e-CF de la empresa
  const canToggleEcf = user?.role === "master";

  const invoiceColor = tenant?.primaryColor || "#00bfae";
  const invoiceLogo = tenant?.logoDataUrl || "";

  const [invoices, setInvoices] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  

  const [loading, setLoading] = useState(true);

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [quickProductModalOpen, setQuickProductModalOpen] = useState(false);
  const [savingQuickProduct, setSavingQuickProduct] = useState(false);
  const [quickProductForm, setQuickProductForm] = useState(
    emptyQuickProductForm
  );
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);

  const [newCustomer, setNewCustomer] = useState({
    name: "",
    rnc: "",
    phone: "",
    email: "",
    address: "",
  });

  const [customerEmails, setCustomerEmails] = useState(() => buildEmailState(null));
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [editingCustomerId, setEditingCustomerId] = useState(null);

  const [view, setView] = useState("list");
  const [activeTab, setActiveTab] = useState("edit");
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [editingInvoiceNumber, setEditingInvoiceNumber] = useState(null);

  const [form, setForm] = useState(emptyForm);
  // Tasa del dólar del BCRD (o del mercado si el BCRD no responde)
  const [usdRateInfo, setUsdRateInfo] = useState(null);
  const [loadingUsdRate, setLoadingUsdRate] = useState(false);
  const [usdRateFailed, setUsdRateFailed] = useState(false);
  const formRef = useRef(form);
  // Menú "Más" de la lista de facturas (historial de pagos y notas)
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef(null);

  useEffect(() => {
    if (!moreMenuOpen) return undefined;

    const closeOnOutside = (event) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) {
        setMoreMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMoreMenuOpen(false);
    };

    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [moreMenuOpen]);

  useEffect(() => {
    formRef.current = form;
  }, [form]);
  const [items, setItems] = useState([]);
  const [ecfRequestStatus, setEcfRequestStatus] = useState("not_requested");
  const [loadingEcfRequest, setLoadingEcfRequest] = useState(true);
  const [saving, setSaving] = useState(false);
  // Guardar un borrador no envía nada a la DGII; el aviso de carga lo distingue
  const [savingDraft, setSavingDraft] = useState(false);
  const [retryingEcfId, setRetryingEcfId] = useState(null);
  // Filtro de la lista por tipo de comprobante (E31, E32...)
  const [ecfTypeFilter, setEcfTypeFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [noteInvoice, setNoteInvoice] = useState(null);
  const [customTerms, setCustomTerms] = useState(false);
  const [customDaysText, setCustomDaysText] = useState("");
  const [selectedDraft, setSelectedDraft] = useState(null);
  const adminMenuRef = useRef(null);
  const actionsMenuRef = useRef(null);
  const customerSuggestionsRef = useRef(null);

  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [companyForm, setCompanyForm] = useState({
    businessName: "",
    email: "",
    address: "",
    rnc: "",
    phone: "",
  });

const isDO = isDominicanTenant(tenant);

const tenantPlan = String(tenant?.plan || "").toLowerCase();

const hasInventoryPlan = ["pyme", "empresarial", "pro", "enterprise"].includes(
  tenantPlan
);

const isStarterPlan = ["emprendedor", "starter"].includes(tenantPlan);

const isManualInvoiceItem = (item) =>
  !item.productId &&
  Boolean(String(item.productName || item.description || "").trim());

const canUseElectronicInvoicing =
  ecfRequestStatus === "active";

const electronicInvoicingActive =
  isDO &&
  canUseElectronicInvoicing &&
  form.electronicInvoicingEnabled === true;

// Solo se imprime como e-CF cuando la DGII ya tiene el número asignado
const shouldPrintElectronicInvoice = (invoice = {}) =>
  isDO &&
  invoice?.electronicInvoicingEnabled !== false &&
  Boolean(invoice?.eNcf);

// Factura emitida cuyo e-CF falló o quedó sin confirmar
const needsEcfRetry = (invoice = {}) =>
  isDO &&
  canUseElectronicInvoicing &&
  !["draft", "cancelled"].includes(invoice.status) &&
  ["Error", "Pendiente"].includes(invoice.electronicInvoiceStatus);

const money = new Intl.NumberFormat(isDO ? "es-DO" : "en-US", {
  style: "currency",
  currency: isDO ? "DOP" : "USD",
});

const usdMoney = new Intl.NumberFormat(isDO ? "es-DO" : "en-US", {
  style: "currency",
  currency: "USD",
});

// En RD cada factura puede estar en pesos o en dólares
const moneyFor = (currency) => (isDO && currency === "USD" ? usdMoney : money);
const formMoney = moneyFor(form.currency);

// En pantalla, las facturas en US$ muestran también los pesos (no en la impresa)
const formatMoney = createMoneyFormatter(isDO);

  // Las facturas para regímenes especiales (E44) van exentas de ITBIS
  const taxEnabled =
    tenant?.invoiceTaxEnabled !== false &&
    form.invoiceType !== "special_regime";
  const taxMode = tenant?.invoiceTaxMode || "global";
  const taxRate = getTaxRate(tenant);
  const taxLabel = getTaxLabel(tenant);

  // ITBIS sobre el 10% del monto: total x 0.018 en vez de x 0.18 (solo RD)
  const isReducedBase = (base) => isDO && Number(base) === 10;
  const formTaxFactor = isReducedBase(form.taxBasePercent) ? 0.1 : 1;
  const taxRateLabel = (base) =>
    isReducedBase(base) ? `${taxRate}% s/ 10%` : `${taxRate}%`;
  const usTaxBreakdown = {
  stateRate: Number(tenant?.usStateTaxRate || 0),
  countyRate: Number(tenant?.usCountyTaxRate || 0),
  cityRate: Number(tenant?.usCityTaxRate || 0),
};

const getTaxAmount = (rate, base = totals.subtotal) => {
  return Math.round((Number(base || 0) * (Number(rate || 0) / 100) + Number.EPSILON) * 100) / 100;
};

  const invoiceTypeLabels = {
  consumer_final: t("invoices.invoiceTypes.consumerFinalFiscal"),
  credit_fiscal: t("invoices.invoiceTypes.creditFiscal"),
  special_regime: "FACTURA PARA REGÍMENES ESPECIALES",
  government: "FACTURA GUBERNAMENTAL",
};

  const getTermsLabel = (terms) => {
    const days = getTermDays(terms);
    if (days === 0) return t("invoices.terms.immediate");
    if (days !== null) return t("invoices.terms.paymentDays", { days });
    return terms || "-";
  };

  // Cambiar el plazo o la fecha de factura recalcula el vencimiento
  const applyTermDays = (days) => {
    setForm((current) => ({
      ...current,
      terms: termsForDays(days),
      dueDate: addDaysToDate(current.invoiceDate, days),
    }));
  };

  const formTermDays = getTermDays(form.terms);
  const showCustomTerms =
    customTerms ||
    (formTermDays !== null && !TERM_DAY_OPTIONS.includes(formTermDays));

  const getInvoiceTypeLabel = (type) => {
  if (!isDO) return t("invoices.common.invoice").toUpperCase();

  return invoiceTypeLabels[type] || invoiceTypeLabels.consumer_final;
};

  

  const getTipoECFByInvoiceType = (invoiceType) => {
  return INVOICE_ECF_TYPES[invoiceType] || "32";
  };

 const getFiscalInvoiceNumber = (invoice) => {
  return (
    invoice?.eNcf ||
    invoice?.invoiceNumber ||
    t("invoices.common.pending")
  );
};

  const getFiscalInvoiceTitle = (invoiceType) =>
    ECF_INVOICE_TITLES[invoiceType] || ECF_INVOICE_TITLES.consumer_final;

  const getInvoiceQrTarget = (invoice) => {
    if (invoice?.dgiiQrUrl) return invoice.dgiiQrUrl;

    return `${window.location.origin}/public/invoice/${invoice.invoiceNumber}`;
  };

  const invoiceNumberPreview =
  editingInvoiceNumber ||
  `${isDO ? "FAC" : "INV"}-${Date.now().toString().slice(-8)}`;

  const filteredCustomers = customers.filter((customer) => {
    const search = form.customerName.toLowerCase().trim();

    if (!search) return true;

    return (
      customer.name?.toLowerCase().includes(search) ||
      customer.rnc?.toLowerCase().includes(search) ||
      customer.phone?.toLowerCase().includes(search)
    );
  });

  const totals = useMemo(() => {
  const subtotal = items.reduce((acc, item) => {
    const lineSubtotal = Math.max(
      Number(item.quantity || 0) * Number(item.price || 0) -
        Number(item.discount || 0),
      0
    );

    return acc + lineSubtotal;
  }, 0);

  const tax = items.reduce((acc, item) => {
    const lineSubtotal = Math.max(
      Number(item.quantity || 0) * Number(item.price || 0) -
        Number(item.discount || 0),
      0
    );

    const isTaxable =
      taxEnabled && (taxMode === "global" ? true : item.isTaxable !== false);

    return acc + (isTaxable ? lineSubtotal * (taxRate / 100) * formTaxFactor : 0);
  }, 0);

  const applyRetentions = form.applyRetentions === true;
  const itbisRetention = applyRetentions ? (tax * Number(form.itbisRetentionRate || 0)) / 100 : 0;
  const isrRetention = applyRetentions ? (subtotal * Number(form.isrRetentionRate || 0)) / 100 : 0;
  const totalRetentions = itbisRetention + isrRetention;

  const total =
    Math.round((subtotal + tax - totalRetentions + Number.EPSILON) * 100) / 100;

  const paid = form.status === "paid" ? total : Number(form.amountPaid || 0);
  const balance = total - paid;

  return {
    subtotal: Math.round((subtotal + Number.EPSILON) * 100) / 100,
    tax: Math.round((tax + Number.EPSILON) * 100) / 100,
    itbisRetention: Math.round((itbisRetention + Number.EPSILON) * 100) / 100,
    isrRetention: Math.round((isrRetention + Number.EPSILON) * 100) / 100,
    totalRetentions: Math.round((totalRetentions + Number.EPSILON) * 100) / 100,
    total,
    paid,
    balance: Math.round((balance + Number.EPSILON) * 100) / 100,
  };
}, [
  items,
  form.amountPaid,
  form.status,
  form.applyRetentions,
  form.itbisRetentionRate,
  form.isrRetentionRate,
  taxEnabled,
  taxMode,
  taxRate,
]);
  useEffect(() => {
  loadData();
}, []);

 const loadData = async () => {
  try {
    setLoading(true);

    const invoiceRes = await api.get("/invoices");

    setInvoices(
      Array.isArray(invoiceRes.data)
        ? invoiceRes.data
        : []
    );

    try {
      const productRes = await api.get(
        "/products/invoice-options?status=active&type=all"
      );

      setProducts(
        Array.isArray(productRes.data)
          ? productRes.data
          : []
      );
    } catch (error) {
      console.error(
        "Error cargando productos:",
        error
      );

      setProducts([]);
    }

    try {
      const customerRes = await api.get("/customers");

      setCustomers(
        Array.isArray(customerRes.data)
          ? customerRes.data
          : []
      );
    } catch (error) {
      console.error(
        "Error cargando clientes:",
        error
      );

      setCustomers([]);
    }

    // Consultar el estado de la solicitud e-CF
    try {
      setLoadingEcfRequest(true);

      const ecfRequestRes = await api.get(
        "/electronic-invoicing/request"
      );

      const requestStatus =
        ecfRequestRes.data?.request?.status ||
        "not_requested";

      const requestIsActive =
        requestStatus === "active";

      setEcfRequestStatus(requestStatus);

      setForm((prev) => ({
        ...prev,
        electronicInvoicingEnabled:
          requestIsActive &&
          tenant?.electronicInvoicingEnabled === true,
      }));
    } catch (error) {
      console.error(
        "Error consultando la solicitud e-CF:",
        error
      );

      setEcfRequestStatus("not_requested");

      setForm((prev) => ({
        ...prev,
        electronicInvoicingEnabled: false,
      }));
    } finally {
      setLoadingEcfRequest(false);
    }
  } catch (error) {
    console.error(
      "Error cargando facturas:",
      error
    );

    alert(
      error.response?.data?.message ||
        t("invoices.messages.loadError")
    );

    setInvoices([]);
  } finally {
    setLoading(false);
  }
};

  useEffect(() => {
  if (searchParams.get("nueva") === "1") {
    resetInvoiceForm();
    setView("create");
  }
}, [searchParams]);

  useEffect(() => {
    if (tenant) {
      setCompanyForm({
        businessName: tenant.businessName || "",
        email: tenant.email || "",
        address: tenant.address || "",
        rnc: tenant.rnc || "",
        phone: tenant.phone || "",
      });
    }
  }, [tenant]);

  const resetInvoiceForm = () => {
    setCustomTerms(false);
    setCustomDaysText("");
    setForm({
      ...emptyForm,
      dueDate: addDaysToDate(
        emptyForm.invoiceDate,
        getTermDays(emptyForm.terms)
      ),
      notes: tenant?.defaultInvoiceNotes || "",
      electronicInvoicingEnabled:
        canUseElectronicInvoicing &&
        tenant?.electronicInvoicingEnabled === true,
    });

  setItems([]);
  setEditingInvoiceId(null);
  setEditingInvoiceNumber(null);
  setActiveTab("edit");
  setActionsOpen(false);
  setAdminMenuOpen(false);
};

  useEffect(() => {
  const handleClickOutside = (event) => {
    if (
      customerSuggestionsRef.current &&
      !customerSuggestionsRef.current.contains(event.target)
    ) {
      setShowCustomerSuggestions(false);
    }
    if (
      adminMenuRef.current &&
      !adminMenuRef.current.contains(event.target)
    ) {
      setAdminMenuOpen(false);
    }

    if (
      actionsMenuRef.current &&
      !actionsMenuRef.current.contains(event.target)
    ) {
      setActionsOpen(false);
    }
  };

  document.addEventListener("mousedown", handleClickOutside);

  return () => {
    document.removeEventListener("mousedown", handleClickOutside);
  };
}, []);

 const toggleElectronicInvoicingPreference = async () => {
  if (loadingEcfRequest) {
    return;
  }

  if (!canUseElectronicInvoicing) {
    alert(
      "El switch e-CF estará disponible cuando tu solicitud de facturación electrónica sea aceptada."
    );
    return;
  }

  if (!canToggleEcf) {
    alert(
      "Solo el usuario principal de la empresa puede activar o desactivar la facturación electrónica."
    );
    return;
  }

  const previousValue =
    form.electronicInvoicingEnabled === true;

  const nextValue = !previousValue;

  // Apagar el e-CF requiere aceptar la responsabilidad ante la DGII;
  // el backend lo exige y lo deja en el historial de actividad
  // El texto lo da el backend, que guarda esa misma versión en el historial
  let noticeVersion = null;

  if (!nextValue) {
    let notice;

    try {
      const { data } = await api.get("/auth/ecf-disable-notice");
      notice = data;
    } catch (error) {
      alert(
        error.response?.data?.message ||
          "No se pudo cargar el aviso para desactivar la facturación electrónica."
      );
      return;
    }

    const accepted = await confirm({
      title: notice.title,
      message: notice.message,
      confirmText: notice.confirmText,
      cancelText: notice.cancelText,
      variant: "danger",
    });

    if (!accepted) return;

    noticeVersion = notice.version;
  }

  setForm((prev) => ({
    ...prev,
    electronicInvoicingEnabled: nextValue,
  }));

  try {
    const { data } = await api.patch("/auth/tenant", {
      businessName: tenant?.businessName || "",
      email: tenant?.email || "",
      address: tenant?.address || "",
      rnc: tenant?.rnc || "",
      phone: tenant?.phone || "",
      primaryColor:
        tenant?.primaryColor || "#6d4aff",
      invoicePrefix:
        tenant?.invoicePrefix || "FAC",
      invoiceTaxEnabled:
        tenant?.invoiceTaxEnabled !== false,
      invoiceTaxMode:
        tenant?.invoiceTaxMode || "global",
      invoiceTaxRate: Number(
        tenant?.invoiceTaxRate ?? 18
      ),
      country: tenant?.country || "DO",
      electronicInvoicingEnabled: nextValue,
      ecfDisableAccepted: !nextValue,
      ecfDisableNoticeVersion: noticeVersion,
      usStateTaxRate: Number(
        tenant?.usStateTaxRate || 0
      ),
      usCountyTaxRate: Number(
        tenant?.usCountyTaxRate || 0
      ),
      usCityTaxRate: Number(
        tenant?.usCityTaxRate || 0
      ),
      invoiceNextNumber:
        tenant?.invoiceNextNumber || 1,
      invoiceDigits:
        tenant?.invoiceDigits || 6,
    });

    setTenant(data.tenant);
  } catch (error) {
    setForm((prev) => ({
      ...prev,
      electronicInvoicingEnabled: previousValue,
    }));

    alert(
      error.response?.data?.message ||
        "No se pudo guardar la preferencia de facturación electrónica."
    );
  }
};

const openQuickProductModal = () => {
  setQuickProductForm(emptyQuickProductForm);
  setQuickProductModalOpen(true);
};

const closeQuickProductModal = () => {
  if (savingQuickProduct) return;

  setQuickProductModalOpen(false);
  setQuickProductForm(emptyQuickProductForm);
};

const changeQuickProductType = (productType) => {
  const isService = productType === "service";

  setQuickProductForm((previousForm) => ({
    ...previousForm,
    productType,
    trackStock: !isService,
    unit: isService ? "servicio" : "unidad",
    stock: "",
    minStock: "",
    showInCatalog: !isService,
  }));
};

const handleQuickProductChange = (event) => {
  const { name, value, type, checked } = event.target;

  setQuickProductForm((previousForm) => ({
    ...previousForm,
    [name]: type === "checkbox" ? checked : value,
  }));
};

const saveQuickProduct = async (event) => {
  event.preventDefault();

  if (!quickProductForm.name.trim()) {
    alert("Escribe el nombre del producto o servicio.");
    return;
  }

  if (Number(quickProductForm.costPrice || 0) < 0) {
    alert("El precio de costo no puede ser negativo.");
    return;
  }

  if (Number(quickProductForm.salePrice || 0) < 0) {
    alert("El precio de venta no puede ser negativo.");
    return;
  }

  const isService = quickProductForm.productType === "service";

  const controlsStock =
    !isService && quickProductForm.trackStock === true;

  try {
    setSavingQuickProduct(true);

    const payload = {
      name: quickProductForm.name.trim(),
      description: quickProductForm.description.trim(),
      category: quickProductForm.category.trim(),
      unit: isService
        ? "servicio"
        : quickProductForm.unit || "unidad",
      productType: quickProductForm.productType,
      trackStock: controlsStock,
      costPrice: Number(quickProductForm.costPrice || 0),
      salePrice: Number(quickProductForm.salePrice || 0),
      stock: controlsStock
        ? Number(quickProductForm.stock || 0)
        : 0,
      minStock: controlsStock
        ? Number(quickProductForm.minStock || 0)
        : 0,
      showInCatalog: false,
    };

    const { data } = await api.post(
      "/products/from-invoice",
      payload
    );

    const createdProduct = data.product;

    setProducts((currentProducts) => [
      createdProduct,
      ...currentProducts,
    ]);

    setItems((currentItems) => [
      ...currentItems,
      {
        productId: createdProduct.id,
        productName: createdProduct.name,
        description: createdProduct.description || "",
        quantity: 1,
        unit: createdProduct.unit || "unidad",
        price: priceForInvoice(createdProduct.salePrice),
        discount: 0,
        isTaxable: tenant?.invoiceTaxEnabled !== false,
        taxRate: Number(tenant?.invoiceTaxRate || 18),
      },
    ]);

    setQuickProductModalOpen(false);
    setQuickProductForm(emptyQuickProductForm);

    alert(
      isService
        ? "Servicio guardado y agregado a la factura."
        : "Producto guardado y agregado a la factura."
    );
  } catch (error) {
    alert(
      error.response?.data?.message ||
        "No se pudo guardar el producto o servicio."
    );
  } finally {
    setSavingQuickProduct(false);
  }
};

  // Los precios del inventario están en pesos; en una factura en US$ se
  // convierten con la tasa de la factura
  const convertPesos = (pesos, currency, exchangeRate) => {
    const amount = Number(pesos || 0);
    const rate = Number(exchangeRate);

    return currency === "USD" && rate > 0
      ? Math.round((amount / rate) * 100) / 100
      : amount;
  };

  const priceForInvoice = (pesos) =>
    convertPesos(pesos, form.currency, form.exchangeRate);

  // Al cambiar moneda o tasa se recalculan las líneas de inventario cuyo
  // precio no se editó a mano
  const changeInvoiceCurrency = (currency, exchangeRate, base = form) => {
    setItems((currentItems) =>
      currentItems.map((item) => {
        const product = item.productId
          ? products.find((p) => String(p.id) === String(item.productId))
          : null;

        if (!product) return item;

        const pesos = product.salePrice || product.price;
        const previous = convertPesos(pesos, base.currency, base.exchangeRate);

        if (Math.abs(Number(item.price || 0) - previous) > 0.005) return item;

        return { ...item, price: convertPesos(pesos, currency, exchangeRate) };
      })
    );

    setForm({ ...base, currency, exchangeRate });
  };

  const fetchUsdRate = async () => {
    try {
      setLoadingUsdRate(true);
      setUsdRateFailed(false);
      const { data } = await api.get("/exchange-rates/usd");
      setUsdRateInfo(data);
      return data;
    } catch {
      setUsdRateInfo(null);
      setUsdRateFailed(true);
      return null;
    } finally {
      setLoadingUsdRate(false);
    }
  };

  const selectInvoiceCurrency = async (currency) => {
    if (currency !== "USD" || form.exchangeRate) {
      changeInvoiceCurrency(currency, currency === "USD" ? form.exchangeRate : "");
      return;
    }

    // Tasa ya consultada en esta pantalla
    if (usdRateInfo?.rate) {
      changeInvoiceCurrency("USD", String(usdRateInfo.rate));
      return;
    }

    changeInvoiceCurrency("USD", "");

    const info = await fetchUsdRate();
    const current = formRef.current;

    // Solo si la factura sigue en US$ y nadie escribió una tasa mientras tanto
    if (info?.rate && current.currency === "USD" && !current.exchangeRate) {
      changeInvoiceCurrency("USD", String(info.rate), current);
    }
  };

  const addLine = () => {
    setItems([
      ...items,
      {
        productId: "",
        productName: "",
        description: "",
        quantity: 1,
        unit: "UND",
        price: 0,
        discount: 0,
        isTaxable: tenant?.invoiceTaxEnabled !== false,
        taxRate: Number(tenant?.invoiceTaxRate || 18),
      },
    ]);
  };

  const updateItem = (index, field, value) => {
    const copy = [...items];

    if (field === "productId") {
      const product = products.find((p) => String(p.id) === String(value));

      copy[index] = {
        ...copy[index],
        productId: product?.id || "",
        productName: product?.name || "",
        description: product?.description || "",
        quantity: 1,
        unit: product?.unit || "UND",
        price: priceForInvoice(product?.salePrice || product?.price),
        discount: 0,
        isTaxable: tenant?.invoiceTaxEnabled !== false,
        taxRate: Number(tenant?.invoiceTaxRate || 18),
      };
    } else {
      copy[index][field] = value;
    }

    setItems(copy);
  };

  const removeItem = (index) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const resetCustomerForm = () => {
  setNewCustomer({
    name: "",
    rnc: "",
    phone: "",
    email: "",
    address: "",
  });

  setCustomerEmails(buildEmailState(null));
  setEditingCustomerId(null);
};

const closeCustomerModal = () => {
  resetCustomerForm();
  setCustomerModalOpen(false);
};

const openNewCustomerModal = () => {
  resetCustomerForm();
  setCustomerModalOpen(true);
};


const openEditCustomerModal = () => {
  if (!selectedCustomerId) {
    alert("Selecciona un cliente para editar.");
    return;
  }

  const customer = customers.find(
    (item) =>
      String(item.id) ===
      String(selectedCustomerId)
  );

  if (!customer) {
    alert("No se encontró el cliente seleccionado.");
    return;
  }

  setEditingCustomerId(customer.id);

  setNewCustomer({
    name: customer.name || "",
    rnc: customer.rnc || "",
    phone: customer.phone || "",
    email: customer.email || "",
    address: customer.address || "",
  });

  setCustomerEmails(buildEmailState(customer));
  setCustomerModalOpen(true);
};

// Solo se vincula al perfil si el nombre sigue siendo el del cliente elegido
const getLinkedCustomerId = () => {
  const customer = customers.find(
    (item) => String(item.id) === String(selectedCustomerId)
  );

  return customer && customer.name === form.customerName ? customer.id : null;
};

const selectCustomer = (customerId) => {
  if (customerId === "new") {
    setSelectedCustomerId("");
    openNewCustomerModal();
    return;
  }

  const customer = customers.find(
    (item) =>
      String(item.id) === String(customerId)
  );

  if (!customer) return;

  setSelectedCustomerId(customer.id);

  setForm((currentForm) => ({
    ...currentForm,
    customerName: customer.name || "",
    customerRnc: customer.rnc || "",
    customerPhone: customer.phone || "",
    customerEmail: customer.email || "",
  }));
};

const saveCustomer = async () => {
  if (!newCustomer.name.trim()) {
    alert(
      t("invoices.fields.customerNameRequired")
    );
    return;
  }

  const { email, emails, invalid } = toEmailPayload(customerEmails);

  if (invalid) {
    alert(t("customers.messages.invalidEmail", { email: invalid }));
    return;
  }

  try {
    const payload = {
      name: newCustomer.name.trim(),
      rnc: newCustomer.rnc.trim(),
      phone: newCustomer.phone.trim(),
      email,
      emails,
      address: newCustomer.address.trim(),
    };

    const response = editingCustomerId
      ? await api.put(
          `/customers/${editingCustomerId}`,
          payload
        )
      : await api.post(
          "/customers",
          payload
        );

    const savedCustomer =
      response.data?.customer;

    await loadData();

    if (savedCustomer) {
      setSelectedCustomerId(
        savedCustomer.id
      );

      setForm((currentForm) => ({
        ...currentForm,
        customerName:
          savedCustomer.name || "",
        customerRnc:
          savedCustomer.rnc || "",
        customerPhone:
          savedCustomer.phone || "",
        customerEmail:
          savedCustomer.email || "",
      }));
    }

    closeCustomerModal();
  } catch (error) {
    alert(
      error.response?.data?.message ||
        (editingCustomerId
          ? "No se pudo actualizar el cliente."
          : t(
              "invoices.messages.createCustomerError"
            ))
    );
  }
};

  const hasStockError = items.some((item) => {
    const product = products.find((p) => String(p.id) === String(item.productId));
    if (!product) return false;

    const isService =
      product.productType === "service" || product.trackStock === false;

    if (isService) return false;

    return Number(item.quantity || 0) > Number(product.stock || 0);
  });

  const saveInvoice = async (status = "issued") => {
    if (!form.customerName.trim()) {
      alert(t("invoices.messages.customerRequired"));
      return;
    }

    if (electronicInvoicingActive && form.invoiceType === "credit_fiscal" && !form.customerRnc.trim()) {
      alert(t("invoices.messages.creditFiscalRncRequired"));
      return;
    }

    if (
      isDO &&
      electronicInvoicingActive &&
      form.currency === "USD" &&
      !(Number(form.exchangeRate) > 0)
    ) {
      alert("La factura está en dólares: escribe la tasa de cambio (pesos por cada dólar) para poder enviarla a la DGII.");
      return;
    }

    if (
      electronicInvoicingActive &&
      ["special_regime", "government"].includes(form.invoiceType) &&
      !form.customerRnc.trim()
    ) {
      alert(
        form.invoiceType === "government"
          ? "Para emitir una factura gubernamental debes agregar el RNC de la institución."
          : "Para emitir una factura para regímenes especiales debes agregar el RNC del cliente."
      );
      return;
    }

    const cleanItems = items
      .filter((item) => (item.productId || item.productName || item.description) && Number(item.quantity) > 0)
      .map((item) => ({
        productId: item.productId,
        productName: item.productName || item.description || "",
        quantity: Number(item.quantity),
        price: Number(item.price),
        discount: Number(item.discount || 0),
        description: item.description || "",
        isTaxable: item.isTaxable !== false,
      }));

    if (!cleanItems.length) {
      alert(t("invoices.messages.itemsRequired"));
      return;
    }

    if (status !== "draft" && hasStockError) {
      alert(t("invoices.messages.stockError"));
      return;
    }

    try {
      setSaving(true);
      setSavingDraft(status === "draft");

        if (status !== "draft") {
          setPreviewModalOpen(false);
      }

      if (editingInvoiceId) {
        await api.put(`/invoices/${editingInvoiceId}/draft`, {
          customerId: getLinkedCustomerId(),
          customerName: form.customerName,
          customerRnc: form.customerRnc,
          customerPhone: form.customerPhone,
          customerEmail: form.customerEmail,
          invoiceType: form.invoiceType,
          currency: form.currency,
          exchangeRate: form.currency === "USD" ? Number(form.exchangeRate) || null : null,
          electronicInvoicingEnabled: electronicInvoicingActive,
          applyRetentions: form.applyRetentions === true,
          itbisRetentionRate: Number(form.itbisRetentionRate || 0),
          isrRetentionRate: Number(form.isrRetentionRate || 0),
          invoiceDate: form.invoiceDate || null,
          dueDate: form.dueDate || null,
          terms: form.terms,
          paymentMethod: form.paymentMethod || null,
          taxBasePercent: isDO ? Number(form.taxBasePercent) || 100 : 100,
          notes: form.notes,
          items: cleanItems,
        });

        if (status !== "draft") {
          await issueDraftAndEmitEcf(
            editingInvoiceId,
            status === "paid" ? totals.total : Number(form.amountPaid || 0)
          );
        }
      } else {
       const { data } = await api.post("/invoices", {
          customerId: getLinkedCustomerId(),
          customerName: form.customerName,
          customerRnc: form.customerRnc,
          customerPhone: form.customerPhone,
          customerEmail: form.customerEmail,
          invoiceType: form.invoiceType,
          currency: form.currency,
          exchangeRate: form.currency === "USD" ? Number(form.exchangeRate) || null : null,
          electronicInvoicingEnabled: electronicInvoicingActive,
          applyRetentions: form.applyRetentions === true,
          itbisRetentionRate: Number(form.itbisRetentionRate || 0),
          isrRetentionRate: Number(form.isrRetentionRate || 0),
          invoiceDate: form.invoiceDate || null,
          dueDate: form.dueDate || null,
          terms: form.terms,
          paymentMethod: form.paymentMethod || null,
          taxBasePercent: isDO ? Number(form.taxBasePercent) || 100 : 100,
          notes: form.notes,
          status,
          amountPaid:
            status === "paid" ? totals.total : Number(form.amountPaid || 0),
          items: cleanItems,
        });

        if (status !== "draft") {
          const invoiceWithItems = {
            ...data.invoice,
            electronicInvoicingEnabled: data.requiresEcf === true,
            items: cleanItems.map((item) => {
              const product = products.find(
                (p) => String(p.id) === String(item.productId)
              );

              return {
                ...item,
                product,
                unitPrice: item.price,
              };
            }),
          };

          // El backend decide si lleva e-CF (requiresEcf) según el estado de la empresa
          if (data.requiresEcf === true) {
            // La factura ya quedó guardada: si el e-CF falla no se debe
            // volver a enviar el formulario (crearía una factura duplicada)
            try {
              const fiscalInvoice = await emitElectronicInvoice(invoiceWithItems, true);
              handlePrintInvoice(fiscalInvoice);
            } catch (ecfError) {
              alert(
                `La factura ${data.invoice.invoiceNumber} se guardó, pero el e-CF no se emitió:\n\n${
                  ecfError.response?.data?.message || ecfError.message
                }\n\nPuedes reintentarlo desde la lista de facturas con el botón "Emitir e-CF".`
              );
            }
          } else {
            handlePrintInvoice({
              ...invoiceWithItems,
              electronicInvoicingEnabled: false,
            });
          }

        }
      }

      await loadData();
      resetInvoiceForm();
      setView("create");
      addLine();
    } catch (error) {
      alert(error.response?.data?.message || t("invoices.messages.saveError"));
    } finally {
      setSaving(false);
    }
  };

  // Una factura ya enviada a la DGII solo se corrige con nota de crédito
  const canHaveFiscalNotes = (invoice) =>
    Boolean(invoice?.eNcf) && !needsEcfRetry(invoice) && invoice.status !== "draft";

  const cancelInvoice = async (invoice) => {
    if (canHaveFiscalNotes(invoice)) {
      setNoteInvoice(invoice);
      return;
    }

    const ok = await confirm({
      title: t("invoices.confirm.cancelTitle"),
      message: t("invoices.confirm.cancelMessage", { number: getFiscalNumber(invoice) }),
      confirmText: t("invoices.actions.cancelInvoice"),
      variant: "danger",
    });

    if (!ok) return;

    try {
      await api.patch(`/invoices/${invoice.id}/cancel`);
      await loadData();
    } catch (error) {
      alert(error.response?.data?.message || t("invoices.messages.cancelError"));
    }
  };

  const loadDraft = (invoice) => {
    setCustomTerms(false);
    setCustomDaysText("");
    setActiveTab("edit");
    setEditingInvoiceId(invoice.id);
    setEditingInvoiceNumber(invoice.invoiceNumber);
    setSelectedCustomerId(invoice.customerId || "");

    setForm({
      ...emptyForm,
      customerName: invoice.customerName || "",
      customerRnc: invoice.customerRnc || "",
      customerPhone: invoice.customerPhone || "",
      customerEmail: invoice.customerEmail || "",
      invoiceType: invoice.invoiceType || "consumer_final",
      electronicInvoicingEnabled:
        canUseElectronicInvoicing && tenant?.electronicInvoicingEnabled === true,
      amountPaid: invoice.amountPaid || "",
      invoiceDate: invoice.invoiceDate || new Date().toISOString().slice(0, 10),
      dueDate: invoice.dueDate || "",
      terms: invoice.terms || "payment_30_days",
      paymentMethod: invoice.paymentMethod || "",
      currency: invoice.currency || "DOP",
      exchangeRate: invoice.exchangeRate ? String(Number(invoice.exchangeRate)) : "",
      taxBasePercent: Number(invoice.taxBasePercent) === 10 ? 10 : 100,
      notes: invoice.notes || "",
      applyRetentions: invoice.applyRetentions === true,
      // Facturas anteriores guardan 0: si tenían retención eran 100% y 15%
      ...retentionRatesOf(invoice),
    });

    setItems(
      (invoice.items || []).map((item) => ({
        productId: item.productId || "",
        productName: item.productName || item.product?.name || item.description || "",
        description: item.description || "",
        quantity: item.quantity,
        price: Number(item.unitPrice ?? item.price ?? 0),
        discount: item.discount || 0,
        unit: item.unit || "UND",
        isTaxable: item.isTaxable !== false,
        taxRate: Number(item.taxRate || tenant?.invoiceTaxRate || 18),
      }))
    );
  };

  const deleteDraft = async (invoice) => {
    const ok = await confirm({
      title: t("invoices.confirm.deleteDraftTitle"),
      message: t("invoices.confirm.deleteDraftMessage"),
      confirmText: t("invoices.actions.delete"),
      variant: "danger",
    });

    if (!ok) return;

    try {
      await api.delete(`/invoices/${invoice.id}`);
      await loadData();

      if (editingInvoiceId === invoice.id) {
        resetInvoiceForm();
      }
    } catch (error) {
      alert(error.response?.data?.message || t("invoices.messages.deleteDraftError"));
    }
  };

  const issueDraft = async (invoice) => {
    // Avisa cuando la empresa puede emitir e-CF pero tiene el switch apagado
    const ecfSwitchOff =
      isDO && canUseElectronicInvoicing && tenant?.electronicInvoicingEnabled !== true;

    const ok = await confirm({
      title: t("invoices.confirm.issueTitle"),
      message: [
        t("invoices.confirm.issueMessage", { number: invoice.invoiceNumber }),
        ecfSwitchOff && t("invoices.confirm.issueWithoutEcf"),
      ]
        .filter(Boolean)
        .join(" "),
      confirmText: t("invoices.actions.issue"),
      variant: "success",
    });

    if (!ok) return;

    try {
      await issueDraftAndEmitEcf(invoice.id, 0);
    } catch (error) {
      alert(error.response?.data?.message || t("invoices.messages.issueDraftError"));
      return;
    }

    await loadData();

    if (editingInvoiceId === invoice.id) {
      resetInvoiceForm();
      setView("list");
    }
  };

  // Emite el borrador y, si la empresa factura electrónicamente, pide su
  // e-NCF a la DGII. El backend indica si hace falta (requiresEcf).
  // Si el e-CF falla, la factura queda emitida con "Emitir e-CF" en la lista.
  const issueDraftAndEmitEcf = async (invoiceId, amountPaid) => {
    const { data } = await api.patch(`/invoices/${invoiceId}/issue`, {
      amountPaid,
    });

    if (!data.requiresEcf) return data.invoice;

    try {
      const { data: ecfData } = await api.post(
        `/electronic-invoices/invoice/${invoiceId}/emit`
      );

      handlePrintInvoice(ecfData.invoice);
      return ecfData.invoice;
    } catch (ecfError) {
      alert(
        `La factura ${data.invoice?.invoiceNumber || ""} se emitió, pero el e-CF no se envió a la DGII:\n\n${
          ecfError.response?.data?.message || ecfError.message
        }\n\nPuedes reintentarlo desde la lista de facturas con el botón "Emitir e-CF".`
      );
      return data.invoice;
    }
  };

  const getInvoiceLineValues = (item) => {
    const quantity = Number(item.quantity || 0);
    const price = Number(item.unitPrice || item.price || 0);
    const discount = Number(item.discount || 0);

    const lineSubtotal = Math.max(quantity * price - discount, 0);

    // Una factura guardada ya trae su ITBIS; se usa tal cual
    const savedTax =
      item.tax !== undefined && item.tax !== null ? Number(item.tax) : null;

    const isTaxable =
      savedTax !== null
        ? savedTax > 0
        : taxEnabled && (taxMode === "global" ? true : item.isTaxable !== false);

    const lineTax =
      savedTax !== null ? savedTax : isTaxable ? lineSubtotal * (taxRate / 100) * formTaxFactor : 0;
    const lineTotal = lineSubtotal + lineTax;

    return {
      quantity,
      price,
      discount,
      lineSubtotal,
      isTaxable,
      lineTax,
      lineTotal,
    };
  };

const buildInvoiceQrValue = (invoice) => {
  return getInvoiceQrTarget(invoice);
};

const emitElectronicInvoice = async (invoice, requiredByBackend = false) => {
  if (!requiredByBackend && !electronicInvoicingActive) {
    return {
      ...invoice,
      electronicInvoicingEnabled: false,
    };
  }

  if (!isDO) {
    return invoice;
  }

  const tipoeCF = getTipoECFByInvoiceType(invoice.invoiceType);

  const { data } = await api.post(
    `/electronic-invoices/invoice/${invoice.id}/emit`
  );

  return {
    ...invoice,
    eNcf:
      data.invoice?.eNcf ||
      data.electronicInvoice?.eNcf ||
      invoice.eNcf,
    tipoeCF,
    dgiiQrUrl:
      data.invoice?.dgiiQrUrl ||
      data.electronicInvoice?.qrUrl ||
      invoice.dgiiQrUrl,
    electronicInvoiceStatus:
      data.invoice?.electronicInvoiceStatus ||
      data.electronicInvoice?.status ||
      "Enviado",
    securityCode:
      data.invoice?.securityCode ||
      data.electronicInvoice?.securityCode ||
      invoice.securityCode,
    signedDate:
      data.invoice?.signedDate ||
      data.electronicInvoice?.signedDate ||
      invoice.signedDate,
    sequenceExpirationDate:
      data.invoice?.sequenceExpirationDate ||
      invoice.sequenceExpirationDate,
  };
};

// Fecha YYYY-MM-DD de la secuencia en formato DD-MM-YYYY
const formatSequenceExpiration = (value) => {
  const [year, month, day] = String(value || "").split("-");
  return year && month && day ? `${day}-${month}-${year}` : "";
};

const printHtml = (html, documentNumber) =>
  downloadHtmlAsPdf(html, documentNumber);

  const handlePrintInvoice = async (invoice) => {
    const money = moneyFor(invoice.currency);
    const invoiceItems = invoice.items || [];
    const invoiceElectronic = shouldPrintElectronicInvoice(invoice);
    const qrDataUrl = await QRCode.toDataURL(
      buildInvoiceQrValue(invoice),
      {
        width: 170,
        margin: 1,
        color: {
          dark: "#111827",
          light: "#ffffff",
        },
      }
    );

    const html = `
      <html>
        <head>
          <title>${getFiscalInvoiceNumber(invoice)}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 26px 40px; color: #111827; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid ${invoiceColor}; padding-bottom: 14px; margin-bottom: 18px; }
            h1 {
              margin: 0;
              color: ${invoiceColor};
              font-size: 27px;
              line-height: 1.15;
              font-weight: 700;
            }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th, td { border-bottom: 1px solid #e5e7eb; padding: 12px; text-align: left; font-size: 14px; }
            th { background: #f8fafc; }
            td { vertical-align: top; }
            th.col-product { width: 22%; }
            th.col-desc { width: 30%; }
            .item-name { font-weight: 600; overflow-wrap: break-word; }
            .item-desc { color: #475569; font-size: 12px; line-height: 1.5; white-space: pre-line; overflow-wrap: break-word; }
            .item-desc-empty { color: #cbd5e1; }
            .item-discount { display: block; margin-top: 3px; color: #64748b; font-size: 10px; }
            .box { background: #f8fafc; padding: 12px 16px; border-radius: 10px; margin-bottom: 14px; }
            .invoice-footer {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 28px;
              margin-top: 14px;
              break-inside: avoid;
              page-break-inside: avoid;
            }

            .notes-box {
              flex: 1;
              min-width: 0;
              max-width: 360px;
              min-height: 0;
              white-space: pre-wrap;
              overflow-wrap: anywhere;
              word-break: break-word;
              font-size: 12px;
              line-height: 1.35;
            }

            .totals {
              width: 280px;
              margin-top: 0;
              margin-left: 0;
              flex-shrink: 0;
            }
            .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
            .total { font-size: 20px; font-weight: bold; border-top: 2px solid #111827; margin-top: 10px; padding-top: 12px; }
            .qr-section {
              width: 100%;
              margin-top: 14px;
              text-align: center;
              break-inside: avoid;
              page-break-inside: avoid;
            }

            .qr-section img {
              display: block;
              width: 110px;
              height: 110px;
              margin: 0 auto;
              object-fit: contain;
            }

            .qr-section p {
              margin: 4px 0 0;
              font-size: 10px;
              color: #64748b;
            }
          </style>
        </head>

        <body>
          <div class="header">
            <div>
              ${
                invoiceLogo
                  ? `<img src="${invoiceLogo}" style="max-width:120px; max-height:80px; object-fit:contain; margin-bottom:12px;" />`
                  : ""
              }
              <h1>${invoiceElectronic ? getFiscalInvoiceTitle(invoice.invoiceType) : t("invoices.preview.invoiceTitle")}</h1>

                ${
                  invoiceElectronic
                    ? `<p><strong>e-NCF:</strong> ${getFiscalInvoiceNumber(invoice)}</p>`
                    : ""
                }

                ${
                  invoiceElectronic &&
                  invoice.invoiceType !== "consumer_final" &&
                  invoice.sequenceExpirationDate
                    ? `<p><strong>Fecha de vencimiento de la secuencia:</strong> ${formatSequenceExpiration(invoice.sequenceExpirationDate)}</p>`
                    : ""
                }
            </div>

            <div>
              <strong>${tenant?.businessName || t("invoices.company.myCompany")}</strong><br/>
              ${tenant?.address || ""}<br/>
              ${isDO ? `${t("invoices.preview.rncId")}: ${tenant?.rnc || "-" }<br/>` : ""}
              ${tenant?.email || ""}<br/>
              ${tenant?.phone || ""}
            </div>
          </div>

          <div class="box">
            <strong>${t("invoices.fields.customer")}:</strong> ${invoice.customerName || "-"}<br/>
            ${isDO ? `<strong>${t("invoices.preview.rncId")}:</strong> ${invoice.customerRnc || "-"}<br/>` : ""}
            <strong>${t("invoices.fields.phone")}:</strong> ${invoice.customerPhone || "-"}<br/>
            <strong>${t("invoices.fields.emailShort")}:</strong> ${invoice.customerEmail || "-"}<br/><br/>

            <strong>${t("invoices.fields.invoiceDate")}:</strong> ${invoice.invoiceDate || "-"}<br/>
            <strong>${t("invoices.fields.dueDate")}:</strong> ${invoice.dueDate || "-"}<br/>
            <strong>${t("invoices.fields.terms")}:</strong> ${getTermsLabel(invoice.terms)}
            ${PAYMENT_METHOD_LABELS[invoice.paymentMethod] ? `<br/><strong>Método de pago:</strong> ${PAYMENT_METHOD_LABELS[invoice.paymentMethod]}` : ""}
             
          </div>

          <table>
            <thead>
              <tr>
                <th class="col-product">${t("invoices.print.productService")}</th>
                <th class="col-desc">${t("invoices.items.description")}</th>
                <th>${t("invoices.items.quantity")}</th>
                <th>${t("invoices.items.price")}</th>
                <th>${t("invoices.fields.subtotal")}</th>
               ${taxMode === "line" ? `<th>${taxLabel}</th>` : ""}
                <th>${t("invoices.fields.total")}</th>
              </tr>
            </thead>

            <tbody>
              ${
                invoiceItems.length
                 
                  ? invoiceItems
                      .map((item) => {
                        const values = getInvoiceLineValues(item);

                        return `
                          <tr>
                            ${renderPrintItemCells(item.productName || item.product?.name, item.description)}
                            <td>${values.quantity}</td>
                            <td>
                              ${money.format(values.price)}
                              ${
                                values.discount > 0
                                  ? `<span class="item-discount">${escapeHtml(t("invoices.items.discount"))} ${money.format(values.discount)}</span>`
                                  : ""
                              }
                            </td>
                            <td>${money.format(values.lineSubtotal)}</td>
                            ${
                              taxMode === "line"
                                ? `<td>${values.isTaxable ? money.format(values.lineTax) : "-"}</td>`
                                : ""
                            }
                            <td>${money.format(values.lineTotal)}</td>
                          </tr>
                        `;
                      })
                      .join("")
                  : `
                    <tr>
                      <td colspan="${taxMode === "line" ? 7 : 6}">
                        ${t("invoices.print.emptyInvoiceItems")}
                      </td>
                    </tr>
                  `
              }
            </tbody>
          </table>

<div class="invoice-footer">

  <div class="notes-box">
    ${
      invoice.notes
        ? `<strong>Notas:</strong><br/><br/>${invoice.notes}`
        : ""
    }
  </div>

  <div class="totals">
  <div><span>${t("invoices.fields.subtotal")}</span><strong>${money.format(Number(invoice.subtotal || 0))}</strong></div>

  ${
    isDO
      ? `<div><span>${taxLabel} (${taxRateLabel(invoice.taxBasePercent)})</span><strong>${money.format(Number(invoice.tax || 0))}</strong></div>`
      : `
        <div><span>State Tax (${usTaxBreakdown.stateRate}%)</span><strong>${money.format(getTaxAmount(usTaxBreakdown.stateRate, Number(invoice.subtotal || 0)))}</strong></div>
        <div><span>County Tax (${usTaxBreakdown.countyRate}%)</span><strong>${money.format(getTaxAmount(usTaxBreakdown.countyRate, Number(invoice.subtotal || 0)))}</strong></div>
        <div><span>City Tax (${usTaxBreakdown.cityRate}%)</span><strong>${money.format(getTaxAmount(usTaxBreakdown.cityRate, Number(invoice.subtotal || 0)))}</strong></div>
        <div><span>Total Taxes (${taxRate}%)</span><strong>${money.format(Number(invoice.tax || 0))}</strong></div>
      `
  }

  ${
    Number(invoice.totalRetentions || 0) > 0
      ? `
        ${Number(invoice.itbisRetention || 0) > 0 ? `<div><span>ITBIS retenido ${retentionRatesOf(invoice).itbisRetentionRate}%</span><strong>- ${money.format(Number(invoice.itbisRetention || 0))}</strong></div>` : ""}
        ${Number(invoice.isrRetention || 0) > 0 ? `<div><span>Retención ISR ${retentionRatesOf(invoice).isrRetentionRate}%</span><strong>- ${money.format(Number(invoice.isrRetention || 0))}</strong></div>` : ""}
        <div><span>Total retenciones</span><strong>- ${money.format(Number(invoice.totalRetentions || 0))}</strong></div>
      `
      : ""
  }

  <div class="total"><span>${t("invoices.fields.total")}</span><strong>${money.format(Number(invoice.total || 0))}</strong></div>
  <div><span>${t("invoices.fields.paid")}</span><strong>${money.format(Number(invoice.amountPaid || 0))}</strong></div>
  <div><span>${t("invoices.fields.balance")}</span><strong>${money.format(Number(invoice.balance || 0))}</strong></div>
</div>
</div>


       <div class="qr-section">
          <img
            src="${qrDataUrl}"
            alt="${t("invoices.print.qrAlt")}"
          />

          <p>
            ${
              invoiceElectronic
                ? t("invoices.print.scanQr")
                : "Escanee para consultar esta factura"
            }
          </p>

          ${
            invoiceElectronic && invoice.securityCode
              ? `<p><strong>Código de seguridad:</strong> ${invoice.securityCode}</p>`
              : ""
          }

          ${
            invoiceElectronic && invoice.signedDate
              ? `<p><strong>Fecha de firma digital:</strong> ${invoice.signedDate}</p>`
              : ""
          }
        </div>

          <div style="margin-top:28px;border-top:1px solid #e5e7eb;padding-top:8px;color:#64748b;font-size:10px;">
            ${tenant?.businessName || t("invoices.company.myCompany")}
          </div>
        </body>
      </html>
    `;

  await printHtml(html, getFiscalInvoiceNumber(invoice));
};

const handlePrintDraft = async () => {
  const money = moneyFor(form.currency);
  const draftElectronic = electronicInvoicingActive;
  const qrDataUrl = await QRCode.toDataURL(
    `${window.location.origin}/public/invoice/${invoiceNumberPreview}`,
    {
      width: 150,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#111827",
        light: "#ffffff",
      },
    }
  );
 
    const html = `
      <html>
        <head>
          <title>${t("invoices.common.invoice")} ${invoiceNumberPreview}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 26px 40px; color: #111827; }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 32px;
              border-bottom: 2px solid ${invoiceColor};
              padding-bottom: 14px;
              margin-bottom: 18px;
            }

            .company-info {
              min-width: 230px;
              max-width: 300px;
              line-height: 1.45;
            }

            .company-info strong {
              display: inline-block;
              margin-bottom: 4px;
            }
            h1 { margin: 0; color: ${invoiceColor}; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th, td { border-bottom: 1px solid #e5e7eb; padding: 12px; text-align: left; font-size: 14px; }
            th { background: #f8fafc; }
            td { vertical-align: top; }
            th.col-product { width: 22%; }
            th.col-desc { width: 30%; }
            .item-name { font-weight: 600; overflow-wrap: break-word; }
            .item-desc { color: #475569; font-size: 12px; line-height: 1.5; white-space: pre-line; overflow-wrap: break-word; }
            .item-desc-empty { color: #cbd5e1; }
            .item-discount { display: block; margin-top: 3px; color: #64748b; font-size: 10px; }
            .box {
              background: #f8fafc;
              padding: 12px 16px;
              border-radius: 10px;
              margin-bottom: 14px;
            }
            .invoice-footer {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 28px;
              margin-top: 14px;
              break-inside: auto;
              page-break-inside: auto;
            }

            .notes-box {
              flex: 1;
              min-width: 0;
              max-width: 360px;
              min-height: 0;
              white-space: pre-wrap;
              overflow-wrap: anywhere;
              word-break: break-word;
              font-size: 12px;
              line-height: 1.35;
            }

            .totals {
              width: 320px;
              margin-top: 0;
              margin-left: 0;
              flex-shrink: 0;
            }

.totals div {
  display: flex;
  justify-content: space-between;
  padding: 5px 0;
}.total { font-size: 20px; font-weight: bold; border-top: 2px solid #111827; margin-top: 10px; padding-top: 12px; }
           .qr-section {
              margin-top: 18px;
              text-align: center;
              page-break-inside: avoid;
            }

            .qr-section img {
              display: block;
              width: 120px;
              height: 120px;
              margin: 0 auto;
              object-fit: contain;
            }

            .qr-section p {
              margin: 5px 0 0;
              color: #64748b;
              font-size: 10px;
            }
          </style>
        </head>

        <body>
          <div class="header">
  <div>
    ${
      invoiceLogo
        ? `<img src="${invoiceLogo}" style="max-width:120px; max-height:80px; object-fit:contain; margin-bottom:12px;" />`
        : ""
    }
    <h1>${draftElectronic ? getInvoiceTypeLabel(form.invoiceType) : t("invoices.preview.invoiceTitle")}</h1>

    ${
      draftElectronic
        ? `<p>${invoiceNumberPreview}</p>`
        : `<p>${t("invoices.common.invoice")} # ${invoiceNumberPreview}</p>`
    }
  </div>

            <div class="company-info">
  <strong>
    ${tenant?.businessName || t("invoices.company.myCompany")}
  </strong><br/>

  ${
    tenant?.address
      ? `${tenant.address}<br/>`
      : ""
  }

  ${
    isDO && tenant?.rnc
      ? `${t("invoices.preview.rncId")}: ${tenant.rnc}<br/>`
      : ""
  }

  ${
    tenant?.email
      ? `${tenant.email}<br/>`
      : ""
  }

  ${
    tenant?.phone
      ? `${tenant.phone}`
      : ""
  }
</div>
          </div>

          <div class="box">
            <strong>${t("invoices.fields.customer")}:</strong> ${form.customerName || "-"}<br/>
            ${isDO ? `<strong>${t("invoices.preview.rncId")}:</strong> ${form.customerRnc || "-"}<br/>` : ""}
            <strong>${t("invoices.fields.phone")}:</strong> ${form.customerPhone || "-"}<br/>
            <strong>${t("invoices.fields.emailShort")}:</strong> ${form.customerEmail || "-"}<br/><br/>

            <strong>${t("invoices.fields.invoiceDate")}:</strong> ${form.invoiceDate || "-"}<br/>
            <strong>${t("invoices.fields.dueDate")}:</strong> ${form.dueDate || "-"}<br/>
            <strong>${t("invoices.fields.terms")}:</strong> ${getTermsLabel(form.terms)}
            ${PAYMENT_METHOD_LABELS[form.paymentMethod] ? `<br/><strong>Método de pago:</strong> ${PAYMENT_METHOD_LABELS[form.paymentMethod]}` : ""}
          </div>

          <table>
            <thead>
              <tr>
                <th class="col-product">${t("invoices.print.productService")}</th>
                <th class="col-desc">${t("invoices.items.description")}</th>
                <th>${t("invoices.items.quantity")}</th>
                <th>${t("invoices.items.price")}</th>
                <th>${t("invoices.fields.subtotal")}</th>
                ${taxMode === "line" ? `<th>${taxLabel}</th>` : ""}
                <th>${t("invoices.fields.total")}</th>
              </tr>
            </thead>

            <tbody>
              ${
                items.length
                  ? items
                      .map((item) => {
                        const product = products.find(
                          (p) => String(p.id) === String(item.productId)
                        );

                        const values = getInvoiceLineValues(item);

                        return `
                          <tr>
                            ${renderPrintItemCells(item.productName || product?.name, item.description)}
                            <td>${values.quantity}</td>
                            <td>
                              ${money.format(values.price)}
                              ${
                                values.discount > 0
                                  ? `<span class="item-discount">${escapeHtml(t("invoices.items.discount"))} ${money.format(values.discount)}</span>`
                                  : ""
                              }
                            </td>
                            <td>${money.format(values.lineSubtotal)}</td>
                            ${
                              taxMode === "line"
                                ? `<td>${values.isTaxable ? money.format(values.lineTax) : "-"}</td>`
                                : ""
                            }
                            <td>${money.format(values.lineTotal)}</td>
                          </tr>
                        `;
                      })
                      .join("")
                  : `
                    <tr>
                      <td colspan="${taxMode === "line" ? 7 : 6}">
                        ${t("invoices.print.emptyItems")}
                      </td>
                    </tr>
                  `
              }
            </tbody>
          </table>

          <div class="invoice-footer">

            <div class="notes-box">
              ${
                form.notes
                  ? `<strong>Notas:</strong><br/><br/>${form.notes}`
                  : ""
              }
            </div>

            <div class="totals">
            <div><span>${t("invoices.fields.subtotal")}</span><strong>${money.format(totals.subtotal)}</strong></div>

            ${
              isDO
                ? `<div><span>${taxLabel} (${taxRateLabel(form.taxBasePercent)})</span><strong>${money.format(totals.tax)}</strong></div>`
                : `
                  <div><span>${t("invoices.print.stateTax")} (${usTaxBreakdown.stateRate}%)</span><strong>${money.format(getTaxAmount(usTaxBreakdown.stateRate))}</strong></div>
                  <div><span>${t("invoices.print.countyTax")} (${usTaxBreakdown.countyRate}%)</span><strong>${money.format(getTaxAmount(usTaxBreakdown.countyRate))}</strong></div>
                  <div><span>${t("invoices.print.cityTax")} (${usTaxBreakdown.cityRate}%)</span><strong>${money.format(getTaxAmount(usTaxBreakdown.cityRate))}</strong></div>
                  <div><span>${t("invoices.print.totalTaxes")} (${taxRate}%)</span><strong>${money.format(totals.tax)}</strong></div>
                `
            }

            ${
              form.applyRetentions
                ? `
                  ${totals.itbisRetention > 0 ? `<div><span>ITBIS retenido ${form.itbisRetentionRate}%</span><strong>- ${money.format(totals.itbisRetention)}</strong></div>` : ""}
                  ${totals.isrRetention > 0 ? `<div><span>Retención ISR ${form.isrRetentionRate}%</span><strong>- ${money.format(totals.isrRetention)}</strong></div>` : ""}
                  <div><span>Total retenciones</span><strong>- ${money.format(totals.totalRetentions)}</strong></div>
                `
                : ""
            }

            <div class="total"><span>${t("invoices.fields.total")}</span><strong>${money.format(totals.total)}</strong></div>
            <div><span>${t("invoices.fields.paid")}</span><strong>${money.format(totals.paid)}</strong></div>
            <div><span>${t("invoices.fields.balance")}</span><strong>${money.format(totals.balance)}</strong></div>
          </div>
          </div>

         <div class="qr-section">
          <img
            src="${qrDataUrl}"
            alt="${t("invoices.print.qrAlt")}"
          />

          <p>
            ${
              draftElectronic
                ? t("invoices.print.scanQr")
                : "Escanee para consultar esta factura"
            }
          </p>
        </div>
           <div style="margin-top:28px;border-top:1px solid #e5e7eb;padding-top:8px;color:#64748b;font-size:10px;">
              ${tenant?.businessName || t("invoices.company.myCompany")}
            </div>
        </body>
      </html>
    `;

   await printHtml(html, invoiceNumberPreview);
  }
  const drafts = invoices.filter((invoice) => invoice.status === "draft");

  // El tipo sale del e-NCF (E31..., E32...); sin e-NCF es una factura
  // interna (FAC-...), no un comprobante fiscal
  const invoiceEcfTypeOf = (invoice) => {
    const prefix = /^E(\d{2})/i.exec(String(invoice.eNcf || "").trim());
    if (prefix) return prefix[1];
    if (invoice.eNcf) return invoice.tipoeCF || INVOICE_ECF_TYPES[invoice.invoiceType] || "32";
    return "internal";
  };

  // Nombres de los tipos de e-CF de la DGII
  const ECF_TYPE_NAMES = {
    31: "Crédito fiscal",
    32: "Consumo",
    33: "Nota de débito",
    34: "Nota de crédito",
    41: "Compras",
    43: "Gastos menores",
    44: "Regímenes especiales",
    45: "Gubernamental",
    46: "Exportaciones",
    47: "Pagos al exterior",
  };

  // Fecha de la factura (o de creación, en hora de RD) como YYYY-MM-DD
  const invoiceDayOf = (invoice) => {
    if (invoice.invoiceDate) return String(invoice.invoiceDate).slice(0, 10);
    if (!invoice.createdAt) return "";
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santo_Domingo" }).format(
      new Date(invoice.createdAt)
    );
  };

  const dateFilterActive = Boolean(dateFrom || dateTo);

  const dateFilteredInvoices = dateFilterActive
    ? invoices.filter((invoice) => {
        const day = invoiceDayOf(invoice);
        if (!day) return false;
        if (dateFrom && day < dateFrom) return false;
        if (dateTo && day > dateTo) return false;
        return true;
      })
    : invoices;

  const ecfTypeCounts = dateFilteredInvoices.reduce((acc, invoice) => {
    const type = invoiceEcfTypeOf(invoice);
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  // Siempre los tipos de factura; además cualquier otro tipo que aparezca
  const ECF_TYPE_FILTERS = [
    ...new Set([
      ...Object.values(INVOICE_ECF_TYPES),
      ...Object.keys(ecfTypeCounts).filter((key) => key !== "internal"),
    ]),
  ]
    .sort()
    .map((key) => ({
      key,
      label: `E${key} · ${ECF_TYPE_NAMES[key] || "Comprobante electrónico"}`,
    }))
    .concat(ecfTypeCounts.internal ? [{ key: "internal", label: "Sin e-NCF (FAC)" }] : []);

  const listedInvoices =
    isDO && ecfTypeFilter !== "all"
      ? dateFilteredInvoices.filter((invoice) => invoiceEcfTypeOf(invoice) === ecfTypeFilter)
      : dateFilteredInvoices;

  const getInvoiceStatusLabel = (status) => {
    return t(`invoices.status.${status}`, t("invoices.status.none"));
  };

  // Reutiliza el mismo e-NCF de la factura; si el envío anterior quedó
  // sin confirmar, el servidor verifica si ya fue recibido antes de reenviar
  const retryElectronicInvoice = async (invoice) => {
    try {
      setRetryingEcfId(invoice.id);
      const { data } = await api.post(
        `/electronic-invoices/invoice/${invoice.id}/emit`
      );
      alert(`e-CF emitido correctamente: ${data.invoice?.eNcf || data.electronicInvoice?.eNcf}`);
    } catch (error) {
      alert(error.response?.data?.message || "No se pudo emitir el e-CF");
    } finally {
      setRetryingEcfId(null);
      await loadData();
    }
  };

  const markAsPaid = async (invoice) => {
    const ok = await confirm({
      title: t("invoices.confirm.markPaidTitle"),
      message: t("invoices.confirm.markPaidMessage", { number: getFiscalNumber(invoice) }),
      confirmText: t("invoices.actions.markPaid"),
      variant: "success",
    });

    if (!ok) return;

    try {
      await api.patch(`/invoices/${invoice.id}/mark-paid`);
      await loadData();
    } catch (error) {
      alert(error.response?.data?.message || t("invoices.messages.markPaidError"));
    }
  };

  const saveCompany = async () => {
    if (!companyForm.businessName.trim()) {
      alert(t("invoices.fields.companyNameRequired"));
      return;
    }

    try {
      const { data } = await api.patch("/auth/tenant", companyForm);

      setTenant(data.tenant);
      setCompanyModalOpen(false);

      alert(t("invoices.messages.companyUpdated"));
    } catch (error) {
      alert(error.response?.data?.message || t("invoices.messages.updateCompanyError"));
    }
  };

  if (view === "list") {
    return (
      <div
        className="qb-list-page"
        style={{ "--invoice-color": invoiceColor }}
      >
        <div className="qb-list-header">
          <div>
            <h1>{t("invoices.list.title")}</h1>
            <p>{t("invoices.list.description")}</p>
          </div>

          <div className="qb-header-actions">
            <button
              className="qb-secondary-btn"
              onClick={() => {
                resetInvoiceForm();
                setView("create");
                setActiveTab("drafts");
              }}
            >
              <FileText size={16} />
              {t("invoices.actions.drafts")}
            </button>

            {/* Lo que se usa menos va en "Más" para que la cabecera quepa en una línea */}
            <div className="qb-more-menu" ref={moreMenuRef}>
              <button
                type="button"
                className="qb-secondary-btn"
                aria-haspopup="menu"
                aria-expanded={moreMenuOpen}
                onClick={() => setMoreMenuOpen((open) => !open)}
              >
                Más
                <ChevronDown size={16} />
              </button>

              {moreMenuOpen && (
                <div className="qb-more-menu-list" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => navigate("/dashboard/facturacion/historial-pagos")}
                  >
                    <BarChart size={16} />
                    {t("invoices.actions.paymentHistory")}
                  </button>

                  {isDO && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => navigate("/dashboard/facturacion/notas")}
                    >
                      <FileText size={16} />
                      Notas de crédito y débito
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              className="qb-primary-btn"
              onClick={() => {
                resetInvoiceForm();
                setView("create");
              }}
            >
              <Plus size={18} />
              {t("invoices.actions.newInvoice")}
            </button>
          </div>
        </div>

        {invoices.length > 0 && (
          <div className="qb-invoice-filters">
            {isDO && (
              <label className="qb-ecf-type-filter">
                <span>Tipo de comprobante</span>
                <select value={ecfTypeFilter} onChange={(e) => setEcfTypeFilter(e.target.value)}>
                  <option value="all">Todos los tipos ({dateFilteredInvoices.length})</option>
                  {ECF_TYPE_FILTERS.map((type) => (
                    <option key={type.key} value={type.key}>
                      {type.label} ({ecfTypeCounts[type.key] || 0})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="qb-date-filter">
              <label>
                <span>Desde</span>
                <input
                  type="date"
                  value={dateFrom}
                  max={dateTo || undefined}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </label>
              <label>
                <span>Hasta</span>
                <input
                  type="date"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </label>
              {dateFilterActive && (
                <button
                  type="button"
                  className="qb-date-filter-clear"
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                  }}
                >
                  Limpiar fechas
                </button>
              )}
            </div>

            {(dateFilterActive || ecfTypeFilter !== "all") && (
              <span className="qb-invoice-filters-count">
                {listedInvoices.length} de {invoices.length} facturas
              </span>
            )}
          </div>
        )}

        <div className="qb-table-card qb-invoices-desktop">
  <table className="qb-table">
    <thead>
      <tr>
        <th>{isDO ? "E-NCF | No." : t("invoices.fields.invoiceNumber")}</th>
        <th>{t("invoices.fields.customer")}</th>
        <th>{t("invoices.fields.taxes")}</th>
        <th>{t("invoices.fields.total")}</th>
        <th>{t("invoices.fields.status")}</th>
        <th>{t("invoices.fields.actions")}</th>
      </tr>
    </thead>

    <tbody>
      {loading ? (
        <tr>
          <td colSpan="6" className="qb-empty">
            {t("invoices.messages.loading")}
          </td>
        </tr>
      ) : listedInvoices.length ? (
        listedInvoices.map((invoice) => (
          <tr key={invoice.id}>
            <td>
              <strong>{getFiscalInvoiceNumber(invoice)}</strong>
              {needsEcfRetry(invoice) && (
                <small className="qb-ecf-pending-tag">
                  {invoice.electronicInvoiceStatus === "Pendiente"
                    ? "e-CF en envío automático"
                    : "e-CF no emitido"}
                </small>
              )}
            </td>
            <td>{invoice.customerName}</td>
            <td>{formatMoney(invoice.tax, invoice)}</td>
            <td>{formatMoney(invoice.total, invoice)}</td>

            <td>
              <span className={`qb-status qb-${invoice.status}`}>
                {getInvoiceStatusLabel(invoice.status)}
              </span>
            </td>


            <td>
              <div className="qb-actions-cell">
                <button
                  type="button"
                  className="qb-icon-action qb-icon-print"
                  onClick={() => handlePrintInvoice(invoice)}
                  title={t("invoices.actions.print")}
                  aria-label={t("invoices.actions.print")}
                >
                  <Printer size={18} />
                </button>

                {needsEcfRetry(invoice) && (
                  <button
                    type="button"
                    className="qb-secondary-btn"
                    disabled={retryingEcfId === invoice.id}
                    onClick={() => retryElectronicInvoice(invoice)}
                  >
                    {retryingEcfId === invoice.id ? (
                      <Loader2 size={16} className="qb-spin" />
                    ) : (
                      <RotateCw size={16} />
                    )}
                    Emitir e-CF
                  </button>
                )}

                {invoice.status !== "paid" &&
                  invoice.status !== "cancelled" &&
                  invoice.status !== "draft" && (
                    <button
                        type="button"
                        className="qb-icon-action qb-icon-paid"
                        onClick={() => markAsPaid(invoice)}
                        title={t("invoices.actions.markPaid")}
                        aria-label={t("invoices.actions.markPaid")}
                      >
                        <CircleCheck size={18} />
                    </button>
                  )}

                {canHaveFiscalNotes(invoice) && (
                  <button
                    type="button"
                    className="qb-icon-action qb-icon-notes"
                    onClick={() => setNoteInvoice(invoice)}
                    title="Notas de crédito y débito"
                    aria-label="Notas de crédito y débito"
                  >
                    <FileMinus size={18} />
                  </button>
                )}

                {invoice.status !== "cancelled" &&
                  invoice.status !== "draft" && (
                    <button
                      className="qb-icon-danger"
                      onClick={() => cancelInvoice(invoice)}
                    >
                      <Ban size={16} />
                    </button>
                  )}
              </div>
            </td>
          </tr>
        ))
      ) : (
        <tr>
          <td colSpan="6" className="qb-empty">
            {t("invoices.messages.empty")}
          </td>
        </tr>
      )}
    </tbody>
  </table>
</div>

<div className="qb-invoices-mobile">
  {loading ? (
    <div className="qb-mobile-empty">{t("invoices.messages.loading")}</div>
  ) : listedInvoices.length ? (
    listedInvoices.map((invoice) => (
      <button
        type="button"
        key={invoice.id}
        className="qb-invoice-mobile-card"
        onClick={() => setSelectedInvoice(invoice)}
      >
        <div className="qb-mobile-card-top">
          <div>
            <span className="qb-mobile-label">{t("invoices.common.invoice")}</span>
            <strong>{getFiscalInvoiceNumber(invoice)}</strong>
          </div>

          <span className={`qb-status qb-${invoice.status}`}>
            {getInvoiceStatusLabel(invoice.status)}
          </span>
        </div>

        <div className="qb-mobile-client">
          <span>{t("invoices.fields.customer")}</span>
          <strong>{invoice.customerName || t("invoices.common.noCustomer")}</strong>
        </div>

        <div className="qb-mobile-money-grid">
          <div>
            <span>{t("invoices.fields.total")}</span>
            <strong>{formatMoney(invoice.total, invoice)}</strong>
          </div>

          <div>
            <span>{t("invoices.fields.balance")}</span>
            <strong>{formatMoney(invoice.balance, invoice)}</strong>
          </div>
        </div>

        <div className="qb-mobile-card-footer">
          <span>{t("invoices.fields.createdBy")} {invoice.creator?.name || t("invoices.common.system")}</span>
          <strong>{t("invoices.actions.viewDetail")}</strong>
        </div>
      </button>
    ))
  ) : (
    <div className="qb-mobile-empty">{t("invoices.messages.empty")}</div>
  )}
</div>

{selectedInvoice && (
  <div className="qb-mobile-detail-overlay" onClick={() => setSelectedInvoice(null)}>
    <div className="qb-mobile-detail-modal" onClick={(e) => e.stopPropagation()}>
      <div className="qb-mobile-detail-header">
        <div>
          <span>{t("invoices.detail.title")}</span>
          <h3>{getFiscalInvoiceNumber(selectedInvoice)}</h3>
        </div>

        <button type="button" onClick={() => setSelectedInvoice(null)}>
          <X size={20} />
        </button>
      </div>

      <div className="qb-mobile-detail-status">
        <span className={`qb-status qb-${selectedInvoice.status}`}>
          {getInvoiceStatusLabel(selectedInvoice.status)}
        </span>
      </div>

      <div className="qb-mobile-detail-list">
        <div>
          <span>{t("invoices.fields.customer")}</span>
          <strong>{selectedInvoice.customerName || t("invoices.common.noCustomer")}</strong>
        </div>

        <div>
          <span>{t("invoices.fields.subtotal")}</span>
          <strong>{formatMoney(selectedInvoice.subtotal, selectedInvoice)}</strong>
        </div>

        <div>
          <span>{taxLabel}</span>
          <strong>{formatMoney(selectedInvoice.tax, selectedInvoice)}</strong>
        </div>

        <div>
          <span>{t("invoices.fields.total")}</span>
          <strong>{formatMoney(selectedInvoice.total, selectedInvoice)}</strong>
        </div>

        {PAYMENT_METHOD_LABELS[selectedInvoice.paymentMethod] && (
          <div>
            <span>Método de pago</span>
            <strong>{PAYMENT_METHOD_LABELS[selectedInvoice.paymentMethod]}</strong>
          </div>
        )}

        <div>
          <span>{t("invoices.fields.paid")}</span>
          <strong>{formatMoney(selectedInvoice.amountPaid, selectedInvoice)}</strong>
        </div>

        <div>
          <span>{t("invoices.fields.balance")}</span>
          <strong>{formatMoney(selectedInvoice.balance, selectedInvoice)}</strong>
        </div>

        <div>
          <span>{t("invoices.fields.createdBy")}</span>
          <strong>{selectedInvoice.creator?.name || t("invoices.common.system")}</strong>
        </div>
      </div>

      <div className="qb-mobile-detail-actions">
        <button
          type="button"
          className="qb-primary-btn"
          onClick={() => handlePrintInvoice(selectedInvoice)}
        >
          <Printer size={16} />
          {t("invoices.actions.print")}
        </button>

        {needsEcfRetry(selectedInvoice) && (
          <button
            type="button"
            className="qb-secondary-btn"
            disabled={retryingEcfId === selectedInvoice.id}
            onClick={() => {
              retryElectronicInvoice(selectedInvoice);
              setSelectedInvoice(null);
            }}
          >
            <RotateCw size={16} />
            Emitir e-CF
          </button>
        )}

        {selectedInvoice.status !== "paid" &&
          selectedInvoice.status !== "cancelled" &&
          selectedInvoice.status !== "draft" && (
            <button
              type="button"
              className="qb-secondary-btn"
              onClick={() => {
                markAsPaid(selectedInvoice);
                setSelectedInvoice(null);
              }}
            >
              {t("invoices.actions.markPaid")}
            </button>
          )}

        {canHaveFiscalNotes(selectedInvoice) && (
          <button
            type="button"
            className="qb-secondary-btn"
            onClick={() => {
              setNoteInvoice(selectedInvoice);
              setSelectedInvoice(null);
            }}
          >
            <FileMinus size={16} />
            Notas de crédito / débito
          </button>
        )}

        {selectedInvoice.status !== "cancelled" &&
          selectedInvoice.status !== "draft" && (
            <button
              type="button"
              className="qb-mobile-danger-btn"
              onClick={() => {
                cancelInvoice(selectedInvoice);
                setSelectedInvoice(null);
              }}
            >
              <Ban size={16} />
              {t("invoices.actions.cancelInvoice")}
            </button>
          )}
      </div>
    </div>
  </div>
)}

      {/* Las notas se abren desde la lista de facturas */}
      {noteInvoice && (
        <FiscalNotesModal
          invoice={noteInvoice}
          tenant={tenant}
          onClose={() => setNoteInvoice(null)}
          onChanged={loadData}
        />
      )}
      </div>
    );
  }

  return (
    <div
        className="qb-invoice-page"
        style={{ "--invoice-color": invoiceColor }}
      >
      <div className="qb-topbar">
        <div>
          <button
            className="qb-back"
            onClick={() => {
              resetInvoiceForm();
              setView("list");
            }}
          >
            ←
          </button>

          <span>
            {t("invoices.breadcrumb.newInvoice")}
          </span>

          <h1>
            {editingInvoiceId
              ? getFiscalNumber({
                  eNcf: form.eNcf,
                  invoiceNumber: editingInvoiceNumber,
                })
              : t("invoices.actions.newInvoice")}
          </h1>

          <small>
            {editingInvoiceId ? t("invoices.messages.editingDraft") : t("invoices.common.draft")}
          </small>
        </div>

        <div className="qb-top-actions">
          <div className="qb-actions-menu-wrap" ref={adminMenuRef}>
            <button onClick={() => setAdminMenuOpen(!adminMenuOpen)}>
              <Settings size={17} />
              {t("invoices.actions.manage")}
              <ChevronDown size={16} />
            </button>

            {adminMenuOpen && (
              <div className="qb-actions-menu">
                <button
                  type="button"
                  onClick={() => {
                    setAdminMenuOpen(false);
                    setCompanyModalOpen(true);
                  }}
                >
                  <Settings size={16} />
                  {t("invoices.actions.editCompany")}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAdminMenuOpen(false);
                    navigate("/dashboard/facturacion/personalizacion?nueva=1");
                  }}
                >
                  <Settings size={16} />
                  {t("invoices.actions.customization")}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAdminMenuOpen(false);
                    navigate("/dashboard/facturacion/preferencias?nueva=1");
                  }}
                >
                  <Settings size={16} />
                  {t("invoices.actions.invoicePreferences")}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAdminMenuOpen(false);
                    navigate("/dashboard/facturacion/numeracion");
                  }}
                >
                  <Settings size={16} />
                  {t("invoices.actions.numbering")}
                </button>
              </div>
            )}
          </div>

          <div className="qb-actions-menu-wrap" ref={actionsMenuRef}>
            <button onClick={() => setActionsOpen(!actionsOpen)}>
              <MoreVertical size={17} />
              {t("invoices.fields.actions")}
              <ChevronDown size={16} />
            </button>

            {actionsOpen && (
              <div className="qb-actions-menu">
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    handlePrintDraft();
                  }}
                >
                  <Download size={16} />
                  {t("invoices.actions.printOrDownload")}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setActionsOpen(false);
                    saveInvoice("draft");
                  }}
                >
                  <Save size={16} />
                  {t("invoices.actions.saveDraft")}
                </button>

                <button
                  type="button"
                  disabled={saving || hasStockError}
                  onClick={() => {
                    setActionsOpen(false);
                    saveInvoice("issued");
                  }}
                >
                  <FileText size={16} />
                  {t("invoices.actions.issueInvoice")}
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => {
              resetInvoiceForm();
              setView("list");
            }}
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="qb-tabs">
        <button
          className={activeTab === "edit" ? "active" : ""}
          onClick={() => setActiveTab("edit")}
        >
          {t("invoices.actions.edit")}
        </button>

        <button
          className={activeTab === "drafts" ? "active" : ""}
          onClick={() => setActiveTab("drafts")}
        >
          {t("invoices.actions.drafts")}
        </button>

        <button onClick={() => navigate("/dashboard/facturacion/historial-pagos")}>
          {t("invoices.actions.paymentHistory")}
        </button>

        {isDO && (
          <button onClick={() => navigate("/dashboard/facturacion/notas")}>
            Notas de crédito y débito
          </button>
        )}
      </div>

      {activeTab === "drafts" ? (
  <>
    <div className="qb-table-card qb-drafts-desktop">
      <table className="qb-table">
        <thead>
          <tr>
            <th>{t("invoices.common.invoice")}</th>
            <th>{t("invoices.fields.customer")}</th>
            <th>{t("invoices.fields.total")}</th>
            <th>{t("invoices.fields.actions")}</th>
          </tr>
        </thead>

        <tbody>
          {drafts.length ? (
            drafts.map((invoice) => (
              <tr key={invoice.id}>
                <td>{invoice.invoiceNumber || t("invoices.common.draft")}</td>
                <td>{invoice.customerName || t("invoices.common.noCustomer")}</td>
                <td>{formatMoney(invoice.total, invoice)}</td>
                <td>
                  <div className="qb-actions-cell">
                    <button
                      className="qb-secondary-btn"
                      onClick={() => loadDraft(invoice)}
                    >
                      {t("invoices.actions.edit")}
                    </button>

                    <button
                      className="qb-secondary-btn"
                      onClick={() => issueDraft(invoice)}
                    >
                      {t("invoices.actions.issue")}
                    </button>

                    <button
                      className="qb-icon-danger"
                      onClick={() => deleteDraft(invoice)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan="4" className="qb-empty">
                {t("invoices.messages.noDrafts")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>

    <div className="qb-drafts-mobile">
      {drafts.length ? (
        drafts.map((invoice) => (
          <button
            type="button"
            key={invoice.id}
            className="qb-draft-mobile-card"
            onClick={() => setSelectedDraft(invoice)}
          >
            <div className="qb-mobile-card-top">
              <div>
                <span className="qb-mobile-label">{t("invoices.common.draft")}</span>
                <strong>{invoice.invoiceNumber || t("invoices.common.noNumber")}</strong>
              </div>

              <span className="qb-status qb-draft">{t("invoices.common.draft")}</span>
            </div>

            <div className="qb-mobile-client">
              <span>{t("invoices.fields.customer")}</span>
              <strong>{invoice.customerName || t("invoices.common.noCustomer")}</strong>
            </div>

            <div className="qb-mobile-money-grid">
              <div>
                <span>{t("invoices.fields.subtotal")}</span>
                <strong>{formatMoney(invoice.subtotal, invoice)}</strong>
              </div>

              <div>
                <span>{t("invoices.fields.total")}</span>
                <strong>{formatMoney(invoice.total, invoice)}</strong>
              </div>
            </div>

            <div className="qb-mobile-card-footer">
              <span>{taxLabel} {formatMoney(invoice.tax, invoice)}</span>
              <strong>{t("invoices.actions.viewDetail")}</strong>
            </div>
          </button>
        ))
      ) : (
        <div className="qb-mobile-empty">{t("invoices.messages.noDrafts")}</div>
      )}
    </div>

    {selectedDraft && (
      <div
        className="qb-mobile-detail-overlay"
        onClick={() => setSelectedDraft(null)}
      >
        <div
          className="qb-mobile-detail-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="qb-mobile-detail-header">
            <div>
              <span>{t("invoices.detail.draftTitle")}</span>
              <h3>{selectedDraft.invoiceNumber || t("invoices.common.noNumber")}</h3>
            </div>

            <button type="button" onClick={() => setSelectedDraft(null)}>
              <X size={20} />
            </button>
          </div>

          <div className="qb-mobile-detail-status">
            <span className="qb-status qb-draft">{t("invoices.common.draft")}</span>
          </div>

          <div className="qb-mobile-detail-list">
            <div>
              <span>{t("invoices.fields.customer")}</span>
              <strong>{selectedDraft.customerName || t("invoices.common.noCustomer")}</strong>
            </div>

            <div>
              <span>{t("invoices.fields.subtotal")}</span>
              <strong>{formatMoney(selectedDraft.subtotal, selectedDraft)}</strong>
            </div>

            <div>
              <span>{taxLabel}</span>
              <strong>{formatMoney(selectedDraft.tax, selectedDraft)}</strong>
            </div>

            <div>
              <span>{t("invoices.fields.total")}</span>
              <strong>{formatMoney(selectedDraft.total, selectedDraft)}</strong>
            </div>

            <div>
              <span>{t("invoices.fields.paid")}</span>
              <strong>{formatMoney(selectedDraft.amountPaid, selectedDraft)}</strong>
            </div>

            <div>
              <span>{t("invoices.fields.balance")}</span>
              <strong>{formatMoney(selectedDraft.balance, selectedDraft)}</strong>
            </div>
          </div>

          <div className="qb-mobile-detail-actions">
            <button
              type="button"
              className="qb-primary-btn"
              onClick={() => {
                loadDraft(selectedDraft);
                setSelectedDraft(null);
              }}
            >
              {t("invoices.actions.editDraft")}
            </button>

            <button
              type="button"
              className="qb-secondary-btn"
              onClick={() => {
                issueDraft(selectedDraft);
                setSelectedDraft(null);
              }}
            >
              {t("invoices.actions.issueInvoice")}
            </button>

            <button
              type="button"
              className="qb-mobile-danger-btn"
              onClick={() => {
                deleteDraft(selectedDraft);
                setSelectedDraft(null);
              }}
            >
              <Trash2 size={16} />
              {t("invoices.actions.delete")}
            </button>
          </div>
        </div>
      </div>
    )}
  </>
) : (
        <div className="qb-layout">
          <main className="qb-document">
            <section className="qb-company">
              <div>
                <h2 style={{ color: invoiceColor }}>
                  {t("invoices.common.invoice").toUpperCase()}
                </h2>
                <strong>{tenant?.businessName || t("invoices.company.myCompany")}</strong>
                <p>{tenant?.address || t("invoices.company.addressNotSet")}</p>
                {isDO && <p>{t("invoices.fields.rncId")}: {tenant?.rnc || t("invoices.common.notSet")}</p>}
                <a
                  onClick={() => setCompanyModalOpen(true)}
                  style={{ color: invoiceColor }}
                >
                  {t("invoices.actions.editCompany")}
                </a>
              </div>

              <div className="qb-company-contact">
                <p>
                  {tenant?.email || t("invoices.placeholders.companyEmail")}
                </p>
                <p>
                  <Phone size={15} /> {tenant?.phone || t("invoices.company.phoneNotSet")}
                </p>
              </div>

              <div className="qb-logo-box">
                {invoiceLogo ? (
                  <img src={invoiceLogo} alt={t("invoices.company.logoAlt")} />
                ) : (
                  <>
                    <span style={{ color: invoiceColor }}>{t("invoices.company.myCompany").split(" ")[0]}</span>
                    <small style={{ color: invoiceColor }}>
                      {t("invoices.company.title").toUpperCase()}
                    </small>
                  </>
                )}
              </div>
            </section>

            <section className="qb-client-zone">
              <div className="qb-client-left">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    flexWrap: "wrap",
                    marginBottom: "14px",
                  }}
                >
                  <div
  style={{
    position: "relative",
    width: "278px",
    maxWidth: "100%",
  }}
>
  <select
    className="qb-client-select"
    value={selectedCustomerId}
    onChange={(e) =>
      selectCustomer(e.target.value)
    }
    style={{
      width: "100%",
      paddingRight: selectedCustomerId
        ? "82px"
        : undefined,
    }}
  >
    <option value="" disabled>
      {t("invoices.customer.addOrSelect")}
    </option>

    <option value="new">
      {t("invoices.customer.addNew")}
    </option>

    {customers.map((customer) => (
      <option
        key={customer.id}
        value={customer.id}
      >
        {customer.name}
      </option>
    ))}
  </select>

  {selectedCustomerId && (
    <button
  type="button"
  onClick={openEditCustomerModal}
  aria-label="Editar cliente seleccionado"
  title="Editar cliente seleccionado"
 style={{
  position: "absolute",
  top: "46%",
  right: "52px",
  transform: "translateY(-80%)",
  zIndex: 2,
  border: "none",
  padding: "4px 8px",
  background: "#ffffff",
  color: invoiceColor,
  fontSize: "12px",
  fontWeight: 800,
  lineHeight: 1,
  cursor: "pointer",
  textDecoration: "underline",
  textUnderlineOffset: "2px",
}}
>
  Editar
</button>
  )}
</div>

                  {isDO && (
                  <button
                    type="button"
                    onClick={toggleElectronicInvoicingPreference}
                    disabled={
                      loadingEcfRequest ||
                      !canUseElectronicInvoicing ||
                      !canToggleEcf
                    }
                    aria-pressed={electronicInvoicingActive}
                    title={
                      loadingEcfRequest
                        ? "Consultando estado de la solicitud e-CF"
                        : !canUseElectronicInvoicing
                        ? "Disponible cuando la solicitud e-CF sea aceptada"
                        : !canToggleEcf
                        ? "Solo el usuario principal de la empresa puede cambiarlo"
                        : "Activar o desactivar la facturación electrónica"
                    }
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "10px",
                      height: "46px",
                      alignSelf: "flex-start",
                      padding: "0 12px",
                      border: "1px solid #dbe3ef",
                      borderRadius: "14px",
                      background: canUseElectronicInvoicing
                        ? "#ffffff"
                        : "#f1f5f9",
                      color: canUseElectronicInvoicing
                        ? "#0f172a"
                        : "#94a3b8",
                      fontSize: "12px",
                      fontWeight: 900,
                      cursor: canUseElectronicInvoicing && canToggleEcf
                        ? "pointer"
                        : "not-allowed",
                      opacity: loadingEcfRequest ? 0.7 : 1,
                    }}
                  >
    <span>e-CF</span>

    <span
      style={{
        width: "42px",
        height: "22px",
        borderRadius: "999px",
        padding: "2px",
        background: electronicInvoicingActive
          ? "var(--invoice-color, #00bfae)"
          : "#cbd5e1",
        transition: "0.2s ease",
        boxSizing: "border-box",
      }}
    >
      <span
        style={{
          display: "block",
          width: "18px",
          height: "18px",
          borderRadius: "999px",
          background: "#ffffff",
          boxShadow:
            "0 2px 6px rgba(15,23,42,0.18)",
          transform: electronicInvoicingActive
            ? "translateX(20px)"
            : "translateX(0)",
          transition: "0.2s ease",
        }}
      />
    </span>
  </button>
)}

                  {isDO && (
  <button
    type="button"
    onClick={() =>
      setForm((prev) => ({
        ...prev,
        applyRetentions: !prev.applyRetentions,
      }))
    }
    aria-pressed={form.applyRetentions === true}
    title="Aplicar retenciones de ITBIS e ISR"
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: "10px",
      height: "46px",
      alignSelf: "flex-start",
      padding: "0 12px",
      border: "1px solid #dbe3ef",
      borderRadius: "14px",
      background: "#ffffff",
      color: "#0f172a",
      fontSize: "12px",
      fontWeight: 900,
      cursor: "pointer",
    }}
  >
    <span>Retenciones</span>

    <span
      style={{
        width: "42px",
        height: "22px",
        borderRadius: "999px",
        padding: "2px",
        background:
          form.applyRetentions === true
            ? "var(--invoice-color, #00bfae)"
            : "#cbd5e1",
        transition: "0.2s ease",
        boxSizing: "border-box",
      }}
    >
      <span
        style={{
          display: "block",
          width: "18px",
          height: "18px",
          borderRadius: "999px",
          background: "#ffffff",
          boxShadow: "0 2px 6px rgba(15,23,42,0.18)",
          transform:
            form.applyRetentions === true
              ? "translateX(20px)"
              : "translateX(0)",
          transition: "0.2s ease",
        }}
      />
    </span>
  </button>
)}

{isDO && form.applyRetentions && (
  <div className="qb-retention-options" role="group" aria-label="Porcentajes de retención">
    <label title="ITBIS retenido">
      <span>ITBIS</span>
      <select
        value={form.itbisRetentionRate}
        onChange={(e) =>
          setForm((prev) => ({ ...prev, itbisRetentionRate: Number(e.target.value) }))
        }
      >
        <option value={100}>100%</option>
        <option value={30}>30%</option>
        <option value={0}>No retener</option>
      </select>
    </label>

    <span className="qb-retention-divider" aria-hidden="true" />

    <label title="ISR retenido sobre el subtotal">
      <span>ISR</span>
      <select
        value={form.isrRetentionRate}
        onChange={(e) =>
          setForm((prev) => ({ ...prev, isrRetentionRate: Number(e.target.value) }))
        }
      >
        <option value={15}>15%</option>
        <option value={10}>10%</option>
        <option value={3}>3%</option>
        <option value={0}>No retener</option>
      </select>
    </label>
  </div>
)}

<button
  type="button"
  className="qb-quick-product-button"
  onClick={openQuickProductModal}
  title="Crear un producto o servicio"
>
  <Plus size={17} />
  <span>Agregar producto o servicio</span>
</button>
                </div>

                <div className="qb-form-grid">
                  <label className="qb-customer-search-wrap" ref={customerSuggestionsRef}>
                    {t("invoices.fields.customerRequired")}
                    <input
                      value={form.customerName}
                      onFocus={() => setShowCustomerSuggestions(true)}
                      onChange={(e) => {
                        setForm({
                          ...form,
                          customerName: e.target.value,
                          customerRnc: "",
                          customerPhone: "",
                          customerEmail: "",
                        });
                        setShowCustomerSuggestions(true);
                      }}
                      placeholder={t("invoices.placeholders.searchCustomer")}
                    />

                    {showCustomerSuggestions && (
                      <div className="qb-customer-suggestions">
                        <button
                          type="button"
                          className="qb-customer-suggestion add"
                          onMouseDown={() => {
                            setShowCustomerSuggestions(false);
                            setCustomerModalOpen(true);
                          }}
                        >
                          {t("invoices.customer.addNew")}
                        </button>

                        {filteredCustomers.length > 0 ? (
                          filteredCustomers.map((customer) => (
                            <button
                              type="button"
                              key={customer.id}
                              className="qb-customer-suggestion"
                              onMouseDown={() => {
                                selectCustomer(customer.id);
                                setShowCustomerSuggestions(false);
                              }}
                            >
                              <strong>{customer.name}</strong>
                              <span>
                                {customer.rnc || t("invoices.common.noRnc")} ·{" "}
                                {customer.phone || t("invoices.common.noPhone")}
                              </span>
                            </button>
                          ))
                        ) : (
                          <div className="qb-customer-empty">
                            {t("invoices.messages.noCustomersFound")}
                          </div>
                        )}
                      </div>
                    )}
                  </label>

                  {isDO && (
                    <label>
                      {t("invoices.fields.rncIdSpaced")}
                      <input
                        value={form.customerRnc}
                        onChange={(e) =>
                          setForm({ ...form, customerRnc: e.target.value })
                        }
                        placeholder={t("invoices.placeholders.rncId")}
                      />
                    </label>
                  )}

                  <label>
                    {t("invoices.fields.email")}
                    <input
                      value={form.customerEmail}
                      onChange={(e) =>
                        setForm({ ...form, customerEmail: e.target.value })
                      }
                      placeholder={t("invoices.placeholders.emailExample")}
                    />
                  </label>

                  <label>
                    {t("invoices.fields.phone")}
                    <input
                      value={form.customerPhone}
                      onChange={(e) =>
                        setForm({ ...form, customerPhone: e.target.value })
                      }
                      placeholder={t("invoices.placeholders.phoneExample")}
                    />
                  </label>
                </div>
              </div>

              <div className="qb-client-right">
                <label>
                  {t("invoices.fields.invoiceNumber")}
                  <input value={invoiceNumberPreview} disabled />
                </label>

                {isDO && (
                  <label>
                    {t("invoices.fields.invoiceType")}
                    <select
                      value={form.invoiceType}
                      onChange={(e) =>
                        setForm({ ...form, invoiceType: e.target.value })
                      }
                    >
                      <option value="consumer_final">{t("invoices.invoiceTypes.consumerFinal")}</option>
                      <option value="credit_fiscal">{t("invoices.invoiceTypes.creditFiscalShort")}</option>
                      <option value="government">Gubernamental</option>
                      <option value="special_regime">Regímenes especiales (sin ITBIS)</option>
                    </select>
                  </label>
                )}

                {isDO && taxEnabled && (
                  <label>
                    {taxLabel}
                    <select
                      value={form.taxBasePercent}
                      onChange={(e) =>
                        setForm((current) => ({
                          ...current,
                          taxBasePercent: Number(e.target.value),
                        }))
                      }
                    >
                      <option value={100}>{taxLabel} {taxRate}%</option>
                      <option value={10}>{taxLabel} {taxRate}% sobre el 10% (construcción)</option>
                    </select>
                  </label>
                )}

                {isDO && (
                  <label>
                    Moneda
                    <select
                      value={form.currency}
                      onChange={(e) => selectInvoiceCurrency(e.target.value)}
                    >
                      <option value="DOP">RD$ Pesos dominicanos</option>
                      <option value="USD">US$ Dólares</option>
                    </select>

                    {form.currency === "USD" && (
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.0001"
                        placeholder="Tasa: pesos por cada US$ 1 (ej.: 60.50)"
                        value={form.exchangeRate}
                        onChange={(e) =>
                          changeInvoiceCurrency(form.currency, e.target.value)
                        }
                      />
                    )}

                    {form.currency === "USD" && (
                      <small className="usd-rate-hint">
                        {loadingUsdRate
                          ? "Consultando la tasa del dólar..."
                          : usdRateInfo
                            ? Number(form.exchangeRate) === Number(usdRateInfo.rate)
                              ? (
                                <>
                                  {`Tasa ${usdRateInfo.source === "BCRD" ? "de compra del Banco Central" : "del mercado (el Banco Central no respondió)"} del ${formatRateDate(usdRateInfo.date)}.`}
                                  <span className="usd-rate-check">
                                    Verifica que sea la tasa correcta antes de guardar; si acordaste otra con tu cliente, cámbiala aquí.
                                  </span>
                                </>
                              )
                              : (
                                <>
                                  {`Tasa ${usdRateInfo.source === "BCRD" ? "BCRD" : "del mercado"}: ${Number(usdRateInfo.rate).toFixed(4)}. `}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      changeInvoiceCurrency("USD", String(usdRateInfo.rate))
                                    }
                                  >
                                    Usar esta
                                  </button>
                                </>
                              )
                            : usdRateFailed
                              ? "No se pudo consultar la tasa; escríbela manualmente."
                              : form.exchangeRate
                                ? (
                                  // Borrador o factura reabierta: la tasa ya estaba guardada
                                  <>
                                    {"Tasa guardada en esta factura. "}
                                    <button type="button" onClick={fetchUsdRate}>
                                      Consultar la de hoy
                                    </button>
                                    <span className="usd-rate-check">
                                      Verifica que sea la tasa correcta antes de emitir.
                                    </span>
                                  </>
                                )
                                : "Escribe la tasa: pesos por cada dólar."}
                      </small>
                    )}
                  </label>
                )}

                <label>
                  {t("invoices.fields.terms")}
                  <select
                    value={showCustomTerms ? "custom" : form.terms}
                    onChange={(e) => {
                      if (e.target.value === "custom") {
                        setCustomTerms(true);
                        setCustomDaysText("");
                        return;
                      }

                      setCustomTerms(false);
                      applyTermDays(getTermDays(e.target.value));
                    }}
                  >
                    {TERM_DAY_OPTIONS.map((days) => (
                      <option key={days} value={termsForDays(days)}>
                        {getTermsLabel(termsForDays(days))}
                      </option>
                    ))}
                    <option value="custom">{t("invoices.terms.custom")}</option>
                  </select>

                  {showCustomTerms && (
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="365"
                      step="1"
                      autoFocus={customTerms}
                      placeholder={`${t("invoices.terms.customDays")} (1-365)`}
                      value={
                        customTerms && customDaysText !== ""
                          ? customDaysText
                          : customTerms
                            ? ""
                            : formTermDays ?? ""
                      }
                      onChange={(e) => {
                        const text = e.target.value.replace(/\D/g, "").slice(0, 3);
                        setCustomTerms(true);
                        setCustomDaysText(text);

                        const days = Number(text);
                        if (days >= 1 && days <= 365) applyTermDays(days);
                      }}
                    />
                  )}
                </label>

                <label>
                  Método de pago
                  <select
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm((current) => ({ ...current, paymentMethod: e.target.value }))
                    }
                  >
                    <option value="">Sin especificar</option>
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  {t("invoices.fields.invoiceDate")}
                  <input
                    type="date"
                    value={form.invoiceDate}
                    onChange={(e) => {
                      const invoiceDate = e.target.value;
                      setForm((current) => ({
                        ...current,
                        invoiceDate,
                        dueDate:
                          getTermDays(current.terms) !== null
                            ? addDaysToDate(invoiceDate, getTermDays(current.terms))
                            : current.dueDate,
                      }));
                    }}
                  />
                </label>

                <label>
                  {t("invoices.fields.dueDate")}
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) =>
                      setForm({ ...form, dueDate: e.target.value })
                    }
                  />
                </label>
              </div>
            </section>

            <section className="qb-items-card">
  <div className="qb-items-head">
    <h3>{t("invoices.items.title")}</h3>
      <button
        type="button"
        onClick={addLine}
        style={{
          color: invoiceColor,
          borderColor: invoiceColor,
        }}
      >
        <Plus size={16} />
        {t("invoices.items.addProductOrService")}
      </button>
  </div>

 <div className="qb-items-table-wrapper">
  <table
  className={`qb-items-table qb-invoice-items-table ${
    taxMode === "line" ? "qb-has-line-tax" : ""
  }`}
>
    <colgroup>
      <col className="qb-col-number" />
      <col className="qb-col-product" />
      <col className="qb-col-description" />
      <col className="qb-col-quantity" />
      <col className="qb-col-unit" />
      <col className="qb-col-price" />

      {taxMode === "line" && <col className="qb-col-taxable" />}

      <col className="qb-col-total" />
      <col className="qb-col-actions" />
    </colgroup>

    <thead>
      <tr>
        <th>#</th>

        <th>{t("invoices.items.productService")}</th>

        <th>{t("invoices.items.description")}</th>

        <th>{t("invoices.items.quantity")}</th>

        <th title={t("invoices.items.unit")}>{t("invoices.items.unit")}</th>

        <th>{t("invoices.items.price")}</th>

        {taxMode === "line" && (
          <th>{t("invoices.items.appliesTax", { taxLabel })}</th>
        )}

        <th>{t("invoices.fields.total")}</th>

        <th aria-label={t("invoices.common.actions") || "Acciones"}></th>
      </tr>
    </thead>

    <tbody>
      {items.length ? (
        items.map((item, index) => {
          const product = products.find(
            (p) => String(p.id) === String(item.productId)
          );

          const isService =
            product?.productType === "service" ||
            product?.trackStock === false;

          const lineSubtotal = Math.max(
            Number(item.quantity || 0) * Number(item.price || 0) -
              Number(item.discount || 0),
            0
          );

          const isTaxable =
            taxEnabled &&
            (taxMode === "global" ? true : item.isTaxable !== false);

          const lineTax = isTaxable
            ? lineSubtotal * (taxRate / 100) * formTaxFactor
            : 0;

          const lineTotal = lineSubtotal + lineTax;

          const stockError =
            product &&
            !isService &&
            Number(item.quantity || 0) > Number(product.stock || 0);

          return (
            <tr
              key={index}
              className={stockError ? "stock-error-row" : ""}
            >
              <td className="qb-line-number">{index + 1}</td>

              <td>
                <input
                  type="text"
                  list={`invoice-products-${index}`}
                  value={item.productName ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;

                    const selectedProduct = products.find(
                      (currentProduct) =>
                        currentProduct.name.trim().toLowerCase() ===
                        value.trim().toLowerCase()
                    );

                    if (selectedProduct) {
                      updateItem(
                        index,
                        "productId",
                        selectedProduct.id
                      );
                    } else {
                      const copy = [...items];

                      copy[index] = {
                        ...copy[index],
                        productId: "",
                        productName: value,
                      };

                      setItems(copy);
                    }
                  }}
                  placeholder={t(
                    "invoices.placeholders.productOrService"
                  )}
                />

                <datalist id={`invoice-products-${index}`}>
                  {products.map((currentProduct) => (
                    <option
                      key={currentProduct.id}
                      value={currentProduct.name}
                    />
                  ))}
                </datalist>

                {product && (
                  <small className={isService ? "service-label" : ""}>
                    {isService
                      ? t("invoices.items.service")
                      : stockError
                      ? t("invoices.items.insufficientStock", {
                          stock: product.stock,
                        })
                      : t("invoices.items.available", {
                          stock: product.stock,
                        })}
                  </small>
                )}
              </td>

              <td>
                <input
                  type="text"
                  value={item.description ?? ""}
                  onChange={(e) =>
                    updateItem(index, "description", e.target.value)
                  }
                  placeholder={t("invoices.items.description")}
                />
              </td>

              <td>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={item.quantity}
                  onChange={(e) =>
                    updateItem(index, "quantity", e.target.value)
                  }
                  aria-label={t("invoices.items.quantity")}
                />
              </td>

              <td className="qb-unit-cell">
                {item.unit || "UND"}
              </td>

              <td>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.price}
                  onChange={(e) =>
                    updateItem(index, "price", e.target.value)
                  }
                  aria-label={t("invoices.items.price")}
                />
              </td>

              {taxMode === "line" && (
                <td>
                  <select
                    value={item.isTaxable === false ? "no" : "yes"}
                    onChange={(e) =>
                      updateItem(
                        index,
                        "isTaxable",
                        e.target.value === "yes"
                      )
                    }
                    aria-label={t("invoices.items.appliesTax", {
                      taxLabel,
                    })}
                  >
                    <option value="yes">
                      {t("invoices.common.yes")}
                    </option>

                    <option value="no">
                      {t("invoices.common.no")}
                    </option>
                  </select>
                </td>
              )}

              <td className="qb-line-total">
                <strong>{formMoney.format(lineTotal)}</strong>

                {taxEnabled && lineTax > 0 && (
                  <small>
                    {taxLabel}: {formMoney.format(lineTax)}
                  </small>
                )}

                {/* Líneas de facturas viejas que traían descuento */}
                {Number(item.discount || 0) > 0 && (
                  <small className="qb-legacy-discount">
                    {t("invoices.items.legacyDiscount", {
                      value: formMoney.format(Number(item.discount)),
                    })}
                  </small>
                )}
              </td>

              <td className="qb-actions-cell">
                <button
                  type="button"
                  className="qb-trash"
                  onClick={() => removeItem(index)}
                  aria-label={`Eliminar producto ${index + 1}`}
                  title="Eliminar"
                >
                  <Trash2 size={16} />
                </button>
              </td>
            </tr>
          );
        })
      ) : (
        <tr>
          <td
            colSpan={taxMode === "line" ? 9 : 8}
            className="qb-empty"
          >
            {t("invoices.messages.addItemsToBuild")}
          </td>
        </tr>
      )}
    </tbody>
  </table>
</div>

  <div className="qb-mobile-items">
    {items.length ? (
      items.map((item, index) => {
        const product = products.find(
          (p) => String(p.id) === String(item.productId)
        );

        const isService =
          product?.productType === "service" || product?.trackStock === false;

        const lineSubtotal = Math.max(
          Number(item.quantity || 0) * Number(item.price || 0) -
            Number(item.discount || 0),
          0
        );

        const isTaxable =
          taxEnabled && (taxMode === "global" ? true : item.isTaxable !== false);

        const lineTax = isTaxable ? lineSubtotal * (taxRate / 100) * formTaxFactor : 0;
        const lineTotal = lineSubtotal + lineTax;

        const stockError =
          product &&
          !isService &&
          Number(item.quantity || 0) > Number(product.stock || 0);

        return (
          <div
            className={`qb-mobile-item-card ${
              stockError ? "qb-mobile-item-error" : ""
            }`}
            key={index}
          >
            <div className="qb-mobile-item-head">
              <h4>{t("invoices.items.productNumber", { number: index + 1 })}</h4>

              <button type="button" onClick={() => removeItem(index)}>
                <Trash2 size={16} />
              </button>
            </div>

            <div className="qb-mobile-item-grid">
              <label>
                {t("invoices.items.productService")}
                <input
                  type="text"
                  list={`invoice-products-mobile-${index}`}
                  value={item.productName ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;

                    const selectedProduct = products.find(
                      (product) =>
                        product.name.trim().toLowerCase() ===
                        value.trim().toLowerCase()
                    );

                    if (selectedProduct) {
                      updateItem(index, "productId", selectedProduct.id);
                    } else {
                      const copy = [...items];

                      copy[index] = {
                        ...copy[index],
                        productId: "",
                        productName: value,
                      };

                      setItems(copy);
                    }
                  }}
                  placeholder={t("invoices.placeholders.productOrService")}
                />

                <datalist id={`invoice-products-mobile-${index}`}>
                  {products.map((product) => (
                    <option key={product.id} value={product.name} />
                  ))}
                </datalist>
              </label>

              {product && (
                <small className={stockError ? "qb-stock-warning" : ""}>
                  {isService
                    ? t("invoices.items.service")
                    : stockError
                    ? t("invoices.items.insufficientStock", { stock: product.stock })
                    : t("invoices.items.available", { stock: product.stock })}
                </small>
              )}
              {hasInventoryPlan && isManualInvoiceItem(item) && (
                <small className="manual-invoice-item-note">
                  {t("invoices.items.manualNoInventory")}
                </small>
              )}


              <label>
                {t("invoices.items.description")}
                <input
                  value={item.description}
                  onChange={(e) =>
                    updateItem(index, "description", e.target.value)
                  }
                  placeholder={t("invoices.placeholders.productDescription")}
                />
              </label>

              <div className="qb-mobile-item-row-2">
                <label>
                  {t("invoices.items.quantity")}
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(index, "quantity", e.target.value)
                    }
                  />
                </label>

                <label>
                  {t("invoices.items.price")}
                  <input
                    type="number"
                    value={item.price}
                    onChange={(e) =>
                      updateItem(index, "price", e.target.value)
                    }
                  />
                </label>
              </div>

              <label>
                {t("invoices.items.unit")}
                <input value={item.unit || "UND"} disabled />
              </label>

              {taxMode === "line" && (
                <label>
                  {t("invoices.items.appliesTax", { taxLabel })}
                  <select
                    value={item.isTaxable === false ? "no" : "yes"}
                    onChange={(e) =>
                      updateItem(index, "isTaxable", e.target.value === "yes")
                    }
                  >
                    <option value="yes">{t("invoices.common.yes")}</option>
                    <option value="no">{t("invoices.common.no")}</option>
                  </select>
                </label>
              )}
            </div>

            <div className="qb-mobile-item-total">
              <p>
                <span>{t("invoices.fields.subtotal")}</span>
                <strong>{formMoney.format(lineSubtotal)}</strong>
              </p>

              <p>
                <span>{taxLabel}</span>
                <strong>{formMoney.format(lineTax)}</strong>
              </p>

              <p className="big">
                <span>{t("invoices.fields.total")}</span>
                <strong>{formMoney.format(lineTotal)}</strong>
              </p>

              {Number(item.discount || 0) > 0 && (
                <p className="qb-legacy-discount">
                  {t("invoices.items.legacyDiscount", {
                    value: formMoney.format(Number(item.discount)),
                  })}
                </p>
              )}
            </div>
          </div>
        );
      })
    ) : (
      <div className="qb-mobile-empty">
        {t("invoices.messages.addItemsToBuild")}
      </div>
    )}

    <button
      type="button"
      className="qb-secondary-btn qb-mobile-add-line"
      onClick={addLine}
    >
      <Plus size={16} />
      Agregar producto o servicio
    </button>
  </div>
</section>

            <section className="qb-bottom-area">
              <textarea
                placeholder={t("invoices.placeholders.notes")}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />

              <div className="qb-totals">
                <div className="qb-bottom-actions">
                  <button
                    type="button"
                    className="qb-secondary-btn"
                    disabled={saving}
                    onClick={() => saveInvoice("draft")}
                  >
                    <Save size={16} />
                    {t("invoices.actions.saveDraft")}
                  </button>

                  <button
                    type="button"
                    className="qb-primary-btn"
                    disabled={saving || hasStockError}
                    onClick={() => setPreviewModalOpen(true)}
                  >
                    <FileText size={16} />
                    {t("invoices.actions.issueInvoice")}
                  </button>
                </div>

                <p>
                  <span>{t("invoices.fields.subtotal")}</span>
                  <strong>{formMoney.format(totals.subtotal)}</strong>
                </p>

                {isDO ? (
                <p>
                  <span>{taxLabel} ({taxRateLabel(form.taxBasePercent)})</span>
                  <strong>{formMoney.format(totals.tax)}</strong>
                </p>
              ) : (
                <>
                  <p>
                    <span>{t("invoices.print.stateTax")} ({usTaxBreakdown.stateRate}%)</span>
                    <strong>{formMoney.format(getTaxAmount(usTaxBreakdown.stateRate))}</strong>
                  </p>

                  <p>
                    <span>{t("invoices.print.countyTax")} ({usTaxBreakdown.countyRate}%)</span>
                    <strong>{formMoney.format(getTaxAmount(usTaxBreakdown.countyRate))}</strong>
                  </p>

                  <p>
                    <span>{t("invoices.print.cityTax")} ({usTaxBreakdown.cityRate}%)</span>
                    <strong>{formMoney.format(getTaxAmount(usTaxBreakdown.cityRate))}</strong>
                  </p>

                  <p>
                    <span>{t("invoices.print.totalTaxes")} ({taxRate}%)</span>
                    <strong>{formMoney.format(totals.tax)}</strong>
                  </p>
                </>
              )}

                {/* Retenciones: se restan del total a cobrar */}
                {form.applyRetentions && totals.totalRetentions > 0 && (
                  <>
                    {totals.itbisRetention > 0 && (
                      <p>
                        <span>ITBIS retenido {form.itbisRetentionRate}%</span>
                        <strong>- {formMoney.format(totals.itbisRetention)}</strong>
                      </p>
                    )}

                    {totals.isrRetention > 0 && (
                      <p>
                        <span>Retención ISR {form.isrRetentionRate}%</span>
                        <strong>- {formMoney.format(totals.isrRetention)}</strong>
                      </p>
                    )}

                    <p>
                      <span>Total retenciones</span>
                      <strong>- {formMoney.format(totals.totalRetentions)}</strong>
                    </p>
                  </>
                )}

                <p className="big">
                  <span>{t("invoices.fields.total")}</span>
                  <strong>{formMoney.format(totals.total)}</strong>
                </p>

                <p className="pending">
                  <span>{t("invoices.fields.balance")}</span>
                  <strong>{formMoney.format(totals.balance)}</strong>
                </p>
              </div>
            </section>
          </main>

          
        </div>
      )}

      {quickProductModalOpen && (
  <div
    className="qb-modal-overlay"
    onMouseDown={(event) => {
      if (event.target === event.currentTarget) {
        closeQuickProductModal();
      }
    }}
  >
    <div
      className="qb-quick-product-modal"
      role="dialog"
      aria-modal="true"
    >
      <div className="qb-modal-head">
        <div>
          <span>Inventario</span>
          <h3>Agregar producto o servicio</h3>
          <p>
            Se guardará y se agregará automáticamente a esta factura.
          </p>
        </div>

        <button
          type="button"
          onClick={closeQuickProductModal}
          disabled={savingQuickProduct}
          aria-label="Cerrar"
        >
          <X size={20} />
        </button>
      </div>

      <form onSubmit={saveQuickProduct}>
        <div className="qb-quick-product-body">
          <div className="qb-quick-product-type">
            <button
              type="button"
              className={
                quickProductForm.productType === "product"
                  ? "active"
                  : ""
              }
              onClick={() => changeQuickProductType("product")}
            >
              <span className="qb-quick-product-type-icon">
                <Plus size={18} />
              </span>

              <span>
                <strong>Producto</strong>
                <small>Puede controlar existencias</small>
              </span>
            </button>

            <button
              type="button"
              className={
                quickProductForm.productType === "service"
                  ? "active"
                  : ""
              }
              onClick={() => changeQuickProductType("service")}
            >
              <span className="qb-quick-product-type-icon">
                <FileText size={18} />
              </span>

              <span>
                <strong>Servicio</strong>
                <small>No utiliza inventario</small>
              </span>
            </button>
          </div>

          <div className="qb-quick-product-grid">
            <label className="full">
              Nombre
              <input
                autoFocus
                name="name"
                value={quickProductForm.name}
                onChange={handleQuickProductChange}
                placeholder={
                  quickProductForm.productType === "service"
                    ? "Ej.: Consultoría profesional"
                    : "Ej.: Camiseta negra"
                }
                maxLength={120}
              />
            </label>

            <label>
              Categoría
              <input
                name="category"
                value={quickProductForm.category}
                onChange={handleQuickProductChange}
                placeholder="Ej.: Ropa, servicios..."
                maxLength={120}
              />
            </label>

            <label>
              Unidad
              <select
                name="unit"
                value={quickProductForm.unit}
                onChange={handleQuickProductChange}
                disabled={
                  quickProductForm.productType === "service"
                }
              >
                <option value="unidad">Unidad</option>
                <option value="producto">Producto</option>
                <option value="caja">Caja</option>
                <option value="paquete">Paquete</option>
                <option value="metro">Metro</option>
                <option value="libra">Libra</option>
                <option value="hora">Hora</option>
                <option value="servicio">Servicio</option>
              </select>
            </label>

            <label>
              Precio de costo
              <input
                name="costPrice"
                type="number"
                min="0"
                step="0.01"
                value={quickProductForm.costPrice}
                onChange={handleQuickProductChange}
                placeholder="0.00"
              />
            </label>

            <label>
              Precio de venta
              <input
                name="salePrice"
                type="number"
                min="0"
                step="0.01"
                value={quickProductForm.salePrice}
                onChange={handleQuickProductChange}
                placeholder="0.00"
              />
            </label>

            {quickProductForm.productType === "product" && (
              <label className="full qb-quick-product-check">
                <input
                  name="trackStock"
                  type="checkbox"
                  checked={quickProductForm.trackStock}
                  onChange={handleQuickProductChange}
                />

                <span>
                  <strong>Controlar existencias</strong>
                  <small>
                    Se descontará del inventario al emitir la factura.
                  </small>
                </span>
              </label>
            )}

            {quickProductForm.productType === "product" &&
              quickProductForm.trackStock && (
                <>
                  <label>
                    Existencia inicial
                    <input
                      name="stock"
                      type="number"
                      min="0"
                      step="1"
                      value={quickProductForm.stock}
                      onChange={handleQuickProductChange}
                      placeholder="0"
                    />
                  </label>

                  <label>
                    Stock mínimo
                    <input
                      name="minStock"
                      type="number"
                      min="0"
                      step="1"
                      value={quickProductForm.minStock}
                      onChange={handleQuickProductChange}
                      placeholder="0"
                    />
                  </label>
                </>
              )}

           

            <label className="full">
              Descripción
              <textarea
                name="description"
                value={quickProductForm.description}
                onChange={handleQuickProductChange}
                placeholder="Detalles adicionales del producto o servicio..."
                maxLength={1000}
              />
            </label>
          </div>
        </div>

        <div className="qb-modal-actions">
          <button
            type="button"
            className="qb-secondary-btn"
            onClick={closeQuickProductModal}
            disabled={savingQuickProduct}
          >
            Cancelar
          </button>

          <button
            type="submit"
            className="qb-primary-btn"
            disabled={savingQuickProduct}
          >
            {savingQuickProduct ? (
              <>
                <Loader2 size={17} className="qb-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Plus size={17} />
                Guardar y agregar
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

      

      {customerModalOpen && (
        <div className="qb-modal-overlay">
          <div className="qb-customer-modal">
            <div className="qb-modal-head">
              <div>
                <span>
                  {editingCustomerId
                    ? "Editar cliente"
                    : t("invoices.customer.newCustomer")}
                </span>

                <h3>
                  {editingCustomerId
                    ? "Actualizar información"
                    : t("invoices.customer.addCustomer")}
                </h3>
              </div>

              <button onClick={closeCustomerModal}>
                <X size={20} />
              </button>
            </div>

            <div className="qb-customer-grid">
              <label>
                {t("invoices.fields.nameRequired")}
                <input
                  value={newCustomer.name}
                  onChange={(e) =>
                    setNewCustomer({ ...newCustomer, name: e.target.value })
                  }
                  placeholder={t("invoices.placeholders.customerName")}
                />
              </label>

              <label>
                {t("invoices.fields.rncIdSpaced")}
                <input
                  value={newCustomer.rnc}
                  onChange={(e) =>
                    setNewCustomer({ ...newCustomer, rnc: e.target.value })
                  }
                  placeholder={t("invoices.placeholders.rncId")}
                />
              </label>

              <label>
                {t("invoices.fields.phone")}
                <input
                  value={newCustomer.phone}
                  onChange={(e) =>
                    setNewCustomer({ ...newCustomer, phone: e.target.value })
                  }
                  placeholder="809-000-0000"
                />
              </label>

              <CustomerEmailsField
                className="full"
                value={customerEmails}
                onChange={setCustomerEmails}
              />

              <label className="full">
                {t("invoices.fields.address")}
                <textarea
                  value={newCustomer.address}
                  onChange={(e) =>
                    setNewCustomer({ ...newCustomer, address: e.target.value })
                  }
                  placeholder={t("invoices.placeholders.customerAddress")}
                />
              </label>
            </div>

            <div className="qb-modal-actions">
              <button
                className="qb-secondary-btn"
                onClick={closeCustomerModal}
              >
                {t("invoices.actions.cancel")}
              </button>

              <button
                className="qb-primary-btn"
                onClick={saveCustomer}
              >
                {editingCustomerId
                  ? "Guardar cambios"
                  : `${t("invoices.actions.save")} ${t(
                      "invoices.fields.customer"
                    ).toLowerCase()}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {companyModalOpen && (
        <div className="qb-modal-overlay">
          <div className="qb-customer-modal">
            <div className="qb-modal-head">
              <div>
                <span>{t("invoices.company.title")}</span>
                <h3>{t("invoices.actions.editCompany")}</h3>
              </div>

              <button onClick={() => setCompanyModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <div className="qb-customer-grid">
              <label>
                {t("invoices.fields.companyNameRequired")}
                <input
                  value={companyForm.businessName}
                  onChange={(e) =>
                    setCompanyForm({
                      ...companyForm,
                      businessName: e.target.value,
                    })
                  }
                  placeholder={t("invoices.placeholders.companyName")}
                />
              </label>

              <label>
                {t("invoices.fields.emailShort")}
                <input
                  value={companyForm.email}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, email: e.target.value })
                  }
                  placeholder="empresa@email.com"
                />
              </label>

              {isDO && (
                <label>
                  {t("invoices.fields.rncIdSpaced")}
                  <input
                    value={companyForm.rnc}
                    onChange={(e) =>
                      setCompanyForm({
                        ...companyForm,
                        rnc: e.target.value,
                      })
                    }
                    placeholder={t("invoices.placeholders.rncId")}
                  />
                </label>
              )}

              <label>
                {t("invoices.fields.phone")}
                <input
                  value={companyForm.phone}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, phone: e.target.value })
                  }
                  placeholder="809-000-0000"
                />
              </label>

              <label className="full">
                {t("invoices.fields.address")}
                <textarea
                  value={companyForm.address}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, address: e.target.value })
                  }
                  placeholder={t("invoices.placeholders.companyAddress")}
                />
              </label>
            </div>

            <div className="qb-modal-actions">
              <button
                className="qb-secondary-btn"
                onClick={() => setCompanyModalOpen(false)}
              >
                {t("invoices.actions.cancel")}
              </button>

              <button className="qb-primary-btn" onClick={saveCompany}>
                {t("invoices.actions.save")}
              </button>
            </div>
          </div>
        </div>
      )}


      {previewModalOpen && (
          <div
            className="qb-modal-overlay"
            style={{ "--invoice-color": invoiceColor }}
          >
            <div
              className="qb-invoice-preview-modal"
              style={{ "--invoice-color": invoiceColor }}
            >
              <div className="qb-modal-head">
                <div>
                  <span>{t("invoices.preview.title")}</span>
                  <h3>{t("invoices.preview.confirmTitle")}</h3>
                </div>

                <button onClick={() => setPreviewModalOpen(false)}>
                  <X size={20} />
                </button>
              </div>

              <div className="qb-preview-body">
                <div className="qb-preview-header">
                  <div>
                    <h2 style={{ color: invoiceColor }}>
                      {electronicInvoicingActive
                        ? getFiscalInvoiceTitle(form.invoiceType)
                        : t("invoices.preview.invoiceTitle")}
                    </h2>

                      {electronicInvoicingActive && (
                      <p>
                        <strong>{t("invoices.preview.eNcf")}:</strong>{" "}
                        {t("invoices.preview.willGenerate")}
                      </p>
                    )}
                  </div>

                  <div>
                    <strong>{tenant?.businessName || t("invoices.company.myCompany")}</strong>
                    <p>{tenant?.address || t("invoices.company.addressNotSet")}</p>
                    {isDO && (
                      <p>{t("invoices.preview.rncId")}: {tenant?.rnc || "-"}</p>
                    )}
                    <p>{tenant?.email || ""}</p>
                    <p>{tenant?.phone || ""}</p>
                  </div>
                </div>

               <div className="qb-preview-client">
                  <strong>{t("invoices.fields.customer")}:</strong> {form.customerName || "-"} <br />
                  {isDO && (
                    <>
                      <strong>{t("invoices.preview.rncId")}:</strong> {form.customerRnc || "-"} <br />
                    </>
                  )}
                  <strong>{t("invoices.fields.phone")}:</strong> {form.customerPhone || "-"} <br />
                  <strong>{t("invoices.fields.emailShort")}:</strong> {form.customerEmail || "-"} <br />
                  <strong>{t("invoices.fields.date")}:</strong> {form.invoiceDate || "-"} <br />
                  <strong>{t("invoices.fields.due")}: </strong> {form.dueDate || "-"}

                </div>

                <table
                  className="qb-preview-table"
                  style={{ "--invoice-color": invoiceColor }}
                >
                  <thead>
                    <tr>
                      <th>{t("invoices.items.productService")}</th>
                      <th>{t("invoices.items.description")}</th>
                      <th>{t("invoices.items.qtyShort")}</th>
                      <th>{t("invoices.items.price")}</th>
                      <th>{t("invoices.fields.taxes")}</th>
                      <th>{t("invoices.fields.total")}</th>
                    </tr>
                  </thead>

                  <tbody>
                    {items.map((item, index) => {
                      const product = products.find(
                        (p) => String(p.id) === String(item.productId)
                      );

                      const lineSubtotal = Math.max(
                        Number(item.quantity || 0) * Number(item.price || 0) -
                          Number(item.discount || 0),
                        0
                      );

                      const isTaxable =
                        taxEnabled &&
                        (taxMode === "global" ? true : item.isTaxable !== false);

                      const lineTax = isTaxable ? lineSubtotal * (taxRate / 100) * formTaxFactor : 0;
                      const lineTotal = lineSubtotal + lineTax;

                      const itemName =
                        String(item.productName || product?.name || "").trim() ||
                        String(item.description || "").trim() ||
                        "-";
                      const itemDescription = String(item.description || "").trim();

                      return (
                        <tr key={index}>
                          <td>{itemName}</td>
                          <td className="qb-preview-desc">
                            {itemDescription && itemDescription !== itemName
                              ? itemDescription
                              : "—"}
                          </td>
                          <td>{item.quantity || 0}</td>
                          <td>
                            {formMoney.format(Number(item.price || 0))}
                            {Number(item.discount || 0) > 0 && (
                              <small className="qb-legacy-discount">
                                {t("invoices.items.legacyDiscount", {
                                  value: formMoney.format(Number(item.discount)),
                                })}
                              </small>
                            )}
                          </td>
                          <td>{formMoney.format(lineTax)}</td>
                          <td>{formMoney.format(lineTotal)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

           <div className="qb-preview-footer">
  <div className="qb-preview-notes">
    {form.notes?.trim() && (
      <>
        <strong>Notas</strong>
        <hr />
        <p>{form.notes}</p>
      </>
    )}
  </div>

  <div className="qb-preview-totals">
    <p>
      <span>{t("invoices.fields.subtotal")}</span>
      <strong>{formMoney.format(totals.subtotal)}</strong>
    </p>

    <p>
      <span>{taxLabel} ({taxRateLabel(form.taxBasePercent)})</span>
      <strong>{formMoney.format(totals.tax)}</strong>
    </p>

    {form.applyRetentions && (
      <>
        {totals.itbisRetention > 0 && (
          <p>
            <span>ITBIS retenido {form.itbisRetentionRate}%</span>
            <strong>- {formMoney.format(totals.itbisRetention)}</strong>
          </p>
        )}

        {totals.isrRetention > 0 && (
          <p>
            <span>Retención ISR {form.isrRetentionRate}%</span>
            <strong>- {formMoney.format(totals.isrRetention)}</strong>
          </p>
        )}

        <p>
          <span>Total retenciones</span>
          <strong>- {formMoney.format(totals.totalRetentions)}</strong>
        </p>
      </>
    )}

    <p className="big">
      <span>{t("invoices.fields.total")}</span>
      <strong>{formMoney.format(totals.total)}</strong>
    </p>

    <p>
      <span>{t("invoices.fields.balance")}</span>
      <strong>{formMoney.format(totals.balance)}</strong>
    </p>
  </div>
</div>
</div>

            <div className="qb-modal-actions">
                <button
                  className="qb-secondary-btn"
                  onClick={() => setPreviewModalOpen(false)}
                >
                  {t("invoices.actions.backToEdit")}
                </button>

                <button
                    type="button"
                    className="qb-primary-btn"
                    style={{
                      backgroundColor: invoiceColor,
                      borderColor: invoiceColor,
                    }}
                    disabled={saving || hasStockError}
                    onClick={() => saveInvoice("issued")}
                  >
                  {saving ? <Loader2 size={16} className="qb-spin" /> : <FileText size={16} />}
                  {saving
                    ? electronicInvoicingActive
                      ? "Emitiendo e-CF..."
                      : "Generando factura..."
                    : electronicInvoicingActive
                    ? "Emitir e-CF"
                    : "Generar factura"}
                </button>
              </div>
            </div>
          </div>
        )}
        {saving && (
          <div className="qb-saving-overlay">
            <div className="qb-saving-box">
              <div className="qb-saving-loader">
                <Loader2 size={34} className="qb-spin" />
              </div>

              <strong>
                {savingDraft
                  ? "Guardando borrador..."
                  : electronicInvoicingActive
                    ? "Emitiendo e-CF..."
                    : "Generando factura..."}
              </strong>

              <p>
                {savingDraft
                  ? "El borrador no se envía a la DGII. El e-CF se genera cuando emitas la factura."
                  : electronicInvoicingActive
                    ? "Estamos generando la factura electrónica y enviándola a la DGII."
                    : "Estamos generando la factura. Esto puede tardar unos segundos."}
              </p>
            </div>
          </div>
        )}
    </div>
    
  );
}

