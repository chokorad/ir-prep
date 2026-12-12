# Pruebas y aceptación

```sh
npm test
npm run build
npm run test:e2e
```

Playwright usa Chrome instalado. En PowerShell puedes elegir Edge con `$env:PW_CHANNEL = 'msedge'`. Las pruebas comprueban el manifiesto, los iconos, el diagnóstico de instalación de Chromium, control del service worker, recarga offline, condiciones, checklist, exportación, feedback, historial y respaldo JSON.

## Aceptación en producción

- Abre la URL HTTPS en Chrome de Android y en Chrome o Edge de escritorio. Instala IR Prep desde el menú del navegador, abre desde el icono y confirma la ventana independiente. Cierra y vuelve a abrir con el dispositivo offline.
- Inicia sesión con la cuenta Google autorizada en ambos dispositivos. Crea material y un procedimiento desde el primero. Comprueba ficha desde el segundo.
- En el primero, corta la red y edita un registro. Comprueba que el cambio queda local tras recargar. Vuelve a conectar y verifica que el segundo dispositivo recibe el cambio.
- Con ambos sincronizados, deja uno offline y edita la misma ficha en ambos. Reconecta, revisa las dos versiones en Configuración y verifica cada opción de resolución. Prueba los dos sentidos en conflictos independientes.
- Prueba con otra cuenta. Confirma que no puede abrir datos de la cuenta autorizada.
- Exporta ambas listas y verifica el texto copiado en WhatsApp. Envía solo si quieres compartir la lista con un destinatario.
- Usa únicamente fichas y notas ficticias de logística durante la aceptación.

## Firebase emulado

Instala Firebase CLI y Java 21 o superior. Usa un proyecto de demostración para ejecutar las reglas y la prueba de dos dispositivos, sin cuentas ni recursos de producción.

~~~sh
firebase emulators:exec --project demo-ir-prep --only auth,firestore "npm run test:cloud"
~~~

La prueba usa dos contextos independientes con la misma identidad Google simulada y un tercero sin autorización. Comprueba sincronización de registros, reconexión, ambas resoluciones de conflicto y rechazo de lecturas de Firestore.

## Resultado de la entrega anterior

- Pasaron cuatro pruebas de lógica y tres recorridos de Chromium sobre la compilación de producción, incluida la migración de registros locales.
- En Chrome para Windows se instaló la PWA en un perfil temporal, se abrió con la preferencia de ventana independiente y se retiró la instalación de prueba.
- Pasó el recorrido de Firebase emulado con dos sesiones sincronizadas y una cuenta no autorizada.
- Quedan pendientes la publicación, el inicio de sesión de Google en el proyecto real y la instalación en un dispositivo Android físico.


## Validación de la actualización — 19 de noviembre de 2026

- `npm test`: 5 pruebas aprobadas. Disponibilidad, cinco comprobaciones, bloqueo, incidente sin duplicación al repetir el mismo estado, reinicio de estados en nuevos casos y respaldo compatible.
- `npm run build`: aprobado. TypeScript y compilación de producción con caché offline. Se conserva el aviso de tamaño del paquete principal.
- `npm run test:e2e`: 4 recorridos aprobados en Chrome. Incluyen PWA y recarga offline, catálogo/edición/feedback/respaldo, migración local y el nuevo recorrido de biopsia. Este último verifica rechazo de verificación incompleta, persistencia del faltante tras recarga, exportaciones independientes, sala lista tras verificar indispensables y alerta en la siguiente preparación.
- Firebase emulado: 2 recorridos aprobados. Sincronización, privacidad y conflictos existentes, más persistencia remota del estado no disponible y del incidente asociado.
- No se ha publicado esta actualización. No se ha probado Google real ni Android físico en esta sesión.

Las casillas responden inmediatamente mientras se completa el guardado; ante un error se restaura el valor persistido y se muestra el error.

## Comprobación de la publicación

La URL pública respondió HTTPS 200. En Chrome con tamaño móvil se abrió la biopsia, se comprobó el bloqueo de finalización y se registró el estado no disponible. El acceso con Google abrió correctamente accounts.google.com. La consulta de Firestore sin autenticación fue rechazada con HTTP 403. No hubo errores JavaScript de página.

El inicio de sesión personal completo no se automatizó; la sincronización de dos cuentas simuladas se verificó con emuladores en la fase anterior.

## Actualización de cierre de jornada

Consulta [TESTS.md](../TESTS.md) para los 15 casos de lógica, 6 recorridos de navegador y 3 recorridos Firebase aprobados, y la autorización personal aún necesaria para la primera lectura real de Sheets.

Lectura real de Sheets completada y contrastada con Firebase después de la autorización del titular. Ver TESTS.md: 2 procedimientos detectados para el 20/11/2026, ambos sin protocolo configurado; solo se guardó la proyección logística permitida.
