# EVM Event Monitor Dashboard

A real-time dashboard for monitoring EVM (Ethereum Virtual Machine) smart contract events using Angular 21+ and ethers.js v6.

## Overview

The EVM Event Monitor Dashboard is a production-style web application that connects to EVM-compatible networks via JSON-RPC, loads smart contracts using their address and ABI, and subscribes to on-chain events in real-time. The dashboard displays events in a live feed with filtering, statistics, and export capabilities.

## Features

- **Real-time Event Monitoring**: Subscribe to smart contract events and receive updates in real-time
- **Multi-Network Support**: Connect to Ethereum Mainnet, testnets (Sepolia), Polygon, Arbitrum, Optimism, Base, and custom networks
- **ERC-20 Focus**: Pre-configured for ERC-20 Transfer events with example contracts
- **Advanced Filtering**: Filter events by address, value ranges, block numbers, and event types
- **Live Statistics**: Real-time statistics including total events, value transferred, unique addresses, and activity trends
- **Export Capabilities**: Export events as JSON or CSV for further analysis
- **Responsive UI**: Modern, clean interface built with Angular 21+ and SCSS
- **Production Architecture**: Modular service-based architecture with RxJS for reactive programming

## Tech Stack

- **Frontend Framework**: Angular 21+
- **TypeScript**: Strongly typed JavaScript
- **Web3 Library**: ethers.js v6
- **Reactive Programming**: RxJS
- **Styling**: SCSS with CSS custom properties
- **Package Manager**: bun

## Quick Start

### Prerequisites

- Node.js 24.13.1 LTS (recommended) - see `.nvmrc` file (use `nvm use` to switch version)
- bun 1.1.0+
- Angular CLI 21+

### Installation

1. **Clone and install dependencies:**

```bash
git clone <repository-url>
cd evm-event-monitor-dashboard
bun install
```

2. **Start the development server:**

```bash
bun start
# or
ng serve
```

3. **Open your browser:**
   Navigate to `http://localhost:4200`

## Usage Guide

### Connecting to a Network

1. Select a network from the dropdown (Sepolia testnet is default)
2. Enter a contract address or choose from example contracts
3. Specify the event name to monitor (default: "Transfer")
4. Click "Start Monitoring"

### Testing Connections

You can test the dashboard without real blockchain connections using the following approaches:

#### 1. Using Testnets (Recommended)

The dashboard is pre-configured with **Sepolia Testnet** as the default network. Sepolia is a public Ethereum testnet with free RPC access:

- **Default Configuration**: Uses `https://ethereum-sepolia-rpc.publicnode.com` (no API key required)
- **Example Contract**: Chainlink (LINK) token at `0x779877A7B0D9E8603169DdbD7836e478b4624789`
- **Live Events**: Monitor real Transfer events on the testnet

#### 2. Using Public RPC Endpoints

All configured networks use public RPC endpoints that don't require API keys:

- Ethereum Mainnet: `https://ethereum-rpc.publicnode.com`
- Polygon: `https://polygon-rpc.com`
- Arbitrum: `https://arb1.arbitrum.io/rpc`
- Base: `https://mainnet.base.org`

#### 3. Testing Without Real Blockchain

If you want to test without any network connection:

1. **Set up a local blockchain** using Hardhat or Ganache
2. **Deploy a test ERC-20 contract** with the included ABI
3. **Generate test events** by transferring tokens between accounts
4. **Use the local RPC URL** (e.g., `http://localhost:8545`)

#### 4. Using Example Contracts

The dashboard includes pre-configured example contracts that are known to have activity:

- **Sepolia**: Chainlink token regularly has Transfer events
- **Ethereum Mainnet**: USDT and USDC tokens have frequent activity

#### Verification Steps

To verify your connection is working:

1. Connect to Sepolia Testnet
2. Select the Chainlink example contract
3. Click "Start Monitoring"
4. Wait for events to appear (may take 1-2 minutes for new blocks)
5. Check the statistics panel for activity metrics

#### Troubleshooting Test Connections

- **No events appearing**: Check if you're on the correct network
- **Connection failed**: Verify RPC URL is accessible from your network
- **Slow response**: Public RPCs can be slower during peak times

### Example Contracts

The dashboard includes pre-configured example contracts for testing:

- **Sepolia Testnet**: Chainlink (LINK) token at `0x779877A7B0D9E8603169DdbD7836e478b4624789`
- **Ethereum Mainnet**: USDT and USDC tokens

### Monitoring Events

Once connected, the dashboard will:

- Display incoming events in real-time
- Update statistics automatically
- Allow filtering and searching
- Provide export options

### Custom Configuration

#### Network Configuration

Edit `src/app/config/evm.config.ts` to:

- Add custom networks
- Modify RPC endpoints
- Add example contracts

#### ABI Management

- Use the provided ERC-20 ABI for token transfers
- Paste custom ABI in the advanced options
- Save frequently used ABIs in the configuration

## Architecture

### Component Structure

```
src/app/
├── components/
│   ├── dashboard/          # Main dashboard component
│   ├── event-feed/         # Event table with pagination
│   ├── filters/           # Filter controls
│   └── stats/             # Statistics cards
├── services/
│   ├── evm.ts             # EVM connection and contract interaction
│   └── event.ts           # Event management and filtering
├── models/
│   └── event.model.ts     # TypeScript interfaces
└── config/
    └── evm.config.ts      # Network and contract configurations
```

### Service Architecture

1. **EvmService**: Handles all EVM interactions
   - JSON-RPC provider connection
   - Smart contract loading
   - Event subscription management
   - Network state management

2. **EventService**: Manages event data
   - Event storage and deduplication
   - Filtering and searching
   - Statistics calculation
   - Import/export functionality

### Data Flow

```
JSON-RPC Provider → EvmService → EventService → Components
       ↓                ↓              ↓           ↓
   Blockchain       Connection      Filtering     UI Updates
     Events         Management      Statistics    User Actions
```

## ethers.js v6 Examples

### Basic Connection

```typescript
import { JsonRpcProvider, ethers } from 'ethers';

// Connect to network
const provider = new JsonRpcProvider('https://sepolia.infura.io/v3/', 11155111);

// Load contract
const contract = new Contract(address, abi, provider);

// Subscribe to events
contract.on('Transfer', (from, to, value, event) => {
  console.log('Transfer event:', { from, to, value });
});

// Get past events
const pastEvents = await contract.queryFilter('Transfer', fromBlock, toBlock);
```

### Event Parsing

```typescript
// Parse event to application model
parseEventToModel(eventName: string, event: EventLog | Log, args: any): EventModel {
  return {
    blockNumber: Number(event.blockNumber),
    transactionHash: event.transactionHash,
    address: event.address,
    eventName,
    args: {
      from: args.from,
      to: args.to,
      value: args.value,
    },
    formattedValue: ethers.formatUnits(args.value, 18),
  };
}
```

## Configuration

### Environment Variables

The dashboard uses public RPC endpoints by default, so **API keys are optional**. For better performance and reliability, you can optionally add API keys.

1. **Copy the environment template**:

   ```bash
   cp env.example .env
   ```

2. **Review and edit** `.env` file to add your API keys if desired

#### Default Configuration (No API Keys Required)

The application works out-of-the-box with these public endpoints:

- Ethereum Mainnet: `https://ethereum-rpc.publicnode.com`
- Sepolia Testnet: `https://ethereum-sepolia-rpc.publicnode.com`
- Polygon: `https://polygon-rpc.com`
- Arbitrum: `https://arb1.arbitrum.io/rpc`
- Optimism: `https://mainnet.optimism.io`
- Base: `https://mainnet.base.org`

#### Optional API Keys

If you want to use Infura or Alchemy endpoints for better reliability:

```env
# Infura API Key (optional - for Infura-based RPC endpoints)
INFURA_API_KEY=your_infura_api_key_here

# Alchemy API Key (optional - for Alchemy-based RPC endpoints)
ALCHEMY_API_KEY=your_alchemy_api_key_here

# Default network when application starts
DEFAULT_NETWORK_ID=11155111

# Enable debug mode for troubleshooting
DEBUG=false
```

#### Testing Without API Keys

For testing, you can leave the API keys empty. The application will automatically use public RPC endpoints.

### Network Configuration

Modify `DEFAULT_NETWORKS` in `evm.config.ts`:

```typescript
export const DEFAULT_NETWORKS: EvmNetworkConfig[] = [
  {
    chainId: 1,
    name: 'Ethereum Mainnet',
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
  // Add custom networks here
];
```

## Deployment

### Build for Production

```bash
# Production build
ng build --configuration production

# Development build
ng build --configuration development
```

### Docker Deployment

Create a `Dockerfile`:

```dockerfile
# Build stage
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build --configuration production

# Production stage
FROM nginx:alpine
COPY --from=build /app/dist/evm-event-monitor-dashboard/browser /usr/share/nginx/html
EXPOSE 80
```

### Static Hosting

The application can be hosted on any static file server:

- GitHub Pages
- Vercel
- Netlify
- AWS S3 + CloudFront

## API Reference

### EvmService Methods

| Method                                            | Description                  | Returns                  |
| ------------------------------------------------- | ---------------------------- | ------------------------ |
| `connectToNetwork(rpcUrl, chainId)`               | Connect to EVM network       | `Observable<boolean>`    |
| `loadContract(address, abi)`                      | Load smart contract          | `Observable<Contract>`   |
| `subscribeToEvent(eventName, fromBlock, toBlock)` | Subscribe to contract events | `Observable<EventModel>` |
| `getPastEvents(eventName, fromBlock, toBlock)`    | Get historical events        | `Observable<EventModel>` |
| `getCurrentBlockNumber()`                         | Get latest block number      | `Observable<number>`     |
| `disconnect()`                                    | Disconnect from network      | `void`                   |

### EventService Methods

| Method                 | Description           | Returns                  |
| ---------------------- | --------------------- | ------------------------ |
| `addEvent(event)`      | Add new event         | `void`                   |
| `setFilter(filter)`    | Apply event filters   | `void`                   |
| `clearFilter()`        | Clear all filters     | `void`                   |
| `getAllEvents()`       | Get all events        | `EventModel[]`           |
| `exportEvents(format)` | Export events         | `string`                 |
| `stats$`               | Statistics observable | `Observable<EventStats>` |

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

### Development Guidelines

- Follow Angular style guide
- Write tests for new features
- Update documentation
- Use meaningful commit messages

## Troubleshooting

### Common Issues

1. **Connection Failed**
   - Check RPC URL format
   - Verify network chain ID
   - Ensure CORS headers if using browser provider

2. **No Events Appearing**
   - Verify contract address and ABI
   - Check if contract emits specified event
   - Confirm you're on the correct network

3. **Performance Issues**
   - Reduce `maxEventsToStore` in configuration
   - Increase `eventPollIntervalMs`
   - Use more specific event filters

### Debug Mode

Enable debug mode in `evm.config.ts`:

```typescript
export const DEFAULT_APP_CONFIG: EvmAppConfig = {
  // ...
  showDebugInfo: true,
};
```

## License

MIT License - see LICENSE file for details.

## Acknowledgments

- [ethers.js](https://docs.ethers.org/) - Ethereum library
- [Angular](https://angular.io/) - Web framework
- [RxJS](https://rxjs.dev/) - Reactive extensions

## Support

For issues and feature requests, please use the [GitHub Issues](https://github.com/yourusername/evm-event-monitor-dashboard/issues) page.

---

**Note**: This is a demonstration project for educational purposes. Use with testnets for development and exercise caution with mainnet connections.
