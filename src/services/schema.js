import { notFound } from '../errors.js';
import { query } from '../db.js';

let cache = null;
let cachedAt = 0;
const CACHE_MS = 30_000;

const COLUMN_SQL = `
  SELECT table_name, column_name, data_type, is_nullable, column_default, ordinal_position
  FROM information_schema.columns
  WHERE table_schema = 'public'
  ORDER BY table_name, ordinal_position
`;

const CONSTRAINT_SQL = `
  SELECT tc.table_name, kcu.column_name, tc.constraint_type,
         ccu.table_name AS foreign_table, ccu.column_name AS foreign_column
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON kcu.constraint_catalog = tc.constraint_catalog
   AND kcu.constraint_schema = tc.constraint_schema
   AND kcu.constraint_name = tc.constraint_name
  LEFT JOIN information_schema.constraint_column_usage ccu
    ON ccu.constraint_catalog = tc.constraint_catalog
   AND ccu.constraint_schema = tc.constraint_schema
   AND ccu.constraint_name = tc.constraint_name
  WHERE tc.table_schema = 'public'
    AND tc.constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY')
  ORDER BY tc.table_name, tc.constraint_type
`;

/** Introspects public tables so generic endpoints accept only real tables/columns. */
export async function getSchema(force = false) {
  if (!force && cache && Date.now() - cachedAt < CACHE_MS) return cache;

  const [columnsResult, constraintsResult] = await Promise.all([
    query(COLUMN_SQL),
    query(CONSTRAINT_SQL)
  ]);

  const tables = new Map();
  for (const row of columnsResult.rows) {
    if (!tables.has(row.table_name)) {
      tables.set(row.table_name, {
        name: row.table_name,
        columns: new Map(),
        primaryKeys: [],
        foreignKeys: {}
      });
    }
    tables.get(row.table_name).columns.set(row.column_name, {
      name: row.column_name,
      dataType: row.data_type,
      nullable: row.is_nullable === 'YES',
      defaultValue: row.column_default,
      position: row.ordinal_position
    });
  }

  for (const row of constraintsResult.rows) {
    const table = tables.get(row.table_name);
    if (!table || !table.columns.has(row.column_name)) continue;
    if (row.constraint_type === 'PRIMARY KEY') {
      table.primaryKeys.push(row.column_name);
      table.columns.get(row.column_name).isPrimaryKey = true;
    } else if (row.foreign_table) {
      table.foreignKeys[row.column_name] = {
        table: row.foreign_table,
        column: row.foreign_column
      };
    }
  }

  cache = tables;
  cachedAt = Date.now();
  return tables;
}

export async function assertTable(name) {
  const tables = await getSchema();
  const table = tables.get(name);
  if (!table) throw notFound(`Table "${name}" does not exist`);
  return table;
}

export function assertColumn(table, name) {
  const column = table.columns.get(name);
  if (!column) throw notFound(`Column "${name}" does not exist in table "${table.name}"`);
  return column;
}

export function primaryKeyOf(table) {
  if (table.primaryKeys.length) return table.primaryKeys[0];
  if (table.columns.has('id')) return 'id';
  throw notFound(`Table "${table.name}" has no primary key`);
}

export function serializeTable(table) {
  return {
    name: table.name,
    primaryKeys: table.primaryKeys,
    columns: [...table.columns.values()].map((column) => ({
      ...column,
      foreignKey: table.foreignKeys[column.name] || null
    }))
  };
}
