# Stock+ — Duración de sesiones y renovación automática

## Cambios
- Acceso: 1h → 8h tanto en login como en renovación.
- Refresh: 7 días → 14 días al emitir o rotar; ventana de rotación 24h → 48h.
- Renovación anticipada: 5 → 15 minutos. Timeout: 12 → 25 segundos.
- El login sin refresh elimina el refresh anterior; las respuestas obsoletas de renovación no cambian el estado de una sesión posterior si cambió el token o el refresh.
- Se conserva una sesión por usuario, revocación en servidor, comprobación de permisos y firma JWT. No cambia el esquema ni las dependencias.

## Instalación
Aplicar sobre la versión acumulada hasta 06E y las mejoras posteriores de Ferias. Copiar server/, src/ y tests/ a la raíz del proyecto. Reiniciar backend y recompilar frontend (`npm run build` en la raíz); publicar ambos si corresponde. No ejecutar SQL ni cambiar secretos. Los JWT emitidos previamente mantienen su fecha original: el acceso se amplía al renovar o iniciar sesión; el refresh nuevo se emite al iniciar sesión o al rotar cerca de su caducidad. Para aplicar ambos plazos inmediatamente, iniciar sesión una vez después de desplegar.

## Validación
43/43 pruebas seleccionadas de autenticación y fase 6D, con dobles de prueba y verificaciones estructurales. Sintaxis Node de los dos archivos de producción: PASS. No se ejecutó compilación Vite, navegador, conexiones reales ni pruebas de producción. No se verificó la causa concreta de las quejas. El token de acceso más largo amplía su ventana de exposición si se roba; el servidor sigue verificando la sesión vigente. Un login en otro dispositivo invalida la sesión anterior. Se mantiene la rotación condicional; una respuesta perdida tras rotación exitosa aún puede exigir identificación. La renovación depende de conexión y credenciales válidas. Pendiente política multidispositivo, diagnóstico de producción y migración de tokens a cookies seguras.

## Reversión
Restaurar los dos archivos de producción anteriores y recompilar/reiniciar. Los tokens ya emitidos conservan su expiración salvo revocación explícita. No cambiar claves para revertir sin planificar el impacto.
