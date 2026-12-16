'use strict';
// Manual admin correspondence only. Automated order messages remain in email.js.
const { randomUUID } = require('node:crypto');
const PAGE = 20;
const MAX_SOURCE = 2 * 1024 * 1024;
const MAX_TEXT = 100000;
const META = { uid:true, flags:true, envelope:true, internalDate:true, size:true };
const controls = /[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/u;
class MailError extends Error {
  constructor(status, message) { super(message); this.status=status; }
}
function requireInput(ok, message='Invalid mail request.') {
  if (!ok) throw new MailError(400,message);
}
function plain(s, max=500) {
  return String(s || '').replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/gu,' ').slice(0,max);
}
// Accept a single plain address, never a display name, group or header list.
function addressOK(addr) {
  if (typeof addr!=='string' || addr.length>254 || controls.test(addr)) return false;
  const pieces=addr.split('@');
  if (pieces.length!==2) return false;
  const [local,host]=pieces;
  return local.length<=64 && /^[a-z0-9_+!#$%&'*=?^{}|~.-]+$/i.test(local)
    && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..')
    && host.includes('.') && host.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part));
}
function messageInput(data) {
  const {to,subject,text,replyId}=data||{};
  requireInput(addressOK(to),'Enter a single email address.');
  requireInput(typeof subject==='string' && subject.trim() && subject.length<=160 && !controls.test(subject),
    'Use a one-line subject of up to 160 characters.');
  requireInput(typeof text==='string' && text.trim() && text.length<=10000 && !text.includes('\0'),
    'Enter a message of up to 10,000 characters.');
  if (replyId!=null) checkId(replyId);
  return {to,subject:subject.trim(),text:text.trim(),replyId:replyId||null};
}
function checkId(id) {
  requireInput(typeof id==='string' && /^[1-9]\d{0,9}-[1-9]\d{0,9}$/.test(id) && id.split('-').every(x=>Number(x)<=4294967295));
}
function uidFor(box,id) {
  checkId(id);
  const [stamp,uid]=id.split('-');
  if (String(box.uidValidity)!==stamp) throw new MailError(409,'The folder changed. Refresh and open the message again.');
  return uid;
}
function display(addresses) {
  return (addresses||[]).slice(0,8).map(a=>{
    const name=plain(a.name,100),addr=plain(a.address,254);
    return name ? name+' <'+addr+'>' : addr;
  }).join(', ');
}
function summary(m,box) {
  const e=m.envelope||{},dt=new Date(m.internalDate||e.date||0);
  const sendTo=e.replyTo?.length ? e.replyTo : e.from;
  const recipient=sendTo?.length===1 ? sendTo[0].address : '';
  return {
    id:String(box.uidValidity)+'-'+m.uid, subject:plain(e.subject)||'(No subject)',
    from:display(e.from), to:display(e.to), replyTo:addressOK(recipient)?recipient:'',
    date:Number.isFinite(dt.getTime()) && dt.getTime()>0 ? dt.toISOString() : null,
    unread:!m.flags?.has('\\Seen')
  };
}
function loadSettings(env=process.env) {
  return {
    address:(env.MAILBOX_ADDRESS||'').trim(),password:env.MAILBOX_PASSWORD||'',
    imapHost:'imap.secureserver.net',imapPort:993,smtpHost:'smtpout.secureserver.net',smtpPort:465,
    sentFolder:env.MAILBOX_SENT_FOLDER||'',saveSent:env.MAILBOX_AUTO_FILES_SENT!=='true'
  };
}
function createMailbox(cfg=loadSettings()) {
  const {address,password,imapHost,imapPort,smtpHost,smtpPort,sentFolder,saveSent=true}=cfg;
  const configured=addressOK(address) && !!password;
  const auth={user:address,pass:password};
  const tls={rejectUnauthorized:true,minVersion:'TLSv1.2'};
  const status=()=>({configured,address:addressOK(address)?address:'',canSend:configured,canRead:configured});
  function ready() {
    if (!configured) throw new MailError(503,'Set MAILBOX_ADDRESS and MAILBOX_PASSWORD on the server first.');
  }
  async function session(fn) {
    ready();
    const { ImapFlow } = require('imapflow');
    const c=new ImapFlow({
      host:imapHost,port:imapPort,secure:true,auth,tls,logger:false,disableAutoIdle:true,
      disableCompression:true,connectionTimeout:12000,greetingTimeout:10000,socketTimeout:20000,
      maxLiteralSize:MAX_SOURCE+65536,maxResponseSize:4*1024*1024,maxResponseTokens:50000
    });
    c.on('error',()=>c.close());
    const timer=setTimeout(()=>c.close(),35000);
    try {
      await c.connect();
      return await fn(c);
    } catch(e) {
      if(e instanceof MailError) throw e;
      throw new MailError(502,e.authenticationFailed?'GoDaddy rejected the mailbox login. Check the mailbox password and IMAP access.':'Could not read GoDaddy Webmail. Check IMAP access and refresh.');
    } finally {
      clearTimeout(timer);
      c.close();
    }
  }
  async function pathFor(c,folder) {
    if(folder==='inbox') return 'INBOX';
    requireInput(folder==='sent');
    if(sentFolder) return sentFolder;
    const folders=await c.list();
    const sent=folders.find(f=>f.specialUse==='\\Sent') ||
      folders.find(f=>/^(sent|sent items|sent mail|sent messages)$/i.test(f.name));
    if(!sent) throw new MailError(503,'Sent folder not found. Set MAILBOX_SENT_FOLDER to the folder name in Webmail.');
    return sent.path;
  }
  async function opened(folder,fn,write=false) {
    return session(async c=>{
      const path=await pathFor(c,folder);
      const box=await c.mailboxOpen(path,{readOnly:!write});
      return fn(c,box);
    });
  }
  async function list({folder,page=1,q=''}) {
    requireInput(Number.isSafeInteger(page)&&page>0&&page<=1000000);
    requireInput(typeof q==='string' && q.length<=100 && !controls.test(q),'Use up to 100 characters for search.');
    return opened(folder, async(c,box)=>{
      let total=box.exists,range,uid=false;
      if (q.trim()) {
        const term=q.trim();
        const found=await c.search({or:[{subject:term},{from:term},{to:term}]},{uid:true});
        if (!Array.isArray(found)) throw new MailError(502,'Search failed. Please try again.');
        found.sort((a,b)=>b-a);total=found.length;
        range=found.slice((page-1)*PAGE,page*PAGE).join(',');uid=true;
      } else {
        const last=total-(page-1)*PAGE;
        if(last>0) range=Math.max(1,last-PAGE+1)+':'+last;
      }
      const rows=range ? await c.fetchAll(range,META,{uid}) : [];
      return {items:rows.sort((a,b)=>b.uid-a.uid).map(m=>summary(m,box)),total,page,pageSize:PAGE};
    });
  }
  async function one(c,box,id,body=false) {
    const uid=uidFor(box,id);
    const query=body?{...META,source:{start:0,maxLength:MAX_SOURCE}}:META;
    const m=await c.fetchOne(uid,query,{uid:true});
    if(!m || String(m.uid)!==uid) throw new MailError(404,'Message no longer available. Refresh this folder.');
    return m;
  }
  async function get({folder,id}) {
    checkId(id);
    return opened(folder,async(c,box)=>{
      const m=await one(c,box,id,true);
      if (!m.source) throw new MailError(502,'This message has no readable source. Open it in Webmail.');
      const { simpleParser } = require('mailparser');
      const parsed=await simpleParser(m.source,{skipImageLinks:true,skipTextToHtml:true,
        skipTextLinks:true,maxHtmlLengthToParse:524288,maxHeadSize:131072});
      const text=parsed.text||'';
      return {...summary(m,box),text:text.slice(0,MAX_TEXT),
        truncated:m.size>m.source.length || text.length>MAX_TEXT || !!parsed.textConversionError,
        attachments:(parsed.attachments||[]).slice(0,50).map(a=>plain(a.filename,170)||'Attachment')};
    });
  }
  async function read({folder,id,unread}) {
    checkId(id);
    requireInput(typeof unread==='boolean');
    return opened(folder,async(c,box)=>{
      const uid=uidFor(box,id);
      const method=unread?'messageFlagsRemove':'messageFlagsAdd';
      if (!await c[method](uid,['\\Seen'],{uid:true})) throw new MailError(502,'Could not update read status.');
      return {ok:true};
    },true);
  }
  function transport() {
    const nodemailer = require('nodemailer');
    return nodemailer.createTransport({host:smtpHost,port:smtpPort,secure:true,tls,auth,
      connectionTimeout:12000,greetingTimeout:12000,socketTimeout:20000,disableFileAccess:true,disableUrlAccess:true});
  }
  // Used by the server installer only. Does not fetch messages, change flags or send mail.
  async function verify() {
    await opened('inbox',async()=>true);
    await opened('sent',async()=>true);
    const smtp=transport();
    try { await smtp.verify(); }
    catch { throw new MailError(502,'SMTP sign-in failed. Check GoDaddy SMTP access and outbound port 465.'); }
    finally { smtp.close(); }
  }
  async function send(data) {
    ready();
    const {to,subject,text,replyId}=messageInput(data);
    let thread={};
    if(replyId) {
      const parent=await opened('inbox',async(c,box)=>{
        const item=await one(c,box,replyId);
        requireInput(summary(item,box).replyTo===to,'Reply recipient changed. Reopen the email.');
        return item;
      });
      const mid=parent.envelope?.messageId;
      if (typeof mid==='string' && /^<[^<>\s\x00-\x1f\x7f]{1,240}>$/.test(mid)) thread={inReplyTo:mid,references:[mid]};
    }
    const messageId='<'+randomUUID()+'@'+address.split('@')[1]+'>';
    const nodemailer = require('nodemailer');
    const composer=nodemailer.createTransport({streamTransport:true,buffer:true,newline:'windows',disableFileAccess:true,disableUrlAccess:true});
    const {message}=await composer.sendMail({from:{name:'SNERA',address},to:{address:to},subject,text,messageId,...thread});
    const smtp=transport();
    try {
      const info=await smtp.sendMail({envelope:{from:address,to:[to]},raw:message});
      if (!info.accepted?.length) throw new Error('Rejected');
    } catch (e) {
      if(e.code==='EAUTH') throw new MailError(502,'GoDaddy rejected the SMTP login. Check mailbox credentials.');
      if(e.responseCode>=400) throw new MailError(502,'GoDaddy rejected the message. Check the recipient and sending limits.');
      throw Object.assign(new MailError(502,'SMTP did not confirm sending. Check Webmail or provider logs before retrying.'),{uncertain:true});
    } finally {smtp.close();}
    // Once SMTP accepts, a filing problem must never be reported as a send failure.
    if(!saveSent) return {ok:true,saved:false,warning:'Accepted by SMTP. Check Webmail for the provider’s Sent copy.'};
    try {
      await session(async c=>{
        const path=await pathFor(c,'sent');
        await c.mailboxOpen(path,{readOnly:true});
        const exists=await c.search({header:{'message-id':messageId}},{uid:true});
        if(!Array.isArray(exists)) throw new Error('Could not check Sent');
        if(!exists.length && !await c.append(path,message,['\\Seen'],new Date())) throw new Error('Could not save');
      });
      return {ok:true,saved:true};
    } catch {
      return {ok:true,saved:false,warning:'GoDaddy accepted the email, but the Sent copy could not be confirmed. Do not resend.'};
    }
  }
  return {status,list,get,read,send,verify};
}
module.exports={createMailbox,loadSettings,MailError,messageInput,requireInput,checkId};
