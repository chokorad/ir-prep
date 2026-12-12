# Arquitectura

## Modelo

React y TypeScript se compilan con Vite. IndexedDB es la fuente de lectura de la UI. Cada espacio tiene un almacén de registros. La sesión de Firebase selecciona un espacio por proyecto y UID. El espacio local tiene su propia base y puede migrarse por JSON.

- **Material**. Nombre, categoría, marca, proveedor, especificaciones, notas.
- **Procedimiento**. Categorías, condiciones, favorito y materiales en orden global. Cada relación incluye cantidad, especificación, prioridad y opciones de sala y compra.
- **Preparación**. Copia de las categorías y las fichas aplicables, condiciones activas, estado, notas, fecha y casillas.
- **Feedback**. Preparación de origen, material, observación e indicador de incorporación al protocolo.

## Sincronización

Los registros viven en `users/{uid}/records/{id}` con revisión numérica, token de mutación, fecha y datos. IndexedDB mantiene la copia remota más reciente y, si existe, un borrador con su token base. Los cambios locales se guardan de forma transaccional. Web Locks coordina el envío entre pestañas y BroadcastChannel actualiza la interfaz.

Al recuperar conectividad, la app compara el token base con la revisión actual en una transacción de Firestore. El token de mutación hace idempotente el reintento tras una confirmación perdida. Los conflictos quedan en IndexedDB hasta elegir una versión en Configuración. La transacción vuelve a comprobar el token si la versión remota cambia otra vez. Firestore notifica las revisiones remotas con una suscripción.

La sincronización corre mientras la app está abierta, y se reanuda al abrirla. Una app ya cargada e iniciada puede seguir usando las fichas offline. Los datos del navegador pueden desaparecer si se borra el almacenamiento de la app. El respaldo JSON es portable.

## PWA y acceso

El service worker precachea el HTML, íconos y archivos compilados. Actualiza la caché al activarse una nueva versión y excluye los endpoints reservados de autenticación de Firebase. Las operaciones de cuenta y nube requieren conexión. Las reglas verifican cuenta Google, correo autorizado, correo verificado y UID del recurso. [Transacciones de Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions)

La migración de IndexedDB elimina los adjuntos de la versión anterior y conserva los registros y revisiones. El respaldo nuevo usa la versión 2. La importación admite respaldos de la versión 1 y conserva sus datos de texto.
## Actualización de disponibilidad física (2026-11-19)

Los campos opcionales `status`, `confirmations` y `verification` amplían el formato 2 sin romper respaldos 1/2. En registros anteriores, las casillas de materiales ordinarios conservan su valor; los indispensables sin estado explícito se interpretan como pendientes. No se cambian revisiones ni tokens durante la lectura. Las preparaciones son instantáneas: los protocolos actualizados afectan a las nuevas.

El botón Añadir protocolo Biopsia percutánea US incorpora el protocolo solicitado y el frasco indispensable de lidocaína en Anestesia local. Cada preparación comienza pendiente y exige las cinco confirmaciones antes de verificar el frasco. No se fija una concentración clínica: el usuario comprueba la etiqueta y su adecuación a la preparación prevista.

No disponible guarda el cambio y un feedback en la misma operación local; la sincronización existente conserva la transacción por revisión y el aislamiento por proyecto/UID. El antecedente se muestra en el material de las siguientes preparaciones del mismo protocolo. Cambiar disponibilidad no solicita compras automáticamente. Marcar para solicitar controla Lista de compra; Material para sala mantiene el orden plano e incluye lidocaína.

Finalizar está bloqueado mientras un material indispensable no esté verificado. Sala lista se muestra únicamente al finalizar con esa condición satisfecha. No significa autorización clínica del procedimiento.

## Migración de cierre de jornada (antes de modificar el modelo)

Se agregan entidades separadas cart-template, cart-review, schedule-settings y schedule; el respaldo 3 admite leer versiones 1 y 2 sin cambiar sus fichas ni preparaciones. IndexedDB mantiene su almacén de revisiones: las nuevas entidades siguen el mismo guardado local y control remoto transaccional. Restaurar remapea vínculos de materiales/protocolos y mantiene instantáneas históricas; no se copian tokens OAuth. Se probarán lectura de respaldos 1/2, ida y vuelta del 3, remapeo y sincronización de nuevos tipos.

Los datos de Sheets se proyectan en memoria a un esquema cerrado antes de persistir. Solo se guardan día, hora normalizada, fuente enumerada, conteo y protocolo/alias configurado; se descarta texto libre de la hoja. No se leen columnas de nombres, ID, contacto ni patología. Los tokens de Sheets tienen permiso spreadsheets.readonly y permanecen en memoria; se solicitan al usuario al conectar y no se guardan en Firebase, IndexedDB, respaldos ni service worker.

## Cierre de jornada y programación

- `logistics-schema.ts`: cart-template (plantilla fija), cart-review (instantánea y conteos), schedule-settings (equivalencias y vigencia), schedule (logística proyectada sin texto libre).
- `logistics.ts`: bloqueos, conteos confirmados, calendario con zona horaria, coincidencias, consolidación de consumibles y vigencia de existencias. Ninguna previsión descuenta, repone ni verifica una sala.
- `sheets-reader.ts`: lector GET inyectable y probado. Verifica metadata/encabezados y la fórmula de Upcoming. Lee Upcoming A:B y E; HGM A:B, D:E y K cuando procede. No solicita nombres, identificadores, contactos, patología ni comentarios. No se imprimen respuestas de filas ni errores del servidor.
- `sheets.ts`: autorización incremental de Google, exclusivamente spreadsheets.readonly además del acceso básico de Authentication. Token solo en memoria del espacio de usuario, 50 minutos; al recargar o vencer se vuelve a conectar. El service worker no intercepta peticiones externas ni guarda respuestas de Sheets.
- `closing.tsx`: menú Preparar carrito y Cierre de jornada, historial, editor fijo, equivalencias, vigencia, exportaciones, lista de mañana y acceso a StartCase. Controles móviles y tema oscuro existentes.

### Fuente y deduplicación verificadas

El 19/11/2026 se inspeccionaron metadata, encabezados y exclusivamente la fórmula de Upcoming A2 en la hoja Seguimientos Intervención. La fórmula VSTACK consolida Hospitalizados, Consulta y Referencias; no HGM. Por ello no se vuelven a leer las tres pestañas de origen. Si la fórmula incorpora HGM, el lector deja de consultarlo por separado. Si la estructura cambia de manera no reconocida, se conserva la última copia y se advierte.

Sin identificadores de pacientes no se puede demostrar que dos filas de fuentes diferentes representan el mismo caso. Las coincidencias de horario y protocolo entre Upcoming/HGM no se suman automáticamente: se conserva el mayor conteo dentro de una fuente, se marca ambigüedad y se permite confirmar la multiplicidad. Una nueva descarga vuelve a evaluar las coincidencias. Los duplicados dentro de una fuente se conservan como multiplicidad, porque pueden ser procedimientos distintos con el mismo horario. Los desconocidos no se asocian a materiales. Solo sus coincidencias exactas se comparan transitoriamente en memoria, sin guardar el texto original. Si falta la hora, las coincidencias entre fuentes también exigen confirmación.

### Existencias y reutilización

Cada revisión nueva empieza pendiente. Confirmar un conteo (incluido el conteo después de reponer) registra hora, sin incrementar inventario automáticamente. Carrito listo requiere una lista no vacía y objetivos cumplidos en todos los materiales obligatorios/críticos. Revisado con pendientes conserva faltantes; el historial cerrado es de solo lectura.

La previsión compara con la última revisión física, con vigencia configurable de 1–24 horas (12 por defecto). Sin conteo vigente, condiciones sin decidir o coincidencias ambiguas: Sin verificar. Consumibles y materiales sin uso configurado suman cantidades. Solo un material explícitamente reutilizable puede usar el máximo entre horarios distintos; cantidades simultáneas se suman y horarios desconocidos impiden asumir reutilización. Esta es una previsión logística sin reservas; cambios por consumo siempre requieren nueva comprobación.

Los procedimientos antiguos conservan su instantánea y estados. Ninguna lectura ni conteo de carrito verifica automáticamente un material de un procedimiento. La concentración y cantidad de lidocaína se comprueban físicamente; no se prescriben valores clínicos.

El bloque de resultados de la fórmula Upcoming es continuo desde A2: se detiene al primer hueco o marcador No upcoming procedures para excluir secciones auxiliares inferiores. La respuesta de fórmulas puede contener hojas sin datos antes de Upcoming; no se usa su posición absoluta. Google conserva el permiso concedido; reconectar renueva el token temporal y permite seleccionar cuenta sin forzar un nuevo consentimiento.

## Lista compacta y detalle efímero autorizado

La persistencia no cambia ni requiere migración: schedule conserva su esquema cerrado. `live-details.ts` define datos exclusivamente de pantalla, fuera de Entity. El titular autorizó mostrar procedimiento y un nombre abreviado mientras haya conexión. El lector pide nombres solo para filas activas de mañana (Upcoming C, HGM F), reduce el valor a una sola palabra sin números y entrega las referencias mediante un callback separado. El registro devuelto a write no recibe texto clínico ni nombres. Los detalles se vinculan a IDs efímeros del mismo resultado de programación; los conteos de coincidencias siguen requiriendo revisión. Se descartan al desconectar Sheets, perder internet, expirar el acceso, esconder la pestaña o salir de la pantalla. Los clientes de otros dispositivos deben realizar su propia lectura para ver detalles; esos datos no se sincronizan.

El carrito diario y las preparaciones usan filas compactas. La casilla física conserva todos los bloqueos; lidocaína abre comprobaciones obligatorias. El conteo de carrito se edita en un diálogo y nunca asume la cantidad objetivo al tachar. Quitar una marca de carrito invalida el conteo anterior. El editor de plantilla busca en el catálogo y admite crear materiales; al guardar, nuevos materiales y plantilla se escriben juntos con el control local existente. No se requiere selección en un desplegable vacío.
