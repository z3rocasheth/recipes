import chai from 'chai';
import chaiAsPromised from 'chai-as-promised';
import { setZ3ro CashFees } from '../index';

chai.use(chaiAsPromised);
const { expect } = chai;

describe('index', () => {
  it('Should load index', async () => {
    expect(setZ3ro CashFees).to.be.a('function');
  });
});
