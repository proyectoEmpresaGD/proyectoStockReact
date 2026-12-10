import { attachPoolErrorHandler } from "./postgresResilience.js";
// server/db/pool.js
import pg from "pg";
import "dotenv/config";
import { postgresConnectionOptions } from "./connectionSecurity.js";

const { Pool } = pg;

let pool;

if (!process.env.DATABASE_URL) {
    console.warn("⚠️ DATABASE_URL no definida. La app arrancará pero la DB fallará.");
    pool = {
        async query() {
            throw new Error("DATABASE_URL no definida en Vercel (Env Variables).");
        },
        async connect() {
            throw new Error("DATABASE_URL no definida en Vercel (Env Variables).");
        },
        async end() { },
    };
} else {
    pool = new Pool({
        ...postgresConnectionOptions(process.env.DATABASE_URL, {
            production: process.env.NODE_ENV === "production",
        }),
        max: 12,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
    });
    attachPoolErrorHandler(pool, "principal");
}

export default pool;
