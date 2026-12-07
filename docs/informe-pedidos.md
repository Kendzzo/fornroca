# Pedidos — estado de implementación y verificación

## Resultado disponible

La aplicación privada está en `/pedidos`, exclusivamente en español, con la identidad existente de **Forn Roca**. El archivo recibido usa «Font Roca» y `fontroca.com`; no se ha cambiado la marca ni el dominio existente. No se ha publicado la web.

Se han creado las tiendas oficiales MONTILIVI, FONT, CANGIBERT y PL.BARCO y los catálogos de 50 productos Gros Mercat y 40 Bebidas, sin pedidos de ejemplo. El PIN inicial solicitado se valida con bcrypt en servidor, no se almacena como texto público. Conviene cambiarlo por uno diferente en cada tienda.

## Implementado

- Acceso de tiendas y sesiones independientes del portal laboral, con máximo de 90 días y revocación por PIN, desactivación o acción administrativa.
- Selección directa de proveedor; lista completa, búsqueda sin acentos, cantidades enteras, controles grandes, filtro y autoguardado.
- Operaciones idempotentes; revisión obligatoria para cambios absolutos; cola de operaciones pendientes en el dispositivo. Los permisos nunca se deducen del almacenamiento del navegador.
- Panel de la encargada, tabla consolidada dinámica, vista por tienda y modo compra con comprado/agotado/deshacer.
- Finalización transaccional: resta únicamente cantidades compradas y conserva agotados y solicitudes nuevas. Bloquea el cierre si quedan pendientes sin resolver.
- Bebidas por tienda: mensaje creado desde la instantánea del servidor, copia, WhatsApp/compartir, detección de cambios y cierre individual.
- Históricos de solo lectura con nombres congelados, filtros, exportación Excel/PDF e impresión.
- Gestión de tiendas, PIN, sesiones, productos, categorías, promociones y teléfono de proveedor; autenticador opcional para la encargada.
- Avisos privados de cambios en tiempo real. RLS limita cada tienda a sus datos; las escrituras privilegiadas no están disponibles directamente para el navegador.
- Carga separada de páginas privadas y etiqueta `noindex` al abrir Pedidos. No hay pagos, precios, facturas ni módulo de reparto.

## Pruebas realizadas

**57 pruebas automatizadas aprobadas**: 14 documentales de base local, 13 de pedidos de base local, 8 de reglas de pedidos, 17 de documentos/PDF y 5 de regresión.

Las pruebas de escritura se ejecutan con las migraciones reales en PostgreSQL temporal local y se eliminan al terminar. Las funciones de autenticación y avisos de la infraestructura se representan con auxiliares locales; estas pruebas no equivalen a una prueba integral de Cloud ni del navegador.

Se han probado concurrencia de pulsaciones, reintentos, aislamiento SQL, caducidad, autorización MFA, protección de comprados, agotados, cierre idempotente, separación de proveedores, cambio posterior al mensaje, histórico inmutable y quinta tienda local.

**Navegador conectado al servicio real:** acceso de las cuatro tiendas con su PIN inicial, persistencia tras recarga, 40 referencias Bebidas y 50 Gros Mercat, búsqueda de Nestea maracuyá sin acentos, filtro sin cantidades y acceso a histórico. Anchos 320, 375, 390, 430, 768, 1024 y 1440 comprobados sin desplazamiento horizontal. Se detectó y corrigió el buscador comprimido en móvil. No se añadieron cantidades ficticias en producción. La página pública siguió mostrando su contenido y no se observaron errores de ejecución en este recorrido.

## Pendientes antes de afirmar preparación para producción

1. **Invitación de la encargada:** correo confirmado y botón preparado en Gestión (Master) del portal laboral; envío pendiente de sesión autenticada del propietario. Solo se guardan datos de acceso, sin perfiles personales adicionales; no existe una contraseña máster predecible.
2. **Recorrido integral autenticado de la encargada y escritura desde interfaz:** pendiente de cuenta y entorno de aplicación aislado; SQL aprobado no acredita el recorrido completo.
3. **Desconexión y sincronización entre varios dispositivos reales:** implementadas, pero falta ejercitar pérdida/recuperación, conflictos, renovación y avisos privados completos.
4. **PWA instalable:** no implementada todavía. El acceso web no necesita instalación.
5. **Exportaciones, portapapeles, WhatsApp, MFA e invitación/recuperación:** controles implementados, pendientes de prueba integral con datos aislados y dispositivos físicos.
6. **Safari, iPhone, Android, iPad y TPV físicos:** no disponibles; la emulación Chromium no acredita estos dispositivos.
7. **Renovación documental anual y firmas/PDF finales desde interfaz:** todavía pendientes. Las 14 nuevas pruebas documentales validan permisos y transacciones, no generación y descarga Cloud completas.
8. **Seguridad final y publicación:** revisar escenarios completos y obtener validación del propietario antes de publicar.

## Configuración y recuperación

La primera invitación de encargada está reservada al propietario autenticado del portal laboral mediante una operación de servidor. No hay registro público. Tras aceptar el correo, se crea una contraseña segura y se pueden cambiar los PIN y activar MFA.

Cloud ofrece copias diarias de base de datos con retención aproximada de 14 días. No se ha inspeccionado el inventario de copias ni verificado una restauración o cobertura concreta del plan. Las copias de base no incluyen los archivos almacenados. Una restauración de la base original es destructiva para los datos posteriores y puede desalinear código y esquema; debe validarse y preservar una exportación antes. Las exportaciones de catálogo e histórico no son una copia integral de seguridad.

No se han contratado servicios de pago. El almacenamiento, autenticación y ejecución consumen el plan de Cloud existente; no se garantiza coste cero.

**Estado final: conectado y parcialmente verificado; no declarar todavía terminado ni listo para producción.**