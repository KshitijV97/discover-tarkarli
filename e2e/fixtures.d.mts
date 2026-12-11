// Types for fixtures.mjs (plain JS so e2e/serve.mjs can import it with Node).
type Role = "admin" | "staff" | "guest";
export declare const E2E_PORT: number;
export declare const E2E_BASE_URL: string;
export declare const E2E_AUTH_SECRET: string;
export declare const E2E_CRON_SECRET: string;
export declare const E2E_ENV: Record<string, string>;
export declare const E2E_USERS: Record<"admin" | "staff" | "guest", { id: string; email: string; name: string; role: Role }>;
export declare const E2E_DB_NAME: string;
export declare const E2E_PG_PORT: number;
export declare function e2eDatabaseUrls(): { server: string; db: string };
