-- Run once as the postgres superuser, e.g. in SQL Shell (psql):
--   \i 'D:/CorpT/ticket-workload/api/db/init.sql'
--
-- The API connects as tw_app, which is NOT a superuser and has no BYPASSRLS (CLAUDE.md hard rule 6).
-- Superusers skip row-level security, so organisation isolation would silently stop working
-- if the API connected as "postgres". CREATEDB lets Prisma create its shadow database in development.

CREATE ROLE tw_app LOGIN PASSWORD 'tw_app' NOSUPERUSER CREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE DATABASE ticket_workload OWNER tw_app;
