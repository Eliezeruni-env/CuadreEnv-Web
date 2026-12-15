# DESCRIPCIÓN INTEGRAL DEL PROYECTO CUADRE-ENV

> **Descripción de producto y arquitectura de referencia**  
> *Alcance verificable en este repositorio:* frontend web Angular. La API y USM son proyectos externos.

---

## 1. VISIÓN GENERAL DEL PROYECTO

**CuadreEnv** es un proyecto de gestión empresarial para comercios y empresas de servicios. La aplicación web reúne flujos de punto de venta, caja, ventas e inventario. Las capacidades, rendimiento y cumplimiento descritos aquí son objetivos de producto; deben validarse contra el código y los despliegues correspondientes antes de ofrecerse como garantías. La facturación electrónica DGII (e-CF) todavía no está implementada ni certificada.

### Pilares Fundamentales:
1. **Control de efectivo:** Flujos de apertura, movimientos y cierre de caja orientados a mejorar la trazabilidad.
2. **Operación comercial:** Soporte de flujos de ventas, inventario y múltiples ubicaciones, sujeto a las capacidades disponibles en cada despliegue.
3. **Aislamiento por empresa:** Requisito de seguridad que debe validarse en la API con pruebas; el frontend por sí solo no garantiza el aislamiento.
4. **Resiliencia operativa:** Cualquier modo sin conexión o sincronización diferida requiere validación específica; no se promete facturación offline.

---

## 2. Aislamiento por empresa: requisito pendiente de verificación

El backend no está incluido en este repositorio, por lo que aquí no se puede confirmar cómo se deriva el tenant autenticado, qué consultas aplican filtros ni cómo se prueban los permisos. Antes de declarar aislamiento entre empresas como garantía, hay que revisar el código de la API y probar lecturas y escrituras cruzadas entre tenants. El particionado o borrado de datos del navegador no sustituye la autorización del servidor.

---

## 3. ARQUITECTURA TÉCNICA DEL ECOSISTEMA

```
┌─────────────────────────────────────────────────────────────────────────┐
│          USM / SUSCRIPCIONES (proyecto externo; estado por validar)      │
│       Administración de empresas y planes: flujo de referencia           │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Aprovisionamiento previsto; validar
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│          API DE NEGOCIO (proyecto externo; tecnología por confirmar)    │
│  - Reglas, autenticación, persistencia y controles por verificar       │
│  - Facturación electrónica DGII: no implementada ni certificada        │
└────────────────────────────────────▲────────────────────────────────────┘
                                     │ HTTPS REST / JSON
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                   CUADRE-ENV FRONTEND WEB / PWA (Angular)               │
│  - Angular 21 (versión indicada por las dependencias del frontend)      │
│  - CoreUI, Bootstrap y estilos propios                                 │
│  - Interfaz web para desktop, tablet y POS                              │
│  - Flujos de productos, ventas, inventario y caja                       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 4. MODELO DE ROLES Y OPERACIÓN MULTICAJA

El diseño contempla roles y operación multicaja; el alcance disponible debe confirmarse en el despliegue y en la API:
1. **Administrador / Dueño:**
   - Visión completa de la empresa: compras, inventario, reportes consolidados, auditoría de cajas de todos los empleados y configuración fiscal.
2. **Supervisor:**
   - Autorización de aperturas/cierres con descuadre, anulación de facturas, creación de productos y ajuste de inventario.
3. **Cajero / Vendedor:**
   - Acceso enfocado en el Punto de Venta y su caja registradora individual.
   - Cada cajero abre su propio turno con su fondo de efectivo. Dos o más cajeros pueden cobrar simultáneamente en terminales distintas sin que sus gavetas ni balances se mezclen.

---

## 5. Alcance visible y validación funcional

El frontend contiene rutas y pantallas para operaciones como ventas, caja, productos, inventario, compras, clientes y facturación. La existencia de una ruta no demuestra que todo el flujo esté terminado, probado en producción o respaldado por la API.

- La facturación electrónica DGII e-CF no está implementada ni certificada.
- El aislamiento multi-tenant, la integridad de las operaciones y la seguridad de los datos deben comprobarse en el backend y mediante pruebas.
- Las afirmaciones de rendimiento, funcionamiento offline y cumplimiento fiscal requieren evidencia de pruebas y validación antes de publicarse como capacidades disponibles.

