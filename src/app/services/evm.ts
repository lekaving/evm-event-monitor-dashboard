import { Injectable } from '@angular/core';
import { Contract, EventLog, JsonRpcProvider, Log, ethers, isAddress } from 'ethers';
import { BehaviorSubject, Observable, Subject, from, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { DEFAULT_APP_CONFIG, EvmNetworkConfig } from '../config/evm.config';
import { EventModel } from '../models/event.model';

export interface EvmConnectionState {
  isConnected: boolean;
  networkId?: number;
  networkName?: string;
  providerUrl?: string;
  currentAddress?: string;
  error?: string;
}

export interface EventSubscription {
  eventName: string;
  contractAddress: string;
  unsubscribe: () => void;
}

@Injectable({
  providedIn: 'root',
})
export class EvmService {
  private provider: JsonRpcProvider | null = null;
  private contract: Contract | null = null;
  private activeSubscriptions: EventSubscription[] = [];

  // State subjects
  private connectionStateSubject = new BehaviorSubject<EvmConnectionState>({
    isConnected: false,
    networkId: undefined,
    networkName: undefined,
    providerUrl: undefined,
    currentAddress: undefined,
    error: undefined,
  });

  private eventsSubject = new Subject<EventModel>();
  private errorsSubject = new Subject<Error>();

  // Public observables
  public connectionState$ = this.connectionStateSubject.asObservable();
  public events$ = this.eventsSubject.asObservable();
  public errors$ = this.errorsSubject.asObservable();

  constructor() {
    // Initialize with default config
    this.updateConnectionState({
      isConnected: false,
      networkId: DEFAULT_APP_CONFIG.defaultNetworkId,
      networkName: this.getNetworkName(DEFAULT_APP_CONFIG.defaultNetworkId),
    });
  }

  /**
   * Connect to an EVM network via JSON-RPC URL
   */
  connectToNetwork(rpcUrl: string, chainId?: number): Observable<boolean> {
    try {
      // Validate RPC URL
      if (!rpcUrl || typeof rpcUrl !== 'string' || rpcUrl.trim().length === 0) {
        const error = new Error('RPC URL is required');
        this.handleError('Invalid RPC URL', error);
        return throwError(() => error);
      }

      // Basic URL validation
      try {
        new URL(rpcUrl);
      } catch {
        const error = new Error(`Invalid URL format: ${rpcUrl}`);
        this.handleError('Invalid RPC URL', error);
        return throwError(() => error);
      }

      // Cleanup previous connection
      this.disconnect();

      // Create provider
      this.provider = new JsonRpcProvider(rpcUrl, chainId, {
        staticNetwork: chainId ? ethers.Network.from(chainId) : undefined,
      });

      return from(this.provider.getNetwork()).pipe(
        switchMap((network) => {
          const networkId = Number(network.chainId);
          const networkName = network.name;

          // Update connection state
          this.updateConnectionState({
            isConnected: true,
            networkId,
            networkName,
            providerUrl: rpcUrl,
            error: undefined,
          });

          return of(true);
        }),
        catchError((error) => {
          this.handleError('Failed to connect to network', error);
          return throwError(() => error);
        }),
      );
    } catch (error) {
      this.handleError('Failed to create provider', error);
      return throwError(() => error);
    }
  }

  /**
   * Connect to a predefined network by chain ID
   */
  connectToNetworkByChainId(
    chainId: number,
    networks: EvmNetworkConfig[] = DEFAULT_APP_CONFIG.networks,
  ): Observable<boolean> {
    const network = networks.find((n) => n.chainId === chainId);
    if (!network) {
      const error = new Error(`Network with chainId ${chainId} not found`);
      this.handleError('Network not found', error);
      return throwError(() => error);
    }

    return this.connectToNetwork(network.rpcUrl, chainId);
  }

  /**
   * Load a smart contract by address and ABI
   */
  loadContract(address: string, abi: readonly any[]): Observable<Contract> {
    if (!this.provider) {
      const error = new Error('Not connected to a network. Connect first.');
      this.handleError('Provider not initialized', error);
      return throwError(() => error);
    }

    try {
      // Validate address format
      if (!isAddress(address)) {
        throw new Error(`Invalid Ethereum address: ${address}`);
      }

      // Normalize address
      const normalizedAddress = ethers.getAddress(address);

      // Validate ABI
      if (!Array.isArray(abi) || abi.length === 0) {
        throw new Error('ABI must be a non-empty array');
      }

      // Create contract instance
      this.contract = new Contract(normalizedAddress, abi, this.provider);

      return of(this.contract);
    } catch (error) {
      this.handleError('Failed to load contract', error);
      return throwError(() => error);
    }
  }

  /**
   * Subscribe to contract events
   */
  subscribeToEvent(
    eventName: string,
    fromBlock?: number | 'latest',
    toBlock?: number | 'latest',
  ): Observable<EventModel> {
    if (!this.contract) {
      const error = new Error('Contract not loaded. Load a contract first.');
      this.handleError('Contract not loaded', error);
      return throwError(() => error);
    }

    // Validate event name
    if (!eventName || typeof eventName !== 'string' || eventName.trim().length === 0) {
      const error = new Error('Event name is required');
      this.handleError('Invalid event name', error);
      return throwError(() => error);
    }

    return new Observable<EventModel>((subscriber) => {
      let subscription: EventSubscription | null = null;

      try {
        const eventListener = (from: string, to: string, value: bigint, event: EventLog | Log) => {
          const eventModel = this.parseEventToModel(eventName, event, { from, to, value });
          this.eventsSubject.next(eventModel);
          subscriber.next(eventModel);
        };

        // Subscribe to new events
        this.contract!.on(eventName, eventListener);

        // Store subscription for cleanup
        subscription = {
          eventName,
          contractAddress: this.contract!.target.toString(),
          unsubscribe: () => {
            this.contract?.off(eventName, eventListener);
            if (subscription) {
              this.activeSubscriptions = this.activeSubscriptions.filter(
                (sub) => sub !== subscription,
              );
            }
          },
        };

        this.activeSubscriptions.push(subscription);

        // Fetch past events if fromBlock is specified
        if (fromBlock && fromBlock !== 'latest') {
          this.getPastEvents(eventName, fromBlock, toBlock).subscribe({
            next: (event) => {
              subscriber.next(event);
            },
            error: (error) => {
              this.handleError('Error fetching past events', error);
              // Don't complete the subscriber - keep listening for new events
            },
          });
        }

        // Return cleanup function
        return () => {
          subscription?.unsubscribe();
        };
      } catch (error) {
        this.handleError(`Failed to subscribe to event ${eventName}`, error);
        subscriber.error(error);
        // Cleanup any partial subscription
        return () => {
          subscription?.unsubscribe();
        };
      }
    });
  }

  /**
   * Get past events for a specific event
   */
  getPastEvents(
    eventName: string,
    fromBlock: number | string = 0,
    toBlock: number | string = 'latest',
    ...filters: any[]
  ): Observable<EventModel> {
    if (!this.contract) {
      const error = new Error('Contract not loaded. Load a contract first.');
      this.handleError('Contract not loaded', error);
      return throwError(() => error);
    }

    return new Observable<EventModel>((subscriber) => {
      this.contract!.queryFilter(this.contract!.filters[eventName](...filters), fromBlock, toBlock)
        .then((events: (EventLog | Log)[]) => {
          events.forEach((event) => {
            let args: any = {};
            if ('args' in event) {
              args = event.args;
            }

            const eventModel = this.parseEventToModel(eventName, event, args);
            subscriber.next(eventModel);
          });
          subscriber.complete();
        })
        .catch((error) => {
          this.handleError(`Failed to get past events for ${eventName}`, error);
          subscriber.error(error);
        });
    });
  }

  /**
   * Get current block number
   */
  getCurrentBlockNumber(): Observable<number> {
    if (!this.provider) {
      const error = new Error('Not connected to a network');
      return throwError(() => error);
    }

    return from(this.provider.getBlockNumber());
  }

  /**
   * Get contract metadata (name, symbol, decimals for ERC-20)
   */
  getContractMetadata(): Observable<{ name?: string; symbol?: string; decimals?: number }> {
    if (!this.contract) {
      const error = new Error('Contract not loaded');
      return throwError(() => error);
    }

    const metadata: { name?: string; symbol?: string; decimals?: number } = {};

    return from(
      Promise.allSettled([
        this.contract['name']?.().catch(() => undefined),
        this.contract['symbol']?.().catch(() => undefined),
        this.contract['decimals']?.().catch(() => undefined),
      ]),
    ).pipe(
      map(([nameResult, symbolResult, decimalsResult]) => {
        if (nameResult.status === 'fulfilled' && nameResult.value) {
          metadata.name = nameResult.value;
        }
        if (symbolResult.status === 'fulfilled' && symbolResult.value) {
          metadata.symbol = symbolResult.value;
        }
        if (decimalsResult.status === 'fulfilled' && decimalsResult.value) {
          metadata.decimals = Number(decimalsResult.value);
        }
        return metadata;
      }),
    );
  }

  /**
   * Parse ethers event to our EventModel
   */
  private parseEventToModel(eventName: string, event: EventLog | Log, args: any): EventModel {
    const blockNumber =
      typeof event.blockNumber === 'bigint' ? Number(event.blockNumber) : event.blockNumber;

    const transactionIndex: number = Number(event.transactionIndex ?? 0);

    // Extract logIndex from event if available
    let logIndex = 0;
    if (event instanceof EventLog) {
      const eventLog = event as EventLog & { logIndex?: number | bigint };
      if (eventLog.logIndex != null) {
        logIndex =
          typeof eventLog.logIndex === 'bigint' ? Number(eventLog.logIndex) : eventLog.logIndex;
      }
    }

    // Parse value if it exists (for ERC-20 Transfer)
    let formattedValue: string | undefined;
    if (args.value !== undefined) {
      try {
        formattedValue = ethers.formatUnits(args.value, 18); // Default 18 decimals
      } catch {
        formattedValue = args.value.toString();
      }
    }

    return {
      blockNumber,
      blockHash: event.blockHash || '',
      transactionHash: event.transactionHash || '',
      transactionIndex,
      logIndex,
      address: event.address || '',
      eventName,
      removed: event.removed || false,
      args: {
        from: args.from || '',
        to: args.to || '',
        value: typeof args.value === 'bigint' ? args.value : BigInt(args.value || 0),
        ...args,
      },
      formattedValue,
      raw:
        event instanceof EventLog
          ? {
              topics: [...(event.topics || [])],
              data: event.data || '',
            }
          : undefined,
    };
  }

  /**
   * Get all active event subscriptions
   */
  getActiveSubscriptions(): EventSubscription[] {
    return [...this.activeSubscriptions];
  }

  /**
   * Unsubscribe from all events
   */
  unsubscribeAll(): void {
    this.activeSubscriptions.forEach((subscription) => subscription.unsubscribe());
    this.activeSubscriptions = [];
  }

  /**
   * Disconnect from current network and clean up
   */
  disconnect(): void {
    this.unsubscribeAll();

    this.provider = null;
    this.contract = null;

    this.updateConnectionState({
      isConnected: false,
      networkId: undefined,
      networkName: undefined,
      providerUrl: undefined,
      currentAddress: undefined,
      error: undefined,
    });
  }

  /**
   * Get current provider instance
   */
  getProvider(): JsonRpcProvider | null {
    return this.provider;
  }

  /**
   * Get current contract instance
   */
  getContract(): Contract | null {
    return this.contract;
  }

  /**
   * Check if connected to a network
   */
  isConnected(): boolean {
    return this.connectionStateSubject.value.isConnected;
  }

  /**
   * Get current network ID
   */
  getCurrentNetworkId(): number | undefined {
    return this.connectionStateSubject.value.networkId;
  }

  /**
   * Helper to get network name from chain ID
   */
  private getNetworkName(chainId?: number): string {
    if (!chainId) return 'Unknown Network';

    const network = DEFAULT_APP_CONFIG.networks.find((n) => n.chainId === chainId);
    return network?.name || `Network ${chainId}`;
  }

  /**
   * Update connection state
   */
  private updateConnectionState(state: Partial<EvmConnectionState>): void {
    const currentState = this.connectionStateSubject.value;
    this.connectionStateSubject.next({
      ...currentState,
      ...state,
    });
  }

  /**
   * Handle errors consistently
   */
  private handleError(context: string, error: any): void {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[EVM Service] ${context}:`, error);

    this.errorsSubject.next(error instanceof Error ? error : new Error(errorMessage));

    this.updateConnectionState({
      error: `${context}: ${errorMessage}`,
    });
  }
}
