import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  InventoryIntelligenceService,
  ReorderSuggestion,
  DeadStockItem,
  GrossProfitMetric,
} from '../../services/inventory-intelligence.service';
import { NotificationService } from '../../../cuadreEnv/services/notification.service';
import { PurchaseService } from '../../../purchases/services/purchase.service';
import { PurchaseOrderReceiptService } from '../../../purchases/services/purchase-order-receipt.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-inventory-intelligence',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './inventory-intelligence.component.html',
  styleUrls: ['./inventory-intelligence.component.scss'],
})
export class InventoryIntelligenceComponent implements OnInit {
  private readonly intelligenceService = inject(InventoryIntelligenceService);
  private readonly notificationService = inject(NotificationService);
  private readonly purchaseService = inject(PurchaseService, { optional: true });
  private readonly poReceiptService = inject(PurchaseOrderReceiptService, { optional: true });
  private readonly router = inject(Router);

  isLoading = signal<boolean>(false);
  selectedTab = signal<'REORDER' | 'DEAD_STOCK' | 'PROFIT'>('REORDER');
  analysisDays = signal<number>(30);

  reorderSuggestions = signal<ReorderSuggestion[]>([]);
  deadStockItems = signal<DeadStockItem[]>([]);
  profitMetrics = signal<GrossProfitMetric>({
    totalSalesNet: 0,
    totalCogs: 0,
    grossProfit: 0,
    grossMarginPercent: 0,
  });

  // Filtros
  searchTerm = signal<string>('');
  urgencyFilter = signal<string>('ALL');
  warehouseFilter = signal<string>('ALL');

  // Checkboxes
  selectedProductIds = signal<Set<number>>(new Set());

  // KPIs Calculados
  readonly totalPurchaseInvestment = computed(() => {
    return this.reorderSuggestions().reduce((acc, r) => acc + r.estimatedInvestment, 0);
  });

  readonly criticalProductsCount = computed(() => {
    return this.reorderSuggestions().filter((r) => r.urgency === 'CRITICAL').length;
  });

  readonly totalImmobilizedCapital = computed(() => {
    return this.deadStockItems().reduce((acc, d) => acc + d.immobilizedCapital, 0);
  });

  readonly filteredReorderSuggestions = computed(() => {
    const q = this.searchTerm().toLowerCase().trim();
    const urg = this.urgencyFilter();

    return this.reorderSuggestions().filter((r) => {
      if (urg !== 'ALL' && r.urgency !== urg) return false;
      if (!q) return true;
      return (
        r.productName.toLowerCase().includes(q) ||
        (r.barcode && r.barcode.toLowerCase().includes(q)) ||
        (r.supplierName && r.supplierName.toLowerCase().includes(q))
      );
    });
  });

  readonly filteredDeadStock = computed(() => {
    const q = this.searchTerm().toLowerCase().trim();
    if (!q) return this.deadStockItems();
    return this.deadStockItems().filter(
      (d) =>
        d.productName.toLowerCase().includes(q) ||
        (d.barcode && d.barcode.toLowerCase().includes(q)),
    );
  });

  readonly selectedCount = computed(() => this.selectedProductIds().size);

  readonly totalSelectedInvestment = computed(() => {
    const selected = this.selectedProductIds();
    return this.reorderSuggestions()
      .filter((r) => selected.has(r.productId))
      .reduce((sum, r) => sum + r.estimatedInvestment, 0);
  });

  ngOnInit(): void {
    void this.runAnalysis();
  }

  async runAnalysis(): Promise<void> {
    this.isLoading.set(true);
    try {
      const res = await this.intelligenceService.analyzeInventory(this.analysisDays());
      this.reorderSuggestions.set(res.reorderSuggestions || []);
      this.deadStockItems.set(res.deadStockItems || []);
      this.profitMetrics.set(
        res.profitMetrics || {
          totalSalesNet: 0,
          totalCogs: 0,
          grossProfit: 0,
          grossMarginPercent: 0,
        },
      );
    } catch (e: any) {
      console.error('Error calculando inteligencia de inventario:', e);
      this.notificationService.error(
        e?.response?.data?.message || 'No se pudo cargar la inteligencia de inventario desde el servidor.',
      );
      this.reorderSuggestions.set([]);
      this.deadStockItems.set([]);
    } finally {
      this.isLoading.set(false);
    }
  }

  onPeriodChange(days: number): void {
    this.analysisDays.set(days);
    void this.runAnalysis();
  }

  toggleSelectAll(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const newSet = new Set<number>();
    if (checked) {
      this.filteredReorderSuggestions().forEach((r) => newSet.add(r.productId));
    }
    this.selectedProductIds.set(newSet);
  }

  toggleProductSelect(id: number): void {
    const set = new Set(this.selectedProductIds());
    if (set.has(id)) {
      set.delete(id);
    } else {
      set.add(id);
    }
    this.selectedProductIds.set(set);
  }

  isProductSelected(id: number): boolean {
    return this.selectedProductIds().has(id);
  }

  updateQuantity(item: ReorderSuggestion, qty: number): void {
    item.suggestedPurchaseQty = Math.max(0, qty);
    item.estimatedInvestment = item.suggestedPurchaseQty * item.unitCost;
    this.reorderSuggestions.set([...this.reorderSuggestions()]);
  }

  copyPurchaseOrderList(): void {
    const items = this.filteredReorderSuggestions().filter((r) => r.suggestedPurchaseQty > 0);
    if (items.length === 0) {
      this.notificationService.info('No hay pedidos sugeridos para copiar.');
      return;
    }

    let text = `📦 *SUGERENCIA DE ORDEN DE COMPRA*\nFecha: ${new Date().toLocaleDateString('es-DO')}\n\n`;
    items.forEach((it, idx) => {
      text += `${idx + 1}. ${it.productName} -> Pedir: ${it.suggestedPurchaseQty} un. (Stock actual: ${it.currentStock})\n`;
    });
    text += `\n*Inversión Total Estimada:* RD$ ${this.totalPurchaseInvestment().toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

    if (navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      this.notificationService.success('Lista de compras copiada al portapapeles.');
    }
  }

  async goToCreatePurchaseReceipt(): Promise<void> {
    const selectedIds = this.selectedProductIds();
    let itemsToOrder = this.filteredReorderSuggestions().filter(
      (r) => selectedIds.has(r.productId) && r.suggestedPurchaseQty > 0,
    );

    if (itemsToOrder.length === 0) {
      itemsToOrder = this.filteredReorderSuggestions().filter(
        (r) => r.suggestedPurchaseQty > 0,
      );
    }
    if (itemsToOrder.length === 0) {
      itemsToOrder = this.reorderSuggestions().filter(
        (r) => r.suggestedPurchaseQty > 0,
      );
    }

    if (itemsToOrder.length === 0) {
      this.notificationService.warning(
        'No hay productos con cantidades sugeridas para generar la orden de compra.',
      );
      return;
    }

    this.isLoading.set(true);

    try {
      const numericId = Date.now();
      const poCode = `OC-${String(numericId).slice(-5)}`;
      const totalAmount = itemsToOrder.reduce(
        (sum, it) => sum + (it.estimatedInvestment || it.suggestedPurchaseQty * it.unitCost),
        0,
      );

      const orderLines = itemsToOrder.map((it, idx) => ({
        productId: it.productId,
        productCode: it.barcode || `PROD-${it.productId}`,
        barCode: it.barcode || `PROD-${it.productId}`,
        productName: it.productName,
        name: it.productName,
        quantity: it.suggestedPurchaseQty,
        quantityOrdered: it.suggestedPurchaseQty,
        cost: it.unitCost,
        costPrice: it.unitCost,
        unitCost: it.unitCost,
        unitPrice: it.unitCost,
        subtotal: it.estimatedInvestment || it.suggestedPurchaseQty * it.unitCost,
        subTotal: it.estimatedInvestment || it.suggestedPurchaseQty * it.unitCost,
        total: it.estimatedInvestment || it.suggestedPurchaseQty * it.unitCost,
        totalAmount: it.estimatedInvestment || it.suggestedPurchaseQty * it.unitCost,
      }));

      const purchasePayload: any = {
        id: numericId,
        supplierId: 1,
        supplierName: itemsToOrder[0]?.supplierName || 'Proveedor Sugerido',
        invoiceNumber: poCode,
        orderNumber: poCode,
        date: new Date().toISOString(),
        warehouse: 'Almacén Principal',
        warehouseId: 1,
        paymentCondition: 'Contado',
        total: totalAmount,
        subTotal: totalAmount,
        status: 'PENDING',
        statusId: 1,
        statusName: 'Pendiente',
        items: orderLines,
        details: orderLines,
        productDetails: orderLines,
      };

      if (!this.purchaseService) {
        throw new Error('Servicio de compras no disponible.');
      }

      const res = await this.purchaseService.createPurchase(purchasePayload);
      const finalOrderId: any = res?.data?.id ?? numericId;

      if (this.poReceiptService) {
        const poOrder: any = {
          id: finalOrderId,
          orderNumber: poCode,
          prefix: 'OC',
          supplierId: 1,
          supplierName: purchasePayload.supplierName,
          warehouseId: 1,
          warehouseName: 'Almacén Principal',
          orderDate: new Date().toISOString(),
          statusId: 1,
          statusName: 'Pendiente',
          total: totalAmount,
          subTotal: totalAmount,
          items: orderLines,
          details: orderLines,
          productDetails: orderLines,
        };
        this.poReceiptService.savePurchaseOrder(poOrder);
      }

      this.notificationService.success(
        `¡Orden ${poCode} generada con ${itemsToOrder.length} producto(s)! Cargando recepción de mercancía...`,
      );

      await this.router.navigate(['/purchases/receipts/create'], {
        queryParams: { id: finalOrderId, orderNumber: poCode },
      });
    } catch (e: any) {
      this.notificationService.error(
        'Error al generar la solicitud de compra: ' + (e?.message || 'Error desconocido'),
      );
    } finally {
      this.isLoading.set(false);
    }
  }
}
