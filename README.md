# Global Funding · Web, plataforma e intranet

Página web pública, plataforma donde el cliente se registra y sigue sus inversiones, e intranet del equipo, sobre un servidor propio.

**Versión 1.11 · 17/12/2026 · en pruebas, solo con datos ficticios**

### [Ver la versión de prueba](https://globalfunding.globalgo.site) · [Leer la guía completa](app/README.md)

![Página web pública](app/docs/web.jpg)

| Plataforma del inversionista | Intranet del equipo |
|---|---|
| ![Plataforma del inversionista](app/docs/plataforma.jpg) | ![Intranet del equipo](app/docs/intranet.jpg) |
| [Abrir la plataforma](https://globalfunding.globalgo.site/plataforma/) con «Entrar sin registrarme» | [Abrir la intranet](https://globalfunding.globalgo.site/intranet/) con «Entrar sin usuario» |

> [!WARNING]
> Es una demostración abierta: cualquiera con el enlace ve lo que se registre. No ingreses datos ni documentos reales.

## Instalar en la PC

Requiere [Node.js 24](https://nodejs.org) o superior. No hace falta configurar nada.

```bash
git clone -b angel-dev https://github.com/pieroduenas-prog/global-funding.git
cd global-funding/app
npm install
npm run dev
```

Abre <http://localhost:5180>.

## Qué hay en esta rama

| Carpeta | Qué es |
|---|---|
| [`app/`](app) | **El sistema completo:** web, plataforma, intranet y servidor. Es lo que está publicado en la versión de prueba |
| raíz, `plataforma/`, `supabase/` y `scripts/` | La maqueta original, sin cambios. De ella sale el diseño |

En la guía de `app/`:

- [Cómo probarlo](app/README.md#cómo-probarlo)
- [Estructura del código](app/README.md#estructura)
- [Diferencias con la maqueta](app/README.md#diferencias-a-propósito-con-la-maqueta)
- [Seguridad](app/README.md#seguridad)
- [Publicar en un servidor](app/README.md#publicar-en-un-servidor)
- [Pendientes](app/README.md#pendientes)

## Documentación de la maqueta original

<details>
<summary>Ver el README original</summary>

# Global Funding · Sitio web y plataforma

Un solo repositorio con todo lo de Global Funding:

| Carpeta | Qué es | Dirección publicada |
| --- | --- | --- |
| raíz (`index.html`, `main.js`, `styles.css`…) | Página web pública (HTML, CSS y JS sin compilar) | https://pieroduenas-prog.github.io/global-funding/ |
| `plataforma/` | Ficha de registro, plataforma del inversionista y panel interno (Vite) — ver `plataforma/README.md` | https://pieroduenas-prog.github.io/global-funding/plataforma/ (inversionistas) · panel del equipo: https://pieroduenas-prog.github.io/global-funding/intranet/ |
| `supabase/` | Base de datos de ambas: `instalar_todo.sql` instala todo en un proyecto nuevo | — |
| `scripts/armar-sitio.mjs` | Une la web y la plataforma compilada en `_site/` para publicar | — |

Este repo reemplaza a `gf-web` y `gf-ficha-registro` (su historial está incluido aquí).

## Publicación

GitHub Pages se publica solo cada vez que cambia la rama `main` (`.github/workflows/deploy.yml`): compila la
plataforma, arma el sitio con `scripts/armar-sitio.mjs` y lo sube. En **Settings → Pages**, *Source* debe ser **GitHub Actions**.

**Llaves de Supabase (una sola vez, sirven para la web y la plataforma):** **Settings → Secrets and variables → Actions →
New repository secret**: `VITE_SUPABASE_URL` (la *Project URL*) y `VITE_SUPABASE_ANON_KEY` (la clave *anon public*, nunca
la `service_role`). Luego **Actions → Publicar en GitHub Pages → Run workflow**. No hay que pegar llaves en `config.js`.

**Textos legales:** viven solo en `plataforma/src/legal.js`; el `legal.js` de la web se genera al publicar.

Para probar todo junto en tu computadora:

```bash
cd plataforma && npm install && npm run build && cd ..
node scripts/armar-sitio.mjs     # deja el sitio en _site/
npx serve _site
```

# Página web

## Formulario "Agende una reunión"

El formulario del inicio ("Converse con un asesor") capta prospectos y abre WhatsApp con un mensaje prellenado (número en `whatsapp` de config.js) (no es la inscripción como cliente) y
los guarda en la tabla `prospectos` de Supabase, en el mismo proyecto que la ficha.
Tiene 2 pasos: (1) nombres y apellidos, celular (con código de país, Perú +51 por defecto), tipo y número de documento; (2) correo (opcional), moneda y rango de monto
a invertir, más la aceptación de los textos legales. Los rangos
se editan en `RANGOS` dentro de `main.js`.

1. La tabla se crea con `supabase/instalar_todo.sql` (o `supabase/prospectos.sql` después de `schema.sql`).
2. Las llaves de Supabase se cargan como secretos del repo (ver "Publicación").
3. Los prospectos se ven en Supabase → Table Editor → `prospectos`.

Mientras no haya llaves, el formulario muestra un aviso y no guarda nada.

## Cómo editar

- **Enlace a la plataforma:** al inicio de `main.js` (`URL_REGISTRO`, hoy `./plataforma/`).
- **Datos pendientes:** todo lo que está entre [corchetes] en `index.html` aparece
  resaltado en amarillo en la web hasta que se reemplace (quita la clase `ph`).
- **Colores y tipografía:** variables al inicio de `styles.css` (kit de marca: #0F2D48 → #34658E, #4D4B4B, Manrope).
- **Logos:** `assets/logo-color.svg` y `assets/logo-negativo.svg`.

Los textos legales y el aviso regulatorio son borradores y requieren revisión legal.

## Libro de reclamaciones

`libro-reclamaciones.html` (enlace en el pie de página) es el libro de reclamaciones virtual
de GLOBAL FUNDING S.A.C., con los mismos campos y avisos que el de Global Go. Guarda cada hoja
en la tabla `reclamaciones` de Supabase: ejecuta `supabase/reclamaciones.sql` en el mismo
proyecto. Al registrar, el consumidor ve su código y un resumen que puede imprimir o guardar
en PDF. Hasta configurar Supabase, el formulario muestra un error y no guarda nada.

</details>
