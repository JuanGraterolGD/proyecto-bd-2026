const mysql = require("mysql2/promise");

const db = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "16862183Jj..",
  database: "work_order_system"
});

module.exports = db;

