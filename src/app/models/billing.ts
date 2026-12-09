import type { ProductDetails } from './product-details';
export type { ProductDetails } from './product-details';

export interface HeaderDto {
  clientId: number;
  clientName?: string;
  documentMode?: 'FISCAL' | 'NON_FISCAL'; // FISCAL = Facturación (e-CF/NCF), NON_FISCAL = Venta sin e-CF
  billingTypeId: number; // Contado (1) o Crédito (2)
  voucherTypeId: number; // 0 = Sin e-CF, 1 = B02, 2 = B01, 3 = B15, 4 = B14
  warehouseId: number;
  rncOrCedula?: string;
  paymentTermDays?: number;
  retentionItbisPercentage?: number; // 0, 30, 100
  retentionIsrPercentage?: number;   // 0, 2, 10
  applyLegalTip?: boolean;           // 10% Propina Legal Ley 16-92
  isDelivery?: boolean;              // Envío a domicilio / Delivery
  deliveryAddress?: string;          // Dirección de destino del envío
  deliveryFee?: number;              // Costo cobrado por envío / delivery
}

export interface TotalModels {
  totalItbis: number;
  totalDiscount: number;
  subtotalAmount: number;
  deliveryFee?: number;
  totalAmount: number;
  legalTipAmount?: number;
  retentionItbisAmount?: number;
  retentionIsrAmount?: number;
  netPayableAmount?: number;
}

export interface Billing {
  id?: number;
  prefix?: string; // ej. 'FAC'
  billingNumber?: string;
  creationDate: Date | string;
  clientId: number;
  clientName?: string;
  clientRnc?: string;
  billingTypeId: number;
  billingTypeName?: string;
  isMobile?: boolean;
  originChannel?: string;
  voucherTypeId: number;
  voucherTypeName?: string;
  isNonFiscal?: boolean;
  ncf?: string;
  warehouseId?: number;
  statusId: number;
  statusName?: string;
  amountSubTotal: number;
  amountDesc: number;
  amountItbis: number;
  amountTotal: number;
  isDelivery?: boolean;
  deliveryAddress?: string;
  deliveryFee?: number;
  legalTipAmount?: number;
  retentionItbisAmount?: number;
  retentionIsrAmount?: number;
  netPayableAmount?: number;
  hasAFullCreditNote?: boolean;
  hasPartialCreditNote?: boolean;
  creditNoteStatus?: 'NC Parcial' | 'NC Total' | string;
  showDetail?: boolean; // Control UI para expandir fila
  productDetails: ProductDetails[];
  details?: ProductDetails[]; // Compatibilidad
  cashSessionId?: number;
  paymentMethod?: 'CASH' | 'CARD' | 'TRANSFER' | 'MIXED' | string;
  notes?: string;
}
