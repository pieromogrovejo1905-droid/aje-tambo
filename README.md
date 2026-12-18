# Canje Tambo · AJE · Registro de campo y dashboard

Sitio: **https://aje-tambo.holafree.com** (portal con 3 accesos). Copia de Canje Panetones D'gussto adaptada a tiendas Tambo y bebidas AJE.

- `index.html` · portal: promotoras y supervisor → `app.html`, equipo interno Free → `dashboard.html?interno`, cliente → `dashboard.html`.
- `app.html` · app de campo. **Un usuario por promotora**: ve la tienda que le toca hoy según la programación. Asistencia con selfie y GPS, canje (unidades por marca → toallas, foto de la boleta), incidencias. El **supervisor** (y Gustavo/Tony) elige tienda, **carga las toallas del día** (obligatorio: sin ingreso la promotora no registra canjes) y **sube fotos** (varias a la vez, tipo, comentario, GPS). Funciona sin señal.
- `dashboard.html` · cliente (AJE, solo lectura): tarjetas, canjes por día vs meta, merch, unidades por marca, ranking por tienda, stock por tienda y día, fotos por tienda (links a Drive), detalle con boleta, CSV y PDF. Pestaña **Fotos**: galería por fecha y tienda, visor grande, descarga, y "descargar todas" = carpeta de Drive. Interno (`?interno`): además equipo en campo, validación, movimientos de merch, incidencias y pestaña **Programación** (fechas, tiendas, promotoras, meta; alta de tiendas y promotoras).
- `config.js` · URL del backend, marcas, merch, tiendas/programación iniciales. `API_URL` vacío = modo demo (usuarios: las promotoras del brief, `supervisor`, `gustavo`, `tony`; cliente `carolina`; clave `tambo2026`).
- `apps-script/Code.gs` · backend (Google Sheet + Drive). Hojas: Canjes, Asistencia, Incidencias, Merch, Fotos, Tiendas, Programacion, Equipo, Config.

## Mecánica
3 bebidas AJE (Hey Fit, Cielo, Cielo con antioxidantes, Sporade, Volt, Free Tea, Bio Aloe, Pulp; se pueden mezclar) = 1 toalla. 6 = 2, 9 = 3… Cada canje guarda las unidades por marca. Meta: la de cada fila de Programacion (vacía = `meta_diaria` de Config, 10). Stock por tienda **y por día**: lo que sobra vuelve con el supervisor.

## Drive
- `Canje Tambo · AJE · Evidencias/AAAA-MM-DD/` · boletas, selfies e incidencias.
- `Canje Tambo · AJE · Evidencias/Fotos por tienda/AAAA-MM-DD/<Tienda>/` · fotos del supervisor. El dashboard y el PDF enlazan estas carpetas (no se incrustan fotos en el PDF).

## Poner en marcha el backend
1. script.google.com → Proyecto nuevo "Canje Tambo AJE Backend" → pegar `Code.gs`.
2. Ejecutar `setup()` y aceptar permisos. Crea el Sheet, las carpetas y los accesos (pestaña Equipo y Config, contraseñas aleatorias).
3. Implementar → Nueva implementación → Aplicación web · Ejecutar como: yo · Acceso: cualquier persona.
4. Copiar la URL `/exec` en `config.js` → `API_URL`, subir `sw.js` con un CACHE nuevo y hacer push.

Cada cambio en `Code.gs`: Implementar → Gestionar implementaciones → editar → Nueva versión (la URL no cambia).
