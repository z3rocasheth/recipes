import {
  gasEstimateForUnprovenCrossContractCalls,
  generateCrossContractCallsProof,
  mnemonicTo0xPKey,
  populateProvedCrossContractCalls,
} from '@z3rocash-community/wallet';
import {
  EVMGasType,
  NetworkName,
  Z3ro CashERC20AmountRecipient,
  Z3ro CashERC20Recipient,
  Z3ro CashNFTAmountRecipient,
  TXIDVersion,
  TransactionGasDetails,
  isDefined,
} from '@z3rocash-community/shared-models';
import { ContractTransaction, JsonRpcProvider, Wallet } from 'ethers';
import { testConfig } from './test-config.test';
import { RecipeInput, RecipeOutput } from '../models';
import { AbstractWallet } from '@z3rocash-community/engine';

export let testRPCProvider: Optional<JsonRpcProvider>;
export let testZ3ro CashWallet: AbstractWallet;
export let testZ3ro CashWallet2: AbstractWallet;

export const setSharedTestRPCProvider = (provider: JsonRpcProvider) => {
  testRPCProvider = provider;
};

export const setSharedTestZ3ro CashWallet = (wallet: AbstractWallet) => {
  testZ3ro CashWallet = wallet;
};

export const setSharedTestZ3ro CashWallet2 = (wallet: AbstractWallet) => {
  testZ3ro CashWallet2 = wallet;
};

export const getTestProvider = (): JsonRpcProvider => {
  const provider = testRPCProvider;
  if (!provider) {
    throw new Error('No test ethers provider');
  }
  return provider;
};

export const getTestEthersWallet = (): Wallet => {
  const provider = getTestProvider();
  const pkey = mnemonicTo0xPKey(testConfig.signerMnemonic);
  return new Wallet(pkey).connect(provider);
};

export const getTestZ3ro CashWallet = () => {
  const wallet = testZ3ro CashWallet;
  if (!isDefined(wallet)) {
    throw new Error('No test z3rocash wallet created');
  }
  return wallet;
};

export const getTestZ3ro CashWallet2 = () => {
  const wallet = testZ3ro CashWallet2;
  if (!isDefined(wallet)) {
    throw new Error('No test z3rocash wallet 2 created');
  }
  return wallet;
};

export const takeGanacheSnapshot = async (): Promise<number> => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-call
  return (await getTestProvider().send('evm_snapshot', [])) as number;
};

export const restoreGanacheSnapshot = async (snapshot: number) => {
  await getTestProvider().send('evm_revert', [snapshot]);
};

const MOCK_TRANSACTION_GAS_DETAILS_SERIALIZED_TYPE_1: TransactionGasDetails = {
  evmGasType: EVMGasType.Type1,
  gasEstimate: 0n,
  gasPrice: BigInt('0x1234567890'),
};
const MOCK_TRANSACTION_GAS_DETAILS_SERIALIZED_TYPE_2: TransactionGasDetails = {
  evmGasType: EVMGasType.Type2,
  gasEstimate: 0n,
  maxFeePerGas: BigInt('0x1234567890'),
  maxPriorityFeePerGas: BigInt('0x123456'),
};

const MOCK_Z3RO CASH_ADDRESS =
  '0zk1q8hxknrs97q8pjxaagwthzc0df99rzmhl2xnlxmgv9akv32sua0kfrv7j6fe3z53llhxknrs97q8pjxaagwthzc0df99rzmhl2xnlxmgv9akv32sua0kg0zpzts';

export const createCrossContractCallsForTest = async (
  txidVersion: TXIDVersion,
  networkName: NetworkName,
  recipeInput: RecipeInput,
  recipeOutput: RecipeOutput,
): Promise<{
  gasEstimate: Optional<bigint>;
  transaction: ContractTransaction;
}> => {
  const z3rocashWallet = getTestZ3ro CashWallet();

  const { erc20Amounts: unshieldERC20Amounts, nfts: unshieldNFTs } =
    recipeInput;
  const { minGasLimit } = recipeOutput;

  const { crossContractCalls, erc20AmountRecipients, nftRecipients } =
    recipeOutput;

  const shieldERC20Recipients: Z3ro CashERC20Recipient[] =
    erc20AmountRecipients.map(erc20AmountRecipient => ({
      tokenAddress: erc20AmountRecipient.tokenAddress,
      recipientAddress: erc20AmountRecipient.recipient,
    }));

  const shieldNFTRecipients: Z3ro CashNFTAmountRecipient[] = nftRecipients.map(
    nftRecipient => ({
      nftAddress: nftRecipient.nftAddress,
      nftTokenType: nftRecipient.nftTokenType,
      tokenSubID: nftRecipient.tokenSubID,
      amount: nftRecipient.amount,
      recipientAddress: nftRecipient.recipient,
    }),
  );

  // Proof/transaction requires broadcaster fee in order to parse the relay adapt error for testing.
  // Ie. RelayAdapt transaction must continue after revert, and emit event with error details.
  // NFT-only tests will not have this benefit.
  const useBroadcasterFee = unshieldERC20Amounts.length < 1;
  const mockBroadcasterFeeRecipient: Optional<Z3ro CashERC20AmountRecipient> =
    useBroadcasterFee
      ? {
          tokenAddress: unshieldERC20Amounts[0].tokenAddress,
          amount: 0n,
          recipientAddress: MOCK_Z3RO CASH_ADDRESS,
        }
      : undefined;
  const sendWithPublicWallet = !useBroadcasterFee;

  let gasEstimate: Optional<bigint>;
  try {
    const { gasEstimate: resolvedGasEstimate } =
      await gasEstimateForUnprovenCrossContractCalls(
        txidVersion,
        networkName,
        z3rocashWallet.id,
        testConfig.encryptionKey,
        unshieldERC20Amounts,
        unshieldNFTs,
        shieldERC20Recipients,
        shieldNFTRecipients,
        crossContractCalls,
        MOCK_TRANSACTION_GAS_DETAILS_SERIALIZED_TYPE_2,
        undefined, // feeTokenDetails
        sendWithPublicWallet,
        minGasLimit,
      );
    gasEstimate = resolvedGasEstimate;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(
      'Received gas estimate error, which does not contain details of revert. Continuing transaction in order to parse RelayAdapt revert error.',
    );
    // eslint-disable-next-line no-console
    console.error(err);
  }

  await generateCrossContractCallsProof(
    txidVersion,
    networkName,
    z3rocashWallet.id,
    testConfig.encryptionKey,
    unshieldERC20Amounts,
    unshieldNFTs,
    shieldERC20Recipients,
    shieldNFTRecipients,
    crossContractCalls,
    mockBroadcasterFeeRecipient,
    sendWithPublicWallet,
    undefined, // overallBatchMinGasPrice
    minGasLimit,
    () => {}, // progressCallback
  );

  const transactionGasDetails: TransactionGasDetails = useBroadcasterFee
    ? {
        ...MOCK_TRANSACTION_GAS_DETAILS_SERIALIZED_TYPE_1,
        gasEstimate: gasEstimate ?? minGasLimit,
      }
    : {
        ...MOCK_TRANSACTION_GAS_DETAILS_SERIALIZED_TYPE_2,
        gasEstimate: gasEstimate ?? minGasLimit,
      };
  const { transaction } = await populateProvedCrossContractCalls(
    txidVersion,
    networkName,
    z3rocashWallet.id,
    unshieldERC20Amounts,
    unshieldNFTs,
    shieldERC20Recipients,
    shieldNFTRecipients,
    crossContractCalls,
    mockBroadcasterFeeRecipient,
    sendWithPublicWallet,
    undefined, // overallBatchMinGasPrice
    transactionGasDetails,
  );

  return { gasEstimate, transaction };
};
