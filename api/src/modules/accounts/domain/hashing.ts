import { hash, verify } from '@node-rs/argon2';

// Passwords are stored as argon2id hashes and never as readable text (REQ-001 section 6, design T2).
// @node-rs/argon2 ships prebuilt binaries, so it needs no install script. Its default algorithm is argon2id.

export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    return await verify(stored, password);
  } catch {
    return false;
  }
}

/** A real hash of a random value, verified when the email is unknown so both failures take the same time. */
let dummy: Promise<string> | undefined;
export function dummyHash(): Promise<string> {
  dummy ??= hash(`dummy-${Math.random()}`);
  return dummy;
}
