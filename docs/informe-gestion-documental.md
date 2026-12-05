# Informe técnico — Gestión documental laboral FornRoca

## Estado real de entrega

**Implementado y conectado; no certificado todavía como listo para producción.** Se ha comprobado la lectura y personalización real, pero no se ha ejecutado una firma legal ni una aportación ficticia en la base de producción. La base compartida tiene un trabajador activo y ningún certificado ni firma. No se ha firmado en nombre de Raúl ni se han incorporado identidades ficticias.

## Funcionalidades implementadas

- Cuatro categorías principales: videovigilancia, movilidad, declaración médica anual y certificado alimentario.
- Vista previa personalizada en servidor, con identidad procedente del trabajador autenticado y fecha de firma todavía vacía.
- Lectura integrada de las dos páginas del PDF, firma manuscrita reutilizada, casilla expresa no premarcada y confirmación definitiva.
- Generación del PDF firmado, consolidación de campos, huella SHA-256 y descarga privada con comprobación de integridad.
- Operaciones de firma identificadas de forma única, fecha de confirmación en servidor, copia de identidad y configuración corporativa, auditoría y cambio de estado transaccionales.
- Reconocimiento médico bilingüe: ninguna opción preseleccionada, elección excluyente, X en ambas páginas, histórico de nuevas declaraciones y negativa firmada computada como completa.
- Certificado aportado por el trabajador, selección de PDF/JPG/PNG o cámara, vista previa, confirmación, revisión, rechazo con motivo y nueva aportación con historial.
- Validación de contenido real del archivo, tamaño, resolución de imagen y estructura PDF; rechazo de contenido activo identificado. La legibilidad humana y la correspondencia de identidad requieren revisión empresarial.
- Configuración corporativa editable y conservación de datos históricos firmados. El domicilio corregido se usa en nuevos documentos generados; los PDF corporativos originales se preservan literalmente, incluida la grafía que contienen.
- Panel master con filtros de trabajador, establecimiento, tipo, estado, ejercicio y fecha; versiones de plantillas, decisiones médicas, descargas individuales y revisión de certificados.
- Manual existente conservado como documento común de consulta; contratos y archivos individuales conservados.

## Reutilización y archivos principales

Se reutilizan el acceso `portal-login`, trabajadores, roles, tablas `signatures`, `worker_files`, `portal_documents`, almacenamiento privado, componentes de interfaz, `InfoHint`, `ContractView` y `SignaturePad`.

Archivos añadidos o modificados:

- `src/components/portal/DocumentsView.tsx`
- `src/components/portal/DocumentSignForm.tsx`
- `src/components/portal/CertificateUpload.tsx`
- `src/components/portal/PdfReader.tsx`
- `src/components/portal/DocumentAdmin.tsx`
- `src/components/portal/SignaturePad.tsx`
- `src/components/portal/AdminPanel.tsx`
- `src/pages/Treballadors.tsx`
- `src/portal/management.ts`
- `supabase/functions/portal-documents/index.ts`
- `supabase/functions/_shared/document-pdf.ts`
- `supabase/functions/_shared/document-validation.ts`
- `src/test/document-management.test.ts`, `src/test/setup.ts`, `vitest.config.ts`, `tsconfig.app.json`
- Dependencias gratuitas, migraciones, `roadmap.md`, `AGENTS.md` y este informe.

## Cambios en la base

Migraciones controladas 0003–0008:

- Configuración única `corporate_settings`.
- Versiones `document_templates`, solicitudes `document_requests` y operaciones `document_operations`.
- Avisos privados `portal_notifications`, auditoría `signature_audit` y autorización médica `medical_authorizations`.
- Campos adicionales en firmas para PDF final, hashes, declaración, método de acceso, versión y datos congelados.
- Campos de revisión, rechazo, sustitución, tipo real, tamaño y hash en `worker_files`.
- Establecimiento, aplicabilidad de certificado y excepción de vigilancia obligatoria en trabajadores.
- Índices de acceso y prevención de duplicados por operación, archivo y ejercicio médico.
- Funciones transaccionales de confirmación de firma, registro y revisión de certificado, publicación de plantilla y asignación documental.

No se ha eliminado ni sobrescrito información histórica. Revertir la funcionalidad debe hacerse con una migración posterior y conservar estas tablas y archivos; no se proporciona una reversión destructiva.

## Seguridad implementada

- Validación de sesión en servidor y recuperación de identidad desde el registro autorizado.
- RLS y permisos explícitos; trabajadores leen sus propios registros.
- Firmas y auditoría bloqueadas frente a actualización y borrado ordinarios mediante disparadores.
- Las nuevas firmas y certificados no pueden registrarse directamente desde el cliente.
- Custodia `vault` inaccesible por las políticas ordinarias de escritura; descargas autorizadas mediante URL temporal de cinco minutos.
- Firma corporativa y logo documental en almacenamiento privado; recursos corporativos versionados.
- Autorización médica separada para el master actual. La descarga médica por otro administrador requiere autorización explícita.
- No se solicita información clínica ni motivo de negativa. Los avisos no contienen decisiones médicas.
- Sin registro técnico de DNI, contenido documental, firmas ni secretos en la nueva función.

El acceso DNI + fecha se mantiene por petición expresa. **No equivale a autenticación fuerte ni permite afirmar que esta firma sea avanzada o cualificada.** Se recomienda revisar el riesgo y las necesidades probatorias antes de producción.

## Automatizaciones

- Alta/reactivación: asignación inmediata mediante disparador.
- Trabajadores activos actuales: creación idempotente de solicitudes faltantes.
- Calendario interno `fornroca-document-calendar`: una ejecución diaria a las 05:00 UTC; máximo 24 horas para detectar un cambio anual. La consulta al entrar también sincroniza las solicitudes.
- Renovación médica por ejercicio y fecha configurables; histórico independiente y prevención de duplicados.
- Recordatorios privados con intervalo configurable, solo para trabajadores activos y solicitudes pendientes.

Los avisos son internos del portal: no se ha añadido correo, SMS ni notificación push.

## Mapeo real de los PDF adjuntos

Ambos PDF tienen dos páginas A4 de 595,2756 × 841,8898 puntos y exactamente seis campos AcroForm:

| Campo | Uso |
|---|---|
| trabajador_nombre_1 | Nombre completo, primera versión lingüística |
| trabajador_nombre_2 | Nombre completo, segunda versión lingüística |
| trabajador_dni_1 | DNI/NIE, primera versión |
| trabajador_dni_2 | DNI/NIE, segunda versión |
| fecha_firma_1 | Fecha y hora efectiva, primera versión |
| fecha_firma_2 | Fecha y hora efectiva, segunda versión |

La firma manuscrita no es AcroForm: se añade por coordenadas verificadas, con origen inferior izquierdo:

- Videovigilancia página 1: x=304, y=124, ancho=235, alto=24.
- Videovigilancia página 2: x=304, y=87, ancho=235, alto=24.
- Movilidad páginas 1 y 2: x=304, y=96, ancho=235, alto=58.

Se conserva la proporción del PNG dentro del espacio. Los campos de fecha permanecen vacíos hasta la confirmación. Los PDF maestros originales, el logo, firma empresarial y cláusulas no se reescriben.

Hashes de los originales:

- Videovigilancia: `97ebc3569240c14569d87fa4b1373a702ef7e0e2a12458b5da0bb68d041e10be`.
- Movilidad: `5d0d7158a6daa885d94baab883061821a38d479972189d439a63e192a25d2e99`.

## Pruebas realmente ejecutadas

**21 pruebas automatizadas superadas**: 17 nuevas y 4 de regresión.

Comprueban estados de certificados, negativa médica completada, ejercicio actual, aplicabilidad alimentaria, horario de verano/invierno Madrid, rechazo de firma transparente, firma dibujada, formato real, límite de tamaño, PDF válido, seis campos, personalización en ambas páginas, fecha previa vacía, consolidación y hashes repetibles, documentos médicos separados por elección y ejercicio.

**PDF originales, pruebas locales:** se generaron copias únicamente en `/tmp`, con identidad de prueba no incorporada a producción. Se verificó la identidad, hora y contenido jurídico de cada idioma mediante extracción de texto y se revisaron imágenes renderizadas. Videovigilancia y movilidad conservan íntegramente las cláusulas; se comprobaron la X médica, logo, firma empresarial y posiciones de la firma de prueba.

**Navegador real autenticado:** acceso al menú y documentos; videovigilancia personalizada y segunda página; elección médica sin preselección, exclusión de opciones y vista previa; confirmación bloqueada sin firma; dibujar y borrar con ratón sin confirmar; nota de certificado; panel con cuatro solicitudes reales y configuración corporativa; escritorio y emulación móvil 390 × 844, sin desbordamiento horizontal ni errores de ejecución en esos recorridos.

**Compilación:** último registro comprobado `build OK`.

**Calendario:** programación existente y activa comprobada. No se ha simulado el salto de año en la base de producción ni comprobado su primera ejecución futura.

## Incidencias corregidas

- Lectura PNG requería `Buffer`, no un `Uint8Array` simple: corregido y probado.
- Resolución de imports Deno en las pruebas TypeScript: corregida mediante aliases.
- Posición de firma de videovigilancia: ajustada para quedar por encima de la línea original y bajo la etiqueta.
- Recursos de logo/firma médica: extraídos del PDF maestro y verificados visualmente.
- Una revisión antigua ya no puede sustituir el estado del certificado más reciente.
- Permisos anónimos de funciones auxiliares restringidos; los permisos autenticados necesarios para RLS se mantienen.

## Pendientes y límites de preparación para producción

Actualización del 05/12/2026: se añadieron y superaron **14 pruebas SQL en PostgreSQL local aislado** de asignación, aislamiento entre trabajadores, acceso médico, firma NO/cambio de decisión, finalización concurrente e idempotente, firma caducada, inmutabilidad, registro/revisión/sustitución de certificados y bloqueo de archivos vault. Esto reduce los pendientes de permisos y transacciones, pero no acredita escrituras desde interfaz ni generación/descarga completas en Cloud. El conjunto actual de documentos y pedidos suma 57 pruebas aprobadas.

1. **Pruebas integrales con escritura** en un entorno aislado: confirmar firma, descargarla desde interfaz, reintentar/doble clic, cambiar decisión, subir PDF/foto, aprobar, rechazar y sustituir. No ejecutadas en producción para cumplir la prohibición de documentos ficticios.
2. **Pruebas entre dos trabajadores y administradores con/sin autorización médica**: la configuración está implementada, pero no se han ejercitado accesos horizontales con dos sesiones reales.
3. **Dispositivos físicos** iPhone, Android e iPad y Safari: no disponibles en el entorno de prueba; la emulación Chromium no acredita compatibilidad física.
4. **Renovación y recordatorios**: ejecutar pruebas aisladas de fecha anual, nueva incorporación, baja y reloj de calendario.
5. **Exportación documental por lotes**: no implementada; sí descargas individuales autorizadas.
6. **Gestión de autorizaciones médicas adicionales**: existe restricción y autorización inicial del master, pero no una pantalla para delegarlas a otros administradores.
7. **Conservación**: valor configurable registrado, sin borrado automático. Plazos, suspensión de borrado y procedimiento de eliminación deben validarse jurídicamente antes de activarlos.
8. **Validación de certificados**: no se hace OCR, antivirus externo ni certificación automática de legibilidad/identidad; la revisión humana sigue siendo necesaria. HEIC no aceptado; convertir a JPG.
9. **Firma electrónica**: manuscrita simple con evidencias internas, sin sello de tiempo externo, certificado de firma ni acreditación avanzada/cualificada. El hash no es la única defensa, pero tampoco constituye prueba independiente de fecha.
10. **Revisión jurídica y de seguridad final**: necesaria para valorar autenticación DNI/fecha, representación autorizada, uso probatorio, conservación y excepciones médicas.

## Costes

No se han contratado servicios de pago ni añadido dependencias con cuotas. Lovable Cloud consume almacenamiento y ejecución según el plan existente; el calendario corre una vez al día. No se puede garantizar coste cero de infraestructura.
