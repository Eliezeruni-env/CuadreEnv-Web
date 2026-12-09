import { Component, OnInit, signal, computed, inject, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ServiceService } from '../../services/service.service';
import { CategoryService } from '../../../products/services/category.service';
import { NotificationService } from '../../../cuadreEnv/services/notification.service';
import { ConfirmDialogService } from '../../../cuadreEnv/services/confirm-dialog.service';
import { TranslationService } from '../../../cuadreEnv/services/translation.service';
import { ServiceItemDto } from '../../models/service-item.model';
import { ServiceModalComponent } from '../service-modal/service-modal.component';
import {
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  SpinnerComponent,
} from '@coreui/angular';
import { IconDirective } from '@coreui/icons-angular';

@Component({
  selector: 'app-services-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SpinnerComponent,
    ServiceModalComponent,
  ],
  templateUrl: './services-list.component.html',
  styleUrls: ['./services-list.component.scss'],
})
export class ServicesListComponent implements OnInit {
  private readonly serviceService = inject(ServiceService);
  private readonly categoryService = inject(CategoryService);
  private readonly notification = inject(NotificationService);
  private readonly confirmService = inject(ConfirmDialogService);
  public readonly translationService = inject(TranslationService);
  private readonly router = inject(Router);

  @ViewChild(ServiceModalComponent) serviceModal!: ServiceModalComponent;

  services = signal<ServiceItemDto[]>([]);
  categories = signal<any[]>([]);
  isLoading = signal<boolean>(false);

  // Filters
  searchQuery = signal<string>('');
  statusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  selectedCategoryId = signal<number | null>(null);

  // Pagination
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);
  expandedServiceId = signal<number | string | null>(null);
  readonly Math = Math;

  toggleExpand(item: ServiceItemDto): void {
    const key = item.id ?? item.code;
    this.expandedServiceId.set(this.expandedServiceId() === key ? null : key);
  }

  isExpanded(item: ServiceItemDto): boolean {
    return this.expandedServiceId() === (item.id ?? item.code);
  }

  invoiceService(item: ServiceItemDto): void {
    this.router.navigate(['/sales/service'], {
      queryParams: item.id ? { serviceId: item.id } : undefined,
    });
  }

  getSelectedCategoryName(): string {
    const id = this.selectedCategoryId();
    if (!id) return '';
    const cat = this.categories().find((c) => Number(c.id) === Number(id));
    return cat ? (cat.name || cat.description || '') : '';
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value || '');
    this.currentPage.set(1);
  }

  onCategoryChange(value: number | null): void {
    this.selectedCategoryId.set(value);
    this.currentPage.set(1);
  }

  onStatusChange(value: 'ALL' | 'ACTIVE' | 'INACTIVE'): void {
    this.statusFilter.set(value);
    this.currentPage.set(1);
  }

  onPageSizeChange(size: number): void {
    this.pageSize.set(Number(size) || 10);
    this.currentPage.set(1);
  }

  goToPage(page: number): void {
    const total = this.totalPages();
    if (page >= 1 && page <= total) {
      this.currentPage.set(page);
    }
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('ALL');
    this.selectedCategoryId.set(null);
    this.currentPage.set(1);
  }

  // Sorting
  sortColumn = signal<string>('code');
  sortDirection = signal<'asc' | 'desc'>('asc');

  toggleSort(column: string) {
    if (this.sortColumn() === column) {
      this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortColumn.set(column);
      this.sortDirection.set('asc');
    }
    this.currentPage.set(1);
  }

  // KPIs
  totalCount = computed(() => this.services().length);
  activeCount = computed(() => this.services().filter((s) => s.isActive).length);
  avgPrice = computed(() => {
    const list = this.services();
    if (list.length === 0) return 0;
    const sum = list.reduce((acc, s) => acc + (Number(s.price) || 0), 0);
    return sum / list.length;
  });

  filteredServices = computed(() => {
    let list = this.services();

    const q = (this.searchQuery() || '').toLowerCase().trim();
    if (q) {
      list = list.filter(
        (s) =>
          (s.code || '').toLowerCase().includes(q) ||
          (s.name || '').toLowerCase().includes(q) ||
          (s.description ? s.description.toLowerCase().includes(q) : false)
      );
    }

    const catId = this.selectedCategoryId();
    if (catId !== null && catId !== undefined) {
      list = list.filter((s) => Number(s.categoryId) === Number(catId));
    }

    const st = this.statusFilter();
    if (st === 'ACTIVE') {
      list = list.filter((s) => s.isActive);
    } else if (st === 'INACTIVE') {
      list = list.filter((s) => !s.isActive);
    }

    const col = this.sortColumn();
    const dir = this.sortDirection();
    return [...list].sort((a, b) => {
      let valA: string | number = '';
      let valB: string | number = '';
      switch (col) {
        case 'code':
          valA = (a.code || '').toLowerCase();
          valB = (b.code || '').toLowerCase();
          break;
        case 'name':
          valA = (a.name || '').toLowerCase();
          valB = (b.name || '').toLowerCase();
          break;
        case 'category':
          valA = (a.categoryName || '').toLowerCase();
          valB = (b.categoryName || '').toLowerCase();
          break;
        case 'price':
          valA = Number(a.price) || 0;
          valB = Number(b.price) || 0;
          break;
        case 'cost':
          valA = Number(a.cost) || 0;
          valB = Number(b.cost) || 0;
          break;
        case 'margin':
          valA = this.getProfitMargin(a);
          valB = this.getProfitMargin(b);
          break;
        case 'status':
          valA = a.isActive ? 1 : 0;
          valB = b.isActive ? 1 : 0;
          break;
        default:
          valA = (a.code || '').toLowerCase();
          valB = (b.code || '').toLowerCase();
      }
      if (valA < valB) return dir === 'asc' ? -1 : 1;
      if (valA > valB) return dir === 'asc' ? 1 : -1;
      return 0;
    });
  });

  totalPages = computed(() => Math.max(1, Math.ceil(this.filteredServices().length / this.pageSize())));

  pagedServices = computed(() => {
    const list = this.filteredServices();
    const size = this.pageSize();
    const safePage = Math.min(this.currentPage(), Math.max(1, Math.ceil(list.length / size)));
    const start = (safePage - 1) * size;
    return list.slice(start, start + size);
  });

  async ngOnInit() {
    await Promise.all([this.loadServices(), this.loadCategories()]);
  }

  async loadCategories() {
    try {
      const res = await this.categoryService.getCategories();
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        this.categories.set(res.data);
      } else {
        this.categories.set([
          { id: 1, name: 'Mantenimiento' },
          { id: 2, name: 'Instalación' },
          { id: 3, name: 'Consultoría' },
        ]);
      }
    } catch {
      this.categories.set([
        { id: 1, name: 'Mantenimiento' },
        { id: 2, name: 'Instalación' },
        { id: 3, name: 'Consultoría' },
      ]);
    }
  }

  async loadServices() {
    this.isLoading.set(true);
    try {
      const list = await this.serviceService.getServices();
      this.services.set(Array.isArray(list) ? list : []);
    } catch (e) {
      this.services.set([]);
    } finally {
      this.isLoading.set(false);
    }
  }

  openCreateModal() {
    if (this.serviceModal) {
      this.serviceModal.openCreate();
    }
  }

  openViewModal(service: ServiceItemDto) {
    if (this.serviceModal) {
      this.serviceModal.openView(service);
    }
  }

  openEditModal(service: ServiceItemDto) {
    if (this.serviceModal) {
      this.serviceModal.openEdit(service);
    }
  }

  onServiceSaved(_service?: any) {
    this.loadServices();
  }

  async toggleStatus(service: ServiceItemDto) {
    if (!service.id) return;
    try {
      const newStatus = await this.serviceService.toggleServiceStatus(service.id);
      service.isActive = newStatus;
      this.services.set([...this.services()]);
      this.notification.info(`Servicio ${service.code} ${newStatus ? 'activado' : 'desactivado'}.`);
    } catch {
      this.notification.error('No se pudo cambiar el estado del servicio.');
    }
  }

  async deleteService(service: ServiceItemDto) {
    if (!service.id) return;
    const confirmed = await this.confirmService.confirm({
      title: '¿Eliminar Servicio?',
      message: `¿Estás seguro de que deseas eliminar el servicio ${service.code} - "${service.name}"? Esta acción no se puede deshacer.`,
      confirmText: 'Sí, Eliminar',
      cancelText: 'Cancelar',
    });

    if (!confirmed) return;

    try {
      await this.serviceService.deleteService(service.id);
      this.notification.success(`Servicio ${service.code} eliminado correctamente.`);
      await this.loadServices();
    } catch {
      this.notification.error('Error al eliminar el servicio.');
    }
  }

  billService(service: ServiceItemDto) {
    // Navigate to /sales/service passing selected service
    this.router.navigate(['/sales/service'], {
      queryParams: { serviceId: service.id, code: service.code },
    });
  }

  getProfitMargin(service: ServiceItemDto): number {
    if (!service.price || service.price <= 0) return 0;
    const cost = service.cost || 0;
    const margin = ((service.price - cost) / service.price) * 100;
    return Math.max(0, Math.round(margin * 10) / 10);
  }
}
