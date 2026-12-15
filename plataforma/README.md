# Ficha de Registro de Cliente · Global Funding

Formulario web para registrar clientes persona natural de Global Funding, con la marca de Global Funding (logo, Azul Acero, Manrope). Guarda en Supabase y genera la ficha en PDF.

## Qué incluye

- **Plataforma del inversionista** (`/`): el cliente crea su usuario (correo y contraseña), llena **una sola vez** su ficha de cliente (datos personales, KYC, UBO/CRS, perfil y declaraciones, incluida la autorización para abrir cuentas después) y la firma con sus anexos. Luego abre **cuentas** individuales o mancomunadas, con o sin apoderado. Cada cuenta es un anexo de la ficha y se acepta con un **código enviado a su correo**, sin volver a firmar. En una cuenta mancomunada, cada cotitular debe ser cliente registrado y aceptarla con su propio código; mientras tanto queda pendiente.
- **Panel interno** (`/#/admin`): el personal de Global Funding ingresa con usuario y contraseña, ve todas las fichas, las edita, cambia su estado (borrador, enviada, en revisión, observada, aprobada), completa la sección "Uso interno" y descarga el PDF. En la pestaña **Cuentas** ve cada cuenta con sus titulares, quién aceptó, su estado y el anexo en PDF.
- **Reportes**: botones **Exportar CRS** y **Exportar UBO** que generan un CSV con las mismas columnas que las plantillas `CRS 2023.xlsx` y `UBO 202506.xlsx` (se abre directo en Excel). El reporte UBO agrega una fila para el cónyuge/conviviente y otra para el apoderado (mandatario), vinculadas al titular.
- **PDF**: A4, Manrope incrustada, cabecera con el degradado y logo de la marca, todas las secciones llenas, declaraciones juradas, firmas (titular, apoderado si aplica, ejecutivo) y folio.

Secciones de la ficha: datos personales · domicilio y residencia · residencia fiscal (CRS, D.S. 256-2018-EF) y FATCA · cónyuge · titularidad (individual, mancomunada, con apoderado) · apoderado · actividad económica · PEP (con familiares y empresas ≥ 25 %) · perfil del inversionista (calcula Conservador/Moderado/Agresivo) · origen de fondos y patrimonio · cuentas bancarias · declaraciones juradas · uso interno (riesgo LA/FT, debida diligencia y datos de participación para UBO).

Todos los campos se definen en un solo archivo, `src/schema.js`: si cambias una pregunta ahí, cambia en el formulario, la validación y el PDF.

## Puesta en marcha

### 1. Supabase (una sola vez)

1. Crea un proyecto en [supabase.com](https://supabase.com) (región sugerida: São Paulo).
2. **SQL Editor → New query**: pega el contenido de `supabase/schema.sql` y presiona **Run**. Crea la tabla `fichas_cliente`, la seguridad por filas y las vistas `v_reporte_crs` y `v_reporte_ubo`.
3. Ejecuta también, en orden, `supabase/migrations/002_keynua.sql`, `003_documentos.sql`, `004_plataforma.sql`, `005_actualizaciones.sql` (actualización de datos) y `006_cuenta_inicial.sql` (la ficha abre la cuenta individual) y `007_codigos_modalidad.sql` (folio GF01 y códigos GF02) , `008_cambios_mancomunada.sql` (cambios en una mancomunada, aceptados por todos los titulares), `009_eliminar_mancomunada.sql` (eliminar una mancomunada sin código) `010_equipo_global_funding.sql` (nombre de la tabla del equipo; solo cambia algo si ya habías creado la tabla `staff`) y `011_operaciones.sql` (títulos valor vinculados por el equipo a cada inversión GF01/GF02).
4. **Authentication → Sign In / Providers**: deja **activado** "Allow new users to sign up" y "Confirm email" (los clientes crean su usuario). El personal se crea en **Authentication → Users → Add user**.
5. Autoriza a esas personas en el panel, corriendo en el SQL Editor (una vez por persona):
   ```sql
   insert into public.equipo_global_funding (user_id, nombre)
   select id, 'Nombre Apellido' from auth.users where email = 'persona@globalfunding.pe';
   ```

6. **Authentication → URL Configuration**: *Site URL* y *Redirect URLs* = `https://pieroduenas-prog.github.io/gf-ficha-registro/`.
7. **Authentication → Emails → Confirm signup**: usa el código en vez del enlace, por ejemplo `<p>Tu código para registrarte en Global Funding es: <strong>{{ .Token }}</strong></p>`. Con ese código el cliente confirma su correo al registrarse y pasa a su ficha (deja activado *Confirm email* en Authentication → Providers → Email).
   **Authentication → Emails → Magic Link**: agrega el código al correo, por ejemplo `<p>Tu código de Global Funding es: <strong>{{ .Token }}</strong></p>`. Ese código es el que acepta las cuentas.
8. **Authentication → Emails → SMTP Settings**: configura un servidor propio (por ejemplo Resend o el correo de la empresa). El correo incluido en Supabase solo envía unos pocos mensajes por hora y no sirve para clientes reales.

Seguridad: sin sesión no se puede leer ni escribir nada. Cada cliente solo ve su propia ficha y las cuentas de las que es miembro; abre y acepta cuentas solo mediante funciones de la base de datos que exigen un código verificado hace menos de 15 minutos. Solo los usuarios de la tabla `equipo_global_funding` ven y editan todo.

### 2. Publicar la página web (GitHub Pages)

El sitio se publica solo en **https://pieroduenas-prog.github.io/gf-ficha-registro/** cada vez que cambia la rama `main` (archivo `.github/workflows/deploy.yml`).

Para conectarlo a Supabase:

1. En GitHub, ve a **Settings → Secrets and variables → Actions → New repository secret** y crea dos secretos:
   - `VITE_SUPABASE_URL`: la *Project URL* de Supabase
   - `VITE_SUPABASE_ANON_KEY`: la clave *anon public* (nunca la `service_role`)
2. Ve a **Actions → Publicar en GitHub Pages → Run workflow** para volver a publicar con las claves.

Sin esas claves el sitio funciona en **modo demostración** (guarda solo en el navegador).

### 3. Uso

- Plataforma para clientes: `https://tu-sitio/` (crear usuario, ficha de cliente, cuentas)
- Panel interno: `https://tu-sitio/#/admin`

### Desarrollo local

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/
```

## Pendientes recomendados

- Revisión legal de los textos de declaraciones juradas y protección de datos (están redactados como borrador a partir de la ficha de referencia).
- Ficha de persona jurídica (con accionistas y beneficiarios finales).
- Opcional: subir la copia del DNI y la constancia bancaria dentro del formulario (Supabase Storage).

## Firma electrónica con Keynua (preparado, sin probar)

Flujo: el cliente completa la ficha → el equipo la revisa en `#/admin` → botón **Enviar a firma (Keynua)** →
Keynua envía el correo al cliente → el webhook marca la ficha como **Firmada**.

1. Si ya habías ejecutado `supabase/schema.sql`, ejecuta también `supabase/migrations/002_keynua.sql`.
2. Pide a Keynua las llaves (las de pruebas están en app.stg.keynua.com → Developers; las de producción se solicitan a Keynua).
3. Con la CLI de Supabase:
   ```
   supabase secrets set KEYNUA_API_KEY=... KEYNUA_TOKEN=... KEYNUA_BASE_URL=https://api.stg.keynua.com KEYNUA_WEBHOOK_SECRET=una-clave-larga
   supabase functions deploy keynua-enviar
   supabase functions deploy keynua-webhook --no-verify-jwt
   ```
4. En Keynua, registra el webhook: `https://<proyecto>.supabase.co/functions/v1/keynua-webhook?s=<KEYNUA_WEBHOOK_SECRET>`.
   El formato del aviso y la verificación de firma deben confirmarse con Keynua (ver TODO en la función).

Las llaves de Keynua solo viven en los secretos de Supabase; nunca en el navegador ni en GitHub.

## Textos legales

`#/terminos` y `#/privacidad` muestran **borradores** propios de Global Funding (`src/legal.js`) con datos entre corchetes
([RAZÓN SOCIAL], [RUC], [DOMICILIO], [CORREO DE CONTACTO], [URL]). Deben ser revisados por un abogado antes de usarse.

## Adjuntos (copia del poder)

La ficha permite adjuntar la copia del poder del apoderado (PDF o foto, máx. 5 MB). Los archivos se guardan en el bucket
privado `documentos` de Supabase Storage: ejecuta `supabase/migrations/003_documentos.sql`. El cliente solo puede subir;
el personal los ve desde el panel con un enlace temporal.
