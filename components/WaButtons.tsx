'use client';
import { useState } from 'react';
import { waLink } from '@/lib/phone';
import type { WaNotice } from '@/lib/textos';
import { logWhatsAppOpened } from '@/app/admin/actions';

/**
 * Botón "Avisar por WhatsApp": abre el chat de la alumna con el mensaje ya escrito.
 * La entrenadora solo toca Enviar en WhatsApp. Queda anotado en el historial de Avisos.
 */
export function WaButton({ n, label = 'Avisar por WhatsApp' }: { n: WaNotice; label?: string }) {
  const [done, setDone] = useState(!!n.done);
  const href = waLink(n.phone, n.text);
  if (!href) return <span className="muted" style={{ fontSize: '.82rem' }}>Sin WhatsApp cargado</span>;
  return (
    <a className={`btn sm ${done ? '' : 'wa'}`} href={href} target="_blank" rel="noopener noreferrer" title={n.text}
      onClick={() => { setDone(true); logWhatsAppOpened(n.studentId, n.type, n.text).catch(() => {}); }}>
      {done ? '✓ Avisada · reenviar' : label}
    </a>
  );
}

/** Lista de botones para avisar a varias alumnas después de guardar un cambio. */
export default function WaButtons({ notices, title = 'Avisar por WhatsApp' }: { notices: WaNotice[]; title?: string }) {
  if (!notices.length) return null;
  return (
    <div className="wa-box">
      <div className="wa-box-h"><strong>{title}</strong>
        <span className="muted" style={{ fontSize: '.82rem' }}>Se abre WhatsApp con el mensaje listo: solo tocá Enviar.</span></div>
      <p className="wa-preview">{notices[0].text}</p>
      <div className="list">
        {notices.map((n) => (
          <div className="row" key={n.studentId + n.type}><span>{n.name}</span><WaButton n={n} /></div>
        ))}
      </div>
    </div>
  );
}
