'use strict';
const fs=require('node:fs');
const path=require('node:path');
const bcrypt=require('bcryptjs');
const {makePool,values}=require('../db');
const seed=require('./seed.json');

function demoDate(offset=0, now=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Gaza',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
  const d=new Date(Date.UTC(+parts.year,+parts.month-1,+parts.day+offset));
  return d.toISOString().slice(0,10);
}
async function initialize(pool, password=process.env.ADMIN_PASSWORD){
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(941073)');
  await client.query(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
  const existing=await client.query("SELECT id FROM admins WHERE username='admin'");
  if(!existing.rowCount){
   if(typeof password!=='string'||password.length<12||Buffer.byteLength(password)>72) throw new Error('Set a strong ADMIN_PASSWORD (12+ characters, max 72 UTF-8 bytes) before first start.');
   await client.query('INSERT INTO admins(username,password_hash) VALUES($1,$2)',['admin',await bcrypt.hash(password,12)]);
  }
  const mark=await client.query("SELECT value FROM app_meta WHERE key='seed_v1'");
  if(!mark.rowCount){
   for(const r of seed){
    const offset=Math.round((Date.parse(r.date)-Date.parse('2026-12-22'))/86400000);
    const row={...r,date:demoDate(offset-2)};
    await client.query(`INSERT INTO water_points(id,name,area,location,date,time,kind,litres,status,notes)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(id) DO NOTHING`,[row.id,...values(row)]);
   }
   await client.query("INSERT INTO app_meta(key,value) VALUES('seed_v1','done')");
  }
  await client.query('COMMIT');
 }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}
if(require.main===module){const pool=makePool();initialize(pool).then(()=>console.log('Database initialized.')).catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>pool.end());}
module.exports={initialize,demoDate};
