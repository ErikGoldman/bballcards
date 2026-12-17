/* The little of SQLite the server needs. Cloudflare D1 is behind it when deployed (d1.ts),
   and a plain SQLite file in the tests and the report (sqliteFile.ts). */
export type Param = string | number | null;
export type Row = Record<string, unknown>;
export interface Statement { sql: string; params: Param[] }

export interface Sql {
  rows(sql: string, ...params: Param[]): Promise<Row[]>;
  /* all of them take effect, or none do */
  runTogether(statements: Statement[]): Promise<void>;
}
