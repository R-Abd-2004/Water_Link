'use strict';
const AREAS=['Khan Younis','Deir al-Balah','Al Bureij','Al Nuseirat'];
const STATUSES=['Scheduled','Available','Completed','Delayed','Cancelled'];
const KINDS=['Water truck','Water tank'];
function dateValid(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value&&value>='2000-01-01'&&value<='2100-12-31';
}
function validate(r){
 if(!r||typeof r!=='object'||Array.isArray(r))return null;
 const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=max;
 if(!text(r.name,80)||!text(r.location,80)||!AREAS.includes(r.area)||!STATUSES.includes(r.status)||!KINDS.includes(r.kind)||!Number.isInteger(r.litres)||r.litres<1||r.litres>100000||!dateValid(r.date)||typeof r.time!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time)||typeof (r.notes??'')!=='string'||(r.notes??'').length>180)return null;
 return {name:r.name.trim(),area:r.area,location:r.location.trim(),date:r.date,time:r.time,kind:r.kind,litres:r.litres,status:r.status,notes:(r.notes??'').trim()};
}
module.exports={validate};
