require('dotenv').config();
const mysql = require('mysql2/promise');

// Un "pool" garde plusieurs connexions ouvertes et les réutilise.
const options = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true // les montants (DECIMAL) arrivent comme des nombres
};

// Une base hébergée sur Internet exige une connexion chiffrée (TLS).
// En local (WampServer), DB_SSL n'existe pas dans .env et rien ne change.
if (process.env.DB_SSL === 'true') {
  options.ssl = { minVersion: 'TLSv1.2' };
}

const pool = mysql.createPool(options);

module.exports = pool;
