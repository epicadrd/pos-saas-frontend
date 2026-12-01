import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { api } from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { isDominicanTenant } from "../utils/taxConfig";

/*
 * Aviso automático cuando la DGII está intermitente. El servidor lo detecta
 * por los errores de conexión de los envíos; mientras dure, los
 * comprobantes se reenvían solos y el cliente no debe rehacerlos.
 */

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const DISMISS_KEY = "dgiiIncidentDismissed";

const readDismissed = () => {
  try {
    return sessionStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
};

export default function DgiiStatusBanner() {
  const { tenant } = useAuth();
  const [status, setStatus] = useState(null);
  const [dismissed, setDismissed] = useState(readDismissed);

  const enabled = isDominicanTenant(tenant) && tenant?.electronicInvoicingEnabled === true;

  useEffect(() => {
    if (!enabled) return undefined;

    let active = true;

    const check = () =>
      api
        .get("/electronic-invoices/dgii-status")
        .then(({ data }) => {
          if (active) setStatus(data);
        })
        .catch(() => null);

    check();
    const timer = setInterval(check, CHECK_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [enabled]);

  if (!enabled || !status?.degraded || dismissed === status.since) return null;

  const dismiss = () => {
    setDismissed(status.since);
    try {
      sessionStorage.setItem(DISMISS_KEY, status.since || "");
    } catch {
      // Sin almacenamiento: se oculta solo en esta vista
    }
  };

  return (
    <div className="dgii-status-banner" role="status">
      <AlertTriangle size={20} className="dgii-status-banner-icon" />
      <div>
        <strong>La DGII está presentando intermitencias</strong>
        <p>
          Puede seguir facturando con normalidad. Aventra reintenta automáticamente los
          comprobantes hasta que la DGII los acepte, y las facturas que queden "Pendiente" reciben
          su comprobante solas cuando vuelva la conexión.
          <b> No es necesario reenviarlas, anularlas ni hacerlas de nuevo.</b>
        </p>
      </div>
      <button type="button" className="dgii-status-banner-close" onClick={dismiss} aria-label="Cerrar aviso">
        <X size={16} />
      </button>
    </div>
  );
}
