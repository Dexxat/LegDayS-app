# LegDay · plataforma de seguimiento

Web para la entrenadora y sus alumnas: acceso con usuario y contraseña, calendario semanal, rutinas, dietas, biblioteca de ejercicios con animaciones, PDF descargable, ganancias y avisos a las alumnas por mail automático y por WhatsApp (botón con el mensaje listo).

**Tecnología:** Next.js 16 (web) · Supabase (usuarios y base de datos) · Gmail o Resend (mails) · WhatsApp con links wa.me (la API de Meta queda lista pero apagada) · Vercel (hosting y tarea diaria) · dominio propio.

## Qué hace

| Perfil                  | Funciones
|---|---|
| Entrenadora (`/admin`) | Alta y edición de alumnas (usuario, contraseña, WhatsApp, cuota, vencimiento). Calendario semanal. Editor de rutinas y dietas, con opción de aplicar el mismo cambio a varias alumnas. Biblioteca de ejercicios: nombre, zona, músculos, equipo, nivel, técnica paso a paso, errores comunes y animación. Ganancias: pagos por mes, esperado vs. cobrado, gráfico de 6 meses, exportación a CSV. Historial de avisos. **Pesos**: el último peso de cada alumna en cada ejercicio y su evolución (semana, mes, año); también puede cargarlos por ella. |
| Alumna (`/mi-panel`)   | Sus horarios, rutina, dieta y estado de cuota. Sector **Ejercicios** con buscador, filtro por zona y ficha de cada ejercicio con su animación; desde la rutina abre la ficha con “Ver técnica y animación”. Sector **Mis pesos**: carga manual del peso levantado en cada ejercicio, último peso de cada uno y gráfico de evolución en la última semana, mes o año (también visible desde la rutina). Descarga de PDF: rutina, dieta o ambos. Marca “nuevo” cuando la entrenadora actualiza algo. |
| Automático             | Cada vez que se guarda una rutina, dieta u horario, la alumna recibe un mail y a la entrenadora le aparece el botón "Avisar por WhatsApp". Todos los días a las 9:00 se envía por mail el recordatorio a quien vence en 2 días hábiles (sin contar sábados, domingos ni feriados cargados). Al registrar un pago, el vencimiento se corre un mes y llega la confirmación. Configuración: `legday-guia-avisos-mail.md`. |

## Activar el registro de pesos (una sola vez)

Si la base ya estaba creada, ejecutá `supabase/pesos.sql` en Supabase > SQL Editor. Crea la tabla `weight_logs` con su regla de seguridad (cada alumna ve solo lo suyo; la entrenadora ve todo). En instalaciones nuevas ya viene incluido en `schema.sql`.

## Tests

```bash
npm test                # tests automáticos (fechas, WhatsApp, PDF y permisos del panel)
npm run security:check  # chequeo de seguridad del sitio publicado (solo lecturas)
```


