import { getRandomBytes } from '@z3rocash-community/wallet';

export const getRandomShieldPrivateKey = () => {
  return getRandomBytes(32);
};
