/**
 * Deja solo dígitos. Para Argentina, WhatsApp espera 549 + característica sin 0 + número sin 15
 * (10 dígitos nacionales). Acepta también formatos locales como "011 15 5523-8841" o "11 5523-8841".
 */
export function normalizePhone(raw: string) {
  let d = (raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  let national: string;
  if (d.startsWith('549')) national = d.slice(3);
  else if (d.startsWith('54')) national = d.slice(2);
  else national = d.replace(/^0/, '');
  if (national.length === 12) {
    // Tiene el "15" después de la característica (que puede ser de 2, 3 o 4 dígitos)
    for (const k of [2, 3, 4]) if (national.slice(k, k + 2) === '15') { national = national.slice(0, k) + national.slice(k + 2); break; }
  }
  return national.length === 10 ? '549' + national : d;
}

/** Link que abre WhatsApp con el chat de la alumna y el mensaje ya escrito (la entrenadora solo toca Enviar). */
export function waLink(phone: string | null | undefined, text: string) {
  const n = normalizePhone(phone || '');
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
