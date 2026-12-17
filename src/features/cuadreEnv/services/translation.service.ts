import { Injectable, signal } from '@angular/core';
import { INavData } from '@coreui/angular';

export type AppLanguage = 'es' | 'en';

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly storageKey = 'app-language';
  readonly language = signal<AppLanguage>(this.getInitialLanguage());

  private readonly dictionaries: Record<AppLanguage, Record<string, string>> = {
    es: {
      // Header & Navigation
      'header.dashboard': 'Panel',
      'header.users': 'Usuarios',
      'header.settings': 'Configuración',
      'header.products': 'Catálogo de productos',
      'header.inventory': 'Niveles de inventario',
      'header.logout': 'Cerrar sesión',
      'header.language': 'Idioma',
      'header.theme': 'Tema',
      'header.currentLanguage': 'Idioma actual',
      'header.profile': 'Perfil',
      'header.lockAccount': 'Bloquear cuenta',
      'header.messages': 'Mensajes',
      'header.notifications': 'Notificaciones',
      'header.updates': 'Actualizaciones',
      'header.tasks': 'Tareas',
      'header.comments': 'Comentarios',

      // Theme
      'theme.light': 'Claro',
      'theme.dark': 'Oscuro',
      'theme.auto': 'Automático',

      // Footer
      'footer.poweredBy': 'Desarrollado por',
      'footer.copyright': 'Todos los derechos reservados.',
      'footer.brand': 'CuadreEnv',

      // Filter Panel
      'filterPanel.title': 'Filtros',
      'filterPanel.description': 'Refina los resultados con filtros rápidos y búsqueda inteligente.',
      'filterPanel.activeFilters': '{count} activos',
      'filterPanel.activeFiltersLabel': '{count} filtros activos',
      'filterPanel.clear': 'Limpiar filtros',
      'filterPanel.searchPlaceholder': 'Buscar...',
      'filterPanel.from': 'Desde',
      'filterPanel.to': 'Hasta',
      'filterPanel.all': 'Todos',

      // Common / Shared
      'common.loading': 'Cargando...',
      'common.actions': 'Acciones',
      'common.previous': 'Anterior',
      'common.next': 'Siguiente',
      'common.noResults': 'No se encontraron resultados',
      'common.add': 'Agregar',
      'common.edit': 'Editar',
      'common.delete': 'Eliminar',
      'common.view': 'Ver',
      'common.active': 'Activo',
      'common.inactive': 'Inactivo',
      'common.status': 'Estado',
      'common.total': 'Total',
      'common.amount': 'Monto',
      'common.page': 'Página',
      'common.of': 'de',
      'common.items': 'elementos',
      'common.save': 'Guardar',
      'common.cancel': 'Cancelar',
      'common.close': 'Cerrar',
      'common.confirm': 'Confirmar',
      'common.search': 'Buscar',
      'common.all': 'Todos',
      'common.filter': 'Filtrar',
      'common.reset': 'Restablecer',
      'common.description': 'Descripción',
      'common.name': 'Nombre',
      'common.date': 'Fecha',
      'common.id': 'ID',
      'common.type': 'Tipo',
      'common.notes': 'Notas',
      'common.details': 'Detalles',
      'common.showing': 'Mostrando {from} a {to} de {total} registros',
      'common.select': 'Seleccionar...',
      'common.yes': 'Sí',
      'common.no': 'No',
      'common.success': 'Éxito',
      'common.error': 'Error',

      // Sidebar Nav
      'nav.dashboard': 'Panel Principal',
      'nav.saasCore': 'Núcleo SaaS',
      'nav.products': 'Catálogo de Productos',
      'nav.inventory': 'Inventario y Almacenes',
      'nav.sales': 'Libro de Ventas',
      'nav.customers': 'Directorio de Clientes',
      'nav.accountingSupply': 'Contabilidad y Suministros',
      'nav.purchases': 'Registro de Compras',
      'nav.payments': 'Historial de Pagos',
      'nav.cashRegister': 'Caja Chica',
      'nav.administration': 'Administración',
      'nav.teamUsers': 'Equipo y Permisos',
      'nav.services': 'Servicios',

      // Dashboard
      'dashboard.title': 'Resumen del Espacio de Trabajo',
      'dashboard.subtitle': 'Métricas en tiempo real, libro de almacenes y registro de actividad',
      'dashboard.loading': 'Cargando métricas del espacio de trabajo...',
      'dashboard.productsCount': 'Productos Catalogados',
      'dashboard.warehousesCount': 'Almacenes Activos',
      'dashboard.lowStockCount': 'Alertas de Stock Bajo',
      'dashboard.teamSize': 'Tamaño del Equipo',
      'dashboard.quickOps': 'Operaciones Rápidas',
      'dashboard.regStock': 'Registrar Entrada/Salida de Stock',
      'dashboard.addProduct': 'Agregar Producto al Catálogo',
      'dashboard.inviteTeam': 'Invitar Miembro al Equipo',
      'dashboard.criticalLimits': 'Límites Críticos',
      'dashboard.stocksOk': '¡Todos los productos están por encima del límite mínimo!',
      'dashboard.productsBelowMin': '{count} productos están por debajo del límite mínimo.',
      'dashboard.activityLedger': 'Libro de Actividad Reciente',
      'dashboard.viewAllMovements': 'Ver todos los movimientos',
      'dashboard.noEvents': 'Aún no hay eventos registrados',
      'dashboard.noEventsSub': 'Las entradas y transferencias recientes se mostrarán aquí.',
      'dashboard.moved': 'Se movieron {qty} unidades de {product}',
      'dashboard.salesChart': 'Resumen Semanal de Ventas',
      'dashboard.topProducts': 'Productos Más Vendidos',

      // Products
      'products.title': 'Productos y stock',
      'products.subtitle': 'Gestiona la oferta comercial, revisa el estado del inventario y prioriza reposición con una vista más clara.',
      'products.new': 'Nuevo producto',
      'products.emptyTitle': 'No hay productos registrados',
      'products.emptyBody': 'Crea tu primer producto para empezar a controlar stock, compras y ventas.',
      'products.first': 'Registrar primer producto',
      'products.table.product': 'Producto',
      'products.table.description': 'Descripción',
      'products.table.reference': 'Referencia',
      'products.table.barcode': 'Código de barras',
      'products.table.cost': 'Costo',
      'products.table.price': 'Precio de Venta',
      'products.table.stock': 'Stock',
      'products.table.minStock': 'Stock Mínimo',
      'products.table.status': 'Estado',
      'products.filterTitle': 'Filtrar catálogo',
      'products.filterSearch': 'Descripción o referencia',
      'products.filterStock': 'Stock',
      'products.filterStatus': 'Estado',
      'products.filterAll': 'Todos',
      'products.filterInStock': 'En stock',
      'products.filterLowStock': 'Bajo stock',
      'products.modal.createTitle': 'Crear Nuevo Producto',
      'products.modal.editTitle': 'Editar Producto',
      'products.modal.nameLabel': 'Nombre del Producto',
      'products.modal.refLabel': 'Referencia / SKU',
      'products.modal.barcodeLabel': 'Código de Barras',
      'products.modal.costLabel': 'Costo Unitario ($)',
      'products.modal.priceLabel': 'Precio de Venta ($)',
      'products.modal.stockLabel': 'Stock Inicial',
      'products.modal.minStockLabel': 'Stock Mínimo Alerta',
      'products.modal.categoryLabel': 'Categoría',
      'products.modal.saveBtn': 'Guardar Producto',
      'products.modal.cancelBtn': 'Cancelar',

      // Inventory
      'inventory.title': 'Inventario y Almacenes',
      'inventory.subtitle': 'Supervisa existencias, registra movimientos de entrada/salida y ajusta diferencias de stock.',
      'inventory.levelsTab': 'Niveles de Existencias',
      'inventory.movementsTab': 'Historial de Movimientos',
      'inventory.adjustStock': 'Ajustar Stock',
      'inventory.movementType': 'Tipo de Movimiento',
      'inventory.inbound': 'Entrada (+)',
      'inventory.outbound': 'Salida (-)',
      'inventory.adjustment': 'Ajuste de Inventario',
      'inventory.reason': 'Motivo / Concepto',
      'inventory.quantity': 'Cantidad',
      'inventory.warehouse': 'Almacén',
      'inventory.table.product': 'Producto',
      'inventory.table.warehouse': 'Almacén',
      'inventory.table.onHand': 'Disponible',
      'inventory.table.committed': 'Reservado',
      'inventory.table.available': 'Libre',
      'inventory.modal.title': 'Nuevo Movimiento de Inventario',

      // Customers
      'customers.title': 'Directorio de clientes',
      'customers.subtitle': 'Administra cuentas, actualiza perfiles y revisa contactos',
      'customers.new': 'Nuevo cliente',
      'customers.emptyTitle': 'No hay clientes registrados',
      'customers.emptyBody': 'Registra perfiles de clientes para emitir facturas y pagos personalizados.',
      'customers.first': 'Agregar primer cliente',
      'customers.table.name': 'Nombre',
      'customers.table.identification': 'RNC / Cédula',
      'customers.table.email': 'Correo Electrónico',
      'customers.table.phone': 'Teléfono',
      'customers.table.status': 'Estado',
      'customers.filterTitle': 'Filtrar clientes',
      'customers.filterSearch': 'Nombre, correo o documento',
      'customers.filterStatus': 'Estado',
      'customers.filterAll': 'Todos',
      'customers.filterActive': 'Activo',
      'customers.filterInactive': 'Inactivo',
      'customers.modal.createTitle': 'Registrar Nuevo Cliente',
      'customers.modal.editTitle': 'Editar Cliente',
      'customers.modal.nameLabel': 'Nombre Completo / Razón Social',
      'customers.modal.idLabel': 'Identificación (RNC / Cédula)',
      'customers.modal.emailLabel': 'Correo Electrónico',
      'customers.modal.phoneLabel': 'Teléfono de Contacto',
      'customers.modal.addressLabel': 'Dirección Física',
      'customers.modal.saveBtn': 'Guardar Cliente',
      'customers.modal.cancelBtn': 'Cancelar',

      // Sales
      'sales.title': 'Registro de ventas',
      'sales.subtitle': 'Registra ventas de caja, revisa facturas y verifica transacciones',
      'sales.new': 'Nueva venta',
      'sales.emptyTitle': 'Todavía no hay ventas registradas',
      'sales.emptyBody': 'Crea facturas y sigue pagos de clientes desde este panel.',
      'sales.first': 'Registrar primera venta',
      'sales.table.saleId': 'ID de venta',
      'sales.table.date': 'Fecha',
      'sales.table.customer': 'Cliente',
      'sales.table.unknownCustomer': 'Consumidor Final',
      'sales.table.total': 'Total',
      'sales.table.paid': 'Pagado',
      'sales.table.status': 'Estado',
      'sales.status.paid': 'Pagada',
      'sales.status.partial': 'Parcial',
      'sales.status.pending': 'Pendiente',
      'sales.status.cancelled': 'Cancelada',
      'sales.filterTitle': 'Filtrar ventas',
      'sales.filterSearch': 'Cliente o ID',
      'sales.filterStatus': 'Estado',
      'sales.filterAll': 'Todos',
      'sales.filterProcessed': 'Procesada',
      'sales.filterCancelled': 'Cancelada',
      'sales.filterAmount': 'Monto',
      'sales.modal.createTitle': 'Crear Nueva Venta',
      'sales.modal.detailTitle': 'Detalle de Venta',
      'sales.modal.selectCustomer': 'Seleccionar Cliente',
      'sales.modal.paymentMethod': 'Método de Pago',
      'sales.modal.addProduct': 'Agregar Producto',
      'sales.modal.items': 'Productos Vendidos',
      'sales.modal.quantity': 'Cantidad',
      'sales.modal.unitPrice': 'Precio Unit.',
      'sales.modal.subtotal': 'Subtotal',
      'sales.modal.tax': 'Impuesto / ITBIS',
      'sales.modal.grandTotal': 'Total General',
      'sales.modal.saveSale': 'Procesar y Emitir Venta',
      'sales.modal.invoiceNum': 'Número de Factura',
      'sales.modal.print': 'Imprimir Comprobante',

      // Purchases
      'purchases.title': 'Registro de compras',
      'purchases.subtitle': 'Registra y revisa reposiciones, precios de compra y facturas entrantes',
      'purchases.new': 'Nueva compra',
      'purchases.emptyTitle': 'Todavía no hay compras registradas',
      'purchases.emptyBody': 'Registra eventos de reposición para seguir costos y niveles de inventario.',
      'purchases.first': 'Registrar primera compra',
      'purchases.table.purchaseId': 'ID de compra',
      'purchases.table.date': 'Fecha',
      'purchases.table.supplier': 'Proveedor',
      'purchases.table.total': 'Costo total',
      'purchases.filterTitle': 'Filtrar compras',
      'purchases.filterSearch': 'Proveedor o ID',
      'purchases.filterTotal': 'Total',
      'purchases.modal.createTitle': 'Registrar Compra a Proveedor',
      'purchases.modal.supplierLabel': 'Proveedor',
      'purchases.modal.docNumLabel': 'N° Comprobante / Factura',
      'purchases.modal.items': 'Productos Adquiridos',
      'purchases.modal.unitCost': 'Costo Unitario',
      'purchases.modal.totalCost': 'Costo Total',
      'purchases.modal.saveBtn': 'Guardar Compra',

      // Payments
      'payments.title': 'Libro de pagos',
      'payments.subtitle': 'Sigue pagos en efectivo, tarjeta y banco recibidos por ventas o abonados por compras',
      'payments.new': 'Nuevo pago',
      'payments.emptyTitle': 'Todavía no hay pagos registrados',
      'payments.emptyBody': 'Verifica pagos de clientes y revisa los registros de la caja.',
      'payments.first': 'Registrar primer pago',
      'payments.table.paymentId': 'ID de pago',
      'payments.table.date': 'Fecha',
      'payments.table.reference': 'Referencia',
      'payments.table.method': 'Método',
      'payments.table.amount': 'Monto',
      'payments.table.type': 'Tipo',
      'payments.filterTitle': 'Filtrar pagos',
      'payments.filterSearch': 'Referencia, método o ID',
      'payments.filterType': 'Tipo',
      'payments.filterAll': 'Todos',
      'payments.filterSale': 'Cobro de Venta',
      'payments.filterPurchase': 'Pago a Proveedor',
      'payments.modal.createTitle': 'Registrar Transacción de Pago',
      'payments.modal.typeLabel': 'Tipo de Transacción',
      'payments.modal.methodLabel': 'Forma de Pago',
      'payments.modal.amountLabel': 'Monto ($)',
      'payments.modal.refLabel': 'Referencia / N° Transacción',
      'payments.modal.notesLabel': 'Observaciones',
      'payments.modal.saveBtn': 'Registrar Pago',

      // Cash Register
      'cashRegister.title': 'Caja Chica y Turnos',
      'cashRegister.subtitle': 'Control de aperturas, cierres de caja, arqueos y movimientos de efectivo en tiempo real.',
      'cashRegister.openSession': 'Abrir Caja',
      'cashRegister.closeSession': 'Cerrar Caja',
      'cashRegister.cashIn': 'Ingreso de Efectivo',
      'cashRegister.cashOut': 'Retiro de Efectivo',
      'cashRegister.statusOpen': 'Caja Abierta',
      'cashRegister.statusClosed': 'Caja Cerrada',
      'cashRegister.openingBalance': 'Balance Inicial',
      'cashRegister.closingBalance': 'Balance de Cierre',
      'cashRegister.currentBalance': 'Efectivo Esperado',
      'cashRegister.totalSales': 'Ventas en Efectivo',
      'cashRegister.totalInbound': 'Entradas de Caja',
      'cashRegister.totalOutbound': 'Salidas de Caja',
      'cashRegister.modal.openTitle': 'Apertura de Sesión de Caja',
      'cashRegister.modal.closeTitle': 'Cierre y Arqueo de Caja',
      'cashRegister.modal.entryTitle': 'Movimiento de Caja',
      'cashRegister.modal.initialCash': 'Fondo Inicial de Caja ($)',
      'cashRegister.modal.actualCash': 'Monto Contado en Caja ($)',
      'cashRegister.modal.notes': 'Notas del Arqueo',
      'cashRegister.modal.amount': 'Monto ($)',
      'cashRegister.modal.reason': 'Motivo / Justificación',

      // Team & Users
      'users.title': 'Gestión del equipo',
      'users.subtitle': 'Invita a tu equipo, actualiza roles de seguridad o desactiva accesos',
      'users.new': 'Invitar miembro',
      'users.emptyTitle': 'No hay miembros del equipo',
      'users.emptyBody': 'Comienza invitando colegas para acceder al panel de tu empresa.',
      'users.table.userId': 'ID de usuario',
      'users.table.name': 'Nombre',
      'users.table.email': 'Correo',
      'users.table.role': 'Rol',
      'users.table.status': 'Estado',
      'users.filterTitle': 'Filtrar usuarios',
      'users.filterSearch': 'Nombre, correo o documento',
      'users.filterRole': 'Rol',
      'users.filterStatus': 'Estado',
      'users.filterAll': 'Todos',
      'users.filterDeleted': 'Eliminado',
      'users.roles.admin': 'Administrador',
      'users.roles.manager': 'Gerente',
      'users.roles.cashier': 'Cajero',
      'users.roles.stockKeeper': 'Encargado de Almacén',
      'users.modal.inviteTitle': 'Invitar Nuevo Miembro al Equipo',
      'users.modal.nameLabel': 'Nombre Completo',
      'users.modal.emailLabel': 'Correo Electrónico Corporativo',
      'users.modal.roleLabel': 'Rol de Seguridad',
      'users.modal.sendInvite': 'Enviar Invitación',

      // Company
      'company.createTitle': 'Crear Nueva Empresa',
      'company.createSubtitle': 'Configura tu espacio de trabajo SaaS para gestionar inventarios y ventas.',
      'company.nameLabel': 'Nombre de la Empresa',
      'company.taxIdLabel': 'RNC / NIF / Documento Fiscal',
      'company.currencyLabel': 'Moneda Principal',
      'company.addressLabel': 'Dirección Principal',
      'company.phoneLabel': 'Teléfono Comercial',
      'company.emailLabel': 'Correo de Contacto',
      'company.createBtn': 'Crear Empresa',

      // Pages (Auth & Error)
      'pages.login.title': 'Iniciar Sesión',
      'pages.login.subtitle': 'Accede a tu cuenta de CuadreEnv',
      'pages.login.email': 'Correo Electrónico',
      'pages.login.password': 'Contraseña',
      'pages.login.remember': 'Recordar mi sesión',
      'pages.login.forgotPassword': '¿Olvidaste tu contraseña?',
      'pages.login.loginBtn': 'Ingresar',
      'pages.login.registerPrompt': '¿No tienes una cuenta?',
      'pages.login.registerBtn': 'Regístrate',
      'pages.register.title': 'Registro de Cuenta',
      'pages.register.subtitle': 'Crea tu cuenta de empresa en minutos',
      'pages.register.name': 'Nombre Completo',
      'pages.register.email': 'Correo Electrónico',
      'pages.register.password': 'Contraseña',
      'pages.register.confirmPassword': 'Confirmar Contraseña',
      'pages.register.createAccBtn': 'Crear Cuenta',
      'pages.acceptInvite.title': 'Aceptar Invitación',
      'pages.acceptInvite.subtitle': 'Completa tu perfil para unirte al equipo',
      'pages.acceptInvite.password': 'Establecer Contraseña',
      'pages.acceptInvite.joinBtn': 'Unirme al Equipo',
      'pages.page404.title': '404 - Página no encontrada',
      'pages.page404.message': 'La página que buscas no existe o ha sido movida.',
      'pages.page404.backHome': 'Volver al Inicio',
      'pages.page500.title': '500 - Error interno del servidor',
      'pages.page500.message': 'Ocurrió un problema en nuestros servidores. Estamos trabajando para solucionarlo.',
      'pages.page500.backHome': 'Volver al Inicio',

      // Notifications / Toasts
      'notifications.productCreated': 'Producto registrado correctamente.',
      'notifications.productUpdated': 'Producto actualizado correctamente.',
      'notifications.customerCreated': 'Cliente registrado correctamente.',
      'notifications.saleCreated': 'Venta procesada con éxito.',
      'notifications.purchaseCreated': 'Compra registrada con éxito.',
      'notifications.paymentCreated': 'Pago registrado con éxito.',
      'notifications.sessionOpened': 'Sesión de caja abierta.',
      'notifications.sessionClosed': 'Sesión de caja cerrada.',
      'notifications.inviteSent': 'Invitación enviada al correo.',
    },
    en: {
      // Header & Navigation
      'header.dashboard': 'Dashboard',
      'header.users': 'Users',
      'header.settings': 'Settings',
      'header.products': 'Products catalogue',
      'header.inventory': 'Inventory levels',
      'header.logout': 'Logout',
      'header.language': 'Language',
      'header.theme': 'Theme',
      'header.currentLanguage': 'Current language',
      'header.profile': 'Profile',
      'header.lockAccount': 'Lock account',
      'header.messages': 'Messages',
      'header.notifications': 'Notifications',
      'header.updates': 'Updates',
      'header.tasks': 'Tasks',
      'header.comments': 'Comments',

      // Theme
      'theme.light': 'Light',
      'theme.dark': 'Dark',
      'theme.auto': 'Auto',

      // Footer
      'footer.poweredBy': 'Powered by',
      'footer.copyright': 'All rights reserved.',
      'footer.brand': 'CuadreEnv',

      // Filter Panel
      'filterPanel.title': 'Filters',
      'filterPanel.description': 'Refine the results with quick filters and smart search.',
      'filterPanel.activeFilters': '{count} active',
      'filterPanel.activeFiltersLabel': '{count} active filters',
      'filterPanel.clear': 'Clear filters',
      'filterPanel.searchPlaceholder': 'Search...',
      'filterPanel.from': 'From',
      'filterPanel.to': 'To',
      'filterPanel.all': 'All',

      // Common / Shared
      'common.loading': 'Loading...',
      'common.actions': 'Actions',
      'common.previous': 'Previous',
      'common.next': 'Next',
      'common.noResults': 'No results found',
      'common.add': 'Add',
      'common.edit': 'Edit',
      'common.delete': 'Delete',
      'common.view': 'View',
      'common.active': 'Active',
      'common.inactive': 'Inactive',
      'common.status': 'Status',
      'common.total': 'Total',
      'common.amount': 'Amount',
      'common.page': 'Page',
      'common.of': 'of',
      'common.items': 'items',
      'common.save': 'Save',
      'common.cancel': 'Cancel',
      'common.close': 'Close',
      'common.confirm': 'Confirm',
      'common.search': 'Search',
      'common.all': 'All',
      'common.filter': 'Filter',
      'common.reset': 'Reset',
      'common.description': 'Description',
      'common.name': 'Name',
      'common.date': 'Date',
      'common.id': 'ID',
      'common.type': 'Type',
      'common.notes': 'Notes',
      'common.details': 'Details',
      'common.showing': 'Showing {from} to {to} of {total} entries',
      'common.select': 'Select...',
      'common.yes': 'Yes',
      'common.no': 'No',
      'common.success': 'Success',
      'common.error': 'Error',

      // Sidebar Nav
      'nav.dashboard': 'Dashboard',
      'nav.saasCore': 'SaaS Core',
      'nav.products': 'Products Catalog',
      'nav.inventory': 'Inventory & Warehouses',
      'nav.sales': 'Sales Ledger',
      'nav.customers': 'Customers Directory',
      'nav.accountingSupply': 'Accounting & Supply',
      'nav.purchases': 'Purchases Log',
      'nav.payments': 'Payments History',
      'nav.cashRegister': 'Cash Register',
      'nav.administration': 'Administration',
      'nav.teamUsers': 'Team & Permissions',
      'nav.services': 'Services',

      // Dashboard
      'dashboard.title': 'Workspace Overview',
      'dashboard.subtitle': 'Real-time metrics, warehouse operations ledger, and activity logs',
      'dashboard.loading': 'Fetching real-time workspace metrics...',
      'dashboard.productsCount': 'Catalogued Products',
      'dashboard.warehousesCount': 'Active Warehouses',
      'dashboard.lowStockCount': 'Low Stock Alerts',
      'dashboard.teamSize': 'Team Size',
      'dashboard.quickOps': 'Quick Operations',
      'dashboard.regStock': 'Register Stock Inbound/Outbound',
      'dashboard.addProduct': 'Add Catalogued Product',
      'dashboard.inviteTeam': 'Invite Team Member',
      'dashboard.criticalLimits': 'Critical Limits',
      'dashboard.stocksOk': 'All product stocks are above minimum limits!',
      'dashboard.productsBelowMin': '{count} products are below minimum safety levels.',
      'dashboard.activityLedger': 'Recent Activity Ledger',
      'dashboard.viewAllMovements': 'View all movements',
      'dashboard.noEvents': 'No events registered yet',
      'dashboard.noEventsSub': 'Recent stock transfers and entries will be displayed here.',
      'dashboard.moved': 'Moved {qty} units of {product}',
      'dashboard.salesChart': 'Weekly Sales Overview',
      'dashboard.topProducts': 'Top Selling Products',

      // Products
      'products.title': 'Products and stock',
      'products.subtitle': 'Manage your catalog, review inventory status, and prioritize replenishment with a clearer view.',
      'products.new': 'New product',
      'products.emptyTitle': 'No products registered yet',
      'products.emptyBody': 'Create your first product to start tracking stock, purchases, and sales.',
      'products.first': 'Register first product',
      'products.table.product': 'Product',
      'products.table.description': 'Description',
      'products.table.reference': 'Reference',
      'products.table.barcode': 'Barcode',
      'products.table.cost': 'Cost',
      'products.table.price': 'Selling Price',
      'products.table.stock': 'Stock',
      'products.table.minStock': 'Min Stock',
      'products.table.status': 'Status',
      'products.filterTitle': 'Filter catalog',
      'products.filterSearch': 'Description or reference',
      'products.filterStock': 'Stock',
      'products.filterStatus': 'Status',
      'products.filterAll': 'All',
      'products.filterInStock': 'In stock',
      'products.filterLowStock': 'Low stock',
      'products.modal.createTitle': 'Create New Product',
      'products.modal.editTitle': 'Edit Product',
      'products.modal.nameLabel': 'Product Name',
      'products.modal.refLabel': 'Reference / SKU',
      'products.modal.barcodeLabel': 'Barcode',
      'products.modal.costLabel': 'Unit Cost ($)',
      'products.modal.priceLabel': 'Selling Price ($)',
      'products.modal.stockLabel': 'Initial Stock',
      'products.modal.minStockLabel': 'Min Stock Threshold',
      'products.modal.categoryLabel': 'Category',
      'products.modal.saveBtn': 'Save Product',
      'products.modal.cancelBtn': 'Cancel',

      // Inventory
      'inventory.title': 'Inventory & Warehouses',
      'inventory.subtitle': 'Monitor stock levels, log inbound/outbound movements, and reconcile inventory differences.',
      'inventory.levelsTab': 'Stock Levels',
      'inventory.movementsTab': 'Movement Logs',
      'inventory.adjustStock': 'Adjust Stock',
      'inventory.movementType': 'Movement Type',
      'inventory.inbound': 'Inbound (+)',
      'inventory.outbound': 'Outbound (-)',
      'inventory.adjustment': 'Stock Adjustment',
      'inventory.reason': 'Reason / Concept',
      'inventory.quantity': 'Quantity',
      'inventory.warehouse': 'Warehouse',
      'inventory.table.product': 'Product',
      'inventory.table.warehouse': 'Warehouse',
      'inventory.table.onHand': 'On Hand',
      'inventory.table.committed': 'Committed',
      'inventory.table.available': 'Available',
      'inventory.modal.title': 'New Inventory Movement',

      // Customers
      'customers.title': 'Customers directory',
      'customers.subtitle': 'Manage accounts, update profiles, and review contacts',
      'customers.new': 'New customer',
      'customers.emptyTitle': 'No customers registered yet',
      'customers.emptyBody': 'Register customer profiles to issue personalized invoices and payments.',
      'customers.first': 'Add first customer',
      'customers.table.name': 'Name',
      'customers.table.identification': 'Tax ID / Document',
      'customers.table.email': 'Email',
      'customers.table.phone': 'Phone',
      'customers.table.status': 'Status',
      'customers.filterTitle': 'Filter customers',
      'customers.filterSearch': 'Name, email or document',
      'customers.filterStatus': 'Status',
      'customers.filterAll': 'All',
      'customers.filterActive': 'Active',
      'customers.filterInactive': 'Inactive',
      'customers.modal.createTitle': 'Register New Customer',
      'customers.modal.editTitle': 'Edit Customer',
      'customers.modal.nameLabel': 'Full Name / Company Name',
      'customers.modal.idLabel': 'Identification (Tax ID)',
      'customers.modal.emailLabel': 'Email Address',
      'customers.modal.phoneLabel': 'Contact Phone',
      'customers.modal.addressLabel': 'Physical Address',
      'customers.modal.saveBtn': 'Save Customer',
      'customers.modal.cancelBtn': 'Cancel',

      // Sales
      'sales.title': 'Sales register',
      'sales.subtitle': 'Record POS sales, check invoices, and verify transactions',
      'sales.new': 'New sale',
      'sales.emptyTitle': 'No sales registered yet',
      'sales.emptyBody': 'Create invoices and track customer payments from this panel.',
      'sales.first': 'Register first sale',
      'sales.table.saleId': 'Sale ID',
      'sales.table.date': 'Date',
      'sales.table.customer': 'Customer',
      'sales.table.unknownCustomer': 'Walk-in Customer',
      'sales.table.total': 'Total',
      'sales.table.paid': 'Paid',
      'sales.table.status': 'Status',
      'sales.status.paid': 'Paid',
      'sales.status.partial': 'Partial',
      'sales.status.pending': 'Pending',
      'sales.status.cancelled': 'Cancelled',
      'sales.filterTitle': 'Filter sales',
      'sales.filterSearch': 'Customer or ID',
      'sales.filterStatus': 'Status',
      'sales.filterAll': 'All',
      'sales.filterProcessed': 'Processed',
      'sales.filterCancelled': 'Cancelled',
      'sales.filterAmount': 'Amount',
      'sales.modal.createTitle': 'Create New Sale',
      'sales.modal.detailTitle': 'Sale Details',
      'sales.modal.selectCustomer': 'Select Customer',
      'sales.modal.paymentMethod': 'Payment Method',
      'sales.modal.addProduct': 'Add Product',
      'sales.modal.items': 'Sold Products',
      'sales.modal.quantity': 'Qty',
      'sales.modal.unitPrice': 'Unit Price',
      'sales.modal.subtotal': 'Subtotal',
      'sales.modal.tax': 'Tax',
      'sales.modal.grandTotal': 'Grand Total',
      'sales.modal.saveSale': 'Process & Issue Sale',
      'sales.modal.invoiceNum': 'Invoice Number',
      'sales.modal.print': 'Print Receipt',

      // Purchases
      'purchases.title': 'Purchases log',
      'purchases.subtitle': 'Record and review supplier restocks, purchase prices, and incoming invoices',
      'purchases.new': 'New purchase',
      'purchases.emptyTitle': 'No purchases logged yet',
      'purchases.emptyBody': 'Register restocking events to track supply costs and inventory levels.',
      'purchases.first': 'Register first purchase',
      'purchases.table.purchaseId': 'Purchase ID',
      'purchases.table.date': 'Date',
      'purchases.table.supplier': 'Supplier',
      'purchases.table.total': 'Total cost',
      'purchases.filterTitle': 'Filter purchases',
      'purchases.filterSearch': 'Supplier or ID',
      'purchases.filterTotal': 'Total',
      'purchases.modal.createTitle': 'Record Supplier Purchase',
      'purchases.modal.supplierLabel': 'Supplier',
      'purchases.modal.docNumLabel': 'Receipt / Invoice No.',
      'purchases.modal.items': 'Purchased Items',
      'purchases.modal.unitCost': 'Unit Cost',
      'purchases.modal.totalCost': 'Total Cost',
      'purchases.modal.saveBtn': 'Save Purchase',

      // Payments
      'payments.title': 'Payments ledger',
      'payments.subtitle': 'Track cash, card and bank payments received from sales or paid out for purchases',
      'payments.new': 'New payment',
      'payments.emptyTitle': 'No payments registered yet',
      'payments.emptyBody': 'Verify customer payments and review cash register records.',
      'payments.first': 'Register first payment',
      'payments.table.paymentId': 'Payment ID',
      'payments.table.date': 'Date',
      'payments.table.reference': 'Reference',
      'payments.table.method': 'Method',
      'payments.table.amount': 'Amount',
      'payments.table.type': 'Type',
      'payments.filterTitle': 'Filter payments',
      'payments.filterSearch': 'Reference, method or ID',
      'payments.filterType': 'Type',
      'payments.filterAll': 'All',
      'payments.filterSale': 'Sale Collection',
      'payments.filterPurchase': 'Supplier Payment',
      'payments.modal.createTitle': 'Register Payment Transaction',
      'payments.modal.typeLabel': 'Transaction Type',
      'payments.modal.methodLabel': 'Payment Method',
      'payments.modal.amountLabel': 'Amount ($)',
      'payments.modal.refLabel': 'Reference / Transaction No.',
      'payments.modal.notesLabel': 'Notes',
      'payments.modal.saveBtn': 'Register Payment',

      // Cash Register
      'cashRegister.title': 'Cash Register & Shifts',
      'cashRegister.subtitle': 'Real-time session openings, closings, cash counting, and cash flow tracking.',
      'cashRegister.openSession': 'Open Register',
      'cashRegister.closeSession': 'Close Register',
      'cashRegister.cashIn': 'Cash Inbound',
      'cashRegister.cashOut': 'Cash Outbound',
      'cashRegister.statusOpen': 'Register Open',
      'cashRegister.statusClosed': 'Register Closed',
      'cashRegister.openingBalance': 'Opening Balance',
      'cashRegister.closingBalance': 'Closing Balance',
      'cashRegister.currentBalance': 'Expected Cash',
      'cashRegister.totalSales': 'Cash Sales',
      'cashRegister.totalInbound': 'Register Inflows',
      'cashRegister.totalOutbound': 'Register Outflows',
      'cashRegister.modal.openTitle': 'Open Cash Register Session',
      'cashRegister.modal.closeTitle': 'Close & Reconcile Register',
      'cashRegister.modal.entryTitle': 'Register Cash Movement',
      'cashRegister.modal.initialCash': 'Starting Cash Fund ($)',
      'cashRegister.modal.actualCash': 'Counted Cash Amount ($)',
      'cashRegister.modal.notes': 'Reconciliation Notes',
      'cashRegister.modal.amount': 'Amount ($)',
      'cashRegister.modal.reason': 'Reason / Justification',

      // Team & Users
      'users.title': 'Team management',
      'users.subtitle': 'Invite your team, update security roles, or deactivate access',
      'users.new': 'Invite member',
      'users.emptyTitle': 'No team members yet',
      'users.emptyBody': 'Start by inviting colleagues to access your company dashboard.',
      'users.table.userId': 'User ID',
      'users.table.name': 'Name',
      'users.table.email': 'Email',
      'users.table.role': 'Role',
      'users.table.status': 'Status',
      'users.filterTitle': 'Filter users',
      'users.filterSearch': 'Name, email or document',
      'users.filterRole': 'Role',
      'users.filterStatus': 'Status',
      'users.filterAll': 'All',
      'users.filterDeleted': 'Deleted',
      'users.roles.admin': 'Administrator',
      'users.roles.manager': 'Manager',
      'users.roles.cashier': 'Cashier',
      'users.roles.stockKeeper': 'Warehouse Keeper',
      'users.modal.inviteTitle': 'Invite New Team Member',
      'users.modal.nameLabel': 'Full Name',
      'users.modal.emailLabel': 'Corporate Email',
      'users.modal.roleLabel': 'Security Role',
      'users.modal.sendInvite': 'Send Invitation',

      // Company
      'company.createTitle': 'Create New Company',
      'company.createSubtitle': 'Set up your SaaS workspace to manage inventory and sales.',
      'company.nameLabel': 'Company Name',
      'company.taxIdLabel': 'Tax ID / Business Registration',
      'company.currencyLabel': 'Primary Currency',
      'company.addressLabel': 'Main Address',
      'company.phoneLabel': 'Business Phone',
      'company.emailLabel': 'Contact Email',
      'company.createBtn': 'Create Company',

      // Pages (Auth & Error)
      'pages.login.title': 'Sign In',
      'pages.login.subtitle': 'Access your CuadreEnv account',
      'pages.login.email': 'Email Address',
      'pages.login.password': 'Password',
      'pages.login.remember': 'Remember me',
      'pages.login.forgotPassword': 'Forgot password?',
      'pages.login.loginBtn': 'Sign In',
      'pages.login.registerPrompt': "Don't have an account?",
      'pages.login.registerBtn': 'Register',
      'pages.register.title': 'Account Registration',
      'pages.register.subtitle': 'Create your company account in minutes',
      'pages.register.name': 'Full Name',
      'pages.register.email': 'Email Address',
      'pages.register.password': 'Password',
      'pages.register.confirmPassword': 'Confirm Password',
      'pages.register.createAccBtn': 'Create Account',
      'pages.acceptInvite.title': 'Accept Invitation',
      'pages.acceptInvite.subtitle': 'Complete your profile to join the team',
      'pages.acceptInvite.password': 'Set Password',
      'pages.acceptInvite.joinBtn': 'Join Team',
      'pages.page404.title': '404 - Page Not Found',
      'pages.page404.message': 'The page you are looking for does not exist or has been moved.',
      'pages.page404.backHome': 'Back to Home',
      'pages.page500.title': '500 - Internal Server Error',
      'pages.page500.message': 'A problem occurred on our servers. We are working to fix it.',
      'pages.page500.backHome': 'Back to Home',

      // Notifications / Toasts
      'notifications.productCreated': 'Product successfully registered.',
      'notifications.productUpdated': 'Product successfully updated.',
      'notifications.customerCreated': 'Customer successfully registered.',
      'notifications.saleCreated': 'Sale successfully processed.',
      'notifications.purchaseCreated': 'Purchase successfully logged.',
      'notifications.paymentCreated': 'Payment successfully logged.',
      'notifications.sessionOpened': 'Cash register session opened.',
      'notifications.sessionClosed': 'Cash register session closed.',
      'notifications.inviteSent': 'Invitation sent via email.',
    },
  };

  t(key: string, params: Record<string, string | number> = {}): string {
    const currentLanguage = this.language();
    const translation =
      this.dictionaries[currentLanguage]?.[key] ??
      this.dictionaries.es?.[key] ??
      key;

    return Object.entries(params).reduce((result, [paramKey, value]) => {
      return result.replaceAll(`{${paramKey}}`, String(value));
    }, translation);
  }

  setLanguage(language: AppLanguage): void {
    this.language.set(language);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(this.storageKey, language);
    }
  }

  private getInitialLanguage(): AppLanguage {
    if (typeof window === 'undefined') {
      return 'es';
    }

    const stored = window.localStorage.getItem(this.storageKey);
    if (!stored || stored !== 'es') {
      try {
        window.localStorage.setItem(this.storageKey, 'es');
      } catch {}
    }
    return 'es';
  }

  getTranslatedNavItems(rawItems: INavData[]): INavData[] {
    return rawItems.map((item) => {
      const copy: INavData = {
        ...item,
        linkProps: {
          routerLinkActiveOptions: { exact: true },
          ...(item.linkProps || {})
        }
      };
      if (item.name) {
        const key = this.getNavKey(item.name);
        copy.name = this.t(key);
      }
      if (item.children) {
        copy.children = this.getTranslatedNavItems(item.children);
      }
      return copy;
    });
  }

  private getNavKey(name: string): string {
    switch (name) {
      case 'Dashboard':
        return 'nav.dashboard';
      case 'SaaS Core':
        return 'nav.saasCore';
      case 'Products':
      case 'Catálogo de Productos':
        return 'nav.products';
      case 'Inventory & Warehouses':
      case 'Inventario y Almacenes':
        return 'nav.inventory';
      case 'Sales Ledger':
      case 'Libro de Ventas':
        return 'nav.sales';
      case 'Customers Directory':
      case 'Directorio de Clientes':
        return 'nav.customers';
      case 'Accounting & Supply':
      case 'Contabilidad y Suministros':
        return 'nav.accountingSupply';
      case 'Purchases Log':
      case 'Registro de Compras':
        return 'nav.purchases';
      case 'Payments Ledger':
      case 'Historial de Pagos':
        return 'nav.payments';
      case 'Cash Register':
      case 'Caja Chica':
        return 'nav.cashRegister';
      case 'Administration':
      case 'Administración':
        return 'nav.administration';
      case 'Team & Users':
      case 'Equipo y Permisos':
        return 'nav.teamUsers';
      case 'Servicios':
        return 'nav.services';
      default:
        return name;
    }
  }
}
