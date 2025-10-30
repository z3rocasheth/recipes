import chai from 'chai';
import chaiAsPromised from 'chai-as-promised';
import { setZ3ro CashFees } from '../init';
import { Z3ro CashConfig } from '../../models/z3rocash-config';
import { NetworkName } from '@z3rocash-community/shared-models';

chai.use(chaiAsPromised);
const { expect } = chai;

describe('init', () => {
  it('Should run init script', async () => {
    setZ3ro CashFees(NetworkName.Arbitrum, 35n, 40n);
    expect(
      Z3ro CashConfig.SHIELD_FEE_BASIS_POINTS_FOR_NETWORK[NetworkName.Arbitrum],
    ).to.equal(35n);
    expect(
      Z3ro CashConfig.UNSHIELD_FEE_BASIS_POINTS_FOR_NETWORK[NetworkName.Arbitrum],
    ).to.equal(40n);
  });
});
