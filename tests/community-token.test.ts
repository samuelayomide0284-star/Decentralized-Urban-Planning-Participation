import { describe, it, expect, beforeEach } from "vitest";

interface MockContract {
  admin: string;
  minter: string;
  paused: boolean;
  totalSupply: bigint;
  balances: Map<string, bigint>;
  staked: Map<string, bigint>;
  stakeLockTimes: Map<string, bigint>;
  lastEventId: bigint;
  events: Map<bigint, { eventType: string; initiator: string; amount: bigint; recipient: string | null; timestamp: bigint }>;
  MAX_SUPPLY: bigint;
  STAKE_LOCK_DURATION: bigint;

  isAdmin(caller: string): boolean;
  isMinter(caller: string): boolean;
  setPaused(caller: string, pause: boolean): { value: boolean } | { error: number };
  transferAdmin(caller: string, newAdmin: string): { value: boolean } | { error: number };
  transferMinter(caller: string, newMinter: string): { value: boolean } | { error: number };
  setStakeLockDuration(caller: string, duration: bigint): { value: boolean } | { error: number };
  mint(caller: string, recipient: string, amount: bigint): { value: boolean } | { error: number };
  batchMint(caller: string, recipients: Array<{ recipient: string; amount: bigint }>): { value: bigint } | { error: number };
  transfer(caller: string, recipient: string, amount: bigint): { value: boolean } | { error: number };
  burn(caller: string, amount: bigint): { value: boolean } | { error: number };
  stake(caller: string, amount: bigint): { value: boolean } | { error: number };
  unstake(caller: string, amount: bigint): { value: boolean } | { error: number };
}

const mockContract: MockContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  minter: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  paused: false,
  totalSupply: 0n,
  balances: new Map(),
  staked: new Map(),
  stakeLockTimes: new Map(),
  lastEventId: 0n,
  events: new Map(),
  MAX_SUPPLY: 1_000_000_000n,
  STAKE_LOCK_DURATION: 1440n,

  isAdmin(caller: string) {
    return caller === this.admin;
  },

  isMinter(caller: string) {
    return caller === this.minter;
  },

  setPaused(caller: string, pause: boolean) {
    if (!this.isAdmin(caller)) return { error: 100 };
    this.paused = pause;
    this.events.set(this.lastEventId + 1n, { eventType: pause ? "pause" : "unpause", initiator: caller, amount: 0n, recipient: null, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: pause };
  },

  transferAdmin(caller: string, newAdmin: string) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (newAdmin === "SP000000000000000000002Q6VF78") return { error: 105 };
    this.admin = newAdmin;
    this.events.set(this.lastEventId + 1n, { eventType: "transfer-admin", initiator: caller, amount: 0n, recipient: newAdmin, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: true };
  },

  transferMinter(caller: string, newMinter: string) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (newMinter === "SP000000000000000000002Q6VF78") return { error: 105 };
    this.minter = newMinter;
    this.events.set(this.lastEventId + 1n, { eventType: "transfer-minter", initiator: caller, amount: 0n, recipient: newMinter, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: true };
  },

  setStakeLockDuration(caller: string, duration: bigint) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (duration <= 0n) return { error: 106 };
    this.STAKE_LOCK_DURATION = duration;
    this.events.set(this.lastEventId + 1n, { eventType: "set-stake-lock", initiator: caller, amount: duration, recipient: null, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: true };
  },

  mint(caller: string, recipient: string, amount: bigint) {
    if (!this.isMinter(caller)) return { error: 100 };
    if (amount <= 0n) return { error: 106 };
    if (recipient === "SP000000000000000000002Q6VF78") return { error: 105 };
    if (this.totalSupply + amount > this.MAX_SUPPLY) return { error: 103 };
    this.balances.set(recipient, (this.balances.get(recipient) || 0n) + amount);
    this.totalSupply += amount;
    this.events.set(this.lastEventId + 1n, { eventType: "mint", initiator: caller, amount, recipient, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: true };
  },

  batchMint(caller: string, recipients: Array<{ recipient: string; amount: bigint }>) {
    if (!this.isMinter(caller)) return { error: 100 };
    if (recipients.length === 0) return { error: 108 };
    let count = 0n;
    for (const { recipient, amount } of recipients) {
      if (amount <= 0n) return { error: 106 };
      if (recipient === "SP000000000000000000002Q6VF78") return { error: 105 };
      if (this.totalSupply + amount > this.MAX_SUPPLY) return { error: 103 };
      this.balances.set(recipient, (this.balances.get(recipient) || 0n) + amount);
      this.totalSupply += amount;
      this.events.set(this.lastEventId + 1n, { eventType: "batch-mint", initiator: caller, amount, recipient, timestamp: 100n });
      this.lastEventId += 1n;
      count += 1n;
    }
    return { value: count };
  },

  transfer(caller: string, recipient: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    if (recipient === "SP000000000000000000002Q6VF78") return { error: 105 };
    const bal = this.balances.get(caller) || 0n;
    if (bal < amount) return { error: 101 };
    this.balances.set(caller, bal - amount);
    this.balances.set(recipient, (this.balances.get(recipient) || 0n) + amount);
    this.events.set(this.lastEventId + 1n, { eventType: "transfer", initiator: caller, amount, recipient, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: true };
  },

  burn(caller: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    const bal = this.balances.get(caller) || 0n;
    if (bal < amount) return { error: 101 };
    this.balances.set(caller, bal - amount);
    this.totalSupply -= amount;
    this.events.set(this.lastEventId + 1n, { eventType: "burn", initiator: caller, amount, recipient: null, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: true };
  },

  stake(caller: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    const bal = this.balances.get(caller) || 0n;
    if (bal < amount) return { error: 101 };
    this.balances.set(caller, bal - amount);
    this.staked.set(caller, (this.staked.get(caller) || 0n) + amount);
    this.stakeLockTimes.set(caller, 100n + this.STAKE_LOCK_DURATION);
    this.events.set(this.lastEventId + 1n, { eventType: "stake", initiator: caller, amount, recipient: null, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: true };
  },

  unstake(caller: string, amount: bigint) {
    if (this.paused) return { error: 104 };
    if (amount <= 0n) return { error: 106 };
    const stakeBal = this.staked.get(caller) || 0n;
    if (stakeBal < amount) return { error: 102 };
    const lockTime = this.stakeLockTimes.get(caller) || 0n;
    if (100n < lockTime) return { error: 107 };
    this.staked.set(caller, stakeBal - amount);
    this.balances.set(caller, (this.balances.get(caller) || 0n) + amount);
    if (stakeBal === amount) this.stakeLockTimes.delete(caller);
    this.events.set(this.lastEventId + 1n, { eventType: "unstake", initiator: caller, amount, recipient: null, timestamp: 100n });
    this.lastEventId += 1n;
    return { value: true };
  },
};

describe("Community Token Contract", () => {
  beforeEach(() => {
    mockContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockContract.minter = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockContract.paused = false;
    mockContract.totalSupply = 0n;
    mockContract.balances = new Map();
    mockContract.staked = new Map();
    mockContract.stakeLockTimes = new Map();
    mockContract.lastEventId = 0n;
    mockContract.events = new Map();
  });

  it("should allow admin to pause contract", () => {
    const result = mockContract.setPaused(mockContract.admin, true);
    expect(result).toEqual({ value: true });
    expect(mockContract.paused).toBe(true);
    expect(mockContract.events.get(1n)).toEqual({
      eventType: "pause",
      initiator: mockContract.admin,
      amount: 0n,
      recipient: null,
      timestamp: 100n,
    });
  });

  it("should prevent non-admin from pausing", () => {
    const result = mockContract.setPaused("ST2CY5...", true);
    expect(result).toEqual({ error: 100 });
  });

  it("should transfer admin rights", () => {
    const result = mockContract.transferAdmin(mockContract.admin, "ST2CY5...");
    expect(result).toEqual({ value: true });
    expect(mockContract.admin).toBe("ST2CY5...");
  });

  it("should transfer minter rights", () => {
    const result = mockContract.transferMinter(mockContract.admin, "ST2CY5...");
    expect(result).toEqual({ value: true });
    expect(mockContract.minter).toBe("ST2CY5...");
  });

  it("should mint tokens", () => {
    const result = mockContract.mint(mockContract.minter, "ST2CY5...", 1000n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5...")).toBe(1000n);
    expect(mockContract.totalSupply).toBe(1000n);
    expect(mockContract.events.get(1n)?.eventType).toBe("mint");
  });

  it("should batch mint tokens", () => {
    const recipients = [
      { recipient: "ST2CY5...", amount: 1000n },
      { recipient: "ST3NB...", amount: 500n },
    ];
    const result = mockContract.batchMint(mockContract.minter, recipients);
    expect(result).toEqual({ value: 2n });
    expect(mockContract.balances.get("ST2CY5...")).toBe(1000n);
    expect(mockContract.balances.get("ST3NB...")).toBe(500n);
    expect(mockContract.totalSupply).toBe(1500n);
    expect(mockContract.events.get(2n)?.eventType).toBe("batch-mint");
  });

  it("should prevent minting over max supply", () => {
    const result = mockContract.mint(mockContract.minter, "ST2CY5...", 2_000_000_000n);
    expect(result).toEqual({ error: 103 });
  });

  it("should transfer tokens", () => {
    mockContract.mint(mockContract.minter, "ST2CY5...", 1000n);
    const result = mockContract.transfer("ST2CY5...", "ST3NB...", 400n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5...")).toBe(600n);
    expect(mockContract.balances.get("ST3NB...")).toBe(400n);
  });

  it("should burn tokens", () => {
    mockContract.mint(mockContract.minter, "ST2CY5...", 1000n);
    const result = mockContract.burn("ST2CY5...", 400n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5...")).toBe(600n);
    expect(mockContract.totalSupply).toBe(600n);
  });

  it("should stake tokens", () => {
    mockContract.mint(mockContract.minter, "ST2CY5...", 1000n);
    const result = mockContract.stake("ST2CY5...", 400n);
    expect(result).toEqual({ value: true });
    expect(mockContract.balances.get("ST2CY5...")).toBe(600n);
    expect(mockContract.staked.get("ST2CY5...")).toBe(400n);
    expect(mockContract.stakeLockTimes.get("ST2CY5...")).toBe(1540n);
  });

  it("should unstake tokens after lock period", () => {
    mockContract.mint(mockContract.minter, "ST2CY5...", 1000n);
    mockContract.stake("ST2CY5...", 400n);
    mockContract.stakeLockTimes.set("ST2CY5...", 0n); // Simulate lock period passed
    const result = mockContract.unstake("ST2CY5...", 200n);
    expect(result).toEqual({ value: true });
    expect(mockContract.staked.get("ST2CY5...")).toBe(200n);
    expect(mockContract.balances.get("ST2CY5...")).toBe(800n);
  });

  it("should prevent unstaking before lock period", () => {
    mockContract.mint(mockContract.minter, "ST2CY5...", 1000n);
    mockContract.stake("ST2CY5...", 400n);
    const result = mockContract.unstake("ST2CY5...", 200n);
    expect(result).toEqual({ error: 107 });
  });

  it("should prevent operations when paused", () => {
    mockContract.setPaused(mockContract.admin, true);
    expect(mockContract.transfer("ST2CY5...", "ST3NB...", 10n)).toEqual({ error: 104 });
    expect(mockContract.burn("ST2CY5...", 10n)).toEqual({ error: 104 });
    expect(mockContract.stake("ST2CY5...", 10n)).toEqual({ error: 104 });
    expect(mockContract.unstake("ST2CY5...", 10n)).toEqual({ error: 104 });
  });

  it("should prevent zero amount operations", () => {
    expect(mockContract.mint(mockContract.minter, "ST2CY5...", 0n)).toEqual({ error: 106 });
    expect(mockContract.transfer("ST2CY5...", "ST3NB...", 0n)).toEqual({ error: 106 });
    expect(mockContract.burn("ST2CY5...", 0n)).toEqual({ error: 106 });
    expect(mockContract.stake("ST2CY5...", 0n)).toEqual({ error: 106 });
    expect(mockContract.unstake("ST2CY5...", 0n)).toEqual({ error: 106 });
  });
});