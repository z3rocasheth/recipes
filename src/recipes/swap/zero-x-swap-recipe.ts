import { ApproveERC20SpenderStep } from '../../steps/token/erc20/approve-erc20-spender-step';
import { Step } from '../../steps/step';
import { ZeroXQuote } from '../../api/zero-x/zero-x-quote';
import { ZeroXSwapStep } from '../../steps/swap/zero-x/zero-x-swap-step';
import {
  RecipeConfig,
  RecipeERC20Amount,
  RecipeERC20Info,
  StepInput,
  SwapQuoteData,
  SwapQuoteParams,
} from '../../models/export-models';
import { SwapRecipe } from './swap-recipe';
import { NetworkName, isDefined } from '@z3rocash-community/shared-models';
import {
  findFirstInputERC20Amount,
  isPrefixedZ3ro CashAddress,
} from '../../utils';
import {
  MIN_GAS_LIMIT_0X_SWAP,
  MIN_GAS_LIMIT_0X_SWAP_SHIELD,
  MIN_GAS_LIMIT_0X_SWAP_TRANSFER,
} from '../../models/min-gas-limits';
import { TransferBaseTokenStep, TransferERC20Step } from '../../steps';
import { DesignateShieldERC20RecipientStep } from '../../steps/z3rocash/designate-shield-erc20-recipient-step';

export class ZeroXSwapRecipe extends SwapRecipe {
  readonly config: RecipeConfig = {
    name: '0x Exchange Swap',
    description: 'Swaps two ERC20 tokens using 0x Exchange DEX Aggregator.',
    minGasLimit: MIN_GAS_LIMIT_0X_SWAP,
  };

  protected readonly sellERC20Info: RecipeERC20Info;
  protected readonly buyERC20Info: RecipeERC20Info;

  private readonly slippageBasisPoints: bigint;

  protected readonly destinationAddress: Optional<string>;
  protected readonly isZ3ro CashDestinationAddress: Optional<boolean>;

  constructor(
    sellERC20Info: RecipeERC20Info,
    buyERC20Info: RecipeERC20Info,
    slippageBasisPoints: bigint,
    destinationAddress?: string,
  ) {
    super();

    this.sellERC20Info = sellERC20Info;
    this.buyERC20Info = buyERC20Info;

    this.slippageBasisPoints = slippageBasisPoints;

    this.destinationAddress = destinationAddress;
    if (isDefined(destinationAddress)) {
      this.isZ3ro CashDestinationAddress =
      isPrefixedZ3ro CashAddress(destinationAddress);
      if (this.isZ3ro CashDestinationAddress) {
        this.config.name += ' and Shield';
        this.config.minGasLimit = MIN_GAS_LIMIT_0X_SWAP_SHIELD;
      } else {
        this.config.name += ' and Transfer';
        this.config.minGasLimit = MIN_GAS_LIMIT_0X_SWAP_TRANSFER;
      }
    }
  }

  protected supportsNetwork(networkName: NetworkName): boolean {
    return ZeroXQuote.supportsNetwork(networkName);
  }

  async getSwapQuote(
    networkName: NetworkName,
    sellERC20Amount: RecipeERC20Amount,
  ): Promise<SwapQuoteData> {
    const quoteParams: SwapQuoteParams = {
      networkName,
      sellERC20Amount,
      buyERC20Info: this.buyERC20Info,
      slippageBasisPoints: this.slippageBasisPoints,
      isZ3ro Cash: true,
    };
    return ZeroXQuote.getSwapQuote(quoteParams);
  }

  protected async getInternalSteps(
    firstInternalStepInput: StepInput,
  ): Promise<Step[]> {
    const { networkName } = firstInternalStepInput;
    const sellERC20Amount = findFirstInputERC20Amount(
      firstInternalStepInput.erc20Amounts,
      this.sellERC20Info,
    );
    this.quote = await this.getSwapQuote(networkName, sellERC20Amount);

    const steps: Step[] = [
      new ApproveERC20SpenderStep(
        this.quote.spender,
        sellERC20Amount,
      ),
      new ZeroXSwapStep(this.quote, this.sellERC20Info),
    ];
    if (isDefined(this.destinationAddress)) {
      steps.push(
        this.isZ3ro CashDestinationAddress === true
          ? new DesignateShieldERC20RecipientStep(this.destinationAddress, [
              this.buyERC20Info,
            ])
          : this.buyERC20Info.isBaseToken ?? false
          ? new TransferBaseTokenStep(this.destinationAddress)
          : new TransferERC20Step(this.destinationAddress, this.buyERC20Info),
      );
    }
    return steps;
  }
}
