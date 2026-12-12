# Funciones de IR Prep v1

1. **Biblioteca**. Busca por nombre o notas, marca favoritos y retoma preparaciones recientes.
2. **Catálogo**. Crea fichas reutilizables con categoría, especificaciones, marca, proveedor y notas. Busca por cualquiera de estos campos de texto.
3. **Editor**. Agrega categorías y condiciones, selecciona materiales del catálogo y ordena las filas con las flechas. Cada fila tiene cantidad, especificación, prioridad y controles de sala y compra.
4. **Checklist**. Activa condiciones al iniciar. Revisa categorías plegables, progreso, fichas y notas. Finaliza para conservar la preparación en el historial.
5. **WhatsApp**. Copia texto o abre WhatsApp con el contenido listo para revisar. Ambas listas son planas y respetan el orden global. Material para sala incluye las compras. Lista de compra solo incluye compras.
6. **Feedback**. Registra un material faltante y, si lo decides, agrégalo al protocolo. En una preparación en curso, el material también se agrega al checklist. En una finalizada, la observación queda en el historial.
7. **Respaldo**. Exporta e importa JSON. La importación valida estructura y referencias, y agrega copias con identificadores nuevos.
8. **PWA offline**. Instálala desde el navegador. Tras la primera carga puedes consultar y editar datos locales sin red.
9. **Sincronización personal**. Con Firebase configurado, inicia sesión con la cuenta autorizada. Configuración muestra cambios pendientes, errores y conflictos. Puedes revisar ambas versiones antes de decidir cuál conservar.

El botón para cargar el ejemplo solo aparece en un espacio local vacío. Cada condición es un interruptor y una fila puede requerir un interruptor. Crea una preparación nueva para seleccionar otras condiciones.

## Disponibilidad por material

Protocolo de biopsia US instalable desde Biblioteca con Anestesia local y frasco de lidocaína indispensable. Incluye el antecedente comunicado por el usuario. Estados pendiente, verificado y no disponible; cinco comprobaciones individuales del frasco, bloqueo de finalización y aviso de antecedentes. La selección de compra es explícita e independiente del estado. Interfaz oscura y exportación plana conservadas.

## Carrito y cierre de jornada

- Preparar carrito: plantilla editable con fichas del catálogo, cajones/categorías, objetivos, obligatoriedad y criticidad.
- Nueva revisión por jornada con conteos inicialmente desconocidos, cálculo de faltantes, confirmación física de conteo o reposición y cierre listo/con pendientes.
- Historial fechado, sincronización local primero y remota por revisión, funcionamiento offline y exportación plana de faltantes conocidos. Se advierte si hay materiales aún sin contar.
- Cierre de jornada: carrito separado de Procedimientos de mañana, resumen de estado de programación, cantidad de procedimientos, materiales especiales pendientes y críticos faltantes/sin verificar.
- Conexión Google Sheets de solo lectura, equivalencias exactas configurables, actualización al abrir con permiso activo y cada 15 minutos mientras la pantalla está abierta, con botón de actualización manual.
- Copia logística de última descarga disponible offline y señalización de antigüedad/error. Un error nunca significa cero procedimientos.
- Reconocimiento por protocolo/equivalencias, tratamiento explícito de desconocidos y coincidencias, consolidación de materiales, conteos vigentes y acceso directo a la preparación.

Lectura real de la PWA verificada después de la autorización personal y reconexión: 2 procedimientos para el 20/11/2026, sin error y con esquema logístico válido. Ambos requieren configurar su asociación con protocolos; por ahora no se inventan materiales. La conexión del conector permanece separada de la autorización de la PWA.

Storage/fotografías no se aprovisionan ni se facturan en esta actualización. La versión recibida no contenía carga de fotografías; el catálogo textual y las funciones existentes se conservan.

## Ajustes de uso solicitados

- Lista compacta agrupada: tachar materiales desde una sola casilla; Opciones contiene faltantes, solicitar y ficha. Las verificaciones especiales aparecen solo al abrirlas y siguen siendo obligatorias.
- Editor de carrito sin desplegable obligatorio: buscar y agregar fichas, o crear material en el mismo diálogo. Permite editar objetivos aunque no haya otros materiales disponibles.
- Programación conectada: título original aunque falte protocolo, más una referencia abreviada de nombre. No se guardan esos detalles y desaparecen offline. «Sheets» se refiere a Google Sheets; no se añade CHISSSMECALI como fuente.
