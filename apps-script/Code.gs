/**
 * Canje Tambo · AJE · Backend (Google Apps Script)
 *
 * Recibe los registros de la app de campo (asistencia, canjes, incidencias, ingresos de merch y fotos del supervisor),
 * los guarda en este Google Sheet y las fotos en carpetas de Drive.
 * El merch se recalcula aquí (3 unidades AJE = 1 merch; no se confía en el celular).
 * Stock por tienda y por día = ingresos/ajustes del día − merch entregado en los canjes del día. Lo que sobra vuelve con el supervisor.
 * La programación (fecha, tienda, promotora, supervisor, meta) se edita desde el dashboard interno.
 *
 * Instalación: proyecto de Apps Script nuevo, pegar este archivo, correr setup() una vez
 * y publicar como aplicación web (ejecutar como: yo · acceso: cualquier persona).
 * Copiar la URL /exec en config.js → API_URL.
 */

const TZ = 'America/Lima';
const P = PropertiesService.getScriptProperties();
const NOMBRE = 'Canje Tambo · AJE';
const MARCAS = ['hey_fit', 'cielo', 'cielo_antiox', 'sporade', 'volt', 'free_tea', 'bio_aloe', 'pulp'];
const ITEMS = ['toalla'];
const MERCH = 'toalla';
const ESTADOS = ['Pendiente', 'Válido', 'Observado'];
const TIPOS_FOTO = ['Exhibición del producto', 'Promotora en punto', 'Merch en exhibición', 'Cliente canjeando', 'Otra'];

const TIENDAS_INICIALES = [
  ['losandes', 'Independencia', 'Tambo+ Los Andes', 'Ca. Los Andes Mz. B, San Martín de Porres 15311'],
  ['underc7', 'Independencia', 'Tambo Under C7', 'Av. Gerardo Unger 799, Independencia 15102'],
  ['hdelgado', 'San Martín de Porres', 'Tambo Hdelgado', 'Av. Honorio Delgado 273, Lima 15102'],
  ['ruisenores', 'San Juan de Lurigancho', 'Tambo Ruiseñores C-10', 'Grullas 1000, Lima 15427'],
  ['aviacion', 'San Borja', 'Tambo Aviación C24', 'Av. Aviación 2415, San Borja 15037'],
  ['camacho', 'Surco', 'Tambo Camacho', 'Av. Javier Prado Este 180, Lima 15023'],
  ['derby', 'Surco', 'Tambo Derby', 'Av. El Derby 260, Santiago de Surco 15023'],
  ['lirios', 'Villa María del Triunfo', 'Tambo+ Lirios', 'Los Lirios 257, Lima 15801'],
  ['armendariz', 'Miraflores', 'Tambo Armendariz C1', 'Av. Armendáriz 152, Miraflores'],
  ['diagonal', 'Miraflores', 'Tambo Diagonal C3', 'Av. Diagonal 386, Miraflores 15074'],
];
const PROMOTORAS_INICIALES = [
  ['Dara Salinas Gordillo', 'darasalinas'], ['Dayne Velasquez Muñoz', 'daynevelasquez'], ['Camila Soria Granados', 'camilasoria'],
  ['Heidi Gianella Ancieta Quispe', 'heidiancieta'], ['Joseph Maribe De Freitas Hernandez', 'josephdefreitas'],
  ['Dayana Stephany Marin Arauco', 'dayanamarin'], ['Nicole Solange Fernandez Soto', 'nicolefernandez'],
];
const PROGRAMACION_INICIAL = [
  ['2026-12-17', 'losandes', 'darasalinas'], ['2026-12-17', 'underc7', 'daynevelasquez'], ['2026-12-17', 'hdelgado', 'camilasoria'],
  ['2026-12-17', 'ruisenores', 'heidiancieta'], ['2026-12-17', 'aviacion', 'josephdefreitas'],
  ['2026-12-18', 'camacho', 'daynevelasquez'], ['2026-12-18', 'derby', 'camilasoria'], ['2026-12-18', 'lirios', 'heidiancieta'],
  ['2026-12-18', 'armendariz', 'dayanamarin'], ['2026-12-18', 'diagonal', 'nicolefernandez'],
];

const ESQUEMA = {
  Canjes: ['id', 'registrado', 'fecha', 'hora', 'promotora', 'usuario', 'tienda', 'tienda_nombre'].concat(MARCAS)
    .concat(['total_unidades', 'merch_tipo', 'merch_cant', 'foto_boleta', 'nota', 'lat', 'lng', 'fuera_programacion',
      'validacion', 'validado_por', 'validado_en', 'nota_validacion']),
  Asistencia: ['id', 'registrado', 'fecha', 'hora', 'promotora', 'usuario', 'tienda', 'marca', 'lat', 'lng', 'precision_m', 'foto'],
  Incidencias: ['id', 'registrado', 'fecha', 'hora', 'promotora', 'tienda', 'tipo_incidencia', 'detalle', 'foto'],
  // movimiento: Ingreso (llega merch a la tienda ese día) o Ajuste (corrección, puede ser negativo)
  Merch: ['id', 'registrado', 'fecha', 'hora', 'tienda', 'item', 'cantidad', 'movimiento', 'registrado_por', 'nota'],
  Fotos: ['id', 'registrado', 'fecha', 'hora', 'tienda', 'supervisor', 'tipo_foto', 'comentario', 'lat', 'lng', 'precision_m', 'archivo', 'carpeta', 'carpeta_fecha'],
  Tiendas: ['id', 'distrito', 'nombre', 'direccion', 'mapa', 'activa'],
  Programacion: ['id', 'fecha', 'tienda', 'promotora', 'supervisor', 'meta', 'actualizado_por', 'actualizado_en'],
  Equipo: ['nombre', 'rol', 'usuario', 'contrasena', 'celular', 'activo'],
  Config: ['clave', 'valor', 'nota'],
};
const COLUMNAS_TEXTO = ['id', 'fecha', 'hora', 'usuario', 'contrasena', 'celular', 'valor', 'tienda', 'promotora'];

/* ------------------------------------------------------------------ */
/* Instalación                                                         */
/* ------------------------------------------------------------------ */

function setup() {
  let ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { }
  if (!ss && P.getProperty('SS_ID')) ss = SpreadsheetApp.openById(P.getProperty('SS_ID'));
  if (!ss) ss = SpreadsheetApp.create(NOMBRE + ' · Base de datos');
  P.setProperty('SS_ID', ss.getId());

  Object.keys(ESQUEMA).forEach(function (nombre) {
    const cols = ESQUEMA[nombre];
    const sh = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    cols.forEach(function (c, i) {
      if (COLUMNAS_TEXTO.indexOf(c) >= 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    });
  });
  ['Hoja 1', 'Sheet1', 'Hoja1'].forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (sh && ss.getSheets().length > 1 && sh.getLastRow() <= 1) ss.deleteSheet(sh);
  });

  const ti = ss.getSheetByName('Tiendas');
  if (ti.getLastRow() < 2) ti.getRange(2, 1, TIENDAS_INICIALES.length, 6).setValues(TIENDAS_INICIALES.map(function (t) {
    return t.concat(['https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t[2] + ', ' + t[3]), 'SI']);
  }));

  const eq = ss.getSheetByName('Equipo');
  if (eq.getLastRow() < 2) {
    const filas = PROMOTORAS_INICIALES.map(function (p) { return [p[0], 'promotora', p[1], claveAleatoria_(), '', 'SI']; });
    filas.push(['Supervisor', 'supervisor', 'supervisor', claveAleatoria_(), '', 'SI']);
    filas.push(['Gustavo', 'coordinador', 'gustavo', claveAleatoria_(), '', 'SI']);
    filas.push(['Tony', 'coordinador', 'tony', claveAleatoria_(), '', 'SI']);
    eq.getRange(2, 1, filas.length, 6).setValues(filas);
  }

  const pr = ss.getSheetByName('Programacion');
  if (pr.getLastRow() < 2) pr.getRange(2, 1, PROGRAMACION_INICIAL.length, 8).setValues(PROGRAMACION_INICIAL.map(function (r) {
    return [r[0] + '_' + r[1], r[0], r[1], r[2], 'Supervisor', '', 'Carga inicial (brief)', ahora_()];
  }));

  const cfg = ss.getSheetByName('Config');
  if (cfg.getLastRow() < 2) {
    cfg.getRange(2, 1, 8, 3).setValues([
      ['fecha_inicio', '2026-12-17', 'AAAA-MM-DD · primer día de campaña (lo anterior son pruebas)'],
      ['fecha_fin', '', 'AAAA-MM-DD · último día de campaña (vacío = sigue)'],
      ['hora_ingreso', '09:00', 'Hora de ingreso; tarde = después de 10 minutos'],
      ['meta_diaria', 10, 'Canjes por tienda al día cuando la programación no dice otra cosa'],
      ['unidades_por_merch', 3, 'Bebidas AJE por cada merch (3 = 1, 6 = 2…)'],
      ['cliente_usuario', 'carolina', 'Usuario del dashboard del cliente (AJE, solo lectura)'],
      ['cliente_clave', claveAleatoria_(), 'Contraseña del dashboard del cliente'],
      ['cliente_nombre', 'Carolina Peña · AJE', 'Nombre que se muestra al cliente'],
    ]);
  }

  if (!P.getProperty('FOLDER_ID')) {
    const folder = DriveApp.createFolder(NOMBRE + ' · Evidencias');
    try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
    P.setProperty('FOLDER_ID', folder.getId());
  }
  if (!P.getProperty('FOTOS_ID')) {
    const raiz = DriveApp.getFolderById(P.getProperty('FOLDER_ID'));
    const f = raiz.createFolder('Fotos por tienda');
    P.setProperty('FOTOS_ID', f.getId());
  }
  if (!P.getProperty('DASH_TOKEN')) P.setProperty('DASH_TOKEN', Utilities.getUuid().replace(/-/g, '').slice(0, 20));
  verAccesos();
}

function verAccesos() {
  Logger.log('Google Sheet: ' + ss_().getUrl());
  Logger.log('Evidencias: https://drive.google.com/drive/folders/' + P.getProperty('FOLDER_ID'));
  Logger.log('Fotos por tienda: https://drive.google.com/drive/folders/' + P.getProperty('FOTOS_ID'));
  Logger.log('Accesos: pestaña Equipo (usuario y contrasena) · cliente: pestaña Config');
}

/** Borra los registros de prueba (id que empieza con "prueba-") y manda sus fotos a la papelera. */
function borrarPruebas() {
  ['Canjes', 'Merch', 'Fotos', 'Asistencia', 'Incidencias'].forEach(function (n) {
    const sh = hoja_(n);
    if (sh.getLastRow() < 2) return;
    const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues(), h = v[0];
    for (let i = v.length - 1; i >= 1; i--) {
      if (String(v[i][0]).indexOf('prueba-') !== 0) continue;
      ['foto_boleta', 'foto', 'archivo'].forEach(function (k) {
        const j = h.indexOf(k), m = j >= 0 && String(v[i][j]).match(/\/d\/([\w-]+)/);
        if (m) try { DriveApp.getFileById(m[1]).setTrashed(true); } catch (e) { }
      });
      sh.deleteRow(i + 1);
      Logger.log(n + ': borrado ' + v[i][0]);
    }
  });
}

function renovarTokenDashboard() {
  P.setProperty('DASH_TOKEN', Utilities.getUuid().replace(/-/g, '').slice(0, 20));
  verAccesos();
}

/* ------------------------------------------------------------------ */
/* Endpoints                                                           */
/* ------------------------------------------------------------------ */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.action === 'data') {
      if (!p.k || p.k !== P.getProperty('DASH_TOKEN')) return out_({ ok: false, code: 'auth', error: 'Link no autorizado' });
      return out_(datos_(false));
    }
    return out_({ ok: true, servicio: NOMBRE });
  } catch (err) {
    return out_({ ok: false, code: 'server', error: String(err && err.message || err) });
  }
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, code: 'val', error: 'Datos inválidos' }); }
  try {
    if (b.tipo === 'login_cliente') {
      const c = config_();
      const ok = normUsuario_(b.usuario) === normUsuario_(c.cliente_usuario) && normClave_(b.clave) !== '' && normClave_(b.clave) === normClave_(c.cliente_clave);
      return out_(ok ? { ok: true, k: P.getProperty('DASH_TOKEN') } : { ok: false, code: 'auth', error: 'Usuario o contraseña incorrectos' });
    }
    const u = auth_(b);
    if (!u) return out_({ ok: false, code: 'auth', error: 'Usuario o contraseña incorrectos' });
    if (b.tipo === 'login' || b.tipo === 'base') return out_(Object.assign({ ok: true, usuario: u }, base_(u)));
    if (b.tipo === 'datos_interno') {
      if (!esJefe_(u)) return out_({ ok: false, code: 'auth', error: 'El acceso interno es solo para el supervisor y el equipo de Free' });
      return out_(Object.assign(datos_(true), { usuario: u }));
    }
    if (b.tipo === 'validar') return out_(validar_(b, u));
    if (b.tipo === 'prog_guardar') return out_(progGuardar_(b, u));
    if (b.tipo === 'prog_borrar') return out_(progBorrar_(b, u));
    if (b.tipo === 'tienda_guardar') return out_(tiendaGuardar_(b, u));
    if (b.tipo === 'promotora_guardar') return out_(promotoraGuardar_(b, u));
    const fn = { asistencia: asistencia_, canje: canje_, incidencia: incidencia_, merch: merch_, foto: fotoSup_ }[b.tipo];
    if (!fn) return out_({ ok: false, code: 'val', error: 'Tipo de registro desconocido' });
    if (!b.id) return out_({ ok: false, code: 'val', error: 'Falta el id del registro' });
    return out_(fn(b, u));
  } catch (err) {
    return out_({ ok: false, code: err && err.val ? 'val' : 'server', error: String(err && err.message || err) });
  }
}

/* ------------------------------------------------------------------ */
/* Registros de campo                                                  */
/* ------------------------------------------------------------------ */

function tiendaDe_(id) {
  const t = tiendas_(true).find(function (x) { return x.id === limpio_(id); });
  if (!t) throw val_('Tienda inválida: ' + id);
  return t;
}

/** ¿La promotora estaba programada en esa tienda ese día? (No se rechaza: se marca, para no perder canjes reales.) */
function programada_(u, tienda, fecha) {
  if (esJefe_(u)) return true;
  return programacion_().some(function (r) { return r.fecha === fecha && r.tienda === tienda && normUsuario_(r.promotora) === normUsuario_(u.usuario); });
}

function asistencia_(b, u) {
  if (existeId_('Asistencia', b.id)) return { ok: true, duplicado: true };
  const t = tiendaDe_(b.tienda);
  if (['Entrada', 'Salida'].indexOf(b.marca) < 0) throw val_('Marca inválida');
  if (!b.foto) throw val_('Falta la selfie');
  const c = cuando_(b.capturado), subidas = [];
  const foto = foto_(b.foto, c.fecha + '_' + t.id + '_' + u.usuario + '_' + b.marca, carpetaDia_(c.fecha), subidas);
  return conLock_(function () {
    if (existeId_('Asistencia', b.id)) { borrar_(subidas); return { ok: true, duplicado: true }; }
    agregar_('Asistencia', { id: b.id, registrado: ahora_(), fecha: c.fecha, hora: c.hora, promotora: u.nombre, usuario: u.usuario, tienda: t.id,
      marca: b.marca, lat: num_(b.lat), lng: num_(b.lng), precision_m: num_(b.acc), foto: foto });
    return { ok: true };
  });
}

function canje_(b, u) {
  if (existeId_('Canjes', b.id)) return { ok: true, duplicado: true };
  const t = tiendaDe_(b.tienda);
  const un = b.unidades || {};
  const fila = {}; let total = 0;
  MARCAS.forEach(function (k) {
    const n = Math.floor(Number(un[k]) || 0);
    if (n < 0 || n > 500) throw val_('Cantidad inválida en ' + k);
    fila[k] = n; total += n;
  });
  const porMerch = unidadesPorMerch_();
  if (total < porMerch) throw val_('El canje necesita al menos ' + porMerch + ' unidades de bebidas AJE');
  if (!b.foto_boleta) throw val_('Falta la foto de la boleta');
  let c = cuando_(b.capturado), nota = limpio_(b.nota);
  // Pedido de Piero (18 dic): la campaña empezó el 17 y, por única vez, se pueden registrar los canjes de ese día.
  // Config: canje_ayer_fecha (el día atrasado) y canje_ayer_hasta (último día en que se acepta). Vacío = apagado.
  if (b.fecha_atrasada) {
    const at = atrasado_();
    if (!at || limpio_(b.fecha_atrasada) !== at.fecha) throw val_('Ya no se pueden registrar canjes de ese día');
    const h = limpio_(b.hora_atrasada);
    c = { fecha: at.fecha, hora: /^\d{2}:\d{2}$/.test(h) ? h : '' };
    nota = ('Registrado después (' + ahora_().slice(0, 16) + ')' + (nota ? ' · ' + nota : '')).slice(0, 500);
  }
  const subidas = [];
  const fb = foto_(b.foto_boleta, c.fecha + '_' + (c.hora || 'sinhora').replace(':', '') + '_' + t.id + '_boleta', carpetaDia_(c.fecha), subidas);
  return conLock_(function () {
    if (existeId_('Canjes', b.id)) { borrar_(subidas); return { ok: true, duplicado: true }; }
    agregar_('Canjes', Object.assign(fila, { id: b.id, registrado: ahora_(), fecha: c.fecha, hora: c.hora, promotora: u.nombre, usuario: u.usuario,
      tienda: t.id, tienda_nombre: t.nombre, total_unidades: total, merch_tipo: 'Toalla', merch_cant: Math.floor(total / porMerch),
      foto_boleta: fb, nota: nota, lat: num_(b.lat), lng: num_(b.lng),
      fuera_programacion: programada_(u, t.id, c.fecha) ? '' : 'SI', validacion: 'Pendiente' }));
    return { ok: true, merch: Math.floor(total / porMerch), stock: stockDia_(c.fecha)[t.id] };
  });
}

function incidencia_(b, u) {
  if (existeId_('Incidencias', b.id)) return { ok: true, duplicado: true };
  const t = tiendaDe_(b.tienda);
  const tipo = limpio_(b.tipo_incidencia);
  if (!tipo) throw val_('Falta el tipo de incidencia');
  const c = cuando_(b.capturado), subidas = [];
  const foto = b.foto ? foto_(b.foto, c.fecha + '_' + t.id + '_incidencia', carpetaDia_(c.fecha), subidas) : '';
  return conLock_(function () {
    if (existeId_('Incidencias', b.id)) { borrar_(subidas); return { ok: true, duplicado: true }; }
    agregar_('Incidencias', { id: b.id, registrado: ahora_(), fecha: c.fecha, hora: c.hora, promotora: u.nombre, tienda: t.id,
      tipo_incidencia: tipo, detalle: limpio_(b.detalle), foto: foto });
    return { ok: true };
  });
}

/** Ingreso o ajuste de merch en una tienda, para ese día. Solo supervisor y Free. b.items = {toalla: n} */
function merch_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o Free cargan merch');
  if (existeId_('Merch', b.id)) return { ok: true, duplicado: true };
  const t = tiendaDe_(b.tienda);
  const mov = b.movimiento === 'Ajuste' ? 'Ajuste' : 'Ingreso';
  const items = b.items || {};
  const filas = ITEMS.filter(function (k) { return Number(items[k]) && isFinite(Number(items[k])); })
    .map(function (k) { return { k: k, n: Math.round(Number(items[k])) }; });
  if (!filas.length) throw val_('Escribe al menos una cantidad');
  if (mov === 'Ingreso' && filas.some(function (f) { return f.n < 0; })) throw val_('En un ingreso las cantidades van en positivo');
  if (mov === 'Ajuste' && !limpio_(b.nota)) throw val_('El ajuste necesita un motivo');
  const c = cuando_(b.capturado);
  return conLock_(function () {
    if (existeId_('Merch', b.id)) return { ok: true, duplicado: true };
    filas.forEach(function (f, i) {
      agregar_('Merch', { id: i ? b.id + '-' + i : b.id, registrado: ahora_(), fecha: c.fecha, hora: c.hora, tienda: t.id, item: f.k,
        cantidad: f.n, movimiento: mov, registrado_por: u.nombre, nota: limpio_(b.nota) });
    });
    return { ok: true, stock: stockDia_(c.fecha)[t.id] };
  });
}

/** Foto del supervisor (una por registro; la app manda varias seguidas). */
function fotoSup_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o Free suben fotos de tienda');
  if (existeId_('Fotos', b.id)) return { ok: true, duplicado: true };
  const t = tiendaDe_(b.tienda);
  const tipo = TIPOS_FOTO.indexOf(limpio_(b.tipo_foto)) >= 0 ? limpio_(b.tipo_foto) : 'Otra';
  if (!b.foto) throw val_('Falta la foto');
  const c = cuando_(b.capturado), subidas = [];
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(limpio_(b.fecha)) ? limpio_(b.fecha) : c.fecha; // el supervisor puede elegir la fecha
  const cf = carpetaFotos_(fecha, t);
  const archivo = foto_(b.foto, fecha + '_' + c.hora.replace(':', '') + '_' + t.id + '_' + tipo, cf.tienda, subidas);
  return conLock_(function () {
    if (existeId_('Fotos', b.id)) { borrar_(subidas); return { ok: true, duplicado: true }; }
    agregar_('Fotos', { id: b.id, registrado: ahora_(), fecha: fecha, hora: c.hora, tienda: t.id, supervisor: u.nombre, tipo_foto: tipo,
      comentario: limpio_(b.comentario), lat: num_(b.lat), lng: num_(b.lng), precision_m: num_(b.acc), archivo: archivo,
      carpeta: cf.tienda.getUrl(), carpeta_fecha: cf.fecha.getUrl() });
    return { ok: true };
  });
}

/** Validación de un canje desde el dashboard interno. */
function validar_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o Free validan');
  const estado = limpio_(b.estado);
  if (ESTADOS.indexOf(estado) < 0) throw val_('Estado inválido');
  if (estado === 'Observado' && !limpio_(b.nota)) throw val_('Escribe el motivo de la observación');
  return conLock_(function () {
    const fila = filaDe_('Canjes', b.id);
    if (!fila) throw val_('Canje no encontrado');
    const sh = hoja_('Canjes'), col = function (k) { return ESQUEMA.Canjes.indexOf(k) + 1; };
    sh.getRange(fila, col('validacion')).setValue(estado);
    sh.getRange(fila, col('validado_por')).setValue(estado === 'Pendiente' ? '' : u.nombre);
    sh.getRange(fila, col('validado_en')).setValue(estado === 'Pendiente' ? '' : ahora_());
    sh.getRange(fila, col('nota_validacion')).setValue(estado === 'Observado' ? limpio_(b.nota) : '');
    return { ok: true };
  });
}

/* ------------------------------------------------------------------ */
/* Programación, tiendas y promotoras (dashboard interno)              */
/* ------------------------------------------------------------------ */

function progGuardar_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o Free editan la programación');
  const f = b.fila || {};
  const fecha = limpio_(f.fecha);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw val_('Fecha inválida');
  const t = tiendaDe_(f.tienda);
  const pro = promotoras_().find(function (p) { return normUsuario_(p.usuario) === normUsuario_(f.promotora); });
  if (!pro) throw val_('Elige una promotora de la lista');
  const meta = f.meta === '' || f.meta === undefined || f.meta === null ? '' : Math.round(Number(f.meta));
  if (meta !== '' && !(meta >= 0 && meta <= 1000)) throw val_('Meta inválida');
  return conLock_(function () {
    const filas = programacion_();
    const id = limpio_(f.id);
    if (filas.some(function (r) { return r.id !== id && r.fecha === fecha && r.tienda === t.id; })) throw val_(t.nombre + ' ya está programada el ' + fecha);
    if (filas.some(function (r) { return r.id !== id && r.fecha === fecha && normUsuario_(r.promotora) === normUsuario_(pro.usuario); })) throw val_(pro.nombre + ' ya tiene tienda el ' + fecha);
    const obj = { id: id || (fecha + '_' + t.id), fecha: fecha, tienda: t.id, promotora: pro.usuario, supervisor: limpio_(f.supervisor) || 'Supervisor',
      meta: meta, actualizado_por: u.nombre, actualizado_en: ahora_() };
    const fila = id ? filaDe_('Programacion', id) : 0;
    if (id && !fila) throw val_('Esa fila ya no existe. Actualiza el dashboard.');
    if (fila) hoja_('Programacion').getRange(fila, 1, 1, ESQUEMA.Programacion.length).setValues([ESQUEMA.Programacion.map(function (k) { return obj[k]; })]);
    else {
      if (filaDe_('Programacion', obj.id)) obj.id += '_' + Utilities.getUuid().slice(0, 4);
      agregar_('Programacion', obj);
    }
    return { ok: true, programacion: programacion_() };
  });
}

function progBorrar_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o Free editan la programación');
  return conLock_(function () {
    const fila = filaDe_('Programacion', b.id);
    if (!fila) throw val_('Esa fila ya no existe');
    hoja_('Programacion').deleteRow(fila);
    return { ok: true, programacion: programacion_() };
  });
}

function tiendaGuardar_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o Free agregan tiendas');
  const f = b.fila || {};
  const nombre = limpio_(f.nombre), distrito = limpio_(f.distrito), direccion = limpio_(f.direccion);
  if (!nombre || !distrito) throw val_('Escribe al menos el nombre y el distrito');
  return conLock_(function () {
    const todas = tiendas_(false);
    let id = limpio_(f.id);
    const mapa = limpio_(f.mapa) || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(nombre + ', ' + direccion);
    const activa = /^no$/i.test(limpio_(f.activa)) ? 'NO' : 'SI';
    if (id) {
      const fila = filaDe_('Tiendas', id);
      if (!fila) throw val_('Tienda no encontrada');
      hoja_('Tiendas').getRange(fila, 1, 1, 6).setValues([[id, distrito, nombre, direccion, mapa, activa]]);
    } else {
      if (todas.some(function (t) { return normUsuario_(t.nombre) === normUsuario_(nombre); })) throw val_('Ya existe una tienda con ese nombre');
      const base = normUsuario_(nombre.replace(/^tambo\+?/i, '')) || 'tienda';
      id = base; let i = 2;
      while (todas.some(function (t) { return t.id === id; })) id = base + i++;
      agregar_('Tiendas', { id: id, distrito: distrito, nombre: nombre, direccion: direccion, mapa: mapa, activa: activa });
    }
    return { ok: true, id: id, tiendas: tiendas_(false) };
  });
}

/** Alta de una promotora nueva. Devuelve su usuario y contraseña (también quedan en la hoja Equipo). */
function promotoraGuardar_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o Free agregan promotoras');
  const nombre = limpio_(b.nombre);
  const partes = nombre.split(/\s+/).filter(String);
  if (partes.length < 2) throw val_('Escribe nombre y apellido');
  return conLock_(function () {
    const eq = leer_('Equipo');
    if (eq.some(function (r) { return normUsuario_(r.nombre) === normUsuario_(nombre); })) throw val_('Esa persona ya está en el equipo');
    // usuario = primer nombre + primer apellido (si hay 4 palabras, el apellido es la tercera)
    const ape = partes.length >= 4 ? partes[2] : partes[1];
    const base = normUsuario_(partes[0] + ape);
    let usuario = base, i = 2;
    while (eq.some(function (r) { return normUsuario_(r.usuario) === usuario; })) usuario = base + i++;
    const clave = claveAleatoria_();
    agregar_('Equipo', { nombre: nombre, rol: 'promotora', usuario: usuario, contrasena: clave, celular: limpio_(b.celular), activo: 'SI' });
    return { ok: true, usuario: usuario, clave: clave, promotoras: promotoras_() };
  });
}

/* ------------------------------------------------------------------ */
/* Lecturas                                                            */
/* ------------------------------------------------------------------ */

/**
 * Datos para el dashboard.
 * Cliente (AJE): canjes sin ubicación, notas internas ni quién validó; incidencias solo tipo; sin celulares ni asistencia detallada.
 * Interno (Free y supervisor): todo, más asistencia, equipo y movimientos de merch.
 */
function datos_(interno) {
  const c = config_(), ini = c.fecha_inicio || '';
  const f = function (r) { return !ini || r.fecha >= ini; };
  const canjes = leer_('Canjes').filter(f).map(function (r) {
    r.validacion = r.validacion || 'Pendiente';
    MARCAS.concat(['total_unidades', 'merch_cant']).forEach(function (k) { r[k] = Number(r[k]) || 0; });
    if (!interno) { delete r.lat; delete r.lng; delete r.nota; delete r.validado_por; delete r.nota_validacion; delete r.usuario; delete r.fuera_programacion; }
    return r;
  });
  const incidencias = leer_('Incidencias').filter(f).map(function (r) {
    return interno ? r : { fecha: r.fecha, hora: r.hora, tienda: r.tienda, tipo_incidencia: r.tipo_incidencia };
  });
  const fotos = leer_('Fotos').filter(f).map(function (r) {
    if (!interno) { delete r.lat; delete r.lng; delete r.precision_m; }
    return r;
  });
  const prog = programacion_().filter(f);
  const o = { ok: true, generado: ahora_(), canjes: canjes, incidencias: incidencias, fotos: fotos, programacion: prog,
    tiendas: tiendas_(interno), promotoras: promotoras_(), meta: metaDefault_(), unidades_por_merch: unidadesPorMerch_(), stock: stockTodo_(),
    fecha_inicio: ini, fecha_fin: c.fecha_fin || '', carpeta_fotos: 'https://drive.google.com/drive/folders/' + P.getProperty('FOTOS_ID'),
    cliente_nombre: c.cliente_nombre || '' };
  if (interno) {
    o.asistencia = leer_('Asistencia').filter(f);
    o.merch = leer_('Merch');
    o.hora_ingreso = c.hora_ingreso || '09:00';
    o.equipo = leer_('Equipo').filter(function (r) { return !/^no$/i.test(r.activo); })
      .map(function (r) { return { nombre: r.nombre, rol: r.rol, usuario: r.usuario, celular: r.celular }; });
  } else {
    const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    o.activos_hoy = leer_('Asistencia').filter(function (r) { return r.fecha === hoy && r.marca === 'Entrada'; })
      .concat(canjes.filter(function (r) { return r.fecha === hoy; }))
      .map(function (r) { return r.tienda; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
  }
  return o;
}

/** Lo que la app necesita para trabajar sin señal. */
function base_(u) {
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const ayer = Utilities.formatDate(new Date(Date.now() - 864e5), TZ, 'yyyy-MM-dd');
  const prog = programacion_().filter(function (r) {
    return r.fecha >= ayer && (esJefe_(u) || normUsuario_(r.promotora) === normUsuario_(u.usuario));
  });
  return { tiendas: tiendas_(false), programacion: prog, meta: metaDefault_(), unidades_por_merch: unidadesPorMerch_(),
    stock: stockDia_(hoy), stock_fecha: hoy, promotoras: esJefe_(u) ? promotoras_() : [], canje_atrasado: atrasado_() };
}

/** ¿Se aceptan canjes atrasados? {fecha, hasta} o null. */
function atrasado_() {
  const c = config_(), f = limpio_(c.canje_ayer_fecha), h = limpio_(c.canje_ayer_hasta);
  const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  return /^\d{4}-\d{2}-\d{2}$/.test(f) && /^\d{4}-\d{2}-\d{2}$/.test(h) && hoy <= h ? { fecha: f, hasta: h } : null;
}

function esJefe_(u) { return /^(supervisor|coordinador)/.test(String(u && u.rol || '')); }

function tiendas_(todas) {
  return leer_('Tiendas').filter(function (r) { return r.id && (todas || !/^no$/i.test(r.activa)); })
    .map(function (r) { return { id: r.id, distrito: r.distrito, nombre: r.nombre, direccion: r.direccion, mapa: r.mapa, activa: !/^no$/i.test(r.activa) }; });
}

function promotoras_() {
  return leer_('Equipo').filter(function (r) { return /^promotora/i.test(r.rol) && !/^no$/i.test(r.activo); })
    .map(function (r) { return { usuario: r.usuario, nombre: r.nombre }; });
}

function programacion_() {
  const md = metaDefault_();
  const nom = {}; leer_('Equipo').forEach(function (r) { nom[normUsuario_(r.usuario)] = r.nombre; });
  return leer_('Programacion').filter(function (r) { return r.id && r.fecha && r.tienda; }).map(function (r) {
    return { id: r.id, fecha: r.fecha, tienda: r.tienda, promotora: r.promotora, promotora_nombre: nom[normUsuario_(r.promotora)] || r.promotora,
      supervisor: r.supervisor, meta: r.meta === '' ? md : Number(r.meta) || 0 };
  }).sort(function (a, b) { return (a.fecha + a.tienda).localeCompare(b.fecha + b.tienda); });
}

function metaDefault_() { return Number(config_().meta_diaria) || 10; }
function unidadesPorMerch_() { return Math.max(1, Number(config_().unidades_por_merch) || 3); }

/** { 'fecha|tienda': { toalla: {ingreso, entregado, stock} } } — el stock es por día: lo que sobra vuelve con el supervisor. */
function stockTodo_() {
  const o = {};
  const celda = function (fecha, tienda) {
    const k = fecha + '|' + tienda;
    if (!o[k]) { o[k] = {}; ITEMS.forEach(function (it) { o[k][it] = { ingreso: 0, entregado: 0, stock: 0 }; }); }
    return o[k];
  };
  leer_('Merch').forEach(function (r) { const s = celda(r.fecha, r.tienda); if (s[r.item]) s[r.item].ingreso += Number(r.cantidad) || 0; });
  leer_('Canjes').forEach(function (r) { celda(r.fecha, r.tienda)[MERCH].entregado += Number(r.merch_cant) || 0; });
  Object.keys(o).forEach(function (k) { ITEMS.forEach(function (it) { o[k][it].stock = o[k][it].ingreso - o[k][it].entregado; }); });
  return o;
}

/** Stock de un día: { tienda: { toalla: {...} } } */
function stockDia_(fecha) {
  const todo = stockTodo_(), o = {};
  Object.keys(todo).forEach(function (k) { const p = k.split('|'); if (p[0] === fecha) o[p[1]] = todo[k]; });
  return o;
}

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function ss_() { return SpreadsheetApp.openById(P.getProperty('SS_ID')); }
function hoja_(n) { return ss_().getSheetByName(n); }

function leer_(nombre) {
  const sh = hoja_(nombre);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  const h = v.shift();
  return v.filter(function (r) { return r[0] !== ''; }).map(function (r) {
    const o = {}; h.forEach(function (k, i) { o[k] = r[i]; }); return o;
  });
}

function agregar_(nombre, obj) {
  hoja_(nombre).appendRow(ESQUEMA[nombre].map(function (k) { return obj[k] === undefined || obj[k] === null ? '' : obj[k]; }));
}

function filaDe_(nombre, id) {
  const sh = hoja_(nombre);
  if (!id || sh.getLastRow() < 2) return 0;
  const cel = sh.getRange(2, 1, sh.getLastRow() - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return cel ? cel.getRow() : 0;
}
function existeId_(nombre, id) { return !!filaDe_(nombre, id); }

function auth_(b) {
  const usuario = normUsuario_(b.usuario), clave = normClave_(b.clave);
  if (!usuario || !clave) return null;
  const r = leer_('Equipo').find(function (x) {
    return normUsuario_(x.usuario) === usuario && normClave_(x.contrasena) === clave && !/^no$/i.test(x.activo);
  });
  if (!r) return null;
  return { nombre: r.nombre, rol: String(r.rol || 'promotora').toLowerCase(), usuario: r.usuario };
}

function config_() { const o = {}; leer_('Config').forEach(function (r) { if (r.clave) o[r.clave] = r.valor; }); return o; }

function foto_(dataUrl, nombre, carpeta, subidas) {
  if (!dataUrl) return '';
  const m = String(dataUrl).match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) throw val_('Formato de foto inválido');
  const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], String(nombre).replace(/[^\w\-áéíóúñÁÉÍÓÚÑ]+/g, '_') + '.' + ext);
  const f = carpeta.createFile(blob);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
  subidas.push(f);
  return 'https://drive.google.com/file/d/' + f.getId() + '/view';
}

function hija_(padre, nombre) {
  const it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}
/** Boletas, selfies e incidencias: Evidencias/AAAA-MM-DD */
function carpetaDia_(fecha) { return hija_(DriveApp.getFolderById(P.getProperty('FOLDER_ID')), fecha); }
/** Fotos del supervisor: Fotos por tienda/AAAA-MM-DD/Nombre de la tienda */
function carpetaFotos_(fecha, t) {
  const f = hija_(DriveApp.getFolderById(P.getProperty('FOTOS_ID')), fecha);
  return { fecha: f, tienda: hija_(f, t.nombre) };
}

function borrar_(archivos) { archivos.forEach(function (f) { try { f.setTrashed(true); } catch (e) { } }); }
function conLock_(fn) { const l = LockService.getScriptLock(); l.waitLock(30000); try { return fn(); } finally { l.releaseLock(); } }
function cuando_(iso) {
  let d = iso ? new Date(iso) : new Date();
  if (isNaN(d.getTime()) || d.getTime() - Date.now() > 3600 * 1000) d = new Date();
  return { fecha: Utilities.formatDate(d, TZ, 'yyyy-MM-dd'), hora: Utilities.formatDate(d, TZ, 'HH:mm') };
}
function ahora_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function limpio_(s) { return String(s === undefined || s === null ? '' : s).trim().slice(0, 500); }
function normUsuario_(s) { return limpio_(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''); }
function normClave_(s) { return limpio_(s).toLowerCase().replace(/\s+/g, ''); }
function num_(x) { const n = Number(x); return isFinite(n) && x !== '' && x !== null && x !== undefined ? n : ''; }
function val_(msg) { const e = new Error(msg); e.val = true; return e; }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function claveAleatoria_() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = '';
  for (let i = 0; i < 8; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
  return s;
}
