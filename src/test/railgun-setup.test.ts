import {
  ArtifactStore,
  NFTTokenData,
  SnarkJSGroth16,
  TokenType,
  balanceForERC20Token,
  balanceForNFT,
  createZ3ro CashWallet,
  getProver,
  loadProvider,
  populateShield,
  setLoggers,
  setOnBalanceUpdateCallback,
  setOnUTXOMerkletreeScanCallback,
  startZ3ro CashEngine,
  walletForID,
} from '@z3rocash-community/wallet';
import LevelDOWN from 'leveldown';
import fs from 'fs';
import {
  FallbackProviderJsonConfig,
  MerkletreeScanStatus,
  MerkletreeScanUpdateEvent,
  NETWORK_CONFIG,
  NFTTokenType,
  NetworkName,
  Z3ro CashBalancesEvent,
  Z3ro CashERC20AmountRecipient,
  TXIDVersion,
  delay,
  isDefined,
  poll,
} from '@z3rocash-community/shared-models';
import { testConfig } from './test-config.test';
import { ContractTransaction, Wallet } from 'ethers';
import { debug } from 'debug';
import { ERC20Contract } from '../contract/token/erc20-contract';
import {
  testRPCProvider,
  getTestEthersWallet,
  getTestZ3ro CashWallet,
  setSharedTestZ3ro CashWallet,
  setSharedTestZ3ro CashWallet2,
} from './shared.test';
import { groth16 } from 'snarkjs';
import { getLocalhostRPC, getRPCPort } from './common.test';
import { getRandomShieldPrivateKey } from '../utils/random';
import { ERC721Contract } from '../contract';

const dbgZ3ro CashSetup = debug('z3rocash:setup');

const dbgZ3ro CashWalletSDK = debug('z3rocash:wallet');
dbgZ3ro CashWalletSDK.enabled = testConfig.showVerboseLogs;

const ENGINE_TEST_DB = 'test.db';
const db = new LevelDOWN(ENGINE_TEST_DB);

export const removeTestDB = () => {
  fs.rm(ENGINE_TEST_DB, { recursive: true }, () => {
    // console.warn('Error removing test db.');
  });
};

const fileExists = (path: string): Promise<boolean> => {
  return new Promise(resolve => {
    fs.promises
      .access(path)
      .then(() => resolve(true))
      .catch(() => resolve(false));
  });
};

const testArtifactStore = new ArtifactStore(
  fs.promises.readFile,
  async (dir, path, data) => {
    await fs.promises.mkdir(dir, { recursive: true });
    await fs.promises.writeFile(path, data);
  },
  fileExists,
);

export const startZ3ro CashForTests = async () => {
  const testWalletSource = 'recipes tests';
  const shouldDebug = true;

  dbgZ3ro CashSetup('Starting Z3RO CASH Engine...');

  await startZ3ro CashEngine(
    testWalletSource,
    db,
    shouldDebug,
    testArtifactStore,
    false, // useNativeArtifacts
    false, // skipMerkletreeScans
    [],
    [],
  );

  setLoggers(
    (msg: string) => dbgZ3ro CashWalletSDK(msg),
    (error: string | Error) => dbgZ3ro CashWalletSDK(error),
  );

  getProver().setSnarkJSGroth16(groth16 as SnarkJSGroth16);
};

export const loadLocalhostFallbackProviderForTests = async (
  networkName: NetworkName,
) => {
  const chainId = NETWORK_CONFIG[networkName].chain.id;
  const port = getRPCPort(networkName);
  const localhostProviderConfig: FallbackProviderJsonConfig = {
    chainId,
    providers: [
      {
        provider: getLocalhostRPC(port),
        priority: 1,
        weight: 2,
      },
    ],
  };

  setOnUTXOMerkletreeScanCallback(utxoMerkletreeHistoryScanCallback);

  dbgZ3ro CashSetup(`Loading provider for chain ${chainId} to Z3RO CASH Engine.`);
  const pollingInterval = 300;
  await loadProvider(localhostProviderConfig, networkName, pollingInterval);
};

let currentUTXOMerkletreeScanStatus: Optional<MerkletreeScanStatus>;
export const utxoMerkletreeHistoryScanCallback = (
  scanData: MerkletreeScanUpdateEvent,
): void => {
  dbgZ3ro CashSetup(
    `UTXO merkletree scan update: ${Math.round(scanData.progress * 100)}% [${
      scanData.scanStatus
    }]`,
  );
  currentUTXOMerkletreeScanStatus = scanData.scanStatus;
};

export const pollUntilUTXOMerkletreeScanned = async () => {
  dbgZ3ro CashSetup('Polling for UTXO merkletree scan to complete...');
  const status = await poll(
    async () => {
      return currentUTXOMerkletreeScanStatus;
    },
    status => status === MerkletreeScanStatus.Complete,
    100,
    180000 / 100, // 180 sec.
  );
  if (status !== MerkletreeScanStatus.Complete) {
    throw new Error(`Merkletree scan should be completed - timed out`);
  }
  dbgZ3ro CashSetup('UTXO merkletree complete');
};

export const createZ3ro CashWalletForTests = async () => {
  const z3rocashWalletInfo = await createZ3ro CashWallet(
    testConfig.encryptionKey,
    testConfig.z3rocashMnemonic,
    {},
  );
  if (!isDefined(z3rocashWalletInfo)) {
    throw new Error('Error creating Z3ro Cash wallet.');
  }

  const z3rocashWallet = walletForID(z3rocashWalletInfo.id);
  setSharedTestZ3ro CashWallet(z3rocashWallet);
  dbgZ3ro CashSetup('Z3RO CASH wallet created.');
};

export const createZ3ro CashWallet2ForTests = async () => {
  const z3rocashWalletInfo = await createZ3ro CashWallet(
    testConfig.encryptionKey,
    testConfig.z3rocashMnemonic2,
    {},
  );
  if (!isDefined(z3rocashWalletInfo)) {
    throw new Error('Error creating Z3ro Cash wallet.');
  }

  const z3rocashWallet = walletForID(z3rocashWalletInfo.id);
  setSharedTestZ3ro CashWallet2(z3rocashWallet);
  dbgZ3ro CashSetup('Z3RO CASH wallet 2 created.');
};

const approveShield = async (wallet: Wallet, tokenAddress: string) => {
  const token = new ERC20Contract(tokenAddress, testRPCProvider);
  const tx = await token.createSpenderApproval(
    testConfig.contractsEthereum.proxy,
    10n ** 18n * 10000000n, // 1 MM approved
  );
  return sendTransactionWithRetries(wallet, tx);
};

const approveShieldERC721Collection = async (
  wallet: Wallet,
  nftAddress: string,
) => {
  const token = new ERC721Contract(nftAddress);
  const tx = await token.createSpenderApprovalForAll(
    testConfig.contractsEthereum.proxy,
  );
  return sendTransactionWithRetries(wallet, tx);
};

export const shieldAllTokensForTests = async (
  networkName: NetworkName,
  tokenAddresses: string[],
) => {
  const wallet = getTestEthersWallet();

  dbgZ3ro CashSetup('Approving all tokens for shielding...');

  for (let i = 0; i < tokenAddresses.length; i++) {
    await approveShield(wallet, tokenAddresses[i]);
  }

  dbgZ3ro CashSetup('Shielding tokens... This may take 5-10 seconds.');

  const testZ3ro CashWallet = getTestZ3ro CashWallet();
  const z3rocashAddress = testZ3ro CashWallet.getAddress();

  const oneThousand18Decimals = 10n ** 18n * 1000n;
  const erc20Amounts: Z3ro CashERC20AmountRecipient[] = tokenAddresses.map(
    tokenAddress => ({
      tokenAddress,
      amount: oneThousand18Decimals,
      recipientAddress: z3rocashAddress,
    }),
  );

  const shieldPrivateKey = getRandomShieldPrivateKey();
  const { transaction } = await populateShield(
    TXIDVersion.V2_PoseidonMerkle,
    networkName,
    shieldPrivateKey,
    erc20Amounts,
    [], // nftAmountRecipients
  );

  await sendTransactionWithRetries(wallet, transaction);

  dbgZ3ro CashSetup('Shielded tokens.');
};

export const mintAndShieldERC721 = async (
  networkName: NetworkName,
  nftAddress: string,
  tokenSubID: string,
) => {
  // TODO: Mint NFT with a specified tokenSubID.

  const wallet = getTestEthersWallet();

  dbgZ3ro CashSetup('Approving NFT ERC721 for shielding...');

  await approveShieldERC721Collection(wallet, nftAddress);

  dbgZ3ro CashSetup('Shielding NFT...');

  const testZ3ro CashWallet = getTestZ3ro CashWallet();
  const z3rocashAddress = testZ3ro CashWallet.getAddress();

  const shieldPrivateKey = getRandomShieldPrivateKey();
  const { transaction } = await populateShield(
    TXIDVersion.V2_PoseidonMerkle,
    networkName,
    shieldPrivateKey,
    [], // erc20Amounts
    [
      {
        nftAddress,
        tokenSubID,
        amount: 1n,
        nftTokenType: NFTTokenType.ERC721,
        recipientAddress: z3rocashAddress,
      },
    ],
  );

  await sendTransactionWithRetries(wallet, transaction);

  dbgZ3ro CashSetup('Shielded ERC721.');
};

const sendTransactionWithRetries = async (
  wallet: Wallet,
  transaction: ContractTransaction,
  retryCount = 0,
): Promise<void> => {
  try {
    transaction.nonce = await wallet.getNonce('latest');
    await wallet.sendTransaction(transaction);
  } catch (err) {
    if (retryCount < 3) {
      await delay(300);
      return sendTransactionWithRetries(wallet, transaction, retryCount + 1);
    }
    dbgZ3ro CashSetup(err);
    throw new Error(`Could not send SHIELD transaction. See error output.`);
  }
};

export const waitForShieldedTokenBalances = async (
  txidVersion: TXIDVersion,
  networkName: NetworkName,
  tokenAddresses: string[],
) => {
  const onBalancesUpdate = (balancesEvent: Z3ro CashBalancesEvent) => {
    dbgZ3ro CashWalletSDK('onBalancesUpdate', balancesEvent);
  };
  setOnBalanceUpdateCallback(onBalancesUpdate);

  dbgZ3ro CashSetup('Scanning private balances and populating test.db...');

  const testZ3ro CashWallet = getTestZ3ro CashWallet();

  const tokenBalanceGetter = (
    tokenAddress: string,
  ): (() => Promise<bigint>) => {
    dbgZ3ro CashSetup(`Polling for updated token balance... ${tokenAddress}`);
    return () =>
      balanceForERC20Token(
        txidVersion,
        testZ3ro CashWallet,
        networkName,
        tokenAddress,
        false, // onlySpendable not required - POI is not necessary for tests
      );
  };

  await Promise.all(
    tokenAddresses.map(async tokenAddress => {
      const balance = await poll(
        tokenBalanceGetter(tokenAddress),
        balance => balance >= 997500000000000000000n,
        100, // Delay in MS
        300, // Iterations - 30sec total
      );
      if (!isDefined(balance)) {
        throw new Error(`Could not find shielded balance for ${tokenAddress}`);
      }
    }),
  );

  dbgZ3ro CashSetup('Shielded token balances found. Test setup complete.');
};

export const waitForShieldedNFTBalance = async (
  txidVersion: TXIDVersion,
  networkName: NetworkName,
  nftAddress: string,
  tokenSubID: string,
) => {
  const onBalancesUpdate = (balancesEvent: Z3ro CashBalancesEvent) => {
    dbgZ3ro CashWalletSDK('onBalancesUpdate', balancesEvent);
  };
  setOnBalanceUpdateCallback(onBalancesUpdate);

  dbgZ3ro CashSetup('Scanning private balances and populating test.db...');

  const testZ3ro CashWallet = getTestZ3ro CashWallet();

  const nftTokenData: NFTTokenData = {
    tokenAddress: nftAddress,
    tokenSubID,
    tokenType: TokenType.ERC721,
  };

  const balance = await poll(
    () =>
      balanceForNFT(
        txidVersion,
        testZ3ro CashWallet,
        networkName,
        nftTokenData,
        false, // onlySpendable not required - POI is not necessary for tests
      ),
    balance => balance === 1n,
    100, // Delay in MS
    300, // Iterations - 30sec total
  );
  if (!isDefined(balance)) {
    throw new Error(`Could not find shielded balance for NFT: ${nftAddress}`);
  }

  dbgZ3ro CashSetup('Shielded NFT balance found. Test setup complete.');
};
