import nodemailer from 'nodemailer';
import { formatMoneyFromCents, type CurrencyCode } from './currency.ts';
import { gatewayLabel, type PaymentGateway } from './types.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailReceiptPayload {
  receiptNumber: string;
  donorName: string;
  donorEmail: string;
  campaignTitle: string;
  amountOriginalCents: number;
  currency: CurrencyCode;
  amountUsdCents: number;
  gateway: PaymentGateway;
  gatewayReference: string;
  frequency: string;
  taxYear: number;
  createdAt: Date;
  manageToken?: string;
}

export interface EmailReceiptResult {
  deliveryStatus: 'sent' | 'logged_no_smtp' | 'failed';
  subject: string;
  taxJurisdiction: string;
}

export async function sendTaxReceiptEmail(
  payload: EmailReceiptPayload,
): Promise<EmailReceiptResult> {
  const subject = `Official Contribution Receipt ${payload.receiptNumber} — Nelly Noels for Mathare North ward MCA`;
  const taxJurisdiction = 'Campaign Contribution Ledger Record';
  const smtpHost = process.env['SMTP_HOST']?.trim();
  const smtpUser = process.env['SMTP_USER']?.trim();
  const smtpPass = process.env['SMTP_PASS']?.trim();
  const smtpPort = Number(process.env['SMTP_PORT'] || 587);
  const smtpFrom = process.env['SMTP_FROM']?.trim() || 'receipts@matharenorth.org';

  if (!smtpHost || !smtpUser || !smtpPass) {
    return {
      deliveryStatus: 'logged_no_smtp',
      subject,
      taxJurisdiction,
    };
  }

  const formattedOriginal = formatMoneyFromCents(payload.amountOriginalCents, payload.currency);
  const formattedUsd = formatMoneyFromCents(payload.amountUsdCents, 'USD');
  const dateStr = payload.createdAt.toISOString().slice(0, 10);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; color: #151514; background: #F9F8F6; padding: 32px;">
      <div style="background: #FFFFFF; border: 1px solid #E5E2DB; padding: 32px;">
        <p style="font-size: 12px; color: #14532D; margin: 0 0 8px;">Nelly Noels for Mathare North ward MCA · Official Contribution Receipt</p>
        <h1 style="font-size: 26px; margin: 0 0 24px; font-weight: 600;">Thank you, ${escapeHtml(payload.donorName)}</h1>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; border-top: 1px solid #E5E2DB;">
          <tr><td style="padding: 10px 0; color: #52514C;">Receipt Number</td><td style="padding: 10px 0; text-align: right; font-family: monospace;">${escapeHtml(payload.receiptNumber)}</td></tr>
          <tr><td style="padding: 10px 0; color: #52514C; border-top: 1px solid #F1EFEA;">Date</td><td style="padding: 10px 0; text-align: right; border-top: 1px solid #F1EFEA;">${escapeHtml(dateStr)}</td></tr>
          <tr><td style="padding: 10px 0; color: #52514C; border-top: 1px solid #F1EFEA;">Campaign Priority</td><td style="padding: 10px 0; text-align: right; border-top: 1px solid #F1EFEA;">${escapeHtml(payload.campaignTitle)}</td></tr>
          <tr><td style="padding: 10px 0; color: #52514C; border-top: 1px solid #F1EFEA;">Amount Paid</td><td style="padding: 10px 0; text-align: right; font-weight: 600; border-top: 1px solid #F1EFEA;">${escapeHtml(formattedOriginal)} (${escapeHtml(formattedUsd)} USD eq.)</td></tr>
          <tr><td style="padding: 10px 0; color: #52514C; border-top: 1px solid #F1EFEA;">Payment Method</td><td style="padding: 10px 0; text-align: right; border-top: 1px solid #F1EFEA;">${escapeHtml(gatewayLabel(payload.gateway))}</td></tr>
          <tr><td style="padding: 10px 0; color: #52514C; border-top: 1px solid #F1EFEA;">Reference</td><td style="padding: 10px 0; text-align: right; font-family: monospace; border-top: 1px solid #F1EFEA;">${escapeHtml(payload.gatewayReference)}</td></tr>
          <tr><td style="padding: 10px 0; color: #52514C; border-top: 1px solid #F1EFEA;">Cadence</td><td style="padding: 10px 0; text-align: right; border-top: 1px solid #F1EFEA;">${escapeHtml(payload.frequency)}</td></tr>
        </table>
        ${
          payload.manageToken
            ? `<p style="margin: 20px 0 0; font-size: 13px; color: #52514C;">Recurring Management Token: <strong style="font-family: monospace;">${escapeHtml(payload.manageToken)}</strong>. Use this token on the Recurring Giving page to pause, resume, or cancel anytime.</p>`
            : ''
        }
        <p style="margin: 24px 0 0; font-size: 12px; color: #6C6A63; line-height: 1.5;">
          This acknowledgment records a voluntary contribution to the Mathare North Ward MCA mobilization effort. No goods or services were provided in exchange. Please note that political campaign contributions are generally not tax-deductible as charitable donations. Classification: ${escapeHtml(taxJurisdiction)} (${payload.taxYear}).
        </p>
      </div>
    </div>
  `;

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    await transporter.sendMail({
      from: smtpFrom,
      to: payload.donorEmail,
      subject,
      html,
      text: `Nelly Noels for Mathare North ward MCA Official Contribution Receipt ${payload.receiptNumber}\nSupporter: ${payload.donorName}\nPriority Fund: ${payload.campaignTitle}\nAmount: ${formattedOriginal} (${formattedUsd} USD eq.)\nGateway: ${gatewayLabel(payload.gateway)}\nReference: ${payload.gatewayReference}\nYear: ${payload.taxYear}\nVoluntary campaign contribution. Generally not tax-deductible as a charitable donation.`,
    });
    return {
      deliveryStatus: 'sent',
      subject,
      taxJurisdiction,
    };
  } catch (error) {
    console.error('SMTP email receipt failed:', error);
    return {
      deliveryStatus: 'failed',
      subject,
      taxJurisdiction,
    };
  }
}
