# LegDay · Avisos por mail y botón de WhatsApp

Desde diciembre 2026 los avisos a las alumnas salen así:

| Aviso | Mail automático | WhatsApp |
|---|---|---|
| Se actualiza rutina, dieta o calendario | Sí, al guardar | Aparece el botón **Avisar por WhatsApp** para cada alumna |
| Cuota por vencer (2 días hábiles antes) | Sí, todos los días a las 9:00 | Botón **Recordar** en *Avisos* y en *Ganancias* |
| Cuota vencida | No | Botón **Recordar** (el texto dice "venció el...") |
| Pago registrado | Sí | Botón para mandar la confirmación |
| Alumna nueva | Sí (bienvenida con su usuario) | Botón para mandar la bienvenida |

El botón abre WhatsApp con el chat de la alumna y el mensaje ya escrito: solo hay que tocar **Enviar**.
Todo queda anotado en *Avisos → Historial*.

La API de WhatsApp de Meta queda apagada (`WHATSAPP_API_ENABLED=false`). Se prende el año que viene.

---

## Puesta en marcha (una sola vez, en este orden)

### 1. Base de datos (Supabase)
Supabase → tu proyecto → **SQL Editor** → **New query** → pegá todo el archivo `supabase/avisos-mail.sql` → **Run**.
Si todavía no corriste `supabase/whatsapp-estados.sql`, corrélo también (no pasa nada si se corre dos veces).

### 2. Cuenta de Resend y dominio `legdays.app`
Los mails salen desde **avisos@legdays.app** (gratis hasta 3.000 por mes y 100 por día).

1. Entrá a **resend.com** → **Get started** y creá la cuenta (podés entrar con tu Google).
2. **Domains** → **Add domain** → escribí `legdays.app` → región la que venga por defecto → **Add**.
3. Tocá **Auto configure** y aceptá el permiso de Vercel. Resend carga solo los registros DNS en tu dominio de Vercel.
   (Si no aparece ese botón: copiá cada registro que muestra Resend en Vercel → **Domains** → `legdays.app` → **DNS Records** → *Add*.
   En *Name* poné solo la parte corta, por ejemplo `send` o `resend._domainkey`, sin `.legdays.app`.)
4. Esperá a que el dominio diga **Verified** (suele tardar menos de 15 minutos).
5. **API Keys** → **Create API key** → nombre `LegDay` → permiso *Sending access* → **Add**. Copiá la clave que empieza con `re_` (no se vuelve a mostrar).

No toca la web ni otros correos: Resend usa sus propios registros (`send` y `resend._domainkey`).

### 3. Variables en Vercel
Vercel → el proyecto **leg-day-s-web** → **Settings → Environment Variables** → agregá (o corregí):

| Nombre | Valor |
|---|---|
| `RESEND_API_KEY` | la clave `re_...` del paso 2 |
| `EMAIL_FROM` | `LegDay <avisos@legdays.app>` |
| `EMAIL_REPLY_TO` | el mail donde la entrenadora quiere recibir las respuestas (por ejemplo su Gmail) |
| `NEXT_PUBLIC_SITE_URL` | `https://www.legdays.app` |
| `WHATSAPP_API_ENABLED` | `false` |

No cambies `STUDENT_EMAIL_DOMAIN`: es solo un nombre interno de los usuarios y si cambia, las alumnas no pueden entrar.

### 4. Publicar
En **GitHub Desktop**: escribí un resumen (por ejemplo "Avisos por mail y botón de WhatsApp") → **Commit to main** → **Push origin**.
Vercel publica solo en uno o dos minutos.

### 5. Cargar los mails de las alumnas
Panel → **Alumnas** → **Editar** en cada una → campo **Mail (para los avisos)** → Guardar.
Las que no tienen mail aparecen con "Sin mail" en rojo.

### 6. Probar
Cargá tu propio mail en una alumna de prueba, cambiale la rutina y guardá: tiene que llegarte el mail y aparecer el botón verde de WhatsApp.
Si el mail no sale, el motivo aparece en **Avisos → Historial**.

---

## Más adelante

- **Plan B sin Resend**: si hiciera falta, los mails pueden salir desde un Gmail. Se borra `RESEND_API_KEY` y se cargan
  `GMAIL_USER` y `GMAIL_APP_PASSWORD` (contraseña de aplicación de 16 letras de myaccount.google.com/apppasswords).
- **Más de 100 mails por día**: el plan gratis de Resend corta en 100 por día. Si se queda corto, se pasa a un plan pago de Resend.
- **WhatsApp automático (Meta)**: número propio registrado en Meta, plantillas aprobadas (los textos están en `lib/textos.ts`)
  y `WHATSAPP_API_ENABLED=true`. El webhook de Meta va en `https://www.legdays.app/api/whatsapp/webhook`. Los botones siguen funcionando igual.
