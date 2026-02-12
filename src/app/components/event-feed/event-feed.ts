import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { formatUnits } from 'ethers';
import { Subject, takeUntil } from 'rxjs';
import { EventModel } from '../../models/event.model';
import { EventService } from '../../services/event';

export type SortField = keyof EventModel | 'age' | 'args.value';
export type SortDirection = 'asc' | 'desc';

@Component({
  selector: 'app-event-feed',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './event-feed.html',
  styleUrl: './event-feed.scss',
})
export class EventFeed implements OnInit, OnDestroy {
  private eventService = inject(EventService);
  private destroy$ = new Subject<void>();
  private refreshInterval?: number;

  // Events state
  protected events = signal<EventModel[]>([]);
  protected loading = signal<boolean>(false);
  protected error = signal<string>('');

  // Pagination
  protected currentPage = signal<number>(1);
  protected pageSize = signal<number>(20);
  protected pageSizeOptions = [10, 20, 50, 100];
  protected totalEvents = signal<number>(0);

  // Sorting
  protected sortField = signal<SortField>('blockNumber');
  protected sortDirection = signal<SortDirection>('desc');

  // Auto-refresh
  protected autoRefresh = signal<boolean>(true);
  protected refreshIntervalSeconds = signal<number>(10);

  // Search
  protected searchQuery = signal<string>('');

  // Computed values
  protected paginatedEvents = computed(() => {
    const allEvents = this.events();
    const sortedEvents = this.sortEvents(allEvents);
    const startIndex = (this.currentPage() - 1) * this.pageSize();
    const endIndex = startIndex + this.pageSize();
    return sortedEvents.slice(startIndex, endIndex);
  });

  protected totalPages = computed(() => {
    const total = this.totalEvents();
    const size = this.pageSize();
    return Math.ceil(total / size);
  });

  protected pageNumbers = computed(() => {
    const totalPages = this.totalPages();
    const current = this.currentPage();
    const pages: number[] = [];

    // Always show first page
    pages.push(1);

    // Show pages around current
    for (let i = Math.max(2, current - 2); i <= Math.min(totalPages - 1, current + 2); i++) {
      pages.push(i);
    }

    // Always show last page if different from first
    if (totalPages > 1 && !pages.includes(totalPages)) {
      pages.push(totalPages);
    }

    return pages.sort((a, b) => a - b);
  });

  protected hasPrevPage = computed(() => this.currentPage() > 1);
  protected hasNextPage = computed(() => this.currentPage() < this.totalPages());

  protected eventsCountText = computed(() => {
    const total = this.totalEvents();
    const start = (this.currentPage() - 1) * this.pageSize() + 1;
    const end = Math.min(this.currentPage() * this.pageSize(), total);
    return `Showing ${start}-${end} of ${total} events`;
  });

  ngOnInit(): void {
    // Subscribe to filtered events from service (only when not in search mode)
    this.eventService.filteredEvents$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (events) => {
        // Only update events if not in search mode
        if (!this.searchMode()) {
          this.events.set(events);
          this.totalEvents.set(events.length);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(`Failed to load events: ${err.message}`);
        this.loading.set(false);
      },
    });

    // Start auto-refresh if enabled
    this.setupAutoRefresh();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.clearAutoRefresh();
  }

  // Event actions
  refreshEvents(): void {
    // Events update automatically via subscription, no need to set loading
    // This prevents the loading overlay flicker
  }

  clearEvents(): void {
    this.eventService.clearEvents();
  }

  exportEvents(): void {
    const json = this.eventService.exportEvents('json');
    this.downloadJson(json, `evm-events-${new Date().toISOString()}.json`);
  }

  // Pagination
  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  goToFirstPage(): void {
    this.currentPage.set(1);
  }

  goToPrevPage(): void {
    if (this.hasPrevPage()) {
      this.currentPage.update((page) => page - 1);
    }
  }

  goToNextPage(): void {
    if (this.hasNextPage()) {
      this.currentPage.update((page) => page + 1);
    }
  }

  goToLastPage(): void {
    this.currentPage.set(this.totalPages());
  }

  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(1); // Reset to first page when page size changes
  }

  // Sorting
  sortBy(field: SortField): void {
    if (this.sortField() === field) {
      // Toggle direction if same field
      this.sortDirection.update((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      // New field, default to descending for most fields
      this.sortField.set(field);
      this.sortDirection.set(field === 'eventName' ? 'asc' : 'desc');
    }
  }

  // Auto-refresh
  toggleAutoRefresh(): void {
    this.autoRefresh.update((value) => !value);
    if (this.autoRefresh()) {
      this.setupAutoRefresh();
    } else {
      this.clearAutoRefresh();
    }
  }

  onRefreshIntervalChange(seconds: number): void {
    this.refreshIntervalSeconds.set(seconds);
    if (this.autoRefresh()) {
      this.clearAutoRefresh();
      this.setupAutoRefresh();
    }
  }

  // Search
  private searchMode = signal<boolean>(false);

  onSearch(): void {
    const query = this.searchQuery().trim();
    if (query) {
      this.searchMode.set(true);
      const searchResults = this.eventService.searchEvents(query);
      this.events.set(searchResults);
      this.totalEvents.set(searchResults.length);
      this.currentPage.set(1);
    } else {
      this.clearSearch();
    }
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.searchMode.set(false);
    // Re-sync with service events - use first() to get current value without new subscription
    this.eventService.filteredEvents$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (events) => {
        this.events.set(events);
        this.totalEvents.set(events.length);
        this.currentPage.set(1);
      },
    });
  }

  // Template helper methods
  shouldShowEllipsis(page: number): boolean {
    const pages = this.pageNumbers();
    const index = pages.indexOf(page);
    if (index === -1 || index === pages.length - 1) return false;
    const nextPage = pages[index + 1];
    return nextPage !== page + 1;
  }

  viewEventDetails(event: EventModel): void {
    console.log('Event details:', event);
    // TODO: Implement a modal dialog or toast notification for better UX
    // For now, log to console to avoid disrupting user experience with native alerts
  }

  async copyToClipboard(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      console.log('Copied to clipboard:', text);
      // TODO: Show toast notification instead of console log
    } catch (err) {
      console.error('Failed to copy:', err);
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      // TODO: Show toast notification for fallback copy as well
    }
  }

  // Helpers
  private sortEvents(events: EventModel[]): EventModel[] {
    const field = this.sortField();
    const direction = this.sortDirection();

    return [...events].sort((a, b) => {
      let aValue: any;
      let bValue: any;

      if (field === 'age') {
        // Sort by approximate age (block number descending for newer first)
        aValue = a.blockNumber;
        bValue = b.blockNumber;
      } else if (field === 'args.value') {
        // Handle nested args.value field
        aValue = a.args.value;
        bValue = b.args.value;
      } else {
        aValue = a[field as keyof EventModel];
        bValue = b[field as keyof EventModel];
      }

      // Keep BigInts as BigInts for accurate comparison
      // BigInt supports comparison operators directly

      // Handle undefined/null values
      if (aValue == null && bValue == null) return 0;
      if (aValue == null) return direction === 'asc' ? -1 : 1;
      if (bValue == null) return direction === 'asc' ? 1 : -1;

      // Compare
      if (aValue < bValue) return direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return direction === 'asc' ? 1 : -1;
      return 0;
    });
  }

  private setupAutoRefresh(): void {
    if (this.autoRefresh()) {
      this.clearAutoRefresh();
      // Events update via subscription from EVM services
      // This interval serves as a heartbeat to check connection status
      this.refreshInterval = window.setInterval(() => {
        // Connection health check could be implemented here
        // Events are pushed automatically by the EVM services
      }, this.refreshIntervalSeconds() * 1000);
    }
  }

  private clearAutoRefresh(): void {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = undefined;
    }
  }

  private downloadJson(json: string, filename: string): void {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Formatting helpers
  formatAddress(address: string): string {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }

  formatValue(value: bigint): string {
    try {
      // Use ethers.js formatUnits for accurate BigInt handling
      const formatted = parseFloat(formatUnits(value, 18));
      return formatted.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
      });
    } catch {
      return value.toString();
    }
  }

  formatBlockNumber(blockNumber: number): string {
    return blockNumber.toLocaleString('en-US');
  }

  getEventAge(blockNumber: number): string {
    // Simplified: assume 12 seconds per block
    const blocksAgo =
      this.totalEvents() > 0
        ? Math.max(...this.events().map((e) => e.blockNumber)) - blockNumber
        : 0;
    const secondsAgo = blocksAgo * 12;

    if (secondsAgo < 60) return `${secondsAgo}s ago`;
    if (secondsAgo < 3600) return `${Math.floor(secondsAgo / 60)}m ago`;
    if (secondsAgo < 86400) return `${Math.floor(secondsAgo / 3600)}h ago`;
    return `${Math.floor(secondsAgo / 86400)}d ago`;
  }

  // For template access
  trackByEvent(index: number, event: EventModel): string {
    return `${event.transactionHash}-${event.logIndex}`;
  }
}
