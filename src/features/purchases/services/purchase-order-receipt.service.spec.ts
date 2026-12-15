import '@angular/compiler';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientService } from '../../cuadreEnv/services/apiClient';
import { PurchaseOrderReceiptService } from './purchase-order-receipt.service';

describe('PurchaseOrderReceiptService', () => {
  let service: PurchaseOrderReceiptService;
  const api = {
    get: vi.fn(),
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    api.get.mockReset();
    TestBed.configureTestingModule({
      providers: [
        PurchaseOrderReceiptService,
        { provide: ApiClientService, useValue: api },
      ],
    });

    service = TestBed.inject(PurchaseOrderReceiptService);
    vi.spyOn(service, 'getLocalReceipts').mockReturnValue([]);
  });

  it('marks local receipts as stale when the API request fails', async () => {
    api.get.mockRejectedValue(new Error('API unavailable'));

    const result = await service.getReceipts();

    expect(result.success).toBe(false);
    expect(result.data).toEqual([]);
    expect(result.message).toContain('No se pudo consultar la API');
  });

  it('preserves API failure responses instead of treating them as an empty receipt list', async () => {
    api.get.mockResolvedValue({
      success: false,
      message: 'Receipt lookup failed',
    });

    const result = await service.getReceipts();

    expect(result.success).toBe(false);
    expect(result.message).toBe('Receipt lookup failed');
  });

  it('does not report that no receipt exists when the API check failed', async () => {
    api.get.mockRejectedValue(new Error('API unavailable'));

    await expect(
      firstValueFrom(service.existsReceiptOrRequest(42)),
    ).rejects.toThrow('No se pudo consultar la API');
  });
});
