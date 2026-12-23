import type postgres from "postgres";
type Sql = ReturnType<typeof postgres>;
export interface CopyOptions { replace?: boolean; photosFrom?: string; photosTo?: string }
export function copyDatabase(source: Sql, target: Sql, options: CopyOptions): Promise<{ table: string; rows: number }[]>;
