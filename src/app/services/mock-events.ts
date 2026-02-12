import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { EventModel } from '../models/event.model';

export interface MockEventConfig {
  intervalMs: number;
  batchSize: number; // Number of events per interval
  minValue: bigint;
  maxValue: bigint;
  contractAddress: string;
  autoStart: boolean;
}

export interface MockConnectionState {
  isConnected: boolean;
  networkName: string;
  networkId: number;
  contractAddress: string;
  error?: string;
}

const DEFAULT_MOCK_CONFIG: MockEventConfig = {
  intervalMs: 2000, // Generate every 2 seconds
  batchSize: 1,
  minValue: 1000000000000000000n, // 1 token (18 decimals)
  maxValue: 1000000000000000000000n, // 1000 tokens
  contractAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7', // USDT
  autoStart: true,
};

// Sample Ethereum addresses for realistic fake data
const SAMPLE_ADDRESSES = [
  '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
  '0x8ba1f109551bD432803012645Hac136c82C3e8C',
  '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  '0x90F8bf6A479f320ead074411a4B0e7944Ea8c9C1',
  '0xFFcf8FDEE72ac11b5c542428B35EEF5769C409f0',
  '0x22d491Bde2303f2f43325b2108D26f1eAbA1e32b',
  '0xE11BA2b4D45Eaed5996Cd0823791E0C93114882d',
  '0xd03ea8624C8C5987235048901fB614fDcA89b117',
  '0x95cED938F7991cd0dFcb48F0a06a40FA1aF46EBC',
  '0x3E5e9111Ae8eB78Fe1CC3bb8915d5D461F3Ef9A9',
  '0x28a8746e75304c0780E011BEd21C72cD78cd535E',
  '0xACa94ef8bD5ffEE41947b4585a84BdA5a3d3DA6E',
  '0x1dF62f291b2E969fB0849d99D9Ce41e2F137006e',
  '0x610Bb1573d1046FCb8A70Bbbd395754cD57C2b60',
  '0x855FA758c77D68a04990E992aA4dcdeF899F654A',
];

const SAMPLE_TX_HASHES = [
  '0x7c5d9a4c0b7d3e8f2a1b6c4d5e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1',
  '0x9f8e7d6c5b4a39281726354b5a69788a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e',
  '0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2',
  '0xb2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c',
  '0x3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d',
  '0xe5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5',
  '0xf7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7',
  '0xa9b0c1d2e3f4a5b6c7d8e9f0a1b2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9',
  '0xc1d2e3f4a5b6c7d8e9f0a1b2b3c4d5e6f7a8b9c0d1e2f3a4b5b6c7d8e9a0b1',
  '0xd3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5b6c7d8e9f0a1c2d3e',
];

@Injectable({
  providedIn: 'root',
})
export class MockEvmService {
  private config: MockEventConfig = DEFAULT_MOCK_CONFIG;
  private eventInterval?: ReturnType<typeof setInterval>;
  private currentBlockNumber = 18000000;
  private currentLogIndex = 0;

  // State subjects
  private connectionStateSubject = new BehaviorSubject<MockConnectionState>({
    isConnected: false,
    networkName: 'Demo Network',
    networkId: 1337,
    contractAddress: '',
  });

  private eventsSubject = new Subject<EventModel>();
  private errorsSubject = new Subject<Error>();

  // Public observables
  public connectionState$ = this.connectionStateSubject.asObservable();
  public events$ = this.eventsSubject.asObservable();
  public errors$ = this.errorsSubject.asObservable();

  /**
   * Connect to mock/demo network
   */
  connectToMockNetwork(
    networkName: string = 'Demo Network',
    chainId: number = 1337,
  ): Observable<boolean> {
    return new Observable((subscriber) => {
      try {
        // Simulate connection delay
        setTimeout(() => {
          this.connectionStateSubject.next({
            isConnected: true,
            networkName,
            networkId: chainId,
            contractAddress: this.config.contractAddress,
            error: undefined,
          });

          subscriber.next(true);
          subscriber.complete();

          // Auto-start event generation if enabled
          if (this.config.autoStart) {
            this.startEventGeneration();
          }
        }, 500);

        // No teardown logic here - disconnect should only be called explicitly
        return () => {
          // Cleanup if needed, but don't auto-disconnect
        };
      } catch (error) {
        this.handleError('Failed to connect to mock network', error);
        subscriber.error(error);
        return () => {
          // Cleanup if needed
        };
      }
    });
  }

  /**
   * Configure mock event generation
   */
  configure(config: Partial<MockEventConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Start generating fake events
   */
  startEventGeneration(): void {
    this.stopEventGeneration();

    this.eventInterval = setInterval(() => {
      this.generateBatchOfEvents();
    }, this.config.intervalMs);
  }

  /**
   * Stop generating fake events
   */
  stopEventGeneration(): void {
    if (this.eventInterval) {
      clearInterval(this.eventInterval);
      this.eventInterval = undefined;
    }
  }

  /**
   * Generate a single fake event
   */
  generateSingleEvent(): EventModel {
    const fromAddress = this.getRandomAddress();
    let toAddress = this.getRandomAddress();

    // Ensure from and to are different
    while (toAddress === fromAddress) {
      toAddress = this.getRandomAddress();
    }

    const value = this.getRandomValue();
    const event = this.createMockEvent(fromAddress, toAddress, value);

    this.eventsSubject.next(event);
    return event;
  }

  /**
   * Generate a batch of fake events
   */
  private generateBatchOfEvents(): void {
    for (let i = 0; i < this.config.batchSize; i++) {
      // Small delay between events in a batch for realism
      setTimeout(() => {
        this.generateSingleEvent();
      }, i * 100);
    }
  }

  /**
   * Generate a burst of historical events (simulates past events)
   */
  generateHistoricalEvents(count: number, blocksBack: number = 100): EventModel[] {
    const events: EventModel[] = [];
    const baseBlock = this.currentBlockNumber - blocksBack;

    for (let i = 0; i < count; i++) {
      const fromAddress = this.getRandomAddress();
      let toAddress = this.getRandomAddress();
      while (toAddress === fromAddress) {
        toAddress = this.getRandomAddress();
      }

      const value = this.getRandomValue();
      const blockNumber = baseBlock + Math.floor(Math.random() * blocksBack);
      const logIndex = i;

      const event = this.createMockEvent(fromAddress, toAddress, value, blockNumber, logIndex);
      events.push(event);
      this.eventsSubject.next(event);
    }

    // Sort by block number descending
    events.sort((a, b) => b.blockNumber - a.blockNumber);
    return events;
  }

  /**
   * Create a mock event object
   */
  private createMockEvent(
    from: string,
    to: string,
    value: bigint,
    blockNum?: number,
    logIdx?: number,
  ): EventModel {
    const blockNumber = blockNum ?? ++this.currentBlockNumber;
    const logIndex = logIdx ?? this.currentLogIndex++;

    // Generate fake transaction hash from samples
    const txHash = SAMPLE_TX_HASHES[Math.floor(Math.random() * SAMPLE_TX_HASHES.length)];
    // Add some randomness to make it unique
    const uniqueSuffix = Math.random().toString(36).substring(2, 10);
    const uniqueTxHash = txHash.slice(0, -8) + uniqueSuffix;

    // Format value for display (18 decimals)
    const formattedValue = (Number(value) / 1e18).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    });

    return {
      blockNumber,
      blockHash: `0x${Math.random().toString(16).substring(2, 66)}`,
      transactionHash: uniqueTxHash,
      transactionIndex: Math.floor(Math.random() * 10),
      logIndex,
      address: this.config.contractAddress,
      eventName: 'Transfer',
      removed: false,
      args: {
        from,
        to,
        value,
      },
      formattedValue,
      timestamp: Math.floor(Date.now() / 1000) - Math.floor(Math.random() * 3600), // Within last hour
      chainId: this.connectionStateSubject.value.networkId,
      raw: {
        topics: [
          '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', // Transfer event signature
          `0x000000000000000000000000${from.slice(2)}`,
          `0x000000000000000000000000${to.slice(2)}`,
        ],
        data: `0x${value.toString(16).padStart(64, '0')}`,
      },
    };
  }

  /**
   * Get a random address from the sample list
   */
  private getRandomAddress(): string {
    return SAMPLE_ADDRESSES[Math.floor(Math.random() * SAMPLE_ADDRESSES.length)];
  }

  /**
   * Get a random value between min and max
   */
  private getRandomValue(): bigint {
    const range = this.config.maxValue - this.config.minValue;
    const randomFactor = BigInt(Math.floor(Math.random() * 10000));
    return this.config.minValue + (range * randomFactor) / 10000n;
  }

  /**
   * Get contract metadata (mock)
   */
  getContractMetadata(): Observable<{ name?: string; symbol?: string; decimals?: number }> {
    return new Observable((subscriber) => {
      subscriber.next({
        name: 'Demo Token',
        symbol: 'DEMO',
        decimals: 18,
      });
      subscriber.complete();
    });
  }

  /**
   * Get current block number (mock)
   */
  getCurrentBlockNumber(): Observable<number> {
    return new Observable((subscriber) => {
      subscriber.next(this.currentBlockNumber);
      subscriber.complete();
    });
  }

  /**
   * Disconnect and cleanup
   */
  disconnect(): void {
    this.stopEventGeneration();
    this.connectionStateSubject.next({
      isConnected: false,
      networkName: 'Demo Network',
      networkId: 1337,
      contractAddress: '',
    });
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connectionStateSubject.value.isConnected;
  }

  /**
   * Handle errors
   */
  private handleError(context: string, error: any): void {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[Mock EVM Service] ${context}:`, error);
    this.errorsSubject.next(error instanceof Error ? error : new Error(errorMessage));
  }
}
