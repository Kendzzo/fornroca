# Pedidos: revisión UX + acceso compartido
La operativa de compra, proveedores, tiendas, catálogos, histórico y permisos se conserva. El acceso compartido de las cuatro tiendas usa la cuenta Auth existente de Comandas, sin copiar contraseñas ni cambiar las cuentas del obrador. La encargada mantiene su acceso independiente; no se concede el rol máster a Obrador ni a Administración de Comandas automáticamente.

## Activación coordinada (no ejecutar sin revisión)
1. Verificar los cuatro roles y los slugs de Pedidos; cotejar las identidades gestionadas de Comandas, sin recuperar contraseñas. Los slugs fuera del mapa conservan el PIN actual.
2. Registrar `shared-access.sql` como migración mediante la gestión oficial de Lovable, no por una consulta DDL aislada. El despliegue modifica solo los objetos `order_*`. La migración no concede ningún rol global: una sesión verificada de una tienda obtiene su propia asignación únicamente tras `login_comandas`.
3. Desplegar `order-api` y el módulo compartido con el entorno existente. Comandas no necesita redeplegarse. Probar acceso con las cuatro cuentas, revocación, expiración, aislamiento entre aplicaciones y entre tiendas; no registrar pedidos de prueba en producción. La ruta PIN histórica permanece operativa durante la transición; acordar y aplicar su baja para las cuatro tiendas solo tras comprobar el nuevo acceso. La sesión de Pedidos es propia; cerrar sesión no cierra Comandas. La rotación de contraseña se realiza en Comandas; los tokens emitidos previamente pueden persistir hasta su caducidad/revocación. Revocar dispositivos de Pedidos cuando haya una rotación por seguridad.
4. Solo después publicar la interfaz. Si falta la migración o la función, la nueva pantalla de contraseña no funcionará: no despliegues el frontend por separado. Conservar las sesiones y datos existentes y el commit vigente como respaldo.

## Pruebas
No se han usado pedidos reales. La demo simula las respuestas, y no demuestra que la función nueva esté desplegada. La integración con la base oficial, los cuatro accesos y la baja PIN necesitan verificación de Cloud.
