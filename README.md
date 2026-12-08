# Ruta de grado · Ingeniería en Ciencias de la Computación (UDB)

Mapa interactivo del pénsum **904 · plan 2024** (modalidad virtual) de la Universidad Don Bosco.

**Sitio:** https://franc1sc0sv.github.io/pensum-udb/

- **Mapa:** las 44 materias por ciclo, con lo que pide (rojo) y lo que abre (verde azulado) cada una.
- **Plan:** ciclos restantes según cuántas materias llevas, tu próximo ciclo y la proyección hasta graduarte.
- **Avance:** escribes tu usuario y contraseña del portal una vez; la página se sincroniza sola al abrirse y con el botón ⟳. La cuenta se guarda solo en tu navegador.

Las equivalencias pendientes («Equiv. (P)») no se cursan: valen como aprobadas cuando apruebas sus requisitos, y el plan las activa en el ciclo correspondiente.

Funciona en PC, tablet y teléfono.

Sitio estático, sin dependencias: `index.html`, `styles.css`, `data.js` (el pénsum), `engine.js` (requisitos y planificación) y `app.js` (interfaz).

Proyecto no oficial. Revisa siempre con tu coordinación académica.

## Sincronización

`sync/worker.js` es un Cloudflare Worker que recibe usuario y contraseña, inicia sesión en el portal UDB, lee Pénsum y Expediente y devuelve solo el estado de cada materia. No guarda ni registra nada, y solo acepta peticiones desde este sitio.

```sh
cd sync && npx wrangler deploy
```

Antes de publicar cambios de JS o CSS, corre `./bump.sh` para que el navegador no mezcle versiones en caché.
