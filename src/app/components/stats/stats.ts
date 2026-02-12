import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { formatUnits } from 'ethers';
import { Subject, takeUntil } from 'rxjs';
import { EventService } from '../../services/event';

@Component({
  selector: 'app-stats',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './stats.html',
  styleUrl: './stats.scss',
})
export class Stats implements OnInit, OnDestroy {
  private eventService = inject(EventService);
  private destroy$ = new Subject<void>();

  // Stats state
  protected stats = signal<any>(null);
  protected loading = signal<boolean>(true);
  protected error = signal<string>('');

  ngOnInit(): void {
    // Subscribe to stats from event service
    this.eventService.stats$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (stats) => {
        this.stats.set(stats);
        this.loading.set(false);
        this.error.set('');
      },
      error: (err) => {
        this.error.set(`Failed to load statistics: ${err.message}`);
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // Formatting helpers
  formatNumber(num: number | null | undefined): string {
    if (num == null) return '0';
    return num.toLocaleString('en-US');
  }

  formatBigInt(value: bigint | null | undefined): string {
    if (value == null) return '0';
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

  formatPercentage(numerator: number, denominator: number): string {
    if (denominator === 0) return '0%';
    const percent = (numerator / denominator) * 100;
    return `${percent.toFixed(1)}%`;
  }

  // For template to access
  getStats() {
    return this.stats();
  }
  // Event distribution helpers
  protected getEventNames(): string[] {
    const stats = this.stats();
    if (!stats?.eventDistribution) return [];
    return Object.keys(stats.eventDistribution);
  }

  protected getEventPercentage(eventName: string): number {
    const stats = this.stats();
    if (!stats?.eventDistribution || stats.totalEvents === 0) return 0;
    const count = stats.eventDistribution[eventName] || 0;
    return (count / stats.totalEvents) * 100;
  }
}
