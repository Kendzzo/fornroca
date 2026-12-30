# Portal de trabajadores: revisión 30/12/2026
Base congelada: `62911fe001eedd2ef8586ab50d0031ad16dda1ac` (incluye la versión publicada de Comandas).
## Alcance del candidato
- Espacio personal con contrato, documentos, vacaciones (calendario separado existente) y administración cuando el rol autenticado lo permite.
- Resumen documental distingue acciones del trabajador, revisión empresarial y estado no comprobado; no confunde falta de solicitudes o error con cumplimiento.
- Administración por secciones y recuentos de contratos verificables; no expone DNI en listados generales; conserva búsqueda y fichas, alta/baja, archivos, histórico e invitaciones de compras. Una baja requiere confirmación en interfaz.
- Firma: visor reseteado al cambiar documento y habilitación de confirmación solo tras renderizar todas las páginas. Renderizado no demuestra lectura humana ni consentimiento por sí solo.
- Acceso: se conserva DNI + código de nacimiento existente, con comprobación explícita de sesión y ficha activa. No se modifican credenciales ni roles, no se crea usuario real en pruebas.
- Contrato: URL privada de cinco minutos, manejo de fallos y reintento sin mostrar el documento anterior.
- Se conserva el backend, los documentos legales y las versiones históricas; no se tocan las rutas ni datos de Comandas, Pedidos o web pública.
## Pendientes antes de publicación
- Probar flujos completos de acceso, revocación, firma, subida, validación, descarga, renovación y separación de trabajadores con usuarios ficticios en un entorno de Supabase privado y aislado. No usar la base de producción para firmar ni generar expedientes ficticios.
- Verificar políticas RLS y autorización médica de la instalación efectiva de Lovable Cloud. La configuración de código no demuestra políticas desplegadas.
- DNI + fecha de nacimiento son datos personales, no un secreto fuerte. Debe decidirse un factor de acceso adicional, especialmente para administración, antes de certificar seguridad de contratos y documentos laborales. No cambiar el mecanismo sin acordarlo.
- El calendario de vacaciones sigue siendo una aplicación separada. No se finge una integración de datos ni acceso compartido.
- Revisar la interfaz de la versión candidata antes de fusionar a main, que desencadena el despliegue existente de GitHub Pages.
