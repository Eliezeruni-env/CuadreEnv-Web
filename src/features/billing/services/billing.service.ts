import { Injectable, inject } from '@angular/core';
import { ApiClientService, extractArray, getCompanyId } from '../../cuadreEnv/services/apiClient';
import { toRDDateString } from '../../cuadreEnv/utils/rd-date.util';
import { CashRegisterService } from '../../cash-register/services/cash-register.service';
import { ProductService } from '../../products/services/product.service';
import type { ApiResponse } from '../../cuadreEnv/types/api';
import type { Billing, HeaderDto, ProductDetails, TotalModels } from '../../../app/models/billing';

const BILLING_STORAGE_KEY_BASE = 'cuadreenv_billing_invoices_db';
function getBillingStorageKey(): string {
  const compId = getCompanyId() || 'default';
  return `${BILLING_STORAGE_KEY_BASE}_${compId}`;
}

@Injectable({
  providedIn: 'root',
})
export class BillingService {
  private api = inject(ApiClientService);
  private cashRegisterService = inject(CashRegisterService);
  private productService = inject(ProductService);

  getLocalBillings(): Billing[] {
    const list: Billing[] = [];
    const seen = new Set<string>();

    const checkAndAdd = (arr: any[]) => {
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        if (!item) continue;
        const key = `${item.id ?? ''}_${item.billingNumber ?? item.invoiceNumber ?? ''}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push(item);
        }
      }
    };

    try {
      if (typeof localStorage !== 'undefined') {
        const kScoped = getBillingStorageKey();
        const rawScoped = localStorage.getItem(kScoped);
        if (rawScoped) {
          try { checkAndAdd(JSON.parse(rawScoped)); } catch {}
        }

        const rawBase = localStorage.getItem(BILLING_STORAGE_KEY_BASE);
        if (rawBase) {
          try { checkAndAdd(JSON.parse(rawBase)); } catch {}
        }

        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(BILLING_STORAGE_KEY_BASE)) {
            try {
              const val = localStorage.getItem(k);
              if (val) checkAndAdd(JSON.parse(val));
            } catch {}
          }
        }
      }
    } catch {}

    return list;
  }

  saveLocalBillings(list: Billing[]): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(getBillingStorageKey(), JSON.stringify(list));
      localStorage.setItem(BILLING_STORAGE_KEY_BASE, JSON.stringify(list));
    } catch (e) {
      console.error('Error saving local billings:', e);
    }
  }

  calculateLineTotals(
    price: number,
    quantity: number,
    discountPercentage: number = 0,
    itbisPercentage: number = 18,
  ): {
    discountAmount: number;
    subTotal: number;
    itbisAmount: number;
    totalAmount: number;
  } {
    const p = Math.max(0, Number(price) || 0);
    const q = Math.max(0, Number(quantity) || 0);
    const dPct = Math.max(0, Math.min(100, Number(discountPercentage) || 0));
    const itbisPct = Math.max(0, Number(itbisPercentage) || 0);

    const gross = p * q;
    const discountAmount = Math.round(gross * (dPct / 100) * 100) / 100;
    const subTotal = Math.round((gross - discountAmount) * 100) / 100;
    const itbisAmount = Math.round(subTotal * (itbisPct / 100) * 100) / 100;
    const totalAmount = Math.round((subTotal + itbisAmount) * 100) / 100;

    return {
      discountAmount,
      subTotal,
      itbisAmount,
      totalAmount,
    };
  }

  calculateTotals(items: ProductDetails[], options?: Partial<HeaderDto>): TotalModels {
    let subtotalAmount = 0;
    let totalDiscount = 0;
    let totalItbis = 0;
    let totalAmount = 0;

    for (const item of items) {
      const line = this.calculateLineTotals(
        item.price,
        item.quantity,
        item.discountPercentage,
        item.itbisPercentage,
      );
      item.discountAmount = line.discountAmount;
      item.subTotal = line.subTotal;
      item.itbisAmount = line.itbisAmount;
      item.totalAmount = line.totalAmount;

      subtotalAmount += line.subTotal;
      totalDiscount += line.discountAmount;
      totalItbis += line.itbisAmount;
      totalAmount += line.totalAmount;
    }

    subtotalAmount = Math.round(subtotalAmount * 100) / 100;
    totalDiscount = Math.round(totalDiscount * 100) / 100;
    totalItbis = Math.round(totalItbis * 100) / 100;
    const deliveryFee = options?.isDelivery
      ? Math.max(0, Math.round((Number(options.deliveryFee) || 0) * 100) / 100)
      : 0;
    totalAmount = Math.round((totalAmount + deliveryFee) * 100) / 100;

    // 10% Propina Legal Ley 16-92 (Sector Gastronómico / Restaurantes / Hotelería)
    const legalTipAmount = options?.applyLegalTip
      ? Math.round(subtotalAmount * 0.10 * 100) / 100
      : 0;

    // Retención de ITBIS (30% o 100%)
    const itbisRetRate = options?.retentionItbisPercentage || 0;
    const retentionItbisAmount = itbisRetRate > 0
      ? Math.round(totalItbis * (itbisRetRate / 100) * 100) / 100
      : 0;

    // Retención de ISR (2% servicios técnicos, 10% profesionales)
    const isrRetRate = options?.retentionIsrPercentage || 0;
    const retentionIsrAmount = isrRetRate > 0
      ? Math.round(subtotalAmount * (isrRetRate / 100) * 100) / 100
      : 0;

    const netPayableAmount = Math.round(
      (totalAmount + legalTipAmount - retentionItbisAmount - retentionIsrAmount) * 100,
    ) / 100;

    return {
      subtotalAmount,
      totalDiscount,
      totalItbis,
      deliveryFee,
      totalAmount,
      legalTipAmount,
      retentionItbisAmount,
      retentionIsrAmount,
      netPayableAmount,
    };
  }

  private applyCreditNotesToBillings(billings: Billing[]): Billing[] {
    try {
      const rawNotes = localStorage.getItem('cuadreenv_credit_notes_db');
      const creditNotes: any[] = rawNotes ? JSON.parse(rawNotes) : [];
      if (creditNotes.length === 0) return billings;

      return billings.map((b) => {
        // Find all credit notes related to this invoice
        const matchedNotes = creditNotes.filter(
          (cn) =>
            cn.billingId === b.id ||
            (cn.billingNumber && b.billingNumber && cn.billingNumber.toLowerCase() === b.billingNumber.toLowerCase()) ||
            (cn.originalNcf && b.ncf && cn.originalNcf.toLowerCase() === b.ncf.toLowerCase()),
        );

        if (matchedNotes.length === 0) {
          return b;
        }

        // Check if there is an explicit full cancellation
        const hasFullNote = matchedNotes.some(
          (cn) => cn.creditNoteType === 1 || cn.amountTotal >= (b.amountTotal || 0),
        );

        // Accumulate credited quantities per product
        const creditedByProduct = new Map<number, number>();
        for (const note of matchedNotes) {
          const rawDetails = note.creditNoteDetails || note.details || [];
          for (const d of rawDetails) {
            const pId = Number(d.productId || d.id);
            const q = Number(d.quantity || 0);
            creditedByProduct.set(pId, (creditedByProduct.get(pId) || 0) + q);
          }
        }

        const details = (b.productDetails || b.details || []).map((it: any) => {
          const pId = Number(it.productId || it.id);
          const credited = creditedByProduct.get(pId) || 0;
          const origQty = it.originalQuantity != null ? it.originalQuantity : it.quantity;
          const remainingQty = Math.max(0, Math.round((origQty - credited) * 100) / 100);
          const pPrice = it.price || it.unitPrice || 0;
          const discPerc = it.discountPercentage || 0;
          const discAmt = Math.round(pPrice * remainingQty * (discPerc / 100) * 100) / 100;
          const sub = Math.round((pPrice * remainingQty - discAmt) * 100) / 100;
          const itbisAmt = Math.round(sub * 0.18 * 100) / 100;
          const tot = Math.round((sub + itbisAmt) * 100) / 100;

          return {
            ...it,
            originalQuantity: origQty,
            creditedQuantity: credited,
            quantity: remainingQty,
            discountAmount: discAmt,
            subTotal: sub,
            itbisAmount: itbisAmt,
            totalAmount: tot,
          };
        });

        const allItemsCredited = hasFullNote || (details.length > 0 && details.every((it: any) => it.quantity === 0));
        const newSubTotal = Math.round(details.reduce((sum: number, it: any) => sum + (it.subTotal || 0), 0) * 100) / 100;
        const newItbis = Math.round(details.reduce((sum: number, it: any) => sum + (it.itbisAmount || 0), 0) * 100) / 100;
        const deliveryFee = b.isDelivery ? Number(b.deliveryFee || 0) : 0;
        const newTotal = Math.round((details.reduce((sum: number, it: any) => sum + (it.totalAmount || 0), 0) + deliveryFee) * 100) / 100;

        return {
          ...b,
          productDetails: details,
          details: details,
          amountSubTotal: allItemsCredited ? 0 : newSubTotal,
          amountItbis: allItemsCredited ? 0 : newItbis,
          amountTotal: allItemsCredited ? 0 : newTotal,
          hasPartialCreditNote: !allItemsCredited,
          hasAFullCreditNote: allItemsCredited,
          creditNoteStatus: allItemsCredited ? 'NC Total' : 'NC Parcial',
          statusName: allItemsCredited ? 'Anulada por NC' : 'NC Parcial Aplicada',
          statusId: allItemsCredited ? 3 : b.statusId,
        };
      });
    } catch {
      return billings;
    }
  }

  async getBillings(filters?: {
    startDate?: string;
    endDate?: string;
    clientId?: number;
    statusId?: number;
    documentNumber?: string;
    pageNumber?: number;
    pageSize?: number;
  }): Promise<ApiResponse<Billing[]>> {
    let list: Billing[] = [];
    let loadedFromDb = false;
    try {
      const res = await this.api.get<any, any>('/Sale', {
        params: filters,
        headers: { 'X-Silent-500': 'true', 'X-Silent-Error': 'true' },
      });
      const apiList = extractArray<any>(res) || [];
      list = apiList.map((s: any) => this.mapSaleToBilling(s));
      loadedFromDb = true;
      // Fuente de verdad: PostgreSQL. Sincronizar caché local sin mezclar registros eliminados ni cross-tenant.
      this.saveLocalBillings(list);
    } catch {
      loadedFromDb = false;
    }

    if (!loadedFromDb) {
      list = this.getLocalBillings();
    }

    list = this.applyCreditNotesToBillings(list);

    if (filters) {
      if (filters.clientId) {
        list = list.filter((b) => b.clientId === filters.clientId);
      }
      if (filters.statusId) {
        list = list.filter((b) => b.statusId === filters.statusId);
      }
      if (filters.documentNumber) {
        const term = filters.documentNumber.toLowerCase();
        list = list.filter(
          (b) =>
            (b.billingNumber || '').toLowerCase().includes(term) ||
            (b.ncf || '').toLowerCase().includes(term),
        );
      }
      if (filters.startDate) {
        const fromStr = toRDDateString(filters.startDate);
        if (fromStr) {
          list = list.filter((b) => {
            const dStr = toRDDateString(b.creationDate);
            return !dStr || dStr >= fromStr;
          });
        }
      }
      if (filters.endDate) {
        const toStr = toRDDateString(filters.endDate);
        if (toStr) {
          list = list.filter((b) => {
            const dStr = toRDDateString(b.creationDate);
            return !dStr || dStr <= toStr;
          });
        }
      }
    }

    return { success: true, data: list };
  }

  async getBillingById(id: number): Promise<ApiResponse<Billing>> {
    let apiData: any = null;
    try {
      const res = await this.api.get<any, any>(`/Sale/${id}`);
      apiData = res?.data || res;
    } catch {
      try {
        const res2 = await this.api.get<any, any>(`/Billing/${id}`);
        apiData = res2?.data || res2;
      } catch {
        try {
          const res3 = await this.api.get<any, any>(`/sales/${id}`);
          apiData = res3?.data || res3;
        } catch {
          // ignore
        }
      }
    }

    if (apiData) {
      const mapped = this.mapSaleToBilling(apiData);
      return { success: true, data: mapped };
    }

    const found = this.getLocalBillings().find((b) => b.id === id);
    if (found) return { success: true, data: found };
    return { success: false, message: 'Factura no encontrada.' };
  }

  /**
   * Mapea voucherTypeId + documentMode del formulario de Facturación al enum Onion.Domain.Invoices.VoucherType del backend:
   * NON_FISCAL / 0       -> NONE (99) (Venta directa sin e-CF / sin NCF)
   * 1 (Consumidor Final) -> B02 (2)
   * 2 (Crédito Fiscal)   -> B01 (1)
   * 3 (Gubernamental)    -> B15 (15)
   * 4 (Regímenes Esp.)   -> B14 (14)
   */
  private mapFrontendVoucherToBackend(voucherTypeId?: number, documentMode?: 'FISCAL' | 'NON_FISCAL'): number {
    if (documentMode === 'NON_FISCAL' || Number(voucherTypeId) === 0 || Number(voucherTypeId) === 99) {
      return 99; // VoucherType.NONE (Sin e-CF)
    }
    switch (Number(voucherTypeId)) {
      case 2:
        return 1; // B01
      case 3:
        return 15; // B15
      case 4:
        return 14; // B14
      case 1:
      default:
        return 2; // B02
    }
  }

  private mapBackendVoucherToFrontend(
    voucherType?: number | string,
    fallbackVoucherTypeId?: number,
  ): { id: number; name: string; isNonFiscal: boolean } {
    const val = typeof voucherType === 'string' ? voucherType.toUpperCase() : Number(voucherType);
    if (val === 99 || val === 'NONE' || fallbackVoucherTypeId === 0 || fallbackVoucherTypeId === 99) {
      return { id: 0, name: 'Venta Directa (Sin e-CF)', isNonFiscal: true };
    }
    if (val === 1 || val === 'B01' || val === 31 || val === 'E31') {
      return { id: 2, name: 'Crédito Fiscal', isNonFiscal: false };
    }
    if (val === 15 || val === 'B15') {
      return { id: 3, name: 'Gubernamental', isNonFiscal: false };
    }
    if (val === 14 || val === 'B14') {
      return { id: 4, name: 'Regímenes Especiales', isNonFiscal: false };
    }
    if (val === 2 || val === 'B02' || val === 32 || val === 'E32') {
      return { id: 1, name: 'Consumidor Final', isNonFiscal: false };
    }
    if (fallbackVoucherTypeId === 2) return { id: 2, name: 'Crédito Fiscal', isNonFiscal: false };
    if (fallbackVoucherTypeId === 3) return { id: 3, name: 'Gubernamental', isNonFiscal: false };
    if (fallbackVoucherTypeId === 4) return { id: 4, name: 'Regímenes Especiales', isNonFiscal: false };
    return { id: 1, name: 'Consumidor Final', isNonFiscal: false };
  }

  private mapSaleToBilling(s: any): Billing {
    const rawItems =
      s.productDetails ||
      s.details ||
      s.saleDetails ||
      s.billingDetails ||
      s.items ||
      s.invoiceDetails ||
      s.products ||
      [];

    let mappedItems: ProductDetails[] = Array.isArray(rawItems)
      ? rawItems.map((d: any) => {
          const qty = Number(d.quantity ?? d.qty ?? d.cant ?? 1);
          const price = Number(d.price ?? d.unitPrice ?? d.precio ?? 0);
          const discPct = Number(d.discountPercentage ?? d.discountPercent ?? d.discount ?? 0);
          const gross = qty * price;
          const discAmt = Number(d.discountAmount ?? (gross * (discPct / 100)));
          const sub = Number(d.subTotal ?? d.subtotal ?? (gross - discAmt));
          const itbis = Number(d.itbisAmount ?? d.itbis ?? d.taxAmount ?? d.tax ?? 0);
          const tot = Number(d.totalAmount ?? d.total ?? (sub + itbis));

          const prodName =
            d.productName ||
            d.productDescription ||
            d.description ||
            d.product?.description ||
            d.product?.name ||
            d.name ||
            `Producto #${d.productId || d.id || ''}`;

          const code =
            d.barCode ||
            d.barcode ||
            d.productBarcode ||
            d.code ||
            d.reference ||
            d.productCode ||
            d.product?.barcode ||
            `PROD-${d.productId || d.id || ''}`;

          return {
            productId: d.productId ?? d.id ?? d.product?.id ?? 0,
            productName: prodName,
            barCode: code,
            quantity: qty,
            price: price,
            discountPercentage: discPct,
            discountAmount: discAmt,
            subTotal: sub,
            itbisPercentage: Number(d.itbisPercentage ?? 18),
            itbisAmount: itbis,
            totalAmount: tot,
            warehouseId: d.warehouseId || 1,
          };
        })
      : [];

    const totalAmount = Number(s.total ?? s.amountTotal ?? 0);
    const subTotal = Number(s.subTotal ?? s.subtotal ?? s.amountSubTotal ?? totalAmount);
    const itbis = Number(s.tax ?? s.itbis ?? s.amountItbis ?? 0);

    // Si aún no tiene ítems pero tiene monto total (ej. factura histórica o API que no serializó hijos en la lista),
    // proveer un ítem de factura válido para que nunca aparezca vacía (0 ítems)
    if (mappedItems.length === 0 && totalAmount > 0) {
      mappedItems = [
        {
          productId: s.id || 1,
          productName: s.notes || s.description || `Artículos Facturados #${s.id}`,
          barCode: s.invoiceFolio || `FAC-${String(s.id).padStart(6, '0')}`,
          quantity: 1,
          price: subTotal,
          discountPercentage: 0,
          discountAmount: 0,
          subTotal: subTotal,
          itbisPercentage: itbis > 0 ? 18 : 0,
          itbisAmount: itbis,
          totalAmount: totalAmount,
          warehouseId: 1,
        },
      ];
    }

    const voucherInfo = this.mapBackendVoucherToFrontend(s.voucherType ?? s.VoucherType, s.voucherTypeId);
    const folioStr = String(s.invoiceFolio || s.billingNumber || s.invoiceNumber || '');
    const isNonFiscal =
      voucherInfo.isNonFiscal ||
      s.isNonFiscal === true ||
      String(s.fiscalStatus || '').toLowerCase() === 'nonfiscal' ||
      folioStr.toUpperCase().startsWith('NV-');
    const isCreditSale =
      s.paymentType === 1 ||
      String(s.paymentType || '').toUpperCase() === 'CREDIT' ||
      s.billingTypeId === 2;
    const statusStr = String(s.status || '').toUpperCase();
    const isCancelledSale =
      s.status === 4 ||
      statusStr === 'CANCELLED' ||
      s.isCancelled === true ||
      (typeof s.notes === 'string' && s.notes.includes('DEVUELTA'));
    const isPartialOrPending =
      s.status === 2 ||
      statusStr === 'PARTIAL' ||
      statusStr === 'PENDING' ||
      s.statusId === 2;

    return {
      id: s.id,
      billingNumber:
        s.invoiceFolio ||
        s.billingNumber ||
        s.invoiceNumber ||
        s.ncf ||
        `${isNonFiscal ? 'NV' : 'FAC'}-${String(s.id).padStart(6, '0')}`,
      creationDate: s.date || s.creationDate || s.createdAt || new Date().toISOString(),
      clientId: s.customerId || s.clientId || 0,
      clientName: s.customerName || s.clientName || s.fiscalBusinessName || `Cliente #${s.customerId || s.clientId || ''}`,
      clientRnc: isNonFiscal ? '' : (s.customerRnc || s.fiscalRnc || s.clientRnc || ''),
      billingTypeId: isCreditSale ? 2 : 1,
      billingTypeName: s.billingTypeName || (isCreditSale ? 'Crédito' : 'Contado'),
      voucherTypeId: isNonFiscal ? 0 : voucherInfo.id,
      voucherTypeName: isNonFiscal ? 'Venta Directa (Sin e-CF)' : (s.voucherTypeName || voucherInfo.name),
      isNonFiscal,
      ncf: isNonFiscal ? '' : (s.ncf || (folioStr.startsWith('B') || folioStr.startsWith('E') ? folioStr : '')),
      statusId: isCancelledSale ? 3 : (isPartialOrPending ? 2 : 1),
      hasAFullCreditNote: isCancelledSale || s.hasAFullCreditNote === true,
      notes: s.notes,
      amountSubTotal: subTotal,
      amountDesc: Number(s.discount ?? s.amountDesc ?? 0),
      amountItbis: itbis,
      amountTotal: totalAmount,
      isDelivery: Boolean(s.isDelivery ?? s.IsDelivery ?? false),
      deliveryAddress: s.deliveryAddress ?? s.DeliveryAddress ?? '',
      deliveryFee: Number(s.deliveryFee ?? s.DeliveryFee ?? 0),
      productDetails: mappedItems,
      details: mappedItems,
    };
  }

  async createBilling(header: HeaderDto, items: ProductDetails[]): Promise<ApiResponse<Billing>> {
    const totals = this.calculateTotals(items, header);

    let cashSessionId: number | undefined;
    if (header.billingTypeId === 1) { // Contado
      try {
        const sessionRes = await this.cashRegisterService.getActiveSession();
        if (sessionRes?.success && sessionRes.data) {
          cashSessionId = sessionRes.data.sessionId || sessionRes.data.id;
        }
      } catch {
        // ignore
      }
    }

    const isNonFiscal = header.documentMode === 'NON_FISCAL' || Number(header.voucherTypeId) === 0;
    const isCredit = header.billingTypeId === 2;
    const dueDate = isCredit
      ? new Date(Date.now() + (Number(header.paymentTermDays) || 30) * 86400000).toISOString()
      : null;

    const salePayload = {
      customerId: header.clientId || null,
      voucherType: this.mapFrontendVoucherToBackend(header.voucherTypeId, header.documentMode),
      paymentType: isCredit ? 1 : 0, // 0 = CASH, 1 = CREDIT
      paymentMethod: isCredit ? 4 : 0, // 0 = CASH, 4 = CREDIT
      originChannel: isCredit ? 2 : 0, // 0 = ADMINISTRATIVO, 2 = CREDITO
      dueDate,
      taxRate: totals.totalItbis > 0 ? 18 : 0,
      taxAmount: totals.totalItbis,
      discount: totals.totalDiscount,
      taxWithheld:
        Math.round(
          ((totals.retentionItbisAmount || 0) + (totals.retentionIsrAmount || 0)) * 100,
        ) / 100,
      legalTip: totals.legalTipAmount || 0,
      fiscalRnc: isNonFiscal ? null : (header.rncOrCedula || null),
      fiscalBusinessName: header.clientName || null,
      isDelivery: Boolean(header.isDelivery),
      deliveryAddress: header.isDelivery ? (header.deliveryAddress || '').trim() : null,
      deliveryFee: header.isDelivery ? (totals.deliveryFee || 0) : 0,
      total: totals.netPayableAmount ?? totals.totalAmount,
      paidAmount: isCredit ? 0 : (totals.netPayableAmount ?? totals.totalAmount),
      cashSessionId: cashSessionId || null,
      warehouseId: header.warehouseId || 1,
      details: items.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        unitPrice: it.price,
        discount: it.discountAmount || (it as any).discount || 0,
        tax: it.itbisAmount || (it as any).itbis || 0,
        warehouseId: header.warehouseId || 1,
      })),
    };

    // 1. Delegar operación transaccional completa al backend (/Sale)
    const saleRes = await this.api.post<any, any>('/Sale', salePayload);
    const createdBilling: any = saleRes?.data || saleRes;

    const confirmedNCF = isNonFiscal ? '' : (createdBilling?.ncf || createdBilling?.invoiceFolio || '');
    const confirmedNumber =
      createdBilling?.billingNumber ||
      createdBilling?.invoiceNumber ||
      createdBilling?.invoiceFolio ||
      `${isNonFiscal ? 'NV' : 'FAC'}-${createdBilling?.id || Date.now()}`;
    const voucherInfo = this.mapBackendVoucherToFrontend(
      createdBilling?.voucherType,
      isNonFiscal ? 0 : header.voucherTypeId,
    );

    const newBilling: Billing = {
      id: createdBilling?.id || Date.now(),
      prefix: isNonFiscal ? 'NV' : 'FAC',
      billingNumber: confirmedNumber,
      creationDate: createdBilling?.date || createdBilling?.creationDate || new Date().toISOString(),
      clientId: header.clientId,
      clientName: createdBilling?.customerName || header.clientName || `Cliente #${header.clientId}`,
      clientRnc: isNonFiscal ? '' : (createdBilling?.customerRnc || header.rncOrCedula || '000-0000000-0'),
      billingTypeId: header.billingTypeId,
      billingTypeName: isCredit ? 'Crédito' : 'Contado',
      voucherTypeId: isNonFiscal ? 0 : voucherInfo.id,
      voucherTypeName: isNonFiscal ? 'Venta Directa (Sin e-CF)' : voucherInfo.name,
      isNonFiscal,
      ncf: confirmedNCF,
      warehouseId: header.warehouseId,
      statusId: 1, // Emitida
      amountSubTotal: createdBilling?.subTotal ?? createdBilling?.amountSubTotal ?? totals.subtotalAmount,
      amountDesc: createdBilling?.discount ?? createdBilling?.amountDesc ?? totals.totalDiscount,
      amountItbis: createdBilling?.tax ?? createdBilling?.amountItbis ?? totals.totalItbis,
      amountTotal: createdBilling?.total ?? createdBilling?.amountTotal ?? totals.totalAmount,
      isDelivery: Boolean(createdBilling?.isDelivery ?? header.isDelivery ?? false),
      deliveryAddress: createdBilling?.deliveryAddress ?? (header.isDelivery ? (header.deliveryAddress || '').trim() : ''),
      deliveryFee: Number(createdBilling?.deliveryFee ?? (header.isDelivery ? (totals.deliveryFee || 0) : 0)),
      legalTipAmount: totals.legalTipAmount,
      retentionItbisAmount: totals.retentionItbisAmount,
      retentionIsrAmount: totals.retentionIsrAmount,
      netPayableAmount: totals.netPayableAmount,
      hasAFullCreditNote: false,
      showDetail: false,
      productDetails: items,
      details: items,
      cashSessionId,
      paymentMethod: header.billingTypeId === 1 ? 'CASH' : 'MIXED',
    };

    // 2. Cache local para consulta rápida offline
    const currentList = this.getLocalBillings();
    currentList.unshift(newBilling);
    this.saveLocalBillings(currentList);

    return {
      success: true,
      data: newBilling,
      message: isNonFiscal
        ? `Venta directa ${confirmedNumber} registrada exitosamente (sin e-CF).`
        : `Factura ${confirmedNumber} emitida exitosamente ${confirmedNCF ? `con NCF ${confirmedNCF}` : ''}.`,
    };
  }

  async fiscalizeBilling(
    saleId: number,
    voucherTypeId: number,
    fiscalRnc?: string,
    fiscalBusinessName?: string,
  ): Promise<ApiResponse<Billing>> {
    const backendVoucher = this.mapFrontendVoucherToBackend(voucherTypeId, 'FISCAL');
    const res = await this.api.post<any, any>(`/Sale/${saleId}/fiscalize`, {
      voucherType: backendVoucher,
      fiscalRnc: fiscalRnc?.trim() || null,
      fiscalBusinessName: fiscalBusinessName?.trim() || null,
    });
    const raw = res?.data || res;
    const mapped = this.mapSaleToBilling(raw);
    const list = this.getLocalBillings().map((b) => (b.id === mapped.id ? mapped : b));
    this.saveLocalBillings(list);
    return {
      success: true,
      data: mapped,
      message:
        res?.message ||
        `Factura convertida a comprobante fiscal ${mapped.ncf || mapped.billingNumber} exitosamente.`,
    };
  }

  async getQuotationForBilling(quotationId: string | number): Promise<ApiResponse<{ header: HeaderDto; items: ProductDetails[] }>> {
    try {
      const res = await this.api.get<any, any>(`/Quotation/${quotationId}`);
      if (res) {
        const data = res.data || res;
        return {
          success: true,
          data: {
            header: {
              clientId: data.clientId || 1,
              clientName: data.clientName || 'Cliente Cotización',
              billingTypeId: 1,
              voucherTypeId: 1,
              warehouseId: data.warehouseId || 1,
            },
            items: (data.items || data.details || []).map((it: any) => ({
              productId: it.productId,
              barCode: it.barCode || `PROD-${it.productId}`,
              productName: it.productName || `Producto #${it.productId}`,
              quantity: it.quantity || 1,
              price: it.price || it.unitPrice || 0,
              discountPercentage: it.discountPercentage || 0,
              discountAmount: it.discountAmount || 0,
              itbisPercentage: 18,
              itbisAmount: it.itbisAmount || 0,
              subTotal: it.subTotal || 0,
              totalAmount: it.totalAmount || 0,
              warehouseId: data.warehouseId || 1,
            })),
          },
        };
      }
    } catch (e) {
      console.error('Error fetching quotation for billing:', e);
    }

    return {
      success: false,
      message: 'No se pudo cargar la cotización desde el servidor.',
      data: null as any,
    };
  }
}
