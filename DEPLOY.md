# Publicación

Destino: https://ir-prep-mhq.web.app · proyecto project-def5f49b-72e9-4bc3-8ad.

Con `.env.local` de producción, ejecutar `npm run build` y `firebase deploy --config firebase.production.json --only firestore:rules,firestore:indexes,hosting --project project-def5f49b-72e9-4bc3-8ad`.

La API sheets.googleapis.com debe estar habilitada. El acceso con Google existente se amplía únicamente al conectar Sheets con spreadsheets.readonly; el usuario acepta ese permiso dentro de la PWA. No hay clave de servicio, token en servidor, escritura en la hoja ni facturación habilitada por esta actualización.

Para pruebas usar firebase.json y firestore.rules (identidad ficticia), nunca publicar esas reglas en producción. Consultar app-handoff-docs/DEPLOYMENT.md.
