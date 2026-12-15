import '@angular/compiler';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { firstValueFrom, type Observable, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationService } from '../../features/cuadreEnv/services/notification.service';
import { PurchaseOrderReceiptService } from '../../features/purchases/services/purchase-order-receipt.service';
import { ReceptionExistsGuard } from './reception-exists.guard';

describe('ReceptionExistsGuard', () => {
  const warning = vi.fn();
  const error = vi.fn();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    warning.mockReset();
    error.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PurchaseOrderReceiptService,
          useValue: {
            existsReceiptOrRequest: () =>
              throwError(() => new Error('API unavailable')),
          },
        },
        { provide: NotificationService, useValue: { warning, error } },
        provideRouter([]),
      ],
    });
  });

  it('blocks reception when existing receipts cannot be checked', async () => {
    const route = {
      paramMap: convertToParamMap({ id: '42' }),
    } as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(
      () => ReceptionExistsGuard(route, {} as RouterStateSnapshot),
    ) as Observable<boolean | UrlTree>;

    const navigation = await firstValueFrom(result);

    expect(navigation).toBeInstanceOf(UrlTree);
    expect((navigation as UrlTree).toString()).toBe('/purchases/receipts');
    expect(warning).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('No fue posible verificar si esta orden ya fue recepcionada'),
    );
  });
});
