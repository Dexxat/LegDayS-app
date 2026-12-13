import Pill from '@/components/Pill';
import Flash from '@/components/Flash';
import { WaButton } from '@/components/WaButtons';
import { createClient, type Profile } from '@/lib/supabase/server';
import { loadHolidays } from '@/lib/avisos';
import { emailProvider, isEmailDryRun } from '@/lib/email';
import { isApiEnabled } from '@/lib/whatsapp';
import { fmtDateLong, fmtStamp, reminderDate, todayAR } from '@/lib/dates';
import { reminderNotice, type SentLog } from '@/lib/textos';
import { sendRemindersNow } from '../actions';

const TYPE_LABEL: Record<string, string> = { actualizacion: 'Actualización', recordatorio: 'Vencimiento', vencida: 'Cuota vencida', pago: 'Pago', bienvenida: 'Bienvenida' };

/** Estado de cada aviso del historial, según por dónde salió. */
function state(m: { channel?: string; status: string; wa_message_id: string | null }): { k: 'ok' | 'warn' | 'bad'; t: string } {
  if (m.status === 'simulado' || m.wa_message_id === 'dry-run') return { k: 'warn', t: 'Simulado · no se envió (modo prueba)' };
  if (m.status === 'failed' || m.status === 'error') return { k: 'bad', t: 'No salió' };
  if (m.channel === 'email') return { k: 'ok', t: 'Mail enviado' };
  if (m.status === 'manual') return { k: 'ok', t: 'WhatsApp abierto por vos' };
  // API de Meta (cuando esté prendida): "sent" solo dice que Meta lo aceptó; la entrega la confirma el webhook.
  if (m.status === 'read') return { k: 'ok', t: 'Leído' };
  if (m.status === 'delivered') return { k: 'ok', t: 'Entregado' };
  return { k: 'warn', t: 'Enviado · sin confirmación de entrega' };
}

export default async function Avisos({ searchParams: sp }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const searchParams = await sp;
  const supabase = await createClient();
  const today = todayAR();
  const [{ data: st }, { data: msgs }, holidays, { data: waLog }] = await Promise.all([
    supabase.from('profiles').select('*').eq('role', 'alumna').eq('active', true).not('next_due', 'is', null).order('next_due'),
    supabase.from('messages').select('*').order('created_at', { ascending: false }).limit(60),
    loadHolidays(),
    supabase.from('messages').select('student_id, type, created_at').eq('channel', 'whatsapp').eq('status', 'manual')
      .in('type', ['recordatorio', 'vencida']).gte('created_at', new Date(Date.now() - 45 * 864e5).toISOString()),
  ]);
  const students = (st || []) as Profile[];
  const log = (waLog || []) as SentLog[];
  const name = (id: string) => students.find((s) => s.id === id)?.full_name || '';
  const provider = emailProvider();
  const noEmail = students.filter((s) => !s.email).length;

  return (
    <>
      <div className="page-head">
        <div><h1>Avisos</h1><p className="muted">Mail automático 2 días hábiles antes del vencimiento (todos los días a las 9:00) y en cada actualización. El WhatsApp lo mandás vos con un toque: se abre con el mensaje listo.</p></div>
        <form action={sendRemindersNow}><button className="btn primary" type="submit">Revisar y enviar mails ahora</button></form>
      </div>
      <Flash sp={searchParams} />
      {!provider && <p className="banner" style={{ marginBottom: '1rem' }}><strong>Los mails todavía no están configurados.</strong> Cargá <code>RESEND_API_KEY</code>, <code>EMAIL_FROM</code> y <code>EMAIL_REPLY_TO</code> en Vercel y volvé a publicar (Deployments → Redeploy). Mientras tanto, usá los botones de WhatsApp.</p>}
      {isEmailDryRun() && <p className="banner" style={{ marginBottom: '1rem' }}><strong>Modo prueba de mails activo:</strong> quedan en el historial pero no se envían. Para enviarlos, poné <code>EMAIL_DRY_RUN=false</code> en Vercel y volvé a publicar.</p>}
      {noEmail > 0 && <p className="banner" style={{ marginBottom: '1rem' }}>{noEmail === 1 ? 'Hay 1 alumna' : `Hay ${noEmail} alumnas`} sin mail cargado: no le llegan los avisos por mail. Cargalo en Alumnas → Editar.</p>}
      <div className="cols">
        <section className="panel"><h2>Próximos vencimientos</h2><div className="tbl-wrap"><table>
          <thead><tr><th>Alumna</th><th>Vence</th><th>Aviso</th><th>Mail</th><th>WhatsApp</th></tr></thead>
          <tbody>{students.map((s) => {
            const r = reminderDate(s.next_due!, holidays);
            const mail = !s.email ? <span className="muted" style={{ fontSize: '.85rem' }}>Sin mail</span>
              : s.reminder_sent_for === s.next_due ? <Pill k="ok">Enviado</Pill>
              : today > s.next_due! ? <Pill k="bad">Vencida</Pill>
              : today >= r ? <Pill k="warn">Sale hoy</Pill>
              : <span className="muted" style={{ fontSize: '.85rem' }}>Programado</span>;
            const n = reminderNotice(s, holidays, log, today);
            return <tr key={s.id}><td>{s.full_name}</td><td className="num" style={{ whiteSpace: 'nowrap' }}>{fmtDateLong(s.next_due!)}</td>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{fmtDateLong(r)}</td><td>{mail}</td>
              <td>{n ? <WaButton n={n} label="Recordar" /> : <span className="muted" style={{ fontSize: '.85rem' }}>Desde el {fmtDateLong(r)}</span>}</td></tr>;
          })}
          {!students.length && <tr><td colSpan={5} className="empty">No hay alumnas activas con vencimiento cargado.</td></tr>}</tbody></table></div></section>
        <section className="panel"><h2>Historial de avisos</h2><div className="wa-log">
          {(msgs || []).map((m: any) => (
            <div className="wa" key={m.id}>
              <div className="meta"><span><strong>{name(m.student_id) || 'Alumna'}</strong></span><span className="num">{fmtStamp(m.created_at)}</span></div>
              <span style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="tag">{m.channel === 'email' ? 'Mail' : 'WhatsApp'} · {TYPE_LABEL[m.type] || m.type}</span>
                <Pill k={state(m).k}>{state(m).t}</Pill>
              </span>
              <span className="txt">{m.body}</span>
              {m.error && <span style={{ fontSize: '.78rem', color: 'var(--bad)' }}>{m.error}</span>}
            </div>))}
          {!(msgs || []).length && <p className="empty">Todavía no se enviaron avisos.</p>}
        </div></section>
      </div>
      {isApiEnabled() && <p className="muted" style={{ fontSize: '.8rem' }}>La API de WhatsApp de Meta está prendida: además de los botones, los avisos salen solos por WhatsApp.</p>}
    </>
  );
}
