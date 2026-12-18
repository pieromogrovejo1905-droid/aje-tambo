// Configuración compartida por la app de campo (app.html) y el dashboard (dashboard.html).
window.TB = {
  // URL de la app web de Apps Script (termina en /exec).
  // Vacío = modo demo: la app guarda todo solo en el celular y el dashboard muestra datos de ejemplo.
  API_URL: 'https://script.google.com/macros/s/AKfycbwm80X5rzE9nb1vIkBCwc6uUIKXLBr2EhKveWhYZ4NC3jE8kL_5tBl2xyZBnDIMwNJ1/exec',

  CAMPANA: 'Canje Tambo · AJE',
  META_DIARIA: 10, // canjes por tienda al día si la programación no dice otra cosa
  UNIDADES_POR_MERCH: 3, // 3 bebidas AJE = 1 merch; 6 = 2; 9 = 3…

  // Marcas que participan. La clave es la columna en la hoja Canjes.
  MARCAS: [
    { k: 'hey_fit', n: 'Hey Fit', c: '#e4572e' },
    { k: 'cielo', n: 'Cielo', c: '#1e88e5' },
    { k: 'cielo_antiox', n: 'Cielo con antioxidantes', c: '#7e57c2' },
    { k: 'sporade', n: 'Sporade', c: '#00a6a6' },
    { k: 'volt', n: 'Volt', c: '#f2b705' },
    { k: 'free_tea', n: 'Free Tea', c: '#43a047' },
    { k: 'bio_aloe', n: 'Bio Aloe', c: '#8bc34a' },
    { k: 'pulp', n: 'Pulp', c: '#fb8c00' },
  ],

  // Merch que se controla en cada tienda. Hoy es un solo tipo (fijo): toalla.
  ITEMS: [{ k: 'toalla', n: 'Toallas' }],
  MERCH: 'toalla',
  STOCK_BAJO: { toalla: 3 },

  // Tiendas y programación iniciales (con backend salen de las hojas Tiendas y Programacion).
  TIENDAS: [
    { id: 'losandes', distrito: 'Independencia', nombre: 'Tambo+ Los Andes', direccion: 'Ca. Los Andes Mz. B, San Martín de Porres 15311' },
    { id: 'underc7', distrito: 'Independencia', nombre: 'Tambo Under C7', direccion: 'Av. Gerardo Unger 799, Independencia 15102' },
    { id: 'hdelgado', distrito: 'San Martín de Porres', nombre: 'Tambo Hdelgado', direccion: 'Av. Honorio Delgado 273, Lima 15102' },
    { id: 'ruisenores', distrito: 'San Juan de Lurigancho', nombre: 'Tambo Ruiseñores C-10', direccion: 'Grullas 1000, Lima 15427' },
    { id: 'aviacion', distrito: 'San Borja', nombre: 'Tambo Aviación C24', direccion: 'Av. Aviación 2415, San Borja 15037' },
    { id: 'camacho', distrito: 'Surco', nombre: 'Tambo Camacho', direccion: 'Av. Javier Prado Este 180, Lima 15023' },
    { id: 'derby', distrito: 'Surco', nombre: 'Tambo Derby', direccion: 'Av. El Derby 260, Santiago de Surco 15023' },
    { id: 'lirios', distrito: 'Villa María del Triunfo', nombre: 'Tambo+ Lirios', direccion: 'Los Lirios 257, Lima 15801' },
    { id: 'armendariz', distrito: 'Miraflores', nombre: 'Tambo Armendariz C1', direccion: 'Av. Armendáriz 152, Miraflores' },
    { id: 'diagonal', distrito: 'Miraflores', nombre: 'Tambo Diagonal C3', direccion: 'Av. Diagonal 386, Miraflores 15074' },
  ],
  PROMOTORAS: [
    { usuario: 'darasalinas', nombre: 'Dara Salinas Gordillo' },
    { usuario: 'daynevelasquez', nombre: 'Dayne Velasquez Muñoz' },
    { usuario: 'camilasoria', nombre: 'Camila Soria Granados' },
    { usuario: 'heidiancieta', nombre: 'Heidi Gianella Ancieta Quispe' },
    { usuario: 'josephdefreitas', nombre: 'Joseph Maribe De Freitas Hernandez' },
    { usuario: 'dayanamarin', nombre: 'Dayana Stephany Marin Arauco' },
    { usuario: 'nicolefernandez', nombre: 'Nicole Solange Fernandez Soto' },
  ],
  PROGRAMACION: [
    ['2026-12-17', 'losandes', 'darasalinas'], ['2026-12-17', 'underc7', 'daynevelasquez'], ['2026-12-17', 'hdelgado', 'camilasoria'],
    ['2026-12-17', 'ruisenores', 'heidiancieta'], ['2026-12-17', 'aviacion', 'josephdefreitas'],
    ['2026-12-18', 'camacho', 'daynevelasquez'], ['2026-12-18', 'derby', 'camilasoria'], ['2026-12-18', 'lirios', 'heidiancieta'],
    ['2026-12-18', 'armendariz', 'dayanamarin'], ['2026-12-18', 'diagonal', 'nicolefernandez'],
  ],

  TIPOS_FOTO: ['Exhibición del producto', 'Promotora en punto', 'Merch en exhibición', 'Cliente canjeando', 'Otra'],
  INCIDENCIAS: ['Se acabó el merch', 'No hay stock de bebidas AJE', 'Tienda con poco movimiento', 'Problema con el personal de la tienda', 'Reclamo de un cliente', 'Otro'],

  // Solo para el modo demo (sin backend). Con backend, los accesos están en la hoja Equipo.
  DEMO_CLAVE: 'tambo2026',
};

// Merch para un total de unidades (misma fórmula que el backend).
window.TB.merch = function (total, porMerch) {
  porMerch = porMerch || window.TB.UNIDADES_POR_MERCH;
  return Math.floor((Number(total) || 0) / porMerch);
};
