import { sqliteTable, text, integer, primaryKey, index } from 'drizzle-orm/sqlite-core';
export const exams=sqliteTable('exams',{owner:text('owner').notNull(),id:text('id').notNull(),data:text('data').notNull(),updatedAt:text('updated_at').notNull()},t=>[primaryKey({columns:[t.owner,t.id]}),index('idx_exams_owner_updated').on(t.owner,t.updatedAt)]);
export const usage=sqliteTable('generation_usage',{day:text('day').primaryKey(),attempts:integer('attempts').notNull().default(0)});
