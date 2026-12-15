// ===== Configuración =====
// Enlace a la ficha de registro de clientes.
const URL_REGISTRO = "https://pieroduenas-prog.github.io/gf-ficha-registro/";
// ===========================

document.querySelectorAll("[data-registro]").forEach((a) => {
  // "crear" abre la pestaña Crear cuenta; "ingresar", la pestaña Ingresar de la plataforma
  a.href = URL_REGISTRO + (a.dataset.registro === "ingresar" ? "#/ingresar" : "#/registrate");
  a.rel = "noopener";
});

// Formulario "Agende una reunión" (2 pasos): guarda el prospecto en Supabase (tabla prospectos).
(() => {
  const form = document.getElementById("cita");
  if (!form) return;
  const ok = document.getElementById("cita-ok");
  const slides = form.querySelectorAll(".lead-form__slide");
  const btnSig = form.querySelector("[data-siguiente]");
  const btnAtras = form.querySelector("[data-atras]");
  const btn = form.querySelector("button[type=submit]");
  const error1 = form.querySelector("[data-error='1']");
  const error = document.getElementById("cita-error");
  const montos = document.getElementById("cita-montos");
  const campo = (n) => form.elements[n];
  const valor = (n) => { const c = campo(n); return c ? (c.value || "").trim() : ""; };
  const cfg = window.GF_CONFIG || {};
  const conectado = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);

  // Rangos de monto por moneda (valores que se guardan en prospectos.monto_rango).
  const RANGOS = {
    // [valor, texto del botón, texto para el mensaje de WhatsApp]
    PEN: [["PEN_MENOS_35K", "Menos de S/ 35,000", "menos de S/ 35,000"], ["PEN_35K_100K", "S/ 35,000 – 100,000", "entre S/ 35,000 y S/ 100,000"], ["PEN_100K_MAS", "S/ 100,000 a más", "S/ 100,000 a más"]],
    USD: [["USD_MENOS_10K", "Menos de US$ 10,000", "menos de US$ 10,000"], ["USD_10K_30K", "US$ 10,000 – 30,000", "entre US$ 10,000 y US$ 30,000"], ["USD_30K_MAS", "US$ 30,000 a más", "US$ 30,000 a más"]],
  };
  const pintarMontos = (moneda) => {
    montos.innerHTML = RANGOS[moneda].map(([v, t], k) =>
      `<label class="opcion"><input type="radio" name="monto_rango" value="${v}"${k ? "" : " required"}><span>${t}</span></label>`).join("");
  };

  const irA = (n) => {
    slides.forEach((s) => { s.hidden = s.dataset.paso !== String(n); });
    const primero = form.querySelector(`[data-paso="${n}"] input`);
    if (primero) primero.focus({ preventScroll: true });
  };

  const validar1 = () => {
    const errores = [];
    if (valor("nombre").length < 3) errores.push(["nombre", "Ingrese sus nombres y apellidos."]);
    const cel = valor("celular").replace(/\D/g, "");
    if (valor("codigo_pais") === "PE") {
      if (!/^9\d{8}$/.test(cel)) errores.push(["celular", "Ingrese un celular válido (9 dígitos)."]);
    } else if (!/^\d{6,14}$/.test(cel)) errores.push(["celular", "Ingrese un celular válido."]);
    if (valor("tipo_documento") === "DNI") {
      if (!/^\d{8}$/.test(valor("numero_documento"))) errores.push(["numero_documento", "El DNI tiene 8 dígitos."]);
    } else if (!/^[A-Za-z0-9]{6,15}$/.test(valor("numero_documento"))) {
      errores.push(["numero_documento", "Revise el número de documento."]);
    }
    return errores;
  };
  const completo1 = () => ["nombre", "celular", "numero_documento"].every((n) => valor(n));
  const completo2 = () => Boolean(form.querySelector("[name=moneda]:checked") && form.querySelector("[name=monto_rango]:checked")) &&
    campo("acepta_terminos").checked && campo("acepta_declaracion").checked;
  const actualizar = () => { btnSig.disabled = !completo1(); btn.disabled = !completo2(); };
  const limpiar = () => {
    error1.hidden = true; error.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
  };

  form.addEventListener("input", (e) => {
    if (e.target.name === "celular") {
      e.target.value = e.target.value.replace(/\D/g, "").slice(0, valor("codigo_pais") === "PE" ? 9 : 14);
    }
    actualizar(); limpiar();
  });
  form.addEventListener("change", (e) => {
    if (e.target.name === "tipo_documento") {
      const dni = e.target.value === "DNI";
      const num = campo("numero_documento");
      num.maxLength = dni ? 8 : 15;
      num.inputMode = dni ? "numeric" : "text";
    }
    if (e.target.name === "moneda") pintarMontos(e.target.value);
    actualizar();
  });
  // Enter en el paso 1 avanza al paso 2
  form.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.closest("[data-paso='1']")) { e.preventDefault(); if (!btnSig.disabled) btnSig.click(); }
  });

  btnSig.addEventListener("click", () => {
    const errores = validar1();
    if (errores.length) {
      errores.forEach(([n]) => campo(n).setAttribute("aria-invalid", "true"));
      error1.textContent = errores.map(([, m]) => m).join(" ");
      error1.hidden = false;
      campo(errores[0][0]).focus();
      return;
    }
    irA(2);
  });
  btnAtras.addEventListener("click", () => irA(1));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!completo2() || btn.dataset.enviando) return;
    if (validar1().length) { irA(1); btnSig.click(); return; }
    if (valor("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor("email"))) {
      campo("email").setAttribute("aria-invalid", "true");
      error.textContent = "Revise el correo electrónico.";
      error.hidden = false;
      campo("email").focus();
      return;
    }
    const prospecto = {
      nombre: valor("nombre"),
      tipo_documento: valor("tipo_documento"),
      numero_documento: valor("numero_documento"),
      celular: `${campo("codigo_pais").selectedOptions[0].dataset.prefijo} ${valor("celular").replace(/\D/g, "")}`,
      email: valor("email").toLowerCase() || null,
      moneda: form.querySelector("[name=moneda]:checked").value,
      monto_rango: form.querySelector("[name=monto_rango]:checked").value,
      acepta_terminos: true,
      acepta_declaracion: true,
      origen: "web",
      estado: "nuevo",
    };
    const numeroWa = String(cfg.whatsapp || "").replace(/\D/g, "");
    if (!numeroWa) {
      console.warn("[Global Funding] Falta el número de WhatsApp en config.js.");
      error.textContent = "Por ahora no pudimos abrir WhatsApp. Escríbanos a inversionista@globalfunding.com.pe.";
      error.hidden = false;
      return;
    }
    // Mensaje prellenado para el asesor
    const rango = RANGOS[prospecto.moneda].find(([v]) => v === prospecto.monto_rango)[2];
    const mensaje = `Hola, mi nombre es ${prospecto.nombre}. Estoy interesado en invertir ${rango}. ` +
      "¿Me puedes brindar mayor información sobre los productos de inversión de Global Funding?";
    const urlWa = `https://wa.me/${numeroWa}?text=${encodeURIComponent(mensaje)}`;
    ok.querySelector("[data-wa-link]").href = urlWa;
    // Se abre en el mismo clic (si no, el navegador lo bloquea como ventana emergente)
    const ventana = window.open(urlWa, "_blank");
    if (ventana) ventana.opener = null;
    // Prellenado de la ficha (autorización 4 de la declaración): datos no sensibles
    try {
      const previo = JSON.parse(localStorage.getItem("gf_ficha_borrador") || "null") || {};
      localStorage.setItem("gf_ficha_borrador", JSON.stringify({
        ...previo,
        tipo_documento: prospecto.tipo_documento,
        numero_documento: prospecto.numero_documento,
        celular: prospecto.celular,
        ...(prospecto.email ? { email: prospecto.email } : {}),
      }));
    } catch { /* sin almacenamiento */ }
    form.hidden = true;
    ok.hidden = false;
    ok.focus();
    if (!ventana) location.href = urlWa;
    // Guarda el prospecto en Supabase sin bloquear la conversación
    if (!conectado) {
      console.warn("[Global Funding] Supabase no está configurado en config.js: el prospecto no se guardó.", prospecto);
      return;
    }
    try {
      const r = await fetch(`${cfg.supabaseUrl.replace(/\/$/, "")}/rest/v1/prospectos`, {
        keepalive: true,
        method: "POST",
        headers: {
          apikey: cfg.supabaseAnonKey,
          Authorization: `Bearer ${cfg.supabaseAnonKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify(prospecto),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (err) {
      console.error("[Global Funding] No se pudo guardar el prospecto:", err);
    }
  });
})();

const burger = document.getElementById("burger");
const nav = document.getElementById("nav");
burger.addEventListener("click", () => {
  const open = nav.classList.toggle("is-open");
  burger.setAttribute("aria-expanded", String(open));
});
nav.querySelectorAll("a").forEach((a) =>
  a.addEventListener("click", () => {
    nav.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
  })
);

document.getElementById("year").textContent = new Date().getFullYear();

// Pantalla de carga: se muestra al menos 1,2 s y se oculta cuando la página termina de cargar (máx. 5 s).
(() => {
  const loader = document.getElementById("loader");
  if (!loader) return;
  const inicio = performance.now();
  let hecho = false;
  const ocultar = () => {
    if (hecho) return;
    hecho = true;
    const espera = Math.max(0, 1200 - (performance.now() - inicio));
    setTimeout(() => {
      loader.classList.add("is-done");
      document.body.classList.remove("is-loading");
      setTimeout(() => loader.remove(), 700);
    }, espera);
  };
  if (document.readyState === "complete") ocultar();
  else window.addEventListener("load", ocultar);
  setTimeout(ocultar, 5000);
})();

/* Textos legales en ventana emergente (pop-up) */
(function () {
  const dlg = document.getElementById('modal-legal');
  const L = window.GF_LEGAL;
  if (!dlg || !L) return;
  const titulo = document.getElementById('modal-legal-titulo');
  const body = document.getElementById('modal-legal-body');
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function abrir(clave) {
    const d = L[clave]; if (!d) return;
    titulo.textContent = d.titulo;
    let html = `<p class="legal__meta">${esc(d.actualizado)}</p><p class="legal__draft">Borrador pendiente de revisión legal.</p>`;
    if (d.intro) html += `<p>${esc(d.intro)}</p>`;
    html += d.secciones.map(([t, ps]) => `<h3>${esc(t)}</h3>${ps.map((x) => `<p>${esc(x)}</p>`).join('')}`).join('');
    if (d.cierre) html += d.cierre.map((x) => `<p>${esc(x)}</p>`).join('');
    body.innerHTML = html;
    body.scrollTop = 0;
    if (!dlg.open) dlg.showModal();
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-legal]');
    if (a) { e.preventDefault(); abrir(a.dataset.legal); return; }
    if (e.target.closest('[data-cerrar]') || e.target === dlg) dlg.close();
  });
})();

/* El inicio ocupa exactamente la pantalla bajo el encabezado; los enlaces #inicio suben al tope */
(function () {
  const header = document.querySelector('.header');
  const fijar = () => document.documentElement.style.setProperty('--hdr', (header ? header.offsetHeight : 73) + 'px');
  fijar(); window.addEventListener('resize', fijar);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href="#inicio"]');
    if (!a) return;
    e.preventDefault();
    document.getElementById('nav')?.classList.remove('is-open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    history.replaceState(null, '', location.pathname + location.search);
  });
})();

// Cifras del Grupo Global: cuentan de 0 al valor al entrar en pantalla
(() => {
  const nums = document.querySelectorAll("[data-contar]");
  if (!nums.length || !("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const fmt = (n) => n.toLocaleString("en-US");
  const animar = (el) => {
    const fin = Number(el.dataset.contar);
    const dur = 1200;
    const t0 = performance.now();
    const paso = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = fmt(Math.round(fin * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  };
  nums.forEach((el) => { el.textContent = "0"; });
  const io = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      animar(e.target);
    });
  }, { threshold: 0.6 });
  nums.forEach((el) => io.observe(el));
})();
