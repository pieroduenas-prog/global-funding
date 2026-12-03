# Ficha de Registro de Cliente · Global Funding

Formulario web para registrar clientes persona natural de Global Funding, con la marca de Global Funding (logo, Azul Acero, Manrope). Guarda en Supabase y genera la ficha en PDF.

## Qué incluye

- **Formulario público** (`/`): el cliente llena su ficha desde la computadora o el celular. Se guarda un borrador automático en su navegador. Al enviarla, se graba en Supabase y puede descargar su PDF para firmar.
- **Panel interno** (`/#/admin`): el personal de Global Funding ingresa con usuario y contraseña, ve todas las fichas, las edita, cambia su estado (borrador, enviada, en revisión, observada, aprobada), completa la sección "Uso interno" y descarga el PDF.
- **Reportes**: botones **Exportar CRS** y **Exportar UBO** que generan un CSV con las mismas columnas que las plantillas `CRS 2023.xlsx` y `UBO 202506.xlsx` (se abre directo en Excel). El reporte UBO agrega una fila para el cónyuge/conviviente y otra para el apoderado (mandatario), vinculadas al titular.
- **PDF**: A4, Manrope incrustada, cabecera con el degradado y logo de la marca, todas las secciones llenas, declaraciones juradas, firmas (titular, apoderado si aplica, ejecutivo) y folio.

Secciones de la ficha: datos personales · domicilio y residencia · residencia fiscal (CRS, D.S. 256-2018-EF) y FATCA · cónyuge · titularidad (individual, mancomunada, con apoderado) · apoderado · actividad económica · PEP (con familiares y empresas ≥ 25 %) · perfil del inversionista (calcula Conservador/Moderado/Agresivo) · origen de fondos y patrimonio · cuentas bancarias · declaraciones juradas · uso interno (riesgo LA/FT, debida diligencia y datos de participación para UBO).

Todos los campos se definen en un solo archivo, `src/schema.js`: si cambias una pregunta ahí, cambia en el formulario, la validación y el PDF.

## Puesta en marcha

### 1. Supabase (una sola vez)

1. Crea un proyecto en [supabase.com](https://supabase.com) (región sugerida: São Paulo).
2. **SQL Editor → New query**: pega el contenido de `supabase/schema.sql` y presiona **Run**. Crea la tabla `fichas_cliente`, la seguridad por filas y las vistas `v_reporte_crs` y `v_reporte_ubo`.
3. **Authentication → Sign In / Providers**: desactiva "Allow new users to sign up" (solo el personal invitado podrá entrar).
4. **Authentication → Users → Add user**: crea el usuario de cada persona de Global Funding.
5. Autoriza a esas personas en el panel, corriendo en el SQL Editor (una vez por persona):
   ```sql
   insert into public.staff (user_id, nombre)
   select id, 'Nombre Apellido' from auth.users where email = 'persona@globalfunding.pe';
   ```

Seguridad: sin iniciar sesión solo se puede **insertar** una ficha enviada; nadie de fuera puede leer ni modificar fichas. Solo los usuarios de la tabla `staff` ven y editan.

### 2. Publicar la página web

**Opción A · Sin programar (Netlify Drop, recomendada para empezar)**

1. Descomprime `sitio-web.zip`.
2. Abre `config.js` con un editor de texto y pega la **Project URL** y la clave **anon public** de Supabase (Project Settings → API). Nunca uses la clave `service_role`.
3. Crea una cuenta gratis en [netlify.com](https://www.netlify.com), entra a **app.netlify.com/drop** y arrastra la carpeta `sitio-web` completa.
4. Netlify te da una dirección del tipo `algo.netlify.app`. En **Site configuration → Change site name** puedes ponerle, por ejemplo, `registro-globalfunding`, y luego conectar tu propio dominio (`registro.globalfunding.pe`).

Para actualizar el sitio, vuelve a arrastrar la carpeta en la sección **Deploys** del mismo sitio.

**Opción B · Con GitHub y Vercel (actualizaciones automáticas)**

1. Sube este proyecto a un repositorio privado de GitHub.
2. En [vercel.com](https://vercel.com) → Add New → Project → importa el repositorio (Vercel detecta Vite solo).
3. En **Environment Variables** agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` y presiona Deploy.

Sin URL ni clave, el sitio funciona en **modo demostración** (guarda solo en el navegador).

### 3. Uso

- Formulario para clientes: `https://tu-sitio/`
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
