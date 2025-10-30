import { NetworkName } from '@z3rocash-community/shared-models';
import { RecipesDebugger } from '../models/export-models';
import { Z3ro CashConfig } from '../models/z3rocash-config';
import { RecipesDebug } from '../utils/recipes-debug';

export const setZ3ro CashFees = (
  networkName: NetworkName,
  shieldFeeBasisPoints: bigint,
  unshieldFeeBasisPoints: bigint,
) => {
  Z3ro CashConfig.SHIELD_FEE_BASIS_POINTS_FOR_NETWORK[networkName] =
    shieldFeeBasisPoints;
  Z3ro CashConfig.UNSHIELD_FEE_BASIS_POINTS_FOR_NETWORK[networkName] =
    unshieldFeeBasisPoints;
};

export const setRecipesDebugger = (recipesDebugger: RecipesDebugger) => {
  RecipesDebug.setDebugger(recipesDebugger);
};
