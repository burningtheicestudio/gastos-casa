# Gastos de casa · Iván y Alicia

App web para apuntar los gastos compartidos de casa. Cada uno entra con su usuario y los datos se guardan en Supabase.

Archivos:
- `index.html`: la app.
- `config.js`: aquí van la URL y la clave pública de Supabase.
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

## Ahorro
Poned cuánto queréis ahorrar al mes (y una meta si queréis). Al acabar el mes pasáis el dinero a la cuenta de ahorro y pulsáis **Marcar transferido**. Los meses sin marcar salen en rojo como pendientes; se marcan tocándolos. El ahorro no cuenta como gasto ni cambia el saldo entre vosotros.

## Sin cobertura
Los cambios se guardan en el móvil y se suben solos al volver la conexión. `sw.js` guarda la app para que abra al instante; cuando hay una versión nueva, llega sola.

## Si la app pide un permiso de Supabase
Desde 2026 Supabase no da permiso automático a las tablas nuevas. `schema.sql` ya lo incluye: ejecútalo entero una vez (SQL Editor > Run). La propia app tiene un botón para copiarlo.
