/**
 * ProClima Termomecánica SRL — backend en Google Apps Script.
 * Guarda clientes, equipos y reportes en la planilla de Google Sheets
 * a la que está vinculado este script, y genera el PDF de cada reporte en Drive.
 *
 * Primera vez: ejecutar la función `setup` desde el editor (botón ▶).
 */

const HOJAS = {
  Clientes: ['id', 'nombre', 'telefono', 'direccion', 'notas', 'creado'],
  Equipos: ['id', 'clienteId', 'tipo', 'inverter', 'ubicacion', 'marca', 'modelo',
    'capacidad', 'refrigerante', 'serie', 'notas', 'creado', 'unidades', 'frecuencia'],
  Pedidos: ['id', 'fecha', 'estado', 'nombre', 'telefono', 'direccion', 'tipo', 'marca', 'ubicacion',
    'problemas', 'desde', 'urgencia', 'comentario', 'modelo', 'capacidad', 'inverter', 'foto'],
  Reportes: ['id', 'fecha', 'clienteId', 'equipoId', 'cliente', 'equipo', 'tecnico',
    'servicio', 'estadoGeneral', 'proximaVisita', 'pdfUrl', 'json'],
};

const CONFIG_DEFAULT = [
  ['EMPRESA', 'ProClima Termomecánica SRL'],
  ['TELEFONO', '5491169415916'],
  ['EMAIL', 'proclimaservicios@gmail.com'],
  ['HORARIO', 'Lunes a viernes de 8 a 18 hs'],
  ['LEMA', 'Soluciones Integrales en Climatización & HVAC'],
  ['LOGO_ID', ''],
  ['PIN', '1234'],
  ['CARPETA_PDF', ''],
];

/* ---------- Web app ---------- */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(config_().EMPRESA || 'ProClima Termomecánica SRL')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

/* ---------- Setup ---------- */

function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(HOJAS).forEach(function (nombre) {
    let sh = ss.getSheetByName(nombre);
    if (!sh) sh = ss.insertSheet(nombre);
    if (sh.getLastRow() === 0) {
      sh.appendRow(HOJAS[nombre]);
      sh.setFrozenRows(1);
    } else {
      // Columnas nuevas de versiones posteriores: se agregan al final sin tocar los datos
      const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      HOJAS[nombre].forEach(function (k) {
        if (h.indexOf(k) < 0) { sh.getRange(1, sh.getLastColumn() + 1).setValue(k); h.push(k); }
      });
    }
    sh.getRange(1, 1, 1, HOJAS[nombre].length).setFontWeight('bold');
    sh.getRange('A:Z').setNumberFormat('@'); // todo como texto (teléfonos, ids)
  });
  let cfg = ss.getSheetByName('Config');
  if (!cfg) {
    cfg = ss.insertSheet('Config');
    cfg.getRange(1, 1, CONFIG_DEFAULT.length, 2).setValues(CONFIG_DEFAULT);
    cfg.getRange('B:B').setNumberFormat('@');
  }
  // Agrega claves de Config nuevas sin pisar las que ya existen
  const actual = config_();
  CONFIG_DEFAULT.forEach(function (kv) { if (!(kv[0] in actual)) setConfig_(kv[0], kv[1]); });
  const c = config_();
  if (!c.CARPETA_PDF) {
    const carpeta = DriveApp.createFolder('Reportes PDF - ' + (c.EMPRESA || 'ProClima Termomecánica SRL'));
    setConfig_('CARPETA_PDF', carpeta.getId());
  }
  const def = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
}

/* ---------- API llamada desde la app ---------- */

function login(pin) {
  return String(pin) === String(config_().PIN);
}

function getData(pin) {
  checkPin_(pin);
  const reportes = filas_('Reportes').map(function (r) {
    delete r.json;
    return r;
  });
  return {
    clientes: filas_('Clientes'),
    equipos: filas_('Equipos'),
    reportes: reportes,
    pedidos: filas_('Pedidos'),
    empresa: config_().EMPRESA,
    telefono: config_().TELEFONO,
    email: config_().EMAIL || '',
    horario: config_().HORARIO || '',
    lema: config_().LEMA || '',
    logoUrl: logoUrl_(),
    webUrl: ScriptApp.getService().getUrl(),
  };
}

function saveCliente(pin, c) {
  checkPin_(pin);
  return upsert_('Clientes', c);
}

function saveEquipo(pin, e) {
  checkPin_(pin);
  return upsert_('Equipos', e);
}

function saveReporte(pin, r) {
  checkPin_(pin);
  const cfg = config_();
  r.id = Utilities.getUuid().replace(/-/g, '');
  r.fecha = new Date().toISOString();
  r.empresa = cfg.EMPRESA;
  r.fotos = (r.fotos || []).filter(function (f) { return /^[\w-]{20,}$/.test(String(f.id)); }).map(function (f) {
    return { id: f.id, lado: String(f.lado || ''), parte: String(f.parte || ''), cap: String(f.cap || '').slice(0, 80),
      url: 'https://drive.google.com/thumbnail?id=' + f.id + '&sz=w1200' };
  });
  r.telEmpresa = cfg.TELEFONO;
  r.emailEmpresa = cfg.EMAIL || '';
  r.lemaEmpresa = cfg.LEMA || '';
  r.logoUrl = logoUrl_();

  // PDF en Drive, visible para cualquiera con el link
  let pdfUrl = '';
  try {
    const html = htmlPdf_(r);
    const blob = Utilities.newBlob(html, 'text/html', 'r.html').getAs('application/pdf')
      .setName('Reporte ' + r.cliente.nombre + ' ' + r.fecha.slice(0, 10) + '.pdf');
    const carpeta = cfg.CARPETA_PDF ? DriveApp.getFolderById(cfg.CARPETA_PDF) : DriveApp.getRootFolder();
    const file = carpeta.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    pdfUrl = file.getUrl();
  } catch (err) {
    console.error('No se pudo generar el PDF: ' + err);
  }
  r.pdfUrl = pdfUrl;

  const fila = {
    id: r.id, fecha: r.fecha, clienteId: r.cliente.id, equipoId: r.equipo.id,
    cliente: r.cliente.nombre, equipo: r.equipoDesc, tecnico: r.tecnico,
    servicio: r.servicio, estadoGeneral: r.estadoGeneral, proximaVisita: r.proximaVisita || '',
    pdfUrl: pdfUrl, json: JSON.stringify(r),
  };
  append_('Reportes', fila);
  return { id: r.id, fecha: r.fecha, pdfUrl: pdfUrl, webUrl: ScriptApp.getService().getUrl() };
}

/** Sube una foto (JPEG en base64) a la carpeta de fotos y la deja visible con el link. */
function uploadFoto(pin, b64, nombre) {
  checkPin_(pin);
  if (!b64 || b64.length > 8 * 1024 * 1024) throw new Error('Foto inválida o muy pesada');
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', String(nombre || 'foto.jpg').slice(0, 120));
  const file = carpetaFotos_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { id: file.getId() };
}

function carpetaFotos_() {
  const c = config_();
  if (c.CARPETA_FOTOS) {
    try { return DriveApp.getFolderById(c.CARPETA_FOTOS); } catch (e) { /* se recrea abajo */ }
  }
  const padre = c.CARPETA_PDF ? DriveApp.getFolderById(c.CARPETA_PDF) : DriveApp.getRootFolder();
  const f = padre.createFolder('Fotos');
  setConfig_('CARPETA_FOTOS', f.getId());
  return f;
}

/** Logo: subí la imagen a Drive y pegá su ID en Config → LOGO_ID. */
function logoUrl_() {
  const id = String(config_().LOGO_ID || '').trim();
  if (!/^[\w-]{20,}$/.test(id)) return '';
  try { DriveApp.getFileById(id).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { return ''; }
  return 'https://drive.google.com/thumbnail?id=' + id + '&sz=w400';
}

function fotoData_(id) {
  try {
    const b = DriveApp.getFileById(id).getBlob();
    return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
  } catch (e) { return ''; }
}

/** Pública: datos de la empresa para el formulario de fallas. */
function getInfo() {
  const c = config_();
  return { empresa: c.EMPRESA || '', telefono: c.TELEFONO || '', email: c.EMAIL || '', horario: c.HORARIO || '' };
}

/** Pública: el cliente avisa una falla desde el link ?falla. */
function savePedido(p) {
  // Freno anti-spam: máximo 30 pedidos cada 10 minutos.
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('pedidos10m') || 0);
  if (n >= 30) throw new Error('Demasiados pedidos seguidos. Probá en unos minutos o escribinos por WhatsApp.');
  cache.put('pedidos10m', String(n + 1), 600);

  const lim = function (v, max) { return String(v == null ? '' : v).trim().slice(0, max); };
  const fila = {
    id: Utilities.getUuid().replace(/-/g, '').slice(0, 12),
    fecha: new Date().toISOString(),
    estado: 'Nuevo',
    nombre: lim(p.nombre, 80), telefono: lim(p.telefono, 30), direccion: lim(p.direccion, 150),
    tipo: lim(p.tipo, 60), marca: lim(p.marca, 40), ubicacion: lim(p.ubicacion, 60),
    problemas: lim(p.problemas, 600), desde: lim(p.desde, 30), urgencia: lim(p.urgencia, 40),
    comentario: lim(p.comentario, 1000),
    modelo: lim(p.modelo, 60), capacidad: lim(p.capacidad, 40), inverter: lim(p.inverter, 10), foto: '',
  };
  if (!fila.nombre || !fila.telefono || !fila.direccion || !fila.problemas) throw new Error('Faltan datos');
  // Foto opcional de la etiqueta del equipo (ya viene achicada desde el celular).
  const m = String(p.foto || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/);
  if (m && m[2].length < 2 * 1024 * 1024) {
    try {
      const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), 'image/' + m[1], 'pedido_' + fila.id + '.jpg');
      const file = carpetaFotos_().createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      fila.foto = 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
    } catch (e) { /* si falla la foto, el pedido igual se guarda */ }
  }
  append_('Pedidos', fila);
  return { id: fila.id, foto: fila.foto };
}

function updatePedido(pin, id, estado) {
  checkPin_(pin);
  if (['Nuevo', 'Agendado', 'Resuelto'].indexOf(estado) < 0) throw new Error('Estado inválido');
  const sh = SpreadsheetApp.getActive().getSheetByName('Pedidos');
  const datos = sh.getDataRange().getValues();
  const iEst = datos[0].indexOf('estado') + 1;
  for (let i = 1; i < datos.length; i++) {
    if (String(datos[i][0]) === String(id)) { sh.getRange(i + 1, iEst).setValue(estado); return true; }
  }
  throw new Error('Pedido no encontrado');
}

/** Pública: la usa el cliente al abrir el link del reporte. Solo devuelve ESE reporte. */
function getReporte(id) {
  if (!id || String(id).length < 20) return null;
  const sh = SpreadsheetApp.getActive().getSheetByName('Reportes');
  const datos = sh.getDataRange().getValues();
  const h = datos[0];
  const iId = h.indexOf('id'), iJson = h.indexOf('json');
  for (let i = 1; i < datos.length; i++) {
    if (String(datos[i][iId]) === String(id)) return JSON.parse(datos[i][iJson]);
  }
  return null;
}

/* ---------- Helpers ---------- */

function checkPin_(pin) {
  if (!login(pin)) throw new Error('PIN incorrecto');
}

function config_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Config');
  const out = {};
  if (!sh) return out;
  sh.getDataRange().getValues().forEach(function (f) { if (f[0]) out[f[0]] = String(f[1]); });
  return out;
}

function setConfig_(k, v) {
  const sh = SpreadsheetApp.getActive().getSheetByName('Config');
  const datos = sh.getDataRange().getValues();
  for (let i = 0; i < datos.length; i++) {
    if (datos[i][0] === k) { sh.getRange(i + 1, 2).setValue(v); return; }
  }
  sh.appendRow([k, v]);
}

function filas_(nombre) {
  const sh = SpreadsheetApp.getActive().getSheetByName(nombre);
  if (!sh) return []; // hoja nueva todavía no creada: volver a ejecutar setup
  const datos = sh.getDataRange().getDisplayValues();
  const h = datos.shift();
  return datos.filter(function (f) { return f[0]; }).map(function (f) {
    const o = {};
    h.forEach(function (k, i) { o[k] = f[i]; });
    return o;
  });
}

function append_(nombre, obj) {
  const sh = SpreadsheetApp.getActive().getSheetByName(nombre);
  sh.appendRow(HOJAS[nombre].map(function (k) { return obj[k] == null ? '' : String(obj[k]); }));
}

function upsert_(nombre, obj) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(nombre);
    if (!obj.id) {
      obj.id = Utilities.getUuid().slice(0, 8);
      obj.creado = new Date().toISOString();
      append_(nombre, obj);
      return obj;
    }
    const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
    for (let i = 1; i < ids.length; i++) {
      if (String(ids[i][0]) === String(obj.id)) {
        const fila = HOJAS[nombre].map(function (k) { return obj[k] == null ? '' : String(obj[k]); });
        sh.getRange(i + 1, 1, 1, fila.length).setValues([fila]);
        return obj;
      }
    }
    append_(nombre, obj);
    return obj;
  } finally {
    lock.releaseLock();
  }
}

function esc_(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

function fotosPdf_(fotos) {
  if (!fotos || !fotos.length) return '';
  const celdas = fotos.map(function (f) {
    const src = fotoData_(f.id);
    return src ? '<td style="width:50%;border:0;padding:4px;text-align:center"><img src="' + src +
      '" style="width:240px;max-height:240px"><div>' + esc_(f.cap) + '</div></td>' : '';
  }).filter(String);
  if (!celdas.length) return '';
  let filas = '';
  for (let i = 0; i < celdas.length; i += 2) filas += '<tr>' + celdas[i] + (celdas[i + 1] || '<td style="border:0"></td>') + '</tr>';
  return '<h3>Fotos</h3><table>' + filas + '</table>';
}

/** HTML simple para convertir a PDF (Drive no dibuja SVG, va en tablas). */
function htmlPdf_(r) {
  const col = { OK: '#1e7d3c', Limpiado: '#1f5fbf', Ajustado: '#0f7c7c', Falla: '#c0262d', Reemplazado: '#b75a00', 'No aplica': '#777', 'Sin revisar': '#999' };
  function tabla(titulo, lista) {
    if (!lista || !lista.length) return '';
    return '<h3>' + titulo + '</h3><table><tr><th>Parte</th><th>Estado</th><th>Nota</th></tr>' +
      lista.map(function (p) {
        return '<tr><td>' + esc_(p.nombre) + '</td><td style="color:' + (col[p.estado] || '#333') +
          ';font-weight:bold">' + esc_(p.estado) + '</td><td>' + esc_(p.nota) + '</td></tr>';
      }).join('') + '</table>';
  }
  const med = (r.mediciones || []).filter(function (m) { return m.valor !== ''; });
  const fecha = Utilities.formatDate(new Date(r.fecha), 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy HH:mm');
  return '<html><head><meta charset="utf-8"><style>' +
    'body{font-family:Arial,sans-serif;font-size:11px;color:#222}h1{font-size:18px;margin:0;color:#fff}' +
    '.top{background:#0c3b5e;color:#fff;padding:10px 12px;border-bottom:4px solid #1b78c4}.top div{color:#c9dbea}' +
    'h2{font-size:14px;margin:14px 0 4px}h3{font-size:12px;margin:12px 0 4px}' +
    'table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px;text-align:left;vertical-align:top}' +
    'th{background:#eee}.box{border:1px solid #ccc;padding:6px;margin-top:4px}</style></head><body>' +
    '<div class="top">' + (r.logoUrl && config_().LOGO_ID ? (function () { const d = fotoData_(config_().LOGO_ID);
      return d ? '<img src="' + d + '" style="max-height:44px;background:#fff;padding:3px;margin-bottom:6px">' : ''; })() : '') + '<h1>' + esc_(r.empresa) + '</h1><div>' + esc_(r.lemaEmpresa || '') + '</div><div>' +
    esc_([r.telEmpresa ? '+' + r.telEmpresa : '', r.emailEmpresa].filter(String).join(' · ')) + '</div></div>' +
    '<h2>Reporte de ' + esc_(r.servicio).toLowerCase() + ' — ' + fecha + '</h2>' +
    '<table><tr><th>Cliente</th><td>' + esc_(r.cliente.nombre) + '<br>' + esc_(r.cliente.direccion) + '</td>' +
    '<th>Equipo</th><td>' + esc_(r.equipoDesc) + '<br>Ubicación: ' + esc_(r.equipo.ubicacion) +
    '<br>Serie: ' + esc_(r.equipo.serie) + '</td></tr>' +
    '<tr><th>Técnico</th><td>' + esc_(r.tecnico) + '</td><th>Estado general</th><td><b>' + esc_(r.estadoGeneral) + '</b></td></tr></table>' +
    (r.secciones || [{ titulo: r.tituloInt || 'Unidad interior', partes: r.partesInt }, { titulo: r.tituloExt || 'Unidad exterior', partes: r.partesExt }])
      .map(function (x) { return tabla(esc_(x.titulo), x.partes); }).join('') +
    (med.length ? '<h3>Mediciones</h3><table>' + med.map(function (m) {
      return '<tr><td>' + esc_(m.nombre) + '</td><td>' + esc_(m.valor) + ' ' + esc_(m.unidad) + '</td></tr>';
    }).join('') + '</table>' : '') +
    (r.trabajo ? '<h3>Trabajo realizado</h3><div class="box">' + esc_(r.trabajo) + '</div>' : '') +
    (r.materiales ? '<h3>Materiales / repuestos</h3><div class="box">' + esc_(r.materiales) + '</div>' : '') +
    (r.observaciones ? '<h3>Observaciones</h3><div class="box">' + esc_(r.observaciones) + '</div>' : '') +
    (r.recomendaciones ? '<h3>Recomendaciones</h3><div class="box">' + esc_(r.recomendaciones) + '</div>' : '') +
    (r.proximaVisita ? '<h3>Próximo mantenimiento sugerido</h3><div class="box">' + esc_(r.proximaVisita) + '</div>' : '') +
    fotosPdf_(r.fotos) +
    '</body></html>';
}
