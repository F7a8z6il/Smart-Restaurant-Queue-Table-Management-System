import mysql from 'mysql2/promise';
declare const pool: mysql.Pool;
export declare const initDatabase: () => Promise<void>;
export declare const logError: (errorType: string, message: string, stackTrace?: string, userId?: number, endpoint?: string) => Promise<void>;
export default pool;
//# sourceMappingURL=database.d.ts.map