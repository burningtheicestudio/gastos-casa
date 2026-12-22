# Gastos de casa · Iván y Alicia

App web para apuntar los gastos compartidos de casa. Cada uno entra con su usuario y los datos se guardan en Supabase.

Archivos:
- `index.html`: la app.
- `config.js`: aquí van la URL y la clave pública de Supabase.
- `supabase-2.120.0.js` y `geist.woff2`: la librería de Supabase (licencia MIT) y la tipografía Geist (licencia SIL OFL 1.1, © The Geist Project Authors). Van aquí para que la app abra sin esperar a otros servidores.
- `sw.js`: hace que abra al instante y sin cobertura.
- `schema.sql`: crea las tablas y la seguridad en Supabase (se ejecuta una vez).

## 1. Supabase (5 minutos)
1. Entra en https://supabase.com, crea una cuenta y pulsa **New project**. Nombre: `gastos-casa`. Región: West EU. Apunta la contraseña de la base de datos en un sitio seguro (la app no la necesita).
2. Cuando termine de crearse: menú izquierdo **SQL Editor** > **New query**. Pega todo `schema.sql` y pulsa **Run**. Tiene que decir "Success".
3. **Project Settings > API**: copia **Project URL** y la clave **anon public**. Pégalas en `config.js`.
4. **Authentication > URL Configuration**: en **Site URL** pon la dirección de GitHub Pages (paso 2, p. ej. `https://burningtheicestudio.github.io/gastos-casa/`) y añádela también en **Redirect URLs**.
5. Opcional: en **Authentication > Providers > Email** puedes desactivar "Confirm email" para no tener que confirmar el correo al crear la cuenta.

## 2. GitHub Pages
1. Crea un repositorio nuevo, por ejemplo `gastos-casa` (puede ser privado si tu plan de GitHub lo permite con Pages; si no, público: los datos no están en el repo, están en Supabase y protegidos por login).
2. Sube `index.html` y `config.js` (y si quieres este README y `schema.sql`).
3. **Settings > Pages**: Source "Deploy from a branch", rama `main`, carpeta `/ (root)`. En un minuto tendrás la dirección.

## 3. Primer uso
1. Abre la dirección, pulsa **Crear cuenta** con tu email y una contraseña, y elige **Soy Iván**.
2. Alicia hace lo mismo desde su móvil y elige **Soy Alicia**.
3. Solo existen esas dos plazas: nadie más puede ver ni tocar los datos.

En el iPhone: abre la web en Safari > Compartir > **Añadir a pantalla de inicio** y queda como una app.

## Actualizar la app
Si una versión nueva necesita cambios en la base de datos, basta con volver a ejecutar `schema.sql` entero en Supabase (SQL Editor > Run). No borra nada.

## Saldo
- **Saldar a 0**: apunta el Bizum por lo que se debe y el saldo queda a 0. **Deshacer** lo vuelve a dejar como estaba.
- **Otro importe**: para pagos parciales.
- **Empezar de cero**: pone el saldo a 0 sin apuntar ningún pago (si lo arreglasteis por otro lado). También se puede deshacer. Los gastos y las gráficas no cambian.

## Gastos con fecha futura
Si apuntas un gasto con fecha posterior a hoy (p. ej. la comunidad del día 30), sale como «programado» y no cuenta en el saldo entre vosotros hasta ese día.

## Previsión y consejos
La previsión suma lo apuntado, los fijos que faltan y lo que soléis gastar en los días que quedan. Los consejos para ahorrar salen de vuestros propios gastos, con cuentas hechas en el móvil: no se manda nada a ninguna IA ni a terceros. Aparecen a partir de 3 semanas de gastos apuntados.

## Ahorro
Podéis tener varias metas (viaje, colchón...), cada una con su cantidad al mes. Al acabar el mes pasáis el dinero y pulsáis **Marcar transferido**. El ahorro no cuenta como gasto ni cambia el saldo entre vosotros.

## Sin cobertura
Los cambios se guardan en el móvil y se suben solos al volver la conexión. `sw.js` guarda la app para que abra al instante; cuando hay una versión nueva, se descarga por detrás y la app se actualiza sola o avisa con un botón «Actualizar».

## Si la app pide un permiso de Supabase
Desde 2026 Supabase no da permiso automático a las tablas nuevas. `schema.sql` ya lo incluye: ejecútalo entero una vez (SQL Editor > Run). La propia app tiene un botón para copiarlo.

## Gastos fijos
Se apuntan solos cada mes la primera vez que uno de los dos abre la app. Se puede quitar en Ajustes.

## Fotos de los tickets
Van a un almacén privado de Supabase llamado `tickets`, que crea `schema.sql`. Solo las veis vosotros dos.

## Avisos en el móvil (una sola vez)
1. Ejecuta `schema.sql` entero en Supabase.
2. En Supabase > Edge Functions > Deploy a new function > Via Editor: nombre `avisos`, pega `avisos.ts` y despliega.
3. En los ajustes de esa función, desactiva "Verify JWT" (la función ya comprueba quién llama).
4. Cada uno, en su móvil: Ajustes > Activar avisos. En iPhone, con la app abierta desde la pantalla de inicio.

## Apuntar con Siri o Apple Pay
1. Ejecuta `schema.sql` entero y vuelve a pegar `avisos.ts` en la función `avisos` (Edge Functions > avisos > Code > Deploy). "Verify JWT" sigue desactivado.
2. Cada uno, en su iPhone: Ajustes > Apuntar sin abrir la app > **Preparar en este iPhone**, y seguir los pasos.

Con Apple Pay solo llegan el importe y el nombre del comercio, nunca datos de la tarjeta. Cada uno ve únicamente sus pagos hasta que dice que eran de casa. La dirección que se pega en Atajos es como una llave: no la compartáis. Si se escapa, se anula en Ajustes.

## Bloqueo con Face ID
Se activa en Ajustes, en cada móvil. Es un candado de pantalla: la seguridad de los datos sigue siendo vuestro usuario y contraseña.
