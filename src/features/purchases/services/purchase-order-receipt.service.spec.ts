import '@angular/compiler';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientService } from '../../cuadreEnv/services/apiClient';
import { PurchaseService } from './purchase.service';
import { SupplierService } from './supplier.service';
import { PurchaseOrderReceiptService } from './purchase-order-receipt.service';

describe('PurchaseOrderReceiptService', () => {
  let service: PurchaseOrderReceiptService;
  const api = {
    get: vi.fn(),
    post: vi.fn(),
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
    TestBed.configureTestingModule({
      providers: [
        PurchaseOrderReceiptService,
        { provide: ApiClientService, useValue: api },
        { provide: PurchaseService, useValue: {} },
        { provide: SupplierService, useValue: {} },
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

  it('does not report a receipt as successful when the API is unavailable', async () => {
    api.post.mockRejectedValue(new Error('API unavailable'));

    await expect(
      service.createReceipt({
        purchaseOrderId: 7,
        warehouseId: 2,
        productDetails: [
          {
            productId: 11,
            productName: 'Producto',
            quantityOrdered: 2,
            quantityReceived: 1,
            unitCost: 10,
            warehouseId: 2,
          },
        ],
      }),
    ).rejects.toThrow('API unavailable');
  });

  it('reuses the same idempotency key when retrying an unconfirmed receipt', async () => {
    api.post
      .mockRejectedValueOnce(new Error('API unavailable'))
      .mockResolvedValueOnce({ id: 91, receiptDate: '2026-01-01T00:00:00Z' });

    const request = {
      purchaseOrderId: 7,
      warehouseId: 2,
      productDetails: [
        {
          productId: 11,
          productName: 'Producto',
          quantityOrdered: 2,
          quantityReceived: 1,
          unitCost: 10,
          warehouseId: 2,
        },
      ],
    };

    await expect(service.createReceipt(request)).rejects.toThrow('API unavailable');
    const result = await service.createReceipt(request);

    expect(api.post).toHaveBeenCalledTimes(2);
    expect(api.post.mock.calls[0][2].headers['X-Idempotency-Key']).toBe(
      api.post.mock.calls[1][2].headers['X-Idempotency-Key'],
    );
    expect(result.success).toBe(true);
    expect(result.data?.id).toBe(91);
  });
});
