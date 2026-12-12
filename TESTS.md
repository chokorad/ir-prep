# Pruebas de cierre de jornada

Verificación del 19 de noviembre de 2026:

- `npm test`: 15 pruebas aprobadas. Estados y bloqueos de procedimientos, faltantes del carrito, conteo y reposición, criticidad, revisión vacía/nueva, respaldos 1/2/3, calendario, equivalencias, deduplicación (también sin hora), proyección sin texto libre, lectura de columnas permitidas, fallos de red/estructura y vigencia de existencias.
- `npm run build`: aprobado. TypeScript y compilación PWA. Permanece el aviso de tamaño del paquete principal.
- `npm run test:e2e`: 6 recorridos aprobados. Instalación/offline, catálogo/feedback/exportaciones/respaldo, migración local, lidocaína y sala, carrito móvil con conteo offline y cierre, y programación restaurada con desconocidos/advertencias/offline/acceso a checklist.
- `npm run test:cloud` mediante Firebase emulado: 3 recorridos aprobados. Sincronización y ambas resoluciones de conflictos; estados/incidentología; nuevos registros de carrito y programación entre dispositivos y rechazo de otra cuenta.

La estructura real de Sheets y la fórmula de Upcoming se verificaron con el conector de Google Drive. El lector de la PWA se probó con respuestas simuladas y sin tokens reales. Falta que el titular conceda spreadsheets.readonly en IR Prep para verificar la primera descarga real desde la PWA. No se declara completada esa comprobación.

Durante las pruebas se corrigieron la superposición del menú móvil y el bloqueo temporal de un conteo recién guardado. La página se actualiza visualmente al confirmar, sin esperar el siguiente minuto del reloj de vigencia. Las reglas de pruebas usan una identidad ficticia y se mantienen separadas de las de producción.

Para emuladores: Java 21 y Firebase CLI; ejecutar `firebase emulators:exec --project demo-ir-prep --only auth,firestore "npm run test:cloud"`. Mantener los archivos fuente sin cambios durante el recorrido de conflictos para evitar que la recarga automática del servidor de desarrollo reinicie las pantallas.

## Comprobación pública

La actualización se publicó y se comparó su archivo principal con la compilación local. Chrome móvil verificó el menú nuevo, edición de carrito fijo, conteo y disponibilidad inmediata, cierre, advertencia de programación sin actualizar y protección de Firestore sin autenticar (HTTP 403). No hubo errores JavaScript de página. La primera descarga autenticada de Sheets sigue pendiente del permiso del titular.

## Primera autorización real y corrección

El titular autorizó Sheets. Se comprobó un intento real guardado con error de estructura y sin datos de pacientes. La hoja contiene secciones auxiliares después del bloque consolidado; el lector ahora termina el bloque Upcoming al encontrar su primer hueco y localiza los datos de fórmula entre las hojas devueltas, sin asumir que Upcoming ocupa la primera posición de la respuesta.

Se añadieron ambos casos al lector simulado: 15 pruebas de lógica aprobadas; compilación y 6 recorridos de navegador aprobados. Corrección publicada. No se cambia la hoja original ni el modelo de sincronización. El permiso Google ya está concedido; falta reconectar tras la recarga y comprobar un registro con fetchedAt válido y error none. No se declara todavía una descarga correcta.

## Lectura real confirmada

Confirmada tras reconectar: programación del 20/11/2026, descargada el 19/11/2026 a las 20:30:46 UTC. Firebase registra error none y fetchedAt válido. Se detectaron 2 procedimientos, ambos aún sin protocolo asociado, sin coincidencias ambiguas. El registro y sus eventos cumplen el esquema cerrado, sin campos adicionales ni identificativos. No se generaron materiales para los desconocidos. Se comprobó el resultado remoto además de la confirmación del usuario en pantalla.

## Lista compacta, edición de carrito y detalle conectado

- 16 pruebas de lógica aprobadas: incluye anular conteo, abreviación de nombre, lectura limitada a filas de mañana y ausencia de nombres/texto clínico en programación y respaldos.
- 7 recorridos de navegador aprobados: incluye crear carrito sin catálogo, guardarlo y editarlo sin seleccionar otro material, conteos en diálogo y verificación de lidocaína mediante opciones discretas.
- 1 prueba adicional de privacidad de pantalla aprobada (`npx playwright test --config playwright.live.config.ts`): título desconocido y nombre abreviado aparecen con conexión; se ocultan offline; el nombre completo y los detalles no llegan al guardado. Usa un servidor local y datos ficticios, sin autenticación real.
- 3 recorridos Firebase aprobados de nuevo: sincronización, conflictos y acceso privado. El modelo persistido y las reglas no cambian.

Publicación de la lista compacta verificada en la URL pública: archivo principal coincide con la compilación probada; tachar, abrir Opciones, marcar faltante y abrir editor sin desplegable funcionan en Chrome móvil, sin errores de página.
