# CUADRE-ENV: VISIÓN DE PRODUCTO Y REFERENCIA FUNCIONAL

> **Documento de visión de producto y referencia funcional.**  
> Las capacidades descritas no representan por sí solas funcionalidades verificadas o disponibles en producción. Este repositorio contiene el frontend Angular; API y USM son proyectos externos. La facturación electrónica DGII e-CF no está implementada ni certificada.

---

## ÍNDICE GENERAL

1. [Resumen Ejecutivo y Propósito del Sistema](#1-resumen-ejecutivo-y-propósito-del-sistema)
2. [Arquitectura Tecnológica del Ecosistema](#2-arquitectura-tecnológica-del-ecosistema)
3. [Filosofía de Diseño, Estilo y Experiencia de Usuario (UI/UX)](#3-filosofía-de-diseño-estilo-y-experiencia-de-usuario-uiux)
4. [Desglose Exhaustivo de Módulos y Funcionalidades](#4-desglose-exhaustivo-de-módulos-y-funcionalidades)
   - 4.1. Módulo de Cuadre de Caja y Control de Efectivo (Núcleo)
   - 4.2. Módulo de Punto de Venta (POS) y Facturación
   - 4.3. Módulo de Gestión de Inventario y Almacenes (WMS)
   - 4.4. Módulo de Compras, Órdenes y Proveedores
   - 4.5. Módulo de Cuentas por Cobrar y Gestión de Clientes (CRM)
   - 4.6. Módulo de Servicios y Catálogos Especializados
   - 4.7. Módulo de Analítica, Reportes Ejecutivos y Métricas en Tiempo Real
   - 4.8. Módulo de Bandeja de Aprobaciones y Flujos de Autorización
   - 4.9. Módulo de Seguridad, Roles y Matriz de Permisos (RBAC Granular)
   - 4.10. Módulo de Configuración Empresarial, Impuestos y Cumplimiento
   - 4.11. Plataforma Central USM (SaaS & Tenant Orchestration)
5. [Beneficios Operativos y Organizacionales para la Empresa](#5-beneficios-operativos-y-organizacionales-para-la-empresa)
6. [Beneficios Económicos y Modelo de Alquiler Accesible (SaaS)](#6-beneficios-económicos-y-modelo-de-alquiler-accesible-saas)
7. [Por qué CuadreEnv Salva y Potencia a las Empresas](#7-por-qué-cuadreenv-salva-y-potencia-a-las-empresas)
8. [Impacto B2B: Cómo este Sistema Transforma a la Comunidad Empresarial](#8-impacto-b2b-cómo-este-sistema-transforma-a-la-comunidad-empresarial)
9. [Conclusiones y Proyección a Futuro](#9-conclusiones-y-proyección-a-futuro)

---

## 1. RESUMEN EJECUTIVO Y PROPÓSITO DEL SISTEMA

### 1.1. ¿Qué es CuadreEnv?
**CuadreEnv** busca ayudar a comercios y empresas de servicios a gestionar ventas, caja e inventario. Este documento describe una visión funcional y comercial, no evidencia de resultados ni una lista de capacidades disponibles.

Tradicionalmente, las micro, pequeñas y medianas empresas (PyMEs), así como las cadenas en crecimiento, se enfrentan a un dilema destructivo:
1. **Sistemas rudimentarios o cuadernos/Excel:** Propensos al robo hormiga, errores humanos en el vuelto, stock desfasado y falta total de trazabilidad fiscal.
2. **ERPs tradicionales gigantes (SAP, Oracle, Odoo sin optimizar):** Extremadamente costosos (miles de dólares en implementación y licencias), complejos, lentos de operar y con interfaces hostiles que requieren meses de capacitación para un cajero.

**CuadreEnv nace para romper esa brecha:** ofrece la solidez, seguridad transaccional, auditoría y rigor matemático de un ERP corporativo, pero empaquetado en una interfaz rápida, intuitiva, moderna y accesible bajo un modelo de alquiler mensual (SaaS) hipercompetitivo.

### 1.2. Misión y Propósito Central
- **Mejorar el control de efectivo:** Facilitar el registro de turnos, cobros y movimientos de caja.
- **Unificar la operación comercial:** Conectar en un solo clic ventas, inventario multialmacén, compras, facturación fiscal, cuentas por cobrar y comisiones.
- **Democratizar la alta tecnología de gestión:** Permitir que cualquier negocio —desde una tienda de retail, ferretería, farmacia, supermercado o distribuidora, hasta una empresa de servicios profesionales— pueda operar con estándares de multinacional sin incurrir en costos prohibitivos.
- **Aislamiento por empresa:** Requisito que debe verificarse en el backend con pruebas de autorización y separación de datos antes de presentarlo como garantía.

---

## 2. ARQUITECTURA TECNOLÓGICA DEL ECOSISTEMA

El siguiente diagrama es una referencia conceptual, no una confirmación de la arquitectura desplegada ni de sus niveles de disponibilidad, rendimiento o tolerancia a fallos. La API y USM deben validarse en sus repositorios y entornos correspondientes:

```
                  ┌─────────────────────────────────────────────────────────┐
                  │                 CLIENTES & TERMINALES                   │
                  │   Navegadores Web / Tablets / POS Touch / Móviles       │
                  └────────────┬──────────────────────────────┬─────────────┘
                               │                              │
                    Angular 21 Web                   React Admin USM
                    (Operación de Empresa)          (Master Admin SaaS)
                               │                              │
                               ▼                              ▼
                 ┌───────────────────────────┐  ┌───────────────────────────┐
                 │   Reverse Proxy / Gateway │  │   Express API (USM Core)  │
                 │   Nginx / IIS Express     │  │   Tenant & License Engine │
                 └─────────────┬─────────────┘  └─────────────┬─────────────┘
                               │                              │
                               ▼                              │
                 ┌───────────────────────────┐                │
                 │ API de negocio externa    │                │
                 │ Tecnología por confirmar  │                │
                 │ - Ventas, caja e inventario│◄──────────────┘
                 └─────────────┬─────────────┘
                               │
                               ▼
                 ┌───────────────────────────┐
                 │ Persistencia de la API    │
                 │ Motor y controles por     │
                 │ confirmar en backend      │
                 └───────────────────────────┘
```

### Componentes Clave:
1. **Frontend Web (este repositorio):**
   - Construido con Angular 21 y CoreUI/Bootstrap, según las dependencias actuales.
   - La aplicación contiene rutas y pantallas para varios flujos comerciales; el estado y la disponibilidad de cada función deben verificarse en el código y contra la API.
   - La configuración de API está en `src/environments/`. No se debe asumir que el almacenamiento del navegador es seguro para datos sensibles ni que los interceptores aplican autorización de servidor.

2. **Backend de negocio (proyecto externo):**
   - La documentación anterior lo describe como una API .NET, pero su versión, arquitectura, base de datos y despliegue no se verifican en este repositorio.
   - Validar transacciones, autorización, aislamiento tenant, auditoría y respaldos directamente en el código y pruebas del backend antes de presentarlos como garantías.

3. **USM (plataforma externa):**
   - El ecosistema la describe como una plataforma de administración de empresas y suscripciones; su implementación y estado deben verificarse en su proyecto.

---

## 3. FILOSOFÍA DE DISEÑO, ESTILO Y EXPERIENCIA DE USUARIO (UI/UX)

La usabilidad es un objetivo de diseño de CuadreEnv. Estos principios requieren validación con usuarios antes de considerarse ventajas comprobadas:

### 3.1. Estética Visual de Alto Nivel (Premium Enterprise UI)
- **Gama Cromática Armónica:** Interfaz oscura y clara equilibrada, con acentos en azul ultramar (#2563EB), verde esmeralda para balances y ganancias (#10B981), ámbar para alertas preventivas (#F59E0B) y rojo carmesí para déficits o bloqueos (#EF4444).
- **Tipografía de Alta Legibilidad:** Fuentes modernas sans-serif (Inter / Segoe UI / Outfit) optimizadas para lectura rápida de números, precios y códigos de barra.
- **Glassmorphism y Microinteracciones Sutiles:** Paneles de tarjetas flotantes con sombreados suaves que jerarquizan la información visual, indicando estados de carga con *skeletons* elegantes en lugar de pantallas congeladas.

### 3.2. Ergonomía para Punto de Venta (Fast-Action POS UX)
- **Objetivo de reducir clics:** medir con usuarios el tiempo y los errores de cobro antes de publicar cifras de velocidad o atajos disponibles.
- **Prevención de Fatiga Visual:** Modos de contraste diseñados para jornadas laborales prolongadas de 8 a 12 horas.
- **Protección contra Errores de Dedo:** Confirmaciones modales en acciones destructivas (anular factura, egreso de caja extraordinario), pero con flujos rápidos para cobro común en efectivo, tarjeta o transferencia.

### 3.3. Adaptabilidad responsiva
- La experiencia debe validarse en los tamaños de pantalla y dispositivos objetivo; no se asume paridad funcional entre desktop, tablet y móvil.

---

## 4. DESCRIPCIÓN DE FLUJOS Y FUNCIONALIDADES OBJETIVO

Las descripciones de esta sección son alcance funcional previsto; no confirman que el flujo esté terminado, probado o desplegado.

### 4.1. Módulo de Cuadre de Caja y Control de Efectivo (El Corazón de CuadreEnv)
Este módulo busca facilitar la revisión de diferencias al cierre de caja.
- **Apertura de Caja Controlada:** Registro del monto base inicial con desglose detallado de billetes y monedas. No se permite operar el POS sin una caja formalmente abierta.
- **Registro de Turnos por Usuario:** Cada cajero es responsable de su propio turno. La responsabilidad no se diluye entre compañeros de trabajo.
- **Entradas y Salidas de Efectivo (Drops / Payouts):** Registro inmediato con motivo justificado (pago imprevisto a proveedor, flete, compra menor de insumos) y firma digital o autorización de supervisor.
- **Arqueo Ciego / Arqueo Asistido:** El cajero cuenta el dinero físico sin que el sistema le diga de antemano cuánto debería haber (evitando que el cajero acomode los números).
- **Reporte Automático de Discrepancias:** Al cerrar la sesión, el sistema calcula de inmediato:
  $$\text{Diferencia} = \text{Efectivo Físico} - (\text{Fondo Inicial} + \text{Cobros Efectivo} + \text{Entradas} - \text{Salidas})$$
  Clasifica en: **Caja Cuadrada Exacta**, **Sobrante** o **Faltante**.
- **Historial Imborrable y Trazabilidad:** Nadie puede alterar los cierres pasados. Cada sesión queda registrada con fecha, hora, usuario, montos y observaciones.

### 4.2. Módulo de Punto de Venta (POS) y Facturación
El motor generador de ingresos de la empresa.
- **Búsqueda Ultrarrápida:** Búsqueda predictiva por código de barras, SKU, nombre o categoría en milisegundos.
- **Soporte Multi-Moneda y Métodos de Pago Mixtos:** Posibilidad de pagar una misma cuenta dividida (ej. parte en efectivo, parte con tarjeta de crédito y parte con transferencia).
- **Facturación fiscal y comprobantes:** validar el alcance de NCF con la API. La facturación electrónica DGII e-CF no está implementada ni certificada.
- **Manejo de Descuentos con Seguridad:** Descuentos promocionales por ítem o generales, sujetos a límites de rol para impedir regalos no autorizados.
- **Retención de Carrito (Venta en Espera):** Si un cliente olvida su billetera, el cajero puede poner la venta en espera y atender a la siguiente persona sin perder los ítems escaneados.
- **Impresión de Tickets Térmicos y Facturas A4:** Compatible con impresoras térmicas ESC/POS de 58mm y 80mm, así como formato PDF estándar para envío por correo electrónico o WhatsApp.

### 4.3. Módulo de Gestión de Inventario y Almacenes (WMS)
Control de existencias y movimientos, según la disponibilidad de la API.
- **Catálogo Integral de Productos:** Manejo de códigos de barra, imágenes, costos de compra promedio ponderado, precios minoristas, mayoristas y márgenes de ganancia.
- **Multi-Almacén / Multi-Sucursal:** Control de stock individual por tienda, almacén central, bodega o furgón de reparto.
- **Movimientos de Almacén Especializados:**
  - *Entradas de Almacén:* Recepción formal por compras, devoluciones o ajustes positivos.
  - *Salidas de Almacén:* Bajas por merma, vencimiento, rotura o uso interno.
  - *Transferencias entre Almacenes:* Flujo de despacho y confirmación de recepción en destino para evitar pérdidas en tránsito.
- **Alertas Preventivas de Stock Mínimo:** Notificación visual instantánea cuando un producto de alta rotación está a punto de agotarse, previniendo ventas perdidas.
- **Kardex Automatizado:** Auditoría histórica de cada unidad: cuándo entró, quién la vendió, a qué precio y cuánto stock remanente quedó.

### 4.4. Módulo de Compras, Órdenes y Proveedores
Automatización del aprovisionamiento empresarial.
- **Directorio de Proveedores:** Base de datos con datos de contacto, RNC/CUIT/RFC, plazos de crédito pactados y condiciones comerciales.
- **Órdenes de Compra (PO):** Creación formal de pedidos de mercancía con cálculo automático de costos e impuestos aplicables.
- **Recepción de Mercancía (`PurchaseOrderReceipt`):** Cotejo ciego entre la factura del proveedor y lo que físicamente descarga el camión. Si falta un ítem, el sistema lo registra antes de emitir el pago.
- **Actualización Automática de Costos y Stock:** La recepción de compra incrementa el inventario y actualiza el costo promedio sin necesidad de doble digitación.

### 4.5. Módulo de Cuentas por Cobrar y Gestión de Clientes (CRM)
Protección de la liquidez y financiamiento de clientes.
- **Ficha Integral de Clientes:** Límite de crédito otorgado, saldo pendiente actual, historial de compras y comportamiento de pago.
- **Antigüedad de Saldos:** Categorización automática de deudas: Corriente (0-30 días), Vencida (31-60 días), En Mora (61-90 días) y Crítica (+90 días).
- **Abonos Parciales y Recibos de Caja:** Aplicación de cobros directos a facturas específicas o amortización de saldo global con emisión de recibo digital.
- **Bloqueo Automático de Ventas a Clientes Morosos:** Evita que los vendedores sigan entregando mercancía a clientes que superaron su límite crediticio o tienen facturas vencidas.

### 4.6. Módulo de Servicios y Catálogos Especializados
Ideal para empresas mixtas (venta de repuestos + taller, salones de belleza, consultoría, soporte técnico o mantenimiento).
- **Servicios Intangibles:** Creación de ítems sin control de stock físico (mano de obra, consultorías, diagnósticos, fletes).
- **Asignación de Técnicos/Especialistas:** Registro de qué empleado ejecutó el servicio para cálculo posterior de comisiones o incentivos de productividad.

### 4.7. Módulo de Analítica, Reportes Ejecutivos y Métricas en Tiempo Real
Toma de decisiones fundamentada en datos, no en suposiciones.
- **Dashboard Gerencial:** Indicadores Clave de Desempeño (KPIs); su disponibilidad y frecuencia de actualización dependen de la API:
  - Volumen de ventas del día vs. día anterior.
  - Margen de ganancia bruta real.
  - Ticket promedio por cliente.
  - Rendimiento por cajero y vendedor.
- **Productos Estrella vs. Productos Hueso:** Análisis de Pareto (80/20) para saber qué 20% de los productos genera el 80% de las ganancias y qué mercancía está acumulando polvo y capital inmovilizado.
- **Exportación Contable:** Generación de archivos en Excel, CSV y PDF listos para enviar al contador o a la entidad tributaria.

### 4.8. Módulo de Bandeja de Aprobaciones y Flujos de Autorización
Gobernanza y control interno de operaciones sensibles.
- **Separación de Funciones:** Las acciones críticas no dependen de una sola persona.
- **Solicitudes en Cola:** Anulaciones de ventas, descuentos extraordinarios por encima del 15%, compras grandes a proveedores o ajustes de inventario por merma quedan en estado *Pendiente de Aprobación*.
- **Aprobación Remota:** El administrador o gerente recibe la solicitud en su bandeja y puede autorizarla o rechazarla con un comentario desde cualquier lugar.

### 4.9. Módulo de Seguridad, Roles y Matriz de Permisos (RBAC Granular)
Los permisos por usuario son un objetivo de diseño que debe verificarse en el backend.
- **Roles Preconfigurados:**
  - *SuperAdmin / SysAdmin:* Control total técnico de la empresa y licencias.
  - *Admin / Gerente General:* Acceso a métricas de rentabilidad, finanzas, costos y configuraciones.
  - *Supervisor:* Autorización de cajas, anulaciones, ajustes de inventario y compras.
  - *Cajero:* Acceso exclusivo al POS, su propia caja y consultas básicas de stock.
  - *Vendedor:* Consulta de catálogo, cotizaciones y pedidos sin acceso al dinero de caja ni a costos de compra.
- **Matriz de Permisos Interactiva:** Posibilidad de crear roles personalizados encendiendo o apagando permisos individuales: Crear, Leer, Editar, Eliminar, Aprobar, Exportar.
- **Protección de interfaz:** los guards y menús pueden mejorar la navegación, pero la autorización debe aplicarse y probarse en el backend.

### 4.10. Módulo de Configuración Empresarial, Impuestos y Cumplimiento
- **Identidad de Marca:** Carga de logotipo de la empresa, eslogan, pie de página del ticket, dirección y redes sociales.
- **Parámetros Financieros:** Configuración de moneda local ($, RD$, USD, EUR, etc.), decimales y tasa de cambio.
- **Motor Impositivo Flexible:** Configuración de impuestos como ITBIS, IVA, Tax según el régimen tributario del país de operación.

### 4.11. Plataforma Central USM (SaaS & Tenant Orchestration)
La administración de suscripciones y empresas es un objetivo del ecosistema; su implementación y estado deben verificarse en el proyecto USM.
- **Alta de empresas y planes:** definir y validar el flujo de aprovisionamiento y los límites por plan.
- **Activación modular:** comprobar que los permisos se apliquen también en la API, no solo en la interfaz.
- **Monitoreo:** documentar las métricas y alertas realmente configuradas.

---

## 5. BENEFICIOS OPERATIVOS Y ORGANIZACIONALES PARA LA EMPRESA

Implementar CuadreEnv dentro de una organización produce una transformación radical en su día a día:

| Área de la Empresa | Situación ANTES de CuadreEnv | Situación DESPUÉS con CuadreEnv |
| :--- | :--- | :--- |
| **Caja y Tesorería** | Cierres de caja tardíos (1 a 2 horas), peleas con cajeros por dinero faltante sin saber quién fue, sospechas constantes. | Cierres en 5 minutos. Arqueo ciego indiscutible. Trazabilidad exacta de cada centavo y moneda. Cero estrés. |
| **Punto de Venta** | Filas largas, cajeros confundidos con precios desactualizados, clientes molestos que abandonan la compra. | Cobro ágil en segundos, lectura rápida por código de barras, facturación fluida con cualquier método de pago. |
| **Inventario** | Se vendía mercancía que ya no existía en bodega; compras de emergencia caras; robos hormiga de productos pequeños. | Stock actualizado al instante. Alertas tempranas de reposición. Kardex que audita cada entrada y salida física. |
| **Compras** | Pedidos a proveedores por corazonada o memoria del dueño; compras duplicadas; pagos de mercancía no recibida. | Compras sustentadas en ventas reales; cotejo estricto de recepción antes de autorizar el pago. |
| **Cobranzas** | Dinero estancado en la calle; olvido de fechas de vencimiento; clientes con crédito infinito sin control. | Control estricto de antigüedad de saldos; avisos de mora automáticos; cobro oportuno que rescata la liquidez. |
| **Toma de Decisiones** | Esperar 20 días al cierre de mes para que el contador diga si hubo ganancias o pérdidas. | Visión en tiempo real desde el celular. Métricas de ventas, costos y márgenes disponibles en cualquier momento. |

---

## 6. BENEFICIOS ECONÓMICOS Y MODELO DE ALQUILER ACCESIBLE (SaaS)

El modelo de negocio de CuadreEnv está diseñado específicamente para que la adopción sea una **decisión obvia e indiscutible** para cualquier dueño de negocio:

### 6.1. Hipótesis de retorno de inversión (por validar)
Una PyME promedio pierde entre un **3% y un 7% de sus ingresos brutos** al año debido a:
- Errores de cálculo en vueltos y cobros manuales.
- Robo hormiga de inventario sin auditar.
- Venta de productos con costos desfasados por inflación.
- Mercancía vencida o deteriorada en esquinas de bodega olvidadas.

> **Ejemplo hipotético, no validado con clientes:** Un negocio que factura \$15,000 USD al mes podría tener pérdidas operativas; su monto debe medirse con datos del negocio. Los precios de \$30 a \$60 USD son solo un escenario de análisis, no una tarifa definida ni una promesa de ahorro.

### 6.2. Modelo de servicio (por definir)
- Los requisitos de alojamiento, soporte, actualizaciones, respaldos y sus costos deben especificarse según el despliegue y el plan ofrecido.

### 6.3. Escalabilidad Sin Castigo
Los planes y el proceso de ampliación por sucursal, caja o almacén deben definirse y probarse antes de ofrecerse comercialmente.

---

## 7. POR QUÉ CUADRE-ENV SALVA Y POTENCIA A LAS EMPRESAS

Las empresas no quiebran por falta de ventas; **quiebran por falta de flujo de caja y descontrol en sus costos**. CuadreEnv actúa como el médico de cabecera y el auditor 24/7 del negocio:

1. **Elimina la Desconfianza en el Equipo de Trabajo:**  
   Cuando las reglas son claras y el sistema registra con exactitud las operaciones, se acaban los malos entendidos entre administradores, supervisores y cajeros. Un sistema justo y transparente eleva la moral del personal honesto.
2. **Brinda Libertad y Paz Mental al Dueño de Negocio:**  
   El dueño de una empresa suele convertirse en un esclavo de su propio negocio porque tiene miedo de ausentarse y que el dinero desaparezca. Con CuadreEnv, el dueño puede viajar, dedicarse a buscar nuevos clientes o pasar tiempo con su familia, consultando desde su teléfono las ventas en vivo y autorizando operaciones críticas remotamente.
3. **Formalización y Profesionalismo Inmediato:**  
   Emitir facturas elegantes, tickets con código QR, control de comprobantes fiscales y estados de cuenta claros para clientes transmite una imagen corporativa sólida que genera lealtad y permite competir de igual a igual contra grandes franquicias.

---

## 8. IMPACTO B2B: CÓMO ESTE SISTEMA TRANSFORMA A LA COMUNIDAD EMPRESARIAL

Cuando comienzas a alquilar y comercializar CuadreEnv a otras empresas, no solo vendes un software; **construyes una red de eficiencia comercial conectada**:

### 8.1. Estandarización de Procesos Comerciales
Pequeños proveedores y distribuidores que antes enviaban notas de papel ilegibles ahora intercambian órdenes de compra y facturas digitales estandarizadas. La cadena de suministro regional se vuelve más rápida y predecible.

### 8.2. Inclusión Tecnológica Real
Muchos comerciantes tradicionales creen que la tecnología no es para ellos porque es "complicada o para ingenieros". CuadreEnv, con su interfaz amigable y su curva de aprendizaje de menos de 1 hora, derriba esa barrera mental, modernizando el comercio barrial, las cooperativas y las cadenas locales.

### 8.3. Respaldo para Financiamiento y Bancarización
Los reportes de ventas, caja e inventario pueden ayudar a organizar información del negocio. Su exactitud, certificación y aceptación para solicitudes de crédito dependen del producto desplegado y de los requisitos de cada entidad financiera; no garantizan acceso a financiamiento.

### 8.4. Creación de tu Propio Ecosistema Recurrente de Negocio (SaaS Powerhouse)
Para ti, como creador y distribuidor de la plataforma:
- **Ingresos Recurrentes Mensuales (MRR):** Cada empresa cliente se convierte en una suscripción activa mes tras mes.
- **Baja Tasa de Cancelación (*Churn* mínimo):** Una vez que una empresa gestiona su caja, sus productos y sus clientes con CuadreEnv, el sistema se vuelve el sistema nervioso central del negocio; difícilmente se marchará.
- **Capacidad de Expansión:** Con la arquitectura multi-inquilino de USM, puedes gestionar 10, 100 o 1,000 empresas desde una sola consola sin multiplicar proporcionalmente tus costos operativos.

---

## 9. CONCLUSIONES Y PROYECCIÓN A FUTURO

**CuadreEnv** es un proyecto orientado a la gestión de operaciones comerciales. El posicionamiento, el nivel de madurez y las capacidades que se comuniquen deben corresponder al producto desplegado.

Al combinar:
- El frontend **Angular 21** presente en este repositorio,
- La API y la plataforma de suscripciones, que son proyectos externos y requieren verificación independiente,
- Y un modelo de comercialización accesible e inclusivo,

El valor, impacto y sostenibilidad comercial de CuadreEnv deben demostrarse con pilotos, métricas de uso y resultados de clientes.

---
*Documento de visión y referencia; las capacidades deben validarse contra el producto desplegado.*
