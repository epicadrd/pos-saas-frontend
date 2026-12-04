import { useEffect, useState } from "react";
import { FileCheck2, LogOut } from "lucide-react";
import { api } from "../api/axios";
import { LEGAL_DOCUMENTS } from "../legal/legalContent";
import "../styles/legal.css";

/*
 * Pide aceptar los documentos legales vigentes antes de usar Aventra.
 * El servidor guarda la constancia (usuario, versión, fecha, IP).
 */
export default function LegalGate({ onLogout }) {
  const [status, setStatus] = useState(null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api
      .get("/legal/status")
      .then(({ data }) => {
        if (active) setStatus(data);
      })
      // Si no se puede consultar, no se bloquea el trabajo; se pedirá luego
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  if (!status || status.accepted) return null;

  const accept = async () => {
    try {
      setSaving(true);
      setError("");
      const { data } = await api.post("/legal/accept", { version: status.version });
      setStatus(data);
    } catch (err) {
      if (err.response?.status === 409) {
        window.location.reload();
        return;
      }
      setError(err.response?.data?.message || "No se pudo guardar la aceptación. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="legal-gate" role="dialog" aria-modal="true" aria-labelledby="legal-gate-title">
      <div className="legal-gate-card">
        <span className="legal-gate-icon">
          <FileCheck2 size={26} />
        </span>

        <h2 id="legal-gate-title">Actualizamos nuestros términos</h2>
        <p>
          Para seguir usando Aventra, lee y acepta los documentos que regulan el servicio. Puedes
          abrir cada uno en una pestaña nueva:
        </p>

        <ul className="legal-gate-list">
          {LEGAL_DOCUMENTS.map((doc) => (
            <li key={doc.slug}>
              <a href={`/legal/${doc.slug}`} target="_blank" rel="noreferrer">
                {doc.title}
              </a>
            </li>
          ))}
        </ul>

        <label className="legal-gate-check">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          <span>
            He leído y acepto los Términos y condiciones, la Política de privacidad, la Política de uso
            aceptable, la Política de reembolsos y cancelaciones y el Acuerdo de Nivel de Servicio.
          </span>
        </label>

        {error && <p className="legal-gate-error">{error}</p>}

        <div className="legal-gate-actions">
          <button type="button" className="legal-gate-logout" onClick={onLogout}>
            <LogOut size={16} /> Cerrar sesión
          </button>
          <button type="button" className="legal-gate-accept" disabled={!checked || saving} onClick={accept}>
            {saving ? "Guardando..." : "Aceptar y continuar"}
          </button>
        </div>

        <small>Quedará constancia de tu aceptación con tu usuario, la fecha y la hora.</small>
      </div>
    </div>
  );
}
