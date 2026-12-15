# Global Funding · Sitio web

Landing pública de Global Funding (gestora de inversiones: factoring y otras alternativas). Su objetivo es llevar al visitante a la
[ficha de registro de clientes](https://pieroduenas-prog.github.io/gf-ficha-registro/).

HTML, CSS y JavaScript estáticos, sin paso de compilación. Se publica con
GitHub Pages desde la rama `main` (carpeta raíz).

## Formulario "Agende una reunión"

El formulario del inicio ("Converse con un asesor") capta prospectos y abre WhatsApp con un mensaje prellenado (número en `whatsapp` de config.js) (no es la inscripción como cliente) y
los guarda en la tabla `prospectos` de Supabase, en el mismo proyecto que la ficha.
Tiene 2 pasos: (1) nombres y apellidos, celular (con código de país, Perú +51 por defecto), tipo y número de documento; (2) correo (opcional), moneda y rango de monto
a invertir, más la aceptación de los textos legales. Los rangos
se editan en `RANGOS` dentro de `main.js`.

1. En Supabase → SQL Editor, ejecuta `supabase/prospectos.sql` (después del
   `schema.sql` de gf-ficha-registro).
2. Pega la Project URL y la clave `anon public` en `config.js`.
3. Los prospectos se ven en Supabase → Table Editor → `prospectos`.

Mientras `config.js` esté vacío, el formulario muestra un aviso y no guarda nada.

## Cómo editar

- **Enlace a la ficha:** al inicio de `main.js` (`URL_REGISTRO`).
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
