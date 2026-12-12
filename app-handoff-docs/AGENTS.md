# Instrucciones del proyecto

- Mantén la interfaz en español y oscura en todas las pantallas.
- Conserva el modo local sin Firebase y la separación de espacios por proyecto y UID.
- Antes de modificar el modelo persistido o el respaldo, define cómo se leerán los datos existentes y cómo se probará su migración.
- Conserva el orden global del protocolo al exportar. Material para sala incluye toda compra. Lista de compra incluye solo compras. Cada material ocupa una línea sin encabezados de categorías.
- El checklist usa las fichas copiadas al iniciar la preparación. Los cambios en catálogo y protocolo se reflejan en preparaciones nuevas.
- Escribe datos primero en IndexedDB. Toda escritura remota requiere una revisión base comprobada dentro de una transacción.
- Usa datos ficticios de logística en pruebas, documentación y ejemplos. Mantén las reglas limitadas a la cuenta Google autorizada y a su UID.
- Ejecuta npm test, npm run build y npm run test:e2e antes de entregar cambios. Prueba Firebase local al modificar autenticación, almacenamiento, sincronización o reglas.

- Carrito fijo, registros diarios independientes, lectura de Sheets minimizada y reglas de producción separadas de las de pruebas según AGENTS.md de la raíz.
