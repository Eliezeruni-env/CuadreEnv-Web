import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { BillingService } from '../../services/billing.service';
import { NotificationService } from '../../../cuadreEnv/services/notification.service';
import {
  FilterPanelComponent,
  type FilterConfig,
  type FilterValues,
  type FilterColumnOption,
} from '../../../cuadreEnv/components/filter-panel/filter-panel.component';
import { KtPaginatorComponent } from '../kt-paginator/kt-paginator.component';
import { SendInvoiceEmailModalComponent } from '../../../../app/shared/components/send-invoice-email-modal/send-invoice-email-modal.component';
import { NcfAlertBannerComponent } from '../ncf-alert-banner/ncf-alert-banner.component';
import {
  WarehouseMovementReceiptModalComponent,
  type MovementReceiptData,
} from '../../../../app/shared/components/warehouse-movement-receipt-modal/warehouse-movement-receipt-modal.component';
import { CompanyService } from '../../../companies/services/company.service';
import { RealtimeAlertService } from '../../../cuadreEnv/services/realtime-alert.service';
import type { Billing } from '../../../../app/models/billing';
import {
  getTodayRDString,
  addDaysRDString,
  getFirstDayOfMonthRDString,
  toRDDateString,
  formatDateTimeInRD,
} from '../../../cuadreEnv/utils/rd-date.util';

@Component({
  selector: 'app-listbilling',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    FilterPanelComponent,
    SendInvoiceEmailModalComponent,
    NcfAlertBannerComponent,
    WarehouseMovementReceiptModalComponent,
  ],
  templateUrl: './listbilling.component.html',
  styleUrls: ['./listbilling.component.scss'],
})
export class ListbillingComponent implements OnInit {
  private router = inject(Router);
  private billingService = inject(BillingService);
  private notificationService = inject(NotificationService);
  private realtimeAlertService = inject(RealtimeAlertService);
  readonly companyService = inject(CompanyService);

  billings = signal<Billing[]>([]);
  isLoading = signal<boolean>(false);

  filterValues = signal<FilterValues>({});

  readonly filterConfig: FilterConfig[] = [
    {
      key: 'search',
      label: 'Búsqueda',
      type: 'text',
      placeholder: 'Buscar cliente, factura o NCF...',
    },
    {
      key: 'datePreset',
      label: 'Fecha',
      type: 'datePreset',
      options: [
        { label: 'Todas las fechas', value: '' },
        { label: 'Hoy', value: 'today' },
        { label: 'Últimos 7 días', value: '7d' },
        { label: 'Este mes', value: 'month' },
      ],
    },
    {
      key: 'status',
      label: 'Estado',
      type: 'select',
      options: [
        { label: 'Todos', value: '' },
        { label: 'Pagada', value: 'pagada' },
        { label: 'Pendiente', value: 'pendiente' },
        { label: 'Anulada', value: 'anulada' },
      ],
    },
    {
      key: 'documentMode',
      label: 'Modalidad',
      type: 'select',
      options: [
        { label: 'Todas las modalidades', value: '' },
        { label: 'Facturación Fiscal (e-CF / NCF)', value: 'fiscal' },
        { label: 'Venta Directa (Sin e-CF)', value: 'non-fiscal' },
      ],
    },
    {
      key: 'origin',
      label: 'Origen',
      type: 'select',
      options: [
        { label: 'Todos los orígenes', value: '' },
        { label: 'Facturación directa', value: 'Facturación directa' },
        { label: 'POS - Caja', value: 'POS' },
      ],
    },
    {
      key: 'amount',
      label: 'Monto',
      type: 'numberRange',
      valuePrefix: 'RD$',
      advanced: true,
    },
    {
      key: 'dateRange',
      label: 'Rango de fechas',
      type: 'dateRange',
      advanced: true,
    },
  ];

  visibleColumns = signal<FilterColumnOption[]>([
    { key: 'invoice', label: 'Factura', visible: true },
    { key: 'date', label: 'Fecha / hora', visible: true },
    { key: 'client', label: 'Cliente', visible: true },
    { key: 'origin', label: 'Origen', visible: true },
    { key: 'total', label: 'Total', visible: true },
    { key: 'paid', label: 'Cobrado', visible: true },
    { key: 'status', label: 'Estado', visible: true },
  ]);

  isColumnVisible(key: string): boolean {
    const col = this.visibleColumns().find((c) => c.key === key);
    return col ? col.visible : true;
  }

  onColumnsChange(cols: FilterColumnOption[]): void {
    this.visibleColumns.set(cols);
  }

  exportBillingsCsv(): void {
    const rows = this.filteredBillings();
    if (!rows.length) {
      this.notificationService.warning('No hay facturas para exportar.');
      return;
    }
    const headers = ['Factura', 'NCF', 'Fecha', 'Cliente', 'Origen', 'Total', 'Estado'];
    const csvRows = rows.map((b) => [
      b.billingNumber || `#${b.id}`,
      b.ncf || '',
      b.creationDate ? formatDateTimeInRD(b.creationDate) : '',
      (b.clientName || 'Consumidor Final').replace(/"/g, '""'),
      b.billingTypeName || 'Facturación directa',
      (Number(b.amountTotal) || 0).toFixed(2),
      b.statusName || 'Pagada',
    ]);
    const csv = [headers, ...csvRows]
      .map((r) => r.map((v) => `"${v}"`).join(','))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `facturas_${getTodayRDString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  currentPage = 1;
  pageSize = 10;

  // Sorting signals
  sortColumn = signal<string>('date');
  sortDirection = signal<'asc' | 'desc'>('desc');

  toggleSort(column: string) {
    if (this.sortColumn() === column) {
      this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortColumn.set(column);
      this.sortDirection.set('asc');
    }
  }

  selectedInvoiceToPrint: Billing | null = null;
  isEmailModalOpen = false;
  selectedInvoiceForEmail: Billing | null = null;

  // Modal Convertir Venta sin e-CF -> Factura Fiscal (e-CF / NCF)
  fiscalizeTarget = signal<Billing | null>(null);
  fiscalizeVoucherTypeId = signal<number>(1); // 1=B02, 2=B01, 3=B15, 4=B14
  fiscalizeRnc = signal<string>('');
  isFiscalizing = signal<boolean>(false);

  openFiscalizeModal(billing: Billing): void {
    this.fiscalizeTarget.set(billing);
    const existingRnc = (billing.clientRnc || '').trim();
    this.fiscalizeRnc.set(existingRnc === '000-0000000-0' ? '' : existingRnc);
    this.fiscalizeVoucherTypeId.set(existingRnc && existingRnc.length >= 9 && existingRnc !== '000-0000000-0' ? 2 : 1);
  }

  closeFiscalizeModal(): void {
    if (this.isFiscalizing()) return;
    this.fiscalizeTarget.set(null);
  }

  async confirmFiscalize(): Promise<void> {
    const target = this.fiscalizeTarget();
    if (!target?.id) return;

    const vType = this.fiscalizeVoucherTypeId();
    const rnc = this.fiscalizeRnc().trim();
    if (vType === 2 && !rnc) {
      this.notificationService.warning('Ingresa el RNC o Cédula para emitir Crédito Fiscal (B01).');
      return;
    }

    this.isFiscalizing.set(true);
    try {
      const res = await this.billingService.fiscalizeBilling(
        target.id,
        vType,
        rnc || undefined,
        target.clientName,
      );
      if (res?.success && res.data) {
        this.billings.update((list) =>
          list.map((item) => (item.id === target.id ? { ...res.data!, showDetail: item.showDetail } : item)),
        );
        this.notificationService.success(
          res.message || 'Venta convertida a factura fiscal (e-CF / NCF) exitosamente.',
        );
        this.fiscalizeTarget.set(null);
      } else {
        this.notificationService.error(res?.message || 'No se pudo convertir la venta a factura fiscal.');
      }
    } catch (e: any) {
      this.notificationService.showApiError(e);
    } finally {
      this.isFiscalizing.set(false);
    }
  }

  // Image 2 Universal Comprobante Modal
  isReceiptModalOpen = signal<boolean>(false);
  selectedReceiptData: MovementReceiptData | null = null;

  readonly filteredBillings = computed(() => {
    let list = this.billings();
    const f = this.filterValues();

    const query = String(f['search'] || '').toLowerCase().trim();
    if (query) {
      list = list.filter(
        (b) =>
          (b.billingNumber || '').toLowerCase().includes(query) ||
          (b.ncf || '').toLowerCase().includes(query) ||
          (b.clientName || '').toLowerCase().includes(query) ||
          (b.billingTypeName || '').toLowerCase().includes(query),
      );
    }

    const docMode = String(f['documentMode'] || '').toLowerCase().trim();
    if (docMode === 'non-fiscal') {
      list = list.filter((b) => Boolean(b.isNonFiscal || b.voucherTypeId === 0));
    } else if (docMode === 'fiscal') {
      list = list.filter((b) => !b.isNonFiscal && b.voucherTypeId !== 0);
    }

    const origin = String(f['origin'] || '').trim();
    if (origin) {
      list = list.filter((b) =>
        (b.billingTypeName || '').toLowerCase().includes(origin.toLowerCase()),
      );
    }

    const status = String(f['status'] || '').toLowerCase().trim();
    if (status) {
      if (status === 'pagada') {
        list = list.filter(
          (b) =>
            !b.hasAFullCreditNote &&
            b.statusId !== 3 &&
            (b.statusId === 1 || (b.statusName || '').toLowerCase().includes('pagada')),
        );
      } else if (status === 'pendiente') {
        list = list.filter(
          (b) =>
            b.statusId === 2 || (b.statusName || '').toLowerCase().includes('pendiente'),
        );
      } else if (status === 'anulada') {
        list = list.filter(
          (b) =>
            b.hasAFullCreditNote ||
            b.statusId === 3 ||
            (b.statusName || '').toLowerCase().includes('anulada'),
        );
      }
    }

    const datePreset = String(f['datePreset'] || '').trim();
    if (datePreset) {
      const todayRD = getTodayRDString();
      if (datePreset === 'today') {
        list = list.filter((b) => toRDDateString(b.creationDate) === todayRD);
      } else if (datePreset === '7d') {
        const sevenDaysAgo = addDaysRDString(-7);
        list = list.filter((b) => toRDDateString(b.creationDate) >= sevenDaysAgo);
      } else if (datePreset === 'month') {
        const startOfMonth = getFirstDayOfMonthRDString();
        list = list.filter((b) => toRDDateString(b.creationDate) >= startOfMonth);
      }
    }

    const minAmt = f['amount_min'];
    if (minAmt !== undefined && minAmt !== null && minAmt !== '') {
      const min = Number(minAmt);
      if (!isNaN(min)) list = list.filter((b) => (Number(b.amountTotal) || 0) >= min);
    }
    const maxAmt = f['amount_max'];
    if (maxAmt !== undefined && maxAmt !== null && maxAmt !== '') {
      const max = Number(maxAmt);
      if (!isNaN(max)) list = list.filter((b) => (Number(b.amountTotal) || 0) <= max);
    }

    const dateFrom = f['dateRange_from'];
    if (dateFrom) {
      const fromStr = toRDDateString(String(dateFrom));
      if (fromStr) list = list.filter((b) => toRDDateString(b.creationDate) >= fromStr);
    }
    const dateTo = f['dateRange_to'];
    if (dateTo) {
      const toStr = toRDDateString(String(dateTo));
      if (toStr) list = list.filter((b) => toRDDateString(b.creationDate) <= toStr);
    }

    const col = this.sortColumn();
    const dir = this.sortDirection();
    return [...list].sort((a, b) => {
      let valA: any = '';
      let valB: any = '';
      switch (col) {
        case 'invoice':
          valA = a.billingNumber || String(a.id || '');
          valB = b.billingNumber || String(b.id || '');
          break;
        case 'date':
          valA = new Date(a.creationDate).getTime() || 0;
          valB = new Date(b.creationDate).getTime() || 0;
          break;
        case 'client':
          valA = (a.clientName || '').toLowerCase();
          valB = (b.clientName || '').toLowerCase();
          break;
        case 'origin':
          valA = (a.billingTypeName || '').toLowerCase();
          valB = (b.billingTypeName || '').toLowerCase();
          break;
        case 'total':
          valA = a.amountTotal || 0;
          valB = b.amountTotal || 0;
          break;
        case 'paid':
          valA = a.amountTotal || 0;
          valB = b.amountTotal || 0;
          break;
        case 'status':
          valA = (a.statusName || '').toLowerCase();
          valB = (b.statusName || '').toLowerCase();
          break;
        default:
          valA = new Date(a.creationDate).getTime() || 0;
          valB = new Date(b.creationDate).getTime() || 0;
      }
      if (valA < valB) return dir === 'asc' ? -1 : 1;
      if (valA > valB) return dir === 'asc' ? 1 : -1;
      return 0;
    });
  });

  readonly pagedBillings = computed(() => {
    const list = this.filteredBillings();
    const start = (this.currentPage - 1) * this.pageSize;
    return list.slice(start, start + this.pageSize);
  });

  ngOnInit() {
    this.loadBillings();
  }

  async loadBillings() {
    this.isLoading.set(true);
    try {
      const res = await this.billingService.getBillings();
      if (res?.success && res.data && res.data.length > 0) {
        this.billings.set(res.data);
      } else {
        const local = this.billingService.getLocalBillings();
        if (local.length > 0) {
          this.billings.set(local);
        } else {
          this.billings.set(this.getSeedBillings());
        }
      }
    } catch (e) {
      console.error('Error loading billings:', e);
      const local = this.billingService.getLocalBillings();
      if (local.length > 0) {
        this.billings.set(local);
      } else {
        this.billings.set(this.getSeedBillings());
      }
    } finally {
      this.isLoading.set(false);
    }
  }

  private getSeedBillings(): Billing[] {
    return [
      {
        id: 88,
        billingNumber: '#88',
        creationDate: new Date('2026-11-21T00:40:00'),
        clientName: 'Consumidor Final',
        clientRnc: 'ID Cliente: 1',
        billingTypeId: 1,
        billingTypeName: 'Facturación directa',
        statusId: 1,
        statusName: 'Pagada',
        amountSubTotal: 1200.0,
        amountItbis: 216.0,
        amountTotal: 1416.0,
        showDetail: true,
        productDetails: [
          {
            id: 1,
            productId: 1,
            productName: 'Coca-Cola Original · COCA-COLA SERVICES SA/NV',
            barCode: '5449000000996',
            quantity: 4,
            price: 300.0,
            discountPercentage: 0,
            subTotal: 1200.0,
            itbisAmount: 216.0,
            totalAmount: 1416.0,
          } as any,
        ],
      } as any,
      {
        id: 87,
        billingNumber: '#87',
        creationDate: new Date('2026-11-21T00:40:00'),
        clientName: 'Consumidor Final',
        clientRnc: 'ID Cliente: General',
        billingTypeId: 2,
        billingTypeName: 'POS - Caja 54',
        statusId: 1,
        statusName: 'Pagada',
        amountSubTotal: 1016.95,
        amountItbis: 183.05,
        amountTotal: 1200.0,
        showDetail: false,
        productDetails: [
          {
            id: 2,
            productId: 1,
            productName: 'Coca-Cola Original',
            barCode: '5449000000996',
            quantity: 4,
            price: 300.0,
            discountPercentage: 0,
            subTotal: 1200.0,
            itbisAmount: 0,
            totalAmount: 1200.0,
          } as any,
        ],
      } as any,
      {
        id: 86,
        billingNumber: '#86',
        creationDate: new Date('2026-11-19T11:45:00'),
        clientName: 'Consumidor Final',
        clientRnc: 'ID Cliente: 1',
        billingTypeId: 1,
        billingTypeName: 'Facturación directa',
        statusId: 1,
        statusName: 'Pagada',
        amountSubTotal: 12000.0,
        amountItbis: 2160.0,
        amountTotal: 14160.0,
        showDetail: false,
      } as any,
      {
        id: 85,
        billingNumber: '#85',
        creationDate: new Date('2026-11-19T11:45:00'),
        clientName: 'Consumidor Final',
        clientRnc: 'ID Cliente: General',
        billingTypeId: 2,
        billingTypeName: 'POS - Caja 54',
        statusId: 1,
        statusName: 'Pagada',
        amountSubTotal: 10169.49,
        amountItbis: 1830.51,
        amountTotal: 12000.0,
        showDetail: false,
      } as any,
    ];
  }

  clearActiveFilters() {
    this.filterValues.set({});
    this.currentPage = 1;
  }

  goToPOS() {
    this.router.navigate(['/pos']);
  }

  async openReceiptModal(billing: Billing): Promise<void> {
    if (
      (!billing.productDetails || billing.productDetails.length === 0) &&
      (!billing.details || billing.details.length === 0) &&
      billing.id
    ) {
      try {
        const res = await this.billingService.getBillingById(billing.id);
        if (res?.success && res.data) {
          const items = res.data.productDetails || res.data.details || [];
          billing.productDetails = items;
          billing.details = items;
          if (res.data.amountSubTotal)
            billing.amountSubTotal = res.data.amountSubTotal;
          if (res.data.amountItbis) billing.amountItbis = res.data.amountItbis;
          if (res.data.amountTotal) billing.amountTotal = res.data.amountTotal;
          if (res.data.isDelivery !== undefined) billing.isDelivery = res.data.isDelivery;
          if (res.data.deliveryAddress !== undefined) billing.deliveryAddress = res.data.deliveryAddress;
          if (res.data.deliveryFee !== undefined) billing.deliveryFee = res.data.deliveryFee;
        }
      } catch {}
    }
    const rawItems = billing.productDetails || billing.details || [];
    const code =
      billing.billingNumber || (billing.ncf ? billing.ncf : `#${billing.id}`);
    const hasDelivery = Boolean(
      billing.isDelivery ||
      (billing.deliveryFee && Number(billing.deliveryFee) > 0) ||
      (billing.deliveryAddress && billing.deliveryAddress.trim().length > 0),
    );
    this.selectedReceiptData = {
      movementCode: code,
      movementType: 'sale',
      statusLabel:
        billing.statusName ||
        (billing.statusId === 1
          ? 'Pagada'
          : billing.statusId === 3
            ? 'Anulada'
            : 'Emitida'),
      title: 'Comprobante de venta y facturación',
      firstColumnHeader: 'COMPROBANTE',
      warehouseName: billing.clientName || 'Consumidor Final',
      secondColumnHeader: 'CLIENTE',
      warehouseLocation: billing.clientRnc
        ? billing.clientRnc
        : 'ID Cliente: General',
      conceptName:
        billing.billingTypeName ||
        (billing.billingTypeId === 1 ? 'Facturación directa' : 'POS - Caja 54'),
      thirdColumnHeader: 'ORIGEN / CONCEPTO',
      conceptDescription: billing.ncf
        ? `NCF: ${billing.ncf}`
        : 'Venta al contado',
      fourthColumnHeader: 'FECHA Y HORA',
      date: new Date(billing.creationDate || Date.now()).toLocaleDateString(
        'es-DO',
        { day: '2-digit', month: '2-digit', year: 'numeric' },
      ),
      time: new Date(billing.creationDate || Date.now()).toLocaleTimeString(
        'es-DO',
        { hour: '2-digit', minute: '2-digit', hour12: true },
      ),
      itemsSectionTitle: 'Artículos vendidos',
      items: rawItems.map((p: any) => ({
        code:
          p.barCode ||
          p.barcode ||
          (p.productId ? `PROD-${p.productId}` : '5449000000996'),
        name: p.productName || p.description || 'Coca-Cola Original',
        description: p.description || 'COCA-COLA SERVICES SA/NV',
        quantity: Number(p.quantity) || 1,
        unitCost: Number(p.price || p.unitCost) || 0,
        totalCost: Number(p.totalAmount || p.quantity * (p.price || 0)) || 0,
      })),
      totalUnits:
        rawItems.reduce(
          (acc: number, item: any) => acc + (Number(item.quantity) || 1),
          0,
        ) || 1,
      subtotalAmount: Number(billing.amountSubTotal) || 0,
      discountAmount: Number(billing.amountDesc) || 0,
      itbisAmount: Number(billing.amountItbis) || 0,
      isDelivery: hasDelivery,
      deliveryAddress: billing.deliveryAddress || '',
      deliveryFee: hasDelivery ? (Number(billing.deliveryFee) || 0) : 0,
      totalCost: Number(billing.amountTotal) || 0,
      footerNote: hasDelivery
        ? 'Venta con envío a domicilio aplicada al inventario y facturación'
        : 'Venta aplicada al inventario y arqueo de caja',
    };
    this.isReceiptModalOpen.set(true);
  }

  onFiltersChange(values: FilterValues) {
    this.filterValues.set({ ...values });
    this.currentPage = 1;
  }

  onPageChange(page: number) {
    this.currentPage = page;
  }

  async toggleDetail(billing: Billing) {
    billing.showDetail = !billing.showDetail;
    if (
      billing.showDetail &&
      (!billing.productDetails || billing.productDetails.length === 0) &&
      (!billing.details || billing.details.length === 0) &&
      billing.id
    ) {
      try {
        const res = await this.billingService.getBillingById(billing.id);
        if (res?.success && res.data) {
          const items = res.data.productDetails || res.data.details || [];
          billing.productDetails = items;
          billing.details = items;
          if (res.data.amountSubTotal)
            billing.amountSubTotal = res.data.amountSubTotal;
          if (res.data.amountItbis) billing.amountItbis = res.data.amountItbis;
          if (res.data.amountTotal) billing.amountTotal = res.data.amountTotal;
          if (res.data.isDelivery !== undefined) billing.isDelivery = res.data.isDelivery;
          if (res.data.deliveryAddress !== undefined) billing.deliveryAddress = res.data.deliveryAddress;
          if (res.data.deliveryFee !== undefined) billing.deliveryFee = res.data.deliveryFee;
        }
      } catch (err) {
        console.error('Error al cargar detalle de factura:', err);
      }
    }
  }

  formatBillingDate(dateValue?: Date | string): string {
    return formatDateTimeInRD(dateValue);
  }

  goToCreate(mode?: 'fiscal' | 'non-fiscal') {
    if (mode) {
      this.router.navigate(['/billing/create'], { queryParams: { mode } });
    } else {
      this.router.navigate(['/billing/create']);
    }
  }

  createCreditNote(billing: Billing) {
    if (
      billing.hasAFullCreditNote ||
      billing.statusId === 3 ||
      (billing as any).notes?.includes('DEVUELTA')
    ) {
      this.notificationService.warning(
        'Esta factura ya tiene una nota de crédito total aplicada.',
      );
      return;
    }
    this.router.navigate(['/credit-notes'], {
      queryParams: {
        billingId: billing.id,
        billingNumber: billing.billingNumber,
      },
    });
  }

  isMobileBilling(b: any): boolean {
    return Boolean(
      b.isMobile ||
      b.originChannel === 'MOBILE' ||
      b.originChannel === 'MOBILE_POS' ||
      b.billingTypeName?.toLowerCase().includes('móvil') ||
      (b.notes && b.notes.toLowerCase().includes('móvil'))
    );
  }

  async printInvoice(billing: Billing) {
    await this.openReceiptModal(billing);
  }

  async viewInvoice(billing: Billing) {
    await this.openReceiptModal(billing);
  }

  copyNcf(ncf?: string) {
    if (!ncf) {
      this.notificationService.warning(
        'Esta factura no tiene un NCF asignado.',
      );
      return;
    }
    navigator.clipboard.writeText(ncf);
    this.notificationService.success(`NCF ${ncf} copiado al portapapeles.`);
  }

  sendEmail(billing: Billing) {
    this.selectedInvoiceForEmail = billing;
    this.isEmailModalOpen = true;
  }

  onEmailModalVisibleChange(visible: boolean) {
    this.isEmailModalOpen = visible;
    if (!visible) {
      this.selectedInvoiceForEmail = null;
    }
  }

  triggerBrowserPrint() {
    setTimeout(() => {
      window.print();
    }, 150);
  }

  requestInvoiceCancellation(billing: Billing) {
    const invNum = billing.billingNumber || `FAC-${billing.id}`;
    const ncf = billing.ncf || '';
    this.realtimeAlertService.triggerInvoiceCancelAttempt(
      invNum,
      ncf,
      billing.amountTotal,
      'Operador Facturación',
    );
    this.notificationService.warning(
      `Alerta de seguridad emitida: Intento de anulación de factura ${invNum}. Notificado de inmediato al administrador.`,
    );
  }
}
