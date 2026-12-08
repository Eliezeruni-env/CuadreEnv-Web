import { Injectable, inject } from '@angular/core';
import { ApiClientService, extractArray, getCompanyId } from '../../cuadreEnv/services/apiClient';
import { WarehouseService } from './warehouse.service';
import { ProductService } from '../../products/services/product.service';
import type { ApiResponse } from '../../cuadreEnv/types/api';
import type { Stock } from '../../../app/models/product';

const STOCK_STORAGE_KEY = 'cuadreenv_stock_db';

@Injectable({
  providedIn: 'root',
})
export class StockService {
  private api = inject(ApiClientService);
  private warehouseService = inject(WarehouseService);
  private productService = inject(ProductService);

  private isInitializing = false;
  private lastInitAttempt = 0;
  private readonly INIT_COOLDOWN_MS = 15000;

  private getStockKey(): string {
    const compId = getCompanyId();
    return compId ? `${STOCK_STORAGE_KEY}_${compId}` : STOCK_STORAGE_KEY;
  }

  private getLocalStock(): Stock[] {
    try {
      const raw = localStorage.getItem(this.getStockKey());
      if (raw) return JSON.parse(raw);
    } catch {
      // fallback
    }
    return [];
  }

  private saveLocalStock(list: Stock[]): void {
    try {
      localStorage.setItem(this.getStockKey(), JSON.stringify(list));
    } catch (e) {
      console.error('Error saving local stock:', e);
    }
  }

  async initializeStockIfEmpty(): Promise<void> {
    const current = this.getLocalStock();
    if (current.length > 0) return;

    const now = Date.now();
    if (this.isInitializing || now - this.lastInitAttempt < this.INIT_COOLDOWN_MS) {
      return;
    }
    this.isInitializing = true;
    this.lastInitAttempt = now;

    try {
      // Build initial stock matrix from warehouses and physical products only (services have NO stock)
      const [whRes, prodRes] = await Promise.all([
        this.warehouseService.getWarehouses().catch(() => null),
        this.productService.getPagedProducts(1, 100).catch(() => null),
      ]);

      const warehouses = whRes?.data || [];
      const allProducts = prodRes?.data?.items || [];
      const products = allProducts.filter((p: any) => {
        const isService =
          p.isService === true ||
          p.type === 'service' ||
          p.type === 'Servicio' ||
          p.productTypeId === 2 ||
          p.ProductTypeId === 2 ||
          p.invoiceWithoutStock === true ||
          String(p.barcode || p.reference || '').toUpperCase().startsWith('SERV') ||
          String(p.productTypeName || p.productType?.name || '').toLowerCase().includes('serv') ||
          String(p.categoryName || p.category?.name || '').toLowerCase().includes('serv');
        return !isService;
      });

      if (warehouses.length === 0 || products.length === 0) {
        return;
      }

    const initialStock: Stock[] = [];
    let idCounter = 1;

    for (const wh of warehouses) {
      for (const p of products) {
        const pId = p.id || 0;
        const pDesc = p.description || `Producto #${pId}`;
        const pBarcode = p.barcode || undefined;
        const pCost = p.cost || 0;
        const pPrice = (p as any).priceList || (p as any).price || (pCost ? pCost * 1.3 : 0);
        const baseQty = wh.isMain ? (Number(p.stock) || 0) : 0;

        initialStock.push({
          id: idCounter++,
          warehouseId: wh.id,
          warehouseName: wh.name,
          productId: pId,
          productName: pDesc,
          barcode: pBarcode,
          quantity: baseQty,
          minimumQuantity: p.minimumQuantity || 5,
          maximumQuantity: p.maximumQuantity || 0,
          cost: pCost,
          price: pPrice,
          lastUpdated: new Date().toISOString(),
        });
      }
    }

      this.saveLocalStock(initialStock);
    } catch (err) {
      console.warn('[StockService] initializeStockIfEmpty encountered an error:', err);
    } finally {
      this.isInitializing = false;
    }
  }

  async syncMissingCatalogProducts(currentList: Stock[]): Promise<void> {
    try {
      const prodRes = await this.productService.getPagedProducts(1, 100).catch(() => null);
      const allProducts = prodRes?.data?.items || [];
      if (!allProducts || allProducts.length === 0) return;

      const physicalProducts = allProducts.filter((p: any) => {
        const isService =
          p.isService === true ||
          p.type === 'service' ||
          p.type === 'Servicio' ||
          p.productTypeId === 2 ||
          p.ProductTypeId === 2 ||
          p.invoiceWithoutStock === true ||
          String(p.barcode || p.reference || '').toUpperCase().startsWith('SERV');
        return !isService;
      });

      const existingProductIds = new Set(currentList.map((s) => s.productId));
      const whRes = await this.warehouseService.getWarehouses().catch(() => null);
      const warehouses = whRes?.data || [];
      const defaultWh = warehouses.find((w) => w.isMain) || warehouses[0] || { id: 1, name: 'Almacén Principal' };

      let modified = false;
      let idCounter = Date.now();

      for (const p of physicalProducts) {
        const pId = p.id || 0;
        if (!pId) continue;
        if (!existingProductIds.has(pId)) {
          const pCost = p.cost || 0;
          const pPrice = (p as any).priceList || (p as any).price || (pCost ? pCost * 1.3 : 0);
          const baseQty = Number(p.stock) || 0;

          currentList.push({
            id: idCounter++,
            warehouseId: defaultWh.id,
            warehouseName: defaultWh.name,
            productId: pId,
            productName: p.description || `Producto #${pId}`,
            barcode: p.barcode || undefined,
            quantity: baseQty,
            minimumQuantity: p.minimumQuantity || 5,
            maximumQuantity: p.maximumQuantity || 0,
            cost: pCost,
            price: pPrice,
            lastUpdated: new Date().toISOString(),
          });
          existingProductIds.add(pId);
          modified = true;
        }
      }

      if (modified) {
        this.saveLocalStock(currentList);
      }
    } catch {}
  }

  async getStock(filters?: {
    warehouseId?: number;
    productId?: number;
    q?: string;
  }): Promise<ApiResponse<Stock[]>> {
    // Fuente de verdad: consultar directamente la base de datos (Almacenes + Inventario por almacén + Catálogo de Productos)
    let list: Stock[] = [];
    let loadedFromDb = false;

    try {
      const [whRes, prodRes] = await Promise.all([
        this.warehouseService.getWarehouses().catch(() => null),
        this.productService.getPagedProducts(1, 500, undefined, undefined, undefined, true).catch(() => null),
      ]);

      const warehouses = (whRes?.data || []).filter((w) => w.isActive !== false);
      const allProducts = prodRes?.data?.items || [];
      const physicalProducts = allProducts.filter((p: any) => {
        const isService =
          p.isService === true ||
          p.type === 'service' ||
          p.type === 'Servicio' ||
          p.productTypeId === 2 ||
          p.ProductTypeId === 2 ||
          p.invoiceWithoutStock === true ||
          String(p.barcode || p.reference || '').toUpperCase().startsWith('SERV');
        return !isService && p.active !== false && !p.isDeleted;
      });

      if (warehouses.length > 0 && physicalProducts.length > 0) {
        const productById = new Map<number, any>();
        for (const p of physicalProducts) {
          if (p.id) productById.set(Number(p.id), p);
        }

        // Consultar existencias reales en PostgreSQL por almacén (GET /Inventory/stock/warehouse/{id})
        const stockByWh = await Promise.all(
          warehouses.map(async (wh) => {
            try {
              const res = await this.api.get<any, any>(`/Inventory/stock/warehouse/${wh.id}`, {
                headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' },
              });
              const rows = extractArray<any>(res);
              return { wh, rows, ok: true };
            } catch {
              return { wh, rows: [] as any[], ok: false };
            }
          }),
        );

        const mainWh = warehouses.find((w) => w.isMain) || warehouses[0];
        const qtyByWhAndProduct = new Map<string, number>();
        const sumByProduct = new Map<number, number>();

        for (const entry of stockByWh) {
          for (const row of entry.rows) {
            const pId = Number(row.productId ?? row.ProductId ?? 0);
            const qty = Math.max(0, Number(row.quantity ?? row.Quantity ?? 0) || 0);
            if (pId > 0) {
              qtyByWhAndProduct.set(`${entry.wh.id}:${pId}`, qty);
              sumByProduct.set(pId, (sumByProduct.get(pId) || 0) + qty);
            }
          }
        }

        const dbStock: Stock[] = [];
        let idCounter = 1;
        const nowIso = new Date().toISOString();

        for (const wh of warehouses) {
          for (const p of physicalProducts) {
            const pId = Number(p.id || 0);
            if (!pId) continue;
            const key = `${wh.id}:${pId}`;
            const hasWhRow = qtyByWhAndProduct.has(key);
            const hasAnyWhStock = (sumByProduct.get(pId) || 0) > 0;
            const dbQty = hasWhRow
              ? qtyByWhAndProduct.get(key)!
              : wh.id === mainWh.id && !hasAnyWhStock
                ? Math.max(0, Number(p.stock) || 0)
                : 0;

            // Mostrar en cada almacén los productos con existencia real o todos en el almacén principal
            if (dbQty > 0 || hasWhRow || wh.id === mainWh.id) {
              dbStock.push({
                id: idCounter++,
                warehouseId: wh.id,
                warehouseName: wh.name,
                productId: pId,
                productName: p.description || `Producto #${pId}`,
                barcode: p.barcode || undefined,
                quantity: dbQty,
                minimumQuantity: Number(p.minimumQuantity) || 5,
                maximumQuantity: Number(p.maximumQuantity) || 0,
                cost: Math.max(0, Number(p.cost) || 0),
                price: Math.max(0, Number((p as any).price ?? (p as any).priceList) || 0),
                lastUpdated: nowIso,
              });
            }
          }
        }

        list = dbStock;
        this.saveLocalStock(dbStock);
        loadedFromDb = true;
      }
    } catch {
      loadedFromDb = false;
    }

    if (!loadedFromDb) {
      await this.initializeStockIfEmpty();
      list = this.getLocalStock();
    }

    if (filters?.warehouseId) {
      list = list.filter((s) => s.warehouseId === Number(filters.warehouseId));
    }
    if (filters?.productId) {
      list = list.filter((s) => s.productId === Number(filters.productId));
    }
    if (filters?.q?.trim()) {
      const query = filters.q.toLowerCase().trim();
      list = list.filter(
        (s) =>
          s.productName.toLowerCase().includes(query) ||
          (s.barcode && s.barcode.toLowerCase().includes(query)) ||
          s.warehouseName.toLowerCase().includes(query),
      );
    }

    return { success: true, data: list };
  }

  async getProductStockInWarehouse(warehouseId: number, productId: number): Promise<number> {
    await this.initializeStockIfEmpty();
    const list = this.getLocalStock();
    const item = list.find((s) => s.warehouseId === warehouseId && s.productId === productId);
    return item ? item.quantity : 0;
  }

  async setInitialStock(
    productId: number,
    initialStock: number,
    productName: string,
    barcode?: string,
    cost?: number,
    price?: number,
    warehouseId: number = 1,
  ): Promise<void> {
    await this.initializeStockIfEmpty();
    const list = this.getLocalStock();
    let item = list.find((s) => s.warehouseId === warehouseId && s.productId === productId);

    if (item) {
      item.quantity = initialStock;
      item.lastUpdated = new Date().toISOString();
      if (productName) item.productName = productName;
      if (barcode) item.barcode = barcode;
      if (cost !== undefined) item.cost = cost;
      if (price !== undefined) item.price = price;
    } else {
      const whRes = await this.warehouseService.getWarehouse(warehouseId).catch(() => null);
      const whName = whRes?.data?.name || `Almacén #${warehouseId}`;
      item = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        warehouseId,
        warehouseName: whName,
        productId,
        productName: productName || `Producto #${productId}`,
        barcode: barcode || '',
        quantity: initialStock,
        minimumQuantity: 5,
        maximumQuantity: 100,
        cost: cost || 0,
        price: price || (cost ? cost * 1.3 : 0),
        lastUpdated: new Date().toISOString(),
      };
      list.push(item);
    }
    this.saveLocalStock(list);
  }

  async updateStock(
    warehouseId: number,
    productId: number,
    quantityChange: number,
    productName?: string,
    barcode?: string,
    syncBackend: boolean = true,
  ): Promise<Stock> {
    await this.initializeStockIfEmpty();
    const list = this.getLocalStock();
    let item = list.find((s) => s.warehouseId === warehouseId && s.productId === productId);

    if (!item) {
      const whRes = await this.warehouseService.getWarehouse(warehouseId).catch(() => null);
      const whName = whRes?.data?.name || `Almacén #${warehouseId}`;

      // Si el producto no existía en el almacén pero tenía stock inicial registrado en su catálogo:
      let baseInitialQty = 0;
      let pCost = 0;
      let pPrice = 0;
      try {
        const prodRes = await this.productService.getProduct(productId);
        if (prodRes?.data) {
          baseInitialQty = Number(prodRes.data.stock) || 0;
          pCost = Number(prodRes.data.cost) || 0;
          pPrice = Number(prodRes.data.price || (prodRes.data as any).priceList) || 0;
        }
      } catch {}

      item = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        warehouseId,
        warehouseName: whName,
        productId,
        productName: productName || `Producto #${productId}`,
        barcode: barcode || '',
        quantity: baseInitialQty, // Preserva el stock inicial al registrar la primera entrada
        minimumQuantity: 5,
        maximumQuantity: 100,
        cost: pCost,
        price: pPrice,
        lastUpdated: new Date().toISOString(),
      };
      list.push(item);
    }

    item.quantity = Math.max(0, Number(item.quantity || 0) + quantityChange);
    item.lastUpdated = new Date().toISOString();
    this.saveLocalStock(list);

    // Sync global product stock only when requested (NOT after backend sales, which already deduct stock atomically)
    if (syncBackend) {
      try {
        const globalQty = Math.max(
          0,
          list
            .filter((s) => s.productId === productId)
            .reduce((acc, s) => acc + Math.max(0, Number(s.quantity || 0)), 0),
        );

        const p = await this.productService.getProduct(productId);
        if (p?.success && p.data) {
          await this.productService.updateProduct({
            ...p.data,
            stock: globalQty,
          });
        }
      } catch {
        // ignore
      }
    }

    return item;
  }

  getStockStatus(
    quantity: number,
    minQty: number = 5,
    maxQty?: number | null,
  ): { label: string; badgeClass: string; color: string; type: 'CRITICAL' | 'LOW' | 'NORMAL' | 'OVERSTOCK' } {
    if (quantity <= 0) {
      return {
        label: 'Agotado / Crítico',
        badgeClass: 'status-badge-danger px-2.5 py-1 rounded-pill',
        color: '#dc3545',
        type: 'CRITICAL',
      };
    }
    if (quantity <= minQty) {
      return {
        label: 'Stock Mínimo',
        badgeClass: 'status-badge-warning px-2.5 py-1 rounded-pill',
        color: '#f59e0b',
        type: 'LOW',
      };
    }
    if (maxQty != null && maxQty > 0 && quantity >= maxQty) {
      return {
        label: 'Sobre-stock',
        badgeClass: 'status-badge-subtle-primary px-2.5 py-1 rounded-pill',
        color: '#252b46',
        type: 'OVERSTOCK',
      };
    }
    return {
      label: 'Normal',
      badgeClass: 'status-badge-success px-2.5 py-1 rounded-pill',
      color: '#198754',
      type: 'NORMAL',
    };
  }
}
