export interface EventModel {
  // Core EVM log fields
  blockNumber: number;
  blockHash: string;
  transactionHash: string;
  transactionIndex: number;
  logIndex: number;
  address: string; // Contract address
  eventName: string; // e.g., 'Transfer'
  removed?: boolean;

  // Event arguments (for ERC-20 Transfer)
  args: {
    from: string;
    to: string;
    value: bigint; // Using bigint for token amounts
    [key: string]: any; // For other event types
  };

  // Additional derived fields
  timestamp?: number; // Unix timestamp if available
  chainId?: number; // Network chain ID
  formattedValue?: string; // Human-readable value
  tokenSymbol?: string; // Symbol of the token

  // Raw event data for debugging
  raw?: {
    topics: string[];
    data: string;
  };
}

export type EventFilter = Partial<{
  address: string;
  fromAddress: string;
  toAddress: string;
  minValue: bigint;
  maxValue: bigint;
  startBlock: number;
  endBlock: number;
  eventName: string;
}>;
