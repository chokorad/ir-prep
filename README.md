# IR Prep

PWA personal en español para organizar materiales y preparar listas de sala. El espacio local funciona sin credenciales. Para explorar la aplicación, el botón **Cargar ejemplo ficticio** agrega un protocolo de logística y cuatro fichas genéricas.

## Arranque local

Usa Node.js 24 y un navegador Chromium reciente.

```sh
npm ci
npm run dev
```

Abre la URL que muestra Vite. Para comprobar instalación y uso offline, usa la compilación de producción.

```sh
npm run build
npm run preview
```

Abre http://127.0.0.1:4173 y permite que el navegador cargue la app una primera vez. Usa el menú del navegador para instalarla. El servidor de desarrollo no registra el service worker.

- [Configuración y despliegue en Firebase](app-handoff-docs/DEPLOYMENT.md)
- [Pruebas y aceptación](app-handoff-docs/TESTING.md)
- [Arquitectura](app-handoff-docs/ARCHITECTURE.md)
- [Funciones y recorrido](app-handoff-docs/FEATURES.md)
- [Instrucciones del proyecto](AGENTS.md)

Usa nombres y notas de logística sin datos de pacientes.

### Actualización de biopsia US

En Biblioteca, usa «Añadir protocolo Biopsia percutánea US». El frasco de lidocaína está en Anestesia local. Confirma las cinco verificaciones y selecciona verificado; los indispensables pendientes o no disponibles bloquean finalizar. «Marcar para solicitar» controla exclusivamente la lista de compra. Consulta app-handoff-docs para compatibilidad de datos y pruebas.

## Preparar carrito y Cierre de jornada

En **Preparar carrito**, edita la plantilla fija, añade materiales del catálogo y sus cantidades objetivo. Inicia una revisión nueva, registra el conteo físico y confirma cada conteo. Tras reponer, cuenta de nuevo y confirma; nunca se repone automáticamente. Guarda como Carrito listo o Revisado con pendientes. La programación no cambia esa plantilla.

En **Cierre de jornada**, inicia sesión con tu cuenta autorizada y pulsa Conectar Google Sheets (solo lectura). La programación se consulta en la zona horaria de la hoja, America/Mexico_City. Define equivalencias exactas para los nombres de procedimiento; los que no tengan protocolo se muestran como tales. El texto desconocido de la hoja no se almacena. No se deben escribir datos identificativos de pacientes en ninguna nota.

La autorización de Sheets es propia de la PWA y temporal en memoria. Sin permiso o sin internet se muestra la última copia logística con advertencias. Los conteos del carrito no verifican una sala ni reservan material.

Documentación: ARCHITECTURE.md, FEATURES.md, TASKS.md, DEPLOY.md y TESTS.md; detalle completo en app-handoff-docs.

### Uso simplificado

Tacha el material desde su casilla. El botón de tres puntos abre «No disponible», solicitar y ficha. La lidocaína abre sus cinco comprobaciones antes de permitir verificarla. En carrito, abre la casilla o los tres puntos para introducir el conteo físico.

En «Editar carrito fijo» puedes buscar una ficha o desplegar «Crear material nuevo»; no necesitas salir al catálogo ni seleccionar otro material para guardar cambios.

Tras conectar Sheets se ve qué procedimiento es y un nombre abreviado. Son detalles solo de pantalla: no entran en Firebase o respaldos y se ocultan sin conexión. La lista offline conserva únicamente la logística previamente permitida.
