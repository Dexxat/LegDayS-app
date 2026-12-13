import nodemailer, { type Transporter } from 'nodemailer';
import { siteUrl } from '@/lib/textos';

/**
 * Envío de mails a las alumnas. Hay dos formas, se usa la primera que esté configurada en Vercel:
 *
 * 1) Resend, desde el dominio propio: RESEND_API_KEY + EMAIL_FROM ("LegDay <avisos@legdays.app>").
 *    El dominio legdays.app tiene que estar verificado en resend.com → Domains.
 * 2) Gmail de la entrenadora (alternativa sin dominio): GMAIL_USER + GMAIL_APP_PASSWORD
 *    (contraseña de aplicación de 16 letras, se crea en myaccount.google.com/apppasswords).
 *
 * EMAIL_REPLY_TO (opcional): a dónde llegan las respuestas de las alumnas.
 * EMAIL_DRY_RUN=true: no envía nada, solo lo deja en el historial como "simulado".
 */

export type EmailResult = { ok: boolean; simulated?: boolean; error?: string };

export const emailProvider = (): 'resend' | 'gmail' | null =>
  process.env.RESEND_API_KEY ? 'resend' : process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD ? 'gmail' : null;
export const isEmailDryRun = () => process.env.EMAIL_DRY_RUN === 'true';
export const isValidEmail = (e: string | null | undefined) => !!e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Mail simple con la marca de LegDay y un botón para entrar a la web. */
export function emailHtml(text: string) {
  const url = siteUrl();
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:28px">
<tr><td style="font-size:22px;font-weight:800;letter-spacing:.02em;padding-bottom:16px">LegDay</td></tr>
<tr><td style="font-size:16px;line-height:1.5;padding-bottom:24px">${esc(text)}</td></tr>
<tr><td><a href="${esc(url)}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:8px">Entrar a LegDay</a></td></tr>
<tr><td style="font-size:12px;color:#71717a;padding-top:24px">Recibís este mail porque sos alumna de LegDay.</td></tr>
</table></td></tr></table></body></html>`;
}

let transport: Transporter | null = null;
const gmail = () => (transport ??= nodemailer.createTransport({
  service: 'gmail',
  auth: { user: process.env.GMAIL_USER, pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '') },
}));

const fromName = () => process.env.EMAIL_FROM_NAME || 'LegDay';

async function viaResend(to: string, subject: string, text: string): Promise<EmailResult> {
  const body = JSON.stringify({
    from: process.env.EMAIL_FROM || `${fromName()} <avisos@legdays.app>`,
    to: [to], subject, text, html: emailHtml(text),
    ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body,
    });
    if (res.ok) return { ok: true };
    // Demasiados envíos seguidos: se espera un poco y se reintenta.
    if (res.status === 429 && attempt < 2) { await new Promise((r) => setTimeout(r, 1200)); continue; }
    const json: any = await res.json().catch(() => ({}));
    return { ok: false, error: describeResendError(res.status, json?.message) };
  }
  return { ok: false, error: 'Resend rechazó el envío por exceso de mails seguidos.' };
}

function describeResendError(status: number, msg?: string) {
  if (status === 401 || status === 403) {
    if (/domain|verify/i.test(msg || '')) return 'El dominio legdays.app todavía no está verificado en Resend (resend.com → Domains). ' + (msg || '');
    return 'La clave de Resend (RESEND_API_KEY) no es válida. ' + (msg || '');
  }
  return `Resend no pudo enviar el mail (${status}). ${msg || ''}`.trim();
}

async function viaGmail(to: string, subject: string, text: string): Promise<EmailResult> {
  try {
    await gmail().sendMail({
      from: { name: fromName(), address: process.env.GMAIL_USER! },
      to, subject, text, html: emailHtml(text),
      ...(process.env.EMAIL_REPLY_TO ? { replyTo: process.env.EMAIL_REPLY_TO } : {}),
    });
    return { ok: true };
  } catch (e: any) {
    const m = String(e?.message || e);
    if (/535|Username and Password not accepted|Invalid login/i.test(m))
      return { ok: false, error: 'Gmail no aceptó el usuario o la contraseña de aplicación (GMAIL_USER / GMAIL_APP_PASSWORD).' };
    if (/5\.4\.5|quota|limit/i.test(m)) return { ok: false, error: 'Gmail llegó al límite diario de envíos. Se puede reintentar mañana.' };
    return { ok: false, error: 'Gmail no pudo enviar el mail: ' + m };
  }
}

export async function sendEmail(to: string, subject: string, text: string): Promise<EmailResult> {
  if (!isValidEmail(to)) return { ok: false, error: 'La alumna no tiene un mail válido cargado.' };
  if (isEmailDryRun()) return { ok: true, simulated: true };
  const p = emailProvider();
  if (p === 'resend') return viaResend(to.trim(), subject, text);
  if (p === 'gmail') return viaGmail(to.trim(), subject, text);
  return { ok: false, error: 'Los mails todavía no están configurados en Vercel (falta RESEND_API_KEY).' };
}
