'use strict';
require('dotenv').config({quiet:true});
const { Pool } = require('pg');
function makePool(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is required');
  return new Pool({connectionString:url, max:5, connectionTimeoutMillis:10000, idleTimeoutMillis:30000});
}
const fields = `id,name,area,location,to_char(date,'YYYY-MM-DD') AS date,
 to_char(time,'HH24:MI') AS time,kind,litres,status,notes,updated_at AS "updatedAt"`;
function values(r) { return [r.name,r.area,r.location,r.date,r.time,r.kind,r.litres,r.status,r.notes]; }
module.exports={makePool,fields,values};
