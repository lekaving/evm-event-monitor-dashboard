import { Injectable } from '@angular/core';
import { formatUnits } from 'ethers';
import { BehaviorSubject, Observable, combineLatest, distinctUntilChanged, map } from 'rxjs';
import { DEFAULT_APP_CONFIG } from '../config/evm.config';
import { EventFilter, EventModel } from '../models/event.model';

export interface EventStats {
  totalEvents: number;
  totalValue: bigint;
  formattedTotalValue: string;
  uniqueFromAddresses: number;
  uniqueToAddresses: number;
  uniqueAddresses: number;
  firstBlock: number | null;
  lastBlock: number | null;
  blockRange: number | null;
  eventDistribution: Record<string, number>;
  valueDistribution: {
    min: bigint;
    max: bigint;
    avg: bigint;
  };
  recentActivity: {
    lastHour: number;
    lastDay: number;
    lastWeek: number;
  };
}

@Injectable({
  providedIn: 'root',
})
export class EventService {
  private events: EventModel[] = [];
  private eventsSubject = new BehaviorSubject<EventModel[]>([]);
  private filterSubject = new BehaviorSubject<EventFilter>({});

  // Public observables
  public allEvents$ = this.eventsSubject.asObservable();
  public filter$ = this.filterSubject.asObservable();

  // Computed observables
  public filteredEvents$: Observable<EventModel[]>;
  public stats$: Observable<EventStats>;

  constructor() {
    // Create filtered events observable
    this.filteredEvents$ = combineLatest([this.allEvents$, this.filter$]).pipe(
      map(([events, filter]) => this.applyFilter(events, filter)),
      distinctUntilChanged(
        (prev, curr) =>
          prev.length === curr.length &&
          prev.every((event, index) => this.eventsAreEqual(event, curr[index])),
      ),
    );

    // Create stats observable
    this.stats$ = this.filteredEvents$.pipe(
      map((events) => this.calculateStats(events)),
      distinctUntilChanged((prev, curr) => this.statsAreEqual(prev, curr)),
    );
  }

  /**
   * Add a new event to the collection
   */
  addEvent(event: EventModel): void {
    // Avoid duplicates based on transaction hash and log index
    const isDuplicate = this.events.some(
      (e) => e.transactionHash === event.transactionHash && e.logIndex === event.logIndex,
    );

    if (!isDuplicate) {
      this.events.unshift(event); // Add to beginning for chronological order (newest first)

      // Enforce max events limit
      if (this.events.length > DEFAULT_APP_CONFIG.maxEventsToStore) {
        this.events = this.events.slice(0, DEFAULT_APP_CONFIG.maxEventsToStore);
      }

      this.eventsSubject.next([...this.events]);
    }
  }

  /**
   * Add multiple events at once
   */
  addEvents(events: EventModel[]): void {
    const uniqueEvents = events.filter((event) => {
      return !this.events.some(
        (e) => e.transactionHash === event.transactionHash && e.logIndex === event.logIndex,
      );
    });

    if (uniqueEvents.length > 0) {
      this.events = [...uniqueEvents, ...this.events];

      // Enforce max events limit
      if (this.events.length > DEFAULT_APP_CONFIG.maxEventsToStore) {
        this.events = this.events.slice(0, DEFAULT_APP_CONFIG.maxEventsToStore);
      }

      this.eventsSubject.next([...this.events]);
    }
  }

  /**
   * Remove events that match specific criteria
   */
  removeEvents(predicate: (event: EventModel) => boolean): void {
    this.events = this.events.filter((event) => !predicate(event));
    this.eventsSubject.next([...this.events]);
  }

  /**
   * Remove event by transaction hash and log index
   */
  removeEvent(transactionHash: string, logIndex: number): void {
    this.events = this.events.filter(
      (event) => !(event.transactionHash === transactionHash && event.logIndex === logIndex),
    );
    this.eventsSubject.next([...this.events]);
  }

  /**
   * Clear all events
   */
  clearEvents(): void {
    this.events = [];
    this.eventsSubject.next([]);
  }

  /**
   * Set filter criteria
   */
  setFilter(filter: EventFilter): void {
    this.filterSubject.next(filter);
  }

  /**
   * Update filter with partial changes
   */
  updateFilter(partialFilter: Partial<EventFilter>): void {
    const currentFilter = this.filterSubject.value;
    this.filterSubject.next({ ...currentFilter, ...partialFilter });
  }

  /**
   * Clear all filters
   */
  clearFilter(): void {
    this.filterSubject.next({});
  }

  /**
   * Get current filter
   */
  getFilter(): EventFilter {
    return this.filterSubject.value;
  }

  /**
   * Get all events (unfiltered)
   */
  getAllEvents(): EventModel[] {
    return [...this.events];
  }

  /**
   * Get events by address
   */
  getEventsByAddress(address: string): EventModel[] {
    return this.events.filter(
      (event) =>
        event.address.toLowerCase() === address.toLowerCase() ||
        event.args.from?.toLowerCase() === address.toLowerCase() ||
        event.args.to?.toLowerCase() === address.toLowerCase(),
    );
  }

  /**
   * Get events by event name
   */
  getEventsByName(eventName: string): EventModel[] {
    return this.events.filter((event) => event.eventName.toLowerCase() === eventName.toLowerCase());
  }

  /**
   * Get events within block range
   */
  getEventsInBlockRange(startBlock: number, endBlock: number): EventModel[] {
    return this.events.filter(
      (event) => event.blockNumber >= startBlock && event.blockNumber <= endBlock,
    );
  }

  /**
   * Apply filter to events
   */
  private applyFilter(events: EventModel[], filter: EventFilter): EventModel[] {
    if (!filter || Object.keys(filter).length === 0) {
      return events;
    }

    return events.filter((event) => {
      // Filter by address
      if (filter.address && event.address.toLowerCase() !== filter.address.toLowerCase()) {
        return false;
      }

      // Filter by from address
      if (
        filter.fromAddress &&
        event.args.from?.toLowerCase() !== filter.fromAddress.toLowerCase()
      ) {
        return false;
      }

      // Filter by to address
      if (filter.toAddress && event.args.to?.toLowerCase() !== filter.toAddress.toLowerCase()) {
        return false;
      }

      // Filter by event name
      if (filter.eventName && event.eventName.toLowerCase() !== filter.eventName.toLowerCase()) {
        return false;
      }

      // Filter by min value
      if (filter.minValue !== undefined && event.args.value < filter.minValue) {
        return false;
      }

      // Filter by max value
      if (filter.maxValue !== undefined && event.args.value > filter.maxValue) {
        return false;
      }

      // Filter by start block
      if (filter.startBlock !== undefined && event.blockNumber < filter.startBlock) {
        return false;
      }

      // Filter by end block
      if (filter.endBlock !== undefined && event.blockNumber > filter.endBlock) {
        return false;
      }

      return true;
    });
  }

  /**
   * Calculate statistics for events
   */
  private calculateStats(events: EventModel[]): EventStats {
    if (events.length === 0) {
      return {
        totalEvents: 0,
        totalValue: 0n,
        formattedTotalValue: '0',
        uniqueFromAddresses: 0,
        uniqueToAddresses: 0,
        uniqueAddresses: 0,
        firstBlock: null,
        lastBlock: null,
        blockRange: null,
        eventDistribution: {},
        valueDistribution: {
          min: 0n,
          max: 0n,
          avg: 0n,
        },
        recentActivity: {
          lastHour: 0,
          lastDay: 0,
          lastWeek: 0,
        },
      };
    }

    const now = Math.floor(Date.now() / 1000);
    const oneHourAgo = now - 3600;
    const oneDayAgo = now - 86400;
    const oneWeekAgo = now - 604800;

    // Calculate unique addresses
    const fromAddresses = new Set<string>();
    const toAddresses = new Set<string>();
    const allAddresses = new Set<string>();

    // Calculate values
    let totalValue = 0n;
    let minValue: bigint | null = null;
    let maxValue: bigint | null = null;

    // Event distribution
    const eventDistribution: Record<string, number> = {};

    // Block range
    let firstBlock = Number.MAX_SAFE_INTEGER;
    let lastBlock = Number.MIN_SAFE_INTEGER;

    // Recent activity counters
    let lastHourCount = 0;
    let lastDayCount = 0;
    let lastWeekCount = 0;

    events.forEach((event) => {
      // Address tracking
      if (event.args.from) {
        fromAddresses.add(event.args.from.toLowerCase());
        allAddresses.add(event.args.from.toLowerCase());
      }
      if (event.args.to) {
        toAddresses.add(event.args.to.toLowerCase());
        allAddresses.add(event.args.to.toLowerCase());
      }
      allAddresses.add(event.address.toLowerCase());

      // Value calculations
      totalValue += event.args.value;

      if (minValue === null || event.args.value < minValue) {
        minValue = event.args.value;
      }
      if (maxValue === null || event.args.value > maxValue) {
        maxValue = event.args.value;
      }

      // Event distribution
      eventDistribution[event.eventName] = (eventDistribution[event.eventName] || 0) + 1;

      // Block range
      if (event.blockNumber < firstBlock) {
        firstBlock = event.blockNumber;
      }
      if (event.blockNumber > lastBlock) {
        lastBlock = event.blockNumber;
      }

      // Recent activity (using timestamp if available, otherwise approximate from block number)
      const eventTimestamp = event.timestamp || now - (lastBlock - event.blockNumber) * 12; // Approx 12s per block

      if (eventTimestamp > oneHourAgo) lastHourCount++;
      if (eventTimestamp > oneDayAgo) lastDayCount++;
      if (eventTimestamp > oneWeekAgo) lastWeekCount++;
    });

    // Calculate average value
    const avgValue = events.length > 0 ? totalValue / BigInt(events.length) : 0n;

    // Format total value for display using ethers.js formatUnits
    let formattedTotalValue = '0';
    try {
      formattedTotalValue = parseFloat(formatUnits(totalValue, 18)).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
      });
    } catch (e) {
      formattedTotalValue = totalValue.toString();
    }

    return {
      totalEvents: events.length,
      totalValue,
      formattedTotalValue,
      uniqueFromAddresses: fromAddresses.size,
      uniqueToAddresses: toAddresses.size,
      uniqueAddresses: allAddresses.size,
      firstBlock: firstBlock !== Number.MAX_SAFE_INTEGER ? firstBlock : null,
      lastBlock: lastBlock !== Number.MIN_SAFE_INTEGER ? lastBlock : null,
      blockRange:
        firstBlock !== Number.MAX_SAFE_INTEGER && lastBlock !== Number.MIN_SAFE_INTEGER
          ? lastBlock - firstBlock + 1
          : null,
      eventDistribution,
      valueDistribution: {
        min: minValue || 0n,
        max: maxValue || 0n,
        avg: avgValue,
      },
      recentActivity: {
        lastHour: lastHourCount,
        lastDay: lastDayCount,
        lastWeek: lastWeekCount,
      },
    };
  }

  /**
   * Compare two events for equality
   */
  private eventsAreEqual(event1: EventModel, event2: EventModel): boolean {
    return (
      event1.transactionHash === event2.transactionHash &&
      event1.logIndex === event2.logIndex &&
      event1.blockNumber === event2.blockNumber &&
      event1.eventName === event2.eventName
    );
  }

  /**
   * Compare two stats objects for equality (handles BigInt)
   */
  private statsAreEqual(prev: EventStats, curr: EventStats): boolean {
    if (prev.totalEvents !== curr.totalEvents) return false;
    if (prev.totalValue !== curr.totalValue) return false;
    if (prev.formattedTotalValue !== curr.formattedTotalValue) return false;
    if (prev.uniqueFromAddresses !== curr.uniqueFromAddresses) return false;
    if (prev.uniqueToAddresses !== curr.uniqueToAddresses) return false;
    if (prev.uniqueAddresses !== curr.uniqueAddresses) return false;
    if (prev.firstBlock !== curr.firstBlock) return false;
    if (prev.lastBlock !== curr.lastBlock) return false;
    if (prev.blockRange !== curr.blockRange) return false;
    if (prev.valueDistribution.min !== curr.valueDistribution.min) return false;
    if (prev.valueDistribution.max !== curr.valueDistribution.max) return false;
    if (prev.valueDistribution.avg !== curr.valueDistribution.avg) return false;
    if (prev.recentActivity.lastHour !== curr.recentActivity.lastHour) return false;
    if (prev.recentActivity.lastDay !== curr.recentActivity.lastDay) return false;
    if (prev.recentActivity.lastWeek !== curr.recentActivity.lastWeek) return false;

    // Compare event distribution
    const prevKeys = Object.keys(prev.eventDistribution);
    const currKeys = Object.keys(curr.eventDistribution);
    if (prevKeys.length !== currKeys.length) return false;
    for (const key of prevKeys) {
      if (prev.eventDistribution[key] !== curr.eventDistribution[key]) return false;
    }

    return true;
  }

  /**
   * Export events as JSON
   */
  exportEvents(format: 'json' | 'csv' = 'json'): string {
    if (format === 'csv') {
      return this.exportToCsv(this.events);
    }

    return JSON.stringify(
      this.events,
      (key, value) => {
        if (typeof value === 'bigint') {
          return value.toString();
        }
        return value;
      },
      2,
    );
  }

  /**
   * Export events to CSV format
   */
  private exportToCsv(events: EventModel[]): string {
    if (events.length === 0) {
      return '';
    }

    const headers = [
      'Block Number',
      'Block Hash',
      'Transaction Hash',
      'Transaction Index',
      'Log Index',
      'Contract Address',
      'Event Name',
      'From',
      'To',
      'Value',
      'Timestamp',
      'Chain ID',
    ];

    const rows = events.map((event) => [
      event.blockNumber.toString(),
      event.blockHash,
      event.transactionHash,
      event.transactionIndex.toString(),
      event.logIndex.toString(),
      event.address,
      event.eventName,
      event.args.from || '',
      event.args.to || '',
      event.args.value.toString(),
      event.timestamp?.toString() || '',
      event.chainId?.toString() || '',
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    return csvContent;
  }

  /**
   * Import events from JSON
   */
  importEvents(json: string): void {
    try {
      const events: EventModel[] = JSON.parse(json, (key, value) => {
        if (key === 'value' && typeof value === 'string') {
          return BigInt(value);
        }
        return value;
      });

      if (Array.isArray(events) && events.length > 0) {
        this.addEvents(events);
      }
    } catch (error) {
      console.error('Failed to import events:', error);
      throw new Error('Invalid events JSON format');
    }
  }

  /**
   * Get paginated events
   */
  getPaginatedEvents(
    page: number,
    pageSize: number,
    events: EventModel[] = this.events,
  ): EventModel[] {
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return events.slice(startIndex, endIndex);
  }

  /**
   * Search events by any field
   */
  searchEvents(query: string): EventModel[] {
    if (!query.trim()) {
      return this.events;
    }

    const searchTerm = query.toLowerCase();

    return this.events.filter((event) => {
      return (
        event.transactionHash.toLowerCase().includes(searchTerm) ||
        event.blockHash.toLowerCase().includes(searchTerm) ||
        event.address.toLowerCase().includes(searchTerm) ||
        event.eventName.toLowerCase().includes(searchTerm) ||
        event.args.from?.toLowerCase().includes(searchTerm) ||
        event.args.to?.toLowerCase().includes(searchTerm) ||
        event.args.value.toString().includes(searchTerm) ||
        event.formattedValue?.toLowerCase().includes(searchTerm) ||
        false
      );
    });
  }
}
