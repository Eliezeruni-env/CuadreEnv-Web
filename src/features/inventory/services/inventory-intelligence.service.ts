import { Injectable, inject } from '@angular/core';
import { ApiClientService } from '../../cuadreEnv/services/apiClient';

export interface ReorderSuggestion {
  productId: number;
  productName: string;
  barcode?: string;
  currentStock: number;
  dailyVelocity: number;
  daysOfCover: number;
  leadTimeDays: number;
  safetyStock: number;
  reorderPoint: number;
  suggestedPurchaseQty: number;
  unitCost: number;
  estimatedInvestment: number;
  supplierName?: string;
  urgency: 'CRITICAL' | 'WARNING' | 'HEALTHY';
}

export interface DeadStockItem {
  productId: number;
  productName: string;
  barcode?: string;
  currentStock: number;
  unitCost: number;
  unitPrice: number;
  immobilizedCapital: number;
  daysInactive: number;
  suggestedDiscountPercent: number;
  suggestedSalePrice: number;
}

export interface GrossProfitMetric {
  totalSalesNet: number;
  totalCogs: number;
  grossProfit: number;
  grossMarginPercent: number;
}

@Injectable({
  providedIn: 'root',
})
export class InventoryIntelligenceService {
  private readonly api = inject(ApiClientService);

  async analyzeInventory(analysisPeriodDays = 30): Promise<{
    reorderSuggestions: ReorderSuggestion[];
    deadStockItems: DeadStockItem[];
    profitMetrics: GrossProfitMetric;
  }> {
    const res: any = await this.api.get('/inventory/intelligence', {
      params: { analysisPeriodDays },
    });
    const data = res?.data?.data ?? res?.data ?? res ?? {};
    const reorderSuggestions: ReorderSuggestion[] = Array.isArray(data.reorderSuggestions)
      ? data.reorderSuggestions
      : [];
    const deadStockItems: DeadStockItem[] = Array.isArray(data.deadStockItems)
      ? data.deadStockItems
      : [];
    const profitMetrics: GrossProfitMetric = data.profitMetrics ?? {
      totalSalesNet: 0,
      totalCogs: 0,
      grossProfit: 0,
      grossMarginPercent: 0,
    };

    const urgencyScore: Record<string, number> = { CRITICAL: 3, WARNING: 2, HEALTHY: 1 };
    reorderSuggestions.sort(
      (a, b) => (urgencyScore[b.urgency] || 0) - (urgencyScore[a.urgency] || 0) || b.dailyVelocity - a.dailyVelocity,
    );
    deadStockItems.sort((a, b) => b.immobilizedCapital - a.immobilizedCapital);

    return { reorderSuggestions, deadStockItems, profitMetrics };
  }
}
