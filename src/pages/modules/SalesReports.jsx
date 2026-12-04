import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCcw } from "lucide-react";
import SalesReport from "../../components/SalesReport";

/*
 * Página del reporte de ventas: el detalle completo por tipo de comprobante
 * con exportación a Excel y PDF. El rango viaja en la URL (?from=&to=).
 */

const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));

const localDate = (date) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const defaultRange = () => {
  const now = new Date();
  return { from: localDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: localDate(now) };
};

export default function SalesReports() {
  const [searchParams, setSearchParams] = useSearchParams();
  const fallback = defaultRange();

  const range = {
    from: isDate(searchParams.get("from")) ? searchParams.get("from") : fallback.from,
    to: isDate(searchParams.get("to")) ? searchParams.get("to") : fallback.to,
  };

  const [filters, setFilters] = useState(range);
  const [refreshKey, setRefreshKey] = useState(0);

  const apply = () => {
    setSearchParams({ from: filters.from, to: filters.to }, { replace: true });
    setRefreshKey((key) => key + 1);
  };

  return (
    <div className="reports-page">
      <section className="reports-hero">
        <div>
          <Link className="reports-hero-back" to="/dashboard/contabilidad/reportes">
            <ArrowLeft size={16} /> Volver a reportes
          </Link>
          <span>Contabilidad</span>
          <h2>Reporte de ventas</h2>
          <p>
            Todas las ventas del período separadas por tipo de comprobante, con su método de
            pago. Descárgalo en Excel o PDF para el contador.
          </p>
        </div>

        <div className="reports-actions">
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
          />
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
          />
          <button type="button" onClick={apply}>
            <RefreshCcw size={18} />
            Actualizar
          </button>
        </div>
      </section>

      <SalesReport key={`${range.from}-${range.to}-${refreshKey}`} from={range.from} to={range.to} />
    </div>
  );
}
