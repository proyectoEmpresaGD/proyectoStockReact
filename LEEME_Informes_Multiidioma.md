# Stock+ — Informes multidioma (entrega 1, Excel de análisis de clientes)

## Alcance real
Selector independiente del idioma de interfaz (ES/EN), disponible únicamente para el Excel de análisis de clientes. Se utiliza el idioma de la aplicación como valor inicial, sin cambiarlo. Se traducen encabezados, nombres de hojas, estados, origen de cartera, notas, avisos, resumen, ayuda y gráfico. Se conservan nombres propios, referencias, números, fechas y formato de celdas. Los documentos en español mantienen el comportamiento anterior. Se rechazan peticiones de idioma no admitidas para exportaciones comerciales. No se modifican consultas SQL, filtros de cartera ni reglas de H/HH.

## Instalación
Este ZIP incluye la entrega anterior de permisos comerciales, porque el proyecto adjunto no la incorporaba. Hacer copia de seguridad; extraer en la raíz del proyecto, fusionando carpetas y sustituyendo los archivos indicados. Reiniciar backend y recompilar frontend. No se requieren cambios SQL, configuración ni dependencias. Si has modificado manualmente estos archivos después del ZIP de origen, comparar y fusionar antes de sustituir.

## Validación
144/144 pruebas Node seleccionadas (servicios con DB, Express y serializador de Excel simulados; no se ha generado un XLSX real con xlsx-js-style). Sintaxis JS/JSX mediante Node y TypeScript; prebuild, imports y locks superados. El archivo de logo necesario para la prueba PDF se restauró desde el ZIP de origen en el entorno de pruebas; no se incluye en el parche. Build y lint bloqueados por falta de Vite/ESLint. No se ha accedido a Neon ni a producción.

## Pendientes
PDF de clientes, Excel/PDF territoriales y de artículos, Excel/PDF de Contabilidad y Dirección. Se conservan en español; no se presenta una traducción parcial como completa. Validación con el paquete real de Excel, navegador y datos reales pendiente. Entrega parcial, no certificación integral.

## Reversión
Restaurar los archivos de la copia previa a esta instalación. Eliminar únicamente archivos nuevos que no existieran antes. Si ya tenías la actualización de permisos, puedes restaurar solo los archivos de idioma y sus consumidores (ver manifiesto y lista de cambios).
