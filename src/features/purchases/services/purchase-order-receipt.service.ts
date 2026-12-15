import { Injectable, inject } from '@angular/core';
import { Observable, from } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  ApiClientService,
  extractArray,
  getCompanyId,
} from '../../cuadreEnv/services/apiClient';
import { PurchaseService } from './purchase.service';
import { SupplierService } from './supplier.service';
import type { ApiResponse, PurchaseDto } from '../../cuadreEnv/types/api';
import type {
  PurchaseOrder,
  PurchaseOrderDetail,
  PurchaseOrderReceipt,
} from '../../../app/models/purchase-order';

const PURCHASE_ORDERS_STORAGE_KEY = 'cuadreenv_purchase_orders_db';
const RECEIPTS_STORAGE_KEY = 'cuadreenv_po_receipts_db';

const DEFAULT_ORDERS: PurchaseOrder[] = [];

@Injectable({
  providedIn: 'root',
})
export class PurchaseOrderReceiptService {
  private api = inject(ApiClientService);
  private purchaseService = inject(PurchaseService, { optional: true });
  private supplierService = inject(SupplierService, { optional: true });
  private readonly pendingReceiptKeys = new Map<
    string,
    { fingerprint: string; key: string; receiptDate: string }
  >();

  getLocalOrders(): PurchaseOrder[] {
    try {
      const ordersMap = new Map<number | string, PurchaseOrder>();
      const compId = getCompanyId();
      const keys = [
        PURCHASE_ORDERS_STORAGE_KEY,
        compId ? `${PURCHASE_ORDERS_STORAGE_KEY}_${compId}` : null,
      ].filter(Boolean) as string[];

      if (typeof window !== 'undefined' && window.localStorage) {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(PURCHASE_ORDERS_STORAGE_KEY) && !keys.includes(k)) {
            keys.push(k);
          }
        }
      }

      for (const key of keys) {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              parsed.forEach((o: any) => {
                const k = o.id || o.orderNumber;
                if (k && !ordersMap.has(k)) {
                  ordersMap.set(k, o);
                }
              });
            }
          } catch {}
        }
      }

      return Array.from(ordersMap.values());
    } catch {
      return [];
    }
  }

  saveLocalOrders(list: PurchaseOrder[]): void {
    try {
      const compId = getCompanyId();
      const raw = JSON.stringify(list);
      localStorage.setItem(PURCHASE_ORDERS_STORAGE_KEY, raw);
      if (compId) {
        localStorage.setItem(`${PURCHASE_ORDERS_STORAGE_KEY}_${compId}`, raw);
      }
    } catch (e) {
      console.error('Error saving local orders:', e);
    }
  }

  savePurchaseOrder(order: PurchaseOrder): void {
    const list = this.getLocalOrders();
    const idx = list.findIndex(
      (o) => o.id === order.id || o.orderNumber === order.orderNumber,
    );
    if (idx >= 0) {
      list[idx] = order;
    } else {
      list.unshift(order);
    }
    this.saveLocalOrders(list);
  }

  getLocalReceipts(): PurchaseOrderReceipt[] {
    try {
      const receiptsMap = new Map<number | string, PurchaseOrderReceipt>();
      const compId = getCompanyId();
      const keys = [
        RECEIPTS_STORAGE_KEY,
        compId ? `${RECEIPTS_STORAGE_KEY}_${compId}` : null,
      ].filter(Boolean) as string[];

      if (typeof window !== 'undefined' && window.localStorage) {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(RECEIPTS_STORAGE_KEY) && !keys.includes(k)) {
            keys.push(k);
          }
        }
      }

      for (const key of keys) {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              parsed.forEach((r: any) => {
                const k = r.id || r.receiptNumber;
                if (k && !receiptsMap.has(k)) {
                  receiptsMap.set(k, r);
                }
              });
            }
          } catch {}
        }
      }

      return Array.from(receiptsMap.values());
    } catch {
      return [];
    }
  }

  saveLocalReceipts(list: PurchaseOrderReceipt[]): void {
    try {
      const compId = getCompanyId();
      const raw = JSON.stringify(list);
      localStorage.setItem(RECEIPTS_STORAGE_KEY, raw);
      if (compId) {
        localStorage.setItem(`${RECEIPTS_STORAGE_KEY}_${compId}`, raw);
      }
    } catch (e) {
      console.error('Error saving local receipts:', e);
    }
  }

  private mapPurchaseToOrder(
    p: PurchaseDto,
    suppliersMap: Map<number, string>,
  ): PurchaseOrder {
    const id = p.id || 0;
    const supName =
      (p as any).supplierName ||
      (p.supplierId ? suppliersMap.get(p.supplierId) : null) ||
      'Proveedor General';

    const rawItems: any[] =
      p.details && p.details.length > 0
        ? p.details
        : (p as any).items && (p as any).items.length > 0
          ? (p as any).items
          : [];

    let details: PurchaseOrderDetail[] = rawItems.map(
      (d: any, idx: number) => ({
        productId: Number(d.productId || d.id || idx + 1),
        barCode: d.barCode || d.productCode || d.code || '',
        productName:
          d.productName ||
          d.name ||
          d.description ||
          `Producto #${d.productId || idx + 1}`,
        quantityOrdered: Number(d.quantityOrdered || d.quantity || 1),
        quantityReceived: Number(d.quantityReceived || 0),
        unitCost: Number(d.costPrice || d.cost || d.unitCost || 0),
        subTotal: Number(
          d.subtotal ??
            Number(d.quantity || 1) * Number(d.costPrice || d.cost || 0),
        ),
        total: Number(
          d.total ??
            d.subtotal ??
            Number(d.quantity || 1) * Number(d.costPrice || d.cost || 0),
        ),
      }),
    );

    // Si la orden no traía productos detallados, crear un renglón predeterminado con el monto total
    if (details.length === 0) {
      const orderTot = Number(p.total || (p as any).subTotal || 100);
      details = [
        {
          productId: 1,
          barCode: (p as any).orderNumber || p.invoiceNumber || `PUR-${id}`,
          productName: (p as any).notes?.trim() || `Compra #${id} - Insumos / Mercancía`,
          quantityOrdered: 1,
          quantityReceived: 0,
          unitCost: orderTot,
          subTotal: orderTot,
          total: orderTot,
        },
      ];
    }

    return {
      id,
      orderNumber:
        (p as any).orderNumber ||
        p.invoiceNumber ||
        `OC-${String(id).padStart(5, '0')}`,
      prefix: 'OC',
      supplierId: p.supplierId || 1,
      supplierName: supName,
      supplierRnc: (p as any).supplierRnc || '',
      warehouseId: (p as any).warehouseId || 1,
      warehouseName: (p as any).warehouseName || 'Almacén Principal',
      orderDate: p.creationDate || new Date().toISOString(),
      expectedDeliveryDate:
        (p as any).expectedDeliveryDate ||
        p.creationDate ||
        new Date().toISOString(),
      statusId: (p as any).statusId || (p.status === 'PAID' ? 3 : 1),
      statusName:
        (p as any).statusName ||
        (p.status === 'PAID' ? 'Completada' : 'Pendiente'),
      notes: (p as any).notes || '',
      subTotal: (p as any).subTotal || p.total || 0,
      itbis: (p as any).itbis || 0,
      total: p.total || 0,
      items: details,
      productDetails: details,
    } as any;
  }

  async getPurchaseOrders(): Promise<ApiResponse<PurchaseOrder[]>> {
    const combinedMap = new Map<number | string, PurchaseOrder>();

    // 1. Query Purchases module (backend expone /Purchase y /PurchaseOrderReceipt; no existe /PurchaseOrder)
    try {
      let purchases: PurchaseDto[] = [];
      if (this.purchaseService) {
        const pRes = await this.purchaseService.getPurchases();
        if (pRes?.success && pRes.data && pRes.data.length > 0) {
          purchases = pRes.data;
        } else {
          purchases = this.purchaseService.getLocalPurchases();
        }
      }

      // Preload supplier names
      const supMap = new Map<number, string>();
      if (this.supplierService) {
        const sRes = await this.supplierService.getSuppliers();
        if (sRes?.success && sRes.data) {
          sRes.data.forEach((s: any) => {
            if (s.id && s.name) supMap.set(s.id, s.name);
          });
        }
      }

      purchases.forEach((p) => {
        const k = p.id || (p as any).orderNumber || p.invoiceNumber;
        if (k && !combinedMap.has(k)) {
          combinedMap.set(k, this.mapPurchaseToOrder(p, supMap));
        }
      });
    } catch {}

    // 3. Fallback to local POs
    const local = this.getLocalOrders();
    local.forEach((o) => {
      const k = o.id || o.orderNumber;
      if (k && !combinedMap.has(k)) combinedMap.set(k, o);
    });

    const result = Array.from(combinedMap.values());
    if (result.length > 0) {
      this.saveLocalOrders(result);
    }
    return { success: true, data: result };
  }

  async getPurchaseOrder(id: number): Promise<ApiResponse<PurchaseOrder>> {
    // Look in combined orders (sourced from /Purchase)
    const all = await this.getPurchaseOrders();
    const found = all.data?.find((o) => o.id === id);
    if (found) {
      return { success: true, data: found };
    }

    // Direct purchase lookup
    if (this.purchaseService) {
      try {
        const pRes = await this.purchaseService.getPurchase(id);
        if (pRes?.success && pRes.data) {
          const supMap = new Map<number, string>();
          return {
            success: true,
            data: this.mapPurchaseToOrder(pRes.data, supMap),
          };
        }
      } catch {}
    }

    return {
      success: false,
      message: 'Orden de compra no encontrada en el sistema.',
    };
  }

  existsReceiptOrRequest(purchaseOrderId: number): Observable<boolean> {
    return from(this.getReceipts()).pipe(
      map((res) => {
        if (!res.success) {
          throw new Error(
            res.message || 'No se pudieron verificar las recepciones existentes.',
          );
        }

        const list = res.data || [];
        return list.some(
          (r) =>
            r.purchaseOrderId === purchaseOrderId &&
            (r.statusId === 1 || r.statusId === 2),
        );
      }),
    );
  }

  async getReceipts(): Promise<ApiResponse<PurchaseOrderReceipt[]>> {
    try {
      const res = await this.api.get<any, any>('/PurchaseOrderReceipt', {
        headers: { 'X-Silent-500': 'true', 'X-Silent-Error': 'true' },
      });
      if (res && typeof res === 'object' && res.success === false) {
        return {
          success: false,
          data: this.getLocalReceipts(),
          message:
            res.message ||
            'La API no pudo confirmar las recepciones existentes.',
        };
      }

      const list = extractArray<PurchaseOrderReceipt>(res);
      const local = this.getLocalReceipts();
      const merged = [...(list || [])];
      for (const loc of local) {
        if (!merged.some((m) => m.id === loc.id || m.receiptNumber === loc.receiptNumber)) {
          merged.unshift(loc);
        }
      }
      return { success: true, data: merged };
    } catch {
      return {
        success: false,
        data: this.getLocalReceipts(),
        message:
          'No se pudo consultar la API. Se muestran las recepciones locales; no fue posible confirmar si existe una recepción en el servidor.',
      };
    }
  }

  async createReceipt(
    receipt: Partial<PurchaseOrderReceipt> & { requestApproval?: boolean },
  ): Promise<ApiResponse<PurchaseOrderReceipt>> {
    const purchaseId = Number(receipt.purchaseOrderId);
    const warehouseId = Number(receipt.warehouseId);
    if (!purchaseId || !warehouseId) {
      throw new Error('Se requiere una orden de compra y un almacén válidos.');
    }

    const productDetails = (receipt.productDetails || []).filter(
      (line) => Number(line.quantityReceived) > 0,
    );
    if (productDetails.length === 0) {
      throw new Error('La recepción debe incluir al menos un producto con cantidad recibida.');
    }

    const requestData = {
      purchaseId,
      warehouseId,
      supplierId: Number(receipt.supplierId || 0),
      requestApproval: receipt.requestApproval === true,
      details: productDetails.map((line) => ({
        productId: Number(line.productId),
        quantityReceived: Number(line.quantityReceived),
        unitCost: Number(line.unitCost),
        warehouseId: Number(line.warehouseId || warehouseId),
      })),
    };
    const storageKey = `cuadreenv_pending_receipt_${getCompanyId() || 'unknown'}_${purchaseId}`;
    const fingerprint = JSON.stringify(requestData);
    let pending = this.pendingReceiptKeys.get(storageKey);

    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed.fingerprint === fingerprint &&
          typeof parsed.key === 'string' &&
          typeof parsed.receiptDate === 'string'
        ) {
          pending = parsed;
        }
      }
    } catch {
      // The in-memory key still protects retries during this page session.
    }

    if (!pending || pending.fingerprint !== fingerprint) {
      const key =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `receipt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      pending = { fingerprint, key, receiptDate: new Date().toISOString() };
    }
    this.pendingReceiptKeys.set(storageKey, pending);
    const payload = { ...requestData, receiptDate: pending.receiptDate };

    try {
      localStorage.setItem(storageKey, JSON.stringify(pending));
    } catch {
      // Keep the key in memory if browser storage is unavailable.
    }

    const result = await this.api.post<any, any>(
      '/PurchaseOrderReceipt',
      payload,
      { headers: { 'X-Idempotency-Key': pending.key } },
    );
    const response = result?.data ?? result;
    const requestId = Number(response?.requestId ?? response?.RequestId ?? 0);
    const isPendingApproval = requestId > 0;
    const serverId = Number(response?.id ?? response?.Id ?? 0);
    const id = isPendingApproval ? requestId : serverId;
    if (!id) {
      throw new Error('La API no devolvió el identificador de la recepción.');
    }

    this.pendingReceiptKeys.delete(storageKey);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // The successful server response is authoritative.
    }

    const newReceipt: PurchaseOrderReceipt = {
      id,
      receiptNumber: isPendingApproval
        ? `SOL-${requestId}`
        : `REC-${String(serverId).padStart(6, '0')}`,
      prefix: isPendingApproval ? 'SOL' : 'REC',
      purchaseOrderId: purchaseId,
      purchaseOrderNumber:
        receipt.purchaseOrderNumber || `OC-${purchaseId}`,
      warehouseId,
      warehouseName: receipt.warehouseName || 'Almacén Principal',
      supplierId: Number(receipt.supplierId || 0),
      supplierName: receipt.supplierName || 'Proveedor',
      receiptDate: response?.receiptDate ?? response?.ReceiptDate ?? payload.receiptDate,
      statusId: isPendingApproval ? 2 : 1,
      statusName: isPendingApproval ? 'En Revisión (Manage Request)' : 'Aplicado',
      comments: receipt.comments || '',
      hasDiscrepancies: isPendingApproval || receipt.hasDiscrepancies || false,
      productDetails,
    };

    if (!isPendingApproval) {
      const orders = this.getLocalOrders();
      const po = orders.find((order) => order.id === purchaseId);
      if (po) {
        po.productDetails.forEach((line) => {
          const received = productDetails.find(
            (item) => item.productId === line.productId,
          );
          if (received) line.quantityReceived += received.quantityReceived;
        });
        const allCompleted = po.productDetails.every(
          (line) => line.quantityReceived >= line.quantityOrdered,
        );
        po.statusId = allCompleted ? 3 : 2;
        po.statusName = allCompleted ? 'Completada' : 'Recepción Parcial';
        this.saveLocalOrders(orders);
      }
    }

    const receipts = this.getLocalReceipts();
    receipts.unshift(newReceipt);
    this.saveLocalReceipts(receipts);

    return {
      success: true,
      data: newReceipt,
      message: isPendingApproval
        ? `La recepción quedó pendiente de aprobación. Solicitud: ${requestId}.`
        : `Recepción ${newReceipt.receiptNumber} aplicada en el servidor.`,
    };
  }
}
