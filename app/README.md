# Global Funding: web, plataforma e intranet

Web pública, plataforma del inversionista e intranet del equipo, con servidor propio. Parte del repo `pieroduenas-prog/global-funding`, al día hasta su commit `3b343f3` del 17/12/2026. Ya no usa Supabase.

    npm install
    npm run dev      # http://localhost:5180 (web) y http://localhost:5181 (API)
    npm test         # pruebas de seguridad de la API
    npm run build && npm start   # versión de producción; necesita las variables de .env.example

Requiere Node 24. En la PC trabaja en **modo demostración**: no envía correos, muestra los códigos en pantalla y permite entrar con clientes ficticios. En un servidor publicado, ese modo exige además una clave para toda la página (`GF_CLAVE_MUESTRA`), salvo que se abra a propósito con `GF_DEMO_ABIERTA=1`.

| Ruta | Qué es |
|---|---|
| `/` | Web pública |
| `/plataforma/` | Registro, ficha e inversiones del cliente |
| `/intranet/` | Intranet del equipo: pendientes, fichas, inversiones, operaciones, simulador, formularios de la web y equipo |
| `/libro-reclamaciones.html` | Libro de reclamaciones |
| `/datos-personales.html` | Solicitudes de derechos sobre datos personales |

## Carpetas

- `compartido/`: reglas de la ficha, reportes y textos legales. Las usan el navegador **y** el servidor.
- `servidor/`: API. `rutas/` recibe las peticiones; `clientes.js`, `cuentas.js`, `operaciones.js` y `acceso.js` tienen las reglas; `pruebas/` las verifica.
- `src/web/`: la página pública. Es la maqueta de Piero sin cambios de diseño: `styles.css` es su hoja de estilos y `main.js` su código, guardando en nuestro servidor. Lo propio va en `web.css`. **No rediseñarla**: Kevin pidió el 17/12/2026 que se vea exactamente igual.
- `src/sistema/`: ficha, plataforma e intranet, iguales a las de Piero. `main.js`, `form.js`, `flujo.js`, `pdf.js`, `ilustraciones.js`, `style.css` y `assets/` son sus archivos de `plataforma/src`, con los cambios mínimos para nuestro servidor. **No rediseñarlas.**
- `src/sistema/db.js`: lo nuestro. Es el único archivo que habla con el servidor y reemplaza al suyo, que usa Supabase. `propio.css` tiene solo la letra y la franja de prueba.
- `compartido/simulador.js`: cálculo del simulador de renta fija, igual al de Piero. `servidor/pruebas/simulador.test.js` lo verifica.
- `datos/`: base y archivos cifrados de la PC. No se sube al repositorio.

## Marca

Manual de marca de diciembre de 2026: Azul Acero Profundo `#0F2D48`, Azul Acero `#1E4364` (iconos, textos destacados y serie principal de los gráficos), Azul Acero Claro `#34658E` (acentos), Gris Carbón `#4D4B4B`, Gris Hielo `#EEF2F6` y tipografía Manrope. Las variables están en `src/sistema/style.css` y `src/web/styles.css`. En la web pública no se muestran montos, precios ni características de los fondos: solo se colocan por oferta privada.

## Seguridad

- **Acceso:** contraseña de 12 caracteres o más (scrypt) y código por correo. Bloqueo de 15 minutos tras 5 intentos. Sesión en cookie `HttpOnly`, cerrada tras 15 minutos sin uso.
- **Operaciones:** abrir, aceptar o cambiar datos exige un código nuevo, que sirve una sola vez.
- **Datos:** fichas, cuentas, borradores, prospectos, reclamos y adjuntos cifrados con AES-256-GCM. El correo de ingreso, las fechas, los estados y la IP quedan sin cifrar, para poder buscar y auditar. El navegador no guarda la ficha.
- **Permisos:** cada consulta se filtra por la sesión. El cliente no ve los campos de uso interno (riesgo LA/FT).
- **Bitácora:** encadenada; detecta registros alterados. Anota cada ficha que abre el equipo y cada reporte exportado.
- **Web:** política CSP sin excepciones, protección CSRF, límite de intentos por IP y plantillas que escapan todo dato.

Para dar acceso a la intranet: en **Equipo con acceso**. La primera persona se crea con `node --no-warnings herramientas/crear-equipo.js persona@empresa.pe`.

## Diferencias a propósito con el repo de Piero

- Toda confirmación pide el código por correo; allá se puede apagar.
- WhatsApp se abre después de guardar los datos, no antes: si algo falla, la persona no se va creyendo que quedó registrada.
- La web pide aceptar el aviso legal al entrar (observación 3) y no pregunta la moneda (observación 1).
- Un título retirado no se borra: deja de mostrarse y queda el registro.
- No se eligen dólares (web, ficha ni cuentas) ni se piden los formularios W-9 y W-8BEN con su autorización de reporte a SUNAT e IRS. El repo todavía los tiene, pero son las observaciones 1 y 8 de Legal.
- Se entra con contraseña de 12 caracteres y código por correo; la contraseña olvidada también se cambia con código, no con un enlace.
- El avance de la ficha se guarda cifrado en el servidor, no en el navegador.
- La intranet tiene además **Datos personales**: las solicitudes de derechos de la Ley N.° 29733, que tienen plazo legal.
- La lista de fichas no trae los datos completos: se piden al abrir o descargar una, y así queda registrado quién la vio.
- La aceptación de los textos legales al crear el usuario la guarda y la exige el servidor, con versión, fecha e IP.

## Datos personales

El detalle de la norma, lo que falta y los borradores para la empresa los gestiona la empresa en un documento aparte. En el código:

- `compartido/derechos.js` tiene los derechos y sus plazos; `servidor/solicitudes.js` los registra.
- `servidor/mantenimiento.js` corre una vez al día: borra lo vencido (plazos en `config.js`, también publicados en la Política) y hace un respaldo verificado en `datos/respaldos`.

## Versión de prueba publicada

https://globalfunding.globalgo.site. Está abierta, sin clave (`GF_DEMO_ABIERTA=1`), y solo tiene datos ficticios. Para volver a pedir una clave, quitar esa línea de `.env` y repetir el despliegue. El sistema real no arranca con esa opción.

Para actualizarla: subir el código al servidor, `docker build -t global-funding:X.Y .`, cambiar `VERSION` en `.env` y repetir el `docker stack deploy` que indica `despliegue/stack-vps.yml`. Las llaves y la clave de cifrado viven solo en el `.env` del servidor.

## Observaciones legales del 16/12/2026

Aplicadas: 1, 2, 3, 4, 6, 7, 8 y 9. La 5 (inscribir el banco de datos) la gestiona la empresa. Criterios que conviene no deshacer:

- El fondo es solo en soles y sin intereses: `MONEDA_FONDO` en `compartido/catalogos.js` y las reglas de `compartido/operaciones.js`.
- Los formularios W-9 y W-8BEN y las autorizaciones de reporte a SUNAT e IRS no van hasta confirmar la clasificación tributaria del fondo.
- El aviso legal de entrada se vuelve a mostrar cuando cambia `VERSION_LEGAL`.

## Antes de publicar

1. **Origen de las inversiones:** hoy el equipo las registra en Operaciones. Falta decidir si deben salir de la base de inversiones. El **cronograma, los pagos y los documentos** todavía no tienen de dónde salir.
2. **Base:** hoy es SQLite, que en Node 24 sigue marcado como experimental. Decidir si pasa a SQL Server; el SQL está en `bd.js`, `acceso.js`, `clientes.js`, `cuentas.js` y las rutas.
3. **Correo:** `servidor/correo.js` (Microsoft Graph) está escrito pero sin probar: faltan las credenciales.
4. **Firma con Keynua:** `servidor/keynua.js` envía la ficha aprobada con el formato que dejó Piero, pero **está sin probar**: faltan `KEYNUA_API_KEY` y `KEYNUA_TOKEN`. Falta también recibir el aviso de "firmada" (hay que confirmar con Keynua su formato y cómo comprobar que es auténtico). Sin llaves, los estados se marcan a mano.
5. **Textos legales:** son borradores (`compartido/legal.js`). Al aprobarlos, cambiar también `VERSION_LEGAL`. Inscribir el banco de datos personales ante la ANPD **antes de recibir datos reales**.
6. **Servidor:** dominio, HTTPS, respaldos diarios de `datos/` y copia de `GF_CLAVE_DATOS` en otro lugar.
7. **Prueba de penetración** por un tercero, y captcha si llega correo basura.
