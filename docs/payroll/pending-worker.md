# Preparación de fichas sin fecha de nacimiento

La ficha pendiente es un trabajador identificado por nombre y DNI/NIE validado, con `active=false`, `is_master=false`, `user_id=NULL` y `birth_code='PENDING'`. No representa una fecha de nacimiento ni una baja laboral. El login rechaza cualquier código que no sean seis cifras y cualquier ficha inactiva. No se crea usuario autenticado hasta el primer login legítimo.

Administración puede asociar documentos y nóminas al mismo UUID. La activación requiere una fecha de nacimiento real, válida y comprobada, confirmación y actualización condicional de la ficha pendiente (sin cambiar UUID ni documentos). No utilizar una fecha inventada ni conceder permisos administrativos. Las nóminas conservan los permisos y almacenamiento privados existentes. No se modifican las reservas históricas ni el calendario.
