import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { CREATE_TABLES_SQL, SCHEMA_VERSION } from './schema';

export const DATABASE_NAME = 'scira.db';

let dbInstance: SQLiteDatabase | null = null;
let dbInitPromise: Promise<SQLiteDatabase> | null = null;

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  // Connection settings outside migration transaction
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion > SCHEMA_VERSION) {
    throw new Error(`Database schema v${currentVersion} is newer than app supports (v${SCHEMA_VERSION})`);
  }

  if (currentVersion === SCHEMA_VERSION) {
    return;
  }

  await db.withTransactionAsync(async () => {
    if (currentVersion < 1) {
      await db.execAsync(CREATE_TABLES_SQL);
    }
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

export async function getDatabase(): Promise<SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      const db = await openDatabaseAsync(DATABASE_NAME);
      await initializeDatabase(db);
      dbInstance = db;
      return db;
    })();
  }
  return dbInitPromise;
}
