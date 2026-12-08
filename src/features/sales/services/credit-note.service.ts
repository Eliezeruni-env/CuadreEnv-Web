import { Injectable, inject } from '@angular/core';
import { ApiClientService, extractArray, getCompanyId } from '../../cuadreEnv/services/apiClient';
import { SaleService } from './sale.service';
import { CashRegisterService } from '../../cash-register/services/cash-register.service';
import { ProductService } from '../../products/services/product.service';
import type { ApiResponse } from '../../cuadreEnv/types/api';
import type { CreditNote, WarehouseEntry } from '../../../app/models/credit-note';
import type { ProductDetails } from '../../../app/models/product-details';
import type { Billing } from '../../../app/models/billing';

const CREDIT_NOTES_STORAGE_KEY = 'cuadreenv_credit_notes_db';
const BILLING_STORAGE_KEY = 'cuadreenv_billing_invoices_db';

@Injectable({
  providedIn: 'root',
})
export class CreditNoteService {
  private api = inject(ApiClientService);
  private saleService = inject(SaleService);
  private cashRegisterService = inject(CashRegisterService);
  private productService = inject(ProductService);

  private getCreditNotesStorageKey(): string {
    const cid = getCompanyId();
    return cid ? `${CREDIT_NOTES_STORAGE_KEY}_${cid}` : CREDIT_NOTES_STORAGE_KEY;
  }

  private getLocalCreditNotes(): CreditNote[] {
    try {
      const raw = localStorage.getItem(this.getCreditNotesStorageKey());
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private saveLocalCreditNotes(list: CreditNote[]): void {
    try {
      localStorage.setItem(this.getCreditNotesStorageKey(), JSON.stringify(list));
    } catch (e) {
      console.error('Error saving local credit notes:', e);
    }
  }

  private mapApiCreditNote(cn: any): CreditNote {
    const rawDetails: any[] = Array.isArray(cn.creditNoteDetails)
      ? cn.creditNoteDetails
      : Array.isArray(cn.details)
        ? cn.details
        : [];

    const mappedDetails: ProductDetails[] = rawDetails.map((d: any) => {
      const qty = Number(d.quantity ?? 0) || 0;
      const unitPrice = Number(d.unitPrice ?? d.price ?? 0) || 0;
      const lineTotal = Math.round((Number(d.lineTotal ?? d.totalAmount ?? qty * unitPrice) || 0) * 100) / 100;
      const lineSub = Math.round((Number(d.subTotal ?? lineTotal) || 0) * 100) / 100;
      const lineTax = Math.round((Number(d.taxAmount ?? d.itbisAmount ?? Math.max(0, lineTotal - lineSub)) || 0) * 100) / 100;
      return {
        productId: Number(d.productId) || 0,
        barCode: d.productCode || d.barCode || (d.productId ? `PROD-${d.productId}` : 'N/A'),
        productName: d.productName || `Producto #${d.productId || ''}`,
        quantity: qty,
        price: unitPrice,
        discountPercentage: 0,
        discountAmount: 0,
        itbisPercentage: lineSub > 0 && lineTax > 0 ? Math.round((lineTax / lineSub) * 100) : 0,
        itbisAmount: lineTax,
        subTotal: lineSub,
        totalAmount: lineTotal,
      } as ProductDetails;
    });

    const detailsTotalSum = Math.round(mappedDetails.reduce((s, d) => s + (Number(d.totalAmount) || 0), 0) * 100) / 100;
    const total = Math.round((Number(cn.amountTotal ?? cn.totalAmount ?? detailsTotalSum) || 0) * 100) / 100;
    const subTotal =
      cn.amountSubTotal != null || cn.subTotal != null
        ? Math.round((Number(cn.amountSubTotal ?? cn.subTotal) || 0) * 100) / 100
        : total;
    const itbis =
      cn.amountItbis != null || cn.taxAmount != null
        ? Math.round((Number(cn.amountItbis ?? cn.taxAmount) || 0) * 100) / 100
        : Math.round(Math.max(0, total - subTotal) * 100) / 100;

    const rawRefundMethod = String(cn.refundMethod || 'BALANCE').toUpperCase();
    const refundMethod: 'CASH' | 'TRANSFER' | 'CREDIT' | 'BALANCE' =
      rawRefundMethod === 'CASH' || rawRefundMethod === 'TRANSFER' || rawRefundMethod === 'CREDIT'
        ? (rawRefundMethod as 'CASH' | 'TRANSFER' | 'CREDIT')
        : 'BALANCE';

    const saleId = Number(cn.saleId ?? cn.billingId ?? 0) || 0;
    const invoiceNumber = cn.invoiceNumber || cn.billingNumber || (saleId ? `FAC-${String(saleId).padStart(6, '0')}` : '');
    const number = cn.number || cn.creditNoteNumber || `CN-${cn.id}`;

    return {
      id: cn.id,
      prefix: 'NC',
      creditNoteNumber: number,
      ncf: cn.ncf || number,
      originalNcf: cn.originalNcf || invoiceNumber,
      billingId: saleId,
      billingNumber: invoiceNumber,
      customerId: Number(cn.customerId ?? cn.clientId ?? 0) || 0,
      customerName: cn.customerName || cn.clientName || 'Consumidor final',
      statusId: Number(cn.statusId) || 2,
      creditNoteType: Number(cn.creditNoteType) || 1,
      amountSubTotal: subTotal,
      amountDesc: Math.round((Number(cn.amountDesc ?? 0) || 0) * 100) / 100,
      amountItbis: itbis,
      amountTotal: total,
      creditNoteDetails: mappedDetails,
      refundMethod,
      observations: cn.reason || cn.observations || 'Devolución / Nota de crédito',
      creationDate: cn.date || cn.creationDate || new Date().toISOString(),
    };
  }

  private getLocalBillings(): Billing[] {
    try {
      const cid = getCompanyId();
      const raw =
        localStorage.getItem(cid ? `${BILLING_STORAGE_KEY}_${cid}` : BILLING_STORAGE_KEY) ||
        localStorage.getItem(BILLING_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  async getCreditNotes(): Promise<ApiResponse<CreditNote[]>> {
    try {
      const res = await this.api.get<any, any>('/CreditNote', {
        headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' },
      });
      const list = (extractArray<any>(res) || []).map((cn) => this.mapApiCreditNote(cn));
      this.saveLocalCreditNotes(list);
      return { success: true, data: list };
    } catch {
      return { success: true, data: this.getLocalCreditNotes() };
    }
  }

  async getCreditNote(id: number): Promise<ApiResponse<CreditNote>> {
    try {
      const res = await this.api.get<any, any>(`/CreditNote/${id}`, {
        headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' },
      });
      const item = res?.data ?? res;
      if (item && item.id) {
        return { success: true, data: this.mapApiCreditNote(item) };
      }
    } catch {
      // offline fallback
    }
    const local = this.getLocalCreditNotes().find((cn) => cn.id === id);
    if (local) return { success: true, data: local };
    return { success: false, message: 'Nota de crédito no encontrada.' };
  }

  async searchInvoiceForCreditNote(invoiceNumberOrId: string): Promise<ApiResponse<{
    saleId: number;
    billingNumber: string;
    clientId: number;
    clientName: string;
    clientRnc?: string;
    originalNcf: string;
    warehouseId: number;
    creationDate: string;
    items: ProductDetails[];
  }>> {
    const clean = invoiceNumberOrId.trim();
    if (!clean) {
      return { success: false, message: 'Ingrese el número de factura a buscar.' };
    }

    // Extract ID if formatted as FAC-00123 or VTA-000123 or 12
    let targetId: number | null = null;
    const match = clean.match(/\d+$/);
    if (match) {
      targetId = parseInt(match[0], 10);
    }

    let foundInvoice: any = null;
    let isFromBillingModule = false;

    // 1. Try search in Billing module (local)
    const localBillings = this.getLocalBillings();
    const matchedBilling = localBillings.find(
      (b) =>
        b.id === targetId ||
        (b.billingNumber && b.billingNumber.toLowerCase() === clean.toLowerCase()) ||
        (b.ncf && b.ncf.toLowerCase() === clean.toLowerCase()) ||
        `FAC-${b.id}`.toLowerCase() === clean.toLowerCase(),
    );

    if (matchedBilling) {
      foundInvoice = matchedBilling;
      isFromBillingModule = true;
    }

    // 2. Try search in Sales POS module
    if (!foundInvoice) {
      try {
        const salesRes = await this.saleService.getSales({ pageNumber: 1, pageSize: 100 });
        if (salesRes?.success && salesRes.data) {
          const matchSale = salesRes.data.find(
            (s) =>
              s.id === targetId ||
              `FAC-${s.id}`.toLowerCase() === clean.toLowerCase() ||
              `VTA-${String(s.id).padStart(6, '0')}`.toLowerCase() === clean.toLowerCase() ||
              `VTA-${s.id}`.toLowerCase() === clean.toLowerCase(),
          );
          if (matchSale) {
            foundInvoice = matchSale;
          }
        }
      } catch (e) {
        console.warn('Error querying sales for credit note:', e);
      }
    }

    // 3. If found Sale, fetch detailed sale if items are empty
    if (foundInvoice && !isFromBillingModule && targetId) {
      try {
        const directRes = await this.saleService.getSale(targetId);
        if (directRes?.success && directRes.data) {
          foundInvoice = { ...foundInvoice, ...directRes.data };
        }
      } catch {
        // ignore
      }
    }

    if (!foundInvoice && targetId) {
      try {
        const directRes = await this.saleService.getSale(targetId);
        if (directRes?.success && directRes.data) {
          foundInvoice = directRes.data;
        }
      } catch {
        // ignore
      }
    }

    if (!foundInvoice) {
      return {
        success: false,
        message: `No se encontró ninguna factura con el identificador "${clean}". Verifique el formato (ej. FAC-00012, VTA-000012 o #12).`,
      };
    }

    const isAlreadyReturned =
      foundInvoice.status === 4 ||
      foundInvoice.statusId === 3 ||
      foundInvoice.isCancelled ||
      (typeof foundInvoice.notes === 'string' && foundInvoice.notes.includes('DEVUELTA'));

    if (isAlreadyReturned) {
      return {
        success: false,
        message: `La factura o venta ${clean} ya fue devuelta en su totalidad mediante nota de crédito.`,
      };
    }

    // Check existing credit notes for this invoice to calculate max returnable quantities
    const invoiceId = foundInvoice.id || targetId || 1;
    const existingNotes = this.getLocalCreditNotes().filter(
      (n) => n.billingId === invoiceId || n.billingNumber === foundInvoice.billingNumber,
    );

    // Extract raw details
    let rawDetails: any[] =
      foundInvoice.productDetails ||
      foundInvoice.details ||
      foundInvoice.items ||
      foundInvoice.saleDetails ||
      [];

    // If still empty but invoice has total, create default line
    const invTotal = Number(foundInvoice.amountTotal ?? foundInvoice.total ?? 0) || 0;
    if (rawDetails.length === 0 && invTotal > 0) {
      rawDetails = [
        {
          productId: foundInvoice.productId || 1,
          productName: foundInvoice.notes || foundInvoice.description || `Venta / Factura #${invoiceId}`,
          quantity: 1,
          price: invTotal,
          unitPrice: invTotal,
          discountPercentage: 0,
          discountAmount: 0,
          itbisPercentage: 18,
          itbisAmount: Math.round((invTotal - invTotal / 1.18) * 100) / 100,
          subTotal: Math.round((invTotal / 1.18) * 100) / 100,
          totalAmount: invTotal,
        },
      ];
    }

    // Load products list for names if needed
    let catalogProducts: any[] = [];
    try {
      const pRes = await this.productService.getPagedProducts(1, 100);
      if (pRes?.success && pRes.data?.items) {
        catalogProducts = pRes.data.items;
      }
    } catch {
      // ignore
    }

    const items: ProductDetails[] = rawDetails.map((d: any, idx: number) => {
      const pId = Number(d.productId || d.id || idx + 1);
      const catP = catalogProducts.find((p) => p.id === pId);

      const pName =
        d.productName ||
        d.description ||
        d.name ||
        catP?.description ||
        `Producto #${pId}`;

      const qty = Number(d.quantity || 1);
      const price = Number(d.price ?? d.unitPrice ?? (invTotal / Math.max(1, rawDetails.length))) || 0;

      // Calculate previously returned quantity for this product
      const prevReturned = existingNotes.reduce((acc, note) => {
        const itemNote = (note.creditNoteDetails || []).find((it) => it.productId === pId);
        return acc + (itemNote ? Number(itemNote.quantity || 0) : 0);
      }, 0);

      const maxReturn = Math.max(0, qty - prevReturned);

      const discountPerc = Number(d.discountPercentage || 0);
      const discAmt = Math.round(price * qty * (discountPerc / 100) * 100) / 100;
      const sub = Math.round((price * qty - discAmt) * 100) / 100;
      const itbisAmt = Math.round(sub * 0.18 * 100) / 100;
      const tot = Math.round((sub + itbisAmt) * 100) / 100;

      return {
        productId: pId,
        barCode: d.barCode || d.barcode || catP?.barcode || `PROD-${pId}`,
        productName: pName,
        quantity: qty,
        price: price,
        discountPercentage: discountPerc,
        discountAmount: discAmt,
        itbisPercentage: 18,
        itbisAmount: itbisAmt,
        subTotal: sub,
        totalAmount: tot,
        maxReturnQuantity: maxReturn,
        warehouseId: foundInvoice.warehouseId || 1,
      };
    });

    const bNumber =
      foundInvoice.billingNumber ||
      `FAC-${String(invoiceId).padStart(5, '0')}`;
    const ncfCode =
      foundInvoice.ncf ||
      foundInvoice.originalNcf ||
      `B02${String(invoiceId).padStart(8, '0')}`;

    return {
      success: true,
      data: {
        saleId: invoiceId,
        billingNumber: bNumber,
        clientId: foundInvoice.clientId || foundInvoice.customerId || 1,
        clientName: foundInvoice.clientName || foundInvoice.customerName || 'Consumidor final',
        clientRnc: foundInvoice.clientRnc || foundInvoice.customerRnc || '000-0000000-0',
        originalNcf: ncfCode,
        warehouseId: foundInvoice.warehouseId || 1,
        creationDate: foundInvoice.creationDate || foundInvoice.date || new Date().toISOString(),
        items: items,
      },
    };
  }

  async createCreditNote(note: CreditNote): Promise<ApiResponse<CreditNote>> {
    const rawDetails = note.creditNoteDetails || (note as any).details || [];
    const mappedDetails = rawDetails
      .map((d: any) => ({
        productId: Number(d.productId || d.id || 0),
        quantity: Number(d.quantity || 1),
        unitPrice: Number(d.unitPrice || d.price || 0),
        warehouseId: Number(d.warehouseId || note.warehouseId || 1),
      }))
      .filter((d) => d.productId > 0 && d.quantity > 0);

    if (mappedDetails.length === 0) {
      return {
        success: false,
        message: 'La nota de crédito debe tener al menos un detalle de producto.',
      };
    }

    const payload = {
      billingId: note.billingId,
      saleId: note.billingId || (note as any).saleId,
      billingNumber: note.billingNumber,
      originalNcf: note.originalNcf,
      customerId: note.customerId,
      warehouseId: note.warehouseId || mappedDetails[0]?.warehouseId || 1,
      reason: note.observations || (note as any).reason || 'Devolución de mercancía',
      refundMethod: note.refundMethod || 'CASH',
      creditNoteType: note.creditNoteType || 1,
      voucherTypeId: 3, // B04 Nota de Crédito
      amountSubTotal: note.amountSubTotal,
      amountDesc: note.amountDesc,
      amountItbis: note.amountItbis,
      amountTotal: note.amountTotal,
      details: mappedDetails,
      date: new Date().toISOString(),
    };

    let createdNote: any = null;
    try {
      const res = await this.api.post<any, any>('/CreditNote', payload);
      createdNote = res?.data || res;
    } catch (apiErr: any) {
      console.warn('API /CreditNote error:', apiErr);
      throw apiErr;
    }

    const assignedNumber = createdNote?.creditNoteNumber || `NC-${String(createdNote?.id || Date.now()).slice(-6)}`;
    const assignedNCF = createdNote?.ncf || '';

    const newNote: CreditNote = {
      ...note,
      id: createdNote?.id || Date.now(),
      prefix: 'NC',
      creditNoteNumber: assignedNumber,
      ncf: assignedNCF,
      statusId: 1, // Emitida
      creationDate: createdNote?.creationDate || new Date().toISOString(),
    };

    // Cache local de respaldo
    const currentList = this.getLocalCreditNotes();
    currentList.unshift(newNote);
    this.saveLocalCreditNotes(currentList);

    // Actualizar factura/venta original deduciendo los productos y actualizando montos
    try {
      const keysToUpdate = [
        BILLING_STORAGE_KEY,
        `cuadreenv_billing_invoices_db_default`,
        `cuadreenv_billing_invoices_db_1`,
        'cuadreenv_local_sales_cache',
      ];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('cuadreenv_billing_invoices_db') || k.startsWith('cuadreenv_local_sales_cache'))) {
          if (!keysToUpdate.includes(k)) keysToUpdate.push(k);
        }
      }

      keysToUpdate.forEach((storageKey) => {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return;
        try {
          const list: any[] = JSON.parse(raw);
          let changed = false;
          list.forEach((b) => {
            const isMatch =
              (note.billingId && b.id === note.billingId) ||
              (b.billingNumber && note.billingNumber && b.billingNumber.toLowerCase() === note.billingNumber.toLowerCase()) ||
              (b.invoiceNumber && note.billingNumber && b.invoiceNumber.toLowerCase() === note.billingNumber.toLowerCase()) ||
              (b.ncf && note.originalNcf && b.ncf.toLowerCase() === note.originalNcf.toLowerCase());

            if (isMatch) {
              changed = true;
              const details = b.productDetails || b.details || b.items || b.saleDetails || [];
              mappedDetails.forEach((cd: any) => {
                const line = details.find((p: any) => (p.productId || p.id) === cd.productId);
                if (line) {
                  line.originalQuantity = line.originalQuantity != null ? line.originalQuantity : line.quantity;
                  line.creditedQuantity = Math.round(((line.creditedQuantity || 0) + cd.quantity) * 100) / 100;
                  line.quantity = Math.max(0, Math.round((line.originalQuantity - line.creditedQuantity) * 100) / 100);

                  const pPrice = line.price || line.unitPrice || 0;
                  const discPerc = line.discountPercentage || line.discount || 0;
                  const discAmt = Math.round(pPrice * line.quantity * (discPerc / 100) * 100) / 100;
                  line.discountAmount = discAmt;
                  line.subTotal = Math.round((pPrice * line.quantity - discAmt) * 100) / 100;
                  line.subtotal = line.subTotal;
                  line.itbisAmount = Math.round(line.subTotal * 0.18 * 100) / 100;
                  line.itbis = line.itbisAmount;
                  line.totalAmount = Math.round((line.subTotal + line.itbisAmount) * 100) / 100;
                  line.total = line.totalAmount;
                }
              });

              const allCredited = details.length > 0 && details.every((it: any) => it.quantity === 0);
              const newSubTotal = Math.round(details.reduce((sum: number, it: any) => sum + (it.subTotal || it.subtotal || 0), 0) * 100) / 100;
              const newItbis = Math.round(details.reduce((sum: number, it: any) => sum + (it.itbisAmount || it.itbis || 0), 0) * 100) / 100;
              const newTotal = Math.round(details.reduce((sum: number, it: any) => sum + (it.totalAmount || it.total || 0), 0) * 100) / 100;

              b.amountSubTotal = newSubTotal;
              b.subtotal = newSubTotal;
              b.amountItbis = newItbis;
              b.itbis = newItbis;
              b.amountTotal = newTotal;
              b.total = newTotal;

              b.hasPartialCreditNote = !allCredited;
              b.hasAFullCreditNote = allCredited;
              b.creditNoteNumber = assignedNumber;
              b.creditNoteNcf = assignedNCF;
              b.creditNoteStatus = allCredited ? 'NC Total' : 'NC Parcial';
              b.statusName = allCredited ? 'Anulada por NC' : 'NC Parcial Aplicada';
              if (allCredited) {
                b.status = 4;
                b.statusId = 3;
                b.isCancelled = true;
              }
            }
          });

          if (changed) {
            localStorage.setItem(storageKey, JSON.stringify(list));
          }
        } catch {}
      });
    } catch (syncErr) {
      console.warn('Error syncing billing lines with credit note:', syncErr);
    }

    return {
      success: true,
      data: newNote,
      message: `Nota de Crédito ${assignedNumber} ${assignedNCF ? `(NCF: ${assignedNCF})` : ''} procesada exitosamente.`,
    };
  }

  async processWarehouseEntry(entry: WarehouseEntry): Promise<void> {
    try {
      await this.api.post<any, any>('/WarehouseEntry', entry);
    } catch {
      try {
        await this.api.post<any, any>('/Warehouse/entry', entry);
      } catch {
        // Update local product inventory if needed
        for (const item of entry.details) {
          try {
            const p = await this.productService.getProduct(item.productId);
            if (p?.success && p.data) {
              await this.productService.updateProduct({
                ...p.data,
                stock: (p.data.stock || 0) + item.quantity,
              });
            }
          } catch {
            // ignore
          }
        }
      }
    }
  }
}
