# Vacaciones integradas — candidato de revisión

La nueva pantalla utiliza la misma sesión de /treballadors (DNI + fecha de nacimiento). No transmite DNI, fecha de nacimiento ni tokens a la aplicación antigua. No crea una cuenta nueva. La encargada tiene una delegación exclusiva de vacaciones por UUID de trabajador (`vacation_settings.manager_worker_id`), nunca por nombre ni por credenciales compartidas. El propietario conserva su administración existente; la encargada no recibe dicho rol. En el área personal, solo la encargada activa verá «Administrar vacaciones» tras confirmar el permiso en el servidor; puede volver a solicitar sus propios días normalmente. El permiso cubre únicamente las RPC de vacaciones, se revoca al retirar el UUID o desactivar la ficha y no afecta a contratos ni nóminas. Configurar el UUID de la encargada con una coincidencia de identidad verificada en la BD privada al realizar el corte, no en GitHub. No activar ni asignar el permiso antes de recuperar el histórico y validar la migración.

- 31 días naturales: 15 consecutivos solicitados y aprobados expresamente; 16 consecutivos asignados por la empresa. Nunca se cuentan dos veces días solapados del mismo trabajador.
- La ventana de trabajador es del 1 de enero al último día de febrero, inclusive, según Europe/Madrid. Después solo Administración. No se admiten periodos que terminen en otro año.
- Una petición pendiente reserva sus fechas, pero no se presenta como vacaciones confirmadas. La encargada aprueba, cambia o rechaza. Si falla un cambio, la reserva anterior permanece íntegra (operación transaccional). Las solicitudes concurrentes se serializan por año, y una versión evita aprobar una petición que cambió.
- Los otros empleados se representan por rangos ocupados, no nombres ni identificadores. Administración ve nombres y centros; cada cambio queda auditado.
- El modo de solape de los días de empresa es explícito: `choice_only` = solo exclusión global de 15 días elegidos, y siempre exclusión entre días elegidos y asignados de la misma persona; `all_vacations` = exclusión global también de días asignados. No activar hasta confirmar el modo.
- El código SQL crea tablas privadas y RPCs restringidas, sin acceso directo por los navegadores. Se instala con `enabled=false` por defecto. No aplicar directamente a producción a través de Lovable query_database: el proyecto utiliza migraciones registradas. 

## Migración y corte sin pérdida

La aplicación histórica (Forn Roca Vacations, proyecto Lovable aca1f0c5-a54d-40b0-bfb0-325c04b8d5a8) tiene su propia BD y credenciales. Mantenerla como fuente oficial hasta el corte. No generar reservas nuevas en la demo. Instalar el esquema en una copia aislada de la BD del portal; probar.

1. Obtener snapshot autorizado de trabajadores / reservas / días empresa / bloqueos e histórico de la BD antigua mediante canal privado. No llevar los datos a un repositorio público, usar un proceso servidor-a-servidor.
2. Enlazar empleados al ID del portal por DNI normalizado en el servidor; retener coincidencias ambiguas o ausentes. Nunca adivinar por nombre. Validar todas las reservas, duplicidades, fechas, y 16 días consecutivos. Conservar días históricos de empresa no consecutivos o excepciones en archivo restringido, sin alterarlos ni convertirlos artificialmente a nuevas asignaciones. Los registros históricos se conservan; las solicitudes vigentes sin evidencia de aprobación de encargada se mantienen pendientes de aprobación explícita. No borrar archivos, personas ni reservas.
3. Preparar conteos y hashes no personales, conciliación por año y excepciones. En el corte impedir nuevas escrituras del calendario viejo y volver a tomar snapshot. Si falla, desactivar nuevo y reabrir el antiguo, sin pérdida.
4. Activar el nuevo sistema solo tras verificar datos migrados, modo de solape confirmado, RLS/roles y pruebas de acceso con usuarios ficticios. El enlace anterior queda como contingencia mientras `enabled=false`; cuando se active, la pantalla del portal no pide otra identificación.
5. Mantener el legado en solo lectura para históricos y recuperación. No modificar Comandas, nóminas, contratos ni documentos.

La demo privada usa únicamente datos sintéticos. Ningún código candidato ni migración se ha publicado a producción.
