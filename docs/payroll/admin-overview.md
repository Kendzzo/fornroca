# Panel administrativo: estado general de plantilla

Vista de solo lectura, exclusiva de Administración, usando las mismas políticas de acceso existentes. No añade permisos ni datos a ninguna ficha. Muestra una fila por trabajador actual; excluye Master y bajas, incluye prealtas claramente señaladas. Los datos se recargan desde las tablas/RPC existentes. No presenta DNI, fechas de nacimiento, salarios, firmas ni archivos.

- Verde: contrato archivado (no certifica firma externa), firma de solicitud vigente con PDF y hash enlazados, certificado vigente validado, vacaciones aprobadas/asignadas o nómina del último periodo publicado.
- Rojo: falta acción del trabajador; ámbar: tarea administrativa, incluidas vacaciones elegidas pendientes de aprobación.
- Gris: consulta/no requerido o estado sin comprobar. Una ausencia de registro, error de consulta, versión obsoleta o calendario desactivado jamás se representa como firmado ni como vacaciones no elegidas.
- El manual común es de lectura personalizada, no un nuevo flujo de firma. Una firma histórica no prueba la lectura de la versión actual. La columna lo distingue.
- Filtros de tareas, búsqueda por nombre, actualización, tabla desplazable con primera columna fijada. No modifica las demás pantallas, archivos, vacaciones ni estados.
Pruebas sintéticas: no usar datos de empleados para vista previa ni hacer login como empleado.
