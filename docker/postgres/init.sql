-- Runs once, when the Postgres volume is created. Tables come from the migrations, not from here.
-- (Start with: npm run db:migrate, using the local DATABASE_URL.)
CREATE EXTENSION IF NOT EXISTS pgcrypto;
