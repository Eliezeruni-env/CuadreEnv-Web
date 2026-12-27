import { Injectable, inject } from '@angular/core';
import { ApiClientService } from '../../cuadreEnv/services/apiClient';

export type LotStatus = 'EXPIRED' | 'CRITICAL' | 'WARNING' | 'HEALTHY';

export interface LotBatchRecord {
  id: string;
  productId: number;
  productName: string;
  barcode?: string;
  lotNumber: string;
  expirationDate: string; // ISO date string (YYYY-MM-DD)
  quantity: number;
  unitCost: number;
  totalCost: number;
  warehouseName?: string;
  status: LotStatus;
  daysRemaining: number;
  recommendedAction: string;
}

@Injectable({
  providedIn: 'root',
})
export class LotExpirationService {
  private readonly api = inject(ApiClientService);

  async getLotBatches(): Promise<LotBatchRecord[]> {
    const res: any = await this.api.get('/inventory/lots');
    const payload = res?.data?.data ?? res?.data ?? res ?? [];
    const list: LotBatchRecord[] = Array.isArray(payload) ? payload : [];
    return list.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }

  async saveLotBatch(data: {
    productId: number;
    productName: string;
    barcode?: string;
    lotNumber: string;
    expirationDate: string;
    quantity: number;
    unitCost: number;
    warehouseName?: string;
  }): Promise<LotBatchRecord> {
    const res: any = await this.api.post('/inventory/lots', data);
    const created: LotBatchRecord | undefined = res?.data?.data ?? res?.data ?? res;
    if (!created || !created.id) {
      throw new Error('La API no devolvió el lote creado.');
    }
    return created;
  }

  async deleteLotBatch(id: string): Promise<void> {
    await this.api.delete(`/inventory/lots/${encodeURIComponent(id)}`);
  }
}
