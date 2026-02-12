import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EventService } from '../../services/event';

@Component({
  selector: 'app-filters',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './filters.html',
  styleUrl: './filters.scss',
})
export class Filters {
  private eventService = inject(EventService);

  // Filter state
  protected addressFilter = signal<string>('');
  protected fromAddressFilter = signal<string>('');
  protected toAddressFilter = signal<string>('');
  protected eventNameFilter = signal<string>('');
  protected minValueFilter = signal<string>('');
  protected maxValueFilter = signal<string>('');
  protected startBlockFilter = signal<string>('');
  protected endBlockFilter = signal<string>('');

  // UI state
  protected showAdvancedFilters = signal<boolean>(false);

  // Apply filters
  applyFilters(): void {
    const filter: any = {};
    const address = this.addressFilter();
    if (address) filter.address = address;

    const fromAddress = this.fromAddressFilter();
    if (fromAddress) filter.fromAddress = fromAddress;

    const toAddress = this.toAddressFilter();
    if (toAddress) filter.toAddress = toAddress;

    const eventName = this.eventNameFilter();
    if (eventName) filter.eventName = eventName;

    const minValue = this.minValueFilter();
    if (minValue) filter.minValue = BigInt(minValue);

    const maxValue = this.maxValueFilter();
    if (maxValue) filter.maxValue = BigInt(maxValue);

    const startBlock = this.startBlockFilter();
    if (startBlock) filter.startBlock = parseInt(startBlock);

    const endBlock = this.endBlockFilter();
    if (endBlock) filter.endBlock = parseInt(endBlock);

    this.eventService.setFilter(filter);
  }

  // Clear all filters
  clearFilters(): void {
    this.addressFilter.set('');
    this.fromAddressFilter.set('');
    this.toAddressFilter.set('');
    this.eventNameFilter.set('');
    this.minValueFilter.set('');
    this.maxValueFilter.set('');
    this.startBlockFilter.set('');
    this.endBlockFilter.set('');
    this.eventService.clearFilter();
  }

  // Toggle advanced filters
  toggleAdvancedFilters(): void {
    this.showAdvancedFilters.update((value) => !value);
  }

  // Formatting helper
  formatAddress(address: string): string {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }
}
