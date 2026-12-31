'use strict';
require('dotenv').config({quiet:true});
const express=require('express');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const helmet=require('helmet');
const session=require('express-session');
const PgStore=require('connect-pg-simple')(session);
const {rateLimit}=require('express-rate-limit');
const bcrypt=require('bcryptjs');
const {makePool,fields,values}=require('./db');
const {initialize}=require('./database/init');
const {validate}=require('./validation');

function createApp(pool,{secret=process.env.SESSION_SECRET,production=process.env.NODE_ENV==='production'}={}){
 if(typeof secret!=='string'||secret.length<32)throw new Error('SESSION_SECRET must be at least 32 characters');
 const app=express();
 if(production)app.set('trust proxy',1);
 app.disable('x-powered-by');
 app.use(helmet({contentSecurityPolicy:{directives:{'style-src':["'self'","'unsafe-inline'"],'script-src':["'self'"],'connect-src':["'self'"],'upgrade-insecure-requests':production?[]:null}},strictTransportSecurity:production?undefined:false}));
 app.use(express.json({limit:'16kb'}));
 app.use('/api',(_req,res,next)=>{res.set('Cache-Control','no-store');next()});
 app.use('/api',(req,res,next)=>{
   if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
   // Non-simple JSON requests and explicit same-origin checks prevent cross-site writes.
   if(req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'طلب غير مسموح من مصدر خارجي.'});
   const origin=req.get('origin');
   if(origin && origin!==req.protocol+'://'+req.get('host'))return res.status(403).json({error:'طلب غير مسموح من مصدر خارجي.'});
   if(!req.is('application/json'))return res.status(415).json({error:'يتطلب الطلب JSON.'});
   next();
 });
 const store=new PgStore({pool,tableName:'sessions',createTableIfMissing:false,pruneSessionInterval:900});
 app.use('/api',session({name:'wl.sid',secret,store,resave:false,saveUninitialized:false,cookie:{httpOnly:true,secure:production,sameSite:'strict',maxAge:8*60*60*1000,path:'/'}}));
 const saveSession=req=>new Promise((resolve,reject)=>req.session.save(e=>e?reject(e):resolve()));
 const regenerate=req=>new Promise((resolve,reject)=>req.session.regenerate(e=>e?reject(e):resolve()));
 const destroy=req=>new Promise((resolve,reject)=>req.session.destroy(e=>e?reject(e):resolve()));
 const limited=rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'محاولات كثيرة. حاول بعد 15 دقيقة.'}});
 async function requireAdmin(req,res,next){
  const sess=req.session;
  if(!sess.adminId)return res.status(401).json({error:'سجل الدخول أولاً.'});
  const result=await pool.query('SELECT auth_version FROM admins WHERE id=$1',[sess.adminId]);
  if(!result.rowCount||result.rows[0].auth_version!==sess.authVersion){await destroy(req);res.clearCookie('wl.sid',{path:'/'});return res.status(401).json({error:'انتهت الجلسة. سجل الدخول مجدداً.'});}
  next();
 }
 app.get('/api/health',async(_req,res)=>{
  try{await pool.query('SELECT 1');res.json({status:'ok',database:'connected'});}
  catch{res.status(503).json({status:'unavailable'});}
 });
 app.get('/api/me',requireAdmin,(_req,res)=>res.json({authenticated:true,username:'admin'}));
 app.post('/api/login',limited,async(req,res)=>{
  const {password}=req.body||{};
  if(typeof password!=='string'||Buffer.byteLength(password)>72)return res.status(401).json({error:'كلمة المرور غير صحيحة.'});
  const result=await pool.query("SELECT id,password_hash,auth_version FROM admins WHERE username='admin'");
  const admin=result.rows[0];
  if(!admin||!await bcrypt.compare(password,admin.password_hash))return res.status(401).json({error:'كلمة المرور غير صحيحة.'});
  await regenerate(req);req.session.adminId=admin.id;req.session.authVersion=admin.auth_version;await saveSession(req);
  res.json({authenticated:true,username:'admin'});
 });
 app.post('/api/logout',async(req,res)=>{await destroy(req);res.clearCookie('wl.sid',{path:'/'});res.json({ok:true});});
 app.post('/api/change-password',requireAdmin,limited,async(req,res)=>{
  const {current,newPassword,confirmation}=req.body||{};
  if(typeof current!=='string'||Buffer.byteLength(current)>72||typeof newPassword!=='string'||newPassword.length<12||Buffer.byteLength(newPassword)>72||newPassword!==confirmation||newPassword===current)return res.status(400).json({error:'اختر كلمة مختلفة من 12 حرفاً على الأقل وأكّدها بشكل صحيح.'});
  const r=await pool.query('SELECT password_hash FROM admins WHERE id=$1',[req.session.adminId]);
  if(!r.rowCount||!await bcrypt.compare(current,r.rows[0].password_hash))return res.status(400).json({error:'كلمة المرور الحالية غير صحيحة.'});
  const result=await pool.query('UPDATE admins SET password_hash=$1,auth_version=auth_version+1 WHERE id=$2 AND password_hash=$3 RETURNING auth_version',[await bcrypt.hash(newPassword,12),req.session.adminId,r.rows[0].password_hash]);
  if(!result.rowCount)return res.status(409).json({error:'تغيرت كلمة المرور. حاول مجدداً.'});
  const id=req.session.adminId;await regenerate(req);req.session.adminId=id;req.session.authVersion=result.rows[0].auth_version;await saveSession(req);res.json({ok:true});
 });
 app.get('/api/points',async(_req,res)=>{
  const result=await pool.query('SELECT '+fields+' FROM water_points ORDER BY date DESC,time,id');
  res.json({items:result.rows,retrievedAt:new Date().toISOString()});
 });
 app.post('/api/points',requireAdmin,async(req,res)=>{
  const row=validate(req.body);if(!row)return res.status(400).json({error:'تحقق من الحقول والقيم المطلوبة.'});
  const result=await pool.query(`INSERT INTO water_points(id,name,area,location,date,time,kind,litres,status,notes)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${fields}`,['WL-'+randomUUID(),...values(row)]);
  res.status(201).json(result.rows[0]);
 });
 app.put('/api/points/:id',requireAdmin,async(req,res)=>{
  const row=validate(req.body);if(!row)return res.status(400).json({error:'تحقق من الحقول والقيم المطلوبة.'});
  const result=await pool.query(`UPDATE water_points SET name=$1,area=$2,location=$3,date=$4,time=$5,kind=$6,litres=$7,status=$8,notes=$9,updated_at=NOW() WHERE id=$10 RETURNING ${fields}`,[...values(row),req.params.id]);
  if(!result.rowCount)return res.status(404).json({error:'السجل غير موجود.'});res.json(result.rows[0]);
 });
 app.delete('/api/points/:id',requireAdmin,async(req,res)=>{
  const result=await pool.query('DELETE FROM water_points WHERE id=$1 RETURNING id',[req.params.id]);
  if(!result.rowCount)return res.status(404).json({error:'السجل غير موجود.'});res.json(result.rows[0]);
 });
 app.use('/api',(_req,res)=>res.status(404).json({error:'المسار غير موجود.'}));
 app.use(express.static(path.join(__dirname,'public'),{maxAge:'5m',setHeaders:(res,file)=>{if(file.endsWith('sw.js'))res.set('Cache-Control','no-cache')}}));
 app.use((err,_req,res,_next)=>{
  if(err.status===400||err.status===413)return res.status(err.status).json({error:'الطلب غير صالح أو كبير جداً.'});
  console.error('Request failed:',err.code||err.name||'Error');res.status(500).json({error:'تعذر الاتصال بالخدمة. حاول مجدداً.'});
 });
 app.locals.closeStore=()=>store.close();
 return app;
}
async function start(){
 const pool=makePool();pool.on('error',err=>console.error('Database pool error:',err.code||err.name));
 try{
  await initialize(pool);
  const app=createApp(pool);
  const server=app.listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('WaterLink listening'));
  const stop=()=>{server.close(async()=>{app.locals.closeStore();await pool.end();process.exit(0)});};
  process.on('SIGTERM',stop);process.on('SIGINT',stop);
 }catch(err){await pool.end();throw err}
}
if(require.main===module)start().catch(err=>{console.error('Startup:',err.message);process.exitCode=1});
module.exports={createApp};
