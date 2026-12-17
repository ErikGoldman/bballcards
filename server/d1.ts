import type { Row, Sql } from './sql.ts';

export function d1Sql(db: D1Database): Sql {
  return {
    async rows(sql, ...params) { return (await db.prepare(sql).bind(...params).all<Row>()).results },
    async runTogether(statements) { await db.batch(statements.map(s => db.prepare(s.sql).bind(...s.params))) },
  };
}
