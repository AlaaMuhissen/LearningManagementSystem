import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

// pg lets `sslmode` in the connection string override the `ssl` object below,
// and recent versions treat sslmode=require as "verify the certificate".
// Aiven's certificate is signed by Aiven's own CA, so that failed, which is
// why the server used to disable TLS checks for the whole process.
// Instead: drop sslmode from the URL and control TLS here.
const connectionString = (() => {
  try {
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.delete('sslmode');
    return url.toString();
  } catch {
    return process.env.DATABASE_URL;
  }
})();

// DATABASE_CA_CERT: the "CA certificate" from the Aiven service page (PEM text).
// On Render, paste it as an env var; literal "\n" sequences are converted back to newlines.
const caCert = process.env.DATABASE_CA_CERT?.replace(/\\n/g, '\n');

const ssl = caCert
  ? { ca: caCert, rejectUnauthorized: true }
  : { rejectUnauthorized: false };

if (!caCert) {
  console.warn(
    'DATABASE_CA_CERT is not set: the database connection is encrypted, ' +
    'but the server certificate is not verified. Set it in production.'
  );
}

const pool = new Pool({ connectionString, ssl });

pool.connect()
  .then(client => {
    console.log('Connected to PostgreSQL');
    client.release();
  })
  .catch(err => {
    console.error('Database connection error:', err.message);
  });

export default pool;
