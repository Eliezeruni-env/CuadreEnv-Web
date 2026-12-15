import { inject } from '@angular/core';
import { Router, type CanActivateFn, type ActivatedRouteSnapshot } from '@angular/router';
import { of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { PurchaseOrderReceiptService } from '../../features/purchases/services/purchase-order-receipt.service';
import { NotificationService } from '../../features/cuadreEnv/services/notification.service';

export const ReceptionExistsGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const service = inject(PurchaseOrderReceiptService);
  const notificationService = inject(NotificationService);
  const router = inject(Router);

  const id = Number(route.paramMap.get('id') || route.paramMap.get('purchaseOrderId'));
  if (!id || id <= 0) {
    notificationService.error('Número de orden de compra no válido.');
    return of(router.parseUrl('/purchases'));
  }

  return service.existsReceiptOrRequest(id).pipe(
    map((exists) => {
      if (exists) {
        notificationService.warning(
          'Esta orden de compra ya fue recepcionada previamente o tiene una revisión pendiente en autorizaciones.',
        );
        return router.parseUrl('/purchases/receipts');
      }
      return true;
    }),
    catchError((err) => {
      console.error('[ReceptionExistsGuard] Could not verify existing receipts:', err);
      notificationService.error(
        'No fue posible verificar si esta orden ya fue recepcionada. Conéctese al servidor e intente nuevamente.',
      );
      return of(router.parseUrl('/purchases/receipts'));
    }),
  );
};
