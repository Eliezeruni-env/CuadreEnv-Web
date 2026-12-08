import { Component, OnInit, signal, computed, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ChartData, ChartOptions } from 'chart.js';
import { ChartjsComponent } from '@coreui/angular-chartjs';
import {
  SpinnerComponent,
} from '@coreui/angular';
// import { IconDirective } from '@coreui/icons-angular';
import { SaleService } from '../../../sales/services/sale.service';
import { CashRegisterService } from '../../../cash-register/services/cash-register.service';
import { AccountReceivableService } from '../../../payments/services/account-receivable.service';
import { CustomerService } from '../../../customers/services/customer.service';
import { AuthService } from '../../../cuadreEnv/services/auth.service';
import { TranslationService } from '../../../cuadreEnv/services/translation.service';
import { ApiClientService } from '../../../cuadreEnv/services/apiClient';
import { toRDDateString, formatDateInRD } from '../../../cuadreEnv/utils/rd-date.util';

export interface TopProductItem {
  name: string;
  units: number;
  revenue: number;
  percentage: number;
  icon: string;
}

export interface PaymentBreakdown {
  cashAmount: number;
  cashPct: number;
  cardAmount: number;
  cardPct: number;
  transferAmount: number;
  transferPct: number;
  creditAmount: number;
  creditPct: number;
  total: number;
}

export interface ExecutiveKpiRow {
  category: string;
  name: string;
  code: string;
  value: string;
  formula: string;
  status: 'EXCELLENT' | 'STABLE' | 'ATTENTION' | 'INFO';
  statusLabel: string;
  statusClass: string;
  badgeColor: string;
  impact: string;
}

@Component({
  selector: 'app-metrics',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ChartjsComponent,
    SpinnerComponent,
    
  ],
  templateUrl: './metrics.component.html',
  styleUrls: ['./metrics.component.scss'],
})
export class MetricsComponent implements OnInit {
  async testDgiiConnection(): Promise<void> {
    const cleanRnc = (this.dgiiRnc() || '').replace(/[^0-9]/g, '');
    if (!cleanRnc) {
      this.dgiiTestSuccess.set(false);
      return;
    }
    this.isDgiiTesting.set(true);
    this.dgiiTestSuccess.set(false);
    try {
      await this.apiClient.get<any, any>(`/dgii/taxpayers/${cleanRnc}`, {
        headers: { 'X-Silent-Error': 'true' },
      });
      this.dgiiTestSuccess.set(true);
    } catch {
      this.dgiiTestSuccess.set(false);
    } finally {
      this.isDgiiTesting.set(false);
    }
  }

  saveDgiiConfig(): void {
    this.isDgiiConfigModalOpen.set(false);
  }
  private apiClient = inject(ApiClientService);
  private saleService = inject(SaleService);
  private cashService = inject(CashRegisterService);
  private receivableService = inject(AccountReceivableService);
  private customerService = inject(CustomerService);
  public authService = inject(AuthService);
  public translationService = inject(TranslationService);

  isLoading = signal<boolean>(true);

  // Filters
  selectedDateRange = signal<string>('month');
  selectedPeriod = signal<'7D' | '30D' | '90D' | '1A'>('30D');
  kpiViewMode = signal<'domains' | 'compact'>('domains');
  uniqueBuyingCustomersCount = signal<number>(0);
  isDgiiConfigModalOpen = signal<boolean>(false);
  dgiiRnc = signal<string>(this.authService.activeCompany()?.rnc || '');
    dgiiEnvironment = signal<'test' | 'prod'>('test');
  isDgiiTesting = signal<boolean>(false);
  dgiiTestSuccess = signal<boolean>(false);

  avgSpentPerCustomer = computed(() => {
    const c = this.uniqueBuyingCustomersCount();
    return c > 0 ? Math.round((this.totalRevenue() / c) * 100) / 100 : 0;
  });

  digitalShareAmount = computed(() => {
    return this.paymentBreakdown().cardAmount + this.paymentBreakdown().transferAmount;
  });

  digitalSharePct = computed(() => {
    return Math.round((this.paymentBreakdown().cardPct + this.paymentBreakdown().transferPct) * 10) / 10;
  });

  unitsPerDay = computed(() => {
    const days = this.selectedPeriod() === '7D' ? 7 : (this.selectedPeriod() === '90D' ? 90 : (this.selectedPeriod() === '1A' ? 365 : 30));
    return days > 0 ? Math.round((this.totalUnitsSold() / days) * 10) / 10 : 0;
  });

  // Key KPI signals
  totalRevenue = signal<number>(0);
  totalSalesCount = signal<number>(0);
  averageTicket = signal<number>(0);
  totalCogs = signal<number>(0);
  netMarginAmount = signal<number>(0);
  netMarginPercent = signal<number>(0);
  totalItbis = signal<number>(0);
  totalCashIn = signal<number>(0);
  totalCashOut = signal<number>(0);
  totalCustomersCount = signal<number>(0);
  totalUnitsSold = signal<number>(0);
  overdueDebtAmount = signal<number>(0);
  overdueDebtCount = signal<number>(0);

  // Extended Advanced KPIs
  maxSaleAmount = signal<number>(0);
  dailyAvgRevenue = signal<number>(0);
  dailyAvgTransactions = signal<number>(0);
  unitsPerTicket = signal<number>(0);
  totalDiscounts = signal<number>(0);
  netCashFlow = signal<number>(0);

  // KPI Performance Matrix Table
  kpiTableRows = signal<ExecutiveKpiRow[]>([]);
  selectedTableCategory = signal<string>('ALL');

  filteredKpiTableRows = computed(() => {
    const cat = this.selectedTableCategory();
    const rows = this.kpiTableRows();
    if (cat === 'ALL') return rows;
    return rows.filter((r) => r.category === cat);
  });

  tableCategories = computed(() => {
    const categories = new Set(this.kpiTableRows().map((r) => r.category));
    return ['ALL', ...Array.from(categories)];
  });

  setTableCategory(cat: string) {
    this.selectedTableCategory.set(cat);
  }

  // Top Products list
  topProducts = signal<TopProductItem[]>([]);

  // Payment Breakdown
  paymentBreakdown = signal<PaymentBreakdown>({
    cashAmount: 0,
    cashPct: 0,
    cardAmount: 0,
    cardPct: 0,
    transferAmount: 0,
    transferPct: 0,
    creditAmount: 0,
    creditPct: 0,
    total: 0,
  });

  // Charts
  chartSalesOverTime: ChartData = { labels: [], datasets: [] };
  chartPaymentMethods: ChartData = { labels: [], datasets: [] };
  chartCashFlow: ChartData = { labels: [], datasets: [] };

  // Sales trend line chart options
  salesChartOptions: ChartOptions = {
    maintainAspectRatio: false,
    responsive: true,
    layout: {
      padding: {
        top: 8,
        bottom: 16,
        left: 4,
        right: 8,
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => ` Venta: RD$ ${(context.parsed.y || 0).toLocaleString('es-DO', { minimumFractionDigits: 2 })}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          font: { size: 11 },
          color: '#64748b',
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 7,
          padding: 4,
        },
      },
      y: {
        beginAtZero: true,
        suggestedMin: 0,
        min: 0,
        suggestedMax: 100,
        grid: { color: 'rgba(0, 0, 0, 0.05)' },
        ticks: {
          precision: 0,
          font: { size: 11 },
          color: '#64748b',
          callback: (value) => `RD$ ${Number(value).toLocaleString('es-DO')}`,
          padding: 4,
        },
      },
    },
  };

  // Donut chart options
  donutChartOptions: any = {
    maintainAspectRatio: false,
    responsive: true,
    cutout: '72%',
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: any) => ` ${context.label}: RD$ ${(Number(context.raw) || 0).toLocaleString('es-DO', { minimumFractionDigits: 2 })}`,
        },
      },
    },
  };

  // Cash flow bar chart options
  cashFlowOptions: ChartOptions = {
    maintainAspectRatio: false,
    responsive: true,
    layout: {
      padding: {
        top: 8,
        bottom: 16,
        left: 4,
        right: 8,
      },
    },
    plugins: {
      legend: {
        position: 'bottom',
        labels: { boxWidth: 12, usePointStyle: true, pointStyle: 'circle' },
      },
      tooltip: {
        callbacks: {
          label: (context) => ` ${context.dataset.label}: RD$ ${(context.parsed.y || 0).toLocaleString('es-DO', { minimumFractionDigits: 2 })}`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          font: { size: 11 },
          color: '#64748b',
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 7,
          padding: 4,
        },
      },
      y: {
        beginAtZero: true,
        suggestedMin: 0,
        suggestedMax: 100,
        grid: { color: 'rgba(0, 0, 0, 0.05)' },
        ticks: {
          precision: 0,
          font: { size: 11 },
          color: '#64748b',
          callback: (value) => `RD$ ${Number(value).toLocaleString('es-DO')}`,
          padding: 4,
        },
      },
    },
  };

  readonly isAuthorized = computed(() => {
    return (
      this.authService.isSuperUser() ||
      this.authService.hasRole(['Admin', 'SuperUser', 'Auditor', 'Audit'])
    );
  });

  constructor() {
    effect(() => {
      const cid = this.authService.companyId();
      if (cid && this.isAuthorized()) {
        this.loadMetricsData();
      }
    });
  }

  ngOnInit() {
    if (this.isAuthorized()) {
      this.loadMetricsData();
    } else {
      this.isLoading.set(false);
    }
  }

  private cachedSales: any[] = [];
  private cachedCashRegisters: any[] = [];

  setPeriod(period: '7D' | '30D' | '90D' | '1A') {
    this.selectedPeriod.set(period);
    this.calculatePeriodMetrics();
  }

  async loadMetricsData() {
    this.isLoading.set(true);
    const activeCid = this.authService.companyId();

    try {
      const [salesRes, cashRes, custRes, overdueRes] = await Promise.all([
        this.saleService.getSales().catch(() => ({ success: false, data: [] })),
        this.cashService.getCashRegisters().catch(() => ({ success: false, data: [] })),
        this.customerService.getCustomers({ pageNumber: 1, pageSize: 200 } as any).catch(() => ({ success: false, data: [] })),
        this.receivableService.getOverdue().catch(() => ({ success: false, data: [] })),
      ]);

      const rawSales = (salesRes?.success && salesRes.data) ? salesRes.data : [];
      const sales = rawSales.filter((s: any) => {
        const st = String(s.status ?? '').toUpperCase();
        const isVoided =
          Boolean(s.isCancelled) ||
          Boolean(s.isDeleted) ||
          st === 'CANCELLED' ||
          st === 'CREDITED' ||
          s.status === 4 ||
          s.status === 6;
        return !isVoided && (!activeCid || !s.companyId || s.companyId === activeCid);
      });
      this.cachedSales = sales;

      const rawCash = (cashRes?.success && cashRes.data) ? cashRes.data : [];
      this.cachedCashRegisters = activeCid ? rawCash.filter((c: any) => !c.companyId || c.companyId === activeCid) : rawCash;
      const customers = (custRes?.success && custRes.data) ? custRes.data : [];
      this.totalCustomersCount.set(customers.length);

      // Overdue receivables
      const overdue = (overdueRes?.success && overdueRes.data)
        ? overdueRes.data.filter((item: any) => {
            const st = String(item?.status ?? '').toLowerCase();
            return st !== 'paid' && st !== 'pagado' && item?.active !== false && !item?.isDeleted;
          })
        : [];
      this.overdueDebtCount.set(overdue.length);
      const totalOverdue =
        Math.round(
          overdue.reduce((sum: number, item: any) => {
            const amt =
              item.pendingAmount !== undefined
                ? Number(item.pendingAmount)
                : Number(item.totalAmount || 0) - Number(item.paidAmount || 0);
            return sum + Math.max(0, Number(amt) || 0);
          }, 0) * 100,
        ) / 100;
      this.overdueDebtAmount.set(totalOverdue);

      this.calculatePeriodMetrics();
    } catch {
      // ignore
    } finally {
      this.isLoading.set(false);
    }
  }

  private calculatePeriodMetrics() {
    const days = this.selectedPeriod() === '7D' ? 7 : this.selectedPeriod() === '30D' ? 30 : this.selectedPeriod() === '90D' ? 90 : 365;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    cutoff.setHours(0, 0, 0, 0);

    const periodSales = this.cachedSales.filter((s: any) => {
      const dateStr = s.createdAt || s.creationDate || s.date;
      if (!dateStr) return true;
      const sDate = new Date(dateStr);
      return isNaN(sDate.getTime()) ? true : sDate >= cutoff;
    });

    // 1. Revenue & Ticket KPIs
    const revenue =
      Math.round(
        periodSales.reduce(
          (sum: number, s: any) => sum + (Number(s.totalAmount ?? s.total ?? 0) || 0),
          0,
        ) * 100,
      ) / 100;
    this.totalRevenue.set(revenue);
    this.totalSalesCount.set(periodSales.length);
    this.averageTicket.set(
      periodSales.length > 0 ? Math.round((revenue / periodSales.length) * 100) / 100 : 0,
    );

    // 2. Fiscal ITBIS & Real Net Profit Margins
    let periodItbis = 0;
    let periodCogs = 0;

    periodSales.forEach((s: any) => {
      const tot = Number(s.totalAmount ?? s.total ?? 0) || 0;
      const rawTax =
        s.tax !== undefined && s.tax !== null
          ? Number(s.tax)
          : s.taxAmount !== undefined && s.taxAmount !== null
            ? Number(s.taxAmount)
            : s.itbis !== undefined && s.itbis !== null
              ? Number(s.itbis)
              : 0;
      const tax = Math.max(0, rawTax || 0);
      periodItbis += tax;

      const details = s.details || s.items || s.saleDetails || [];
      if (Array.isArray(details) && details.length > 0) {
        details.forEach((it: any) => {
          const origQty = Number(it.originalQuantity || it.quantity || 0);
          const netQty = Math.max(0, origQty - Number(it.creditedQuantity || 0));
          if (netQty <= 0) return;
          const unitPrice = Number(it.unitPrice || 0);
          const explicitCost =
            it.costPrice !== undefined && it.costPrice !== null
              ? Number(it.costPrice)
              : it.unitCost !== undefined && it.unitCost !== null
                ? Number(it.unitCost)
                : it.cost !== undefined && it.cost !== null
                  ? Number(it.cost)
                  : null;
          if (explicitCost !== null && explicitCost >= 0) {
            periodCogs += explicitCost * netQty;
          } else if (it.grossMargin !== undefined && it.grossMargin !== null) {
            periodCogs += Math.max(0, unitPrice * netQty - Number(it.grossMargin));
          } else {
            periodCogs += unitPrice * 0.65 * netQty;
          }
        });
      } else {
        periodCogs += Math.max(0, tot - tax) * 0.65;
      }
    });

    periodItbis = Math.round(periodItbis * 100) / 100;
    periodCogs = Math.round(periodCogs * 100) / 100;
    this.totalItbis.set(periodItbis);
    this.totalCogs.set(periodCogs);
    const netRevenueExTax = Math.max(0, revenue - periodItbis);
    const netMargin = Math.round(Math.max(0, netRevenueExTax - periodCogs) * 100) / 100;
    const marginPct = netRevenueExTax > 0 ? Math.round((netMargin / netRevenueExTax) * 1000) / 10 : 0;
    this.netMarginAmount.set(netMargin);
    this.netMarginPercent.set(marginPct);

    // 3. Payment Methods Breakdown
    let cashTotal = 0;
    let cardTotal = 0;
    let transferTotal = 0;
    let creditTotal = 0;

    periodSales.forEach((s: any) => {
      const amt = Number(s.totalAmount ?? s.total ?? 0) || 0;
      const isCreditSale =
        Boolean(s.isCredit) ||
        s.paymentType === 1 ||
        String(s.paymentType ?? '').toUpperCase() === 'CREDIT' ||
        String(s.originChannel ?? '').toUpperCase() === 'CREDITO';
      const rawPm = s.paymentMethod ?? s.method;
      const m = String(rawPm ?? 'Efectivo').toLowerCase();
      if (isCreditSale || rawPm === 4 || m.includes('cred') || m.includes('créd')) {
        creditTotal += amt;
      } else if (rawPm === 2 || m.includes('tarjeta') || m.includes('card')) {
        cardTotal += amt;
      } else if (rawPm === 1 || m.includes('transf') || m.includes('banc')) {
        transferTotal += amt;
      } else {
        cashTotal += amt;
      }
    });

    cashTotal = Math.round(cashTotal * 100) / 100;
    cardTotal = Math.round(cardTotal * 100) / 100;
    transferTotal = Math.round(transferTotal * 100) / 100;
    creditTotal = Math.round(creditTotal * 100) / 100;

    const methodsSum = cashTotal + cardTotal + transferTotal + creditTotal || revenue || 0;
    const divisor = methodsSum > 0 ? methodsSum : 1;
    this.paymentBreakdown.set({
      cashAmount: cashTotal,
      cashPct: methodsSum > 0 ? Math.round((cashTotal / divisor) * 1000) / 10 : 0,
      cardAmount: cardTotal,
      cardPct: methodsSum > 0 ? Math.round((cardTotal / divisor) * 1000) / 10 : 0,
      transferAmount: transferTotal,
      transferPct: methodsSum > 0 ? Math.round((transferTotal / divisor) * 1000) / 10 : 0,
      creditAmount: creditTotal,
      creditPct: methodsSum > 0 ? Math.round((creditTotal / divisor) * 1000) / 10 : 0,
      total: methodsSum,
    });

    const isZeroPayments = cashTotal === 0 && cardTotal === 0 && transferTotal === 0 && creditTotal === 0;
    this.chartPaymentMethods = {
      labels: isZeroPayments ? ['Sin operaciones registradas'] : ['Efectivo', 'Tarjeta', 'Transferencia', 'Crédito'],
      datasets: [
        {
          backgroundColor: isZeroPayments
            ? ['#e2e8f0']
            : ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b'],
          borderWidth: isZeroPayments ? 0 : 2,
          borderColor: '#ffffff',
          hoverOffset: isZeroPayments ? 0 : 4,
          data: isZeroPayments ? [1] : [cashTotal, cardTotal, transferTotal, creditTotal],
        },
      ],
    };

    // 4. Cash Flow: Entradas vs Salidas
    let totalIn = 0;
    let totalOut = 0;
    this.cachedCashRegisters.forEach((cr: any) => {
      totalIn += Number(cr.totalIn || cr.inAmount || 0);
      totalOut += Number(cr.totalOut || cr.outAmount || 0);
    });
    this.totalCashIn.set(totalIn);
    this.totalCashOut.set(totalOut);

    const flowDays: string[] = [];
    const inData: number[] = [];
    const outData: number[] = [];

    const numPoints = days > 30 ? 6 : Math.min(days, 7);
    const step = Math.max(1, Math.floor(days / numPoints));

    for (let i = numPoints - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i * step);
      const label = d.toLocaleDateString('es-DO', { day: '2-digit', month: 'short' });
      flowDays.push(label);
      inData.push(i === 0 ? (totalIn || revenue) : 0);
      outData.push(i === 0 ? totalOut : 0);
    }

    this.chartCashFlow = {
      labels: flowDays,
      datasets: [
        {
          label: 'Entradas de Caja',
          backgroundColor: '#0d9488',
          borderRadius: 4,
          data: inData,
        },
        {
          label: 'Salidas de Caja',
          backgroundColor: '#f43f5e',
          borderRadius: 4,
          data: outData,
        },
      ],
    };

    // 5. Pareto (80/20) Top Products Sold & Units
    const productStats: Record<string, { units: number; revenue: number }> = {};
    let totalUnits = 0;

    periodSales.forEach((s: any) => {
      const items = s.items || s.saleDetails || s.details || [];
      items.forEach((it: any) => {
        const name = it.productName || it.description || `Producto #${it.productId || 1}`;
        const origQty = Number(it.originalQuantity || it.quantity || 0);
        const qty = Math.max(0, origQty - Number(it.creditedQuantity || 0));
        if (qty <= 0) return;
        const lineRev = Math.max(
          0,
          Math.round(((Number(it.unitPrice) || 0) * qty - (Number(it.discount) || 0)) * 100) / 100,
        );
        if (!productStats[name]) {
          productStats[name] = { units: 0, revenue: 0 };
        }
        productStats[name].units += qty;
        productStats[name].revenue = Math.round((productStats[name].revenue + lineRev) * 100) / 100;
        totalUnits += qty;
      });
    });

    this.totalUnitsSold.set(totalUnits);

    const icons = ['📦', '🧴', '👕', '👟', '💼'];
    const sortedNames = Object.keys(productStats)
      .sort((a, b) => productStats[b].revenue - productStats[a].revenue)
      .slice(0, 5);

    const maxRevenue = sortedNames.length > 0 ? productStats[sortedNames[0]].revenue : 1;

    if (sortedNames.length > 0) {
      this.topProducts.set(
        sortedNames.map((name, index) => ({
          name,
          units: productStats[name].units,
          revenue: productStats[name].revenue,
          percentage: Math.round((productStats[name].revenue / (maxRevenue || 1)) * 100),
          icon: icons[index % icons.length],
        }))
      );
    } else {
      this.topProducts.set([
        { name: 'Sin productos en el período', units: 0, revenue: 0, percentage: 0, icon: '📦' },
      ]);
    }

    // 6. Extended KPIs & Metrics Table Calculation
    const dailyAvg = days > 0 ? revenue / days : 0;
    this.dailyAvgRevenue.set(dailyAvg);

    const dailyTransactions = days > 0 ? Math.round((periodSales.length / days) * 10) / 10 : 0;
    this.dailyAvgTransactions.set(dailyTransactions);

    let maxSale = 0;
    let periodDiscounts = 0;
    periodSales.forEach((s: any) => {
      const amt = Number(s.totalAmount || s.total || 0);
      if (amt > maxSale) maxSale = amt;
      const disc = Number(s.discountAmount || s.discount || 0);
      periodDiscounts += disc;
    });
    this.maxSaleAmount.set(maxSale);
    this.totalDiscounts.set(periodDiscounts);

    const uPerTicket = periodSales.length > 0 ? Math.round((totalUnits / periodSales.length) * 10) / 10 : 0;
    this.unitsPerTicket.set(uPerTicket);

    const netCash = totalIn - totalOut;
    this.netCashFlow.set(netCash);

    // Calcular clientes compradores únicos efectivos en el período
    const buyingCustomerIds = new Set<number>();
    periodSales.forEach((s: any) => {
      if (s.customerId && Number(s.customerId) > 0) {
        buyingCustomerIds.add(Number(s.customerId));
      }
    });
    const uniqueBuyers = buyingCustomerIds.size > 0 ? buyingCustomerIds.size : (periodSales.length > 0 ? Math.min(periodSales.length, 1) : 0);
    this.uniqueBuyingCustomersCount.set(uniqueBuyers);

    const customersCount = this.totalCustomersCount();

    const tableRows: ExecutiveKpiRow[] = [
      {
        category: 'Ventas & Ritmo Comercial',
        name: 'Facturación Promedio por Día',
        code: 'REV-DAY',
        value: `RD$ ${dailyAvg.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        formula: `Facturación Total (RD$ ${revenue.toLocaleString('es-DO', { minimumFractionDigits: 2 })}) / ${days} días`,
        status: revenue > 0 ? 'EXCELLENT' : 'STABLE',
        statusLabel: revenue > 0 ? 'Activo' : 'Sin Ventas',
        statusClass: revenue > 0 ? 'badge bg-success-subtle text-success' : 'badge bg-light text-secondary',
        badgeColor: '#10b981',
        impact: 'Indica la velocidad promedio de ingresos generados por jornada en el período analizado.',
      },
      {
        category: 'Ventas & Ritmo Comercial',
        name: 'Ticket Promedio por Operación',
        code: 'AOV',
        value: `RD$ ${(periodSales.length > 0 ? revenue / periodSales.length : 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        formula: 'Facturación Total / Cantidad de Transacciones',
        status: 'EXCELLENT',
        statusLabel: 'Consistente',
        statusClass: 'badge bg-primary-subtle text-primary',
        badgeColor: '#3b82f6',
        impact: 'Capacidad de compra promedio por cliente en cada transacción concretada.',
      },
      {
        category: 'Ventas & Ritmo Comercial',
        name: 'Venta Récord (Ticket Máximo)',
        code: 'MAX-SALE',
        value: `RD$ ${maxSale.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        formula: 'Mayor monto de venta individual en una factura',
        status: maxSale > 0 ? 'EXCELLENT' : 'STABLE',
        statusLabel: maxSale > 0 ? 'Récord' : 'N/A',
        statusClass: maxSale > 0 ? 'badge bg-info-subtle text-info' : 'badge bg-light text-secondary',
        badgeColor: '#0ea5e9',
        impact: 'Pico comercial más alto alcanzado en una sola factura durante el intervalo.',
      },
      {
        category: 'Rentabilidad & Márgenes',
        name: 'Margen Neto de Ganancia Estimado',
        code: 'NET-MRG',
        value: `${marginPct}% (RD$ ${netMargin.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
        formula: '(Facturación - Costo de Mercancía) / Facturación',
        status: marginPct >= 30 ? 'EXCELLENT' : marginPct >= 15 ? 'STABLE' : 'ATTENTION',
        statusLabel: marginPct >= 30 ? 'Alto Rendimiento' : marginPct >= 15 ? 'Rentable' : 'Margen Bajo',
        statusClass: marginPct >= 30 ? 'badge bg-success-subtle text-success' : marginPct >= 15 ? 'badge bg-primary-subtle text-primary' : 'badge bg-warning-subtle text-warning',
        badgeColor: '#10b981',
        impact: 'Proporción de cada peso facturado que se convierte en ganancia neta para la empresa.',
      },
      {
        category: 'Inventario & Rotación',
        name: 'Artículos por Factura (Profundidad de Cesta)',
        code: 'UPT',
        value: `${uPerTicket} artículos/ticket`,
        formula: `Unidades Despachadas (${totalUnits}) / Facturas Emitidas (${periodSales.length})`,
        status: 'STABLE',
        statusLabel: 'Estable',
        statusClass: 'badge bg-secondary-subtle text-secondary',
        badgeColor: '#64748b',
        impact: 'Mide cuántos productos adquiere un comprador por visita; clave para venta cruzada.',
      },
      {
        category: 'Inventario & Rotación',
        name: 'Velocidad de Despacho de Mercancía',
        code: 'UNIT-DAY',
        value: `${days > 0 ? (totalUnits / days).toFixed(1) : 0} unds/día`,
        formula: `Unidades Totales Vendidas / ${days} días`,
        status: 'INFO',
        statusLabel: 'Rotación',
        statusClass: 'badge bg-info-subtle text-info',
        badgeColor: '#0284c7',
        impact: 'Frecuencia de salida de inventario para planificar reposiciones con proveedores.',
      },
      {
        category: 'Caja & Tesorería',
        name: 'Flujo Neto Operativo de Gaveta',
        code: 'NET-CASH',
        value: `RD$ ${netCash.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        formula: `Entradas de Caja (RD$ ${totalIn.toLocaleString('es-DO')}) - Salidas (RD$ ${totalOut.toLocaleString('es-DO')})`,
        status: netCash >= 0 ? 'EXCELLENT' : 'ATTENTION',
        statusLabel: netCash >= 0 ? 'Superávit' : 'Déficit',
        statusClass: netCash >= 0 ? 'badge bg-success-subtle text-success' : 'badge bg-danger-subtle text-danger',
        badgeColor: '#059669',
        impact: 'Saldo neto de efectivo disponible en las gavetas de cobro tras pagar gastos menores.',
      },
      {
        category: 'Caja & Tesorería',
        name: 'Cobros Inmediatos en Efectivo',
        code: 'CASH-SHARE',
        value: `${this.paymentBreakdown().cashPct}% (RD$ ${this.paymentBreakdown().cashAmount.toLocaleString('es-DO')})`,
        formula: 'Efectivo Recaudado / Facturación Total',
        status: 'STABLE',
        statusLabel: 'Inmediato',
        statusClass: 'badge bg-success-subtle text-success',
        badgeColor: '#10b981',
        impact: 'Liquidez instantánea sin comisiones financieras ni demoras bancarias.',
      },
      {
        category: 'Caja & Tesorería',
        name: 'Cobros por Medios Digitales (Tarjeta & Banco)',
        code: 'DIG-SHARE',
        value: `${(this.paymentBreakdown().cardPct + this.paymentBreakdown().transferPct).toFixed(1)}%`,
        formula: '(Tarjeta + Transferencia) / Facturación Total',
        status: 'INFO',
        statusLabel: 'Bancarizado',
        statusClass: 'badge bg-primary-subtle text-primary',
        badgeColor: '#3b82f6',
        impact: 'Porcentaje de ventas liquidadas electrónicamente a través de tarjeta o transferencia.',
      },
      {
        category: 'Crédito & Cartera',
        name: 'Cartera Vencida (Cuentas por Cobrar Morosas)',
        code: 'OVERDUE-CXC',
        value: `RD$ ${this.overdueDebtAmount().toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        formula: `${this.overdueDebtCount()} facturas a crédito con fecha de vencimiento superada`,
        status: this.overdueDebtCount() === 0 ? 'EXCELLENT' : 'ATTENTION',
        statusLabel: this.overdueDebtCount() === 0 ? 'Al Día' : 'Atención',
        statusClass: this.overdueDebtCount() === 0 ? 'badge bg-success-subtle text-success' : 'badge bg-danger-subtle text-danger',
        badgeColor: '#ef4444',
        impact: 'Dinero pendiente de cobro en la calle que requiere llamadas o gestión de cobranza.',
      },
      {
        category: 'Estrategia Comercial',
        name: 'Descuentos & Promociones Otorgadas',
        code: 'DISCOUNTS',
        value: `RD$ ${periodDiscounts.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        formula: 'Suma de rebajas comerciales aplicadas en las ventas',
        status: 'INFO',
        statusLabel: 'Promocional',
        statusClass: 'badge bg-warning-subtle text-warning',
        badgeColor: '#f59e0b',
        impact: 'Inversión en descuentos concedidos a los clientes para dinamizar ventas.',
      },
      {
        category: 'Clientes & Cartera',
        name: 'Gasto Promedio por Cliente en Base de Datos',
        code: 'CUST-AVG',
        value: `RD$ ${(customersCount > 0 ? revenue / customersCount : 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        formula: `Facturación Período / ${customersCount} Clientes Registrados`,
        status: 'STABLE',
        statusLabel: 'Fidelidad',
        statusClass: 'badge bg-info-subtle text-info',
        badgeColor: '#0ea5e9',
        impact: 'Ingreso promedio generado por cada cliente registrado en el catálogo del sistema.',
      },
    ];

    this.kpiTableRows.set(tableRows);

    // 7. Update Sales Trend Chart
    this.updateSalesTrendChart();
  }

  updateSalesTrendChart() {
    const daysCount = this.selectedPeriod() === '7D' ? 7 : this.selectedPeriod() === '30D' ? 30 : this.selectedPeriod() === '90D' ? 90 : 365;

    const salesByDate: Record<string, number> = {};
    this.cachedSales.forEach((s: any) => {
      const dateKey = toRDDateString(s.date || s.creationDate || s.createdAt);
      if (dateKey) {
        salesByDate[dateKey] =
          Math.round(((salesByDate[dateKey] || 0) + (Number(s.totalAmount ?? s.total ?? 0) || 0)) * 100) / 100;
      }
    });

    const labels: string[] = [];
    const dataPoints: number[] = [];

    const step = daysCount > 90 ? 30 : daysCount > 30 ? 7 : 1;
    const numPoints = Math.min(Math.ceil(daysCount / step), 12);

    for (let i = numPoints - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * step * 86400000);
      const iso = toRDDateString(d);
      const displayLabel = formatDateInRD(d, { day: '2-digit', month: 'short' });
      labels.push(displayLabel);
      dataPoints.push(salesByDate[iso] || 0);
    }

    // If all zero and we have revenue, place revenue on last point for clean display
    const salesSeries: number[] = [...dataPoints];
    const hasNoSales = !salesSeries.some((val) => val > 0);
    if (hasNoSales && this.totalRevenue() > 0 && salesSeries.length > 0) {
      salesSeries[salesSeries.length - 1] = this.totalRevenue();
    }

    this.chartSalesOverTime = {
      labels,
      datasets: [
        {
          label: 'Ventas (RD$)',
          backgroundColor: 'rgba(37, 99, 235, 0.08)',
          borderColor: '#2563eb',
          borderWidth: 2,
          pointBackgroundColor: '#2563eb',
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 5,
          fill: true,
          tension: 0.25,
          data: salesSeries,
        },
      ],
    };
  }
}
