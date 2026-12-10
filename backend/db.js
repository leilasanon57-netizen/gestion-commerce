require('dotenv').config();
const mysql = require('mysql2/promise');

// Un "pool" garde plusieurs connexions ouvertes et les réutilise.
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true // les montants (DECIMAL) arrivent comme des nombres
});

module.exports = pool;
