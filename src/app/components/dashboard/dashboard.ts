import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Subject, takeUntil } from 'rxjs';

import {
  DEFAULT_APP_CONFIG,
  DEFAULT_NETWORKS,
  ERC20_ABI,
  EXAMPLE_CONTRACTS,
  formatAddress,
  getExampleContracts,
} from '../../config/evm.config';
import { EventService } from '../../services/event';
import { EvmConnectionState, EvmService } from '../../services/evm';
import { MockEvmService } from '../../services/mock-events';

import { EventFeed } from '../event-feed/event-feed';
import { Filters } from '../filters/filters';
import { Stats } from '../stats/stats';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, Filters, Stats, EventFeed],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit, OnDestroy {
  // Services
  private evmService = inject(EvmService);
  private mockEvmService = inject(MockEvmService);
  private eventService = inject(EventService);

  // Component state
  protected networks = DEFAULT_NETWORKS;
  protected exampleContracts = EXAMPLE_CONTRACTS;
  protected isDemoMode = signal<boolean>(false);

  // Form controls
  protected selectedNetworkId = signal<number>(DEFAULT_APP_CONFIG.defaultNetworkId);
  protected selectedContractAddress = signal<string>('');
  protected contractAbiInput = signal<string>(JSON.stringify(ERC20_ABI, null, 2));
  protected customRpcUrl = signal<string>('');
  protected eventName = signal<string>('Transfer');
  protected fromBlock = signal<number | 'latest'>('latest');
  protected isConnecting = signal<boolean>(false);
  protected isMonitoring = signal<boolean>(false);
  protected isGeneratingDemoData = signal<boolean>(false);

  // UI state
  protected showAdvancedOptions = signal<boolean>(false);
  protected showConnectionForm = signal<boolean>(true);
  protected errorMessage = signal<string>('');
  protected successMessage = signal<string>('');

  // Connection state
  protected connectionState = signal<EvmConnectionState>({
    isConnected: false,
    networkId: undefined,
    networkName: undefined,
    providerUrl: undefined,
    currentAddress: undefined,
    error: undefined,
  });

  // Computed values
  protected exampleContractsForSelectedNetwork = computed(() => {
    const chainId = this.selectedNetworkId();
    return getExampleContracts(chainId);
  });

  protected currentContractName = computed(() => {
    const address = this.selectedContractAddress();
    const chainId = this.selectedNetworkId();
    const contracts = getExampleContracts(chainId);
    const contract = contracts.find((c) => c.address.toLowerCase() === address.toLowerCase());
    return contract?.name || 'Custom Contract';
  });

  protected isFormValid = computed(() => {
    if (this.customRpcUrl()) {
      return !!this.customRpcUrl() && !!this.selectedContractAddress();
    }
    return !!this.selectedNetworkId() && !!this.selectedContractAddress();
  });

  // Subscriptions cleanup
  private destroy$ = new Subject<void>();

  ngOnInit(): void {
    // Subscribe to connection state (real EVM)
    this.evmService.connectionState$.pipe(takeUntil(this.destroy$)).subscribe((state) => {
      // Only update from real EVM if not in demo mode
      if (!this.isDemoMode()) {
        this.connectionState.set(state);
        this.isConnecting.set(false);

        if (state.error) {
          this.errorMessage.set(state.error);
          this.successMessage.set('');
        }
      }
    });

    // Subscribe to mock connection state
    this.mockEvmService.connectionState$.pipe(takeUntil(this.destroy$)).subscribe((state) => {
      // Only update if this is a connected state (ignore initial disconnected state)
      if (state.isConnected) {
        this.connectionState.set({
          isConnected: true,
          networkId: state.networkId,
          networkName: state.networkName,
          providerUrl: 'mock://demo',
          currentAddress: state.contractAddress,
          error: state.error,
        });
        this.isConnecting.set(false);
        this.isMonitoring.set(true);

        if (state.error) {
          this.errorMessage.set(state.error);
          this.successMessage.set('');
        }
      }
    });

    // Subscribe to incoming events
    this.evmService.events$.pipe(takeUntil(this.destroy$)).subscribe((event) => {
      this.eventService.addEvent(event);
      this.successMessage.set(`New ${event.eventName} event received!`);
      setTimeout(() => this.successMessage.set(''), 3000);
    });

    // Subscribe to mock events
    this.mockEvmService.events$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (event) => {
        this.eventService.addEvent(event);
      },
      error: (err) => {
        this.errorMessage.set('Demo mode error: ' + err.message);
      },
    });

    // Subscribe to errors
    this.evmService.errors$.pipe(takeUntil(this.destroy$)).subscribe((error) => {
      this.errorMessage.set(error.message);
      setTimeout(() => this.errorMessage.set(''), 5000);
    });

    // Load example contract for default network
    this.loadExampleContract();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.evmService.disconnect();
    this.mockEvmService.disconnect();
  }

  // Network selection
  onNetworkChange(chainId: number): void {
    this.selectedNetworkId.set(chainId);
    this.loadExampleContract();
  }

  onExampleContractSelect(address: string): void {
    this.selectedContractAddress.set(address);

    // Find and load the ABI for this contract
    const chainId = this.selectedNetworkId();
    const contracts = getExampleContracts(chainId);
    const contract = contracts.find((c) => c.address.toLowerCase() === address.toLowerCase());

    if (contract) {
      this.contractAbiInput.set(JSON.stringify(contract.abi, null, 2));
    }
  }

  // Connection management
  async connectAndMonitor(): Promise<void> {
    this.errorMessage.set('');
    this.isConnecting.set(true);

    try {
      // Validate contract address
      if (!this.selectedContractAddress()) {
        throw new Error('Contract address is required');
      }

      // Validate event name
      if (!this.eventName()) {
        throw new Error('Event name is required');
      }

      // Determine RPC URL
      let rpcUrl = this.customRpcUrl();
      const chainId = this.selectedNetworkId();

      if (!rpcUrl) {
        const network = DEFAULT_NETWORKS.find((n) => n.chainId === chainId);
        if (!network) {
          throw new Error(`Network with chainId ${chainId} not found`);
        }
        rpcUrl = network.rpcUrl;
      }

      // Connect to network
      this.evmService
        .connectToNetwork(rpcUrl, chainId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: async (connected) => {
            if (connected) {
              await this.loadContractAndSubscribe();
            }
          },
          error: (error) => {
            this.errorMessage.set(`Failed to connect: ${error.message}`);
            this.isConnecting.set(false);
          },
        });
    } catch (error: any) {
      this.errorMessage.set(error.message);
      this.isConnecting.set(false);
    }
  }

  private async loadContractAndSubscribe(): Promise<void> {
    try {
      // Parse ABI with error handling
      let abi: any[];
      try {
        abi = JSON.parse(this.contractAbiInput());
        if (!Array.isArray(abi)) {
          throw new Error('ABI must be an array');
        }
      } catch (parseError: any) {
        throw new Error(`Invalid ABI JSON: ${parseError.message}`);
      }

      // Load contract
      this.evmService
        .loadContract(this.selectedContractAddress(), abi)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (contract) => {
            // Get contract metadata if available
            this.evmService
              .getContractMetadata()
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (metadata) => {
                  console.log('Contract metadata:', metadata);
                },
                error: (error) => {
                  console.warn('Could not fetch contract metadata:', error.message);
                },
              });

            // Subscribe to events
            this.subscribeToEvents();

            this.showConnectionForm.set(false);
            this.isMonitoring.set(true);
            this.successMessage.set(
              `Successfully connected and monitoring ${this.currentContractName()}`,
            );
            setTimeout(() => this.successMessage.set(''), 5000);
          },
          error: (error) => {
            this.errorMessage.set(`Failed to load contract: ${error.message}`);
            this.isConnecting.set(false);
          },
        });
    } catch (error: any) {
      this.errorMessage.set(error.message);
      this.isConnecting.set(false);
    }
  }

  private subscribeToEvents(): void {
    const eventName = this.eventName();
    const fromBlock = this.fromBlock();

    this.evmService
      .subscribeToEvent(eventName, fromBlock, 'latest')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        error: (error) => {
          this.errorMessage.set(`Failed to subscribe to events: ${error.message}`);
          this.isMonitoring.set(false);
        },
      });
  }

  // Example contract loading
  private loadExampleContract(): void {
    const chainId = this.selectedNetworkId();
    const contracts = getExampleContracts(chainId);

    if (contracts.length > 0) {
      const firstContract = contracts[0];
      this.selectedContractAddress.set(firstContract.address);
      this.contractAbiInput.set(JSON.stringify(firstContract.abi, null, 2));
    } else {
      this.selectedContractAddress.set('');
      this.contractAbiInput.set(JSON.stringify(ERC20_ABI, null, 2));
    }
  }

  // Demo mode
  startDemoMode(): void {
    this.errorMessage.set('');
    this.isConnecting.set(true);
    this.isDemoMode.set(true);

    // Configure mock service
    this.mockEvmService.configure({
      contractAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
      intervalMs: 2000,
      batchSize: 1,
      minValue: 1000000000000000000n, // 1 token
      maxValue: 1000000000000000000000n, // 1000 tokens
      autoStart: false,
    });

    // Connect to mock network
    this.mockEvmService
      .connectToMockNetwork('Demo Mode (Mock Data)', 1337)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (connected) => {
          if (connected) {
            this.isConnecting.set(false);
            this.isMonitoring.set(true);
            this.showConnectionForm.set(false);

            // Generate initial batch of historical events
            this.mockEvmService.generateHistoricalEvents(15, 50);

            // Start generating new events
            this.mockEvmService.startEventGeneration();

            this.selectedNetworkId.set(1337);
            this.selectedContractAddress.set('0xdAC17F958D2ee523a2206206994597C13D831ec7');

            this.successMessage.set('Demo mode activated! Generating fake Transfer events...');
            setTimeout(() => this.successMessage.set(''), 5000);
          }
        },
        error: (error) => {
          this.errorMessage.set(`Demo mode failed: ${error.message}`);
          this.isConnecting.set(false);
          this.isDemoMode.set(false);
        },
      });
  }

  generateMoreDemoEvents(count: number = 5): void {
    if (this.isDemoMode()) {
      this.isGeneratingDemoData.set(true);
      this.mockEvmService.generateHistoricalEvents(count, 10);
      this.successMessage.set(`Generated ${count} more demo events`);
      setTimeout(() => {
        this.successMessage.set('');
        this.isGeneratingDemoData.set(false);
      }, 3000);
    }
  }

  // UI actions
  disconnect(): void {
    this.evmService.disconnect();
    this.mockEvmService.disconnect();
    this.eventService.clearEvents();
    this.isMonitoring.set(false);
    this.isDemoMode.set(false);
    this.showConnectionForm.set(true);
    this.successMessage.set('Disconnected successfully');
    setTimeout(() => this.successMessage.set(''), 3000);
  }

  clearEvents(): void {
    this.eventService.clearEvents();
    this.successMessage.set('All events cleared');
    setTimeout(() => this.successMessage.set(''), 3000);
  }

  exportEvents(): void {
    const json = this.eventService.exportEvents('json');
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evm-events-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    this.successMessage.set('Events exported successfully');
    setTimeout(() => this.successMessage.set(''), 3000);
  }

  toggleAdvancedOptions(): void {
    this.showAdvancedOptions.update((value) => !value);
  }

  // Formatting helpers
  formatAddress(address: string): string {
    return formatAddress(address);
  }

  getNetworkName(chainId: number): string {
    const network = DEFAULT_NETWORKS.find((n) => n.chainId === chainId);
    return network?.name || `Network ${chainId}`;
  }

  // Getters for child components
  get connectionStateValue(): EvmConnectionState {
    return this.connectionState();
  }

  get isConnected(): boolean {
    return this.connectionState().isConnected;
  }
}
