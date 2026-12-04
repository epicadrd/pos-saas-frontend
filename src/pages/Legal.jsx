import { useEffect } from "react";
import { Link, Navigate, NavLink, useParams } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import { LEGAL_DOCUMENTS, LEGAL_INFO } from "../legal/legalContent";
import "../styles/legal.css";

/*
 * Documentos legales públicos: /legal/terminos, /legal/privacidad,
 * /legal/uso-aceptable, /legal/reembolsos y /legal/sla.
 */
export default function Legal() {
  const { slug } = useParams();
  const document = LEGAL_DOCUMENTS.find((doc) => doc.slug === slug);

  useEffect(() => {
    if (document) window.document.title = `${document.title} · Aventra`;
    window.scrollTo(0, 0);
  }, [document]);

  if (!document) return <Navigate to={`/legal/${LEGAL_DOCUMENTS[0].slug}`} replace />;

  return (
    <div className="legal-page">
      <header className="legal-topbar">
        <Link to="/" className="legal-brand">
          <img src="/IconoAventra.png" alt="" />
          <span>Aventra</span>
        </Link>
        <Link to="/login" className="legal-back">
          <ArrowLeft size={16} /> Ir a Aventra
        </Link>
      </header>

      <div className="legal-layout">
        <nav className="legal-nav" aria-label="Documentos legales">
          {LEGAL_DOCUMENTS.map((doc) => (
            <NavLink key={doc.slug} to={`/legal/${doc.slug}`}>
              {doc.title}
            </NavLink>
          ))}
        </nav>

        <article className="legal-document">
          <div className="legal-document-head">
            <div>
              <h1>{document.title}</h1>
              <p className="legal-updated">Última actualización: {LEGAL_INFO.lastUpdated}</p>
            </div>
            <button type="button" className="legal-print" onClick={() => window.print()}>
              <Printer size={16} /> Imprimir
            </button>
          </div>

          <p className="legal-intro">{document.intro}</p>

          {document.sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>

              {section.paragraphs?.map((text) => <p key={text}>{text}</p>)}

              {section.table && (
                <div className="legal-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {section.table.head.map((cell) => (
                          <th key={cell}>{cell}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((row) => (
                        <tr key={row[0]}>
                          {row.map((cell) => (
                            <td key={cell}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {section.list && (
                <ul>
                  {section.list.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}

              {section.after?.map((text) => <p key={text}>{text}</p>)}
            </section>
          ))}

          <footer className="legal-contact">
            <strong>Aventra es una marca registrada de {LEGAL_INFO.companyName}</strong>
            <span>{LEGAL_INFO.email}</span>
          </footer>
        </article>
      </div>
    </div>
  );
}
