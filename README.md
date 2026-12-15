# CuadreEnv Web

Frontend web de CuadreEnv para operaciones comerciales, construido con Angular 21, TypeScript, CoreUI, Bootstrap y RxJS. El código de esta aplicación organiza pantallas y flujos para punto de venta, ventas, caja, productos, inventario, compras, clientes, pagos y reportes.

## Alcance y estado

Este repositorio contiene el frontend Angular. La API de negocio y la plataforma de administración de suscripciones se mantienen fuera de este repositorio; sus tecnologías, despliegues y controles deben confirmarse en sus propios proyectos.

La presencia de pantallas de facturación o reportes no significa que la facturación electrónica DGII esté implementada o certificada. CuadreEnv todavía no ofrece facturación electrónica.

## Requisitos

- Node.js `^20.19.0 || ^22.12.0 || ^24.0.0`
- npm `>=10`

## Desarrollo

```bash
npm ci
npm run dev
```

La aplicación de desarrollo estará disponible en `http://localhost:4200`. La URL de la API se configura en `src/environments/`; el entorno de desarrollo permite seleccionar la API local con `?api=local`.

## Validación

```bash
npm test
npm run build
```

El build de producción genera sus archivos en `dist/cloudflare`.

## Documentación

- [Arquitectura de referencia](docs/ARQUITECTURA_SISTEMA_ARBOL.md)
- [Descripción del proyecto](docs/DESCRIPCION_PROYECTO_CUADRE_ENV.md)
- [Documentación del sistema](docs/DOCUMENTACION_SISTEMA_CUADRE_ENV.md)
- [Referencia de integración de API](docs/README_API.md)

Las guías de API y arquitectura incluyen contexto de servicios externos y deben cotejarse con sus repositorios y despliegues antes de usarse como contratos o garantías.
