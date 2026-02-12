// EVM Network and Application Configuration
export interface EvmNetworkConfig {
  chainId: number;
  name: string;
  rpcUrl: string;
  blockExplorerUrl?: string;
  nativeCurrency: {
    name: string;
    symbol: string;
    decimals: number;
  };
}

export interface ContractConfig {
  address: string;
  abi: readonly any[];
  name?: string;
  description?: string;
}

export interface EvmAppConfig {
  networks: EvmNetworkConfig[];
  defaultNetworkId: number;
  maxEventsToStore: number;
  eventPollIntervalMs: number;
  autoConnect: boolean;
  showDebugInfo: boolean;
}

// ERC-20 ABI (minimal for Transfer events)
export const ERC20_ABI = [
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'from',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'to',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'value',
        type: 'uint256',
      },
    ],
    name: 'Transfer',
    type: 'event',
  },
  {
    inputs: [],
    name: 'symbol',
    outputs: [
      {
        internalType: 'string',
        name: '',
        type: 'string',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'decimals',
    outputs: [
      {
        internalType: 'uint8',
        name: '',
        type: 'uint8',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'name',
    outputs: [
      {
        internalType: 'string',
        name: '',
        type: 'string',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
] as const;

// Supported EVM Networks
export const DEFAULT_NETWORKS: EvmNetworkConfig[] = [
  {
    chainId: 1,
    name: 'Ethereum Mainnet',
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    blockExplorerUrl: 'https://etherscan.io',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },

  {
    chainId: 11155111,
    name: 'Sepolia Testnet',
    rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
    blockExplorerUrl: 'https://sepolia.etherscan.io',
    nativeCurrency: {
      name: 'Sepolia Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
  {
    chainId: 137,
    name: 'Polygon Mainnet',
    rpcUrl: 'https://polygon-rpc.com',
    blockExplorerUrl: 'https://polygonscan.com',
    nativeCurrency: {
      name: 'Matic',
      symbol: 'MATIC',
      decimals: 18,
    },
  },
  {
    chainId: 42161,
    name: 'Arbitrum One',
    rpcUrl: 'https://arb1.arbitrum.io/rpc',
    blockExplorerUrl: 'https://arbiscan.io',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
  {
    chainId: 10,
    name: 'Optimism',
    rpcUrl: 'https://mainnet.optimism.io',
    blockExplorerUrl: 'https://optimistic.etherscan.io',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
  {
    chainId: 8453,
    name: 'Base Mainnet',
    rpcUrl: 'https://mainnet.base.org',
    blockExplorerUrl: 'https://basescan.org',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
];

// Example contract configurations
export const EXAMPLE_CONTRACTS: Record<number, ContractConfig[]> = {
  1: [
    // Ethereum Mainnet
    {
      address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', // USDT
      abi: ERC20_ABI,
      name: 'Tether USD',
      description: 'USDT ERC-20 token',
    },
    {
      address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', // USDC
      abi: ERC20_ABI,
      name: 'USD Coin',
      description: 'USDC ERC-20 token',
    },
  ],

  11155111: [
    // Sepolia Testnet
    {
      address: '0x779877A7B0D9E8603169DdbD7836e478b4624789', // Sepolia LINK
      abi: ERC20_ABI,
      name: 'Chainlink Token',
      description: 'LINK token on Sepolia',
    },
  ],
};

// Default application configuration
export const DEFAULT_APP_CONFIG: EvmAppConfig = {
  networks: DEFAULT_NETWORKS,
  defaultNetworkId: 11155111, // Sepolia by default (testnet)
  maxEventsToStore: 1000,
  eventPollIntervalMs: 10000, // 10 seconds
  autoConnect: true,
  showDebugInfo: false,
};

// Helper functions
export function getNetworkConfig(chainId: number): EvmNetworkConfig | undefined {
  return DEFAULT_NETWORKS.find((network) => network.chainId === chainId);
}

export function getExampleContracts(chainId: number): ContractConfig[] {
  return EXAMPLE_CONTRACTS[chainId] || [];
}

export function formatAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

// Constants
export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
export const MAX_BLOCK_RANGE = 10000; // Maximum blocks to query in a single request
export const DEFAULT_GAS_LIMIT = 3000000;
