// Libro de reclamaciones virtual de GLOBAL FUNDING S.A.C.
// La hoja se guarda en el servidor, que le asigna el código y envía la copia por correo.
import '../comun/aviso-prueba.js';
import { api } from '../comun/api.js';
import ubigeo from '../../compartido/ubigeo.json';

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
  dep.innerHTML = '<option value="">Seleccione un departamento</option>' +
    Object.keys(ubigeo).map((d) => `<option value="${d}">${titulo(d)}</option>`).join("");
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
  ok.querySelector("[data-imprimir]").addEventListener("click", () => window.print());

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
    const montoTxt = valor("monto").replace(/,(?=\d{3})/g, "").replace(",", ".");
    const hoja = {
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
      monto: montoTxt || null,
      descripcion: valor("descripcion"),
      tipo: form.querySelector("[name=tipo]:checked").value,
      detalle: valor("detalle"),
      pedido: valor("pedido"),
      conforme: true,
      acepta_privacidad: true,
    };
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Registrando…";
    try {
      const { codigo } = await api.post("/reclamaciones", hoja);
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
        ...(hoja.monto != null ? [["Monto reclamado", `${hoja.moneda === "USD" ? "US$" : "S/"} ${Number(hoja.monto).toFixed(2)}`]] : []),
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
      error.textContent = `${err.message} Si el problema sigue, escríbanos a inversionista@globalfunding.com.pe.`;
      error.hidden = false;
      btn.disabled = false;
      btn.textContent = "Registrar";
    }
  });
})();
