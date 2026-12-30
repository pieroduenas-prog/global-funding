# Global Funding · Web, plataforma e intranet

Sistema completo de Global Funding: la página web pública, la plataforma donde el cliente se registra y sigue sus inversiones, y la intranet del equipo. Las tres funcionan sobre un servidor propio, sin Supabase.

**Versión 1.41 · 30/12/2026 · la 1.40 está publicada en www.globalfunding.com.pe**

[Ver la versión de prueba](#versión-de-prueba) · [Instalar en la PC](#instalar-en-la-pc) · [Cómo probarlo](#cómo-probarlo) · [Estructura](#estructura) · [Seguridad](#seguridad) · [Publicar](#publicar-en-un-servidor) · [Pendientes](#pendientes)

![Página web pública](docs/web.jpg)

| Plataforma del inversionista | Intranet del equipo |
|---|---|
| ![Plataforma del inversionista](docs/plataforma.jpg) | ![Intranet del equipo](docs/intranet.jpg) |

## Versión de prueba

| Parte | Enlace | Cómo entrar |
|---|---|---|
| Página web | [globalfunding.globalgo.site](https://globalfunding.globalgo.site) | Directo |
| Plataforma del cliente | [/plataforma/](https://globalfunding.globalgo.site/plataforma/) | Crear un usuario, o «Entrar sin registrarme» |
| Intranet | [/intranet/](https://globalfunding.globalgo.site/intranet/) | «Entrar sin usuario» |
| Libro de reclamaciones | [/libro-reclamaciones.html](https://globalfunding.globalgo.site/libro-reclamaciones.html) | Directo |

> [!WARNING]
> Es una demostración abierta: cualquiera con el enlace ve lo que se registre. No ingreses datos ni documentos reales.

En la demostración no se envían correos: los códigos de 6 dígitos aparecen en la pantalla.

**Usuarios de ejemplo.** Se entra con un clic desde «Iniciar sesión», sin contraseña. Todos los datos son inventados.

| Cliente | Qué permite ver |
|---|---|
| Ana Pérez | Ficha recién enviada y una inversión mancomunada con Luis |
| Luis Gómez | El otro titular, que acepta los cambios de Ana |
| Francisco Torres | Ficha firmada e inversiones vigentes y pagadas |
| Rosa Campos | Ficha aprobada, lista para enviarse a firma |
| Jorge Silva | Ficha en revisión |
| Carlos Vega | Ficha observada, que el cliente debe corregir |

La intranet trae además prospectos, un reclamo y una solicitud de datos personales de ejemplo. Los usuarios están en `servidor/ejemplo.js` y solo existen en modo demostración.

## Qué incluye

**Página web**
- Contacto con un asesor, libro de reclamaciones y solicitudes sobre datos personales.

**Plataforma del cliente**
- Registro con verificación del correo e ingreso en dos pasos.
- Ficha de cliente por pasos, con adjuntos, avance guardado y descarga en PDF.
- Inversiones individuales y mancomunadas: los cambios se aplican cuando los aceptan los titulares.

**Intranet**
- **Clientes:** fichas (revisar, observar, aprobar y enviar a firma), firmas, inversiones, operaciones y actualizaciones.
- **Página web:** prospectos (embudo de 7 etapas, en `compartido/prospectos.js`), reclamos y solicitudes sobre datos personales.
- **Comercial:** simulador con PDF.
- **Administración:** equipo con acceso y registro de actividad.

## Instalar en la PC

Requiere [Node.js 24](https://nodejs.org) o superior.

```bash
git clone -b angel-dev https://github.com/pieroduenas-prog/global-funding.git
cd global-funding/app
npm install
npm run dev
```

Abre <http://localhost:5180>. No hace falta configurar nada: la base y una clave de cifrado local se crean solas en `datos/`, carpeta que no se sube al repositorio. Para empezar de cero, detén el programa y borra esa carpeta.

| Comando | Para qué sirve |
|---|---|
| `npm run dev` | Trabajar en la PC: web en el puerto 5180 y API en el 5181 |
| `npm test` | Ejecutar las pruebas del servidor y del simulador |
| `npm run build` | Compilar la web en `dist/` |
| `npm start` | Ejecutar la versión compilada en un servidor; necesita las variables de `.env.example` |

## Cómo probarlo

Usa una ventana normal para el cliente y una de incógnito para la intranet, así no se cruzan las sesiones.

1. **Cliente nuevo:** regístrate en la plataforma, completa la ficha, descarga el PDF y envíala.
2. **Revisión:** en la intranet, abre la ficha en **Fichas**, revísala y apruébala.
3. **Inversión:** en **Operaciones**, vincula un título valor al cliente y comprueba que lo vea en su plataforma.
4. **Mancomunada:** entra como Ana Pérez («Entrar sin registrarme»), propón un cambio, cierra sesión y acéptalo como Luis Gómez («entra como él»).
5. **Web:** envía el formulario de contacto y un reclamo; los dos llegan a la intranet.

## Estructura

```text
app/
├── src/
│   ├── web/          Página web pública
│   ├── sistema/      Ficha, plataforma e intranet
│   └── comun/        Conexión con la API y aviso de prueba
├── compartido/       Reglas, cálculos y textos legales que usan el navegador y el servidor
├── servidor/         API
│   ├── rutas/        Direcciones que atiende: públicas, acceso, cliente e internas
│   └── pruebas/      Pruebas automáticas
├── herramientas/     Arranque en la PC y alta de la primera persona del equipo
├── despliegue/       Configuración para publicar con Docker
└── docs/             Imágenes de este documento
```

| Si necesitas cambiar… | Ve a… |
|---|---|
| Textos legales | `compartido/legal.js` (sube también `VERSION_LEGAL` para que se vuelvan a aceptar) |
| Campos y reglas de la ficha | `compartido/schema.js` |
| Cálculo del simulador | `compartido/simulador.js` |
| Firma con Keynua | `servidor/keynua.js` (conexión), `servidor/firmas.js` (envíos y tope) y `servidor/simulador-firma.js` (solo demostración) |
| Envío de correos | `servidor/correo.js` |
| Límites y plazos | `servidor/config.js` |

**Tecnología:** JavaScript y Vite en la web, Fastify en la API, SQLite como base de datos, pdfmake para los PDF y Docker para publicar.

### Relación con el resto del repositorio

Todo lo de esta rama está en `app/`; las demás carpetas no se modificaron. El diseño es el de la maqueta original, al día hasta el commit `4b68371`:

- `src/web/` parte de la web de la raíz. Lo propio está en `web.css`, `derechos.js` y en el guardado en nuestro servidor.
- `src/sistema/` parte de `plataforma/src`, con los cambios mínimos para nuestro servidor. Lo propio está en `db.js`, que reemplaza la conexión con Supabase, y en `propio.css`.

**El diseño debe seguir igual a la maqueta**, con los colores y la letra del manual de marca (Manrope, `#0F2D48`, `#1E4364` y `#34658E`).

### Diferencias a propósito con la maqueta

- **Acceso:** contraseña de 8 caracteres o más y código en cada ingreso. La contraseña olvidada también se cambia con un código.
- **Ficha:** el avance se guarda cifrado en el servidor, no en el navegador.
- **Datos personales:** página "Sus derechos sobre sus datos" (pie de la web y de la plataforma, y Política de privacidad) y su sección en la intranet, por la Ley N.° 29733.
- **Contacto:** WhatsApp se abre después de guardar los datos, para no perder a nadie si algo falla.
- **Títulos retirados:** dejan de mostrarse, pero queda su registro.

## Seguridad

- **Acceso:** contraseñas protegidas con scrypt, bloqueo temporal tras varios intentos fallidos y cierre de sesión por inactividad.
- **Operaciones sensibles:** abrir, aceptar o cambiar una inversión pide un código nuevo, de un solo uso.
- **Datos:** fichas, inversiones, prospectos, reclamos y adjuntos se guardan cifrados con AES-256-GCM.
- **Permisos:** cada cliente ve solo lo suyo y nunca los campos de uso interno.
- **Registro de actividad:** anota quién abrió cada ficha y exportó cada reporte, y detecta si alguien altera el registro.
- **Web:** política de contenido estricta (CSP), protección CSRF y límite de peticiones por IP.
- **Conservación:** una tarea diaria borra lo que venció y hace un respaldo verificado.

> [!IMPORTANT]
> Este repositorio es público. No subas `.env`, llaves, datos de clientes ni detalles del servidor.

## Publicar en un servidor

Necesita Docker Swarm y Traefik.

1. Crea el `.env` en el servidor. Las variables están explicadas en [`.env.example`](.env.example) y en [`despliegue/stack-vps.yml`](despliegue/stack-vps.yml).
2. Construye la imagen: `docker build -t global-funding:1.41 .`
3. Pon esa versión en `VERSION`, dentro del `.env`.
4. Despliega desde la carpeta del `.env`:

   ```bash
   set -a && . ./.env && set +a && docker stack deploy -c stack-vps.yml globalfunding
   ```

Guarda una copia de `GF_CLAVE_DATOS` fuera del servidor: **si se pierde, los datos no se pueden recuperar.**

**Modos de funcionamiento**

| Modo | Variables | Uso |
|---|---|---|
| Real | `GF_DEMO=0` | Clientes reales; exige el correo configurado |
| Demostración con clave | `GF_DEMO=1` y `GF_CLAVE_MUESTRA` | Mostrarlo a un grupo cerrado |
| Demostración abierta | `GF_DEMO=1` y `GF_DEMO_ABIERTA=1` | Solo datos ficticios |

**Primera persona del equipo:** ejecuta `node --no-warnings herramientas/crear-equipo.js persona@empresa.pe`. Luego esa persona entra a la intranet y crea su contraseña con «¿Olvidaste tu contraseña?». A las demás se les da acceso en **Equipo con acceso**.

## Pendientes

Antes de trabajar con clientes reales:

- [ ] **Keynua:** la ficha y los contratos (Marco, Complementario y Orden de Compra) se envían a firmar juntos o por separado, con DNI, carné de extranjería o pasaporte (este con otro proceso y el permiso de Migraciones verificado). Cada envío pide confirmación y queda en **Firmas** con quién lo hizo; `KEYNUA_TOPE_MES` limita cuántos se hacen al mes (20 si no se indica). Al firmarse, el PDF se guarda cifrado. Está probado con respuestas simuladas: falta cargar las llaves y el secreto del webhook, y probarlo con la cuenta. Sin llaves, la demostración simula la firma y el sistema real la marca a mano. Con llaves de prueba, y siempre en la demostración, solo se envía a los correos de `KEYNUA_CORREOS_PRUEBA`.
- [x] **Correo:** credenciales de Microsoft Graph cargadas en el servidor; los correos salen desde inversionista@globalfunding.com.pe.
- [x] **Inversiones:** el equipo registra cada inversión, sus documentos y sus pagos en Operaciones; el cronograma se calcula solo.
- [ ] **Textos legales:** bancos de datos inscritos el 22/12/2026: inversionistas (PJ-2026-7247) y potenciales inversionistas (PJ-2026-7249); falta que legal autorice quitar la marca de borrador.
- [x] **Publicación:** en www.globalfunding.com.pe, en el servidor de la empresa (`despliegue/stack-produccion.yml`).
- [ ] **Base de datos:** decidir si se mantiene SQLite o se pasa a SQL Server.
- [ ] **Seguridad:** prueba de penetración por un tercero.
