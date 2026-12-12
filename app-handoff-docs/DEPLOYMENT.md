# Despliegue en Firebase Hosting

La app se puede probar localmente sin credenciales. Para producción se necesitan el ID del proyecto, la configuración de una aplicación web de Firebase, el correo Google autorizado y acceso al proyecto para configurar y publicar los servicios. Mantén las credenciales de acceso en tu cuenta y en la CLI.

1. En Firebase Console registra una app web, activa Google en Authentication y aprovisiona Firestore. Puedes usar el plan Spark para estos servicios dentro de las cuotas gratuitas. [Precios de Firebase](https://firebase.google.com/pricing/)
2. Copia `.env.example` a `.env.local` y llena los campos con la configuración de la app web. Usa el correo autorizado como `VITE_FIREBASE_OWNER_EMAIL` y deja `VITE_FIREBASE_EMULATORS=false`.
3. Sustituye `owner@example.invalid` en **firestore.rules** por el correo exacto de la cuenta Google. El correo en las reglas y en la app debe corresponder a la misma cuenta. Comprueba los dominios autorizados de Authentication. [Google Sign-In para web](https://firebase.google.com/docs/auth/web/google-signin)
4. Con Firebase CLI autenticada y los permisos del proyecto, ejecuta los siguientes comandos desde la raíz. Sustituye `PROJECT_ID` por el destino confirmado. Si el proyecto ya tiene datos o reglas, revisa el impacto antes de publicarlas. [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart)

```sh
npm ci
npm test
npm run build
npm run test:e2e
firebase deploy --only firestore:rules,firestore:indexes,hosting --project PROJECT_ID
```

Abre la URL HTTPS resultante y ejecuta las comprobaciones de producción de [TESTING.md](TESTING.md). Para revertir la versión web, usa el historial de releases de Firebase Hosting. Hosting y reglas tienen ciclos de despliegue propios.

## Transferir datos del modo local

Exporta JSON desde el espacio local, inicia sesión e importa el archivo en el espacio de la cuenta. Cada importación agrega copias. Haz la importación una vez y deja que Firebase sincronice el otro dispositivo.

## Publicación realizada — 19 de noviembre de 2026

URL: https://ir-prep-mhq.web.app
Proyecto: project-def5f49b-72e9-4bc3-8ad (proyecto existente habilitado para Firebase ante el límite de proyectos nuevos).
Sitio Hosting: ir-prep-mhq. Base Firestore Standard en nam5, nivel gratuito confirmado. Google habilitado; dominios web.app y firebaseapp.com autorizados. Acceso de datos limitado a la cuenta configurada y su UID. No se activó facturación.

Configuración local de compilación: `.env.local` (no incluida en el paquete). La configuración pública Firebase se puede recuperar con `firebase apps:sdkconfig WEB 1:793654712144:web:84b7c7efde012ed50a3e55 --project project-def5f49b-72e9-4bc3-8ad`.

Para publicar futuras versiones usa la configuración de producción:

```
npm run build
firebase deploy --config firebase.production.json --only firestore:rules,firestore:indexes,hosting --project project-def5f49b-72e9-4bc3-8ad
```

`firestore.production.rules` contiene la cuenta real autorizada. `firestore.rules` conserva la cuenta ficticia para pruebas emuladas. No publiques las reglas de prueba en producción.

La biblioteca se crea en el espacio del usuario. En Biblioteca, «Añadir protocolo Biopsia percutánea US» incorpora materiales, comprobaciones y el antecedente comunicado. Iniciar sesión con la cuenta autorizada permite sincronizar ese espacio; el modo local sigue separado.

## Cierre de jornada

La API de Google Sheets se habilitó en el mismo proyecto. La autorización de lectura se concede en la PWA, después de iniciar sesión, con spreadsheets.readonly. No se conserva el token en datos, respaldos o cachés. Publicar reglas extendidas de producción y Hosting siguiendo [DEPLOY.md](../DEPLOY.md).

Actualización de cierre publicada y comprobada en https://ir-prep-mhq.web.app. Se mantuvieron proyecto, sitio y datos; se publicaron reglas extendidas y el nuevo shell PWA. Al actualizar, recarga la página para recibir los menús nuevos; no se borran datos locales.

Lista compacta, editor directo del carrito y detalle efímero de programación publicados y comprobados. Recargar para obtener la nueva interfaz; reconectar Sheets para cargar los detalles solo en memoria, sin pedir scopes nuevos.
