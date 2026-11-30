import QRCode from "qrcode";
import { downloadHtmlAsPdf } from "./downloadPdf";
import { escapeHtml, formatNoteDate as formatDate } from "./fiscalNotePdf";

/*
 * Representación impresa del comprobante de compras (E41). La emite la
 * empresa (emisor) a nombre del proveedor; se le entrega al proveedor
 * junto con el pago neto (total menos retenciones).
 */

const money = new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" });

export const PURCHASE_LINE_KINDS = { good: "Bien", service: "Servicio" };

// El comprobante no llegó a la DGII y se puede reintentar
export const isFailedVoucher = (voucher) =>
  !voucher.dgiiQrUrl && /^(error|pendiente)/i.test(String(voucher.electronicInvoiceStatus || ""));

export const downloadPurchaseVoucherPdf = async (voucher, tenant) => {
  const qrDataUrl = voucher.dgiiQrUrl
    ? await QRCode.toDataURL(voucher.dgiiQrUrl, { margin: 1, width: 220 })
    : null;
  const color = tenant?.primaryColor || "#00a99d";

  const rows = (voucher.lines || [])
    .map(
      (line) => `
        <tr>
          <td>${escapeHtml(line.productName)}</td>
          <td>${PURCHASE_LINE_KINDS[line.kind] || "Bien"}</td>
          <td>${Number(line.quantity)}</td>
          <td>${money.format(Number(line.unitPrice))}</td>
          <td>${line.taxRate ? `${line.taxRate}%` : "Exento"}</td>
          <td>${money.format(Number(line.total))}</td>
        </tr>`
    )
    .join("");

  const html = `
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; padding: 28px; font-size: 13px; }
          .header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 3px solid ${color}; padding-bottom: 14px; }
          h1 { margin: 0 0 8px; color: ${color}; font-size: 20px; }
          p { margin: 3px 0; }
          .box { background: #f8fafc; padding: 12px 16px; border-radius: 10px; margin: 16px 0; line-height: 1.6; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th, td { border-bottom: 1px solid #e5e7eb; padding: 9px; text-align: left; }
          th { background: #f8fafc; }
          .totals { margin-left: auto; width: 300px; margin-top: 14px; }
          .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
          .totals .total { font-weight: bold; border-top: 1px solid #cbd5e1; padding-top: 8px; }
          .totals .net { font-weight: bold; font-size: 15px; border-top: 1px solid #cbd5e1; padding-top: 8px; }
          .qr { text-align: center; margin-top: 22px; font-size: 11px; color: #475569; }
          .qr img { width: 110px; height: 110px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            ${tenant?.logoDataUrl ? `<img src="${tenant.logoDataUrl}" style="max-width:120px;max-height:70px;object-fit:contain;margin-bottom:10px;" />` : ""}
            <h1>COMPROBANTE DE COMPRAS ELECTRÓNICO</h1>
            <p><strong>e-NCF:</strong> ${escapeHtml(voucher.eNcf || "Pendiente")}</p>
            ${voucher.sequenceExpirationDate ? `<p><strong>Fecha de vencimiento de la secuencia:</strong> ${formatDate(voucher.sequenceExpirationDate)}</p>` : ""}
            <p><strong>Fecha de emisión:</strong> ${formatDate(voucher.voucherDate)}</p>
          </div>
          <div>
            <strong>${escapeHtml(tenant?.legalName || tenant?.businessName || "")}</strong><br/>
            ${escapeHtml(tenant?.address || "")}<br/>
            RNC: ${escapeHtml(tenant?.rnc || "-")}<br/>
            ${escapeHtml(tenant?.phone || "")}
          </div>
        </div>

        <div class="box">
          <strong>Proveedor:</strong> ${escapeHtml(voucher.supplierName)}<br/>
          <strong>Cédula/RNC:</strong> ${escapeHtml(voucher.supplierRnc)}<br/>
          <strong>Pago:</strong> ${voucher.paymentStatus === "pending" ? `A crédito${voucher.dueDate ? `, vence ${formatDate(voucher.dueDate)}` : ""}` : "Contado"}
          ${voucher.notes ? `<br/><strong>Nota:</strong> ${escapeHtml(voucher.notes)}` : ""}
        </div>

        <table>
          <thead><tr><th>Descripción</th><th>Tipo</th><th>Cant.</th><th>Precio</th><th>ITBIS</th><th>Total</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>

        <div class="totals">
          <div><span>Subtotal</span><strong>${money.format(Number(voucher.subtotal))}</strong></div>
          <div><span>ITBIS</span><strong>${money.format(Number(voucher.tax))}</strong></div>
          <div class="total"><span>Total</span><strong>${money.format(Number(voucher.total))}</strong></div>
          <div><span>ITBIS retenido</span><strong>-${money.format(Number(voucher.itbisRetention))}</strong></div>
          <div><span>ISR retenido</span><strong>-${money.format(Number(voucher.isrRetention))}</strong></div>
          <div class="net"><span>Neto pagado al proveedor</span><strong>${money.format(Number(voucher.netPayable))}</strong></div>
        </div>

        ${
          qrDataUrl
            ? `<div class="qr">
                <img src="${qrDataUrl}" alt="Código QR" />
                <p>Consulte este comprobante en la DGII</p>
                ${voucher.securityCode ? `<p><strong>Código de seguridad:</strong> ${escapeHtml(voucher.securityCode)}</p>` : ""}
                ${voucher.signedDate ? `<p><strong>Fecha de firma digital:</strong> ${escapeHtml(voucher.signedDate)}</p>` : ""}
              </div>`
            : ""
        }
      </body>
    </html>`;

  await downloadHtmlAsPdf(html, voucher.eNcf || `comprobante-compra-${voucher.id}`);
};
