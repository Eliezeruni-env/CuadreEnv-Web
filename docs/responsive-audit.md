# Auditoría responsive (resumen inicial)

Generado automáticamente: listado de patrones que pueden causar problemas responsive.

## Seguimiento

- Catálogo de productos: en pantallas menores a `md` se presentan tarjetas con las acciones disponibles según permisos; en desktop se conserva la tabla. Falta validar visualmente con dispositivos reales.
- Clientes: se añadió una lista de tarjetas para móvil con contacto y acciones permitidas; desktop conserva la tabla.
- Compras: se añadió una tarjeta por orden en móvil con detalle, recepción, pago y eliminación; desktop conserva la tabla y el detalle expandible.
- Cobro de cuentas por cobrar: el modal ocupa el alto disponible en móvil, apila los importes y adapta las acciones del pie.
- Los hallazgos restantes de esta auditoría siguen pendientes y deben verificarse contra las rutas actuales del repositorio.

Prioridad - arreglos rápidos recomendados:

- Reemplazar anchos inline en tablas/acciones (`style="width: 120px"`) por clases utilitarias o `.action-cell` y ocultar/colapsar en móvil.
- Evitar `style="width: 18rem;"` en `c-card` (usa clases utilitarias o max-width en %).
- Revisar `white-space: nowrap` en `section-nav` para permitir wrapping o overflow-x con scroll controlado.

Archivos con hallazgos (ejemplos):

- `src/features/products/components/products/products.component.scss`: el listado móvil se muestra como tarjetas; revisar desbordamiento en filtros y modales.
- `src/app/views/base/cards/cards.component.html`: uso de `style="width: 18rem;"` en múltiples tarjetas.
- `src/layout/default-layout/default-header/default-header.component.html`: uso de `style="min-width: 220px;"` en dropdowns.
- `src/features/*/*.html` (varios): columnas con anchos fijos en tablas; validar el desplazamiento horizontal y el acceso a acciones en móvil.
- `src/features/cuadreEnv/components/section-nav/section-nav.component.scss`: usa `white-space: nowrap` con scroll horizontal en mobile; revisar UX.

Siguiente paso sugerido:

1. Validar visualmente el catálogo de productos en móvil y escritorio.
2. Validar visualmente productos, clientes, compras y cobros en teléfonos y tabletas reales.
3. Revisar proveedores, formularios de compra y otros flujos con tablas anchas; no asumir que el desplazamiento horizontal es suficiente.
