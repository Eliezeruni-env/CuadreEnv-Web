import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  HostListener,
  inject,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  signal,
  SimpleChanges,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, takeUntil } from 'rxjs';
import { TranslationService } from '../../services/translation.service';

export interface FilterOption {
  label: string;
  value: string | number;
}

export interface FilterColumnOption {
  key: string;
  label: string;
  visible: boolean;
}

export interface FilterConfig {
  key: string;
  label: string;
  type: 'text' | 'select' | 'date' | 'dateRange' | 'datePreset' | 'number' | 'numberRange';
  placeholder?: string;
  options?: FilterOption[];
  min?: number | string;
  max?: number | string;
  /** Place field inside the collapsible "Más filtros" drawer instead of the primary inline bar */
  advanced?: boolean;
  /** Optional prefix for chip formatting (e.g. 'RD$') */
  valuePrefix?: string;
}

export interface ActiveFilterChip {
  key: string;
  label: string;
  displayValue: string;
}

export type FilterValues = Record<string, unknown>;

@Component({
  selector: 'app-filter-panel',
  standalone: true,
  templateUrl: './filter-panel.component.html',
  styleUrl: './filter-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
})
export class FilterPanelComponent implements OnInit, OnChanges, OnDestroy {
  readonly translationService = inject(TranslationService);
  private cdr = inject(ChangeDetectorRef, { optional: true });

  @Input() config: FilterConfig[] = [];
  @Input() values: FilterValues = {};
  @Input() title = 'Filtros de Búsqueda';
  @Input() collapsed = false;
  @Input() showExport = false;
  @Input() exportLabel = 'Exportar';
  @Input() columns: FilterColumnOption[] = [];

  @Output() filtersChange = new EventEmitter<FilterValues>();
  @Output() exportClick = new EventEmitter<void>();
  @Output() columnsChange = new EventEmitter<FilterColumnOption[]>();

  isExpanded = signal(true);
  showAdvanced = signal(false);
  showColumnsMenu = signal(false);

  private destroy$ = new Subject<void>();
  private debouncedText$ = new Subject<{ key: string; value: string }>();

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (this.showColumnsMenu() && target && !target.closest('.columns-dropdown-wrap')) {
      this.showColumnsMenu.set(false);
    }
  }

  ngOnInit(): void {
    this.isExpanded.set(!this.collapsed);

    this.debouncedText$
      .pipe(debounceTime(250), takeUntil(this.destroy$))
      .subscribe(({ key, value }) => {
        this.updateValue(key, value);
      });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['values'] || changes['config'] || changes['columns']) {
      this.cdr?.markForCheck();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  togglePanel(): void {
    this.isExpanded.update((current) => !current);
  }

  toggleAdvanced(): void {
    this.showAdvanced.update((v) => !v);
  }

  toggleColumnsMenu(event: MouseEvent): void {
    event.stopPropagation();
    this.showColumnsMenu.update((v) => !v);
  }

  toggleColumnVisibility(col: FilterColumnOption): void {
    const updated = this.columns.map((c) =>
      c.key === col.key ? { ...c, visible: !c.visible } : c,
    );
    this.columns = updated;
    this.columnsChange.emit(updated);
    this.cdr?.markForCheck();
  }

  get primaryFields(): FilterConfig[] {
    return (this.config || []).filter((f) => !this.isAdvancedField(f));
  }

  get advancedFields(): FilterConfig[] {
    return (this.config || []).filter((f) => this.isAdvancedField(f));
  }

  isAdvancedField(field: FilterConfig): boolean {
    if (field.advanced !== undefined) {
      return field.advanced;
    }
    return field.type === 'numberRange' || field.type === 'dateRange' || field.type === 'number';
  }

  getActiveAdvancedCount(): number {
    return this.advancedFields.filter((f) => this.isFieldActive(f)).length;
  }

  getValue(key: string): unknown {
    return this.values?.[key] ?? '';
  }

  getRangeValue(key: string, field: 'from' | 'to'): string | number | null {
    const value = this.values?.[key] as
      | { from?: string | number | null; to?: string | number | null }
      | undefined;
    if (value && typeof value === 'object') {
      return value[field] ?? '';
    }
    if (field === 'from') {
      return (this.values?.[key + '_min'] ?? this.values?.[key + '_from'] ?? '') as any;
    } else {
      return (this.values?.[key + '_max'] ?? this.values?.[key + '_to'] ?? '') as any;
    }
  }

  updateValue(key: string, value: unknown): void {
    const nextValues = { ...(this.values || {}), [key]: value };
    this.values = nextValues;
    this.cdr?.markForCheck();
    this.emitFilters();
  }

  onTextInput(key: string, value: string): void {
    this.values = { ...(this.values || {}), [key]: value };
    this.debouncedText$.next({ key, value });
  }

  onEnter(key: string): void {
    const val = this.values?.[key];
    this.updateValue(key, val);
  }

  onDateRangeChange(key: string, field: 'from' | 'to', value: string): void {
    const currentValue = (this.values?.[key] as
      | { from?: string | null; to?: string | null }
      | undefined) ?? { from: null, to: null };
    const nextValue = { ...currentValue, [field]: value || null };
    this.values = { ...(this.values || {}), [key]: nextValue };
    this.cdr?.markForCheck();
    this.emitFilters();
  }

  onNumberRangeChange(key: string, field: 'from' | 'to', value: string): void {
    const currentValue = (this.values?.[key] as
      | { from?: number | null; to?: number | null }
      | undefined) ?? { from: null, to: null };
    const parsedValue =
      value === '' || value === null || value === undefined ? null : Number(value);
    const nextValue = { ...currentValue, [field]: parsedValue };
    this.values = { ...(this.values || {}), [key]: nextValue };
    this.cdr?.markForCheck();
    this.emitFilters();
  }

  removeFilter(key: string): void {
    const nextValues = { ...(this.values || {}) };
    delete nextValues[key];
    delete nextValues[`${key}_from`];
    delete nextValues[`${key}_to`];
    delete nextValues[`${key}_min`];
    delete nextValues[`${key}_max`];
    this.values = nextValues;
    this.cdr?.markForCheck();
    this.emitFilters();
  }

  clearFilters(): void {
    this.values = {};
    this.cdr?.markForCheck();
    this.emitFilters();
  }

  emitFilters(): void {
    const raw = { ...(this.values || {}) };
    const normalized: Record<string, unknown> = {};

    for (const [k, v] of Object.entries(raw)) {
      if (v === undefined || v === null || v === '') continue;

      if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
        const obj = v as { from?: any; to?: any };
        const hasFrom = obj.from !== null && obj.from !== undefined && obj.from !== '';
        const hasTo = obj.to !== null && obj.to !== undefined && obj.to !== '';

        if (hasFrom || hasTo) {
          normalized[k] = obj;
          if (hasFrom) {
            normalized[`${k}_from`] = obj.from;
            normalized[`${k}_min`] = obj.from;
          }
          if (hasTo) {
            normalized[`${k}_to`] = obj.to;
            normalized[`${k}_max`] = obj.to;
          }
        }
      } else {
        normalized[k] = v;
      }
    }

    this.filtersChange.emit(normalized);
  }

  isFieldActive(field: FilterConfig): boolean {
    const val = this.values?.[field.key];
    if (field.type === 'dateRange' || field.type === 'numberRange') {
      const from = this.getRangeValue(field.key, 'from');
      const to = this.getRangeValue(field.key, 'to');
      return (from !== '' && from !== null && from !== undefined) ||
        (to !== '' && to !== null && to !== undefined);
    }
    if (val === null || val === undefined) return false;
    const str = String(val).trim();
    if (!str || str.toLowerCase() === 'all' || str.toLowerCase() === 'todos') {
      // Check if an option with empty value exists vs 'all' being the default reset option
      if (!str) return false;
      const firstOpt = field.options?.[0];
      if (firstOpt && String(firstOpt.value).toLowerCase() === str.toLowerCase()) {
        return false;
      }
    }
    return true;
  }

  getActiveChips(): ActiveFilterChip[] {
    const chips: ActiveFilterChip[] = [];
    for (const field of this.config || []) {
      if (!this.isFieldActive(field)) continue;

      if (field.type === 'dateRange' || field.type === 'numberRange') {
        const from = this.getRangeValue(field.key, 'from');
        const to = this.getRangeValue(field.key, 'to');
        const prefix = field.valuePrefix ? `${field.valuePrefix} ` : '';
        const formatVal = (v: any) =>
          field.type === 'numberRange' && !isNaN(Number(v))
            ? Number(v).toLocaleString('en-US')
            : String(v);

        let display = '';
        if (from !== '' && from !== null && to !== '' && to !== null) {
          display = `${prefix}${formatVal(from)} – ${formatVal(to)}`;
        } else if (from !== '' && from !== null) {
          display = `Desde ${prefix}${formatVal(from)}`;
        } else if (to !== '' && to !== null) {
          display = `Hasta ${prefix}${formatVal(to)}`;
        }
        if (display) {
          chips.push({ key: field.key, label: field.label, displayValue: display });
        }
      } else if (field.type === 'select' || field.type === 'datePreset') {
        const rawVal = this.values?.[field.key];
        const opt = field.options?.find((o) => String(o.value) === String(rawVal));
        chips.push({
          key: field.key,
          label: field.label,
          displayValue: opt ? opt.label : String(rawVal),
        });
      } else if (field.type === 'text') {
        const text = String(this.values?.[field.key] ?? '').trim();
        if (text) {
          chips.push({
            key: field.key,
            label: field.label || 'Búsqueda',
            displayValue: `"${text}"`,
          });
        }
      } else {
        const rawVal = String(this.values?.[field.key] ?? '').trim();
        if (rawVal) {
          chips.push({
            key: field.key,
            label: field.label,
            displayValue: rawVal,
          });
        }
      }
    }
    return chips;
  }

  getActiveFiltersCount(): number {
    return this.getActiveChips().length;
  }
}
