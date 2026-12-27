import pool from "../src/config/database.js";

try {
    const { rows } = await pool.query(`
        SELECT
            current_database() AS database,
            current_timestamp AS connected_at,
            (SELECT extversion
             FROM pg_extension
             WHERE extname = 'vector') AS pgvector_version
    `);

    console.log("Database connected:", rows[0]);
} catch (error) {
    console.error("Database connection failed:", error.message);
    process.exitCode = 1;
} finally {
    await pool.end();
}
