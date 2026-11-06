import { hash, verify, type Options } from '@node-rs/argon2';

const options: Options = {
  algorithm: 2,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 4,
  outputLen: 32,
};

export const hashPassword = (password: string): Promise<string> => hash(password, options);

export const verifyPassword = ({ password, hash: digest }: { password: string; hash: string }) =>
  verify(digest, password, options);
