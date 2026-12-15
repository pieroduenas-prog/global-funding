// Libro de reclamaciones virtual de GLOBAL FUNDING S.A.C.
// Guarda cada hoja en Supabase (tabla public.reclamaciones, ver supabase/reclamaciones.sql).
(() => {
  const form = document.getElementById("libro");
  const ok = document.getElementById("libro-ok");
  const error = document.getElementById("lr-error");
  const campo = (n) => form.elements[n];
  const valor = (n) => (campo(n).value || "").trim();
  const hoy = new Date();
  document.getElementById("lr-fecha").textContent = hoy.toLocaleDateString("es-PE");
  document.getElementById("year").textContent = hoy.getFullYear();
  campo("fecha_hecho").max = hoy.toISOString().slice(0, 10);

  // Departamento → provincia → distrito
  const dep = campo("departamento"), prov = campo("provincia"), dist = campo("distrito");
  const opciones = (sel, lista, vacio) => {
    sel.innerHTML = `<option value="">${vacio}</option>` + lista.map((x) => `<option>${x}</option>`).join("");
    sel.disabled = !lista.length;
  };
  const titulo = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  let ubigeo = {};
  fetch("./assets/data/ubigeo.json").then((r) => r.json()).then((u) => {
    ubigeo = u;
    dep.innerHTML = '<option value="">Seleccione un departamento</option>' +
      Object.keys(u).map((d) => `<option value="${d}">${titulo(d)}</option>`).join("");
  }).catch(() => {});
  dep.addEventListener("change", () => {
    opciones(prov, Object.keys(ubigeo[dep.value] || {}), "Seleccione una provincia");
    opciones(dist, [], "Seleccione un distrito");
  });
  prov.addEventListener("change", () => opciones(dist, (ubigeo[dep.value] || {})[prov.value] || [], "Seleccione un distrito"));

  // Menor de edad → nombre del padre, madre o apoderado
  const menor = form.querySelector("[data-menor]");
  campo("menor_edad").addEventListener("change", (e) => {
    menor.hidden = !e.target.checked;
    campo("apoderado").required = e.target.checked;
  });

  form.addEventListener("input", () => { error.hidden = true; });

  const validar = () => {
    const faltan = [...form.querySelectorAll("[required]")].filter((el) =>
      !el.disabled && (el.type === "checkbox" ? !el.checked : el.type === "radio" ? !form.querySelector(`[name=${el.name}]:checked`) : !el.value.trim()));
    if (faltan.length) return [faltan[0], "Complete los campos obligatorios (*)."];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor("email"))) return [campo("email"), "Revise el correo electrónico."];
    if (valor("tipo_documento") === "DNI" && !/^\d{8}$/.test(valor("numero_documento"))) return [campo("numero_documento"), "El DNI tiene 8 dígitos."];
    if (valor("monto") && !/^\d+([.,]\d{1,2})?$/.test(valor("monto").replace(/,(?=\d{3})/g, ""))) return [campo("monto"), "Revise el monto reclamado."];
    return null;
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const problema = validar();
    if (problema) {
      error.textContent = problema[1];
      error.hidden = false;
      problema[0].focus();
      return;
    }
    const al = crypto.getRandomValues(new Uint32Array(2));
    const codigo = `LR-${hoy.getFullYear()}-${(al[0].toString(36) + al[1].toString(36)).toUpperCase().slice(0, 8)}`;
    const montoTxt = valor("monto").replace(/,(?=\d{3})/g, "").replace(",", ".");
    const hoja = {
      codigo,
      nombres: valor("nombres"),
      apellidos: valor("apellidos"),
      email: valor("email").toLowerCase(),
      telefono: valor("telefono"),
      tipo_documento: valor("tipo_documento"),
      numero_documento: valor("numero_documento"),
      departamento: valor("departamento"),
      provincia: valor("provincia"),
      distrito: valor("distrito"),
      direccion: valor("direccion"),
      menor_edad: campo("menor_edad").checked,
      apoderado: campo("menor_edad").checked ? valor("apoderado") : null,
      producto: valor("producto"),
      fecha_hecho: valor("fecha_hecho"),
      moneda: montoTxt ? valor("moneda") : null,
      monto: montoTxt ? Number(montoTxt) : null,
      descripcion: valor("descripcion"),
      tipo: form.querySelector("[name=tipo]:checked").value,
      detalle: valor("detalle"),
      pedido: valor("pedido"),
      conforme: true,
      acepta_privacidad: true,
      estado: "recibido",
    };
    const cfg = window.GF_CONFIG || {};
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      console.warn("[Global Funding] Supabase no está configurado en config.js: la hoja no se guardó.", hoja);
      error.textContent = "Por ahora no pudimos registrar su reclamo o queja. Escríbanos a inversionista@globalfunding.com.pe.";
      error.hidden = false;
      return;
    }
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Registrando…";
    try {
      const r = await fetch(`${cfg.supabaseUrl.replace(/\/$/, "")}/rest/v1/reclamaciones`, {
        method: "POST",
        headers: {
          apikey: cfg.supabaseAnonKey,
          Authorization: `Bearer ${cfg.supabaseAnonKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify(hoja),
      });
      if (!r.ok) throw new Error(await r.text());
      ok.querySelector("[data-ok-tipo]").textContent = hoja.tipo;
      ok.querySelector("[data-ok-codigo]").textContent = codigo;
      ok.querySelector("[data-ok-email]").textContent = hoja.email;
      const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      const filas = [
        ["Fecha de registro", hoy.toLocaleString("es-PE")],
        ["Consumidor", `${hoja.nombres} ${hoja.apellidos}`],
        ["Documento", `${hoja.tipo_documento} ${hoja.numero_documento}`],
        ["Domicilio", `${hoja.direccion}, ${hoja.distrito}, ${hoja.provincia}, ${titulo(hoja.departamento)}`],
        ["Teléfono / correo", `${hoja.telefono} · ${hoja.email}`],
        ...(hoja.menor_edad ? [["Padre, madre o apoderado", hoja.apoderado]] : []),
        ["Bien contratado", hoja.producto === "producto" ? "Producto" : "Servicio"],
        ["Fecha del hecho", hoja.fecha_hecho],
        ...(hoja.monto != null ? [["Monto reclamado", `${hoja.moneda === "USD" ? "US$" : "S/"} ${hoja.monto.toFixed(2)}`]] : []),
        ["Descripción", hoja.descripcion],
        ["Tipo", hoja.tipo === "queja" ? "Queja" : "Reclamo"],
        ["Detalle", hoja.detalle],
        ["Pedido", hoja.pedido],
      ];
      ok.querySelector("[data-ok-resumen]").innerHTML = filas.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
      form.hidden = true;
      ok.hidden = false;
      ok.focus();
      window.scrollTo(0, 0);
    } catch (err) {
      console.error(err);
      error.textContent = "No pudimos registrar su reclamo o queja. Inténtelo de nuevo o escríbanos a inversionista@globalfunding.com.pe.";
      error.hidden = false;
      btn.disabled = false;
      btn.textContent = "Registrar";
    }
  });
})();
