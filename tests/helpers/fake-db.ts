/** Minimal in-memory stand-in for the Prisma calls used by the attendance services. */
type Row = Record<string, unknown>;

function comparable(value: unknown): unknown {
  return value instanceof Date ? value.getTime() : value;
}

function matches(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, expected]) => {
    if (expected === undefined) return true;
    if (key === "OR") return (expected as Row[]).some((clause) => matches(row, clause));
    if (key === "AND") return (expected as Row[]).every((clause) => matches(row, clause));
    const actual = comparable(row[key]);
    if (expected === null) return actual === null || actual === undefined;
    if (typeof expected !== "object" || expected instanceof Date) return actual === comparable(expected);
    return Object.entries(expected as Row).every(([operator, operand]) => {
      if (operator === "in") return (operand as unknown[]).includes(actual);
      const limit = comparable(operand) as number;
      if (operator === "gte") return (actual as number) >= limit;
      if (operator === "lte") return (actual as number) <= limit;
      throw new Error(`Unsupported filter: ${key}.${operator}`);
    });
  });
}

export interface FakeData {
  users: Row[];
  branches: Row[];
  employees: Row[];
  records: Row[];
  corrections: Row[];
}

export function fakeDb(data: FakeData) {
  const withRelations = (row: Row): Row => ({
    ...row,
    branch: data.branches.find((b) => b.id === row.branchId),
  });
  const locks = new Map<string, Promise<void>>();
  const table = (rows: Row[]) => ({
    findMany: async (args: { where?: Row } = {}) => rows.filter((r) => matches(r, args.where)).map(withRelations),
    findFirst: async (args: { where?: Row } = {}) => {
      const found = rows.find((r) => matches(r, args.where));
      return found ? withRelations(found) : null;
    },
    findUnique: async (args: { where: Row }) => {
      const found = rows.find((r) => matches(r, args.where));
      return found ? withRelations(found) : null;
    },
    create: async (args: { data: Row }) => {
      const created = { id: BigInt(1000 + rows.length), createdAt: new Date(), annulledAt: null, ...args.data };
      rows.push(created);
      return withRelations(created);
    },
    update: async (args: { where: Row; data: Row }) => {
      const found = rows.find((r) => matches(r, args.where));
      if (!found) throw new Error("Row not found");
      Object.assign(found, args.data);
      return withRelations(found);
    },
  });
  const db = {
    user: table(data.users),
    branch: table(data.branches),
    employee: table(data.employees),
    attendanceRecord: table(data.records),
    attendanceCorrection: table(data.corrections),
    // Transactions run concurrently, like in PostgreSQL. Only an advisory lock
    // ($executeRaw) serializes them, and it is held until the transaction ends.
    $transaction: async <T>(work: (tx: unknown) => Promise<T>): Promise<T> => {
      const releases: (() => void)[] = [];
      const tx = {
        ...db,
        $executeRaw: async (query: TemplateStringsArray, ...values: unknown[]) => {
          if (!query.join("?").includes("pg_advisory_xact_lock")) {
            throw new Error("Unsupported raw query");
          }
          const key = String(values[0]);
          const previous = locks.get(key) ?? Promise.resolve();
          let release = () => {};
          const held = new Promise<void>((resolve) => (release = resolve));
          locks.set(key, previous.then(() => held));
          await previous;
          releases.push(release);
          return 1;
        },
      };
      try {
        return await work(tx);
      } finally {
        releases.forEach((release) => release());
      }
    },
  };
  return db;
}
