'use strict';

// Exercise the real IMAP, SMTP and MIME clients over TLS. No provider credentials,
// external connections, app database, web server, or live mail are needed.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tls = require('node:tls');

const account = 'contact@snera.in';
const customer = 'ava@example.test';
const original = '<first-message@example.test>';
const date = 'Wed, 16 Dec 2026 11:00:00 +0000';
const headers = [
  'From: Ava <' + customer + '>', 'To: ' + account, 'Date: ' + date,
  'Subject: Sizing', 'Message-ID: ' + original, 'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="snera-fixture"', '', '',
].join('\r\n');
const letter = headers + [
  '--snera-fixture', 'Content-Type: text/plain; charset=utf-8', '',
  'Which size will fit?', '--snera-fixture', 'Content-Type: text/plain',
  'Content-Disposition: attachment; filename="measurements.txt"', '',
  '123', '--snera-fixture--', '',
].join('\r\n');
const sender = '(("Ava" NIL "ava" "example.test"))';
const envelope = '("' + date + '" "Sizing" ' + sender + ' ' + sender + ' ' + sender
  + ' ((NIL NIL "contact" "snera.in")) NIL NIL NIL "' + original + '")';
const store = '(("SNERA" NIL "contact" "snera.in"))';
const replyEnvelope = '("' + date + '" "Re: Sizing" ' + store + ' ' + store + ' ' + store
  + ' ' + sender + ' NIL NIL "' + original + '" "<reply@snera.in>")';

function imap(socket, state) {
  let pending = '', literal = null, login = false, sentFolder = false;
  const write = s => socket.write(s + '\r\n');
  write('* OK local IMAP');
  socket.setEncoding('latin1').on('data', data => {
    pending += data;
    while (pending.includes('\r\n')) {
      if (literal) {
        if (pending.length < literal.size + 2) return;
        state.sent.push(Buffer.from(pending.slice(0, literal.size), 'latin1'));
        pending = pending.slice(literal.size + 2);
        write(literal.tag + ' OK [APPENDUID 35 ' + state.sent.length + '] appended');
        literal = null;
        continue;
      }
      const end = pending.indexOf('\r\n');
      const line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      const [tag, cmd] = line.split(' ');
      const command = line.slice(tag.length + 1);
      const ok = (text = 'done') => write(tag + ' OK ' + text);
      if (cmd === 'CAPABILITY') {
        write('* CAPABILITY IMAP4rev1 UIDPLUS');
        ok();
      } else if (cmd === 'LOGIN') {
        login = command.replace(/"/g, '') === 'LOGIN ' + account + ' test';
        if (login) ok(); else write(tag + ' NO login failed');
      } else if (cmd === 'LOGOUT') {
        write('* BYE bye');
        ok();
      } else if (!login) {
        write(tag + ' NO login required');
      } else if (command === 'LIST "" ""') {
        write('* LIST (\\Noselect) "/" ""');
        ok();
      } else if (cmd === 'LIST' || cmd === 'LSUB') {
        write('* ' + cmd + ' (\\HasNoChildren) "/" "INBOX"');
        write('* ' + cmd + ' (\\HasNoChildren \\Sent) "/" "Sent"');
        ok();
      } else if (cmd === 'SELECT' || cmd === 'EXAMINE') {
        write('* FLAGS (\\Seen \\Answered)');
        sentFolder = / "?Sent"?$/i.test(command);
        write('* ' + (sentFolder ? state.sent.length : 1) + ' EXISTS');
        write('* OK [UIDVALIDITY ' + (sentFolder ? '35' : '25') + '] valid');
        write('* OK [UIDNEXT 102] next');
        ok(cmd === 'SELECT' ? '[READ-WRITE] selected' : '[READ-ONLY] examined');
      } else if (/^(UID )?SEARCH /.test(command)) {
        if (sentFolder) {
          // Some providers file the SMTP message automatically. Match the same Message-ID.
          const mid = command.match(/<[^>]+>/)?.[0];
          const match = state.sent.findIndex(m => mid && m.includes(mid));
          write(match < 0 ? '* SEARCH' : '* SEARCH ' + (match + 1));
        } else write('* SEARCH ' + (cmd === 'UID' ? '101' : '1'));
        ok();
      } else if (/^(UID )?FETCH /.test(command)) {
        const source = sentFolder ? state.sent[0].toString('latin1') : letter;
        const out = [sentFolder ? 'UID 1' : 'UID 101', 'FLAGS (' + (sentFolder || state.seen ? '\\Seen' : '') + ')'];
        if (command.includes('ENVELOPE')) out.push('ENVELOPE ' + (sentFolder ? replyEnvelope : envelope));
        if (command.includes('RFC822.SIZE')) out.push('RFC822.SIZE ' + source.length);
        if (command.includes('INTERNALDATE')) out.push('INTERNALDATE "16-Dec-2026 11:00:00 +0000"');
        for (const [, part, range] of command.matchAll(/BODY\.PEEK\[([^\]]*)\](<0\.\d+>)?/g)) {
          const value = part.startsWith('HEADER') ? headers : source;
          out.push('BODY[' + part + ']' + (range ? '<0>' : '') + ' {' + value.length + '}\r\n' + value);
        }
        write('* 1 FETCH (' + out.join(' ') + ')');
        ok();
      } else if (/^(UID )?STORE /.test(command)) {
        if (command.includes('\\Seen')) state.seen = !command.includes('-FLAGS');
        ok();
      } else if (cmd === 'APPEND' && /^APPEND "?Sent"? /i.test(command)) {
        if (state.rejectAppend) {
          write(tag + ' NO [OVERQUOTA] full');
          continue;
        }
        literal = { tag, size: Number(command.match(/\{(\d+)\}$/)[1]) };
        write('+ ready');
      } else if (['NOOP', 'CLOSE'].includes(cmd)) ok();
      else write(tag + ' BAD unsupported command ' + cmd);
    }
  });
}

function smtp(socket, state) {
  let pending = '', mail = null, login = false;
  const write = s => socket.write(s + '\r\n');
  write('220 localhost SMTP');
  socket.setEncoding('latin1').on('data', data => {
    pending += data;
    while (pending.includes('\r\n')) {
      const end = pending.indexOf('\r\n');
      const line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (mail !== null) {
        if (line === '.') {
          state.smtp.push(Buffer.from(mail, 'latin1'));
          if (state.autoFile) state.sent.push(state.smtp.at(-1));
          mail = null;
          write('250 accepted');
        } else mail += line.replace(/^\.\./, '.') + '\r\n';
      } else if (line.startsWith('EHLO ')) write('250-localhost\r\n250 AUTH PLAIN');
      else if (line.startsWith('AUTH PLAIN ')) {
        login = Buffer.from(line.slice(11), 'base64').toString() === '\0' + account + '\0test';
        write(login ? '235 authenticated' : '535 rejected');
      } else if (line === 'QUIT') write('221 bye');
      else if (!login) write('530 unauthenticated');
      else if (line === 'MAIL FROM:<' + account + '>') write('250 sender OK');
      else if (line === 'RCPT TO:<' + customer + '>') write('250 recipient OK');
      else if (line === 'DATA') { mail = ''; write('354 ready'); }
      else write('550 unsupported');
    }
  });
}

async function runFixture(dir) {
  const { createMailbox } = require('../backend/services/adminMailbox');
  const { simpleParser } = require('node:module').createRequire(path.resolve(__dirname, '../backend/package.json'))('mailparser');
  const state = { seen: false, smtp: [], sent: [] };
  const servers = [], sockets = new Set();
  async function listen(handler) {
    const server = tls.createServer({
      key: fs.readFileSync(path.join(dir, 'key.pem')),
      cert: fs.readFileSync(path.join(dir, 'cert.pem')),
    }, s => {
      s.setNoDelay(true);
      sockets.add(s);
      s.on('close', () => sockets.delete(s));
      handler(s, state);
    });
    servers.push(server);
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    return server.address().port;
  }
  try {
    require('node:dns').setDefaultResultOrder('ipv4first');
    const config = {
      address: account, password: 'test', sentFolder: 'Sent', saveSent: true,
      imapHost: 'localhost', imapPort: await listen(imap),
      smtpHost: 'localhost', smtpPort: await listen(smtp),
    };
    const mailbox = createMailbox(config);
    await mailbox.verify();
    assert.equal(state.sent.length, 0);
    const inbox = { folder: 'inbox', page: 1, q: '' };
    const wrong = createMailbox({ ...config, password: 'wrong' });
    await assert.rejects(wrong.list(inbox), {status: 502});
    await assert.rejects(wrong.send({ to: customer, subject: 'Login', text: 'Test' }), {status: 502});
    const list = await mailbox.list(inbox);
    assert.equal(list.total, 1);
    assert.equal(list.items[0].subject, 'Sizing');
    assert.equal(list.items[0].unread, true);
    const { id } = list.items[0];
    assert.equal((await mailbox.list({ ...inbox, q: 'Sizing' })).items[0].id, id);
    assert.deepEqual((await mailbox.list({ ...inbox, page: 2 })).items, []);
    await assert.rejects(mailbox.get({folder: 'inbox', id: '999-101'}), {status: 409});
    const message = await mailbox.get({ folder: 'inbox', id });
    assert.match(message.text, /Which size will fit/);
    assert.equal(message.replyTo, customer);
    assert.deepEqual(message.attachments, ['measurements.txt']);
    for (const unread of [false, true]) {
      await mailbox.read({ folder: 'inbox', id, unread });
      assert.equal(state.seen, !unread);
      assert.equal((await mailbox.list(inbox)).items[0].unread, unread);
    }
    for (const input of [
      { to: customer, subject: 'Re: Sizing', text: 'Medium', replyId: id },
      { to: customer, subject: 'New message', text: 'Fresh message' },
    ]) {
      const result = await mailbox.send(input);
      assert.equal(result.ok, true);
      assert.equal(result.saved, true);
      const sent = await simpleParser(state.sent.at(-1));
      const delivered = await simpleParser(state.smtp.at(-1));
      assert.equal(delivered.to.value[0].address, customer);
      assert.equal(delivered.subject, input.subject);
      assert.equal(delivered.text.trim(), input.text);
      assert.equal(delivered.inReplyTo, input.replyId ? original : undefined);
      assert.equal(sent.messageId, delivered.messageId);
      if (input.replyId) {
        const saved = await mailbox.list({folder: 'sent'});
        assert.equal(saved.items[0].subject, input.subject);
        assert.ok(saved.items[0].to.includes(customer));
        const copy = await mailbox.get({folder: 'sent', id: saved.items[0].id});
        assert.equal(copy.text.trim(), input.text);
      }
    }
    assert.equal(state.sent.length, 2);
    assert.equal(state.smtp.length, 2);
    const automatic = createMailbox({ ...config, sentFolder: '' });
    const another = { to: customer, subject: 'Checking Sent', text: 'Test' };
    state.autoFile = true;
    assert.equal((await automatic.send(another)).saved, true);
    assert.equal(state.sent.length, 3, 'detect Sent and avoid appending a second copy');
    state.autoFile = false;
    state.rejectAppend = true;
    const accepted = await automatic.send(another);
    assert.equal(accepted.ok, true);
    assert.equal(accepted.saved, false);
    assert.ok(accepted.warning);
    assert.equal(state.smtp.length, 4, 'do not retry successful SMTP when IMAP fails');
    assert.equal(state.sent.length, 3);
  } finally {
    for (const s of sockets) s.destroy();
    for (const s of servers) s.close();
  }
}

if (process.argv[2] === '--fixture') {
  runFixture(process.argv[3]).catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
} else {
  require('node:test')('Mail over local TLS: inbox, read status, reply, compose and Sent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snera-mail-'));
    const cert = path.join(dir, 'cert.pem');
    try {
      execFileSync('openssl', [
        'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
        '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1',
        '-keyout', path.join(dir, 'key.pem'), '-out', cert,
      ], { stdio: 'pipe' });
      // Node loads additional CAs at launch. Give only this process the temporary trust root.
      execFileSync(process.execPath, [__filename, '--fixture', dir], {
        env: { NODE_EXTRA_CA_CERTS: cert, PATH: process.env.PATH },
        timeout: 30000,
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

