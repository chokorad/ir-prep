# IR Prep

- Lee [app-handoff-docs/AGENTS.md](app-handoff-docs/AGENTS.md) para mantener el alcance y las comprobaciones del proyecto.
- Mantén los ejemplos libres de datos de pacientes.

- El carrito es fijo: nunca generarlo desde la programación. Cada revisión copia la plantilla y comienza sin conteos.
- No guardar texto libre, nombres, identificadores, contactos ni tokens de Google Sheets. Proyectar a schedule antes de guardar; solo GET y spreadsheets.readonly.
- Upcoming ya consolida Hospitalizados, Consulta y Referencias. Detectar si incorpora HGM antes de leerlo aparte. No colapsar dos procedimientos de la misma fuente; marcar coincidencias entre fuentes para confirmar cantidad.
- Respaldos nuevos en formato 3; leer 1/2 y remapear vínculos al restaurar. No reutilizar conteos anteriores como verificación de procedimientos.
- Producción usa firebase.production.json y firestore.production.rules; emuladores usan firebase.json y la cuenta ficticia.

- Cambio autorizado por el titular: el procedimiento original y un nombre abreviado pueden mostrarse solo conectados, en memoria. No agregar esos campos a Entity/schedule, Firebase, IndexedDB, respaldos ni cachés. Leer nombres únicamente para filas activas de mañana (Upcoming C, HGM F), abreviar inmediatamente y descartar al desconectar, expirar o esconder la pestaña.
- La lista habitual debe ser compacta: casilla, material, cantidad. No disponible/solicitar/ficha y controles especiales van en Opciones; las comprobaciones obligatorias nunca se omiten.
- El editor del carrito debe permitir buscar o crear materiales directamente, incluido catálogo vacío. Guardar cambios existentes no puede exigir seleccionar otro material.
